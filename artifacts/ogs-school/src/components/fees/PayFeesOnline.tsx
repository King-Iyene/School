import { useEffect, useState } from 'react';
import { CreditCard, Loader2 } from 'lucide-react';
import { payApi } from '../../lib/paymentsApi';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

interface Item { feesMasterId: string; name: string; term: string; dueDate: string | null; amount: number; paid: number; balance: number }
interface Option { provider: string; label: string; mode: 'test' | 'live'; isDefault: boolean }

/** "Pay online" card for a parent/student: pick an outstanding fee, pick a gateway, go to checkout. */
export default function PayFeesOnline({ studentId }: { studentId: string }) {
  const { profile } = useAuth();
  const [options, setOptions] = useState<Option[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [provider, setProvider] = useState('');
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setItems([]); setError('');
    (async () => {
      try {
        const o = await payApi<{ gateways: Option[] }>('GET', '/api/payments/options');
        if (cancelled || !o.gateways.length) { if (!cancelled) setOptions([]); return; }
        // Re-check recent unfinished payments (covers payers who closed the page before returning to Loop).
        if (profile?.id) {
          const since = new Date(Date.now() - 3 * 86400000).toISOString();
          const { data: pending } = await supabase.from('gateway_transactions').select('reference')
            .eq('initiated_by', profile.id).eq('status', 'pending').gte('created_at', since).limit(3);
          await Promise.all((pending ?? []).map((t: any) => payApi('POST', '/api/payments/verify', { reference: t.reference }).catch(() => null)));
        }
        setOptions(o.gateways);
        setProvider(o.gateways[0].provider);
        const r = await payApi<{ items: Item[] }>('GET', `/api/payments/outstanding?studentId=${encodeURIComponent(studentId)}`);
        if (!cancelled) setItems(r.items.filter((i) => i.balance > 0));
      } catch { /* online payments are optional — stay hidden if anything fails */ }
    })();
    return () => { cancelled = true; };
  }, [studentId, profile?.id]);

  if (!options.length || !items.length) return null;
  const testMode = options.find((o) => o.provider === provider)?.mode === 'test';

  async function pay(item: Item) {
    const amount = Number(amounts[item.feesMasterId] ?? item.balance);
    setBusy(item.feesMasterId); setError('');
    try {
      const r = await payApi<{ checkoutUrl?: string; post?: { url: string; fields: Record<string, string> } }>('POST', '/api/payments/initialize', {
        provider, studentId, feesMasterId: item.feesMasterId, amount,
        returnUrl: `${window.location.origin}/payment/callback`,
      });
      if (r.post) {
        // Some gateways (Remita) need the browser to POST a form to start checkout.
        const form = document.createElement('form');
        form.method = 'POST'; form.action = r.post.url;
        Object.entries(r.post.fields).forEach(([k, v]) => {
          const input = document.createElement('input');
          input.type = 'hidden'; input.name = k; input.value = v; form.appendChild(input);
        });
        document.body.appendChild(form);
        form.submit();
      } else if (r.checkoutUrl) {
        window.location.href = r.checkoutUrl;
      }
    } catch (e: any) {
      setError(e.message); setBusy('');
    }
  }

  return (
    <div className="bg-app-surface rounded-2xl border border-app-border shadow-sm p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-app-text"><CreditCard className="w-4 h-4 text-app-primary" /> Pay fees online</div>
        {options.length > 1 && (
          <select value={provider} onChange={(e) => setProvider(e.target.value)} className="border border-app-border rounded-xl px-3 py-1.5 text-sm bg-app-surface">
            {options.map((o) => <option key={o.provider} value={o.provider}>{o.label}</option>)}
          </select>
        )}
      </div>
      {testMode && <div className="text-xs rounded-lg bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2">Test mode — no real money will be charged.</div>}
      {error && <div className="text-sm text-red-600">{error}</div>}
      <div className="divide-y divide-app-border">
        {items.map((i) => (
          <div key={i.feesMasterId} className="py-3 flex flex-wrap items-center gap-3 justify-between">
            <div>
              <div className="text-sm font-medium text-app-text">{i.name}{i.term ? ` · ${i.term}` : ''}</div>
              <div className="text-xs text-app-text-muted">
                Balance ₦{i.balance.toLocaleString()}{i.paid > 0 ? ` (paid ₦${i.paid.toLocaleString()} of ₦${i.amount.toLocaleString()})` : ''}
                {i.dueDate ? ` · due ${new Date(i.dueDate).toLocaleDateString()}` : ''}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number" min={100} max={i.balance} step="0.01"
                value={amounts[i.feesMasterId] ?? String(i.balance)}
                onChange={(e) => setAmounts({ ...amounts, [i.feesMasterId]: e.target.value })}
                className="w-28 border border-app-border rounded-xl px-3 py-1.5 text-sm bg-app-surface text-app-text"
              />
              <button disabled={!!busy} onClick={() => pay(i)}
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl text-sm font-medium bg-app-primary text-white hover:opacity-90 disabled:opacity-50">
                {busy === i.feesMasterId && <Loader2 className="w-4 h-4 animate-spin" />} Pay
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
