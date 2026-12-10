import { Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { navigate } from '../hooks/useLocation';

const BILLING_ROLES = new Set(['super_admin', 'admin']);

export function isPlanLimitError(message?: string | null): boolean {
  return !!message && /student limit reached/i.test(message);
}

/** Upgrade call-to-action: admins go to Billing, everyone else is told who to ask. */
export default function UpgradeLink({ className = '' }: { className?: string }) {
  const { profile } = useAuth();
  const canUpgrade = !!profile && BILLING_ROLES.has(profile.role);

  if (!canUpgrade) {
    return <span className={`text-xs ${className}`}>Ask your school administrator to upgrade the plan.</span>;
  }
  return (
    <button
      type="button"
      onClick={() => navigate('/billing')}
      className={`inline-flex items-center gap-1.5 text-xs font-semibold underline underline-offset-2 hover:opacity-80 ${className}`}
    >
      <Sparkles className="w-3.5 h-3.5" /> Upgrade plan
    </button>
  );
}
