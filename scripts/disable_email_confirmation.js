const https = require('https');

const PROJECT_REF = 'kyvjmkvuexhqnqbnjegf';
const ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
if (!ACCESS_TOKEN) throw new Error('SUPABASE_ACCESS_TOKEN env var is required');

const payload = JSON.stringify({
  mailer_autoconfirm: true,
});

const req = https.request({
  hostname: 'api.supabase.com',
  path: `/v1/projects/${PROJECT_REF}/config/auth`,
  method: 'PATCH',
  headers: {
    'Authorization': `Bearer ${ACCESS_TOKEN}`,
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
  },
}, (res) => {
  let b = '';
  res.on('data', c => b += c);
  res.on('end', () => console.log('Auth config updated:', res.statusCode, b));
});

req.write(payload);
req.end();

