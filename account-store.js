const { Firestore } = require("@google-cloud/firestore");
const { authorize } = require("./auth-server");
const { getPlanPolicy, resolvePlanContext, effectivePlanType } = require("./plan-policy");
const PARTS = ["style", "eye", "nose", "face", "mouth", "forehead"];
const FIELDS = ["gender", ...PARTS, "imageEngine", "budget", "downtime", "clinicPriority", "priority"];
const DETAIL_OPTIONS = new Set([
  "shorten-face", "slim-cheeks", "soften-jaw", "shorten-chin", "sharpen-jawline",
  "open-eyes", "raise-eye-corners", "soften-eye-corners", "balance-eyes", "emphasize-under-eye",
  "straighten-nose", "slim-nose-wings", "refine-nose-tip", "lift-mouth-corners", "fuller-lips",
  "soften-mouth", "round-forehead", "smooth-forehead",
  "balance-face-length", "center-face", "balance-cheekbones", "soften-face-outline",
  "balance-brows", "lower-brow-distance", "brighten-eyes", "reduce-eye-fatigue",
  "smooth-skin", "natural-skin-texture", "reduce-shine", "soften-shadows",
  "hair-removal-after", "reduce-facial-hair-shadow", "even-skin-tone", "reduce-redness",
  "bright-clear-skin"
]);
const HISTORY_LIMIT = 10;
const PREFECTURES = [
  "北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県",
  "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県",
  "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県",
  "静岡県", "愛知県", "三重県", "滋賀県", "京都府", "大阪府", "兵庫県",
  "奈良県", "和歌山県", "鳥取県", "島根県", "岡山県", "広島県", "山口県",
  "徳島県", "香川県", "愛媛県", "高知県", "福岡県", "佐賀県", "長崎県",
  "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県"
];
class InputError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
function publicPlanContext(context) {
  const policy = context.policy || {};
  return {
    displayPlanType: context.displayPlanType,
    effectivePlanType: context.displayPlanType,
    entitlementPlanType: context.entitlementPlanType,
    policy: {
      simulationLimit: policy.simulationLimit,
      chatLimit: policy.chatLimit === Infinity ? "unlimited" : policy.chatLimit,
      historyLimit: policy.historyLimit,
      directions: Array.isArray(policy.directions) ? [...policy.directions] : [],
      ads: policy.ads === true
    }
  };
}
function object(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }
function text(value, max) {
  if (typeof value !== "string" || value.length > max) throw new InputError(`入力文字数は${max}文字以内にしてください。`);
  return value.trim();
}
function normalizeSettings(input) {
  if (!object(input) || !object(input.profile)) throw new InputError("設定データが不正です。");
  const source = input.profile;
  const profile = {};
  for (const key of FIELDS) {
    const value = text(source[key], 40);
    if (!/^[a-z0-9_-]*$/.test(value)) throw new InputError("選択項目が不正です。");
    profile[key] = value;
  }
  if (typeof source.strength !== "number" || !Number.isFinite(source.strength) || source.strength < 0 || source.strength > 100) {
    throw new InputError("変化の強さは0〜100で指定してください。");
  }
  profile.strength = source.strength;
  profile.detailFreeText = text(source.detailFreeText === undefined ? "" : source.detailFreeText, 1000);
  const details = source.details === undefined ? [] : source.details;
  if (!Array.isArray(details) || details.length > DETAIL_OPTIONS.size) throw new InputError("細かい希望の選択が不正です。");
  profile.details = [...new Set(details.map((value) => text(value, 40)))];
  if (profile.details.some((value) => !DETAIL_OPTIONS.has(value))) throw new InputError("細かい希望の選択が不正です。");
  profile.region = text(source.region, 200);
  if (!object(source.custom)) throw new InputError("自由入力が不正です。");
  profile.custom = Object.fromEntries(PARTS.map((key) => [key, text(source.custom[key], 500)]));
  return { requestText: text(input.requestText, 2000), profile };
}
function normalizeProfile(input) {
  if (!object(input)) throw new InputError("プロフィールデータが不正です。");
  if (typeof input.residencePrefecture !== "string") throw new InputError("都道府県を確認してください。");
  const residencePrefecture = input.residencePrefecture.trim();
  if (residencePrefecture.length > 4) throw new InputError("都道府県を確認してください。");
  if (residencePrefecture && !PREFECTURES.includes(residencePrefecture)) {
    throw new InputError("都道府県を確認してください。");
  }
  return { residencePrefecture };
}
// The client crops and downsizes local PNG/JPEG/WebP files before uploading.
// Store only a decoded, re-encoded thumbnail, never a user-supplied URL.
async function normalizeAvatar(value) {
  const invalid = () => new InputError("プロフィール画像を確認してください。");
  if (typeof value !== "string" || !value.startsWith("data:image/png;base64,")) throw invalid();
  const { buffer } = require("./image-store").parseImage(value);
  if (buffer.length < 33 || buffer.toString("ascii", 12, 16) !== "IHDR" ||
      buffer.readUInt32BE(16) !== 256 || buffer.readUInt32BE(20) !== 256) throw invalid();
  const { loadImage, createCanvas } = require("@napi-rs/canvas");
  let image;
  try { image = await loadImage(buffer); } catch { throw invalid(); }
  if (image.width !== 256 || image.height !== 256) throw invalid();
  const canvas = createCanvas(256, 256);
  canvas.getContext("2d").drawImage(image, 0, 0);
  return canvas.toDataURL("image/png");
}
function normalizePlan(input, previous = null, now = Date.now()) {
  if (!object(input)) throw new InputError("プランを選択してください。");
  const previousType = effectivePlanType(previous, now);
  const previousIsTrial = ["trial-monthly", "trial-annual"].includes(previousType);
  if (input.cancel !== undefined) {
    if (input.cancel !== true || !previous || effectivePlanType(previous, now) === "free") throw new InputError("解約できるプランがありません。");
    const trialEndsAt = previous.trialStartedAt ? Number(previous.trialStartedAt) + 30 * 24 * 60 * 60 * 1000 : 0;
    const endsAt = previousIsTrial && trialEndsAt ? trialEndsAt : previous.endsAt;
    return { ...previous, endsAt, cancelled: true, updatedAt: new Date(now).toISOString() };
  }
  if (!["free", "monthly", "annual"].includes(input.planType)) throw new InputError("プランを選択してください。");
  const planType = input.planType;
  const samePlan = previous?.planType === planType;
  if (planType === "free") return {
    planType, trialPlanType: previous?.trialPlanType || null, startedAt: null, endsAt: null, trialStartedAt: previous?.trialStartedAt || null,
    trialEndedAt: previousIsTrial ? now : previous?.trialEndedAt || null,
    cancelled: false, updatedAt: new Date(now).toISOString()
  };
  const keepCurrentTerm = samePlan && Number(previous?.endsAt) > now;
  return {
    planType,
    // The selected plan is also the trial's entitlement basis. Keeping the
    // previous monthly/annual value here makes the card tag disagree with
    // the displayed selected plan after a test switch.
    trialPlanType: planType,
    startedAt: keepCurrentTerm ? previous.startedAt : now,
    endsAt: keepCurrentTerm ? previous.endsAt : now + (planType === "annual" ? 365 : 30) * 24 * 60 * 60 * 1000,
    trialStartedAt: previous?.trialStartedAt || now,
    trialEndedAt: previous?.trialEndedAt || null,
    cancelled: false,
    updatedAt: new Date(now).toISOString()
  };
}
const tokyoFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
});
function tokyoDateParts(value) {
  return Object.fromEntries(tokyoFormatter.formatToParts(value).filter((part) => part.type !== "literal").map(({ type, value: partValue }) => [type, Number(partValue)]));
}
function tokyoDateTimeUtc(parts, year, month, day) {
  return Date.UTC(year, month - 1, day, parts.hour, parts.minute, parts.second) - 9 * 60 * 60 * 1000;
}
function usagePeriod(planType, plan, now = new Date()) {
  const current = tokyoDateParts(now);
  if (planType === "annual") {
    const startedAt = Number(plan?.startedAt || plan?.trialStartedAt) || now.getTime();
    const start = tokyoDateParts(new Date(startedAt));
    let year = current.year - start.year;
    const day = Math.min(start.day, new Date(Date.UTC(current.year, start.month, 0)).getUTCDate());
    if (now.getTime() < tokyoDateTimeUtc(start, current.year, start.month, day)) year -= 1;
    return `${start.year}-${String(start.month).padStart(2, "0")}-${String(start.day).padStart(2, "0")}:${year}`;
  }
  return `${current.year}-${String(current.month).padStart(2, "0")}`;
}
function optionalScore(value) {
  if (value === null || value === undefined) return null;
  if (!Number.isInteger(value) || value < 0 || value > 100) throw new InputError("顔バランススコアが不正です。");
  return value;
}
function normalizeAdjustments(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 6) throw new InputError("調整内容が不正です。");
  return value.map((item) => {
    if (!object(item)) throw new InputError("調整内容が不正です。");
    return { part: text(item.part, 30), change: text(item.change, 500) };
  });
}
function normalizeAdjustmentStrength(value) {
  if (value === undefined || value === null) return null;
  if (!object(value) || !Number.isInteger(value.value) || value.value < 0 || value.value > 100) {
    throw new InputError("調整の強さが不正です。");
  }
  return { value: value.value, label: text(value.label, 20) };
}
function normalizeRelatedProcedures(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 5) throw new InputError("関連施術例が不正です。");
  return value.map((item) => {
    if (!object(item) || !Array.isArray(item.examples) || item.examples.length > 5) {
      throw new InputError("関連施術例が不正です。");
    }
    return { part: text(item.part, 30), examples: item.examples.map((example) => text(example, 100)) };
  });
}
function normalizeResult(input) {
  const source = object(input) ? input : {};
  const clinicNames = Array.isArray(source.clinicNames) ? source.clinicNames : [];
  if (clinicNames.length > 5) throw new InputError("クリニック候補は5件以内にしてください。");
  const generationStatus = text(source.generationStatus || "unknown", 30);
  if (!["gemini", "local", "fallback", "unknown"].includes(generationStatus)) {
    throw new InputError("画像生成状態が不正です。");
  }
  return {
    beforeScore: optionalScore(source.beforeScore),
    afterScore: optionalScore(source.afterScore),
    analysis: text(source.analysis || "", 8000),
    clinicNames: clinicNames.map((name) => text(name, 200)),
    generationModel: text(source.generationModel || "", 100),
    generationStatus,
    adjustments: normalizeAdjustments(source.adjustments),
    adjustmentStrength: normalizeAdjustmentStrength(source.adjustmentStrength),
    relatedProcedures: normalizeRelatedProcedures(source.relatedProcedures),
    images: { before: false, after: false }
  };
}
function validId(id) {
  if (typeof id !== "string" || !/^[a-zA-Z0-9-]{16,64}$/.test(id)) throw new InputError("履歴IDが不正です。");
  return id;
}
function createStore(db, { getPolicy = getPlanPolicy } = {}) {
  function ref(uid, name) {
    if (typeof uid !== "string" || !uid || uid.includes("/")) throw new InputError("利用者IDが不正です。");
    return db.collection("users").doc(uid).collection("private").doc(name);
  }
  return {
    async profile(uid) { return (await ref(uid, "profile").get()).data()?.profile || null; },
    async saveProfile(uid, profile) {
      await ref(uid, "profile").set({ schemaVersion: 1, profile, updatedAt: new Date().toISOString() });
      return profile;
    },
    async deleteProfile(uid) { await ref(uid, "profile").delete(); },
    async avatar(uid) {
      const snapshot = await ref(uid, "avatar").get();
      return { avatar: snapshot.data()?.avatar ?? null, initialized: snapshot.exists };
    },
    async saveAvatar(uid, avatar, migrate = false) {
      const target = ref(uid, "avatar");
      // Keep an explicit null after removal so older devices cannot restore it.
      return db.runTransaction(async tx => {
        if (migrate) {
          const existing = await tx.get(target);
          if (existing.exists) return { avatar: existing.data().avatar, initialized: true };
        }
        tx.set(target, { avatar });
        return { avatar, initialized: true };
      });
    },
    async deleteAvatar(uid) { await ref(uid, "avatar").delete(); },
    async plan(uid) { return (await ref(uid, "subscription").get()).data()?.plan || null; },
    async savePlan(uid, plan) {
      await ref(uid, "subscription").set({ schemaVersion: 1, plan });
      return plan;
    },
    async deletePlanAndUsage(uid) {
      const batch = db.batch();
      batch.delete(ref(uid, "subscription"));
      batch.delete(ref(uid, "usage"));
      await batch.commit();
    },
    async usage(uid, period) {
      const record = (await ref(uid, "usage").get()).data() || {};
      return { ...(record.periods?.[period] || {}), bonusSimulations: Number(record.bonusSimulations) || 0 };
    },
    async consumeSimulation(uid, period, limit, planType, operationId, allowBonus = null, direction = null) {
      const target = ref(uid, "usage");
      return db.runTransaction(async (tx) => {
        const record = (await tx.get(target)).data() || {};
        const periods = record.periods || {};
        const current = periods[period] || { simulations: 0, chats: 0 };
        const operations = current.operations || {};
        if (operations[operationId]) {
          const operation = operations[operationId];
          if (direction && direction !== "front" && operation.directions?.front === "complete" && !operation.directions[direction]) {
            const next = { ...current, operations: { ...operations, [operationId]: { ...operation, directions: { ...operation.directions, [direction]: "pending" } } } };
            tx.set(target, { ...record, periods: { ...periods, [period]: next } });
            return { ok: true, directionOnly: true };
          }
          return { ok: true, duplicate: true, usage: { ...current, bonusSimulations: Number(record.bonusSimulations) || 0 } };
        }
        if (direction && direction !== "front") return { ok: false, missingFront: true };
        let bonusSimulations = Number(record.bonusSimulations) || 0;
        let simulations = Number(current.simulations) || 0;
        let consumedBonus = false;
        if (simulations < limit) simulations += 1;
        else if ((allowBonus === null ? (await getPolicy(planType)).directions.length > 1 : allowBonus) && bonusSimulations > 0) { bonusSimulations -= 1; consumedBonus = true; }
        else return { ok: false, usage: { ...current, bonusSimulations } };
        const nextOperations = { ...operations, [operationId]: { consumedBonus, at: Date.now(), ...(direction ? { directions: { front: "pending" } } : {}) } };
        for (const oldId of Object.keys(nextOperations).slice(0, Math.max(0, Object.keys(nextOperations).length - 100))) delete nextOperations[oldId];
        const next = { ...current, simulations, operations: nextOperations };
        periods[period] = next;
        tx.set(target, { ...record, schemaVersion: 1, periods, bonusSimulations });
        return { ok: true, usage: { ...next, bonusSimulations } };
      });
    },
    async finishSimulationDirection(uid, period, operationId, direction, success) {
      const target = ref(uid, "usage");
      return db.runTransaction(async (tx) => {
        const record = (await tx.get(target)).data() || {};
        const current = record.periods?.[period];
        const operation = current?.operations?.[operationId];
        if (operation?.directions?.[direction] !== "pending") return false;
        const directions = { ...operation.directions };
        if (success) directions[direction] = "complete";
        else delete directions[direction];
        const next = { ...current, operations: { ...current.operations, [operationId]: { ...operation, directions } } };
        tx.set(target, { ...record, periods: { ...record.periods, [period]: next } });
        return true;
      });
    },
    async refundSimulation(uid, period, operationId) {
      const target = ref(uid, "usage");
      return db.runTransaction(async (tx) => {
        const record = (await tx.get(target)).data() || {};
        const current = record.periods?.[period];
        const operation = current?.operations?.[operationId];
        if (!operation) return false;
        const operations = { ...current.operations };
        delete operations[operationId];
        const bonusSimulations = (Number(record.bonusSimulations) || 0) + (operation.consumedBonus ? 1 : 0);
        const next = { ...current, simulations: Math.max(0, (Number(current.simulations) || 0) - (operation.consumedBonus ? 0 : 1)), operations };
        tx.set(target, { ...record, periods: { ...record.periods, [period]: next }, bonusSimulations });
        return true;
      });
    },
    async consumeChat(uid, period, limit, operationId) {
      const target = ref(uid, "usage");
      return db.runTransaction(async (tx) => {
        const record = (await tx.get(target)).data() || {};
        const periods = record.periods || {};
        const current = periods[period] || { simulations: 0, chats: 0 };
        const chatOperations = current.chatOperations || {};
        if (chatOperations[operationId]) return { ok: true, duplicate: true, usage: { ...current, bonusSimulations: Number(record.bonusSimulations) || 0 } };
        const chats = Number(current.chats) || 0;
        if (limit !== Infinity && (!Number.isInteger(limit) || limit <= 0 || chats >= limit)) {
          return { ok: false, usage: { ...current, chats, bonusSimulations: Number(record.bonusSimulations) || 0 } };
        }
        const nextChatOperations = { ...chatOperations, [operationId]: { at: Date.now() } };
        for (const oldId of Object.keys(nextChatOperations).slice(0, Math.max(0, Object.keys(nextChatOperations).length - 100))) delete nextChatOperations[oldId];
        const next = { ...current, chats: chats + 1, chatOperations: nextChatOperations };
        periods[period] = next;
        tx.set(target, { ...record, schemaVersion: 1, periods });
        return { ok: true, usage: { ...next, bonusSimulations: Number(record.bonusSimulations) || 0 } };
      });
    },
    async refundChat(uid, period, operationId) {
      const target = ref(uid, "usage");
      return db.runTransaction(async (tx) => {
        const record = (await tx.get(target)).data() || {};
        const current = record.periods?.[period];
        const operation = current?.chatOperations?.[operationId];
        if (!operation) return false;
        const chatOperations = { ...current.chatOperations };
        delete chatOperations[operationId];
        const next = { ...current, chats: Math.max(0, (Number(current.chats) || 0) - 1), chatOperations };
        tx.set(target, { ...record, periods: { ...record.periods, [period]: next } });
        return true;
      });
    },
    async addBonusSimulations(uid, count) {
      const target = ref(uid, "usage");
      return db.runTransaction(async (tx) => {
        const record = (await tx.get(target)).data() || {};
        const bonusSimulations = (Number(record.bonusSimulations) || 0) + count;
        tx.set(target, { ...record, schemaVersion: 1, bonusSimulations });
        return bonusSimulations;
      });
    },
    async migrateLegacyBonusSimulations(uid, count) {
      const target = ref(uid, "usage");
      return db.runTransaction(async (tx) => {
        const record = (await tx.get(target)).data() || {};
        if (record.legacyTopupMigrated) return { migrated: false, bonusSimulations: Number(record.bonusSimulations) || 0 };
        const bonusSimulations = (Number(record.bonusSimulations) || 0) + count;
        tx.set(target, { ...record, schemaVersion: 1, bonusSimulations, legacyTopupMigrated: true });
        return { migrated: true, bonusSimulations };
      });
    },
    async settings(uid) { return (await ref(uid, "settings").get()).data()?.settings || null; },
    async saveSettings(uid, settings) {
      await ref(uid, "settings").set({ schemaVersion: 1, settings, updatedAt: new Date().toISOString() });
      return settings;
    },
    async deleteSettings(uid) { await ref(uid, "settings").delete(); },
    async history(uid) { return (await ref(uid, "history").get()).data()?.entries || []; },
    async saveHistory(uid, entry, historyLimit = HISTORY_LIMIT) {
      const target = ref(uid, "history");
      return db.runTransaction(async (tx) => {
        const entries = (await tx.get(target)).data()?.entries || [];
        // A stable request ID makes a retry safe after a lost response.
        if (entries.some((item) => item.id === entry.id)) return entries;
        const next = [{ ...entry, savedAt: new Date().toISOString() }, ...entries].slice(0, Math.min(Math.max(historyLimit, 1), 50));
        tx.set(target, { schemaVersion: 1, entries: next });
        return next;
      });
    },
    async deleteHistory(uid, id) {
      const target = ref(uid, "history");
      return db.runTransaction(async (tx) => {
        const entries = (await tx.get(target)).data()?.entries || [];
        const next = id ? entries.filter((entry) => entry.id !== id) : [];
        if (next.length) tx.set(target, { schemaVersion: 1, entries: next });
        else tx.delete(target);
        return next;
      });
    },
    async updateHistory(uid, id, patch) {
      const target = ref(uid, "history");
      return db.runTransaction(async (tx) => {
        const entries = (await tx.get(target)).data()?.entries || [];
        const index = entries.findIndex((entry) => entry.id === id);
        if (index < 0) return null;
        const next = entries.map((entry, entryIndex) => entryIndex === index ? { ...entry, ...patch } : entry);
        tx.set(target, { schemaVersion: 1, entries: next });
        return next[index];
      });
    }
  };
}
const { readJson: readBody } = require("./json-body");
function createAccountHandler({ authenticate = authorize, getStore, deleteImages = async () => {}, saveWithImages, getPolicy = getPlanPolicy } = {}) {
  let store;
  getStore ||= () => (store ||= createStore(new Firestore({ projectId: process.env.FIREBASE_PROJECT_ID, databaseId: "(default)" })));
  async function storedPlanContext(plan, now = Date.now()) {
    const context = resolvePlanContext(plan, { now, getPolicy });
    return { ...context, policy: await context.policy };
  }
  return async (request) => {
    try {
      const access = await authenticate(request);
      const url = new URL(request.url, "http://localhost");
      if (url.pathname === "/api/account/avatar" && !url.search) {
        const database = getStore();
        if (request.method === "GET") return { status: 200, data: await database.avatar(access.uid) };
        if (request.method === "DELETE") return { status: 200, data: await database.saveAvatar(access.uid, null) };
        if (request.method !== "PUT") return { status: 405, data: { error: "Method not allowed" } };
        const input = await readBody(request, { maxBytes: 384 * 1024 });
        const avatar = await normalizeAvatar(input.avatar);
        return { status: 200, data: await database.saveAvatar(access.uid, avatar, input.migrate === true) };
      }
      const match = /^\/api\/account\/(profile|settings|history|plan|usage)(?:\/([a-zA-Z0-9-]{16,64}))?$/.exec(url.pathname);
      if (!match || url.search || (["profile", "settings"].includes(match[1]) && match[2])) return { status: 404, data: { error: "Not found" } };
      const [, resource, id] = match;
      const method = request.method;
      const allowedMethods = resource === "usage" ? ["GET", "POST"] : ["GET", "PUT", "DELETE"];
      if (!allowedMethods.includes(method) || (id && method !== "DELETE")) return { status: 405, data: { error: "Method not allowed" } };
      let payload, images;
      if (method === "PUT" || (resource === "usage" && method === "POST")) {
        const input = await readBody(request, { maxBytes: resource === "history" ? 14 * 1024 * 1024 : 32768 });
        if (resource === "history") images = input.images;
        payload = resource === "profile" ? normalizeProfile(input) : ["plan", "usage"].includes(resource) ? input : normalizeSettings(input);
        if (resource === "history") payload = {
          ...payload, id: validId(input.id), category: text(input.category, 500),
          result: normalizeResult(input.result)
        };
      }
      // Never take an owner ID from the body, query string or route.
      const uid = access.uid;
      const database = getStore();
      if (resource === "plan") {
        if (id || method === "DELETE") return { status: 405, data: { error: "Method not allowed" } };
        const previous = await database.plan(uid);
        if (method === "GET") {
          const context = await storedPlanContext(previous);
          return { status: 200, data: { plan: previous, ...publicPlanContext(context) } };
        }
        const plan = normalizePlan(payload, previous);
        await database.savePlan(uid, plan);
        const context = await storedPlanContext(plan);
        return { status: 200, data: { plan, ...publicPlanContext(context) } };
      }
      if (resource === "usage") {
        if (id || method === "DELETE") return { status: 405, data: { error: "Method not allowed" } };
        const plan = await database.plan(uid);
        const context = await storedPlanContext(plan);
        const planType = context.entitlementPlanType;
        const policy = context.policy;
        const period = usagePeriod(planType, plan);
        if (method === "GET") return { status: 200, data: { usage: await database.usage(uid, period), ...publicPlanContext(context), planType, period, limit: policy.simulationLimit } };
        if (payload.action === "addTestTopup") {
          return { status: 200, data: { bonusSimulations: await database.addBonusSimulations(uid, 15), testOnly: true } };
        }
        if (payload.action === "migrateLegacyTopup") {
          if (policy.directions.length <= 1) throw new InputError("追加回数の引き継ぎには有料プランが必要です。", 403);
          const count = Number(payload.count);
          if (!Number.isSafeInteger(count) || count < 0 || count > 1000) throw new InputError("引き継ぎ回数が不正です。");
          return { status: 200, data: await database.migrateLegacyBonusSimulations(uid, count) };
        }
        return { status: 400, data: { error: "利用回数の操作が不正です。" } };
      }
      if (resource === "profile") {
        if (method === "GET") return { status: 200, data: { profile: await database.profile(uid) } };
        if (method === "PUT") return { status: 200, data: { profile: await database.saveProfile(uid, payload) } };
        await database.deleteProfile(uid);
        return { status: 200, data: { profile: null } };
      }
      if (resource === "settings") {
        if (method === "GET") return { status: 200, data: { settings: await database.settings(uid) } };
        if (method === "PUT") return { status: 200, data: { settings: await database.saveSettings(uid, payload) } };
        await database.deleteSettings(uid);
        return { status: 200, data: { settings: null } };
      }
      let entries;
      const context = await storedPlanContext(await database.plan(uid));
      const historyLimit = context.policy.historyLimit;
      if (method === "GET") {
        entries = (await database.history(uid)).slice(0, historyLimit);
      } else if (method === "PUT") {
        const previous = await database.history(uid);
        if (images !== undefined && !saveWithImages) throw new InputError("画像保存は利用できません。", 503);
        entries = images === undefined
          ? await database.saveHistory(uid, payload, historyLimit)
          : await saveWithImages(uid, payload, images, historyLimit);
        const keptIds = new Set(entries.map((entry) => entry.id));
        try {
          await deleteImages(uid, previous.filter((entry) => !keptIds.has(entry.id)));
        } catch (error) {
          console.error("Failed to clean up evicted history images", error);
        }
      } else {
        const previous = await database.history(uid);
        const removed = id ? previous.filter((entry) => entry.id === id) : previous;
        entries = await database.deleteHistory(uid, id);
        try { await deleteImages(uid, removed); }
        catch (error) { console.error("Failed to clean up deleted history images", error); }
      }
      return { status: 200, data: { entries: entries.slice(0, historyLimit), limit: historyLimit } };
    } catch (error) {
      if (error instanceof InputError || error?.status) return { status: error.status, data: { error: error.message } };
      return { status: 503, data: { error: "クラウド保存に接続できませんでした。再試行してください。続く場合はFirestoreの接続設定・権限を確認してください。" } };
    }
  };
}
module.exports = { createStore, createAccountHandler, normalizeSettings, normalizeProfile, normalizePlan, effectivePlanType, usagePeriod, normalizeResult, HISTORY_LIMIT, PREFECTURES };
