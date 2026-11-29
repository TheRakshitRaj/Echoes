const { executeSql } = require('./db_exec.js');

async function checkLinter() {
  const query = `
    SELECT
      p.proname,
      p.prosecdef,
      p.proconfig
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public';
  `;
  const res = await executeSql(query);
  console.log('Public functions security config:');
  res.body.forEach(f => {
    console.log(`- ${f.proname}: secdef=${f.prosecdef}, config=${JSON.stringify(f.proconfig)}`);
  });
}

checkLinter().catch(console.error);

