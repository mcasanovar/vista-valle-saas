import {
  nextMonth,
  type CashFlowCarryover,
  type CashFlowReservation,
} from "./cash-flow";

/**
 * The reservations the cash flow counts in the month after their check-in
 * (`carry-over-late-reservations`). Only that month is stored: dates, payments
 * and invoices are always read from the reservation itself.
 */
export type CashFlowCarryoverRepository = Readonly<{
  /** Counts the reservation in the month of its check-in again. */
  clear: (reservationId: string) => Promise<void>;
  /** Moved into or out of a month from `from` to `to`, inclusive. */
  listBetween: (
    from: string,
    to: string
  ) => Promise<readonly CashFlowCarryover[]>;
  /** Valid reservations checking in during `month`, the newest first. */
  listReservations: (month: string) => Promise<readonly CashFlowReservation[]>;
  /**
   * Moves the reservation to the month after its check-in and returns that
   * month, or `null` when there is no valid reservation with that id.
   */
  moveToNextMonth: (
    input: Readonly<{ actorUserId: string; reservationId: string }>
  ) => Promise<string | null>;
}>;

/** What it adds to the income today is only needed by the mock. */
export type MockCashFlowReservation = Omit<
  CashFlowReservation,
  "countsInMonth"
> &
  Readonly<{ amountClp: number }>;

export function createMockCashFlowCarryoverRepository(
  reservations: readonly MockCashFlowReservation[] = []
): CashFlowCarryoverRepository {
  const months = new Map<string, string>();
  const movedMonthOf = ({ checkIn, id }: MockCashFlowReservation) => {
    const month = months.get(id);
    return month && month > checkIn.slice(0, 7) ? month : undefined;
  };
  return Object.freeze({
    clear: async (reservationId) => {
      months.delete(reservationId);
    },
    listBetween: async (from, to) =>
      Object.freeze(
        reservations.flatMap((reservation) => {
          const month = movedMonthOf(reservation);
          const { amountClp, checkIn, guest, id, paymentPending } = reservation;
          return month &&
            [month, checkIn.slice(0, 7)].some(
              (item) => item >= from && item <= to
            )
            ? [
                Object.freeze({
                  amountClp,
                  checkIn,
                  guest,
                  month,
                  paymentPending,
                  reservationId: id,
                }),
              ]
            : [];
        })
      ),
    listReservations: async (month) =>
      Object.freeze(
        reservations
          .filter(({ checkIn }) => checkIn.startsWith(month))
          .sort(
            (left, right) =>
              right.createdAt.getTime() - left.createdAt.getTime()
          )
          .map((reservation) =>
            Object.freeze({
              checkIn: reservation.checkIn,
              checkOut: reservation.checkOut,
              countsInMonth: movedMonthOf(reservation),
              createdAt: reservation.createdAt,
              guest: reservation.guest,
              id: reservation.id,
              paymentPending: reservation.paymentPending,
              totalClp: reservation.totalClp,
            })
          )
      ),
    moveToNextMonth: async ({ reservationId }) => {
      const reservation = reservations.find(({ id }) => id === reservationId);
      if (!reservation) return null;
      const month = nextMonth(reservation.checkIn.slice(0, 7));
      months.set(reservationId, month);
      return month;
    },
  });
}

const canonicalMockRepositoryKey = Symbol.for(
  "vista-valle.mock.canonical-cash-flow-carryovers"
);

export function getCanonicalMockCashFlowCarryoverRepository(): CashFlowCarryoverRepository {
  const scope = globalThis as typeof globalThis & {
    [canonicalMockRepositoryKey]?: CashFlowCarryoverRepository;
  };
  return (scope[canonicalMockRepositoryKey] ??=
    createMockCashFlowCarryoverRepository());
}
