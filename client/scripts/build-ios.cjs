const { spawnSync } = require('node:child_process');
const values = ['REACT_APP_API_BASE_URL','REACT_APP_SUPABASE_URL','REACT_APP_WEB_BASE_URL'];
for (const name of values) {
  try {
    const url = new URL(process.env[name]);
    if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) throw new Error();
  } catch { console.error(name + ' must be an explicit HTTPS URL.'); process.exit(1); }
}
const key = process.env.REACT_APP_SUPABASE_PUBLISHABLE_KEY || process.env.REACT_APP_SUPABASE_ANON_KEY;
if (!key || key.startsWith('sb_secret_')) { console.error('Supply only a public Supabase publishable or anon key.'); process.exit(1); }
if (!key.startsWith('sb_publishable_')) {
  try { if (JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role !== 'anon') throw new Error(); }
  catch { console.error('Legacy JWT must have role anon.'); process.exit(1); }
}
const env = { ...process.env, REACT_APP_IOS_BUILD: 'true', GENERATE_SOURCEMAP: 'false' };
const result = spawnSync(process.execPath, ['node_modules/react-scripts/bin/react-scripts.js','build'], {stdio:'inherit',env});
process.exit(result.status ?? 1);
