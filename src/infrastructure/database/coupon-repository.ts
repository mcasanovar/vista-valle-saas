import "server-only";

import { and, desc, eq, inArray, isNull } from "drizzle-orm";

import {
  assertCouponUsable,
  couponDiscountClp,
  CouponUnavailableError,
  type AppliedCoupon,
  type CouponRecord,
} from "@/features/coupons/coupon";
import type { CouponRepository } from "@/features/coupons/coupon-repository";
import {
  coupons,
  reservationCoupons,
  reservationHolds,
  reservations,
} from "@/persistence/schema";
import type {
  ProductionDatabase,
  ProductionDatabaseTransaction,
} from "./client";

type CouponRow = typeof coupons.$inferSelect;

function toCouponRecord(
  row: CouponRow,
  holdExpiresAt?: Date | null,
  reservationPublicId?: string | null
): CouponRecord {
  return Object.freeze({
    code: row.code,
    createdAt: row.createdAt,
    discountType: row.discountType,
    discountValue: row.discountValue,
    expiresOn: row.expiresOn,
    holdExpiresAt: holdExpiresAt ?? undefined,
    id: row.id,
    recipientName: row.recipientName ?? undefined,
    redeemedAt: row.redeemedAt ?? undefined,
    reservationId: row.reservationId ?? undefined,
    reservationPublicId: reservationPublicId ?? undefined,
  });
}

const selectWithContext = (db: ProductionDatabase) =>
  db
    .select({
      coupon: coupons,
      holdExpiresAt: reservationHolds.expiresAt,
      reservationPublicId: reservations.publicId,
    })
    .from(coupons)
    .leftJoin(reservationHolds, eq(coupons.holdId, reservationHolds.id))
    .leftJoin(reservations, eq(coupons.reservationId, reservations.id));

export function createDrizzleCouponRepository(
  db: ProductionDatabase
): CouponRepository {
  return Object.freeze({
    create: async (input) => {
      const [row] = await db
        .insert(coupons)
        .values({
          code: input.code,
          createdByUserId: input.actorUserId,
          discountType: input.discountType,
          discountValue: input.discountValue,
          expiresOn: input.expiresOn,
          recipientName: input.recipientName,
        })
        .returning();
      if (!row) throw new Error("Failed to insert coupon: no row returned");
      return toCouponRecord(row);
    },
    findByCode: async (code) => {
      const [row] = await selectWithContext(db).where(eq(coupons.code, code));
      return row
        ? toCouponRecord(row.coupon, row.holdExpiresAt, row.reservationPublicId)
        : null;
    },
    list: async () => {
      const rows = await selectWithContext(db).orderBy(desc(coupons.createdAt));
      return Object.freeze(
        rows.map((row) =>
          toCouponRecord(row.coupon, row.holdExpiresAt, row.reservationPublicId)
        )
      );
    },
  });
}

/**
 * Locks the coupon row for the rest of the transaction, so two bookings can
 * never take the same coupon, and validates it against the stay.
 */
export async function lockUsableCoupon(
  tx: ProductionDatabaseTransaction,
  code: string,
  stay: Readonly<{ checkOut: string; netClp: number }>
) {
  const [row] = await tx
    .select()
    .from(coupons)
    .where(eq(coupons.code, code))
    .for("update");
  if (!row) throw new CouponUnavailableError("not_found");
  const [hold] = row.holdId
    ? await tx
        .select({ expiresAt: reservationHolds.expiresAt })
        .from(reservationHolds)
        .where(eq(reservationHolds.id, row.holdId))
    : [];
  assertCouponUsable(toCouponRecord(row, hold?.expiresAt), stay);
  return Object.freeze({
    discountClp: couponDiscountClp(row, stay.netClp),
    id: row.id,
  });
}

/** Takes a coupon locked by `lockUsableCoupon` in this same transaction. */
export async function attachCoupon(
  tx: ProductionDatabaseTransaction,
  couponId: string,
  target:
    | Readonly<{ reservationId: string }>
    | Readonly<{ discountClp: number; holdId: string }>
) {
  await tx
    .update(coupons)
    .set({
      discountClp: "holdId" in target ? target.discountClp : null,
      holdId: "holdId" in target ? target.holdId : null,
      reservationId: "reservationId" in target ? target.reservationId : null,
      updatedAt: new Date(),
    })
    .where(eq(coupons.id, couponId));
  if ("reservationId" in target)
    await tx
      .insert(reservationCoupons)
      .values({ couponId, reservationId: target.reservationId });
}

export async function findCouponByHold(
  tx: ProductionDatabaseTransaction,
  holdId: string
) {
  const [row] = await tx
    .select()
    .from(coupons)
    .where(eq(coupons.holdId, holdId))
    .for("update");
  return row ?? null;
}

/** An abandoned or failed online checkout gives its coupon back. */
export async function detachCouponFromHold(
  tx: ProductionDatabaseTransaction,
  holdId: string
) {
  await tx
    .update(coupons)
    .set({ discountClp: null, holdId: null, updatedAt: new Date() })
    .where(eq(coupons.holdId, holdId));
}

/** An approved online payment confirms the reservation and uses the coupon. */
export async function redeemHoldCoupon(
  tx: ProductionDatabaseTransaction,
  couponId: string,
  reservationId: string
) {
  await tx
    .update(coupons)
    .set({
      holdId: null,
      redeemedAt: new Date(),
      reservationId,
      updatedAt: new Date(),
    })
    .where(eq(coupons.id, couponId));
  await tx.insert(reservationCoupons).values({ couponId, reservationId });
}

export async function findAppliedCoupon(
  db: Pick<ProductionDatabase, "select">,
  reservationId: string
): Promise<AppliedCoupon | undefined> {
  const applied = await findAppliedCoupons(db, [reservationId]);
  return applied.get(reservationId);
}

/** The coupon each of these reservations was booked with, if any. */
export async function findAppliedCoupons(
  db: Pick<ProductionDatabase, "select">,
  reservationIds: readonly string[]
): Promise<ReadonlyMap<string, AppliedCoupon>> {
  if (reservationIds.length === 0) return new Map();
  const rows = await db
    .select({
      coupon: coupons,
      reservationId: reservationCoupons.reservationId,
    })
    .from(reservationCoupons)
    .innerJoin(coupons, eq(reservationCoupons.couponId, coupons.id))
    .where(inArray(reservationCoupons.reservationId, [...reservationIds]));
  return new Map(
    rows.map(({ coupon, reservationId }) => {
      const linked = coupon.reservationId === reservationId;
      return [
        reservationId,
        Object.freeze({
          code: coupon.code,
          discountType: coupon.discountType,
          discountValue: coupon.discountValue,
          expiresOn: coupon.expiresOn,
          redeemed: linked && Boolean(coupon.redeemedAt),
          released: !linked,
        }),
      ] as const;
    })
  );
}

/** Burns the reservation's coupon once its payment is registered. */
export async function redeemReservationCoupon(
  db: ProductionDatabaseTransaction,
  reservationId: string
) {
  await db
    .update(coupons)
    .set({ redeemedAt: new Date(), updatedAt: new Date() })
    .where(
      and(eq(coupons.reservationId, reservationId), isNull(coupons.redeemedAt))
    );
}

/** Cancellation or no-show: an unpaid coupon can be used again. */
export async function releaseReservationCoupon(
  tx: ProductionDatabaseTransaction,
  reservationId: string
) {
  await tx
    .update(coupons)
    .set({ discountClp: null, reservationId: null, updatedAt: new Date() })
    .where(
      and(eq(coupons.reservationId, reservationId), isNull(coupons.redeemedAt))
    );
}
