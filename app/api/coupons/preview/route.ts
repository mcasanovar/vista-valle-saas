import {
  assertCouponUsable,
  couponToday,
  CouponUnavailableError,
  normalizeCouponCode,
} from "@/features/coupons/coupon";
import { getCouponRepository } from "@/features/coupons/source";
import { getCouponPreviewRequestLimiter } from "@/infrastructure/security/request-limiter";

export const dynamic = "force-dynamic";

/**
 * Tells the pre-booking what a code is worth, without taking it. The booking
 * commands validate and discount it again inside their own transaction. A
 * POST, so codes never appear in URLs or access logs.
 */
export async function POST(request: Request) {
  const limit = getCouponPreviewRequestLimiter().consume(request);
  if (!limit.allowed) {
    return Response.json(
      { message: "Intenta nuevamente en unos minutos." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }
  try {
    if (Number(request.headers.get("content-length")) > 1024)
      throw new CouponUnavailableError("not_found");
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const code = normalizeCouponCode(body?.code);
    const coupon = code ? await getCouponRepository().findByCode(code) : null;
    if (!coupon) throw new CouponUnavailableError("not_found");
    const checkOut = String(body?.checkOut ?? "");
    assertCouponUsable(coupon, {
      checkOut: /^\d{4}-\d{2}-\d{2}$/.test(checkOut) ? checkOut : couponToday(),
    });
    return Response.json({
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      expiresOn: coupon.expiresOn,
    });
  } catch (error) {
    if (error instanceof CouponUnavailableError) {
      return Response.json({ message: error.message }, { status: 400 });
    }
    return Response.json(
      { message: "No pudimos revisar el cupón. Inténtalo nuevamente." },
      { status: 500 }
    );
  }
}
