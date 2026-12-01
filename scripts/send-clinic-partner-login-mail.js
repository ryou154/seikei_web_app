// Manual recovery of queued notices after mail configuration; dry-run by default.
const { Firestore } = require("@google-cloud/firestore");
const { partnerDatabase } = require("../clinic-partner-sandbox");
const { createPartnerService } = require("../clinic-partner-service");
const { createPartnerMailer } = require("../clinic-partner-mail");
const config = require("../firebase-config");
async function main() {
  const args = process.argv.slice(2),
    uid = args[args.indexOf("--uid") + 1];
  if (!args.includes("--uid") || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid || ""))
    throw Error("--uid に対象担当者のUIDを指定してください。");
  if (!process.env.CLINIC_PARTNER_SANDBOX_ID && !args.includes("--live"))
    throw Error("テスト領域IDか、明示的な --live が必要です。");
  const mailer = createPartnerMailer();
  const db = new Firestore({
    projectId: process.env.FIREBASE_PROJECT_ID || config.projectId,
    preferRest: true,
  });
  try {
    const scoped = partnerDatabase(db, process.env.CLINIC_PARTNER_SANDBOX_ID);
    const member = (
      await scoped.collection("clinicPartnerMembers").doc(uid).get()
    ).data();
    if (!member?.loginEmailJobId) throw Error("案内メールの保存がありません。");
    const job = (
      await scoped
        .collection("clinicPartnerMail")
        .doc(member.loginEmailJobId)
        .get()
    ).data();
    console.log(
      JSON.stringify({
        dryRun: !args.includes("--execute"),
        configured: mailer.configured,
        status: job?.status,
      }),
    );
    if (!args.includes("--execute")) return;
    if (!mailer.configured)
      throw Error("メール送信設定が完了していません。送信しません。");
    console.log(
      JSON.stringify(
        await createPartnerService(scoped, { mailer }).sendLoginEmail(uid),
      ),
    );
  } finally {
    await db.terminate();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
