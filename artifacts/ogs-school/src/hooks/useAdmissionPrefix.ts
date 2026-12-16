import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useTenantSettings } from '../context/TenantContext';
import { schoolCodeFromName } from '../lib/schoolCode';

/**
 * The prefix used for admission numbers (e.g. "GIS" in GIS-2026-001).
 *
 * Uses the school code set in Settings > General when there is one, otherwise
 * the initials of the school name. `ready` stays false until the school's real
 * name/code has loaded — before that the tenant context only holds the
 * "School Portal" placeholder, which would produce a wrong "SP-…" number.
 */
export function useAdmissionPrefix() {
  const { profile } = useAuth();
  const { settings, loading } = useTenantSettings();
  const [customCode, setCustomCode] = useState('');
  const [codeLoaded, setCodeLoaded] = useState(false);
  const schoolId = profile?.school_id ?? null;

  useEffect(() => {
    let cancelled = false;
    setCodeLoaded(false);
    if (!schoolId) return;
    supabase
      .from('system_settings')
      .select('setting_value')
      .eq('school_id', schoolId)
      .eq('setting_key', 'school_code')
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        setCustomCode(String(data?.setting_value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8));
        setCodeLoaded(true);
      });
    return () => { cancelled = true; };
  }, [schoolId]);

  const prefix = customCode || schoolCodeFromName(settings.school_name);
  return { prefix, ready: !!schoolId && !loading && codeLoaded };
}
