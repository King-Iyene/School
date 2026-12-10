import { logger } from "./logger";

const NOT_FOUND_RETRIES = 3;
const NOT_FOUND_DELAY_MS = 1500;

export function paystackKeyMode(key: string): "live" | "test" | "unknown" {
  return key.startsWith("sk_live") || key.startsWith("pk_live") ? "live" : key.startsWith("sk_test") || key.startsWith("pk_test") ? "test" : "unknown";
}

/** Paystack reports an unknown reference as 404 or 400 depending on the path; match the message too. */
export function isPaystackNotFound(res: Response, data: any): boolean {
  return res.status === 404 || /reference not found|transaction not found/i.test(String(data?.message ?? ""));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * GET /transaction/verify/:reference, retrying briefly on "not found" (Paystack can
 * lag a moment behind the inline popup's callback). A persistent not-found almost
 * always means PAYSTACK_SECRET_KEY belongs to a different account or mode (test vs
 * live) than the public key the browser used, so that is logged for diagnosis.
 */
export async function fetchPaystackVerification(reference: string, secretKey: string) {
  let res!: Response;
  let data: any;
  for (let attempt = 0; attempt <= NOT_FOUND_RETRIES; attempt++) {
    res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    data = await res.json().catch(() => ({}));
    if (!isPaystackNotFound(res, data) || attempt === NOT_FOUND_RETRIES) break;
    await sleep(NOT_FOUND_DELAY_MS);
  }
  if (isPaystackNotFound(res, data)) {
    logger.error(
      { reference, serverKeyMode: paystackKeyMode(secretKey) },
      "Paystack verify: reference not found — check PAYSTACK_SECRET_KEY matches the account/mode of VITE_PLATFORM_PAYSTACK_PUBLIC_KEY",
    );
  }
  return { res, data };
}

export function paystackVerifyFailureReason(res: Response, data: any): string {
  if (isPaystackNotFound(res, data)) {
    return "We couldn't confirm your payment with the payment provider. If your card was charged, please contact support; otherwise try again.";
  }
  return data?.message || "Card could not be verified";
}
