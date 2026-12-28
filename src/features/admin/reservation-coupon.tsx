import {
  couponDateLabel,
  couponDiscountLabel,
  couponStateLabel,
  couponTypeLabel,
  type AppliedCoupon,
} from "@/features/coupons/coupon";

const currency = new Intl.NumberFormat("es-CL", {
  currency: "CLP",
  maximumFractionDigits: 0,
  style: "currency",
});

type Props = Readonly<{ coupon?: AppliedCoupon; discountClp: number }>;

/** Table cell: whether the order had a coupon, readable at a glance. */
export function ReservationCouponCell({ coupon, discountClp }: Props) {
  if (!coupon) {
    return (
      <span className="inline-flex rounded-full bg-muted px-2.5 py-1 text-xs font-bold text-[var(--admin-neutral)]">
        Sin cupón
      </span>
    );
  }
  return (
    <>
      <span className="inline-flex rounded-full bg-[var(--admin-warning-background)] px-2.5 py-1 text-xs font-bold text-[var(--admin-warning)]">
        Con cupón {couponDiscountLabel(coupon)}
      </span>
      <span className="mt-1 block text-xs text-muted-foreground">
        {coupon.code} · {couponTypeLabel(coupon.discountType).toLowerCase()} · -
        {currency.format(discountClp)}
      </span>
    </>
  );
}

/** Top of the reservation detail: everything about the order's coupon. */
export function ReservationCouponCard({ coupon, discountClp }: Props) {
  if (!coupon) {
    return (
      <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        Reserva sin cupón.
      </p>
    );
  }
  const facts = [
    ["Código", coupon.code],
    ["Tipo", couponTypeLabel(coupon.discountType)],
    ["Valor del cupón", couponDiscountLabel(coupon)],
    ["Descuento aplicado", `-${currency.format(discountClp)}`],
    ["Estado", couponStateLabel(coupon)],
    ["Vence", couponDateLabel(coupon.expiresOn)],
  ] as const;
  return (
    <section
      aria-labelledby="coupon-heading"
      className="rounded-xl border border-[var(--admin-warning)] bg-[var(--admin-warning-background)] p-4"
    >
      <h2 id="coupon-heading" className="font-heading text-lg">
        Reserva con cupón
      </h2>
      <dl className="mt-2 grid gap-3 text-sm tablet:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
