import {
  assertCouponUsable,
  couponDiscountClp,
  CouponUnavailableError,
  type AppliedCoupon,
  type CouponRecord,
  type NewCouponInput,
} from "./coupon";

export type CreateCouponInput = NewCouponInput &
  Readonly<{ actorUserId: string; code: string }>;

/** What the admin panel and the public pages need. */
export type CouponRepository = Readonly<{
  create: (input: CreateCouponInput) => Promise<CouponRecord>;
  findByCode: (code: string) => Promise<CouponRecord | null>;
  list: () => Promise<readonly CouponRecord[]>;
}>;

/** What a claim takes: a confirmed reservation, or an online checkout's hold. */
export type CouponClaimTarget =
  | Readonly<{ reservationId: string }>
  | Readonly<{ holdExpiresAt: Date; holdId: string }>;

/**
 * In-memory counterpart of the Drizzle coupon statements: the mock
 * reservation and hold repositories call it at the same points where the
 * production adapters write inside their transaction. Every method is
 * synchronous so a claim cannot interleave with another one.
 */
export type MockCouponLedger = CouponRepository &
  Readonly<{
    claim: (
      code: string,
      stay: Readonly<{ checkOut: string; netClp: number }>,
      target: CouponClaimTarget
    ) => number;
    /** Discount of the coupon the stay would take; throws if unusable. */
    quote: (
      code: string,
      stay: Readonly<{ checkOut: string; netClp: number }>
    ) => number;
    findApplied: (reservationId: string) => AppliedCoupon | undefined;
    moveHoldToReservation: (holdId: string, reservationId: string) => void;
    redeemForReservation: (reservationId: string) => void;
    releaseHold: (holdId: string) => void;
    releaseForReservation: (reservationId: string) => void;
  }>;

type StoredCoupon = CouponRecord &
  Readonly<{ discountClp?: number; holdId?: string }>;

export function createMockCouponLedger(): MockCouponLedger {
  const coupons = new Map<string, StoredCoupon>();
  /** Reservation id to code: survives the coupon being released. */
  const bookedWith = new Map<string, string>();

  const usable = (code: string, checkOut: string) => {
    const coupon = coupons.get(code);
    if (!coupon) throw new CouponUnavailableError("not_found");
    assertCouponUsable(coupon, { checkOut });
    return coupon;
  };
  const byReservation = (reservationId: string) =>
    [...coupons.values()].find(
      (coupon) => coupon.reservationId === reservationId
    );
  const save = (coupon: StoredCoupon) =>
    coupons.set(coupon.code, Object.freeze(coupon));
  const free = (coupon: StoredCoupon) => {
    const {
      discountClp: _discountClp,
      holdExpiresAt: _holdExpiresAt,
      holdId: _holdId,
      reservationId: _reservationId,
      ...rest
    } = coupon;
    save(rest);
  };

  return Object.freeze({
    create: async (input) => {
      if (coupons.has(input.code)) throw new Error("Coupon code collision");
      const { actorUserId: _actorUserId, ...terms } = input;
      const coupon: StoredCoupon = Object.freeze({
        ...terms,
        createdAt: new Date(),
        id: crypto.randomUUID(),
      });
      save(coupon);
      return coupon;
    },
    findByCode: async (code) => coupons.get(code) ?? null,
    list: async () =>
      Object.freeze(
        [...coupons.values()].sort(
          (left, right) => right.createdAt.getTime() - left.createdAt.getTime()
        )
      ),
    quote: (code, stay) =>
      couponDiscountClp(usable(code, stay.checkOut), stay.netClp),
    claim: (code, stay, target) => {
      const coupon = usable(code, stay.checkOut);
      const discountClp = couponDiscountClp(coupon, stay.netClp);
      save({ ...coupon, ...target, discountClp });
      if ("reservationId" in target) bookedWith.set(target.reservationId, code);
      return discountClp;
    },
    findApplied: (reservationId) => {
      const code = bookedWith.get(reservationId);
      const coupon = code ? coupons.get(code) : undefined;
      if (!coupon) return undefined;
      const linked = coupon.reservationId === reservationId;
      return Object.freeze({
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        expiresOn: coupon.expiresOn,
        redeemed: linked && Boolean(coupon.redeemedAt),
        released: !linked,
      });
    },
    moveHoldToReservation: (holdId, reservationId) => {
      const coupon = [...coupons.values()].find(
        (item) => item.holdId === holdId
      );
      if (!coupon) return;
      const {
        holdExpiresAt: _holdExpiresAt,
        holdId: _holdId,
        ...rest
      } = coupon;
      // Only an approved online payment turns a hold into a reservation.
      save({ ...rest, redeemedAt: new Date(), reservationId });
      bookedWith.set(reservationId, coupon.code);
    },
    redeemForReservation: (reservationId) => {
      const coupon = byReservation(reservationId);
      if (coupon && !coupon.redeemedAt)
        save({ ...coupon, redeemedAt: new Date() });
    },
    releaseHold: (holdId) => {
      const coupon = [...coupons.values()].find(
        (item) => item.holdId === holdId
      );
      if (coupon) free(coupon);
    },
    releaseForReservation: (reservationId) => {
      const coupon = byReservation(reservationId);
      // A redeemed coupon stays used: its payment was already registered.
      if (coupon && !coupon.redeemedAt) free(coupon);
    },
  });
}

const canonicalMockCouponLedgerKey = Symbol.for(
  "vista-valle.mock.canonical-coupon-ledger"
);

export function getCanonicalMockCouponLedger(): MockCouponLedger {
  const scope = globalThis as typeof globalThis & {
    [canonicalMockCouponLedgerKey]?: MockCouponLedger;
  };
  return (scope[canonicalMockCouponLedgerKey] ??= createMockCouponLedger());
}
