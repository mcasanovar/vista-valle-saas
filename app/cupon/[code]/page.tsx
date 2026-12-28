import type { Metadata } from "next";
import { notFound } from "next/navigation";

import {
  couponDateLabel,
  couponDiscountLabel,
  couponStatus,
  couponToday,
  maxCouponExpiry,
  normalizeCouponCode,
} from "@/features/coupons/coupon";
import { getCouponRepository } from "@/features/coupons/source";
import { CouponTicket } from "@/presentation/organisms/coupon-ticket";

export const dynamic = "force-dynamic";

type Props = Readonly<{ params: Promise<{ code: string }> }>;

/**
 * `/cupon/demo` shows the design with sample data, without touching the
 * database. It does not exist in the production deployment, and its code
 * cannot be redeemed.
 */
function sampleCoupon() {
  return {
    code: "VV-DEMO-CUPN",
    discountType: "percent" as const,
    discountValue: 20,
    expiresOn: maxCouponExpiry(couponToday()),
    recipientName: "Camila",
    redeemedAt: undefined,
    reservationId: undefined,
    holdExpiresAt: undefined,
  };
}

async function findCoupon(params: Props["params"]) {
  const requested = (await params).code;
  if (requested === "demo" && process.env.VERCEL_ENV !== "production")
    return sampleCoupon();
  const code = normalizeCouponCode(requested);
  return code ? getCouponRepository().findByCode(code) : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const coupon = await findCoupon(params);
  if (!coupon) return { robots: { index: false, follow: false } };
  const title = `Cupón de ${couponDiscountLabel(coupon)} de descuento`;
  const description = `Para tu estadía en Vista Valle, Illapel. Válido hasta el ${couponDateLabel(coupon.expiresOn)}.`;
  return {
    title,
    description,
    alternates: { canonical: `/cupon/${coupon.code}` },
    // A coupon is personal: it is shared by link, never found in a search.
    robots: { index: false, follow: false },
    openGraph: { description, locale: "es_CL", title, type: "website" },
    twitter: { card: "summary_large_image", description, title },
  };
}

export default async function CouponPage({ params }: Props) {
  const coupon = await findCoupon(params);
  if (!coupon) notFound();
  return (
    <CouponTicket
      coupon={{
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        expiresOn: coupon.expiresOn,
      }}
      recipientName={coupon.recipientName}
      status={couponStatus(coupon)}
    />
  );
}
