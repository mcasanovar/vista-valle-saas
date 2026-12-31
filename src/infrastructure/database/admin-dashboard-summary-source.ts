import "server-only";

import { and, eq, inArray, or, sql } from "drizzle-orm";

import type { ReservationOrigin } from "@/features/reservations";
import { invoiceAmountsOf, uncollectedVatClp } from "@/features/reservations";
import {
  cashFlowCarryovers,
  payments,
  reservationItems,
  reservations,
  rooms,
} from "@/persistence/schema";
import type { ProductionDatabase } from "./client";

/** Reservation statuses counted as a materialized stay for revenue, channel and occupancy purposes (see design.md decision 3). Also reused by `dashboard.ts`'s mock aggregator so both branches apply the same rule. */
export const validStatuses = ["confirmed", "completed"] as const;

export const allOrigins: readonly ReservationOrigin[] = [
  "website",
  "airbnb",
  "booking",
  "phone",
  "whatsapp",
  "admin",
];

/**
 * The day a reservation counts on in the summary: its check-in or, when the
 * administrator moved it to a later month (`carry-over-late-reservations`),
 * the first day of that month. `greatest` ignores the null of one never moved.
 * Every figure uses it, so a moved reservation leaves its month in all of them.
 */
const countingDay = sql<string>`greatest(${reservations.checkIn}, ${cashFlowCarryovers.month})`;

const movedToMonth = eq(cashFlowCarryovers.reservationId, reservations.id);

function countsWithin(range: AdminDashboardMonthRange) {
  return and(
    sql`${countingDay} >= ${range.from}::date`,
    sql`${countingDay} <= ${range.to}::date`
  );
}

export type AdminDashboardMonthRange = Readonly<{
  /** Inclusive, `YYYY-MM-DD`. */
  from: string;
  /** Inclusive, `YYYY-MM-DD`. */
  to: string;
}>;

export type AdminDashboardChannelBreakdown = Readonly<{
  origin: ReservationOrigin;
  reservationCount: number;
  approvedAmountClp: number;
}>;

export type AdminDashboardRoomOccupancy = Readonly<{
  roomId: string;
  roomName: string;
  occupiedNights: number;
  availableNights: number;
  occupancyPercentage: number;
}>;

export type AdminDashboardDailySales = Readonly<{
  /** `YYYY-MM-DD`. */
  day: string;
  amountClp: number;
  /** Valid (`confirmed`/`completed`) reservations counting that day (see `countingDay`), regardless of payment status - shown alongside the amount so a hover can explain a day's activity, not just its revenue. */
  reservationCount: number;
}>;

export type AdminDashboardMonthlySummary = Readonly<{
  approvedRevenueClp: number;
  /** Approved revenue plus the IVA of invoiced reservations it does not include yet, so every invoice's IVA counts once. */
  totalEarnedClp: number;
  /** IVA of the valid reservations counting in the period that require an invoice, paid or not. */
  invoiceVatClp: number;
  /** IVA invoiced in each `YYYY-MM` of `vatRange`; a month without invoices is absent. */
  vatByMonthClp: Readonly<Record<string, number>>;
  validReservationCount: number;
  cancelledReservationCount: number;
  noShowReservationCount: number;
  channelBreakdown: readonly AdminDashboardChannelBreakdown[];
  roomOccupancy: readonly AdminDashboardRoomOccupancy[];
  dailySales: readonly AdminDashboardDailySales[];
}>;

/** Also reused by `dashboard.ts`'s mock aggregator to keep both branches' date math identical. */
export function daysBetweenInclusive(fromISO: string, toISO: string): number {
  const from = Date.parse(`${fromISO}T00:00:00Z`);
  const to = Date.parse(`${toISO}T00:00:00Z`);
  return Math.max(0, Math.round((to - from) / 86_400_000) + 1);
}

export function everyDayOf(range: AdminDashboardMonthRange): readonly string[] {
  const days: string[] = [];
  const total = daysBetweenInclusive(range.from, range.to);
  const start = Date.parse(`${range.from}T00:00:00Z`);
  for (let index = 0; index < total; index += 1) {
    days.push(new Date(start + index * 86_400_000).toISOString().slice(0, 10));
  }
  return days;
}

/** Also reused by `dashboard.ts`, for the average and its mock aggregator. */
export function occupancyPercentageOf(occupied: number, available: number) {
  return available === 0
    ? 0
    : Math.min(100, Math.round((occupied / available) * 100));
}

/** Also reused by `dashboard.ts`'s mock aggregator. */
export function isWithin(day: string, range: AdminDashboardMonthRange) {
  return day >= range.from && day <= range.to;
}

/** Also reused by `dashboard.ts`'s mock aggregator. */
export function vatByMonthOf(
  invoices: readonly Readonly<{ day: string; totalClp: number }>[]
): Readonly<Record<string, number>> {
  const byMonth: Record<string, number> = {};
  for (const { day, totalClp } of invoices) {
    const month = day.slice(0, 7);
    byMonth[month] = (byMonth[month] ?? 0) + invoiceAmountsOf(totalClp).vatClp;
  }
  return Object.freeze(byMonth);
}

/**
 * Counts the reservations of `range` by status, and sums the
 * approved-payment revenue of the valid (`confirmed`/`completed`) ones -
 * see design.md decision 3 for why this is one query instead of joining
 * every metric together.
 */
async function queryReservationCountsAndRevenue(
  db: ProductionDatabase,
  range: AdminDashboardMonthRange,
  vatRange?: AdminDashboardMonthRange
) {
  const [statusRows, [revenueRow], invoiceRows] = await Promise.all([
    db
      .select({
        count: sql<number>`count(*)::int`,
        status: reservations.status,
      })
      .from(reservations)
      .leftJoin(cashFlowCarryovers, movedToMonth)
      .where(countsWithin(range))
      .groupBy(reservations.status),
    db
      .select({
        approvedRevenueClp: sql<number>`coalesce(sum(${payments.amountClp}), 0)::int`,
      })
      .from(payments)
      .innerJoin(reservations, eq(payments.reservationId, reservations.id))
      .leftJoin(cashFlowCarryovers, movedToMonth)
      .where(
        and(
          countsWithin(range),
          eq(payments.status, "approved"),
          inArray(reservations.status, validStatuses)
        )
      ),
    db
      .select({
        approvedClp: sql<number>`coalesce(sum(${payments.amountClp}) filter (where ${payments.status} = 'approved'), 0)::int`,
        day: sql<string>`${countingDay}::text`,
        totalClp: reservations.totalClp,
      })
      .from(reservations)
      .leftJoin(cashFlowCarryovers, movedToMonth)
      .leftJoin(payments, eq(payments.reservationId, reservations.id))
      .where(
        and(
          // One query for both: the invoices of the period and those whose
          // IVA the cash flow subtracts, which start a month earlier.
          or(countsWithin(range), vatRange && countsWithin(vatRange)),
          eq(reservations.invoiceRequested, true),
          inArray(reservations.status, validStatuses)
        )
      )
      .groupBy(reservations.id, cashFlowCarryovers.reservationId),
  ]);

  const validReservationCount = statusRows
    .filter((row) => (validStatuses as readonly string[]).includes(row.status))
    .reduce((total, row) => total + row.count, 0);
  const cancelledReservationCount =
    statusRows.find((row) => row.status === "cancelled")?.count ?? 0;
  const noShowReservationCount =
    statusRows.find((row) => row.status === "no_show")?.count ?? 0;

  const approvedRevenueClp = revenueRow?.approvedRevenueClp ?? 0;
  const invoicedRows = invoiceRows.filter((row) => isWithin(row.day, range));

  return {
    approvedRevenueClp,
    cancelledReservationCount,
    // Summed per reservation with the same rounding every other screen uses.
    invoiceVatClp: invoicedRows.reduce(
      (total, row) => total + invoiceAmountsOf(row.totalClp).vatClp,
      0
    ),
    noShowReservationCount,
    totalEarnedClp: invoicedRows.reduce(
      (total, row) => total + uncollectedVatClp(row.totalClp, row.approvedClp),
      approvedRevenueClp
    ),
    validReservationCount,
    vatByMonthClp: vatByMonthOf(
      invoiceRows.filter((row) => vatRange && isWithin(row.day, vatRange))
    ),
  };
}

/** Zero-fills every channel with no reservation in `range` so the breakdown never silently drops one (spec scenario "Canal sin reservas en el mes"). */
async function queryChannelBreakdown(
  db: ProductionDatabase,
  range: AdminDashboardMonthRange
): Promise<readonly AdminDashboardChannelBreakdown[]> {
  const rows = await db
    .select({
      approvedAmountClp: sql<number>`coalesce(sum(${payments.amountClp}) filter (where ${payments.status} = 'approved'), 0)::int`,
      origin: reservations.origin,
      reservationCount: sql<number>`count(distinct ${reservations.id})::int`,
    })
    .from(reservations)
    .leftJoin(cashFlowCarryovers, movedToMonth)
    .leftJoin(payments, eq(payments.reservationId, reservations.id))
    .where(
      and(countsWithin(range), inArray(reservations.status, validStatuses))
    )
    .groupBy(reservations.origin);

  const byOrigin = new Map(rows.map((row) => [row.origin, row]));
  return Object.freeze(
    allOrigins.map((origin) =>
      Object.freeze({
        approvedAmountClp: byOrigin.get(origin)?.approvedAmountClp ?? 0,
        origin,
        reservationCount: byOrigin.get(origin)?.reservationCount ?? 0,
      })
    )
  );
}

/**
 * A night counts as occupied only for a `confirmed`/`completed` reservation
 * with at least one approved payment (spec: "Reserva confirmada sin pago
 * aprobado"). Available nights use the room's `createdAt` as a best-effort
 * inception bound, since the schema has no room-status history (design.md
 * decision 4) - a currently inactive room is excluded entirely. The nights a
 * moved reservation slept before the month it counts in are added to that
 * month, on top of its own, so the percentage stops at 100.
 */
async function queryRoomOccupancy(
  db: ProductionDatabase,
  range: AdminDashboardMonthRange
): Promise<readonly AdminDashboardRoomOccupancy[]> {
  const activeRooms = await db
    .select({ createdAt: rooms.createdAt, id: rooms.id, name: rooms.name })
    .from(rooms)
    .where(eq(rooms.active, true));

  if (activeRooms.length === 0) return Object.freeze([]);

  const exclusiveEnd = new Date(
    Date.parse(`${range.to}T00:00:00Z`) + 86_400_000
  )
    .toISOString()
    .slice(0, 10);

  const occupiedRows = await db
    .select({
      occupiedNights: sql<number>`coalesce(sum(
        greatest(0, least(${reservations.checkOut}, ${exclusiveEnd}::date) - greatest(${countingDay}, ${range.from}::date))
        + case when ${cashFlowCarryovers.month} between ${range.from}::date and ${range.to}::date
          then greatest(0, least(${reservations.checkOut}, ${cashFlowCarryovers.month}) - ${reservations.checkIn})
          else 0 end
      ), 0)::int`,
      roomId: reservationItems.roomId,
    })
    .from(reservationItems)
    .innerJoin(
      reservations,
      eq(reservationItems.reservationId, reservations.id)
    )
    .leftJoin(cashFlowCarryovers, movedToMonth)
    .where(
      and(
        inArray(reservations.status, validStatuses),
        sql`${countingDay} < ${exclusiveEnd}::date`,
        // A moved stay may have ended before the month it counts in.
        sql`greatest(${reservations.checkOut}, ${cashFlowCarryovers.month} + 1) > ${range.from}::date`,
        sql`exists (
          select 1 from ${payments}
          where ${payments.reservationId} = ${reservations.id}
            and ${payments.status} = 'approved'
        )`
      )
    )
    .groupBy(reservationItems.roomId);

  const occupiedByRoom = new Map(
    occupiedRows.map((row) => [row.roomId, row.occupiedNights])
  );

  return Object.freeze(
    activeRooms.map((room) => {
      const inception = room.createdAt.toISOString().slice(0, 10);
      const availableFrom = inception > range.from ? inception : range.from;
      const availableNights =
        availableFrom > range.to
          ? 0
          : daysBetweenInclusive(availableFrom, range.to);
      const occupiedNights = occupiedByRoom.get(room.id) ?? 0;
      return Object.freeze({
        availableNights,
        occupancyPercentage: occupancyPercentageOf(
          occupiedNights,
          availableNights
        ),
        occupiedNights,
        roomId: room.id,
        roomName: room.name ?? "",
      });
    })
  );
}

/** Zero-fills every day of `range` so an empty result is distinguishable from "no data yet" (spec scenario "Mes sin ventas"). */
async function queryDailySales(
  db: ProductionDatabase,
  range: AdminDashboardMonthRange
): Promise<readonly AdminDashboardDailySales[]> {
  const rows = await db
    .select({
      amountClp: sql<number>`coalesce(sum(${payments.amountClp}) filter (where ${payments.status} = 'approved'), 0)::int`,
      day: sql<string>`${countingDay}::text`,
      reservationCount: sql<number>`count(distinct ${reservations.id})::int`,
    })
    .from(reservations)
    .leftJoin(cashFlowCarryovers, movedToMonth)
    .leftJoin(payments, eq(payments.reservationId, reservations.id))
    .where(
      and(countsWithin(range), inArray(reservations.status, validStatuses))
    )
    .groupBy(countingDay);

  const byDay = new Map(rows.map((row) => [row.day, row]));
  return Object.freeze(
    everyDayOf(range).map((day) => {
      const found = byDay.get(day);
      return Object.freeze({
        amountClp: found?.amountClp ?? 0,
        day,
        reservationCount: found?.reservationCount ?? 0,
      });
    })
  );
}

export async function getAdminDashboardMonthlySummary(
  db: ProductionDatabase,
  range: AdminDashboardMonthRange,
  vatRange?: AdminDashboardMonthRange
): Promise<AdminDashboardMonthlySummary> {
  const [counts, channelBreakdown, roomOccupancy, dailySales] =
    await Promise.all([
      queryReservationCountsAndRevenue(db, range, vatRange),
      queryChannelBreakdown(db, range),
      queryRoomOccupancy(db, range),
      queryDailySales(db, range),
    ]);

  return Object.freeze({
    ...counts,
    channelBreakdown,
    dailySales,
    roomOccupancy,
  });
}
