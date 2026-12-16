-- Restores tables the app queries but that were never created by a tracked
-- migration (they were created by hand in the original database, or via the
-- one-off DATABASE_SETUP_*.sql / in-app "setup SQL" snippets), so a project
-- built from this repo — such as the new Supabase project — returned 404 for
-- them. Every statement is idempotent: safe to run on a database that already
-- has some or all of these tables.
--
--   requisitions, staff_assessments, departments, committees,
--   committee_members, hod_reports, staff_accommodation_assignments,
--   asset_categories, asset_locations, asset_rooms, assets,
--   activity_logs, push_subscriptions
--
-- Column lists are taken from the app code and the setup SQL already shown
-- inside the app. If your original database has extra columns or data in any of
-- these tables, copy it across separately.

-- Roles that manage HR / inventory records inside their own school.
-- (Policies below inline the same lists; keep them in sync.)

-- ───────────────────────── requisitions ─────────────────────────
create table if not exists public.requisitions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  requester_id uuid references public.profiles(id) on delete cascade,
  title text not null,
  description text,
  amount numeric(12,2) not null,
  date_needed date,
  account_name text,
  account_number text,
  bank_name text,
  items jsonb,
  status text not null default 'pending',
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  review_notes text,
  disbursed_by uuid references public.profiles(id),
  disbursed_at timestamptz,
  receipt_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.requisitions add column if not exists items jsonb;
alter table public.requisitions drop constraint if exists requisitions_status_check;
alter table public.requisitions add constraint requisitions_status_check
  check (status in ('pending','approved','rejected','disbursed','retired','reimbursed'));
create index if not exists requisitions_school_status_idx on public.requisitions (school_id, status);
create index if not exists requisitions_requester_idx on public.requisitions (requester_id, created_at desc);
alter table public.requisitions enable row level security;
drop policy if exists "requisitions_access" on public.requisitions;
create policy "requisitions_access" on public.requisitions for all to authenticated
  using (
    requester_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = auth.uid()
      and p.school_id = requisitions.school_id
      and p.role in ('super_admin','admin','principal','accountant'))
  )
  with check (
    exists (select 1 from public.profiles p where p.id = auth.uid()
      and p.school_id = requisitions.school_id
      and (requisitions.requester_id = auth.uid()
           or p.role in ('super_admin','admin','principal','accountant')))
  );

-- ───────────────────────── staff_assessments ─────────────────────────
create table if not exists public.staff_assessments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  academic_year_id uuid,
  term integer check (term in (1, 2, 3)),
  staff_id uuid references public.profiles(id) on delete cascade,
  staff_type text not null check (staff_type in ('teaching','non_teaching')),
  status text not null default 'draft'
    check (status in ('draft','self_submitted','reviewed','completed')),
  self_data jsonb,
  reviewer_data jsonb,
  reviewer_id uuid,
  reviewed_at timestamptz,
  principal_data jsonb,
  principal_id uuid,
  completed_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.staff_assessments add column if not exists term integer check (term in (1, 2, 3));
alter table public.staff_assessments enable row level security;
drop policy if exists "assessment_access" on public.staff_assessments;
create policy "assessment_access" on public.staff_assessments for all to authenticated
  using (
    auth.uid() = staff_id
    or exists (select 1 from public.profiles p where p.id = auth.uid()
      and p.school_id = staff_assessments.school_id
      and p.role in ('super_admin','admin','principal','head_teacher'))
  )
  with check (
    auth.uid() = staff_id
    or exists (select 1 from public.profiles p where p.id = auth.uid()
      and p.school_id = staff_assessments.school_id
      and p.role in ('super_admin','admin','principal','head_teacher'))
  );

-- ───────────────────────── departments ─────────────────────────
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  name text not null,
  description text,
  hod_id uuid,
  created_at timestamptz default now()
);
-- The app embeds the HOD via departments_hod_id_fkey -> profiles.
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'departments_hod_id_fkey') then
    alter table public.departments
      add constraint departments_hod_id_fkey foreign key (hod_id) references public.profiles(id) on delete set null;
  end if;
end $$;
alter table public.departments enable row level security;
drop policy if exists "departments_read" on public.departments;
create policy "departments_read" on public.departments for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_id = departments.school_id));
drop policy if exists "departments_manage" on public.departments;
create policy "departments_manage" on public.departments for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_id = departments.school_id
    and p.role in ('super_admin','admin','principal')))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_id = departments.school_id
    and p.role in ('super_admin','admin','principal')));

-- ───────────────────────── committees ─────────────────────────
create table if not exists public.committees (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  name text not null,
  description text,
  status text not null default 'active',
  created_at timestamptz default now()
);
create table if not exists public.committee_members (
  id uuid primary key default gen_random_uuid(),
  committee_id uuid not null references public.committees(id) on delete cascade,
  staff_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'Member',
  joined_date date default current_date,
  created_at timestamptz default now()
);
alter table public.committees enable row level security;
alter table public.committee_members enable row level security;
drop policy if exists "committees_read" on public.committees;
create policy "committees_read" on public.committees for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_id = committees.school_id));
drop policy if exists "committees_manage" on public.committees;
create policy "committees_manage" on public.committees for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_id = committees.school_id
    and p.role in ('super_admin','admin','principal')))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_id = committees.school_id
    and p.role in ('super_admin','admin','principal')));
drop policy if exists "committee_members_read" on public.committee_members;
create policy "committee_members_read" on public.committee_members for select to authenticated
  using (exists (select 1 from public.committees c join public.profiles p on p.school_id = c.school_id
    where c.id = committee_members.committee_id and p.id = auth.uid()));
drop policy if exists "committee_members_manage" on public.committee_members;
create policy "committee_members_manage" on public.committee_members for all to authenticated
  using (exists (select 1 from public.committees c join public.profiles p on p.school_id = c.school_id
    where c.id = committee_members.committee_id and p.id = auth.uid()
      and p.role in ('super_admin','admin','principal')))
  with check (exists (select 1 from public.committees c join public.profiles p on p.school_id = c.school_id
    where c.id = committee_members.committee_id and p.id = auth.uid()
      and p.role in ('super_admin','admin','principal')));

-- ───────────────────────── hod_reports ─────────────────────────
create table if not exists public.hod_reports (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  submitted_by uuid references public.profiles(id) on delete set null,
  department text not null,
  title text not null,
  report_type text not null default 'academic',
  period text not null,
  content text not null,
  attachment_url text,
  attachment_name text,
  status text not null default 'submitted',
  created_at timestamptz default now()
);
alter table public.hod_reports enable row level security;
drop policy if exists "school_access" on public.hod_reports;
drop policy if exists "hod_reports_read" on public.hod_reports;
create policy "hod_reports_read" on public.hod_reports for select to authenticated
  using (
    submitted_by = auth.uid()
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_id = hod_reports.school_id
      and p.role in ('super_admin','admin','principal','head_teacher'))
  );
drop policy if exists "hod_reports_submit" on public.hod_reports;
create policy "hod_reports_submit" on public.hod_reports for insert to authenticated
  with check (
    submitted_by = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_id = hod_reports.school_id
      and p.role not in ('student','parent'))
  );
drop policy if exists "hod_reports_manage" on public.hod_reports;
create policy "hod_reports_manage" on public.hod_reports for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_id = hod_reports.school_id
    and p.role in ('super_admin','admin','principal','head_teacher')))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_id = hod_reports.school_id
    and p.role in ('super_admin','admin','principal','head_teacher')));
drop policy if exists "hod_reports_delete" on public.hod_reports;
create policy "hod_reports_delete" on public.hod_reports for delete to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_id = hod_reports.school_id
    and p.role in ('super_admin','admin','principal')));

-- ───────────────────────── assets (categories / locations / rooms / items) ─────────────────────────
create table if not exists public.asset_categories (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  name text not null,
  color text default '#6366f1',
  created_at timestamptz default now()
);
create table if not exists public.asset_locations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  name text not null,
  type text default 'other',
  notes text,
  created_at timestamptz default now()
);
create table if not exists public.asset_rooms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  location_id uuid references public.asset_locations(id) on delete cascade,
  name text not null,
  notes text,
  created_at timestamptz default now()
);
create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  name text not null,
  category_id uuid references public.asset_categories(id) on delete set null,
  location_id uuid references public.asset_locations(id) on delete set null,
  room_id uuid references public.asset_rooms(id) on delete set null,
  quantity integer not null default 1,
  condition text not null default 'good' check (condition in ('good','fair','poor','damaged')),
  description text,
  serial_number text,
  purchase_date date,
  unit_price numeric(14,2),
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists assets_school_idx on public.assets (school_id);

do $$
declare t text;
begin
  foreach t in array array['asset_categories','asset_locations','asset_rooms','assets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format($p$create policy %I on public.%I for select to authenticated
      using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_id = %I.school_id))$p$,
      t || '_read', t, t);
    execute format('drop policy if exists %I on public.%I', t || '_manage', t);
    execute format($p$create policy %I on public.%I for all to authenticated
      using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_id = %I.school_id
        and p.role in ('super_admin','admin','principal','accountant','admin_support')))
      with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.school_id = %I.school_id
        and p.role in ('super_admin','admin','principal','accountant','admin_support')))$p$,
      t || '_manage', t, t, t);
  end loop;
end $$;

-- ───────────────────────── staff_accommodation_assignments ─────────────────────────
create table if not exists public.staff_accommodation_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  staff_id uuid not null references public.profiles(id) on delete cascade,
  room_id uuid references public.asset_rooms(id) on delete set null,
  location_type text not null default 'staff_quarter',
  room_label text,
  assigned_date date not null default current_date,
  vacated_date date,
  status text not null default 'active',
  notes text,
  created_at timestamptz default now()
);
alter table public.staff_accommodation_assignments enable row level security;
drop policy if exists "staff_accommodation_read" on public.staff_accommodation_assignments;
create policy "staff_accommodation_read" on public.staff_accommodation_assignments for select to authenticated
  using (
    staff_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = auth.uid()
      and p.school_id = staff_accommodation_assignments.school_id and p.role not in ('student','parent'))
  );
drop policy if exists "staff_accommodation_manage" on public.staff_accommodation_assignments;
create policy "staff_accommodation_manage" on public.staff_accommodation_assignments for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid()
    and p.school_id = staff_accommodation_assignments.school_id
    and p.role in ('super_admin','admin','principal','admin_support')))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid()
    and p.school_id = staff_accommodation_assignments.school_id
    and p.role in ('super_admin','admin','principal','admin_support')));

-- ───────────────────────── activity_logs (from DATABASE_SETUP_ACTIVITY_LOG.sql) ─────────────────────────
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid,
  user_id uuid,
  user_name text not null default 'Unknown',
  user_role text,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  student_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activity_logs_school_created_idx on public.activity_logs (school_id, created_at desc);
create index if not exists activity_logs_student_idx on public.activity_logs (student_id, created_at desc);
alter table public.activity_logs enable row level security;
drop policy if exists "staff can insert activity logs" on public.activity_logs;
create policy "staff can insert activity logs" on public.activity_logs for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid()
      and p.role not in ('student','parent') and p.school_id = activity_logs.school_id)
  );
drop policy if exists "staff can select activity logs" on public.activity_logs;
create policy "staff can select activity logs" on public.activity_logs for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid()
    and p.role not in ('student','parent') and p.school_id = activity_logs.school_id));

-- ───────────────────────── push_subscriptions ─────────────────────────
-- One browser push subscription per user (the app upserts on user_id).
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  subscription jsonb not null,
  user_agent text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push_subscriptions_own" on public.push_subscriptions;
create policy "push_subscriptions_own" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Staff send notifications to other people in their school, so they must be able to read
-- those people's subscriptions (the app looks them up by user id).
drop policy if exists "push_subscriptions_school_staff_read" on public.push_subscriptions;
create policy "push_subscriptions_school_staff_read" on public.push_subscriptions for select to authenticated
  using (exists (
    select 1 from public.profiles me
    join public.profiles target on target.school_id = me.school_id
    where me.id = auth.uid() and target.id = push_subscriptions.user_id
      and me.role not in ('student','parent')
  ));

grant select, insert, update, delete on
  public.requisitions, public.staff_assessments, public.departments, public.committees, public.committee_members,
  public.hod_reports, public.asset_categories, public.asset_locations, public.asset_rooms, public.assets,
  public.staff_accommodation_assignments, public.activity_logs, public.push_subscriptions
to authenticated;
