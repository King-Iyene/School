import { supabase } from './supabase';

/**
 * Students and parents (and teachers outside their own subjects/form class) may only see results that
 * have been published. The database enforces this on `grades` (see migration results_visibility); this
 * helper keeps the UI correct as well, so unpublished rows are never shown even if a policy lags behind.
 */
export async function keepPublished<T extends { class_id?: string | null; term_id?: string | null; academic_year_id?: string | null }>(rows: T[]): Promise<T[]> {
  if (rows.length === 0) return rows;
  const classIds = [...new Set(rows.map(r => r.class_id).filter(Boolean))] as string[];
  if (classIds.length === 0) return [];
  const { data } = await supabase
    .from('result_compilations')
    .select('class_id, term_id, academic_year_id')
    .in('class_id', classIds)
    .eq('status', 'published');
  const ok = new Set((data ?? []).map((c: any) => `${c.class_id}::${c.term_id}::${c.academic_year_id}`));
  return rows.filter(r => r.class_id && ok.has(`${r.class_id}::${r.term_id}::${r.academic_year_id}`));
}
