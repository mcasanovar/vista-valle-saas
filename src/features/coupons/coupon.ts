/**
 * Discount coupons (`add-discount-coupons`). Pure rules, free of server-only
 * imports so the admin form, the pre-booking and the coupon page can share
 * them. A coupon discounts either a percentage or a fixed amount of a
 * reservation's **net** total, can be used once, and never lives longer than
 * one year.
 */
import { LODGING_TIME_ZONE } from "@/features/availability/date-only";

export type CouponDiscountType = "amount" | "percent";

/**
 * `reserved`: attached to a reservation or to an online checkout that is still
 * open. `redeemed`: the payment of that reservation was registered.
 */
export type CouponStatus = "available" | "expired" | "redeemed" | "reserved";

export type CouponTerms = Readonly<{
  code: string;
  discountType: CouponDiscountType;
  discountValue: number;
  /** Last day, inclusive, a stay covered by the coupon can end. */
  expiresOn: string;
}>;

export type CouponRecord = CouponTerms &
  Readonly<{
    createdAt: Date;
    /** Expiry of the online checkout holding the coupon, if any. */
    holdExpiresAt?: Date;
    id: string;
    recipientName?: string;
    redeemedAt?: Date;
    reservationId?: string;
    reservationPublicId?: string;
  }>;

/**
 * The coupon a reservation was booked with. `released` means a cancellation or
 * no-show freed the code again; the reservation keeps the record.
 */
export type AppliedCoupon = CouponTerms &
  Readonly<{ redeemed: boolean; released: boolean }>;

export type CouponUnavailableReason =
  "expired" | "not_found" | "redeemed" | "reserved" | "stay_after_expiry";

const unavailableMessages: Record<CouponUnavailableReason, string> = {
  expired: "Ese cupón está vencido.",
  not_found: "No encontramos ese cupón. Revisa el código.",
  redeemed: "Ese cupón ya fue usado.",
  reserved: "Ese cupón ya está tomado por otra reserva.",
  stay_after_expiry:
    "Ese cupón vence antes de que termine tu estadía, así que no se puede aplicar a estas fechas.",
};

export class CouponUnavailableError extends Error {
  readonly code = "COUPON_UNAVAILABLE" as const;

  constructor(readonly reason: CouponUnavailableReason) {
    super(unavailableMessages[reason]);
    this.name = "CouponUnavailableError";
  }
}

/** An online payment cannot be opened for a total of zero. */
export class CouponCoversTotalError extends Error {
  readonly code = "COUPON_COVERS_TOTAL" as const;

  constructor() {
    super(
      "Tu cupón cubre el total de la reserva: elige «Pagar al llegar» para confirmarla."
    );
    this.name = "CouponCoversTotalError";
  }
}

export function couponDiscountClp(
  coupon: Pick<CouponTerms, "discountType" | "discountValue">,
  netClp: number
) {
  if (coupon.discountType === "percent")
    return Math.round((netClp * coupon.discountValue) / 100);
  return Math.min(coupon.discountValue, netClp);
}

/** The net total once the coupon, if any, is discounted. Never negative. */
export function netAfterCouponClp(
  coupon: Pick<CouponTerms, "discountType" | "discountValue"> | undefined,
  netClp: number
) {
  return coupon ? netClp - couponDiscountClp(coupon, netClp) : netClp;
}

/**
 * The discount already inside a persisted reservation total: rooms add up to
 * the undiscounted net, and only a coupon makes the total lower than that.
 */
export function discountWithinTotalClp(
  items: readonly Readonly<{ subtotalClp: number }>[] | undefined,
  totalClp: number
) {
  if (!items?.length) return 0;
  const itemsClp = items.reduce((sum, item) => sum + item.subtotalClp, 0);
  return Math.max(itemsClp - totalClp, 0);
}

const clp = new Intl.NumberFormat("es-CL", {
  currency: "CLP",
  maximumFractionDigits: 0,
  style: "currency",
});

export function couponDiscountLabel(
  coupon: Pick<CouponTerms, "discountType" | "discountValue">
) {
  return coupon.discountType === "percent"
    ? `${coupon.discountValue}%`
    : clp.format(coupon.discountValue);
}

export function couponTypeLabel(type: CouponDiscountType) {
  return type === "percent" ? "Porcentaje" : "Monto fijo";
}

export function couponStateLabel(
  coupon: Pick<AppliedCoupon, "redeemed" | "released">
) {
  if (coupon.released) return "Liberado: el código quedó disponible";
  return coupon.redeemed ? "Usado (pago registrado)" : "Tomado, sin pago";
}

/**
 * One line with everything an order needs to say about its coupon, e.g.
 * `VV-ABCD-2345, porcentaje 20%, descuento $18.000`.
 */
export function couponSummaryLine(
  coupon: Pick<CouponTerms, "code" | "discountType" | "discountValue">,
  discountClp: number,
  formatAmount: (amount: number) => string = (amount) => clp.format(amount)
) {
  const value =
    coupon.discountType === "percent"
      ? `${coupon.discountValue}%`
      : formatAmount(coupon.discountValue);
  return `${coupon.code}, ${couponTypeLabel(coupon.discountType).toLowerCase()} ${value}, descuento ${formatAmount(discountClp)}`;
}

export function couponShortLabel(
  coupon: Pick<CouponTerms, "code" | "discountType" | "discountValue">
) {
  return `${coupon.code} (${couponDiscountLabel(coupon)})`;
}

/** `YYYY-MM-DD` to `31 de diciembre de 2027`, without time zone shifts. */
export function couponDateLabel(value: string) {
  return new Intl.DateTimeFormat("es-CL", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00.000Z`));
}

export function couponToday(now: Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone: LODGING_TIME_ZONE,
    year: "numeric",
  }).format(now);
}

/** One year after `today`; 29 February falls back to 28 February. */
export function maxCouponExpiry(today: string) {
  const [year, month, day] = today.split("-") as [string, string, string];
  const safeDay = month === "02" && day === "29" ? "28" : day;
  return `${Number(year) + 1}-${month}-${safeDay}`;
}

export function couponStatus(
  coupon: Pick<
    CouponRecord,
    "expiresOn" | "holdExpiresAt" | "redeemedAt" | "reservationId"
  >,
  now: Date = new Date()
): CouponStatus {
  if (coupon.redeemedAt) return "redeemed";
  if (coupon.reservationId) return "reserved";
  if (coupon.holdExpiresAt && coupon.holdExpiresAt.getTime() > now.getTime())
    return "reserved";
  return couponToday(now) > coupon.expiresOn ? "expired" : "available";
}

/**
 * The yearly cap applies to everything: the booking is made and the stay ends
 * on or before the expiry date.
 */
export function assertCouponUsable(
  coupon: Parameters<typeof couponStatus>[0],
  stay: Readonly<{ checkOut: string }>,
  now: Date = new Date()
) {
  const status = couponStatus(coupon, now);
  if (status !== "available") throw new CouponUnavailableError(status);
  if (stay.checkOut > coupon.expiresOn)
    throw new CouponUnavailableError("stay_after_expiry");
}

/** Without I, L, O, 0 and 1, which are misread when typed by hand. */
const codeAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/**
 * The code is the only secret: 31^12 (about 8 x 10^17) combinations, far
 * beyond guessing even without any rate limit.
 */
const codeLength = 12;
const codePattern = new RegExp(`^VV(-[${codeAlphabet}]{4}){3}$`);

function formatCode(body: string) {
  return `VV-${body.match(/.{4}/g)!.join("-")}`;
}

export function generateCouponCode() {
  const characters: string[] = [];
  // Bytes over the last full multiple are discarded, so no letter is likelier.
  const limit = 256 - (256 % codeAlphabet.length);
  while (characters.length < codeLength) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      if (byte >= limit || characters.length === codeLength) continue;
      characters.push(codeAlphabet[byte % codeAlphabet.length]!);
    }
  }
  return formatCode(characters.join(""));
}

/** Accepts the code as a guest types it; `null` when it cannot be a code. */
export function normalizeCouponCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const compact = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = compact.startsWith("VV") ? compact.slice(2) : compact;
  if (body.length !== codeLength) return null;
  const code = formatCode(body);
  return codePattern.test(code) ? code : null;
}

/** A code typed in a booking: absent stays absent, garbage is "not found". */
export function parseRequestedCouponCode(value: unknown) {
  if (value === undefined || value === null || value === "") return undefined;
  const code = normalizeCouponCode(value);
  if (!code) throw new CouponUnavailableError("not_found");
  return code;
}

export const maxCouponAmountClp = 10_000_000;

export type NewCouponInput = Readonly<{
  discountType: CouponDiscountType;
  discountValue: number;
  expiresOn: string;
  recipientName?: string;
}>;

export class CouponInputError extends Error {
  readonly code = "INVALID_COUPON_INPUT" as const;

  constructor(message: string) {
    super(message);
    this.name = "CouponInputError";
  }
}

export function parseNewCouponInput(
  candidate: Readonly<Record<string, unknown>>,
  today: string = couponToday()
): NewCouponInput {
  const discountType = candidate.discountType;
  if (discountType !== "percent" && discountType !== "amount")
    throw new CouponInputError("Elige si el descuento es porcentaje o monto.");

  const discountValue = Number(candidate.discountValue);
  if (!Number.isSafeInteger(discountValue) || discountValue < 1)
    throw new CouponInputError("Indica un descuento en números enteros.");
  if (discountType === "percent" && discountValue > 100)
    throw new CouponInputError("El porcentaje va de 1 a 100.");
  if (discountType === "amount" && discountValue > maxCouponAmountClp)
    throw new CouponInputError("El monto es demasiado alto.");

  const expiresOn = String(candidate.expiresOn ?? "") || maxCouponExpiry(today);
  const parsed = new Date(`${expiresOn}T12:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(expiresOn) ||
    Number.isNaN(parsed.valueOf()) ||
    parsed.toISOString().slice(0, 10) !== expiresOn
  )
    throw new CouponInputError("Indica una fecha de vencimiento válida.");
  if (expiresOn < today)
    throw new CouponInputError("El vencimiento no puede estar en el pasado.");
  if (expiresOn > maxCouponExpiry(today))
    throw new CouponInputError("El vencimiento es como máximo a un año.");

  const recipientName = String(candidate.recipientName ?? "").trim();
  if (recipientName.length > 80)
    throw new CouponInputError("El nombre admite hasta 80 caracteres.");

  return Object.freeze({
    discountType,
    discountValue,
    expiresOn,
    ...(recipientName ? { recipientName } : {}),
  });
}
