const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');

const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt5dmpta3Z1ZXhocW5xYm5qZWdmIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5NDM4OTEwOCwiZXhwIjoyMTA5OTY1MTA4fQ.9Vb2UwzF2EulHpfKAADvCI_805stdPSJUpv78Y4R990';
const supabase = createClient('https://kyvjmkvuexhqnqbnjegf.supabase.co', SERVICE_ROLE_KEY);

const audioBuffer = fs.readFileSync('scripts/test_audio.wav');

const audioPaths = [
  '5495b33a-cfed-4a97-a87a-22a3ef7e78c8/sample_audio.m4a',
  '0384a2fa-3b53-407f-b6ae-dd72b3a9afbd/times_square.m4a',
  'f75f551b-ef21-4be2-a4c8-57c87a069511/sample_audio.m4a',
  'b9f30f5f-32d8-4944-9db1-da57897e9589/times_square.m4a',
  '684d5435-fa22-4ec0-813d-aadba3f99069/sample_audio.m4a',
  '78dfe73f-9fea-408e-a92f-2b182508b2fe/times_square.m4a',
  '15a3e805-0100-49d6-bca4-fa49cd5e51a2/sample_audio.m4a',
  'cff514d2-f8a1-45ac-8247-e9a37186e834/times_square.m4a',
  '8d7bb050-cdc4-4533-9a0f-51bbd31709c1/times_square.m4a',
  '32455e07-fb86-47db-bdf4-137d68327945/sample_audio.m4a',
  'f170af54-39d5-4f4d-87d3-e65fc71b296d/times_square.m4a',
  '1dd37225-4277-4488-8b70-427d446388ee/sample_audio.m4a',
  '5d2cb988-e7e5-401a-a219-10f9fcad768f/kzp0rof60bmwc61esj.m4a',
  '5d2cb988-e7e5-401a-a219-10f9fcad768f/ocuutfqgmvmwfwiiln.m4a'
];

async function uploadAll() {
  for (const path of audioPaths) {
    const { data, error } = await supabase.storage
      .from('postcards')
      .upload(path, audioBuffer, {
        contentType: 'audio/wav',
        upsert: true,
      });

    if (error) {
      console.error(`Failed ${path}:`, error.message);
    } else {
      console.log(`Uploaded real audio to ${path}`);
    }
  }
}

uploadAll().catch(console.error);

