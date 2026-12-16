import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

/** Staff roles allowed to create or delete accounts (always inside their own school). */
const CALLER_ROLES = ['super_admin', 'admin', 'principal', 'head_teacher'];

/** Higher number = more privileged. A caller can only touch roles at or below their own level. */
const ROLE_RANK: Record<string, number> = { super_admin: 4, admin: 3, principal: 2, head_teacher: 1 };
const rank = (role: string) => ROLE_RANK[role] ?? 0;

const KNOWN_ROLES = [
  'super_admin', 'admin', 'principal', 'head_teacher', 'teacher', 'nur_prim_teacher', 'non_teaching_staff',
  'matron', 'porter', 'cleaner', 'admin_support', 'student', 'parent', 'accountant', 'security_officer',
  'diocesan_official',
];

/** Profile columns a caller must never be able to set through this function. */
const BLOCKED_EXTRA_FIELDS = ['id', 'is_platform_owner', 'school_id', 'role', 'email', 'is_active'];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // ── Who is calling? Must be a signed-in, active staff member of a school. ──
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
    if (!token) return json({ error: 'Please sign in to do this.' }, 401);
    const { data: caller, error: callerErr } = await adminClient.auth.getUser(token);
    if (callerErr || !caller?.user) return json({ error: 'Your session has expired. Please sign in again.' }, 401);

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('role, school_id, is_active')
      .eq('id', caller.user.id)
      .maybeSingle();
    if (
      !callerProfile ||
      callerProfile.is_active === false ||
      !callerProfile.school_id ||
      !CALLER_ROLES.includes(callerProfile.role)
    ) {
      return json({ error: "You don't have permission to manage user accounts." }, 403);
    }
    const callerRank = rank(callerProfile.role);

    const { email, password, first_name, last_name, role, phone, gender, school_id, action, userId, ...rest } = await req.json();

    // ── Delete ──
    if (action === 'delete') {
      if (!userId) throw new Error('User ID is required for deletion');
      if (userId === caller.user.id) return json({ error: "You can't delete your own account." }, 403);

      // The target must belong to the caller's own school.
      const { data: target } = await adminClient.from('profiles').select('role, school_id').eq('id', userId).maybeSingle();
      let targetSchool: string | null = target?.school_id ?? null;
      let targetRole: string = target?.role ?? '';
      if (!target) {
        const { data: stu } = await adminClient.from('students').select('school_id').eq('id', userId).maybeSingle();
        targetSchool = stu?.school_id ?? null;
        targetRole = 'student';
      }
      if (!targetSchool || targetSchool !== callerProfile.school_id) {
        return json({ error: 'That user was not found in your school.' }, 403);
      }
      if (rank(targetRole) > callerRank) {
        return json({ error: "You can't delete an account with a higher role than yours." }, 403);
      }

      const { error: deleteError } = await adminClient.auth.admin.deleteUser(userId);
      if (deleteError) throw deleteError;
      return json({ success: true });
    }

    // ── Create ──
    // Accounts are always created inside the caller's own school.
    if (school_id && school_id !== callerProfile.school_id) {
      return json({ error: 'You can only add users to your own school.' }, 403);
    }
    if (!role || !KNOWN_ROLES.includes(role)) throw new Error('A valid role is required');
    if (rank(role) > callerRank) {
      return json({ error: "You can't create an account with a higher role than yours." }, 403);
    }

    // Student accounts are provisioned by admission_number, not email — the
    // admission pages never send one. Derive the same deterministic
    // `<admission-number>@student.okrika.edu.ng` identity Login.tsx already
    // proxies bare admission numbers into (see its LEGACY_STUDENT_EMAIL_DOMAIN
    // comment), so a newly admitted student can actually sign in afterwards.
    let resolvedEmail = email;
    if (!resolvedEmail && role === 'student' && rest.admission_number) {
      resolvedEmail = `${String(rest.admission_number).toLowerCase()}@student.okrika.edu.ng`;
    }

    if (!resolvedEmail || !role) {
      throw new Error('Email and role are required');
    }

    const extraData: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rest)) {
      if (!BLOCKED_EXTRA_FIELDS.includes(k)) extraData[k] = v;
    }

    // 1. Create the user in Auth
    const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
      email: resolvedEmail,
      password: password || 'School@' + Math.random().toString(36).slice(-4),
      email_confirm: true,
      user_metadata: { first_name, last_name, role },
    });

    if (authError) throw authError;

    // 2. Create/Update the profile
    // Note: The database trigger handle_new_user should catch this,
    // but we'll do an explicit upsert here for safety and to capture extra fields.
    const { error: profileError } = await adminClient.from('profiles').upsert({
      ...extraData,
      id: authData.user.id,
      email: resolvedEmail,
      first_name: first_name || '',
      last_name: last_name || '',
      role,
      phone: phone || '',
      gender: gender || '',
      school_id: callerProfile.school_id,
      is_active: true,
    });

    if (profileError) {
      // Cleanup auth user if profile creation fails
      await adminClient.auth.admin.deleteUser(authData.user.id);
      throw profileError;
    }

    return json({ user: authData.user });
  } catch (e: any) {
    return json({ error: e.message || 'Unexpected error' }, 400);
  }
});
