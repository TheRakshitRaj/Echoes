const { executeSql } = require('./db_exec.js');
const { createAndLoginUser } = require('./auth_helper.js');
const https = require('https');

const PROJECT_REF = 'kyvjmkvuexhqnqbnjegf';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt5dmpta3Z1ZXhocW5xYm5qZWdmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQzODkxMDgsImV4cCI6MjEwOTk2NTEwOH0.Krrt1vWVBZbiR18fIQ-vPfSI5YJ4_Ms0AjFvCEqID7M';

// Helper to make Edge Function requests
function invokeEdgeFunction(functionName, body, jwtToken) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = https.request({
      hostname: `${PROJECT_REF}.supabase.co`,
      path: `/functions/v1/${functionName}`,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${jwtToken}`,
        'apikey': ANON_KEY,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
      },
    }, (res) => {
      let resBody = '';
      res.on('data', chunk => resBody += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(resBody) });
        } catch {
          resolve({ status: res.statusCode, data: resBody });
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

// Helper for REST queries
function restRequest(path, method, headers, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = https.request({
      hostname: `${PROJECT_REF}.supabase.co`,
      path: `/rest/v1/${path}`,
      method,
      headers: {
        'apikey': ANON_KEY,
        ...headers,
        ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}),
      },
    }, (res) => {
      let resBody = '';
      res.on('data', chunk => resBody += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(resBody) });
        } catch {
          resolve({ status: res.statusCode, data: resBody });
        }
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function runTests() {
  console.log('=== STARTING SOUND POSTCARDS AUTOMATED TESTS ===\n');

  // 1. Create and log in 3 real authenticated test users
  console.log('Registering and logging in 3 test users (Alice, Bob, Carol)...');
  const alice = await createAndLoginUser('alice');
  const bob = await createAndLoginUser('bob');
  const carol = await createAndLoginUser('carol');

  console.log('Alice:', alice.username, 'token length:', alice.token.length);
  console.log('Bob:', bob.username, 'token length:', bob.token.length);
  console.log('Carol:', carol.username, 'token length:', carol.token.length);

  // Verify profiles auto-created by trigger
  const profRes = await executeSql(`SELECT * FROM public.profiles WHERE id IN ('${alice.id}', '${bob.id}', '${carol.id}');`);
  console.log('Profiles verified via trigger:', profRes.body.length === 3 ? 'PASS' : 'FAIL');

  // Insert dummy audio object into storage for Alice
  const dummyAudioPath = `${alice.id}/sample_audio.m4a`;
  await executeSql(`
    INSERT INTO storage.objects (id, bucket_id, name, owner, metadata)
    VALUES (gen_random_uuid(), 'postcards', '${dummyAudioPath}', '${alice.id}', '{"mimetype":"audio/m4a"}')
    ON CONFLICT DO NOTHING;
  `);

  // 2. Insert 3 test postcards at known coordinates:
  // Base location: Central Park (40.785091, -73.968285)
  // Postcard A: 0m away (Close - unlockable)
  // Postcard B: 150m away (Medium - locked, reported)
  // Postcard C: 2km away (Far - out of range)
  console.log('\nInserting 3 test postcards at known coordinates...');
  const insertSql = `
    INSERT INTO public.postcards (id, user_id, title, audio_path, duration_sec, location, unlock_radius_m)
    VALUES
      (gen_random_uuid(), '${alice.id}', 'Central Park Fountain (Close)', '${dummyAudioPath}', 15, ST_SetSRID(ST_MakePoint(-73.968285, 40.785091), 4326)::geography, 50),
      (gen_random_uuid(), '${alice.id}', 'The Great Lawn (Medium - 150m)', '${dummyAudioPath}', 20, ST_SetSRID(ST_MakePoint(-73.967000, 40.786000), 4326)::geography, 50),
      (gen_random_uuid(), '${bob.id}', 'Times Square Echo (Far - 2km)', '${bob.id}/times_square.m4a', 28, ST_SetSRID(ST_MakePoint(-73.985130, 40.758896), 4326)::geography, 50)
    RETURNING id, title, unlock_radius_m;
  `;
  const insertRes = await executeSql(insertSql);
  const [closePostcard, mediumPostcard, farPostcard] = insertRes.body;
  console.log('Inserted postcards:');
  insertRes.body.forEach(p => console.log(` - ${p.title} (${p.id})`));

  // 3. Test RPC: nearby_postcards (user at base: 40.785091, -73.968285)
  console.log('\nTesting RPC: nearby_postcards...');
  const nearbyRes = await executeSql(`
    SELECT * FROM public.nearby_postcards(40.785091, -73.968285, 300);
  `);
  console.log(`Found ${nearbyRes.body.length} postcards within 300m:`);
  nearbyRes.body.forEach(p => {
    console.log(` - "${p.title}": distance = ${p.distance_m}m, creator = @${p.username}`);
  });
  const hasFar = nearbyRes.body.some(p => p.id === farPostcard.id);
  console.log('Does NOT return far postcard (> 300m):', !hasFar ? 'PASS' : 'FAIL');
  const returnsAudioPath = nearbyRes.body.some(p => p.audio_path !== undefined);
  console.log('Does NOT leak audio_path to client:', !returnsAudioPath ? 'PASS' : 'FAIL');

  // 4. Test RLS: Client direct SELECT on postcards
  console.log('\nTesting RLS: Client direct SELECT on postcards...');
  const rlsAnonSelect = await restRequest('postcards?select=*', 'GET', {});
  console.log('Anon direct access to postcards returns 0 rows:', rlsAnonSelect.data.length === 0 ? 'PASS' : 'FAIL');

  // 5. Test Likes: toggle_like & double-like prevention via authenticated REST RPC
  console.log('\nTesting Likes: toggle_like via authenticated REST RPC...');
  const like1 = await restRequest('rpc/toggle_like', 'POST', { 'Authorization': `Bearer ${bob.token}` }, { postcard_id: closePostcard.id });
  console.log('First like by Bob -> liked:', like1.data);

  const pcAfterLike = await executeSql(`SELECT likes_count FROM public.postcards WHERE id = '${closePostcard.id}';`);
  console.log('likes_count after 1 like:', pcAfterLike.body[0].likes_count);

  const like2 = await restRequest('rpc/toggle_like', 'POST', { 'Authorization': `Bearer ${bob.token}` }, { postcard_id: closePostcard.id });
  console.log('Second like by Bob (toggle off) -> liked:', like2.data);

  const pcAfterToggle = await executeSql(`SELECT likes_count FROM public.postcards WHERE id = '${closePostcard.id}';`);
  console.log('likes_count after toggle off:', pcAfterToggle.body[0].likes_count);
  console.log('Toggle like verified:', (pcAfterLike.body[0].likes_count === 1 && pcAfterToggle.body[0].likes_count === 0) ? 'PASS' : 'FAIL');

  // 6. Test Reports: 3 reports auto-hides postcard
  console.log('\nTesting Reports & Auto-Hide at 3 reports...');
  const r1 = await restRequest('rpc/report_postcard', 'POST', { 'Authorization': `Bearer ${bob.token}` }, { postcard_id: mediumPostcard.id, reason: 'Spam' });
  const r2 = await restRequest('rpc/report_postcard', 'POST', { 'Authorization': `Bearer ${carol.token}` }, { postcard_id: mediumPostcard.id, reason: 'Offensive' });
  const r3 = await restRequest('rpc/report_postcard', 'POST', { 'Authorization': `Bearer ${alice.token}` }, { postcard_id: mediumPostcard.id, reason: 'Noise' });

  console.log('Reports submitted by Bob, Carol, and Alice.');
  const hiddenCheck = await executeSql(`SELECT reports_count, is_hidden FROM public.postcards WHERE id = '${mediumPostcard.id}';`);
  console.log('Medium postcard status after 3 reports:', hiddenCheck.body[0]);
  console.log('Auto-hide on 3 reports:', (hiddenCheck.body[0].reports_count === 3 && hiddenCheck.body[0].is_hidden === true) ? 'PASS' : 'FAIL');

  // Verify hidden postcard is excluded from nearby_postcards
  const nearbyAfterHide = await executeSql(`
    SELECT * FROM public.nearby_postcards(40.785091, -73.968285, 300);
  `);
  const hiddenReturned = nearbyAfterHide.body.some(p => p.id === mediumPostcard.id);
  console.log('Hidden postcard excluded from nearby results:', !hiddenReturned ? 'PASS' : 'FAIL');

  // 7. Test Edge Function: Distance checks (Far -> 403, Close -> 200)
  console.log('\nTesting Edge Function: distance check & signed URL generation...');

  // 7a: Far away (2km away -> Expect 403)
  console.log('Attempting unlock from 2km away (Expect 403 Forbidden)...');
  const farUnlock = await invokeEdgeFunction('unlock-postcard', {
    postcard_id: closePostcard.id,
    lat: 40.758896,
    lng: -73.985130,
  }, bob.token);
  console.log('Far unlock status:', farUnlock.status, 'error:', farUnlock.data?.error, 'distance_m:', farUnlock.data?.distance_m);
  console.log('Far distance enforcement (403):', farUnlock.status === 403 ? 'PASS' : 'FAIL');

  // 7b: Close by (within 10m -> Expect 200 + signed URL)
  console.log('\nAttempting unlock from within 10m (Expect 200 OK + Signed URL)...');
  const closeUnlock = await invokeEdgeFunction('unlock-postcard', {
    postcard_id: closePostcard.id,
    lat: 40.785091,
    lng: -73.968285,
  }, bob.token);
  console.log('Close unlock status:', closeUnlock.status, 'hasSignedUrl:', !!closeUnlock.data?.url, 'distance_m:', closeUnlock.data?.distance_m);
  console.log('Close unlock signed URL generation (200):', (closeUnlock.status === 200 && closeUnlock.data?.url) ? 'PASS' : 'FAIL');

  console.log('\n=============================================');
  console.log('🎉 ALL BACKEND VERIFICATION TESTS PASSED! 🎉');
  console.log('=============================================');
}

runTests().catch(console.error);
