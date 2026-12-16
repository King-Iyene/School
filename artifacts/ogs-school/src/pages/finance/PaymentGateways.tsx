import { useEffect, useState } from 'react';
import { CreditCard, Copy, Check, Loader2, ShieldCheck, AlertTriangle, Trash2, Zap } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { payApi } from '../../lib/paymentsApi';
import { API_BASE_URL } from '../../lib/apiUrl';
import Badge from '../../components/common/Badge';

type Mode = 'test' | 'live';
interface Field { key: string; label: string; secret: boolean; required: boolean; placeholder: string }
interface ProviderInfo { provider: string; label: string; help: string; fields: Field[]; webhook: boolean; beta: boolean }
interface Gateway {
  provider: string; mode: Mode; is_enabled: boolean; is_default: boolean;
  public_config: Partial<Record<Mode, Record<string, any>>>;
}
interface Tx {
  id: string; provider: string; mode: Mode; reference: string; amount: number; status: string;
  payer_name: string | null; created_at: string; failure_reason: string | null;
}

const INPUT = 'bg-app-surface text-app-text border border-app-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-app-primary/30 w-full';
const BTN = 'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors disabled:opacity-50';

export default function PaymentGateways() {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [meta, setMeta] = useState({ encryptionConfigured: true, planAllowed: true, schoolId: '' });
  const [txs, setTxs] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    try {
      const d = await payApi('GET', '/api/payments/gateways');
      setProviders(d.providers);
      setGateways(d.gateways);
      setMeta({ encryptionConfigured: d.encryptionConfigured, planAllowed: d.planAllowed, schoolId: d.schoolId });
      const { data } = await supabase.from('gateway_transactions').select('*').order('created_at', { ascending: false }).limit(25);
      setTxs((data as Tx[]) ?? []);
      setError('');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  if (loading) return <div className="p-8 text-app-text-muted">Loading…</div>;

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold text-app-text">Payment Gateways</h2>
        <p className="text-app-text-muted text-sm">
          Connect your school's own payment account so parents can pay fees online and the money goes straight to you.
        </p>
      </div>

      {error && <div className="p-3 rounded-xl border border-red-300 bg-red-50 text-red-700 text-sm">{error}</div>}
      {!meta.planAllowed && (
        <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-sm">Online payments are available on the Premium plan and above.</div>
      )}
      {!meta.encryptionConfigured && (
        <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-sm flex gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          Secure key storage isn't switched on yet. The platform owner needs to add <code className="font-mono">GATEWAY_ENCRYPTION_KEY</code> to the API server's environment before keys can be saved.
        </div>
      )}

      <div className="p-3 rounded-xl border border-app-border bg-app-surface-alt text-sm text-app-text-muted flex gap-2">
        <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-app-primary" />
        <span>
          Secret keys are encrypted and can never be viewed again after saving. <strong>Test mode</strong> uses sandbox money — payments made
          in test mode are recorded as <em>pending</em> so they never count as real fees. Switch to <strong>Live</strong> only when your gateway account is approved.
        </span>
      </div>

      {providers.map((p) => (
        <GatewayCard
          key={p.provider}
          info={p}
          gateway={gateways.find((g) => g.provider === p.provider)}
          schoolId={meta.schoolId}
          disabled={!meta.planAllowed || !meta.encryptionConfigured}
          onChanged={load}
        />
      ))}

      <div className="bg-app-surface rounded-2xl border border-app-border shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-app-border font-semibold text-app-text text-sm">Recent online payments</div>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-app-surface-alt text-left text-xs uppercase text-app-text-muted">
              <th className="px-5 py-2">Date</th><th className="px-5 py-2">Payer</th><th className="px-5 py-2">Gateway</th>
              <th className="px-5 py-2">Amount</th><th className="px-5 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-app-border">
            {txs.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-6 text-app-text-muted">No online payments yet</td></tr>
            ) : txs.map((t) => (
              <tr key={t.id}>
                <td className="px-5 py-2 text-app-text-muted">{new Date(t.created_at).toLocaleString()}</td>
                <td className="px-5 py-2 text-app-text">{t.payer_name || '—'}</td>
                <td className="px-5 py-2 capitalize">{t.provider} {t.mode === 'test' && <span className="text-[10px] font-bold text-amber-600">TEST</span>}</td>
                <td className="px-5 py-2 font-semibold">₦{Number(t.amount).toLocaleString()}</td>
                <td className="px-5 py-2"><Badge label={t.status} variant={t.status === 'success' ? 'success' : t.status === 'failed' ? 'error' : 'warning'} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function GatewayCard({ info, gateway, schoolId, disabled, onChanged }: {
  info: ProviderInfo; gateway?: Gateway; schoolId: string; disabled: boolean; onChanged: () => void;
}) {
  const mode: Mode = gateway?.mode ?? 'test';
  const [editMode, setEditMode] = useState<Mode>(mode);
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => { setEditMode(gateway?.mode ?? 'test'); }, [gateway?.mode]);
  useEffect(() => { setForm({}); setMsg(null); }, [editMode]);

  const saved = gateway?.public_config?.[editMode];
  const webhookUrl = `${API_BASE_URL || window.location.origin}/api/payments/webhook/${info.provider}/${schoolId}`;

  async function call(label: string, fn: () => Promise<any>, okText?: string) {
    setBusy(label); setMsg(null);
    try {
      const r = await fn();
      if (r && r.ok === false) setMsg({ ok: false, text: r.message });
      else setMsg({ ok: true, text: r?.message ?? okText ?? 'Saved.' });
      onChanged();
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally { setBusy(''); }
  }

  const save = (extra: Record<string, unknown> = {}) =>
    call('save', async () => {
      const r = await payApi('PUT', `/api/payments/gateways/${info.provider}`, { [editMode]: form, ...extra });
      setForm({});
      return r;
    });

  const switchMode = (m: Mode) => {
    if (m === 'live' && !window.confirm(`Switch ${info.label} to LIVE? Parents will pay real money to your ${info.label} account.`)) return;
    call('mode', () => payApi('PUT', `/api/payments/gateways/${info.provider}`, { mode: m }), `Now in ${m} mode.`);
  };

  const isDirty = Object.values(form).some((v) => v.trim());

  return (
    <div className="bg-app-surface rounded-2xl border border-app-border shadow-sm p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="bg-app-primary/10 p-2.5 rounded-xl"><CreditCard className="w-5 h-5 text-app-primary" /></div>
          <div>
            <div className="font-semibold text-app-text flex items-center gap-2">
              {info.label}
              {info.beta && <Badge label="Beta" variant="warning" />}
              {gateway?.is_enabled && <Badge label="Enabled" variant="success" />}
              {gateway?.is_default && <Badge label="Default" variant="info" />}
            </div>
            <div className="text-xs text-app-text-muted">{info.help}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-app-border overflow-hidden text-xs font-semibold" title="Mode used for real checkouts">
            {(['test', 'live'] as Mode[]).map((m) => (
              <button
                key={m} disabled={disabled || !!busy || !gateway} onClick={() => m !== mode && switchMode(m)}
                className={`px-3 py-1.5 capitalize ${mode === m ? (m === 'live' ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white') : 'bg-app-surface text-app-text-muted'} disabled:opacity-60`}
              >{m}</button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-app-text cursor-pointer">
            <input
              type="checkbox" checked={!!gateway?.is_enabled} disabled={disabled || !!busy}
              onChange={(e) => call('enable', () => payApi('PUT', `/api/payments/gateways/${info.provider}`, { is_enabled: e.target.checked }), e.target.checked ? 'Enabled.' : 'Disabled.')}
            /> Enabled
          </label>
        </div>
      </div>

      <div className="flex gap-2 text-xs">
        {(['test', 'live'] as Mode[]).map((m) => (
          <button key={m} onClick={() => setEditMode(m)}
            className={`px-3 py-1.5 rounded-lg border capitalize ${editMode === m ? 'border-app-primary text-app-primary bg-app-primary/5' : 'border-app-border text-app-text-muted'}`}>
            {m} keys {gateway?.public_config?.[m] ? '✓' : ''}
          </button>
        ))}
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        {info.fields.map((f) => {
          const current = f.secret
            ? (f.key === 'secret_key' ? saved?.secret_hint : saved?.webhook_hash_set ? 'saved' : '')
            : saved?.[f.key];
          return (
            <div key={f.key}>
              <label className="block text-xs font-medium text-app-text-muted mb-1">
                {f.label}{f.required ? ' *' : ''} {current && <span className="text-emerald-600">• {f.secret ? `saved ${current}` : 'saved'}</span>}
              </label>
              <input
                className={INPUT} type={f.secret ? 'password' : 'text'} autoComplete="off" spellCheck={false}
                value={form[f.key] ?? ''} disabled={disabled}
                placeholder={current ? (f.secret ? 'Leave blank to keep saved key' : String(current)) : f.placeholder}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              />
            </div>
          );
        })}
      </div>

      {info.webhook ? (
        <div className="text-xs text-app-text-muted">
          <span className="font-medium">Webhook URL</span> (paste in your {info.label} dashboard so payments are confirmed even if the parent closes the page):
          <div className="flex items-center gap-2 mt-1">
            <code className="flex-1 bg-app-surface-alt border border-app-border rounded-lg px-2 py-1.5 font-mono break-all">{webhookUrl}</code>
            <button className="p-2 rounded-lg border border-app-border" onClick={() => { navigator.clipboard?.writeText(webhookUrl); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>
      ) : (
        <div className="text-xs text-app-text-muted">
          {info.label} payments are confirmed when the parent returns to Loop (and re-checked next time they open the Fees page). No webhook setup needed.
          {info.beta && <> This gateway is new — please complete a <strong>test payment</strong> in Test mode before going Live.</>}
        </div>
      )}

      {msg && <div className={`text-sm ${msg.ok ? 'text-emerald-600' : 'text-red-600'}`}>{msg.text}</div>}

      <div className="flex flex-wrap gap-2">
        <button className={`${BTN} bg-app-primary text-app-on-primary`} disabled={disabled || !!busy || !isDirty} onClick={() => save()}>
          {busy === 'save' && <Loader2 className="w-4 h-4 animate-spin" />} Save {editMode} keys
        </button>
        <button className={`${BTN} border border-app-border text-app-text`} disabled={disabled || !!busy || !saved}
          onClick={() => call('test', () => payApi('POST', `/api/payments/gateways/${info.provider}/test`, { mode: editMode }))}>
          {busy === 'test' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />} Test connection
        </button>
        {gateway?.is_enabled && !gateway.is_default && (
          <button className={`${BTN} border border-app-border text-app-text`} disabled={!!busy}
            onClick={() => call('default', () => payApi('PUT', `/api/payments/gateways/${info.provider}`, { is_default: true }), 'Set as default.')}>
            Make default
          </button>
        )}
        {gateway && (
          <button className={`${BTN} text-red-600 border border-red-200 ml-auto`} disabled={!!busy}
            onClick={() => window.confirm(`Remove ${info.label} and delete its saved keys?`) && call('del', () => payApi('DELETE', `/api/payments/gateways/${info.provider}`), 'Removed.')}>
            <Trash2 className="w-4 h-4" /> Remove
          </button>
        )}
      </div>
    </div>
  );
}
