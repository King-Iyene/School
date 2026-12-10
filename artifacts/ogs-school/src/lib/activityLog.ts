import { supabase } from './supabase';

export interface ActivityEntry {
  action: string;              // e.g. 'student.admitted', 'student.graduated', 'fee.payment_recorded'
  entityType: string;          // e.g. 'student', 'user', 'fee_payment', 'result'
  entityId?: string | null;    // id of the affected record
  studentId?: string | null;   // set when the action concerns a specific student
  details?: Record<string, unknown>; // human-readable context, e.g. { name, class, amount }
}

interface Actor {
  id?: string | null;
  school_id?: string | null;
  full_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  role?: string | null;
}

/**
 * Records a user action in the activity_logs table.
 * Never throws — logging must not break the action being logged.
 */
export async function logActivity(actor: Actor | null | undefined, entry: ActivityEntry): Promise<void> {
  try {
    const name =
      actor?.full_name ||
      [actor?.first_name, actor?.last_name].filter(Boolean).join(' ') ||
      'Unknown';
    const { error } = await supabase.from('activity_logs').insert({
      school_id: actor?.school_id ?? null,
      user_id: actor?.id ?? null,
      user_name: name,
      user_role: actor?.role ?? null,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      student_id: entry.studentId ?? null,
      details: entry.details ?? {},
    });
    if (error) console.warn('activity log failed:', error.message);
  } catch (e) {
    console.warn('activity log failed:', e);
  }
}

/** Maps an action code like 'student.admitted' to a friendly label. */
export function actionLabel(action: string): string {
  const map: Record<string, string> = {
    'student.admitted': 'Student admitted',
    'student.updated': 'Student record updated',
    'student.deleted': 'Student record deleted',
    'student.archived': 'Student archived',
    'student.unarchived': 'Student unarchived',
    'student.promoted': 'Student promoted',
    'student.graduated': 'Student graduated',
    'parent.account_created': 'Parent account created',
    'user.created': 'User account created',
    'user.deleted': 'User account deleted',
    'fee.payment_recorded': 'Fee payment recorded',
    'result.compiled': 'Results compiled',
    'result.published': 'Results published',
  };
  return map[action] || action.replace(/[._]/g, ' ');
}

export interface FieldChange {
  field: string;   // column / key, e.g. 'first_name'
  label: string;   // friendly name, e.g. 'First name'
  from: string;    // previous value ('' when it was empty)
  to: string;      // new value ('' when cleared)
}

const norm = (v: unknown): string => (v === null || v === undefined ? '' : String(v).trim());

/**
 * Compares two snapshots and returns only the fields whose value actually changed.
 * `labels` decides which fields are compared and how they are named.
 */
export function diffFields(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  labels: Record<string, string>,
): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const [field, label] of Object.entries(labels)) {
    if (!(field in after)) continue;
    const from = norm(before[field]);
    const to = norm(after[field]);
    if (from !== to) changes.push({ field, label, from, to });
  }
  return changes;
}

/** Friendly names for student fields shown in the activity log. */
export const STUDENT_FIELD_LABELS: Record<string, string> = {
  first_name: 'First name',
  last_name: 'Last name',
  email: 'Email',
  phone: 'Phone',
  address: 'Address',
  gender: 'Gender',
  date_of_birth: 'Date of birth',
  blood_group: 'Blood group',
  state_of_origin: 'State of origin',
  lga: 'LGA',
  class: 'Class',
};

/** One-line text summary of an entry's details (used where there is no room for a rich layout). */
export function detailSummary(details: any): string {
  if (!details || typeof details !== 'object') return '';
  const parts: string[] = [];
  for (const [k, v] of Object.entries(details)) {
    if (k === 'snapshot') continue;
    if (k === 'changes' && Array.isArray(v)) {
      for (const c of v as FieldChange[]) parts.push(`${c.label}: ${c.from || '—'} → ${c.to || '—'}`);
    } else if (v !== null && typeof v === 'object') {
      continue;
    } else {
      parts.push(`${k.replace(/_/g, ' ')}: ${v}`);
    }
  }
  return parts.join(' · ');
}
