// Copies every Supabase Storage bucket + file from the old project to the new one.
// Usage: OLD_SUPABASE_URL=... OLD_SERVICE_ROLE_KEY=... NEW_SUPABASE_URL=... NEW_SERVICE_ROLE_KEY=... node scripts/migrate-storage.mjs
// Run from a folder where @supabase/supabase-js is installed (e.g. artifacts/api-server). Keys must never be committed.
import { createClient } from '@supabase/supabase-js';

const need = ['OLD_SUPABASE_URL', 'OLD_SERVICE_ROLE_KEY', 'NEW_SUPABASE_URL', 'NEW_SERVICE_ROLE_KEY'];
for (const k of need) if (!process.env[k]) { console.error(`Missing ${k}`); process.exit(1); }
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const oldC = createClient(process.env.OLD_SUPABASE_URL, process.env.OLD_SERVICE_ROLE_KEY, opts);
const newC = createClient(process.env.NEW_SUPABASE_URL, process.env.NEW_SERVICE_ROLE_KEY, opts);

async function listAll(bucket, prefix = '') {
  const files = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await oldC.storage.from(bucket).list(prefix, { limit: 100, offset });
    if (error) throw error;
    if (!data.length) break;
    for (const e of data) {
      const p = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.id === null) files.push(...(await listAll(bucket, p))); // folder
      else files.push({ path: p, type: e.metadata?.mimetype });
    }
    if (data.length < 100) break;
  }
  return files;
}

const { data: buckets, error } = await oldC.storage.listBuckets();
if (error) throw error;
let copied = 0, failed = 0;
for (const b of buckets) {
  const { error: cErr } = await newC.storage.createBucket(b.id, {
    public: b.public, fileSizeLimit: b.file_size_limit ?? undefined, allowedMimeTypes: b.allowed_mime_types ?? undefined,
  });
  if (cErr && !/already exists/i.test(cErr.message)) { console.error(`bucket ${b.id}: ${cErr.message}`); continue; }
  const files = await listAll(b.id);
  console.log(`${b.id}: ${files.length} files`);
  for (const f of files) {
    try {
      const { data: blob, error: dErr } = await oldC.storage.from(b.id).download(f.path);
      if (dErr) throw dErr;
      const { error: uErr } = await newC.storage.from(b.id).upload(f.path, blob, { upsert: true, contentType: f.type });
      if (uErr) throw uErr;
      copied++;
    } catch (e) { failed++; console.error(`  FAILED ${b.id}/${f.path}: ${e.message}`); }
  }
}
console.log(`Done. Copied ${copied}, failed ${failed}.`);
process.exit(failed ? 1 : 0);
