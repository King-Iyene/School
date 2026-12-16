import { useEffect, useState } from 'react';
import { Copy, Check, Loader2, ShieldCheck, AlertTriangle, Trash2, Zap, CheckCircle2, Star } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { payApi } from '../../lib/paymentsApi';
import { API_BASE_URL } from '../../lib/apiUrl';
import Badge from '../../components/common/Badge';
import Modal from '../../components/common/Modal';
import { REMOTE_GATEWAY_LOGOS } from '../../lib/gatewayLogos';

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

const BLURB: Record<string, string> = {
  paystack: 'Cards, bank transfer, USSD and more',
  flutterwave: 'Cards, bank transfer, USSD, mobile money',
  monnify: 'Cards and instant bank transfer',
  squad: 'Cards, bank transfer and USSD',
  remita: 'Pay with RRR — cards and bank',
  opay: 'OPay wallet, cards and transfer',
};

const INPUT = 'bg-app-surface text-app-text border border-app-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-app-primary/30 w-full';
const BTN = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors disabled:opacity-50';

const LOCAL_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'svg'];

/**
 * Logo sources, in order: a file saved in /public/gateways/<provider>.<ext>, then the
 * online copy in lib/gatewayLogos.ts, then a plain name tile.
 */
function GatewayLogo({ provider, label, className = 'h-12' }: { provider: string; label: string; className?: string }) {
  const sources = [
    ...LOCAL_EXTENSIONS.map((ext) => `/gateways/${provider}.${ext}`),
    ...(REMOTE_GATEWAY_LOGOS[provider] ? [REMOTE_GATEWAY_LOGOS[provider]] : []),
  ];
  const [attempt, setAttempt] = useState(0);
  if (attempt >= sources.length) {
    return <div className={`${className} px-4 self-start inline-flex items-center rounded-xl bg-app-surface-alt border border-app-border font-bold text-app-text`}>{label}</div>;
  }
  return (
    <img
      key={attempt}
      src={sources[attempt]}
      alt={label}
      referrerPolicy="no-referrer"
      style={{ backgroundColor: '#ffffff' }}
      className={`${className} w-auto max-w-[200px] object-contain self-start rounded-lg p-1`}
      onError={() => setAttempt((n) => n + 1)}
    />
  );
}

export default function PaymentGateways() {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [meta, setMeta] = useState({ encryptionConfigured: true, planAllowed: true, schoolId: '' });
  const [txs, setTxs] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openProvider, setOpenProvider] = useState<string | null>(null);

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

  const disabled = !meta.planAllowed || !meta.encryptionConfigured;
  const connected = gateways.filter((g) => g.is_enabled);
  const defaultGw = connected.find((g) => g.is_default) ?? connected[0];
  const defaultInfo = providers.find((p) => p.provider === defaultGw?.provider);
  const openInfo = providers.find((p) => p.provider === openProvider);

  return (
    <div className="space-y-5 w-full">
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

      {/* Which gateway parents pay with by default */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-app-border bg-app-surface p-4">
        <div className="flex items-center gap-3">
          <Star className="w-5 h-5 text-app-primary" />
          {defaultInfo && defaultGw ? (
            <div className="flex items-center gap-3">
              <span className="text-sm text-app-text-muted">Default gateway</span>
              <GatewayLogo provider={defaultInfo.provider} label={defaultInfo.label} className="h-8" />
              <Badge label={`${defaultGw.mode} mode`} variant={defaultGw.mode === 'live' ? 'success' : 'warning'} />
            </div>
          ) : (
            <span className="text-sm text-app-text-muted">No gateway connected yet — connect one below to start accepting online payments.</span>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs text-app-text-muted">
          <ShieldCheck className="w-4 h-4 text-app-primary" /> Keys are encrypted and can't be viewed again after saving
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {providers.map((p) => {
          const g = gateways.find((x) => x.provider === p.provider);
          const isConnected = !!g?.is_enabled;
          const hasKeys = !!g && Object.keys(g.public_config ?? {}).length > 0;
          return (
            <div key={p.provider} className={`relative flex flex-col gap-4 rounded-2xl border bg-app-surface p-5 shadow-sm ${isConnected ? 'border-emerald-300' : 'border-app-border'}`}>
              <div className="absolute top-3 right-3">
                {isConnected ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">
                    <CheckCircle2 className="w-3 h-3" /> Connected
                  </span>
                ) : hasKeys ? (
                  <span className="text-[11px] font-semibold text-app-text-muted bg-app-surface-alt border border-app-border rounded-full px-2 py-0.5">Not active</span>
                ) : null}
              </div>

              <GatewayLogo provider={p.provider} label={p.label} />
              <div className="flex-1">
                <div className="font-semibold text-app-text flex items-center gap-2">
                  {p.label} {p.beta && <Badge label="Beta" variant="warning" />}
                </div>
                <p className="text-xs text-app-text-muted mt-0.5">{BLURB[p.provider]}</p>
              </div>

              {isConnected && g && (
                <div className="flex items-center justify-between text-xs">
                  <Badge label={`${g.mode} mode`} variant={g.mode === 'live' ? 'success' : 'warning'} />
                  {g.is_default ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-app-primary"><Star className="w-3.5 h-3.5 fill-current" /> Default</span>
                  ) : (
                    <button className="text-app-text-muted hover:text-app-primary underline-offset-2 hover:underline"
                      onClick={async () => { try { await payApi('PUT', `/api/payments/gateways/${p.provider}`, { is_default: true }); await load(); } catch (e: any) { setError(e.message); } }}>
                      Set as default
                    </button>
                  )}
                </div>
              )}

              <button
                disabled={disabled}
                onClick={() => setOpenProvider(p.provider)}
                className={`${BTN} w-full ${isConnected || hasKeys ? 'border border-app-border text-app-text hover:bg-app-surface-alt' : 'bg-app-primary text-white hover:opacity-90'}`}
              >
                {isConnected || hasKeys ? 'Manage' : 'Connect'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="bg-app-surface rounded-2xl border border-app-border shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-app-border font-semibold text-app-text text-sm">Recent online payments</div>
        <div className="overflow-x-auto">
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

      <Modal isOpen={!!openInfo} onClose={() => setOpenProvider(null)} title={openInfo ? `${openInfo.label} settings` : ''} size="xl">
        {openInfo && (
          <ManageGateway
            key={openInfo.provider}
            info={openInfo}
            gateway={gateways.find((g) => g.provider === openInfo.provider)}
            schoolId={meta.schoolId}
            onChanged={load}
            onClose={() => setOpenProvider(null)}
          />
        )}
      </Modal>
    </div>
  );
}

function ManageGateway({ info, gateway, schoolId, onChanged, onClose }: {
  info: ProviderInfo; gateway?: Gateway; schoolId: string; onChanged: () => Promise<void> | void; onClose: () => void;
}) {
  const mode: Mode = gateway?.mode ?? 'test';
  const isConnected = !!gateway?.is_enabled;
  const [editMode, setEditMode] = useState<Mode>(mode);
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => { setForm({}); setMsg(null); }, [editMode]);

  const saved = gateway?.public_config?.[editMode];
  const webhookUrl = `${API_BASE_URL || window.location.origin}/api/payments/webhook/${info.provider}/${schoolId}`;
  const isDirty = Object.values(form).some((v) => v.trim());

  async function run(label: string, fn: () => Promise<any>, okText: string) {
    setBusy(label); setMsg(null);
    try {
      const r = await fn();
      if (r && r.ok === false) setMsg({ ok: false, text: r.message });
      else { setMsg({ ok: true, text: r?.message ?? okText }); await onChanged(); }
      return r;
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally { setBusy(''); }
  }

  const put = (body: Record<string, unknown>) => payApi('PUT', `/api/payments/gateways/${info.provider}`, body);

  const connectOrSave = () =>
    run('save', async () => {
      const r = await put({ [editMode]: form, ...(isConnected ? {} : { is_enabled: true, mode: editMode }) });
      setForm({});
      return r;
    }, isConnected ? 'Saved.' : `Connected in ${editMode} mode.`);

  const switchMode = (m: Mode) => {
    if (m === mode) return;
    if (m === 'live' && !window.confirm(`Switch ${info.label} to LIVE? Parents will pay real money to your ${info.label} account.`)) return;
    run('mode', () => put({ mode: m }), `Now in ${m} mode.`);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <GatewayLogo provider={info.provider} label={info.label} className="h-10" />
        <p className="text-xs text-app-text-muted flex-1">{info.help}</p>
      </div>

      {isConnected && gateway && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-app-border bg-app-surface-alt p-3">
          <div className="text-sm text-app-text">
            <div className="font-medium">Checkout mode</div>
            <div className="text-xs text-app-text-muted">Which keys parents' payments use right now</div>
          </div>
          <div className="inline-flex rounded-xl border border-app-border overflow-hidden text-xs font-semibold">
            {(['test', 'live'] as Mode[]).map((m) => (
              <button key={m} disabled={!!busy} onClick={() => switchMode(m)}
                className={`px-4 py-1.5 capitalize ${mode === m ? (m === 'live' ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white') : 'bg-app-surface text-app-text-muted'}`}>{m}</button>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="flex gap-2 text-xs mb-3">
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
                  value={form[f.key] ?? ''}
                  placeholder={current ? (f.secret ? 'Leave blank to keep saved key' : String(current)) : f.placeholder}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                />
              </div>
            );
          })}
        </div>
        {!isConnected && (
          <p className="text-xs text-app-text-muted mt-2">
            Start with your <strong>test</strong> keys. You can add live keys later and switch the checkout mode once you're ready.
          </p>
        )}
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

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button className={`${BTN} bg-app-primary text-white hover:opacity-90`} disabled={!!busy || !isDirty} onClick={connectOrSave}>
          {busy === 'save' && <Loader2 className="w-4 h-4 animate-spin" />}
          {isConnected ? `Save ${editMode} keys` : 'Connect'}
        </button>
        <button className={`${BTN} border border-app-border text-app-text`} disabled={!!busy || !saved}
          onClick={() => run('test', () => payApi('POST', `/api/payments/gateways/${info.provider}/test`, { mode: editMode }), 'OK')}>
          {busy === 'test' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />} Test connection
        </button>
        {isConnected && gateway && !gateway.is_default && (
          <button className={`${BTN} border border-app-border text-app-text`} disabled={!!busy} onClick={() => run('default', () => put({ is_default: true }), 'Set as default.')}>
            <Star className="w-4 h-4" /> Make default
          </button>
        )}
        {gateway && (
          <>
            {isConnected ? (
              <button className={`${BTN} border border-app-border text-app-text`} disabled={!!busy} onClick={() => run('pause', () => put({ is_enabled: false }), 'Paused — parents will no longer see this option.')}>
                Pause
              </button>
            ) : (
              <button className={`${BTN} border border-app-border text-app-text`} disabled={!!busy} onClick={() => run('resume', () => put({ is_enabled: true }), 'Connected.')}>
                Activate
              </button>
            )}
            <button className={`${BTN} text-red-600 border border-red-200 ml-auto`} disabled={!!busy}
              onClick={async () => {
                if (!window.confirm(`Disconnect ${info.label} and delete its saved keys?`)) return;
                const r = await run('del', () => payApi('DELETE', `/api/payments/gateways/${info.provider}`), 'Disconnected.');
                if (r?.ok) onClose();
              }}>
              <Trash2 className="w-4 h-4" /> Disconnect
            </button>
          </>
        )}
      </div>
    </div>
  );
}
