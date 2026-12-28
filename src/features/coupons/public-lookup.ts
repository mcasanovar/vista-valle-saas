import "server-only";

import { getCouponPageRequestLimiter } from "@/infrastructure/security/request-limiter";

import { normalizeCouponCode } from "./coupon";
import { getCouponRepository } from "./source";

/**
 * The one way the public page and its preview image read a coupon: only a
 * well-formed code reaches the database, and each client has a lookup budget.
 * Over budget it answers like an unknown code.
 */
export async function findPublicCoupon(value: unknown, headers: Headers) {
  const request = new Request("http://coupon.lookup", { headers });
  if (!getCouponPageRequestLimiter().consume(request).allowed) return null;
  const code = normalizeCouponCode(value);
  return code ? getCouponRepository().findByCode(code) : null;
}
