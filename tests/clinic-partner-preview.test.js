const test = require("node:test");
const assert = require("node:assert/strict");
const {spawn} = require("node:child_process");
test("partner management pages retain authentication and the public application form loads without authentication", async () => {
 const env = {...process.env, PORT:"0"}; delete env.CLINIC_PARTNER_ENABLE_FIRESTORE;
 const child = spawn(process.execPath, ["server.js"], {cwd:require("node:path").join(__dirname,".."),env,stdio:["ignore","pipe","pipe"]});
 try {
  const base = await new Promise((resolve,reject)=>{let out="";const timeout=setTimeout(()=>reject(Error("Server startup timeout")),10000);child.stdout.on("data", data=>{out+=data;const m=out.match(/http:\/\/localhost:(\d+)/);if(m){clearTimeout(timeout);resolve("http://127.0.0.1:"+m[1]);}});child.once("error",reject);});
  for(const file of ["clinic-partner-login.html","clinic-partner-register.html","clinic-partner.html","clinic-partner-password.html","clinic-reservation.html"]) {
   const r = await fetch(base+"/"+file);assert.equal(r.status,200);const html = await r.text();assert.match(html,/src="(?:clinic-partner-auth|clinic-partner-application|clinic-partner-password|clinic-partner|clinic-reservation)\.js"/);assert.doesNotMatch(html,/clinic-partner-auth-demo\.js|clinic-portal-demo\.js|clinic-booking-demo\.js/);
   if(file==='clinic-partner-register.html') assert.doesNotMatch(html,/src="(?:clinic-partner-auth|auth-core)\.js"/);
  }
  assert.equal((await fetch(base+'/clinic-partner-application.js')).status,200);
  for(const file of ['clinic-partner-applicant.js','clinic-partner-import-profile.js','clinic-partner-publication.js','clinic-partner-service.js']) assert.equal((await fetch(base+'/'+file)).status,404);
  for(const route of ["/api/partner/session","/api/reservations","/api/admin/clinic-partners"]) {const r=await fetch(base+route);assert.equal(r.status,503);assert.match((await r.json()).error,/確認用モード/);}
 } finally {child.kill();}
});
