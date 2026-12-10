import { useState } from 'react';
import { Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useTenantSettings } from '../../context/TenantContext';

const inputClass = 'w-full bg-white border border-slate-200 text-slate-900 placeholder-slate-400 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-brand-violet/30 focus:border-brand-violet/50 transition-all';
const primaryBtnClass = 'w-full px-6 py-3 bg-slate-900 hover:bg-brand-indigo disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-colors shadow-sm';

/**
 * Shown when the user arrives via a Supabase password-recovery link
 * (e.g. a newly created parent setting their password for the first time,
 * or anyone using "Forgot password").
 */
export default function SetPassword() {
  const { clearPasswordRecovery, refreshProfile } = useAuth();
  const { settings } = useTenantSettings();
  const logoUrl = settings.logo_url || null;
  const schoolName = settings.school_name || 'School Portal';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setSaving(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (err) {
      setError(err.message);
      return;
    }
    setDone(true);
    await refreshProfile();
    setTimeout(() => {
      clearPasswordRecovery();
    }, 1500);
  }

  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className={`inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-4 shadow-sm overflow-hidden ${!logoUrl ? '' : 'bg-white border border-slate-200'}`}>
            <img src={logoUrl || '/brand/loop-logo.jpg'} alt="Logo" className="w-full h-full object-contain" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900">{schoolName}</h1>
          <p className="text-slate-500 mt-1">School Management System</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 shadow-lg shadow-slate-900/5">
          <h2 className="text-xl font-semibold text-slate-900 mb-1">Create your password</h2>
          <p className="text-sm text-slate-500 mb-6">Choose a password to secure your account.</p>

          {done ? (
            <div className="text-center py-6">
              <CheckCircle2 className="w-10 h-10 text-brand-indigo mx-auto mb-3" />
              <p className="text-slate-900 font-medium">Password set successfully!</p>
              <p className="text-sm text-slate-500 mt-1">Taking you to your dashboard…</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-xl">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">New Password</label>
                <div className="relative">
                  <input
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className={`${inputClass} pr-12`}
                    placeholder="At least 6 characters"
                    autoFocus
                  />
                  <button type="button" onClick={() => setShow(s => !s)} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700" aria-label={show ? 'Hide password' : 'Show password'}>
                    {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Confirm Password</label>
                <input
                  type={show ? 'text' : 'password'}
                  value={confirm}
                  onChange={e => setConfirm(e.target.value)}
                  className={inputClass}
                  placeholder="Re-enter password"
                />
              </div>
              <button type="submit" disabled={saving} className={primaryBtnClass}>
                {saving ? 'Saving…' : 'Set Password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
