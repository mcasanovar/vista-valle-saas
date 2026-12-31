import "server-only";

import { getServerEnvironment } from "@/config/server";
import {
  getOperationalAlerts,
  type OperationalAlert,
} from "@/features/admin/operational-alerts";
import {
  getAdminReservationSource,
  type AdminReservation,
} from "@/features/admin/reservations";
import type {
  ReservationOrigin,
  ReservationStatus,
} from "@/features/reservations";
import { invoiceAmountsOf, uncollectedVatClp } from "@/features/reservations";
import {
  allOrigins,
  daysBetweenInclusive,
  everyDayOf,
  getAdminDashboardMonthlySummary,
  isWithin,
  occupancyPercentageOf,
  validStatuses,
  vatByMonthOf,
  type AdminDashboardChannelBreakdown,
  type AdminDashboardDailySales,
  type AdminDashboardMonthRange,
  type AdminDashboardMonthlySummary as MonthlySummaryCore,
  type AdminDashboardRoomOccupancy,
} from "@/infrastructure/database/admin-dashboard-summary-source";

export type {
  AdminDashboardChannelBreakdown,
  AdminDashboardDailySales,
  AdminDashboardRoomOccupancy,
};
import { listAdminReservations } from "@/infrastructure/database/admin-reservation-source";
import { createProductionDatabase } from "@/infrastructure/database/client";
import { createDatabaseBoundary } from "@/infrastructure/database/server";
import { requireAdministrator } from "@/infrastructure/auth/authorization";
import { captureServerException } from "@/infrastructure/observability/sentry";

import {
  cashFlowBoundsOf,
  cashFlowMonthsOf,
  cashFlowVatOf,
  previousMonth,
  type CashFlowData,
  type CashFlowExpense,
} from "./cash-flow";
import type { CashFlowCarryoverRepository } from "./cash-flow-carryover-repository";
import {
  getCashFlowCarryoverRepository,
  getCashFlowExpenseRepository,
  getCashFlowVatRepository,
} from "./cash-flow-source";
import type { CashFlowVatRepository } from "./cash-flow-vat-repository";

export type AdminDashboardKpis = Readonly<{
  approvedRevenueClp: number;
  invoiceVatClp: number;
  totalEarnedClp: number;
  validReservationCount: number;
  occupancyPercentage: number;
  openAlerts: number;
}>;

export type AdminRecentReservation = Readonly<{
  amountClp: number;
  checkIn: string;
  checkOut: string;
  /** Code of the coupon the order was booked with, if any. */
  couponCode?: string;
  guest: string;
  id: string;
  room: string;
  status: ReservationStatus;
}>;

/** A resolved dashboard period: a specific month, or a whole year when `month` is `null`. */
export type AdminDashboardPeriod = Readonly<{
  year: number;
  month: string | null;
}>;

export type AdminDashboardSummary = Readonly<{
  /** The period every field below except `kpis.openAlerts` and `recentReservations` is scoped to. */
  period: AdminDashboardPeriod;
  kpis: AdminDashboardKpis;
  cancelledReservationCount: number;
  noShowReservationCount: number;
  channelBreakdown: readonly AdminDashboardChannelBreakdown[];
  roomOccupancy: readonly AdminDashboardRoomOccupancy[];
  dailySales: readonly AdminDashboardDailySales[];
  /** Expenses of the period's cash flow; `null` when they could not be loaded. */
  cashFlow: CashFlowData | null;
  /** Global, newest-first - not scoped to `month` (see proposal.md). */
  recentReservations: readonly AdminRecentReservation[];
}>;

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const YEAR_PATTERN = /^\d{4}$/;

function currentMonth(): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    month: "2-digit",
    timeZone: "America/Santiago",
    year: "numeric",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return `${year}-${month}`;
}

function defaultPeriod(): AdminDashboardPeriod {
  const month = currentMonth();
  return Object.freeze({ month, year: Number(month.slice(0, 4)) });
}

/**
 * Exposed so the page/API route can resolve the same default period even
 * before (or without) a summary. A valid `month` wins over `year` (and
 * determines its own year); a valid `year` alone selects that whole year;
 * neither defaults to the current calendar month.
 */
export function resolveAdminDashboardPeriod(
  params?: Readonly<{ year?: string; month?: string }>
): AdminDashboardPeriod {
  const { month, year } = params ?? {};
  if (month && MONTH_PATTERN.test(month)) {
    return Object.freeze({ month, year: Number(month.slice(0, 4)) });
  }
  if (year && YEAR_PATTERN.test(year)) {
    return Object.freeze({ month: null, year: Number(year) });
  }
  return defaultPeriod();
}

function monthRange(month: string): AdminDashboardMonthRange {
  const [year, monthNumber] = month.split("-");
  const lastDay = new Date(
    Date.UTC(Number(year), Number(monthNumber), 0)
  ).getUTCDate();
  return Object.freeze({
    from: `${month}-01`,
    to: `${month}-${String(lastDay).padStart(2, "0")}`,
  });
}

/** Exposed for direct unit testing; also used by `getSummary` for a year-scoped period. */
export function yearRange(year: number): AdminDashboardMonthRange {
  return Object.freeze({
    from: `${year}-01-01`,
    to: `${year}-12-31`,
  });
}

function periodRange(period: AdminDashboardPeriod): AdminDashboardMonthRange {
  return period.month ? monthRange(period.month) : yearRange(period.year);
}

/** Invoices whose IVA the period pays: a month pays the previous one's. */
function vatRangeOf(
  period: AdminDashboardPeriod
): AdminDashboardMonthRange | undefined {
  const months = cashFlowMonthsOf(period, currentMonth());
  const [first, last] = [months[0], months.at(-1)];
  return first && last
    ? Object.freeze({
        from: monthRange(previousMonth(first)).from,
        to: monthRange(previousMonth(last)).to,
      })
    : undefined;
}

function normalizeLimit(limit: number) {
  return Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
}

function averageOccupancy(
  roomOccupancy: readonly AdminDashboardRoomOccupancy[]
): number {
  const totals = roomOccupancy.reduce(
    (accumulated, room) => ({
      available: accumulated.available + room.availableNights,
      occupied: accumulated.occupied + room.occupiedNights,
    }),
    { available: 0, occupied: 0 }
  );
  return occupancyPercentageOf(totals.occupied, totals.available);
}

/**
 * The administrative source carries its creation timestamp, so the operator
 * sees a deterministic newest-first order without inferring chronology from
 * a lodging date. Kept global (not scoped to the selected month) per
 * proposal.md.
 */
export function selectRecentAdminReservations(
  reservations: readonly AdminReservation[],
  limit: number
): readonly AdminRecentReservation[] {
  const maximum = normalizeLimit(limit);

  return Object.freeze(
    [...reservations]
      .sort(
        (left, right) => right.createdAt.getTime() - left.createdAt.getTime()
      )
      .slice(0, maximum)
      .map((reservation) => {
        return Object.freeze({
          amountClp: reservation.totalClp,
          checkIn: reservation.checkIn,
          checkOut: reservation.checkOut,
          guest: reservation.guestName,
          id: reservation.id,
          room: reservation.room,
          status: reservation.status,
        });
      })
  );
}

// ---- Mock aggregation ------------------------------------------------
//
// Applies the same rules as `admin-dashboard-summary-source.ts` (revenue
// only from approved payments on a confirmed/completed reservation, the
// same per-room inception bound, the same zero-filled channel/day lists) to
// an in-memory ledger instead of SQL, so the mock context and tests stay
// behaviorally aligned with production without needing a database.

export type MockDashboardPayment = Readonly<{
  status:
    | "pending"
    | "approved"
    | "rejected"
    | "cancelled"
    | "refunded"
    | "requires_action";
  amountClp: number;
}>;

export type MockDashboardReservation = Readonly<{
  id: string;
  origin: ReservationOrigin;
  status: ReservationStatus;
  checkIn: string;
  checkOut: string;
  roomId: string;
  payments: readonly MockDashboardPayment[];
  /** `YYYY-MM` it was moved to (`carry-over-late-reservations`); absent otherwise. */
  countsInMonth?: string;
  /** Net total of a reservation that requires an invoice; absent otherwise. */
  invoicedNetClp?: number;
}>;

export type MockDashboardRoom = Readonly<{
  id: string;
  name: string;
  active: boolean;
  createdAt: Date;
}>;

function approvedAmount(reservation: MockDashboardReservation): number {
  return reservation.payments
    .filter((payment) => payment.status === "approved")
    .reduce((total, payment) => total + payment.amountClp, 0);
}

/** Same rule as `countingDay` in `admin-dashboard-summary-source.ts`. */
function countingDayOf({
  checkIn,
  countsInMonth,
}: MockDashboardReservation): string {
  const firstDay = countsInMonth ? `${countsInMonth}-01` : checkIn;
  return firstDay > checkIn ? firstDay : checkIn;
}

/** Nights in `range`, plus those slept before the month it was moved to. */
function occupiedNightsOf(
  reservation: MockDashboardReservation,
  range: AdminDashboardMonthRange
): number {
  const { checkIn, checkOut } = reservation;
  const day = countingDayOf(reservation);
  const nights = overlapNights(day, checkOut, range);
  return day > checkIn && isWithin(day, range)
    ? nights +
        daysBetweenInclusive(checkIn, checkOut < day ? checkOut : day) -
        1
    : nights;
}

function overlapNights(
  checkIn: string,
  checkOut: string,
  range: AdminDashboardMonthRange
): number {
  const exclusiveEnd = new Date(
    Date.parse(`${range.to}T00:00:00Z`) + 86_400_000
  )
    .toISOString()
    .slice(0, 10);
  const start = checkIn > range.from ? checkIn : range.from;
  const end = checkOut < exclusiveEnd ? checkOut : exclusiveEnd;
  if (end <= start) return 0;
  return Math.round(
    (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) /
      86_400_000
  );
}

export function aggregateMockMonthlySummary(
  ledger: readonly MockDashboardReservation[],
  rooms: readonly MockDashboardRoom[],
  range: AdminDashboardMonthRange,
  vatRange?: AdminDashboardMonthRange
): MonthlySummaryCore {
  const inRange = ledger.filter((reservation) =>
    isWithin(countingDayOf(reservation), range)
  );
  const validReservations = inRange.filter((reservation) =>
    (validStatuses as readonly string[]).includes(reservation.status)
  );

  const channelBreakdown = allOrigins.map((origin) => {
    const rows = validReservations.filter((row) => row.origin === origin);
    return Object.freeze({
      approvedAmountClp: rows.reduce(
        (total, row) => total + approvedAmount(row),
        0
      ),
      origin,
      reservationCount: rows.length,
    });
  });

  const roomOccupancy = rooms
    .filter((room) => room.active)
    .map((room) => {
      const inception = room.createdAt.toISOString().slice(0, 10);
      const availableFrom = inception > range.from ? inception : range.from;
      const availableNights =
        availableFrom > range.to
          ? 0
          : daysBetweenInclusive(availableFrom, range.to);
      const occupiedNights = validReservations
        .filter((row) => row.roomId === room.id && approvedAmount(row) > 0)
        .reduce((total, row) => total + occupiedNightsOf(row, range), 0);
      return Object.freeze({
        availableNights,
        occupancyPercentage: occupancyPercentageOf(
          occupiedNights,
          availableNights
        ),
        occupiedNights,
        roomId: room.id,
        roomName: room.name,
      });
    });

  const dailySales = everyDayOf(range).map((day) => {
    const rows = validReservations.filter((row) => countingDayOf(row) === day);
    return Object.freeze({
      amountClp: rows.reduce((total, row) => total + approvedAmount(row), 0),
      day,
      reservationCount: rows.length,
    });
  });

  return Object.freeze({
    approvedRevenueClp: validReservations.reduce(
      (total, row) => total + approvedAmount(row),
      0
    ),
    cancelledReservationCount: inRange.filter(
      (row) => row.status === "cancelled"
    ).length,
    channelBreakdown: Object.freeze(channelBreakdown),
    dailySales: Object.freeze(dailySales),
    invoiceVatClp: validReservations.reduce(
      (total, row) =>
        row.invoicedNetClp === undefined
          ? total
          : total + invoiceAmountsOf(row.invoicedNetClp).vatClp,
      0
    ),
    noShowReservationCount: inRange.filter((row) => row.status === "no_show")
      .length,
    roomOccupancy: Object.freeze(roomOccupancy),
    totalEarnedClp: validReservations.reduce(
      (total, row) =>
        total +
        approvedAmount(row) +
        (row.invoicedNetClp === undefined
          ? 0
          : uncollectedVatClp(row.invoicedNetClp, approvedAmount(row))),
      0
    ),
    validReservationCount: validReservations.length,
    vatByMonthClp: vatByMonthOf(
      ledger.flatMap((row) =>
        row.invoicedNetClp !== undefined &&
        (validStatuses as readonly string[]).includes(row.status) &&
        vatRange &&
        isWithin(countingDayOf(row), vatRange)
          ? [{ day: countingDayOf(row), totalClp: row.invoicedNetClp }]
          : []
      )
    ),
  });
}

const defaultMockRoom: MockDashboardRoom = Object.freeze({
  active: true,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  id: "room-valle",
  name: "Habitación Valle",
});

const defaultMockLedger: readonly MockDashboardReservation[] = Object.freeze([
  Object.freeze({
    checkIn: "2026-10-05",
    checkOut: "2026-10-08",
    id: "reservation-demo",
    origin: "website",
    payments: Object.freeze([
      Object.freeze({ amountClp: 1, status: "pending" }),
    ]),
    roomId: "room-valle",
    status: "confirmed",
  }),
]);

type ListCashFlowExpenses = (
  from: string,
  to: string
) => Promise<readonly CashFlowExpense[]>;
type ListCarryovers = CashFlowCarryoverRepository["listBetween"];
type ListManualVat = CashFlowVatRepository["listBetween"];

type LoadedCashFlow = Pick<
  CashFlowData,
  "carryovers" | "currentMonth" | "expenses"
> &
  Readonly<{ manualVat: Awaited<ReturnType<ListManualVat>> | null }>;

/**
 * Without the amounts set by hand, or the reservations moved to another month,
 * the cash flow goes on and says what it could not read.
 */
async function loadOptional<Result>(
  event: string,
  load: () => Promise<Result>
): Promise<Result | null> {
  try {
    return await load();
  } catch (error) {
    await captureServerException(event, error);
    return null;
  }
}

/**
 * A failure here only leaves the cash flow out: the rest of the summary stays
 * available, and no profit is shown over expenses that could not be read. Its
 * queries run one after the other, so they take a single connection while
 * the rest of the summary loads.
 */
async function loadCashFlow(
  period: AdminDashboardPeriod,
  {
    listCarryovers,
    listCashFlowExpenses,
    listManualVat,
  }: Pick<
    AdminDashboardDependencies,
    "listCarryovers" | "listCashFlowExpenses" | "listManualVat"
  >
): Promise<LoadedCashFlow | null> {
  const { from, to } = cashFlowBoundsOf(period);
  try {
    return Object.freeze({
      currentMonth: currentMonth(),
      expenses: await listCashFlowExpenses(from, to),
      manualVat: await loadOptional("cash_flow.manual_vat_load_failed", () =>
        listManualVat(from, to)
      ),
      carryovers: await loadOptional("cash_flow.carryovers_load_failed", () =>
        listCarryovers(from, to)
      ),
    });
  } catch (error) {
    await captureServerException("cash_flow.expenses_load_failed", error);
    return null;
  }
}

function toCashFlowData(
  period: AdminDashboardPeriod,
  core: MonthlySummaryCore,
  { carryovers, currentMonth, expenses, manualVat }: LoadedCashFlow
): CashFlowData {
  return Object.freeze({
    carryovers,
    currentMonth,
    expenses,
    vat: cashFlowVatOf(
      cashFlowMonthsOf(period, currentMonth),
      core.vatByMonthClp,
      manualVat ?? []
    ),
    vatEditable: manualVat !== null,
  });
}

type AdminDashboardDependencies = Readonly<{
  listAlerts: () => Promise<readonly OperationalAlert[]>;
  listCarryovers: ListCarryovers;
  listCashFlowExpenses: ListCashFlowExpenses;
  listManualVat: ListManualVat;
  listMonthlyLedger: () => readonly MockDashboardReservation[];
  listRecentReservations: () => readonly AdminReservation[];
  listRooms: () => readonly MockDashboardRoom[];
}>;

const dashboardDependencies: AdminDashboardDependencies = Object.freeze({
  listAlerts: async () => (await getOperationalAlerts()) ?? [],
  listCarryovers: (from, to) =>
    getCashFlowCarryoverRepository().listBetween(from, to),
  listCashFlowExpenses: (from, to) =>
    getCashFlowExpenseRepository().listBetween(from, to),
  listManualVat: (from, to) => getCashFlowVatRepository().listBetween(from, to),
  listMonthlyLedger: () => defaultMockLedger,
  listRecentReservations: () => getAdminReservationSource()?.list() ?? [],
  listRooms: () => [defaultMockRoom],
});

function toSummary(
  period: AdminDashboardPeriod,
  core: MonthlySummaryCore,
  openAlerts: number,
  recentReservations: readonly AdminRecentReservation[],
  cashFlow: LoadedCashFlow | null
): AdminDashboardSummary {
  return Object.freeze({
    cashFlow: cashFlow && toCashFlowData(period, core, cashFlow),
    cancelledReservationCount: core.cancelledReservationCount,
    channelBreakdown: core.channelBreakdown,
    dailySales: core.dailySales,
    kpis: Object.freeze({
      approvedRevenueClp: core.approvedRevenueClp,
      invoiceVatClp: core.invoiceVatClp,
      occupancyPercentage: averageOccupancy(core.roomOccupancy),
      openAlerts,
      totalEarnedClp: core.totalEarnedClp,
      validReservationCount: core.validReservationCount,
    }),
    noShowReservationCount: core.noShowReservationCount,
    period,
    recentReservations,
    roomOccupancy: core.roomOccupancy,
  });
}

export function createAdminDashboardSource(
  context: "mock" | "production",
  dependencies: AdminDashboardDependencies = dashboardDependencies
) {
  if (context === "production") {
    const boundary = createDatabaseBoundary();
    if (boundary.context !== "production") return null;
    const db = createProductionDatabase(boundary);

    const getSummary = async (
      period: AdminDashboardPeriod = resolveAdminDashboardPeriod(),
      recentLimit = 5
    ): Promise<AdminDashboardSummary> => {
      const [core, alerts, recent, cashFlow] = await Promise.all([
        getAdminDashboardMonthlySummary(
          db,
          periodRange(period),
          vatRangeOf(period)
        ),
        getOperationalAlerts(),
        listAdminReservations(db, { page: 1, pageSize: recentLimit }),
        loadCashFlow(period, dependencies),
      ]);

      return toSummary(
        period,
        core,
        alerts.length,
        Object.freeze(
          recent.rows.map((row) =>
            Object.freeze({
              amountClp: row.totalClp,
              checkIn: row.checkIn,
              checkOut: row.checkOut,
              couponCode: row.coupon?.code,
              guest: row.guestName,
              id: row.id,
              room: row.rooms.join(", "),
              status: row.status,
            })
          )
        ),
        cashFlow
      );
    };

    return Object.freeze({ getSummary });
  }

  if (context !== "mock") return null;

  const getSummary = async (
    period: AdminDashboardPeriod = resolveAdminDashboardPeriod(),
    recentLimit = 5
  ): Promise<AdminDashboardSummary> => {
    const [core, alerts, cashFlow] = await Promise.all([
      Promise.resolve(
        aggregateMockMonthlySummary(
          dependencies.listMonthlyLedger(),
          dependencies.listRooms(),
          periodRange(period),
          vatRangeOf(period)
        )
      ),
      dependencies.listAlerts(),
      loadCashFlow(period, dependencies),
    ]);

    return toSummary(
      period,
      core,
      alerts.length,
      selectRecentAdminReservations(
        dependencies.listRecentReservations(),
        recentLimit
      ),
      cashFlow
    );
  };

  return Object.freeze({ getSummary });
}

export async function getAdminDashboardSummary(period?: AdminDashboardPeriod) {
  await requireAdministrator();
  return (
    (await createAdminDashboardSource(
      getServerEnvironment().VISTA_VALLE_CONFIG_CONTEXT
    )?.getSummary(period)) ?? null
  );
}
