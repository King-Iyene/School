import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { payApi } from '../../lib/paymentsApi';

type State = { phase: 'checking' } | { phase: 'success'; amount?: number; receiptNo?: string; message?: string } | { phase: 'failed'; message: string } | { phase: 'pending' };

/** Landing page after the gateway checkout. Confirms the payment server-side — the URL alone proves nothing. */
export default function PaymentCallback() {
  // Some gateways append their own params with a second '?', so cut the reference at the first separator.
  const reference = (new URLSearchParams(window.location.search).get('ref') ?? '').split(/[?&]/)[0];
  const [state, setState] = useState<State>({ phase: 'checking' });

  useEffect(() => {
    if (!reference) { setState({ phase: 'failed', message: 'Missing payment reference.' }); return; }
    let cancelled = false;
    (async () => {
      // Gateways can take a few seconds to mark a payment as complete.
      for (let attempt = 0; attempt < 6 && !cancelled; attempt++) {
        try {
          const r = await payApi('POST', '/api/payments/verify', { reference });
          if (r.status === 'success') return setState({ phase: 'success', amount: r.amount, receiptNo: r.receiptNo, message: r.message });
          if (r.status === 'failed') return setState({ phase: 'failed', message: r.message || 'Payment was not completed.' });
        } catch (e: any) {
          if (attempt === 5) return setState({ phase: 'failed', message: e.message });
        }
        await new Promise((res) => setTimeout(res, 2500));
      }
      if (!cancelled) setState({ phase: 'pending' });
    })();
    return () => { cancelled = true; };
  }, [reference]);

  const goFees = () => { window.location.href = '/fees'; };

  return (
    <div className="max-w-md mx-auto mt-16 bg-app-surface border border-app-border rounded-2xl shadow-sm p-8 text-center space-y-4">
      {state.phase === 'checking' && (<><Loader2 className="w-10 h-10 mx-auto animate-spin text-app-primary" /><p className="text-app-text">Confirming your payment…</p></>)}
      {state.phase === 'success' && (
        <>
          <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-500" />
          <h2 className="text-lg font-bold text-app-text">Payment received</h2>
          {state.amount !== undefined && <p className="text-app-text">₦{state.amount.toLocaleString()}</p>}
          {state.receiptNo && <p className="text-sm text-app-text-muted">Receipt: <span className="font-mono">{state.receiptNo}</span></p>}
          {state.message && <p className="text-sm text-app-text-muted">{state.message}</p>}
        </>
      )}
      {state.phase === 'failed' && (<><XCircle className="w-12 h-12 mx-auto text-red-500" /><h2 className="text-lg font-bold text-app-text">Payment not completed</h2><p className="text-sm text-app-text-muted">{state.message}</p></>)}
      {state.phase === 'pending' && (<><Loader2 className="w-10 h-10 mx-auto text-amber-500" /><h2 className="text-lg font-bold text-app-text">Still processing</h2><p className="text-sm text-app-text-muted">Your bank hasn't confirmed yet. If you were charged, the payment will appear in your fee history shortly — you don't need to pay again.</p></>)}
      <button onClick={goFees} className="px-4 py-2 rounded-xl text-sm font-medium bg-app-primary text-white hover:opacity-90">Back to fees</button>
    </div>
  );
}
