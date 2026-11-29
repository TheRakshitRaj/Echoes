const { executeSql } = require('./db_exec.js');

async function checkStorage() {
  const buckets = await executeSql("SELECT id, name, public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id = 'postcards';");
  console.log('Postcards Bucket:', buckets.body);

  const policies = await executeSql("SELECT policyname, permissive, cmd, qual, with_check FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects';");
  console.log('Storage Policies:', policies.body.map(p => ({ name: p.policyname, cmd: p.cmd })));
}

checkStorage().catch(console.error);

