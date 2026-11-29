const { executeSql } = require('./db_exec.js');

async function test() {
  const tables = await executeSql("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public';");
  console.log('Tables:', tables.body.map(t => t.table_name));

  const funcs = await executeSql("SELECT proname FROM pg_proc JOIN pg_namespace ON pg_proc.pronamespace = pg_namespace.oid WHERE pg_namespace.nspname = 'public';");
  console.log('Functions:', funcs.body.map(f => f.proname));

  const rls = await executeSql("SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public';");
  console.log('RLS Status:', rls.body);
}

test().catch(console.error);

