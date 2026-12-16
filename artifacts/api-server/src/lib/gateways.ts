import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export type Provider = "paystack" | "flutterwave" | "monnify" | "squad" | "remita" | "opay";
export type Mode = "test" | "live";
export const PROVIDERS: Provider[] = ["paystack", "flutterwave", "monnify", "squad", "remita", "opay"];
export const isProvider = (v: unknown): v is Provider => PROVIDERS.includes(v as Provider);

export interface Creds {
  public_key?: string;
  secret_key?: string;
  /** Monnify */
  api_key?: string;
  contract_code?: string;
  /** Flutterwave: the "secret hash" set under Settings → Webhooks (optional). */
  webhook_hash?: string;
  /** Remita / OPay */
  merchant_id?: string;
  /** Remita */
  service_type_id?: string;
}

export interface FieldMeta { key: keyof Creds; label: string; secret: boolean; required: boolean; placeholder: string }
export interface ProviderMeta { label: string; fields: FieldMeta[]; help: string; webhook: boolean; beta?: boolean }

export const PROVIDER_META: Record<Provider, ProviderMeta> = {
  paystack: {
    label: "Paystack",
    webhook: true,
    help: "Dashboard → Settings → API Keys & Webhooks.",
    fields: [
      { key: "public_key", label: "Public key", secret: false, required: true, placeholder: "pk_test_… / pk_live_…" },
      { key: "secret_key", label: "Secret key", secret: true, required: true, placeholder: "sk_test_… / sk_live_…" },
    ],
  },
  flutterwave: {
    label: "Flutterwave",
    webhook: true,
    help: "Dashboard → Settings → API Keys. Set a secret hash under Settings → Webhooks and paste it here too.",
    fields: [
      { key: "public_key", label: "Public key", secret: false, required: true, placeholder: "FLWPUBK_TEST-… / FLWPUBK-…" },
      { key: "secret_key", label: "Secret key", secret: true, required: true, placeholder: "FLWSECK_TEST-… / FLWSECK-…" },
      { key: "webhook_hash", label: "Webhook secret hash", secret: true, required: false, placeholder: "Optional — enables webhook confirmation" },
    ],
  },
  monnify: {
    label: "Monnify",
    webhook: true,
    help: "Monnify dashboard → Developer. Use the API key, secret key and contract code for the mode you are saving.",
    fields: [
      { key: "api_key", label: "API key", secret: false, required: true, placeholder: "MK_TEST_… / MK_PROD_…" },
      { key: "secret_key", label: "Secret key", secret: true, required: true, placeholder: "Secret key" },
      { key: "contract_code", label: "Contract code", secret: false, required: true, placeholder: "e.g. 2957982769" },
    ],
  },
  squad: {
    label: "Squad (GTCO)",
    webhook: true,
    help: "Squad dashboard → Profile → API & Webhooks. Sandbox keys start with sandbox_.",
    fields: [
      { key: "public_key", label: "Public key", secret: false, required: true, placeholder: "sandbox_pk_… / pk_…" },
      { key: "secret_key", label: "Secret key", secret: true, required: true, placeholder: "sandbox_sk_… / sk_…" },
    ],
  },
  remita: {
    label: "Remita",
    webhook: false,
    beta: true,
    help: "Merchant ID, Service Type ID and API key from your Remita account. Live credentials are issued by Remita after their test (UAT) sign-off — complete a test payment first.",
    fields: [
      { key: "merchant_id", label: "Merchant ID", secret: false, required: true, placeholder: "e.g. 2547916" },
      { key: "service_type_id", label: "Service Type ID", secret: false, required: true, placeholder: "e.g. 4430731" },
      { key: "secret_key", label: "API key", secret: true, required: true, placeholder: "Remita API key" },
    ],
  },
  opay: {
    label: "OPay",
    webhook: false,
    beta: true,
    help: "OPay Merchant Dashboard → Settings → API. You need the Merchant ID, Public key and Secret key for the mode you are saving.",
    fields: [
      { key: "merchant_id", label: "Merchant ID", secret: false, required: true, placeholder: "e.g. 256612345678901" },
      { key: "public_key", label: "Public key", secret: false, required: true, placeholder: "OPAYPUB…" },
      { key: "secret_key", label: "Secret key", secret: true, required: true, placeholder: "OPAYPRV…" },
    ],
  },
};

/** Reject keys that obviously belong to the other mode, so Test/Live can never be crossed by mistake. */
export function validateCreds(provider: Provider, mode: Mode, c: Creds, requireComplete: boolean): string | null {
  const meta = PROVIDER_META[provider];
  if (requireComplete) {
    for (const f of meta.fields) {
      if (f.required && !c[f.key]?.trim()) return `${meta.label} ${mode} mode: ${f.label} is required.`;
    }
  }
  const secret = c.secret_key?.trim() ?? "";
  const pub = c.public_key?.trim() ?? "";
  const api = c.api_key?.trim() ?? "";
  const bad = (what: string) => `${meta.label}: that ${what} doesn't look like a ${mode} key.`;
  switch (provider) {
    case "paystack":
      if (secret && !secret.startsWith(`sk_${mode}_`)) return bad("secret key");
      if (pub && !pub.startsWith(`pk_${mode}_`)) return bad("public key");
      break;
    case "flutterwave": {
      const isTest = (s: string) => /_TEST/i.test(s);
      if (secret && !/^FLWSECK/i.test(secret)) return "Flutterwave: secret key should start with FLWSECK.";
      if (secret && isTest(secret) !== (mode === "test")) return bad("secret key");
      if (pub && !/^FLWPUBK/i.test(pub)) return "Flutterwave: public key should start with FLWPUBK.";
      if (pub && isTest(pub) !== (mode === "test")) return bad("public key");
      break;
    }
    case "monnify":
      if (api && /MK_TEST/i.test(api) !== (mode === "test")) return bad("API key");
      break;
    case "squad":
      if (secret && secret.startsWith("sandbox_") !== (mode === "test")) return bad("secret key");
      if (pub && pub.startsWith("sandbox_") !== (mode === "test")) return bad("public key");
      break;
  }
  return null;
}

const T = () => AbortSignal.timeout(20000);
/** Remita answers payment-init as JSONP: jsonp ({...}) */
function parseJsonp(text: string): any {
  try { return JSON.parse(text.replace(/^\s*jsonp\s*\(/i, "").replace(/\)\s*;?\s*$/, "")); } catch { return {}; }
}
async function json(res: Response): Promise<any> {
  return res.json().catch(() => ({}));
}

const MONNIFY_BASE = (m: Mode) => (m === "test" ? "https://sandbox.monnify.com" : "https://api.monnify.com");
const SQUAD_BASE = (m: Mode) => (m === "test" ? "https://sandbox-api-d.squadco.com" : "https://api-d.squadco.com");

async function monnifyToken(mode: Mode, c: Creds): Promise<string> {
  const basic = Buffer.from(`${c.api_key}:${c.secret_key}`).toString("base64");
  const res = await fetch(`${MONNIFY_BASE(mode)}/api/v1/auth/login`, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}` },
    signal: T(),
  });
  const d = await json(res);
  const token = d?.responseBody?.accessToken;
  if (!res.ok || !token) throw new Error(d?.responseMessage || "Monnify rejected these credentials");
  return token;
}

export interface InitInput {
  reference: string;
  amount: number; // naira
  email: string;
  name: string;
  callbackUrl: string;
  description: string;
}

export interface InitResult {
  checkoutUrl?: string;
  /** Gateways that require the browser to POST a form (Remita). */
  post?: { url: string; fields: Record<string, string> };
}

const sha512 = (v: string) => createHash("sha512").update(v).digest("hex");
const REMITA_HOST = (m: Mode) => (m === "test" ? "https://remitademo.net" : "https://login.remita.net");
const REMITA_API = (m: Mode) => `${REMITA_HOST(m)}/remita/exapp/api/v1/send/api`;
/** Remita order ids are alphanumeric. */
const remitaOrderId = (reference: string) => reference.replace(/[^A-Za-z0-9]/g, "");

/** OPay has used more than one host per environment; try them in order on network failure. */
const OPAY_BASES = (m: Mode) =>
  m === "test"
    ? ["https://sandboxapi.opaycheckout.com", "https://testapi.opaycheckout.com"]
    : ["https://liveapi.opaycheckout.com", "https://api.opaycheckout.com"];

async function opayCall(mode: Mode, path: string, headers: Record<string, string>, body: string): Promise<{ res: Response; data: any }> {
  let lastErr: unknown;
  for (const base of OPAY_BASES(mode)) {
    try {
      const res = await fetch(`${base}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body, signal: T() });
      return { res, data: await json(res) };
    } catch (e) { lastErr = e; }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Could not reach OPay");
}

const opayStatusCall = (mode: Mode, c: Creds, reference: string) => {
  const body = JSON.stringify({ country: "NG", reference });
  const sig = createHmac("sha512", c.secret_key ?? "").update(body).digest("hex");
  return opayCall(mode, "/api/v1/international/cashier/status", { Authorization: `Bearer ${sig}`, MerchantId: c.merchant_id ?? "" }, body);
};

export async function initialize(provider: Provider, mode: Mode, c: Creds, i: InitInput): Promise<InitResult> {
  switch (provider) {
    case "paystack": {
      const res = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: { Authorization: `Bearer ${c.secret_key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: i.email, amount: Math.round(i.amount * 100), currency: "NGN",
          reference: i.reference, callback_url: i.callbackUrl,
          metadata: { description: i.description, payer: i.name },
        }),
        signal: T(),
      });
      const d = await json(res);
      if (!res.ok || !d?.data?.authorization_url) throw new Error(d?.message || "Paystack could not start the payment");
      return { checkoutUrl: d.data.authorization_url };
    }
    case "flutterwave": {
      const res = await fetch("https://api.flutterwave.com/v3/payments", {
        method: "POST",
        headers: { Authorization: `Bearer ${c.secret_key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          tx_ref: i.reference, amount: i.amount, currency: "NGN", redirect_url: i.callbackUrl,
          customer: { email: i.email, name: i.name },
          customizations: { title: "School fees", description: i.description },
        }),
        signal: T(),
      });
      const d = await json(res);
      if (!res.ok || !d?.data?.link) throw new Error(d?.message || "Flutterwave could not start the payment");
      return { checkoutUrl: d.data.link };
    }
    case "monnify": {
      const token = await monnifyToken(mode, c);
      const res = await fetch(`${MONNIFY_BASE(mode)}/api/v1/merchant/transactions/init-transaction`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: i.amount, customerName: i.name, customerEmail: i.email, paymentReference: i.reference,
          paymentDescription: i.description, currencyCode: "NGN", contractCode: c.contract_code,
          redirectUrl: i.callbackUrl, paymentMethods: ["CARD", "ACCOUNT_TRANSFER"],
        }),
        signal: T(),
      });
      const d = await json(res);
      if (!res.ok || !d?.responseBody?.checkoutUrl) throw new Error(d?.responseMessage || "Monnify could not start the payment");
      return { checkoutUrl: d.responseBody.checkoutUrl };
    }
    case "squad": {
      const res = await fetch(`${SQUAD_BASE(mode)}/transaction/initiate`, {
        method: "POST",
        headers: { Authorization: `Bearer ${c.secret_key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Math.round(i.amount * 100), email: i.email, currency: "NGN", initiate_type: "inline",
          transaction_ref: i.reference, callback_url: i.callbackUrl, customer_name: i.name,
        }),
        signal: T(),
      });
      const d = await json(res);
      if (!res.ok || !d?.data?.checkout_url) throw new Error(d?.message || "Squad could not start the payment");
      return { checkoutUrl: d.data.checkout_url };
    }
    case "remita": {
      const orderId = remitaOrderId(i.reference);
      const amount = String(i.amount);
      const token = sha512(`${c.merchant_id}${c.service_type_id}${orderId}${amount}${c.secret_key}`);
      const res = await fetch(`${REMITA_API(mode)}/echannelsvc/merchant/api/paymentinit`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `remitaConsumerKey=${c.merchant_id},remitaConsumerToken=${token}` },
        body: JSON.stringify({
          serviceTypeId: c.service_type_id, amount, orderId,
          payerName: i.name, payerEmail: i.email, payerPhone: "", description: i.description,
        }),
        signal: T(),
      });
      const d = parseJsonp(await res.text());
      const rrr = d?.RRR ?? d?.rrr;
      if (!rrr) throw new Error(d?.status || d?.message || "Remita could not generate a payment reference (RRR)");
      return {
        post: {
          url: `${REMITA_HOST(mode)}/remita/ecomm/finalize.reg`,
          fields: { merchantId: c.merchant_id!, hash: sha512(`${c.merchant_id}${rrr}${c.secret_key}`), rrr: String(rrr), responseurl: i.callbackUrl },
        },
      };
    }
    case "opay": {
      const body = JSON.stringify({
        country: "NG", reference: i.reference,
        amount: { total: Math.round(i.amount * 100), currency: "NGN" },
        returnUrl: i.callbackUrl, callbackUrl: i.callbackUrl, cancelUrl: i.callbackUrl, expireAt: 30,
        userInfo: { userId: i.reference, userEmail: i.email, userMobile: "", userName: i.name },
        product: { name: i.description.slice(0, 50) || "School fees", description: i.description },
      });
      const { res, data: d } = await opayCall(mode, "/api/v1/international/cashier/create", { Authorization: `Bearer ${c.public_key}`, MerchantId: c.merchant_id ?? "" }, body);
      const url = d?.data?.cashierUrl;
      if (!res.ok || !url) throw new Error(d?.message || "OPay could not start the payment");
      return { checkoutUrl: url };
    }
  }
}

export interface VerifyResult {
  status: "success" | "failed" | "pending";
  /** Amount actually paid, in naira. */
  amount?: number;
  providerReference?: string;
  message?: string;
}

export async function verify(provider: Provider, mode: Mode, c: Creds, reference: string): Promise<VerifyResult> {
  switch (provider) {
    case "paystack": {
      const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
        headers: { Authorization: `Bearer ${c.secret_key}` }, signal: T(),
      });
      const d = await json(res);
      if (res.status === 404 || /not found/i.test(String(d?.message ?? ""))) return { status: "pending", message: "Payment not found yet" };
      if (!res.ok) throw new Error(d?.message || "Paystack verification failed");
      const s = d?.data?.status;
      if (s === "success") return { status: "success", amount: Number(d.data.amount) / 100, providerReference: String(d.data.id ?? "") };
      if (s === "failed" || s === "abandoned" || s === "reversed") return { status: s === "abandoned" ? "pending" : "failed", message: d?.data?.gateway_response };
      return { status: "pending" };
    }
    case "flutterwave": {
      const res = await fetch(`https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`, {
        headers: { Authorization: `Bearer ${c.secret_key}` }, signal: T(),
      });
      const d = await json(res);
      if (res.status === 404 || /no transaction/i.test(String(d?.message ?? ""))) return { status: "pending", message: "Payment not found yet" };
      if (!res.ok) throw new Error(d?.message || "Flutterwave verification failed");
      const t = d?.data;
      if (t?.status === "successful" && (t.currency ?? "NGN") === "NGN") return { status: "success", amount: Number(t.amount), providerReference: String(t.id ?? "") };
      if (t?.status === "failed") return { status: "failed", message: t?.processor_response };
      return { status: "pending" };
    }
    case "monnify": {
      const token = await monnifyToken(mode, c);
      const res = await fetch(`${MONNIFY_BASE(mode)}/api/v2/merchant/transactions/query?paymentReference=${encodeURIComponent(reference)}`, {
        headers: { Authorization: `Bearer ${token}` }, signal: T(),
      });
      const d = await json(res);
      if (res.status === 404 || res.status === 400) return { status: "pending", message: d?.responseMessage || "Payment not found yet" };
      if (!res.ok) throw new Error(d?.responseMessage || "Monnify verification failed");
      const t = d?.responseBody;
      if (t?.paymentStatus === "PAID") return { status: "success", amount: Number(t.amountPaid), providerReference: String(t.transactionReference ?? "") };
      if (["FAILED", "CANCELLED", "EXPIRED"].includes(t?.paymentStatus)) return { status: "failed", message: String(t.paymentStatus).toLowerCase() };
      return { status: "pending" };
    }
    case "squad": {
      const res = await fetch(`${SQUAD_BASE(mode)}/transaction/verify/${encodeURIComponent(reference)}`, {
        headers: { Authorization: `Bearer ${c.secret_key}` }, signal: T(),
      });
      const d = await json(res);
      if (res.status === 404) return { status: "pending", message: "Payment not found yet" };
      if (!res.ok) throw new Error(d?.message || "Squad verification failed");
      const t = d?.data ?? {};
      const st = String(t.transaction_status ?? t.status ?? "").toLowerCase();
      if (st === "success") return { status: "success", amount: Number(t.transaction_amount) / 100, providerReference: String(t.gateway_transaction_ref ?? t.transaction_ref ?? "") };
      if (st === "failed" || st === "expired") return { status: "failed", message: st };
      return { status: "pending" };
    }
    case "remita": {
      // Never report "failed": an unpaid RRR and an unknown order look alike, and the payer may still pay.
      const orderId = remitaOrderId(reference);
      const hash = sha512(`${orderId}${c.secret_key}${c.merchant_id}`);
      const res = await fetch(`${REMITA_API(mode)}/echannelsvc/${encodeURIComponent(c.merchant_id ?? "")}/${orderId}/${hash}/orderstatus.reg`, { signal: T() });
      const d = await json(res);
      if (d?.status === "00" || d?.status === "01") {
        return { status: "success", amount: Number(d.amount), providerReference: String(d.RRR ?? "") };
      }
      return { status: "pending", message: d?.message };
    }
    case "opay": {
      const { res, data: d } = await opayStatusCall(mode, c, reference);
      if (!res.ok && (res.status === 401 || res.status === 403)) throw new Error("OPay rejected these credentials");
      const t = d?.data;
      if (t?.status === "SUCCESS") return { status: "success", amount: Number(t.amount?.total) / 100, providerReference: String(t.orderNo ?? "") };
      if (t?.status === "FAIL" || t?.status === "CLOSE") return { status: "failed", message: String(t.status).toLowerCase() };
      return { status: "pending", message: d?.message };
    }
  }
}

/** Cheap authenticated call used by the "Test connection" button. */
export async function ping(provider: Provider, mode: Mode, c: Creds): Promise<{ ok: boolean; message: string }> {
  try {
    switch (provider) {
      case "paystack": {
        const r = await fetch("https://api.paystack.co/bank?perPage=1", { headers: { Authorization: `Bearer ${c.secret_key}` }, signal: T() });
        return r.ok ? { ok: true, message: "Paystack accepted these keys." } : { ok: false, message: "Paystack rejected the secret key." };
      }
      case "flutterwave": {
        const r = await fetch("https://api.flutterwave.com/v3/banks/NG", { headers: { Authorization: `Bearer ${c.secret_key}` }, signal: T() });
        return r.ok ? { ok: true, message: "Flutterwave accepted these keys." } : { ok: false, message: "Flutterwave rejected the secret key." };
      }
      case "monnify":
        await monnifyToken(mode, c);
        return { ok: true, message: "Monnify accepted these credentials." };
      case "squad": {
        const r = await fetch(`${SQUAD_BASE(mode)}/transaction/verify/loop-connection-check`, { headers: { Authorization: `Bearer ${c.secret_key}` }, signal: T() });
        return r.status === 401 || r.status === 403
          ? { ok: false, message: "Squad rejected the secret key." }
          : { ok: true, message: "Squad accepted the secret key." };
      }
      case "remita": {
        const orderId = "LOOPCHECK";
        const hash = sha512(`${orderId}${c.secret_key}${c.merchant_id}`);
        const r = await fetch(`${REMITA_API(mode)}/echannelsvc/${encodeURIComponent(c.merchant_id ?? "")}/${orderId}/${hash}/orderstatus.reg`, { signal: T() });
        const d = await json(r);
        if (r.status === 401 || r.status === 403 || /hash|merchant|authori[sz]/i.test(String(d?.message ?? ""))) return { ok: false, message: "Remita rejected these credentials." };
        return { ok: true, message: "Reached Remita. Make a test payment to fully confirm your Service Type ID and API key." };
      }
      case "opay": {
        const { res: r, data: d } = await opayStatusCall(mode, c, "LOOPCHECK");
        if (r.status === 401 || r.status === 403 || /sign|auth|merchant|key/i.test(String(d?.message ?? ""))) return { ok: false, message: `OPay rejected these credentials${d?.message ? ` (${d.message})` : ""}.` };
        return { ok: true, message: "Reached OPay. Make a test payment to fully confirm your keys." };
      }
    }
  } catch (e: any) {
    return { ok: false, message: e?.message || "Could not reach the gateway." };
  }
}

const safeEq = (a: string, b: string) => {
  const A = Buffer.from(a), B = Buffer.from(b);
  return A.length === B.length && timingSafeEqual(A, B);
};

/** Pull our own payment reference out of a provider webhook body. */
export function webhookReference(provider: Provider, body: any): string | null {
  const r =
    provider === "paystack" ? body?.data?.reference
    : provider === "flutterwave" ? body?.data?.tx_ref ?? body?.txRef
    : provider === "monnify" ? body?.eventData?.paymentReference
    : provider === "squad" ? body?.Body?.transaction_ref ?? body?.TransactionRef
    : null;
  return typeof r === "string" && r ? r : null;
}

export function webhookSignatureValid(provider: Provider, c: Creds, rawBody: Buffer, headers: Record<string, any>): boolean {
  const h = (n: string) => String(headers[n] ?? "");
  const hmac = (secret: string) => createHmac("sha512", secret).update(rawBody).digest("hex");
  switch (provider) {
    case "paystack": return !!c.secret_key && safeEq(hmac(c.secret_key), h("x-paystack-signature"));
    case "monnify": return !!c.secret_key && safeEq(hmac(c.secret_key), h("monnify-signature"));
    case "squad": return !!c.secret_key && safeEq(hmac(c.secret_key).toUpperCase(), h("x-squad-encrypted-body").toUpperCase());
    case "flutterwave": return !!c.webhook_hash && safeEq(c.webhook_hash, h("verif-hash"));
    default: return false; // Remita / OPay: payments are confirmed by querying the gateway when the payer returns.
  }
}
