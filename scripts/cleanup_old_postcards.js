// Delete old postcards that have corrupted (beep) audio files
// These are the user's (rakshit) own postcards that were overwritten by the test WAV
// New recordings will be fresh and correct
const fetch = require('node-fetch').default || require('node-fetch');

async function cleanup() {
  const TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
  if (!TOKEN) throw new Error('SUPABASE_ACCESS_TOKEN env var is required');
  const PROJECT = 'kyvjmkvuexhqnqbnjegf';

  // Delete the two old postcards from rakshit whose storage was overwritten
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT}/database/query`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      query: `DELETE FROM postcards WHERE id IN ('3bf8e381-493f-433a-a1eb-d48bb40ec420', '253f9eff-5b90-48d7-b688-6cf66cbd852d') RETURNING id, title;`
    })
  });
  const data = await res.json();
  console.log('Deleted postcards:', JSON.stringify(data, null, 2));
}
cleanup().catch(console.error);

