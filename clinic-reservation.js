import "./auth-core.js";
import {
  $,
  el,
  button,
  api,
  statuses,
  today,
  shift,
  reservationContact,
} from "./clinic-partner-shared.js";
const cid = new URLSearchParams(location.search).get("clinic") || "";
const requestedTreatment = (new URLSearchParams(location.search).get("treatment") || "").slice(0, 300);
$("reservation-requested-treatment").textContent = requestedTreatment
  ? "選択した施術：" + requestedTreatment : "";
let mine = [];
let selectedService = null;
let bookable = false;
function showPreferredTimes(notice) {
  bookable = false;
  const placeholder = el("option", "時間を選択してください");
  placeholder.value = "";
  const options = Array.from({length:48}, (_, i) => {
    const value = String(Math.floor(i / 2)).padStart(2, "0") + (i % 2 ? ":30" : ":00");
    const option = el("option", value); option.value = value; return option;
  });
  $("reservation-slots").replaceChildren(placeholder, ...options);
  $("reservation-slots").disabled = false;
  $("reservation-slots").value = time;
  $("reservation-time-notice").textContent = notice + " 希望時間のみ選択できます。受付可能な日時の確認が必要なため、まだ申し込みはできません。";
  $("reservation-submit").disabled = true;
}
let owner = null,
  generation = 0,
  mineVersion = 0,
  availabilityVersion = 0,
  history = [],
  time = "",
  bookingKey = crypto.randomUUID(),
  timer;
const message = (t) => ($("reservation-status").textContent = t);
const active = (uid) => uid === owner && window.AppAuth?.uid === uid;
function lock() {
  generation++;
  owner = null;
  history = [];
  mine = [];
  time = "";
  selectedService = null;
  bookable = false;
  clearInterval(timer);
  $("reservation-profile-form").reset();
  $("reservation-account-email").textContent = "";
  $("reservation-history-editor").replaceChildren();
  $("reservation-mine").replaceChildren();
  $("reservation-slots").replaceChildren();
  $("reservation-submit").disabled = true;
  $("reservation-summary").textContent = "";
}
function renderHistory() {
  const target = $("reservation-history-editor");
  target.replaceChildren(
    ...history.map((h, i) => {
      const group = el("fieldset", null, "history-editor-row");
      group.append(el("legend", "施術歴 " + (i + 1)));
      for (const [key, title, type, max] of [
        ["date", "施術日", "date", 10],
        ["procedure", "施術名", "text", 150],
        ["clinicName", "施術を受けた院", "text", 150],
        ["note", "補足", "textarea", 1000],
      ]) {
        const label = el("label", title),
          input = el(type === "textarea" ? "textarea" : "input");
        if (type !== "textarea") input.type = type;
        input.value = h[key] || "";
        input.maxLength = max;
        if (type === "date") input.max = today();
        input.required = key !== "note";
        input.addEventListener("input", () => (h[key] = input.value));
        label.append(input);
        group.append(label);
      }
      group.append(
        button(
          "この施術歴を削除",
          () => {
            history = history.filter((item) => item !== h);
            renderHistory();
          },
          "text-button delete",
        ),
      );
      return group;
    }),
  );
}
async function start() {
  const uid = window.AppAuth?.uid;
  if (!uid) return;
  $("auth-status").textContent = "";
  owner = uid;
  const version = ++generation;
  try {
    const [profile] = await Promise.all([
      api("/api/reservations/profile"),
      loadMine(),
    ]);
    if (!active(uid) || version !== generation) return;
    const f = $("reservation-profile-form");
    const contact = reservationContact(window.AppAuth.currentUser, profile.profile,
      key => localStorage.getItem(key));
    f.elements.name.value = contact.name;
    f.elements.phone.value = contact.phone;
    $("reservation-account-email").textContent = contact.email;
    history = profile.profile.history;
    renderHistory();
    if (cid) await availability(true);
    else message("クリニック検索から、予約する院を選択してください。");
    clearInterval(timer);
    timer = setInterval(() => {
      if (!document.hidden) {
        void loadMine();
        if (cid) void availability(false);
      }
    }, 30000);
  } catch (e) {
    if (active(uid)) message(e.message);
  }
}
async function availability(first = false) {
  if (!cid || !owner) return;
  const uid = owner,
    version = ++availabilityVersion,
    service = selectedService?.id || "",
    date = $("reservation-date").value;
  try {
    const result = await api(
      "/api/reservations/availability?" +
        new URLSearchParams({ clinic: cid, date, service }),
    );
    if (!active(uid) || version !== availabilityVersion) return;
    $("reservation-clinic-name").textContent = result.clinic.name;
    $("reservation-clinic-address").textContent = result.clinic.address;
    if (first) {
      const normalize = text => text.normalize("NFKC").replace(/\s/g, "");
      selectedService = requestedTreatment
        ? result.services.find(s => normalize(s.name) === normalize(requestedTreatment))
        : result.services.length === 1 ? result.services[0] : null;
      if (!selectedService) {
        message(requestedTreatment ? "この施術は現在オンライン予約の対象外です。クリニックへお問い合わせください。" : "クリニック検索から、予約する施術を選択してください。");
        showPreferredTimes("この施術の予約受付設定がありません。");
        return;
      }
      return availability(false);
    }
    if (!selectedService) {
      showPreferredTimes("この施術の予約受付設定がありません。");
      return;
    }
    if (time && !result.slots.includes(time)) time = "";
    bookable = Boolean(selectedService && result.slots.length);
    $("reservation-time-notice").textContent = result.slots.length ? "" : "この日に受付可能な時間はありません。別の日を選択してください。";
    const placeholder = el("option", result.slots.length ? "時間を選択してください" : "選択できる時間がありません");
    placeholder.value = "";
    $("reservation-slots").replaceChildren(
      placeholder,
      ...result.slots.map(t => { const option = el("option", t); option.value = t; return option; }),
    );
    $("reservation-slots").value = time;
    $("reservation-slots").disabled = !result.slots.length;
    $("reservation-summary").textContent = time
      ? date +
        " " +
        time +
        " ／ " +
        selectedService.name + `（${selectedService.duration}分）`
      : "希望日時を選択してください。";
    $("reservation-submit").disabled = !time;
  } catch (error) {
    if (active(uid) && version === availabilityVersion) {
      showPreferredTimes(error.message);
      message(error.message);
    }
  }
}
async function loadMine(cursor = "") {
  if (!owner) return;
  const uid = owner,
    version = ++mineVersion;
  try {
    const result = await api(
      "/api/reservations" +
        (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""),
    );
    if (!active(uid) || version !== mineVersion) return;
    mine = cursor ? [...mine, ...result.bookings] : result.bookings;
    $("reservation-mine").replaceChildren(
      ...(mine.length
        ? mine.map((b) => {
            const card = el("article", null, "user-reservation");
            card.append(
              el("h3", b.date + " " + b.time),
              el("p", b.clinicName),
              el("p", b.serviceName),
              el("span", statuses[b.status], "booking-status"),
            );
            if (
              ["requested", "confirmed"].includes(b.status) &&
              new Date(`${b.date}T${b.time}:00+09:00`).getTime() > Date.now()
            )
              card.append(
                button(
                  "予約をキャンセル",
                  async () => {
                    if (
                      !window.confirm(
                        b.date + " " + b.time + "の予約をキャンセルしますか？",
                      )
                    )
                      return;
                    try {
                      await api("/api/reservations/" + b.id, {
                        method: "PATCH",
                        body: {},
                      });
                      await loadMine();
                      await availability();
                      message("予約をキャンセルしました。");
                    } catch (e) {
                      message(e.message);
                    }
                  },
                  "text-button delete",
                ),
              );
            card.append(
              button(
                "この院への他院施術歴の共有を解除",
                async () => {
                  try {
                    await api("/api/reservations/" + b.clinicId + "/consent", {
                      method: "PATCH",
                      body: { shareHistory: false },
                    });
                    message(
                      "このクリニックへの他院施術歴の共有を解除しました。",
                    );
                  } catch (e) {
                    message(e.message);
                  }
                },
                "text-button",
              ),
            );
            return card;
          })
        : [el("p", "予約はまだありません。", "muted")]),
    );
    if (result.nextCursor)
      $("reservation-mine").append(
        button(
          "以前の予約をさらに表示",
          () => void loadMine(result.nextCursor),
        ),
      );
  } catch (e) {
    if (active(uid)) message(e.message);
  }
}
$("reservation-add-history").addEventListener("click", () => {
  if (history.length >= 50) {
    message("施術歴は50件まで登録できます。");
    return;
  }
  history.push({
    id: crypto.randomUUID(),
    date: "",
    procedure: "",
    clinicName: "",
    note: "",
  });
  renderHistory();
});
$("reservation-profile-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const f = event.currentTarget;
  if (!f.reportValidity()) return;
  const submit = f.querySelector("button[type=submit]");
  submit.disabled = true;
  try {
    await api("/api/reservations/profile", {
      method: "PUT",
      body: {
        name: f.elements.name.value,
        phone: f.elements.phone.value,
        history,
      },
    });
    message("利用者情報を保存しました。");
  } catch (e) {
    message(e.message);
  } finally {
    submit.disabled = false;
  }
});
$("reservation-book-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!time || !bookable || !selectedService) return;
  const profileForm = $("reservation-profile-form");
  if (!profileForm.reportValidity()) return;
  const b = $("reservation-submit");
  b.disabled = true;
  const body = {
    clinicId: cid,
    date: $("reservation-date").value,
    time,
    serviceId: selectedService?.id,
    shareHistory: $("reservation-share").checked,
  };
  try {
    await api("/api/reservations/profile", {
      method: "PUT",
      body: {
        name: profileForm.elements.name.value,
        phone: profileForm.elements.phone.value,
        history,
      },
    });
    const result = await api("/api/reservations", {
      method: "POST",
      headers: { "Idempotency-Key": bookingKey },
      body,
    });
    time = "";
    bookingKey = crypto.randomUUID();
    await loadMine();
    await availability();
    message("予約を受け付けました。予約番号：" + result.booking.id);
  } catch (e) {
    message(e.message);
    await availability();
  } finally {
    b.disabled = !time || !bookable;
  }
});
$("reservation-date").min = today();
$("reservation-date").max = shift(today(), 90);
$("reservation-date").value = today();
$("reservation-slots").addEventListener("change", () => {
  time = $("reservation-slots").value;
  bookingKey = crypto.randomUUID();
  $("reservation-submit").disabled = true;
  if (!bookable) {
    $("reservation-summary").textContent = time ? "希望日時：" + $("reservation-date").value + " " + time + "（未送信）" : "希望日時を選択してください。";
    return;
  }
  void availability();
});
for (const id of ["reservation-date"])
  $(id).addEventListener("change", () => {
    time = "";
    bookingKey = crypto.randomUUID();
    void availability();
  });
$("reservation-refresh").addEventListener("click", () => void loadMine());
window.addEventListener("app-locked", lock);
window.addEventListener("app-authorized", () => void start());
if (window.AppAuth?.uid) void start();
