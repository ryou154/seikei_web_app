const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");
let child;
let base;
before(async () => {
  child = spawn(process.execPath, ["server.js"], {
    cwd: path.join(__dirname, ".."),
    env: {
      ...process.env, PORT: "0", GEMINI_API_KEY: "", CLINIC_PARTNER_ENABLE_FIRESTORE: "true",
      AUTH_ALLOWED_EMAILS: "c3337@oic.jp,c3241@oic.jp,c3122@oic.jp,c3201@oic.jp"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Server did not start")), 10000);
    let output = "";
    child.stdout.on("data", (data) => {
      output += data.toString();
      const match = output.match(/http:\/\/localhost:(\d+)/);
      if (!match) return;
      base = `http://127.0.0.1:${match[1]}`;
      clearTimeout(timer);
      resolve();
    });
    child.once("error", reject);
    child.once("exit", (code) => { clearTimeout(timer); reject(new Error(`Server exited: ${code}`)); });
  });
});
after(() => child?.kill());
test("the shared profile avatar module is served as JavaScript", async () => {
  const response = await fetch(base + "/profile-avatar.js");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /javascript/);
});
test("removed 3D model pages and reconstruction routes are unavailable", async () => {
  for (const route of ["/face-3d-lab.html", "/face-3d-viewer.js", "/face-3d-model.js", "/face-3d-canonical.js", "/continuous-face-scan.js", "/face-reconstruction.html", "/api/face-reconstruction/capabilities", "/vendor/three.module.js"]) {
    assert.equal((await fetch(base + route)).status, 404, route);
  }
});
test("public configuration has only the four browser fields", async () => {
  const response = await fetch(`${base}/api/firebase-config`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const config = await response.json();
  assert.deepEqual(Object.keys(config).sort(), ["apiKey", "appId", "authDomain", "projectId"]);
  assert.equal(config.projectId, "project-9e754eaa-8fe7-4918-87c");
});
test("session and image generation reject unauthenticated requests", async () => {
  assert.equal((await fetch(`${base}/api/session`)).status, 401);
  const response = await fetch(`${base}/api/gemini-edit`, { method: "POST", body: "not even JSON" });
  assert.equal(response.status, 401);
  assert.match((await response.json()).error, /ログイン/);
});
test("verification UI is available on both auth pages and does not expose the mailer", async () => {
  for (const page of ["login.html", "register.html"]) {
    const body = await (await fetch(base + "/" + page)).text();
    assert.doesNotMatch(body, /チームで登録/);
    for (const id of ["verification-paste", "verification-send", "verification-check", "logout"]) {
      assert.equal(body.split('id="' + id + '"').length, 2);
    }
  }
  const action = await fetch(base + "/verify-email.html?mode=verifyEmail&oobCode=test");
  assert.equal(action.status, 200);
  assert.equal(action.headers.get("cache-control"), "no-store");
  assert.match(await action.text(), /name="referrer" content="no-referrer"/);
  assert.equal((await fetch(base + "/verify-email.js")).status, 200);
  assert.equal((await fetch(base + "/verification-mail.js")).status, 404);
});
test("forged bearer tokens cannot invoke image generation", async () => {
  const response = await fetch(`${base}/api/gemini-edit`, { method: "POST", headers: { Authorization: "Bearer forged" } });
  assert.equal(response.status, 401);
});

test("history read, save and deletion reject missing or forged authentication over HTTP", async () => {
  for (const authorization of [null, "Bearer forged"]) {
    for (const [method, route] of [
      ["GET", "/api/session"],
      ["GET", "/api/account/history"],
      ["GET", "/api/account/profile"],
      ["GET", "/api/account/avatar"],
      ["PUT", "/api/account/avatar"],
      ["DELETE", "/api/account/avatar"],
      ["GET", "/api/clinics"],
      ["GET", "/api/clinics/clinic-test"],
      ["GET", "/api/admin/session"],
      ["GET", "/api/admin/api-usage"],
      ["GET", "/api/admin/users"],
      ["GET", "/api/admin/inquiries"],
      ["GET", "/api/admin/clinics"],
      ["POST", "/api/admin/clinics/discover"],
      ["PUT", "/api/account/history"],
      ["DELETE", "/api/account/history"],
      ["DELETE", "/api/account"],
      ["DELETE", "/api/account/history/history-0000000000000001"]
    ]) {
      const headers = authorization ? { Authorization: authorization } : {};
      const response = await fetch(base + route, { method, headers,
        ...(method === "PUT" ? { body: "invalid JSON" } : {}) });
      assert.equal(response.status, 401, `${method} ${route} ${authorization}`);
      assert.equal(response.headers.get("cache-control"), "no-store");
      const data = await response.json();
      assert.equal(typeof data.error, "string");
      assert.equal(data.entries, undefined);
    }
  }
});
test("server source, credentials, Git and dependencies are not public", async () => {
  for (const url of ["/.env", "/.env.example", "/.git/config", "/server.js", "/server.js?download=1", "/auth-server.js", "/account-store.js", "/image-store.js", "/admin-settings.js", "/inquiry-store.js", "/billing-usage.js", "/firestore.rules", "/firebase-config.js", "/package.json", "/node_modules/firebase-admin/package.json", "/tests/auth.test.js", "/tests/manual/responsive-preview.cjs", "/%2e%2e%5cserver.js"]) {
    assert.equal((await fetch(base + url)).status, 404, url);
  }
});
test("login page starts locked and public assets are available", async () => {
  const index = await (await fetch(base)).text();
  const login = await (await fetch(`${base}/login.html`)).text();
  const home = await (await fetch(`${base}/home.html`)).text();
  const app = await (await fetch(`${base}/app.html`)).text();
  const history = await (await fetch(`${base}/history.html`)).text();
  const mypage = await (await fetch(`${base}/mypage.html`)).text();
  const adminClinics = await (await fetch(`${base}/admin-clinics.html`)).text();
  const adminClinicsScript = await (await fetch(`${base}/admin-clinics.js`)).text();
  const adminIndex = await (await fetch(`${base}/admin/`)).text();
  const adminApiUsage = await (await fetch(`${base}/admin/api-usage.html`)).text();
  const adminApiUsageScript = await (await fetch(`${base}/admin/api-usage.js`)).text();
  const adminUsers = await (await fetch(`${base}/admin/users.html`)).text();
  const adminUsersScript = await (await fetch(`${base}/admin/users.js`)).text();
  const adminInquiries = await (await fetch(`${base}/admin/inquiries.html`)).text();
  const adminInquiriesScript = await (await fetch(`${base}/admin/inquiries.js`)).text();
  const adminCss = await (await fetch(`${base}/admin/admin.css`)).text();
  const adminClinicsCss = await (await fetch(`${base}/admin-clinics.css`)).text();
  const adminSidebarScript = await (await fetch(`${base}/admin/sidebar.js`)).text();
  assert.match(index, /location\.replace\("\/login\.html"\)/);
  assert.match(login, /id="google-login"/);
  assert.match(login, /id="password-reset"/);
  assert.match(app, /<main\b[^>]*id="app-content"[^>]*\bhidden\b/);
  assert.match(home, /<main\b[^>]*id="app-content"[^>]*\bhidden\b/);
  assert.match(home, /id="prefecture-select"/);
  assert.match(home, /id="recent-history"/);
  assert.match(home, /id="local-clinics"/);
  assert.match(history, /<main\b[^>]*id="app-content"[^>]*\bhidden\b/);
  assert.match(history, /id="history-list"/);
  assert.match(history, /src="auth-core\.js"/);
  assert.match(mypage, /<title>マイページ \| MEYLON<\/title>/);
  assert.match(mypage, /id="profile-title">プロフィール<\/h2>/);
  assert.match(mypage, /src="mypage\.js"/);
  assert.match(adminClinics, /id="update-nationwide-clinics"/);
  assert.match(adminClinics, /admin-auth-pending/);
  assert.match(adminClinics, /id="admin-sidebar"/);
  assert.match(adminClinics, /href="\/admin\/">ダッシュボード<\/a>/);
  assert.match(adminClinicsScript, /classList\.remove\("admin-auth-pending"\)/);
  assert.match(adminIndex, /id="admin-content"[^>]*hidden/);
  assert.match(adminApiUsage, /href="inquiries\.html">問い合わせ<\/a>/);
  assert.match(adminApiUsage, /id="gemini-cost"/);
  assert.match(adminApiUsage, /id="cloud-run-cost"/);
  assert.match(adminApiUsageScript, /\/api\/admin\/api-usage/);
  assert.match(adminUsers, /アカウント管理/);
  assert.match(adminUsersScript, /\/api\/admin\/users/);
  assert.match(adminInquiriesScript, /\/api\/admin\/session/);
  assert.equal((await fetch(`${base}/admin/blocked-words.html`)).status, 404);
  assert.equal((await fetch(`${base}/api/admin/settings`)).status, 404);
  assert.match(adminCss, /\.admin-dashboard-page[^}]*visibility:\s*hidden/);
  assert.match(adminCss, /body\.sidebar-open \.admin-sidebar\s*{[^}]*translateX\(0\)/);
  assert.doesNotMatch(adminClinicsCss, /margin-left:\s*240px/);
  assert.match(adminSidebarScript, /classList\.toggle\("sidebar-open"/);
  for (const adminPage of [adminIndex, adminClinics, adminUsers, adminApiUsage, adminInquiries]) {
    assert.match(adminPage, /id="admin-sidebar-toggle"/);
    assert.match(adminPage, /class="admin-sidebar"/);
    assert.match(adminPage, /id="admin-sidebar-overlay"/);
    assert.match(adminPage, /sidebar\.js/);
  }
  assert.match(adminClinics, /id="published-prefecture"/);
  assert.match(adminClinics, /公開済みクリニック/);
  assert.doesNotMatch(adminClinics, /id="discover-clinics"/);
  assert.match(adminClinicsScript, /if \(initialized \|\| !window\.AppAuth\?\.uid\) return;/);
  assert.match(adminClinicsScript, /api\/admin\/clinics\/extract-html/);
  assert.doesNotMatch(adminClinicsScript, /extract-official/);
  assert.doesNotMatch(adminClinicsScript, /!content\.hidden/);
  for (const html of [login, home, app, history, mypage]) {
    assert.match(html, /id="common-navigation"/);
    assert.match(html, /src="navigation\.js(?:\?[^" ]*)?"/);
    assert.match(html, /href="navigation\.css"/);
  }
  for (const file of ["/auth-client.js", "/auth-core.js", "/login-page.js", "/account-data.js", "/home.js", "/home.css", "/history-page.js", "/history-page.css", "/script.js", "/style.css", "/navigation.js", "/navigation.css", "/mypage.js", "/mypage.css", "/mypage-model.js", "/admin-clinics.js", "/admin-clinics.css", "/admin/api-usage.js", "/admin/users.html", "/admin/users.js", "/data/clinics.js", "/face-analysis.js", "/simulation-adjustments.js"]) {
    assert.equal((await fetch(base + file)).status, 200);
  }
  assert.equal((await fetch(`${base}/account-delete.js`)).status, 404);
});

test('clinic partner production pages expose only public assets and require authenticated APIs',async()=>{
 for(const file of ['/clinic-partner.html','/clinic-partner-login.html','/clinic-partner-register.html','/clinic-reservation.html','/clinic-partner.js','/clinic-partner-auth.js','/clinic-reservation.js','/clinic-partner-shared.js','/admin/clinic-partners.html','/admin/clinic-partners.js'])assert.equal((await fetch(base+file)).status,200,file);
 for(const file of ['/clinic-partner-service.js','/clinic-partner-api.js'])assert.equal((await fetch(base+file)).status,404,file);
 for(const route of ['/api/partner/session','/api/partner/schedule?month=2026-11','/api/reservations','/api/reservations/profile','/api/admin/clinic-partners'])assert.equal((await fetch(base+route)).status,401,route);
 const old=await fetch(base+'/clinic-portal-demo.html',{redirect:'manual'});assert.equal(old.status,302);assert.equal(old.headers.get('location'),'/clinic-partner.html');
 const login=await (await fetch(base+'/clinic-partner-login.html')).text();assert.ok(login.includes('clinic-partner-auth.js'));assert.ok(!login.includes('demo@clinic.example.com'));assert.ok(!login.includes('demo-clinic-2026'));
});

test('all clinic partner pages and their local JavaScript/CSS dependencies return 200',async()=>{
 const pages=['/clinic-partner.html','/clinic-partner-login.html','/clinic-partner-register.html','/clinic-partner-password.html','/clinic-reservation.html'];
 const pending=[...pages],seen=new Set();
 while(pending.length){const file=pending.shift();if(seen.has(file))continue;seen.add(file);const response=await fetch(base+file);assert.equal(response.status,200,file);const source=await response.text();
 if(file.endsWith('.css'))assert.match(response.headers.get('content-type'),/text\/css/);
 if(file.endsWith('.js'))assert.match(response.headers.get('content-type'),/javascript/);
 for(const match of source.matchAll(/(?:\b(?:src|href)\s*=\s*|\bfrom\s+|\bimport\s*(?:\(\s*)?)["']([^"']+)["']/g)){const asset=new URL(match[1],base+file);if(asset.origin===base&&/\.(js|css)$/.test(asset.pathname))pending.push(asset.pathname);}
 }
 for(const required of ['/clinic-postal-code.js','/clinic-partner-password.js','/clinic-partner-password-policy.js','/clinic-partner-email-link.js','/clinic-partner-profile.js','/clinic-partner-layout.css'])assert.ok(seen.has(required),required);
});
test('partner server modules remain inaccessible, including encoded traversal attempts',async()=>{
 for(const file of ['/clinic-partner-service.js','/clinic-partner-api.js','/clinic-partner-profile-schema.js','/clinic-partner-password-state.js','/clinic-partner-invitation.js','/clinic-partner-rejection-mail.js','/scripts/verify-clinic-rejection-mail.js','/clinic-partner-service.js?download=1','/%63linic-partner-api.js','/..%2fclinic-partner-service.js','/admin/%2e%2e%5cclinic-partner-api.js','/clinic-partner.html%00'])assert.equal((await fetch(base+file)).status,404,file);
 assert.equal((await fetch(base+'/%E0%A4%A')).status,400);
 assert.equal((await fetch(base+'/clinic-partner-register.html')).status,200);
});
test('anonymous visitors cannot load partner or administrator data and private shells start hidden',async()=>{
 for(const file of ['/clinic-partner.html','/clinic-partner-password.html','/clinic-reservation.html','/admin/clinic-partners.html']){const html=await(await fetch(base+file)).text();assert.match(html,/id="app-content"[^>]*\bhidden\b/,file);}
 for(const [method,route] of [['GET','/api/admin/session'],['GET','/api/admin/clinic-partners'],['GET','/api/partner/session'],['GET','/api/partner/profile'],['GET','/api/partner/schedule?month=2026-11'],['POST','/api/partner/password/complete'],['POST','/api/reservations'],['POST','/api/admin/clinic-partners/rejections/test/email']]){const response=await fetch(base+route,{method});assert.equal(response.status,401,method+' '+route);assert.equal(typeof(await response.json()).error,'string');}
});
