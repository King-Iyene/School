import { useEffect, useState } from 'react';
import { CreditCard, Check, AlertTriangle, Loader2, Receipt, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useTenantSettings } from '../../context/TenantContext';
import { apiUrl } from '../../lib/apiUrl';
import { PLAN_LABELS, PLAN_PRICES_NGN, PLAN_STUDENT_LIMITS, PLAN_ORDER } from '../../lib/planFeatures';
import type { PlanTier } from '../../lib/types';

declare global {
  interface Window {
    PaystackPop?: { setup: (opts: Record<string, unknown>) => { openIframe: () => void } };
  }
}

// Keep in sync with artifacts/api-server/src/routes/billing.ts — a small,
// fully-refunded hold used only to save/replace the card on file.
const CARD_VERIFICATION_AMOUNT_NGN = 100;

const PLAN_BLURBS: Record<PlanTier, string> = {
  starter: 'Core academics, attendance, report cards and the parent/student portal.',
  premium: 'Everything in Starter, plus online payments, CBT, lesson plans, the library/store and bulk printing.',
  enterprise: 'Everything in Premium, plus HR/payroll, full accounting, transport, dormitory, security and white-labeling.',
};

interface BillingEvent {
  id: string;
  plan_tier: PlanTier;
  amount: number;
  currency: string;
  status: string;
  provider_reference: string;
  created_at: string;
}

interface SavedCard {
  brand: string | null;
  last4: string | null;
  expMonth: string | null;
  expYear: string | null;
  bank: string | null;
}

function cardBrandLabel(brand: string | null) {
  if (!brand) return 'Card';
  const b = brand.trim().toLowerCase();
  const known: Record<string, string> = { visa: 'Visa', mastercard: 'Mastercard', verve: 'Verve', amex: 'American Express' };
  return known[b] ?? b.charAt(0).toUpperCase() + b.slice(1);
}

function isCardExpired(card: SavedCard) {
  const m = Number(card.expMonth);
  const y = Number(card.expYear);
  if (!m || !y) return false;
  const now = new Date();
  return y < now.getFullYear() || (y === now.getFullYear() && m < now.getMonth() + 1);
}

function loadPaystackScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.PaystackPop) { resolve(); return; }
    const script = document.createElement('script');
    script.src = 'https://js.paystack.co/v1/inline.js';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load payment gateway. Check your connection and try again.'));
    document.body.appendChild(script);
  });
}

function formatNaira(amount: number) {
  return `₦${amount.toLocaleString('en-NG')}`;
}

function daysUntil(iso: string | null) {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
}

function CardTile({ card, loading }: { card: SavedCard | null; loading: boolean }) {
  return (
    <div className="flex items-center gap-4 rounded-xl border border-app-border bg-app-surface-alt px-4 py-3 mb-3">
      <div className="w-10 h-10 rounded-lg bg-app-surface border border-app-border flex items-center justify-center flex-shrink-0">
        <CreditCard className="w-5 h-5 text-app-text-muted" />
      </div>
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin text-app-text-muted" />
      ) : card ? (
        <div className="min-w-0">
          <p className="text-sm font-semibold text-app-text">{cardBrandLabel(card.brand)} •••• {card.last4 ?? '••••'}</p>
          <p className={`text-xs ${isCardExpired(card) ? 'text-red-600 font-medium' : 'text-app-text-muted'}`}>
            {card.expMonth && card.expYear ? `${isCardExpired(card) ? 'Expired' : 'Expires'} ${card.expMonth}/${String(card.expYear).slice(-2)}` : 'Expiry unavailable'}
            {card.bank ? ` · ${card.bank}` : ''}
          </p>
        </div>
      ) : (
        <p className="text-sm text-app-text">Card on file</p>
      )}
    </div>
  );
}

export default function Billing() {
  const { tenant, settings, refresh } = useTenantSettings();
  const [events, setEvents] = useState<BillingEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [busyPlan, setBusyPlan] = useState<PlanTier | null>(null);
  const [cardBusy, setCardBusy] = useState(false);
  const [card, setCard] = useState<SavedCard | null>(null);
  const [secondaryCard, setSecondaryCard] = useState<SavedCard | null>(null);
  const [hasSecondary, setHasSecondary] = useState(false);
  const [cardLoading, setCardLoading] = useState(true);
  const [confirmRemove, setConfirmRemove] = useState<'primary' | 'secondary' | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!tenant?.id) return;
      const { data } = await supabase
        .from('tenant_billing_events')
        .select('*')
        .eq('tenant_id', tenant.id)
        .order('created_at', { ascending: false })
        .limit(25);
      if (!cancelled) {
        setEvents((data as BillingEvent[]) ?? []);
        setLoadingEvents(false);
      }
    })();
    return () => { cancelled = true; };
  }, [tenant?.id]);

  async function authedGet(path: string) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Your session has expired — please sign in again.');
    const res = await fetch(apiUrl(path), { headers: { Authorization: `Bearer ${session.access_token}` } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Request failed');
    return data;
  }

  async function loadCard() {
    setCardLoading(true);
    try {
      const data = await authedGet('/api/billing/card');
      setCard(data.card ?? null);
      setHasSecondary(!!data.hasSecondary);
      setSecondaryCard(data.secondaryCard ?? null);
    } catch {
      setCard(null);
      setHasSecondary(false);
      setSecondaryCard(null);
    } finally {
      setCardLoading(false);
    }
  }

  useEffect(() => {
    if (tenant?.id) loadCard();
  }, [tenant?.id, tenant?.paystack_authorization_code]);

  async function removeCard(slot: 'primary' | 'secondary') {
    setRemoveBusy(true);
    setMessage(null);
    try {
      const data = await authedFetch('/api/billing/remove-card', { slot });
      setMessage({ type: 'success', text: data.message || 'Card removed.' });
      setConfirmRemove(null);
      await refresh();
      await loadCard();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setRemoveBusy(false);
    }
  }

  async function makePrimary() {
    setRemoveBusy(true);
    setMessage(null);
    try {
      const data = await authedFetch('/api/billing/set-primary-card', {});
      setMessage({ type: 'success', text: data.message });
      await loadCard();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setRemoveBusy(false);
    }
  }

  async function authedFetch(path: string, body: Record<string, unknown>) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Your session has expired — please sign in again.');
    const res = await fetch(apiUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Request failed');
    return data;
  }

  async function changePlan(newPlanTier: PlanTier) {
    if (!tenant || newPlanTier === tenant.plan_tier) return;
    setBusyPlan(newPlanTier);
    setMessage(null);
    try {
      const data = await authedFetch('/api/billing/change-plan', { newPlanTier });
      setMessage({ type: 'success', text: data.message });
      await refresh();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusyPlan(null);
    }
  }

  async function updateCard(slot: 'primary' | 'secondary' = 'primary') {
    const platformKey = import.meta.env.VITE_PLATFORM_PAYSTACK_PUBLIC_KEY as string | undefined;
    if (!platformKey) {
      setMessage({ type: 'error', text: 'Payments are not configured for this deployment yet. Contact support.' });
      return;
    }
    setCardBusy(true);
    setMessage(null);
    try {
      await loadPaystackScript();
      const handler = window.PaystackPop!.setup({
        key: platformKey,
        email: settings.email || 'code@kdsquares.com',
        amount: CARD_VERIFICATION_AMOUNT_NGN * 100,
        currency: 'NGN',
        channels: ['card'],
        callback: (response: { reference: string }) => {
          authedFetch('/api/billing/update-card', { paystackReference: response.reference, slot })
            .then((data) => {
              setMessage({ type: 'success', text: data.message });
              refresh();
              loadCard();
            })
            .catch((err) => setMessage({ type: 'error', text: err.message }))
            .finally(() => setCardBusy(false));
        },
        onClose: () => setCardBusy(false),
      });
      handler.openIframe();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message });
      setCardBusy(false);
    }
  }

  if (!tenant) {
    return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-app-text-muted" /></div>;
  }

  const trialDaysLeft = tenant.status === 'trial' ? daysUntil(tenant.trial_ends_at) : null;
  const hasCard = !!tenant.paystack_authorization_code;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-app-text">Billing &amp; Subscription</h1>
        <p className="text-app-text-muted text-sm mt-1">Manage your plan, payment method and billing history.</p>
      </div>

      {message && (
        <div className={`rounded-xl px-4 py-3 text-sm ${message.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-600 border border-red-200'}`}>
          {message.text}
        </div>
      )}

      {tenant.status === 'past_due' && (
        <div className="rounded-xl px-4 py-3 text-sm bg-amber-50 text-amber-800 border border-amber-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-semibold">Your last payment didn't go through.</p>
            <p className="mt-0.5">{tenant.last_payment_error || 'Please update your card to keep your subscription active.'} We'll retry automatically, but updating your card now avoids any interruption.</p>
          </div>
        </div>
      )}
      {tenant.status === 'suspended' && (
        <div className="rounded-xl px-4 py-3 text-sm bg-red-50 text-red-700 border border-red-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-semibold">Your account is currently suspended.</p>
            <p className="mt-0.5">{tenant.last_payment_error ? `Reason: ${tenant.last_payment_error}. ` : ''}Update your card below to reactivate immediately.</p>
          </div>
        </div>
      )}
      {tenant.status === 'trial' && trialDaysLeft !== null && (
        <div className="rounded-xl px-4 py-3 text-sm bg-brand-mint/10 text-brand-indigo dark:text-brand-mint border border-brand-mint/30">
          {trialDaysLeft > 0
            ? `Your free trial ends in ${trialDaysLeft} day${trialDaysLeft === 1 ? '' : 's'}. ${hasCard ? "Your saved card will be charged automatically." : 'Add a card below so your subscription can continue.'}`
            : 'Your free trial has ended.'}
        </div>
      )}

      {/* Payment methods */}
      <div className="bg-app-surface border border-app-border rounded-2xl p-6 shadow-sm">
        <h2 className="font-semibold text-app-text flex items-center gap-2 mb-1"><CreditCard className="w-4 h-4" /> Payment Methods</h2>
        <p className="text-sm text-app-text-muted mb-5">Your subscription is charged automatically to your primary card.</p>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-app-text-muted mb-2">Primary card</p>
          {hasCard ? <CardTile card={card} loading={cardLoading} /> : <p className="text-sm text-app-text-muted mb-3">No card on file yet.</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => updateCard('primary')}
              disabled={cardBusy || removeBusy}
              className="px-5 py-2.5 bg-app-primary hover:opacity-90 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors"
            >
              {cardBusy ? 'Opening secure payment…' : hasCard ? 'Update Card' : 'Add Card'}
            </button>
            {hasCard && (
              <button
                onClick={() => setConfirmRemove('primary')}
                disabled={cardBusy || removeBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-app-border text-sm font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-50 rounded-xl transition-colors"
              >
                <Trash2 className="w-4 h-4" /> Remove
              </button>
            )}
          </div>
        </div>

        {hasCard && (
          <div className="border-t border-app-border mt-6 pt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-app-text-muted mb-1">Backup card</p>
            <p className="text-xs text-app-text-muted mb-3">Charged automatically if your primary card is declined.</p>
            {hasSecondary ? <CardTile card={secondaryCard} loading={cardLoading} /> : <p className="text-sm text-app-text-muted mb-3">No backup card added.</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => updateCard('secondary')}
                disabled={cardBusy || removeBusy}
                className="px-5 py-2.5 bg-app-surface border border-app-border hover:border-brand-indigo text-app-text text-sm font-semibold rounded-xl disabled:opacity-50 transition-colors"
              >
                {cardBusy ? 'Opening secure payment…' : hasSecondary ? 'Replace Backup' : 'Add Backup Card'}
              </button>
              {hasSecondary && (
                <>
                  <button
                    onClick={makePrimary}
                    disabled={cardBusy || removeBusy}
                    className="px-4 py-2.5 border border-app-border text-sm font-semibold text-app-text hover:bg-app-surface-alt disabled:opacity-50 rounded-xl transition-colors"
                  >
                    Make Primary
                  </button>
                  <button
                    onClick={() => setConfirmRemove('secondary')}
                    disabled={cardBusy || removeBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-app-border text-sm font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-50 rounded-xl transition-colors"
                  >
                    <Trash2 className="w-4 h-4" /> Remove
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {hasCard && confirmRemove && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 dark:bg-red-500/10 dark:border-red-500/30 px-4 py-3">
            <p className="text-sm text-red-700 dark:text-red-300">
              {confirmRemove === 'secondary'
                ? 'Remove your backup card?'
                : hasSecondary
                  ? 'Remove your primary card? Your backup card will become your primary card.'
                  : "Remove this card? Without a card on file your subscription can't renew automatically, and your account will be locked if a payment is due."}
            </p>
            <div className="flex items-center gap-2 mt-3">
              <button
                onClick={() => removeCard(confirmRemove)}
                disabled={removeBusy}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                {removeBusy ? 'Removing…' : 'Yes, remove card'}
              </button>
              <button
                onClick={() => setConfirmRemove(null)}
                disabled={removeBusy}
                className="px-4 py-2 border border-app-border text-sm font-semibold text-app-text hover:bg-app-surface-alt rounded-lg transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Plans */}
      <div className="bg-app-surface border border-app-border rounded-2xl p-6 shadow-sm">
        <h2 className="font-semibold text-app-text mb-4">Plan</h2>
        <div className="grid sm:grid-cols-3 gap-4">
          {PLAN_ORDER.map((tier) => {
            const isCurrent = tier === tenant.plan_tier;
            const isPending = tier === tenant.pending_plan_tier;
            return (
              <div
                key={tier}
                className={`rounded-xl border p-4 flex flex-col ${isCurrent ? 'border-brand-indigo ring-2 ring-brand-indigo/20' : 'border-app-border'}`}
              >
                <p className="font-bold text-app-text">{PLAN_LABELS[tier]}</p>
                <p className="text-2xl font-bold text-app-text mt-1">{formatNaira(PLAN_PRICES_NGN[tier])}<span className="text-sm font-normal text-app-text-muted">/mo</span></p>
                <p className="text-xs text-app-text-muted mt-2 flex-1">{PLAN_BLURBS[tier]}</p>
                <p className="text-xs text-app-text-muted mt-2">
                  Up to {PLAN_STUDENT_LIMITS[tier] === null ? 'unlimited' : PLAN_STUDENT_LIMITS[tier]} students
                </p>
                {isCurrent ? (
                  <div className="mt-4 flex items-center gap-1.5 text-emerald-600 text-sm font-semibold">
                    <Check className="w-4 h-4" /> Current plan
                  </div>
                ) : isPending ? (
                  <p className="mt-4 text-xs text-amber-600 font-medium">Starts next billing cycle</p>
                ) : (
                  <button
                    onClick={() => changePlan(tier)}
                    disabled={busyPlan !== null}
                    className="bg-app-surface text-app-text mt-4 px-4 py-2 border border-app-border hover:border-brand-indigo dark:hover:border-brand-violet hover:text-brand-indigo dark:hover:text-brand-violet disabled:opacity-50 text-app-text text-sm font-semibold rounded-lg transition-colors"
                  >
                    {busyPlan === tier ? 'Updating…' : PLAN_ORDER.indexOf(tier) > PLAN_ORDER.indexOf(tenant.plan_tier) ? 'Upgrade' : 'Downgrade'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Transactions */}
      <div className="bg-app-surface border border-app-border rounded-2xl p-6 shadow-sm">
        <h2 className="font-semibold text-app-text flex items-center gap-2 mb-4"><Receipt className="w-4 h-4" /> Billing History</h2>
        {loadingEvents ? (
          <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-app-text-muted" /></div>
        ) : events.length === 0 ? (
          <p className="text-sm text-app-text-muted">No transactions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-app-text-muted border-b border-app-border">
                  <th className="font-medium py-2 pr-4">Date</th>
                  <th className="font-medium py-2 pr-4">Plan</th>
                  <th className="font-medium py-2 pr-4">Amount</th>
                  <th className="font-medium py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev.id} className="border-b border-app-border/50 last:border-0">
                    <td className="py-2 pr-4 text-app-text-muted">{new Date(ev.created_at).toLocaleDateString()}</td>
                    <td className="py-2 pr-4 text-app-text-muted">{PLAN_LABELS[ev.plan_tier]}</td>
                    <td className="py-2 pr-4 text-app-text-muted">{ev.currency === 'NGN' ? formatNaira(ev.amount) : `${ev.currency} ${ev.amount}`}</td>
                    <td className="py-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${ev.status === 'success' ? 'bg-emerald-50 text-emerald-600' : ev.status === 'failed' ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-app-text-muted'}`}>
                        {ev.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
