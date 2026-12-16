import { supabase } from './supabase';
import { apiUrl } from './apiUrl';

/** Authenticated call to the payments API. Throws Error(message) on any non-2xx. */
export async function payApi<T = any>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Your session has expired — please sign in again.');
  const res = await fetch(apiUrl(path), {
    method,
    headers: { Authorization: `Bearer ${session.access_token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || data?.message || 'Request failed');
  return data as T;
}
