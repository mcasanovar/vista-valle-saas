import { createCouponAction } from "@/features/coupons/actions";
import {
  couponStatus,
  couponToday,
  maxCouponExpiry,
} from "@/features/coupons/coupon";
import { CouponsManager } from "@/features/coupons/coupons-manager";
import { getCouponRepository } from "@/features/coupons/source";
import { requireAdministrator } from "@/infrastructure/auth/authorization";

export const dynamic = "force-dynamic";

export default async function CouponsPage() {
  await requireAdministrator();
  const coupons = await getCouponRepository().list();
  const today = couponToday();
  return (
    <section className="space-y-4">
      <h1 className="font-heading text-title">Cupones de descuento</h1>
      <p className="text-sm text-muted-foreground">
        Cada cupón sirve una sola vez. Queda tomado al reservar, se usa al
        registrar el pago y vuelve a quedar libre si la reserva se cancela o la
        persona no llega.
      </p>
      <CouponsManager
        coupons={coupons.map((coupon) => ({
          code: coupon.code,
          discountType: coupon.discountType,
          discountValue: coupon.discountValue,
          expiresOn: coupon.expiresOn,
          recipientName: coupon.recipientName,
          reservationId: coupon.reservationId,
          reservationPublicId: coupon.reservationPublicId,
          status: couponStatus(coupon),
        }))}
        create={createCouponAction}
        maxExpiresOn={maxCouponExpiry(today)}
        today={today}
      />
    </section>
  );
}
