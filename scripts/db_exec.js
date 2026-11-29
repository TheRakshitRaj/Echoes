const https = require('https');
const fs = require('fs');

const PROJECT_REF = 'kyvjmkvuexhqnqbnjegf';
const ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
if (!ACCESS_TOKEN) throw new Error('SUPABASE_ACCESS_TOKEN env var is required');

function executeSql(sql) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify({ query: sql });
    const req = https.request({
      hostname: 'api.supabase.com',
      path: `/v1/projects/${PROJECT_REF}/database/query`,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      }
    }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ status: res.statusCode, body: body ? JSON.parse(body) : [] });
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${body}`));
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function run() {
  const file = process.argv[2];
  if (!file) {
    console.error('Provide SQL file path');
    process.exit(1);
  }
  const sql = fs.readFileSync(file, 'utf8');
  console.log(`Executing SQL file: ${file}`);
  try {
    const res = await executeSql(sql);
    console.log('Migration Success:', res.status);
  } catch (err) {
    console.error('Migration Failed:', err.message);
    process.exit(1);
  }
}

if (require.main === module) {
  run();
}

module.exports = { executeSql };

