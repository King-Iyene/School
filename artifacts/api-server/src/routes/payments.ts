import { Router, type Request, type Response, type NextFunction } from "express";
import { randomBytes } from "node:crypto";
import { supabaseAdmin } from "../lib/supabaseAdmin";
import { logger } from "../lib/logger";
import { encryptJson, decryptJson, encryptionConfigured } from "../lib/secretBox";
import {
  PROVIDERS, PROVIDER_META, isProvider, validateCreds, initialize, verify, ping,
  webhookReference, webhookSignatureValid, type Creds, type Mode, type Provider,
} from "../lib/gateways";

/**
 * Per-school payment gateways. Schools bring their own Paystack / Flutterwave /
 * Monnify / Squad account (Test and Live keys) and fee payments settle directly
 * to them. Secret keys are AES-encrypted at rest and never sent to a browser.
 */
const router = Router();

interface Authed extends Request {
  userId?: string;
  schoolId?: string;
  role?: string;
  email?: string;
  fullName?: string;
}

const CONFIG_ROLES = ["super_admin", "admin", "principal"];
const STAFF_ROLES = ["super_admin", "admin", "principal", "accountant"];
const MIN_AMOUNT = 100;

function requireUser(roles?: string[]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!supabaseAdmin) { res.status(503).json({ error: "Not configured" }); return; }
    const auth = req.headers.authorization;
    if (!auth?.startsWith("Bearer ")) { res.status(401).json({ error: "Unauthorized" }); return; }
    const { data, error } = await supabaseAdmin.auth.getUser(auth.slice(7));
    if (error || !data.user) { res.status(401).json({ error: "Invalid or expired session" }); return; }
    const { data: prof } = await supabaseAdmin
      .from("profiles").select("role, school_id, first_name, last_name, email").eq("id", data.user.id).maybeSingle();
    if (!prof?.school_id) { res.status(403).json({ error: "No school linked to this account" }); return; }
    if (roles && !roles.includes(prof.role)) { res.status(403).json({ error: "You don't have permission to do this" }); return; }
    const r = req as Authed;
    r.userId = data.user.id;
    r.schoolId = prof.school_id;
    r.role = prof.role;
    r.email = prof.email || data.user.email || "";
    r.fullName = `${prof.first_name ?? ""} ${prof.last_name ?? ""}`.trim() || "Parent/Guardian";
    next();
  };
}

async function planAllows(schoolId: string): Promise<boolean> {
  const { data } = await supabaseAdmin!.from("tenants").select("plan_tier").eq("id", schoolId).maybeSingle();
  return !!data && data.plan_tier !== "starter";
}

async function loadCreds(schoolId: string, provider: Provider, mode: Mode): Promise<Creds | null> {
  const { data } = await supabaseAdmin!
    .from("school_payment_gateway_secrets").select("credentials_enc")
    .eq("school_id", schoolId).eq("provider", provider).eq("mode", mode).maybeSingle();
  if (!data?.credentials_enc) return null;
  try { return decryptJson<Creds>(data.credentials_enc); }
  catch (e) { logger.error({ err: e, schoolId, provider }, "[payments] could not decrypt gateway credentials"); return null; }
}

const hint = (s?: string) => (s && s.length > 4 ? `…${s.slice(-4)}` : s ? "saved" : "");

// ───────────────────────── Admin: gateway configuration ─────────────────────────

router.get("/payments/gateways", requireUser(CONFIG_ROLES), async (req, res) => {
  const schoolId = (req as Authed).schoolId!;
  const { data, error } = await supabaseAdmin!.from("school_payment_gateways").select("*").eq("school_id", schoolId);
  if (error) { logger.error(error); return res.status(500).json({ error: "Could not load gateways" }); }
  return res.json({
    encryptionConfigured: encryptionConfigured(),
    planAllowed: await planAllows(schoolId),
    schoolId,
    providers: PROVIDERS.map((p) => ({ provider: p, label: PROVIDER_META[p].label, help: PROVIDER_META[p].help, fields: PROVIDER_META[p].fields, webhook: PROVIDER_META[p].webhook, beta: !!PROVIDER_META[p].beta })),
    gateways: data ?? [],
  });
});

router.put("/payments/gateways/:provider", requireUser(CONFIG_ROLES), async (req, res) => {
  const { schoolId } = req as Authed;
  const provider = req.params.provider;
  if (!isProvider(provider)) return res.status(400).json({ error: "Unknown gateway" });
  if (!(await planAllows(schoolId!))) return res.status(403).json({ error: "Online payments need the Premium plan or higher." });
  if (!encryptionConfigured()) {
    return res.status(503).json({ error: "Secure storage isn't set up yet. The platform owner must add GATEWAY_ENCRYPTION_KEY to the API server's environment." });
  }

  const body = req.body ?? {};
  const { data: existing } = await supabaseAdmin!
    .from("school_payment_gateways").select("*").eq("school_id", schoolId).eq("provider", provider).maybeSingle();

  const mode: Mode = body.mode === "live" ? "live" : body.mode === "test" ? "test" : (existing?.mode ?? "test");
  const publicConfig: Record<string, any> = { ...(existing?.public_config ?? {}) };
  const modes: Mode[] = ["test", "live"];
  const finalCreds: Partial<Record<Mode, Creds | null>> = {};

  for (const m of modes) {
    const incoming = body[m] as Record<string, unknown> | undefined;
    const cleared = body[`clear_${m}`] === true;
    const current = (await loadCreds(schoolId!, provider, m)) ?? {};
    let merged: Creds = { ...current };
    if (cleared) merged = {};
    if (incoming && typeof incoming === "object") {
      for (const f of PROVIDER_META[provider].fields) {
        const v = incoming[f.key];
        if (typeof v === "string" && v.trim()) merged[f.key] = v.trim();
      }
    }
    const err = validateCreds(provider, m, merged, false);
    if (err) return res.status(400).json({ error: err });
    finalCreds[m] = Object.keys(merged).length ? merged : null;

    if (cleared || (incoming && Object.keys(incoming).length)) {
      if (!finalCreds[m]) {
        await supabaseAdmin!.from("school_payment_gateway_secrets").delete()
          .eq("school_id", schoolId).eq("provider", provider).eq("mode", m);
        delete publicConfig[m];
      } else {
        const { error } = await supabaseAdmin!.from("school_payment_gateway_secrets").upsert({
          school_id: schoolId, provider, mode: m,
          credentials_enc: encryptJson(merged), updated_at: new Date().toISOString(),
        });
        if (error) { logger.error(error); return res.status(500).json({ error: "Could not save credentials" }); }
        const summary: Record<string, unknown> = { secret_hint: hint(merged.secret_key), webhook_hash_set: !!merged.webhook_hash };
        for (const f of PROVIDER_META[provider].fields) if (!f.secret) summary[f.key] = merged[f.key] ?? "";
        publicConfig[m] = summary;
      }
    }
  }

  const wantEnabled = typeof body.is_enabled === "boolean" ? body.is_enabled : (existing?.is_enabled ?? false);
  if (wantEnabled) {
    const active = finalCreds[mode] ?? (await loadCreds(schoolId!, provider, mode));
    const err = validateCreds(provider, mode, active ?? {}, true);
    if (err) return res.status(400).json({ error: `Add your ${mode} keys before enabling this gateway. ${err}` });
  }

  const { data: others } = await supabaseAdmin!
    .from("school_payment_gateways").select("provider, is_enabled, is_default").eq("school_id", schoolId).neq("provider", provider);
  let isDefault = typeof body.is_default === "boolean" ? body.is_default : (existing?.is_default ?? false);
  if (!wantEnabled) isDefault = false;
  if (wantEnabled && !(others ?? []).some((o) => o.is_default)) isDefault = true; // first gateway becomes the default
  if (isDefault) {
    await supabaseAdmin!.from("school_payment_gateways").update({ is_default: false }).eq("school_id", schoolId).neq("provider", provider);
  }

  const { data: saved, error } = await supabaseAdmin!.from("school_payment_gateways").upsert(
    { school_id: schoolId, provider, mode, is_enabled: wantEnabled, is_default: isDefault, public_config: publicConfig, updated_at: new Date().toISOString() },
    { onConflict: "school_id,provider" },
  ).select().single();
  if (error) { logger.error(error); return res.status(500).json({ error: "Could not save gateway" }); }
  return res.json({ gateway: saved });
});

router.post("/payments/gateways/:provider/test", requireUser(CONFIG_ROLES), async (req, res) => {
  const { schoolId } = req as Authed;
  const provider = req.params.provider;
  if (!isProvider(provider)) return res.status(400).json({ error: "Unknown gateway" });
  const mode: Mode = req.body?.mode === "live" ? "live" : "test";
  const creds = await loadCreds(schoolId!, provider, mode);
  if (!creds) return res.status(400).json({ ok: false, message: `No ${mode} keys saved yet.` });
  return res.json(await ping(provider, mode, creds));
});

router.delete("/payments/gateways/:provider", requireUser(CONFIG_ROLES), async (req, res) => {
  const { schoolId } = req as Authed;
  const provider = req.params.provider;
  if (!isProvider(provider)) return res.status(400).json({ error: "Unknown gateway" });
  await supabaseAdmin!.from("school_payment_gateway_secrets").delete().eq("school_id", schoolId).eq("provider", provider);
  await supabaseAdmin!.from("school_payment_gateways").delete().eq("school_id", schoolId).eq("provider", provider);
  return res.json({ ok: true });
});

// ───────────────────────── Payers: options, outstanding fees, pay ─────────────────────────

router.get("/payments/options", requireUser(), async (req, res) => {
  const { schoolId } = req as Authed;
  if (!(await planAllows(schoolId!))) return res.json({ gateways: [] });
  const { data } = await supabaseAdmin!
    .from("school_payment_gateways").select("provider, mode, is_default").eq("school_id", schoolId).eq("is_enabled", true);
  const list = (data ?? [])
    .map((g) => ({ provider: g.provider, label: PROVIDER_META[g.provider as Provider]?.label ?? g.provider, mode: g.mode, isDefault: g.is_default }))
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  return res.json({ gateways: list });
});

/** May this user pay fees for this student? */
async function canPayFor(a: Authed, studentId: string): Promise<boolean> {
  const { data: stu } = await supabaseAdmin!.from("students").select("id, school_id").eq("id", studentId).maybeSingle();
  if (!stu || stu.school_id !== a.schoolId) return false;
  if (a.role === "student") return a.userId === studentId;
  if (a.role === "parent") {
    const { data } = await supabaseAdmin!.from("parent_student_links").select("student_id").eq("parent_id", a.userId).eq("student_id", studentId).maybeSingle();
    return !!data;
  }
  return STAFF_ROLES.includes(a.role ?? "");
}

async function outstandingFor(schoolId: string, studentId: string) {
  const { data: enr } = await supabaseAdmin!
    .from("student_enrollments").select("class_id, academic_year_id").eq("student_id", studentId);
  const pairs = (enr ?? []).filter((e) => e.class_id && e.academic_year_id);
  if (!pairs.length) return [];
  const { data: masters } = await supabaseAdmin!
    .from("fees_master")
    .select("id, amount, due_date, class_id, academic_year_id, term_id, fees_types(name)")
    .eq("school_id", schoolId)
    .in("class_id", [...new Set(pairs.map((p) => p.class_id))])
    .in("academic_year_id", [...new Set(pairs.map((p) => p.academic_year_id))]);
  const relevant = (masters ?? []).filter((m: any) => pairs.some((p) => p.class_id === m.class_id && p.academic_year_id === m.academic_year_id));
  if (!relevant.length) return [];
  const { data: paid } = await supabaseAdmin!
    .from("fees_collections").select("fees_master_id, amount_paid, amount")
    .eq("student_id", studentId).eq("approval_status", "approved")
    .in("fees_master_id", relevant.map((m: any) => m.id));
  const paidMap: Record<string, number> = {};
  (paid ?? []).forEach((p: any) => { paidMap[p.fees_master_id] = (paidMap[p.fees_master_id] ?? 0) + Number(p.amount_paid ?? p.amount ?? 0); });
  const termIds = [...new Set(relevant.map((m: any) => m.term_id).filter(Boolean))];
  const termNames: Record<string, string> = {};
  if (termIds.length) {
    const { data: terms } = await supabaseAdmin!.from("terms").select("id, name").in("id", termIds as string[]);
    (terms ?? []).forEach((t: any) => { termNames[t.id] = t.name; });
  }
  return relevant.map((m: any) => {
    const ft = Array.isArray(m.fees_types) ? m.fees_types[0] : m.fees_types;
    const paidAmt = paidMap[m.id] ?? 0;
    return {
      feesMasterId: m.id as string,
      name: (ft?.name as string) ?? "Fee",
      term: m.term_id ? termNames[m.term_id] ?? "" : "",
      termId: m.term_id as string | null,
      academicYearId: m.academic_year_id as string,
      dueDate: m.due_date as string | null,
      amount: Number(m.amount),
      paid: paidAmt,
      balance: Math.max(0, Number(m.amount) - paidAmt),
    };
  });
}

router.get("/payments/outstanding", requireUser(), async (req, res) => {
  const a = req as Authed;
  const studentId = String(req.query.studentId ?? "");
  if (!studentId || !(await canPayFor(a, studentId))) return res.status(403).json({ error: "Not allowed" });
  return res.json({ items: await outstandingFor(a.schoolId!, studentId) });
});

router.post("/payments/initialize", requireUser(), async (req, res) => {
  const a = req as Authed;
  const { provider, studentId, feesMasterId, returnUrl } = req.body ?? {};
  const amount = Math.round(Number(req.body?.amount) * 100) / 100;
  if (!isProvider(provider)) return res.status(400).json({ error: "Choose a payment method" });
  if (!studentId || !feesMasterId) return res.status(400).json({ error: "Missing student or fee" });
  if (!Number.isFinite(amount) || amount < MIN_AMOUNT) return res.status(400).json({ error: `Minimum online payment is ₦${MIN_AMOUNT}` });
  if (!(await canPayFor(a, studentId))) return res.status(403).json({ error: "Not allowed" });
  if (!(await planAllows(a.schoolId!))) return res.status(403).json({ error: "Online payments aren't enabled for this school." });

  let ret: URL;
  try { ret = new URL(String(returnUrl)); } catch { return res.status(400).json({ error: "Invalid return URL" }); }
  if (ret.pathname !== "/payment/callback" || !(ret.protocol === "https:" || ret.hostname === "localhost")) {
    return res.status(400).json({ error: "Invalid return URL" });
  }

  const { data: gw } = await supabaseAdmin!
    .from("school_payment_gateways").select("mode, is_enabled").eq("school_id", a.schoolId).eq("provider", provider).maybeSingle();
  if (!gw?.is_enabled) return res.status(400).json({ error: "This payment method isn't available." });
  const mode = gw.mode as Mode;
  const creds = await loadCreds(a.schoolId!, provider, mode);
  if (!creds) return res.status(503).json({ error: "This school's payment gateway isn't fully set up. Please contact the school." });

  const item = (await outstandingFor(a.schoolId!, studentId)).find((i) => i.feesMasterId === feesMasterId);
  if (!item) return res.status(404).json({ error: "Fee item not found" });
  if (amount > item.balance + 0.001) return res.status(400).json({ error: `Amount is more than the balance (₦${item.balance.toLocaleString()}).` });

  const reference = `LP-${Date.now().toString(36)}-${randomBytes(5).toString("hex")}`.toUpperCase();
  const { error: insErr } = await supabaseAdmin!.from("gateway_transactions").insert({
    school_id: a.schoolId, provider, mode, reference, student_id: studentId, fees_master_id: feesMasterId,
    academic_year_id: item.academicYearId, term_id: item.termId, amount,
    payer_name: a.fullName, payer_email: a.email, initiated_by: a.userId,
  });
  if (insErr) { logger.error(insErr); return res.status(500).json({ error: "Could not start the payment" }); }

  try {
    ret.search = `?ref=${encodeURIComponent(reference)}`;
    const init = await initialize(provider, mode, creds, {
      reference, amount, email: a.email || "no-email@loop.school", name: a.fullName ?? "Parent", callbackUrl: ret.toString(),
      description: `${item.name}${item.term ? ` (${item.term})` : ""}`,
    });
    return res.json({ ...init, reference, mode });
  } catch (e: any) {
    await supabaseAdmin!.from("gateway_transactions").update({ status: "failed", failure_reason: String(e?.message ?? e).slice(0, 300) }).eq("reference", reference);
    logger.error({ err: e, provider }, "[payments] initialize failed");
    return res.status(502).json({ error: e?.message || "The payment provider could not start the payment" });
  }
});

/** Confirms a payment with the provider and, once, records it as an approved fee collection. */
async function finalize(reference: string): Promise<{ status: "success" | "failed" | "pending"; message?: string; receiptNo?: string; amount?: number }> {
  const { data: tx } = await supabaseAdmin!.from("gateway_transactions").select("*").eq("reference", reference).maybeSingle();
  if (!tx) return { status: "failed", message: "Payment not found" };
  if (tx.status === "success") return { status: "success", amount: Number(tx.amount) };
  if (tx.status === "failed") return { status: "failed", message: tx.failure_reason ?? "Payment failed" };

  const creds = await loadCreds(tx.school_id, tx.provider, tx.mode);
  if (!creds) return { status: "pending", message: "Gateway credentials unavailable" };
  const v = await verify(tx.provider, tx.mode, creds, reference);
  if (v.status === "pending") return { status: "pending", message: v.message };
  if (v.status === "failed") {
    await supabaseAdmin!.from("gateway_transactions").update({ status: "failed", failure_reason: v.message ?? "Payment failed" }).eq("reference", reference).eq("status", "pending");
    return { status: "failed", message: v.message ?? "Payment failed" };
  }
  if (v.amount === undefined || Math.abs(v.amount - Number(tx.amount)) > 0.01) {
    logger.error({ reference, expected: tx.amount, got: v.amount }, "[payments] amount mismatch");
    await supabaseAdmin!.from("gateway_transactions").update({ status: "failed", failure_reason: "Amount paid did not match the amount requested" }).eq("reference", reference).eq("status", "pending");
    return { status: "failed", message: "Amount paid did not match the amount requested. Please contact the school." };
  }

  // Claim the row so only one caller (callback vs webhook) records the payment.
  const { data: claimed } = await supabaseAdmin!
    .from("gateway_transactions")
    .update({ status: "success", paid_at: new Date().toISOString(), provider_reference: v.providerReference ?? null })
    .eq("reference", reference).eq("status", "pending").select("id").maybeSingle();
  if (!claimed) return { status: "success", amount: Number(tx.amount) };

  const receiptNo = `RCP-ON-${new Date().getFullYear()}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const { data: col, error } = await supabaseAdmin!.from("fees_collections").insert({
    school_id: tx.school_id, student_id: tx.student_id, fees_master_id: tx.fees_master_id,
    amount: tx.amount, amount_paid: tx.amount, net_amount: tx.amount, discount_amount: 0, fine_amount: 0,
    payment_method: `online (${PROVIDER_META[tx.provider as Provider]?.label ?? tx.provider}${tx.mode === "test" ? " – TEST" : ""})`,
    receipt_no: receiptNo, payment_date: new Date().toISOString().slice(0, 10),
    academic_year_id: tx.academic_year_id, term_id: tx.term_id,
    notes: `Online payment ${reference}${tx.mode === "test" ? " (test mode — no real money moved)" : ""}`,
    approval_status: tx.mode === "test" ? "pending" : "approved",
    gateway_reference: reference, collected_by: tx.initiated_by,
  }).select("id").single();
  if (error) {
    logger.error({ err: error, reference }, "[payments] paid but could not record fee collection");
    return { status: "success", amount: Number(tx.amount), message: "Payment received. The school will confirm your receipt shortly." };
  }
  await supabaseAdmin!.from("gateway_transactions").update({ fees_collection_id: col.id }).eq("reference", reference);
  return { status: "success", amount: Number(tx.amount), receiptNo };
}

router.post("/payments/verify", requireUser(), async (req, res) => {
  const a = req as Authed;
  const reference = String(req.body?.reference ?? "").split(/[?&]/)[0];
  const { data: tx } = await supabaseAdmin!.from("gateway_transactions").select("school_id, initiated_by").eq("reference", reference).maybeSingle();
  if (!tx || tx.school_id !== a.schoolId || (tx.initiated_by !== a.userId && !STAFF_ROLES.includes(a.role ?? ""))) {
    return res.status(404).json({ error: "Payment not found" });
  }
  try { return res.json(await finalize(reference)); }
  catch (e: any) { logger.error({ err: e, reference }, "[payments] verify failed"); return res.status(502).json({ error: "Could not confirm the payment right now. Please try again shortly." }); }
});

// ───────────────────────── Webhooks ─────────────────────────

router.post("/payments/webhook/:provider/:schoolId", async (req: Request, res: Response) => {
  const provider = req.params.provider;
  if (!isProvider(provider) || !supabaseAdmin) return res.status(404).end();
  const reference = webhookReference(provider, req.body);
  const raw: Buffer | undefined = (req as any).rawBody;
  if (!reference || !raw) return res.status(200).json({ ok: true }); // nothing we can act on; don't make the provider retry
  const { data: tx } = await supabaseAdmin.from("gateway_transactions").select("school_id, provider, mode").eq("reference", reference).maybeSingle();
  if (!tx || tx.provider !== provider || tx.school_id !== req.params.schoolId) return res.status(200).json({ ok: true });
  const creds = await loadCreds(tx.school_id, provider, tx.mode);
  if (!creds || !webhookSignatureValid(provider, creds, raw, req.headers)) return res.status(401).json({ error: "Bad signature" });
  try { await finalize(reference); return res.json({ ok: true }); }
  catch (e) { logger.error({ err: e, reference }, "[payments] webhook finalize failed"); return res.status(500).json({ error: "retry" }); }
});

export default router;
