// Connectivity/authentication check only. This command never sends a message.
const { createRejectionMailSender } = require('../clinic-partner-rejection-mail');
(async()=>{
 const sender=createRejectionMailSender();
 if (!sender) {console.error('送信用パスワードが未設定です。');process.exitCode=1;return;}
 await sender.verify();
 console.log('SMTPへの接続・認証を確認しました。メールは送信していません。');
})().catch(()=>{console.error('SMTPへの接続・認証を確認できませんでした。認証情報とメールサービスの送信許可を確認してください。');process.exitCode=1;});
