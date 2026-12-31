import "server-only";

import { and, asc, desc, eq, gte, inArray, lt, or, sql } from "drizzle-orm";

import type { CashFlowCarryoverRepository } from "@/features/admin";
// eslint-disable-next-line architecture/feature-public-api -- pure rules: the admin barrel would load the whole panel, and it imports this adapter.
import { nextMonth } from "@/features/admin/cash-flow";
import { amountDueClp, uncollectedVatClp } from "@/features/reservations";
import {
  cashFlowCarryovers,
  guests,
  payments,
  reservations,
} from "@/persistence/schema";
import { validStatuses } from "./admin-dashboard-summary-source";
import type { ProductionDatabase } from "./client";

/** Months are stored as their first day. */
const firstDayOf = (month: string) => `${month}-01`;

const approvedClp = sql<number>`coalesce(sum(${payments.amountClp}) filter (where ${payments.status} = 'approved'), 0)::int`;

/**
 * Editing the dates can bring the check-in to the month it was moved to, or
 * past it. It then counts in the month of its check-in, like any other.
 */
const stillMoved = sql`${cashFlowCarryovers.month} > ${reservations.checkIn}`;

function guestNameOf(
  row: Readonly<{ firstName: string; lastName: string }>
): string {
  return `${row.firstName} ${row.lastName}`.trim();
}

export function createDrizzleCashFlowCarryoverRepository(
  db: ProductionDatabase
): CashFlowCarryoverRepository {
  return Object.freeze({
    clear: async (reservationId) => {
      await db
        .delete(cashFlowCarryovers)
        .where(eq(cashFlowCarryovers.reservationId, reservationId));
    },
    listBetween: async (from, to) => {
      const start = firstDayOf(from);
      const end = firstDayOf(nextMonth(to));
      const rows = await db
        .select({
          approvedClp,
          checkIn: reservations.checkIn,
          firstName: guests.firstName,
          invoiceRequested: reservations.invoiceRequested,
          lastName: guests.lastName,
          month: cashFlowCarryovers.month,
          reservationId: reservations.id,
          totalClp: reservations.totalClp,
        })
        .from(cashFlowCarryovers)
        .innerJoin(
          reservations,
          eq(cashFlowCarryovers.reservationId, reservations.id)
        )
        .innerJoin(guests, eq(reservations.guestId, guests.id))
        .leftJoin(payments, eq(payments.reservationId, reservations.id))
        .where(
          and(
            stillMoved,
            inArray(reservations.status, validStatuses),
            or(
              and(
                gte(cashFlowCarryovers.month, start),
                lt(cashFlowCarryovers.month, end)
              ),
              and(
                gte(reservations.checkIn, start),
                lt(reservations.checkIn, end)
              )
            )
          )
        )
        .groupBy(cashFlowCarryovers.reservationId, reservations.id, guests.id)
        .orderBy(asc(reservations.checkIn), asc(reservations.id));
      return Object.freeze(
        rows.map((row) =>
          Object.freeze({
            // The same amount the reservation adds to «Total ganado».
            amountClp:
              row.approvedClp +
              (row.invoiceRequested
                ? uncollectedVatClp(row.totalClp, row.approvedClp)
                : 0),
            checkIn: row.checkIn,
            guest: guestNameOf(row),
            month: row.month.slice(0, 7),
            paymentPending: row.approvedClp < row.totalClp,
            reservationId: row.reservationId,
          })
        )
      );
    },
    listReservations: async (month) => {
      const rows = await db
        .select({
          approvedClp,
          checkIn: reservations.checkIn,
          checkOut: reservations.checkOut,
          createdAt: reservations.createdAt,
          firstName: guests.firstName,
          id: reservations.id,
          invoiceRequested: reservations.invoiceRequested,
          lastName: guests.lastName,
          month: cashFlowCarryovers.month,
          totalClp: reservations.totalClp,
        })
        .from(reservations)
        .innerJoin(guests, eq(reservations.guestId, guests.id))
        .leftJoin(
          cashFlowCarryovers,
          and(eq(cashFlowCarryovers.reservationId, reservations.id), stillMoved)
        )
        .leftJoin(payments, eq(payments.reservationId, reservations.id))
        .where(
          and(
            gte(reservations.checkIn, firstDayOf(month)),
            lt(reservations.checkIn, firstDayOf(nextMonth(month))),
            inArray(reservations.status, validStatuses)
          )
        )
        .groupBy(reservations.id, guests.id, cashFlowCarryovers.reservationId)
        .orderBy(desc(reservations.createdAt), asc(reservations.id));
      return Object.freeze(
        rows.map((row) =>
          Object.freeze({
            checkIn: row.checkIn,
            checkOut: row.checkOut,
            countsInMonth: row.month?.slice(0, 7),
            createdAt: row.createdAt,
            guest: guestNameOf(row),
            id: row.id,
            paymentPending: row.approvedClp < row.totalClp,
            totalClp: amountDueClp(row.totalClp, row.invoiceRequested),
          })
        )
      );
    },
    moveToNextMonth: async ({ actorUserId, reservationId }) => {
      const [reservation] = await db
        .select({ checkIn: reservations.checkIn })
        .from(reservations)
        .where(
          and(
            eq(reservations.id, reservationId),
            inArray(reservations.status, validStatuses)
          )
        );
      if (!reservation) return null;
      const month = nextMonth(reservation.checkIn.slice(0, 7));
      const values = { createdByUserId: actorUserId, month: firstDayOf(month) };
      await db
        .insert(cashFlowCarryovers)
        .values({ ...values, reservationId })
        .onConflictDoUpdate({
          set: { ...values, updatedAt: new Date() },
          target: cashFlowCarryovers.reservationId,
        });
      return month;
    },
  });
}
