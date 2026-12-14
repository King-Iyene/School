# Moving Loop to a different Supabase account

Run these steps on your own computer (they need database passwords and service keys, which should never be pasted into chat or committed).
Plan for a short maintenance window: users are signed out once, and writes must be paused between the final dump and the switch.

## What lives in Supabase (and must move)

| Item | How it moves |
|---|---|
| Database: tables, RLS policies, functions, triggers, data | `supabase db dump` + `psql` restore (step 2) |
| Auth users (same UUIDs, password hashes) | included in the dump (`auth` schema) |
| Storage files: `hod-reports`, `product-images`, `profile-photos`, `receipts`, `school-logos`, `staff-documents` (+ any others in the dashboard) | `scripts/migrate-storage.mjs` (step 3). The dump only carries the file *records*, not the files |
| Edge function `create-user` (used by every "add user/staff/student" flow) | redeploy (step 4) |
| Auth settings: Site URL, redirect URLs, SMTP, email templates, providers, JWT expiry | set by hand in the new dashboard (step 5) |
| Realtime (`notifications` publication), extensions (`pgcrypto`), cron jobs | step 2 notes |
| App env vars on Vercel (both projects) | step 6 |

## 0. Before you start
- Create the new Supabase project in the **same region** and with the **same Postgres major version** as the old one.
- Install the Supabase CLI and `psql`.
- Note the old and new **database connection strings** (Dashboard -> Connect -> Session pooler) and each project's **URL**, **anon key** and **service_role key**.
- Take a fresh backup of the old project first (Dashboard -> Database -> Backups).

## 1. Pause writes
Put the school portal in maintenance (or just pick a quiet time) so nothing changes between the dump and the switch.

## 2. Database + auth users
No Docker? Use `.\scripts\supabase-migrate-pgdump.ps1 dump|restore` (needs only `pg_dump` and `psql`). On Windows (PowerShell) otherwise use `$env:OLD_DB_URL = '...'` and `.\scripts\supabase-migrate.ps1 dump|restore` instead of the bash lines below. `supabase db dump` needs Docker Desktop running. Use the **Session pooler** connection strings (Dashboard -> Connect); the direct `db.<ref>.supabase.co` host is IPv6-only and often fails.
```bash
export OLD_DB_URL='postgresql://...old...'
export NEW_DB_URL='postgresql://...new...'
./scripts/supabase-migrate.sh dump      # writes ./migration-dump/{roles,schema,data}.sql
./scripts/supabase-migrate.sh restore   # restores into the new project
```
The live database is the source of truth. Do **not** rebuild it from `supabase/migrations`: some SQL was run by hand
(`supabase-migrations/*.sql`, `DATABASE_SETUP_ACTIVITY_LOG.sql`, the student-limit SQL), so the folder and the live schema can differ.

After restoring, in the new project's SQL editor check:
- `select count(*) from auth.users;` and `select count(*) from public.profiles;` match the old project.
- Realtime for notifications: `alter publication supabase_realtime add table public.notifications;` (ignore "already member").
- Extensions: `create extension if not exists pgcrypto;`
- Daily fee reminders (if you scheduled them): `select cron.schedule('daily-fee-reminders','0 8 * * *','select public.process_daily_fee_reminders()');`

## 3. Storage files
```bash
export OLD_SUPABASE_URL=... OLD_SERVICE_ROLE_KEY=... NEW_SUPABASE_URL=... NEW_SERVICE_ROLE_KEY=...
node scripts/migrate-storage.mjs
```
It recreates each bucket (same public/private setting) and copies every file under the same path.

Then fix stored links. Photos and logos are saved as full public URLs that contain the **old project URL**. Preview, then update:
```sql
-- preview: every text column that still points at the old project
select table_schema, table_name, column_name
from information_schema.columns
where data_type in ('text','character varying') and table_schema='public';
-- then, per column found with:  select count(*) from public.<table> where <col> like '%OLDREF.supabase.co%';

-- update (repeat for each table/column; commonly tenant_settings.logo_url, profiles.avatar_url, students.photo_url, store products, receipts):
update public.tenant_settings
set logo_url = replace(logo_url, 'https://OLDREF.supabase.co', 'https://NEWREF.supabase.co')
where logo_url like '%OLDREF.supabase.co%';
```

## 4. Edge function
```bash
supabase link --project-ref NEWREF
supabase functions deploy create-user
```
`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided to the function automatically. Check it with a real "Add Teacher".

## 5. Auth settings (Dashboard -> Authentication)
- URL Configuration: Site URL = `https://loop.kdsquares.com`; add the same redirect URLs as the old project (including `/set-password`, `/reset-password`).
- Email templates: paste the files in `supabase/email-templates/` again.
- SMTP (if you used custom SMTP), password rules, MFA, JWT expiry: copy from the old project.

## 6. Point the apps at the new project (Vercel)
Both Vercel projects need the new values, then a **redeploy** (the frontend bakes `VITE_*` values in at build time):

| Vercel project | Variables |
|---|---|
| `school-ogs-school` (frontend) | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| `school-api-server` | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |

Also update the tracked `.env` files in the repo (`/.env` and `artifacts/ogs-school/.env`): they still hold the old project's URL and anon key and are used when a Vercel variable is missing.

## 7. Verify, then retire the old project
- Log in as super admin, an admin, a teacher, a student and a parent. Everyone has to sign in again once: the new project signs tokens with a different secret.
- Check: student list, add teacher/student, upload a logo, view an old photo, notifications arriving live, a password-reset email, a trial signup (welcome email).
- Keep the old project **paused, not deleted**, for 1-2 weeks, then delete it.

## Things that will not carry over
- Active login sessions (everyone logs in again).
- Supabase API keys, webhooks and secrets set in the old dashboard (re-create any you used).
- Anything you configured only in the old dashboard and never in SQL.
