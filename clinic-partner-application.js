// Public application form: intentionally does not load Firebase authentication.
const form=document.getElementById('partner-register-form');
const controls=document.getElementById('auth-controls');
const status=document.getElementById('auth-status');
const error=document.getElementById('partner-auth-error');
controls.disabled=false;
status.textContent='ログインせずに利用申請を送信できます。';
function websiteSelection() {
  form.elements.officialUrl.disabled=form.elements.noWebsite.checked;
  form.elements.officialUrl.required=!form.elements.noWebsite.checked;
}
form.elements.noWebsite.addEventListener('change',websiteSelection);
websiteSelection();
let busy=false;
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy || !form.reportValidity()) return;
  if(!form.elements.confirmed.checked) {
    error.textContent='利用規約・個人情報の取り扱いに同意してください。';
    return;
  }
  busy=true;
  const submit=document.getElementById('register-submit');
  submit.disabled=true;
  error.textContent='';
  const body=Object.fromEntries(new FormData(form));
  body.confirmed=form.elements.confirmed.checked;
  body.termsAccepted=form.elements.confirmed.checked;
  body.noWebsite=form.elements.noWebsite.checked;
  if(body.noWebsite) body.officialUrl='';
  try {
    const response=await fetch('/api/partner/applications',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const result=await response.json();
    if(!response.ok) throw Error(result.error || '申請を送信できませんでした。');
    status.textContent=result.message;
    controls.disabled=true;
    form.hidden=true;
  } catch(e) { error.textContent=e.message || '通信に失敗しました。再試行してください。'; }
  finally {busy=false;submit.disabled=false;}
});
