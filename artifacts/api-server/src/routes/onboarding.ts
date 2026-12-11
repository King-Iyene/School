import { Router } from "express";
import { randomBytes } from "crypto";
import { logger } from "../lib/logger";
import { fetchPaystackVerification, paystackVerifyFailureReason, paystackKeyMode, isPaystackNotFound } from "../lib/paystackVerify";
import { supabaseAdmin } from "../lib/supabaseAdmin";
import { renderEmail, detailsBox, escapeHtml } from "../lib/emailLayout";

const router = Router();

// Keep in sync with artifacts/ogs-school/src/lib/planFeatures.ts
const PLAN_STUDENT_LIMITS: Record<string, number | null> = {
  starter: 250,
  premium: 1000,
  enterprise: null,
};

// Every plan gets a 14-day free trial. Paystack has no "authorize a card for
// $0" mode for card channels, so we run one small, fully-refunded charge at
// signup purely to obtain a reusable authorization_code — the tenant is not
// charged the real plan price until process-trial-conversions runs at day 14.
// Keep in sync with artifacts/ogs-school/src/pages/public/Onboarding.tsx.
const TRIAL_VERIFICATION_AMOUNT_NGN = 100;
const TRIAL_DAYS = 14;

function generateTempPassword() {
  return randomBytes(9).toString("base64").replace(/[+/=]/g, "x") + "!1";
}

function trialEndsAt(): string {
  return new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

async function verifyPaystackTransaction(reference: string, minAmountNgn: number) {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    return { ok: false as const, reason: "PAYSTACK_SECRET_KEY not configured on the server" };
  }
  const { res, data } = await fetchPaystackVerification(reference, secretKey);
  if (!res.ok || data?.data?.status !== "success") {
    return {
      ok: false as const,
      reason: paystackVerifyFailureReason(res, data),
      serverKeyMode: isPaystackNotFound(res, data) ? paystackKeyMode(secretKey) : undefined,
    };
  }
  const paidAmountNgn = (data.data.amount ?? 0) / 100;
  if (paidAmountNgn < minAmountNgn) {
    return { ok: false as const, reason: "Verification amount did not match" };
  }
  const authorizationCode: string | undefined = data.data.authorization?.authorization_code;
  const customerCode: string | undefined = data.data.customer?.customer_code;
  if (!authorizationCode || !data.data.authorization?.reusable) {
    return { ok: false as const, reason: "This card cannot be saved for future billing. Please use a different card." };
  }
  return { ok: true as const, authorizationCode, customerCode };
}

/** Best-effort — never blocks signup. The ₦100 verification hold is refunded immediately. */
async function refundVerificationCharge(reference: string) {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) return;
  try {
    const res = await fetch("https://api.paystack.co/refund", {
      method: "POST",
      headers: { Authorization: `Bearer ${secretKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ transaction: reference }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      logger.warn({ reference, data }, "Verification-charge refund failed — may need manual follow-up");
    }
  } catch (err) {
    logger.warn({ err, reference }, "Verification-charge refund request failed");
  }
}

const APP_BASE_URL = (process.env.APP_BASE_URL || "https://loop.kdsquares.com").replace(/\/$/, "");
// Must be an address on a domain verified in Resend, or delivery is rejected.
const ONBOARDING_FROM = process.env.ONBOARDING_FROM_EMAIL || "Loop <admissions@okrikagrammarschool.org>";


/** Reports whether Resend accepted the email and, if not, why. Never throws. */
async function sendWelcomeEmail(p: { to: string; firstName: string; schoolName: string; tempPassword: string }): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    logger.warn("RESEND_API_KEY not set — onboarding welcome email skipped");
    return { sent: false, reason: "RESEND_API_KEY is not set on the API server" };
  }
  const loginUrl = `${APP_BASE_URL}/login`;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: ONBOARDING_FROM,
        to: [p.to],
        subject: `Your ${p.schoolName.replace(/[\r\n]+/g, " ")} portal login details`,
        html: renderEmail({
          title: `Welcome to Loop — ${p.schoolName}`,
          preheader: `Your ${p.schoolName} portal is ready. Here are your login details.`,
          heading: "Your school portal is ready",
          bodyHtml: `<p style="margin:0 0 12px;">Hi ${escapeHtml(p.firstName)},</p>
<p style="margin:0 0 4px;">Welcome to Loop! The portal for <strong>${escapeHtml(p.schoolName)}</strong> has been created and your 14-day free trial has started.</p>
${detailsBox([
            { label: "Sign-in page", value: loginUrl },
            { label: "Email", value: p.to },
            { label: "Temporary password", value: p.tempPassword, mono: true },
          ])}
<p style="margin:0;">You'll be asked to choose a new password the first time you sign in. You can cancel any time before your trial ends and you won't be charged.</p>`,
          button: { label: "Sign in to your portal", url: loginUrl },
          footerNote: "Keep this email private — it contains your temporary password.",
        }),
      }),
    });
    if (!r.ok) {
      const body = await r.text().catch(() => "");
      logger.warn({ status: r.status, body, from: ONBOARDING_FROM }, "Onboarding welcome email rejected by Resend");
      let detail = body;
      try { detail = JSON.parse(body)?.message || body; } catch { /* keep raw body */ }
      return { sent: false, reason: `Resend ${r.status}: ${String(detail).slice(0, 300)} (sender: ${ONBOARDING_FROM})` };
    }
    return { sent: true };
  } catch (err: any) {
    logger.error({ err }, "Failed to send onboarding welcome email");
    return { sent: false, reason: `Could not reach Resend: ${err?.message ?? "unknown error"}` };
  }
}

/**
 * Read-only check of the welcome-email setup: is the Resend key present, which sender is used,
 * and is that sender's domain verified in Resend. Exposes no secrets (booleans and domain names).
 * Open /api/onboarding/email-health in a browser to see why welcome emails aren't arriving.
 */
router.get("/onboarding/email-health", async (_req, res) => {
  const apiKey = process.env.RESEND_API_KEY;
  const senderDomain = (/<([^>]+)>/.exec(ONBOARDING_FROM)?.[1] ?? ONBOARDING_FROM).split("@")[1]?.trim().toLowerCase() ?? "";
  const out: Record<string, unknown> = {
    resendKeyConfigured: !!apiKey,
    sender: ONBOARDING_FROM,
    senderDomain,
    senderIsCustom: !!process.env.ONBOARDING_FROM_EMAIL,
    loginUrl: `${APP_BASE_URL}/login`,
  };
  if (!apiKey) {
    out.problem = "RESEND_API_KEY is not set on this server (set it for Production on school-api-server and redeploy).";
    return res.status(200).json(out);
  }
  try {
    const r = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${apiKey}` } });
    if (r.status === 401 || r.status === 403) {
      const body = (await r.json().catch(() => ({}))) as { message?: string; name?: string };
      const sendOnly = /restricted|only send/i.test(`${body.name ?? ""} ${body.message ?? ""}`);
      if (sendOnly) {
        // A "sending access" key is valid but can't list domains — so the sender domain can't be checked from here.
        out.keyType = "send-only (valid)";
        out.domainCheck = "This key is send-only, so the sender domain's verification status can't be read here. Sending can still work; check the domain at resend.com/domains, or look at the server logs / signup console for the exact rejection.";
      } else {
        out.domainCheck = `Could not list domains (${r.status}: ${body.message ?? "unauthorized"}).`;
        if (r.status === 401) out.problem = "Resend rejected the API key (invalid or revoked). Create a new key in Resend and update RESEND_API_KEY.";
      }
      return res.status(200).json(out);
    }
    const body = (await r.json().catch(() => ({}))) as { data?: { name: string; status: string }[] };
    const domains = body.data ?? [];
    out.domains = domains.map((d) => ({ name: d.name, status: d.status }));
    const match = domains.find((d) => d.name.toLowerCase() === senderDomain);
    out.senderDomainStatus = match?.status ?? "not found in this Resend account";
    if (!match || match.status !== "verified") {
      out.problem = `The sender domain "${senderDomain}" is not verified in Resend, so welcome emails are rejected. ` +
        `Set ONBOARDING_FROM_EMAIL on school-api-server to an address on a verified domain${domains.some((d) => d.status === "verified") ? ` (verified: ${domains.filter((d) => d.status === "verified").map((d) => d.name).join(", ")})` : ""} and redeploy.`;
    }
  } catch (err: any) {
    out.domainCheck = `Could not reach Resend: ${err?.message ?? "unknown error"}`;
  }
  return res.status(200).json(out);
});

router.post("/onboarding/register", async (req, res) => {
  const {
    schoolName, subdomain, adminFirstName, adminLastName, adminEmail, plan, paystackReference,
  } = req.body ?? {};

  if (!schoolName || !subdomain || !adminFirstName || !adminLastName || !adminEmail || !plan) {
    return res.status(400).json({ error: "Missing required registration fields" });
  }
  if (!PLAN_STUDENT_LIMITS.hasOwnProperty(plan)) {
    return res.status(400).json({ error: "Invalid plan tier" });
  }
  if (!supabaseAdmin) {
    logger.error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured");
    return res.status(503).json({ error: "Onboarding is not configured on this server yet" });
  }

  let authorizationCode: string | null = null;
  let customerCode: string | null = null;

  if (paystackReference) {
    const verification = await verifyPaystackTransaction(paystackReference, TRIAL_VERIFICATION_AMOUNT_NGN);
    if (!verification.ok) {
      return res.status(402).json({ error: verification.reason, serverKeyMode: verification.serverKeyMode });
    }
    authorizationCode = verification.authorizationCode;
    customerCode = verification.customerCode ?? null;
  }
  // No paystackReference means this deployment has no live payment gateway
  // configured (see VITE_PLATFORM_PAYSTACK_PUBLIC_KEY) — the trial still
  // starts, but without a saved card it cannot auto-convert to paid at day
  // 14 and will need the platform owner to follow up from /saas-admin.

  try {
    const { data: existingSlug } = await supabaseAdmin.from("tenants").select("id").eq("slug", subdomain).maybeSingle();
    if (existingSlug) {
      return res.status(409).json({ error: "That subdomain is already taken. Please choose another." });
    }

    const { data: school, error: schoolErr } = await supabaseAdmin
      .from("schools")
      .insert({ name: schoolName })
      .select("id")
      .single();
    if (schoolErr || !school) throw schoolErr ?? new Error("Failed to create school record");

    const { error: tenantErr } = await supabaseAdmin.from("tenants").insert({
      id: school.id,
      slug: subdomain,
      plan_tier: plan,
      student_limit: PLAN_STUDENT_LIMITS[plan],
      status: "trial",
      trial_ends_at: trialEndsAt(),
      paystack_authorization_code: authorizationCode,
      paystack_customer_code: customerCode,
    });
    if (tenantErr) throw tenantErr;

    await supabaseAdmin.from("tenant_settings").insert({
      tenant_id: school.id,
      school_name: schoolName,
      email: adminEmail,
    });

    const tempPassword = generateTempPassword();
    const { data: authUser, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: adminEmail,
      password: tempPassword,
      email_confirm: true,
    });
    if (authErr || !authUser?.user) throw authErr ?? new Error("Failed to create admin account");

    const { error: profileErr } = await supabaseAdmin.from("profiles").upsert({
      id: authUser.user.id,
      school_id: school.id,
      role: "super_admin",
      first_name: adminFirstName,
      last_name: adminLastName,
      email: adminEmail,
      is_active: true,
    });
    if (profileErr) throw profileErr;

    if (paystackReference) {
      await supabaseAdmin.from("tenant_billing_events").insert({
        tenant_id: school.id,
        plan_tier: plan,
        amount: TRIAL_VERIFICATION_AMOUNT_NGN,
        currency: "NGN",
        provider: "paystack",
        provider_reference: paystackReference,
        status: "success",
      });
      // Refund the verification hold after the tenant row exists — never
      // blocks the response, and a failure here just means a ₦100 manual
      // refund follow-up rather than a broken signup.
      refundVerificationCharge(paystackReference).catch(() => {});
    }

    const emailResult = await sendWelcomeEmail({ to: adminEmail, firstName: adminFirstName, schoolName, tempPassword });
    const emailSent = emailResult.sent;

    logger.info({ schoolId: school.id, subdomain, plan, hasCard: !!authorizationCode }, "Tenant trial started");
    // The temp password is only ever delivered by email, never in the response.
    return res.status(200).json({
      ok: true,
      loginUrl: "/login",
      tenantId: school.id,
      adminEmail,
      emailSent,
      ...(emailSent ? {} : { emailError: emailResult.reason }),
    });
  } catch (err: any) {
    logger.error({ err }, "Tenant onboarding failed");
    return res.status(500).json({ error: err.message || "Onboarding failed" });
  }
});

// Trial->paid conversion, recurring renewals, reminders and dunning all live
// in ./billing.ts (POST /billing/run-cycle) now, alongside the tenant-facing
// self-service plan-change/card-update routes it needs to sit next to.

export default router;
