const https = require('https');

const PROJECT_REF = 'kyvjmkvuexhqnqbnjegf';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt5dmpta3Z1ZXhocW5xYm5qZWdmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQzODkxMDgsImV4cCI6MjEwOTk2NTEwOH0.Krrt1vWVBZbiR18fIQ-vPfSI5YJ4_Ms0AjFvCEqID7M';
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt5dmpta3Z1ZXhocW5xYm5qZWdmIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5NDM4OTEwOCwiZXhwIjoyMTA5OTY1MTA4fQ.9Vb2UwzF2EulHpfKAADvCI_805stdPSJUpv78Y4R990';

// Creates a pre-confirmed user via Admin Auth API (bypasses email rate limit entirely)
async function createAndLoginUser(prefix) {
  const ts = Date.now().toString().slice(-6);
  const email = `${prefix}_${ts}@soundpostcards.internal`;
  const password = 'Password123!';
  const username = `${prefix}_${ts}`;

  // 1. Create user via admin API
  const adminPayload = JSON.stringify({
    email,
    password,
    email_confirm: true,
    user_metadata: { username },
  });

  const createdUser = await new Promise((resolve, reject) => {
    const req = https.request({
      hostname: `${PROJECT_REF}.supabase.co`,
      path: '/auth/v1/admin/users',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
        'apikey': SERVICE_ROLE_KEY,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(adminPayload),
      },
    }, (res) => {
      let b = '';
      res.on('data', c => b += c);
      res.on('end', () => resolve(JSON.parse(b)));
    });
    req.on('error', reject);
    req.write(adminPayload);
    req.end();
  });

  if (!createdUser.id) {
    throw new Error(`Admin user creation failed: ${JSON.stringify(createdUser)}`);
  }

  // 2. Log in with user credentials to get a genuine caller access_token JWT
  const tokenPayload = JSON.stringify({ email, password });
  const loginRes = await new Promise((resolve, reject) => {
    const req = https.request({
      hostname: `${PROJECT_REF}.supabase.co`,
      path: '/auth/v1/token?grant_type=password',
      method: 'POST',
      headers: {
        'apikey': ANON_KEY,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(tokenPayload),
      },
    }, (res) => {
      let b = '';
      res.on('data', c => b += c);
      res.on('end', () => resolve(JSON.parse(b)));
    });
    req.on('error', reject);
    req.write(tokenPayload);
    req.end();
  });

  if (!loginRes.access_token) {
    throw new Error(`Login failed for ${email}: ${JSON.stringify(loginRes)}`);
  }

  return {
    id: createdUser.id,
    email,
    username,
    token: loginRes.access_token,
  };
}

module.exports = { createAndLoginUser };
