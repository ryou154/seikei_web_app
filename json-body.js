const DEFAULT_LIMIT = 32768;
function readJson(request, { maxBytes = DEFAULT_LIMIT } = {}) {
  return new Promise((resolve, reject) => {
    let chunks = [], size = 0, failed = false;
    const fail = (message, status) => {
      if (failed) return;
      failed = true; chunks = [];
      reject(Object.assign(new Error(message), { status }));
    };
    request.on('error', () => fail('通信が中断されました。', 400));
    request.on('aborted', () => fail('通信が中断されました。', 400));
    request.on('data', chunk => {
      if (failed) return;
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buffer.length;
      if (size > maxBytes) return fail('送信データが大きすぎます。', 413);
      chunks.push(buffer);
    });
    request.on('end', () => {
      if (failed) return;
      let input;
      try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { return fail('JSONデータが不正です。', 400); }
      chunks = [];
      if (!input || typeof input !== 'object' || Array.isArray(input)) return fail('JSONオブジェクトを指定してください。', 400);
      resolve(input);
    });
    if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] || '')) fail('JSON形式で送信してください。', 415);
  });
}
module.exports = { readJson };
