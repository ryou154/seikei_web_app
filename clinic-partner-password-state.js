const config = require("./firebase-config");
let client;
async function passwordState(uid) {
  const { GoogleAuth } = require("google-auth-library");
  client ||= new GoogleAuth({
    scopes: ["https://www.googleapis.com/auth/cloud-platform"],
  }).getClient();
  const auth = await client;
  const result = await auth.request({
    url: `https://identitytoolkit.googleapis.com/v1/projects/${config.projectId}/accounts:lookup`,
    method: "POST",
    headers: {
      "x-goog-user-project":
        process.env.GOOGLE_CLOUD_QUOTA_PROJECT || config.projectId,
    },
    data: { localId: [uid] },
    params: { fields: "users(localId,email,passwordUpdatedAt)" },
    timeout: 10000,
  });
  const user = result.data.users?.find((user) => user.localId === uid);
  if (!user) throw Error("Password state unavailable");
  return {
    email: user.email,
    passwordUpdatedAt: Number(user.passwordUpdatedAt),
  };
}
module.exports = { passwordState };
