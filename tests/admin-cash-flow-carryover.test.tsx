import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { captureServerException, carryoverRef, requireAdministrator } =
  vi.hoisted(() => ({
    captureServerException: vi.fn(),
    carryoverRef: { current: undefined as unknown },
    requireAdministrator: vi.fn(),
  }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/infrastructure/auth/authorization", () => ({
  requireAdministrator,
}));
vi.mock("@/infrastructure/observability/sentry", () => ({
  captureServerException,
}));
vi.mock("@/features/admin/cash-flow-source", () => ({
  getCashFlowCarryoverRepository: () => carryoverRef.current,
}));

import {
  cashFlowIncomeOf,
  type CashFlowCarryover,
} from "@/features/admin/cash-flow";
import { moveCashFlowReservationAction } from "@/features/admin/cash-flow-carryover-actions";
import { getCashFlowReservations } from "@/features/admin/cash-flow-carryover-data";
import { CashFlowCarryoverList } from "@/features/admin/cash-flow-carryover-list";
import {
  createMockCashFlowCarryoverRepository,
  type CashFlowCarryoverRepository,
} from "@/features/admin/cash-flow-carryover-repository";
import { createAdminDashboardSource } from "@/features/admin/dashboard";
import { occupancyPercentageOf } from "@/infrastructure/database/admin-dashboard-summary-source";

const id = "00000000-0000-4000-8000-000000000101";
const reservation = {
  amountClp: 42_000,
  checkIn: "2026-12-30",
  checkOut: "2026-12-31",
  createdAt: new Date("2026-12-31T00:02:00.000Z"),
  guest: "Ana Rojas",
  id,
  paymentPending: false,
  totalClp: 42_000,
};

function carryover(
  checkIn: string,
  month: string,
  amountClp: number
): CashFlowCarryover {
  return {
    amountClp,
    checkIn,
    guest: "Ana Rojas",
    month,
    paymentPending: false,
    reservationId: `${checkIn}-${month}`,
  };
}

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

let repository: CashFlowCarryoverRepository;

beforeEach(() => {
  vi.clearAllMocks();
  requireAdministrator.mockResolvedValue({
    user: { id: "00000000-0000-4000-8000-000000000003" },
  });
  repository = createMockCashFlowCarryoverRepository([reservation]);
  carryoverRef.current = repository;
});

describe("cash flow income", () => {
  const items = [
    carryover("2025-12-31", "2026-01", 10_000),
    carryover("2026-11-29", "2026-12", 20_000),
    carryover("2026-12-30", "2027-01", 40_000),
  ];

  it("tells the remanente apart from what the month earned itself", () => {
    expect(
      cashFlowIncomeOf(100_000, items, { month: "2026-12", year: 2026 })
    ).toMatchObject({
      incomingClp: 20_000,
      outgoingClp: 40_000,
      ownClp: 80_000,
    });
    expect(
      cashFlowIncomeOf(45_000, items, { month: "2027-01", year: 2027 })
    ).toMatchObject({ incomingClp: 40_000, outgoingClp: 0, ownClp: 5_000 });
  });

  it("only names in a year what crosses it", () => {
    const year = cashFlowIncomeOf(1_000_000, items, {
      month: null,
      year: 2026,
    });
    expect(year).toMatchObject({ incomingClp: 10_000, outgoingClp: 40_000 });
    expect(year.incoming).toHaveLength(1);
    expect(year.outgoing).toHaveLength(1);
  });
});

describe("moving a reservation to the next month", () => {
  it("moves December to January and back", async () => {
    expect(
      await moveCashFlowReservationAction(
        form({ moved: "true", reservationId: id })
      )
    ).toEqual({
      countsInMonth: "2027-01",
      message: "Ahora cuenta en enero de 2027.",
      ok: true,
    });
    for (const month of ["2026-12", "2027-01"])
      expect(await repository.listBetween(month, month)).toHaveLength(1);
    expect(await repository.listBetween("2026-11", "2026-11")).toEqual([]);
    expect(await getCashFlowReservations("2026-12")).toMatchObject([
      { countsInMonth: "2027-01", id },
    ]);

    expect(
      await moveCashFlowReservationAction(
        form({ moved: "false", reservationId: id })
      )
    ).toMatchObject({ countsInMonth: null, ok: true });
    expect(await repository.listBetween("2026-12", "2027-01")).toEqual([]);
  });

  it("rejects an unknown reservation and an invalid id", async () => {
    for (const reservationId of [
      "00000000-0000-4000-8000-000000000999",
      "otra",
    ])
      expect(
        await moveCashFlowReservationAction(
          form({ moved: "true", reservationId })
        )
      ).toMatchObject({ ok: false });
    expect(captureServerException).not.toHaveBeenCalled();
  });

  it("writes nothing without an administrator", async () => {
    requireAdministrator.mockRejectedValue(new Error("denied"));
    await expect(
      moveCashFlowReservationAction(form({ moved: "true", reservationId: id }))
    ).rejects.toThrow("denied");
    await expect(getCashFlowReservations("2026-12")).rejects.toThrow("denied");
    expect(await repository.listBetween("2026-12", "2027-01")).toEqual([]);
  });

  it("explains a failure without breaking the page", async () => {
    const fail = async () => {
      throw new Error("relation does not exist");
    };
    carryoverRef.current = { listReservations: fail, moveToNextMonth: fail };
    expect(await getCashFlowReservations("2026-12")).toBeNull();
    expect(
      await moveCashFlowReservationAction(
        form({ moved: "true", reservationId: id })
      )
    ).toMatchObject({ ok: false });
    expect(captureServerException).toHaveBeenCalledTimes(2);
  });

  it("counts it in every figure of the next month and in none of its own", async () => {
    const stay = {
      checkIn: "2026-12-30",
      // Two nights in December and two in January.
      checkOut: "2027-01-03",
      id,
      invoicedNetClp: 42_000,
      origin: "whatsapp" as const,
      payments: [{ amountClp: 49_980, status: "approved" as const }],
      roomId: "valle",
      status: "confirmed" as const,
    };
    const summaryOf = (
      period: Readonly<{ month: string | null; year: number }>,
      countsInMonth?: string
    ) =>
      createAdminDashboardSource("mock", {
        listAlerts: async () => [],
        listCarryovers: repository.listBetween,
        listCashFlowExpenses: async () => [],
        listManualVat: async () => [],
        listMonthlyLedger: () => [{ ...stay, countsInMonth }],
        listRecentReservations: () => [],
        listRooms: () => [
          {
            active: true,
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
            id: "valle",
            name: "Valle",
          },
        ],
      })!.getSummary(period);
    const december = { month: "2026-12", year: 2026 };
    const january = { month: "2027-01", year: 2027 };
    const figuresOf = async (
      period: Readonly<{ month: string | null; year: number }>,
      countsInMonth?: string
    ) => {
      const summary = await summaryOf(period, countsInMonth);
      return {
        channel: summary.channelBreakdown.find(
          ({ origin }) => origin === "whatsapp"
        ),
        earned: summary.kpis.totalEarnedClp,
        invoiceVat: summary.kpis.invoiceVatClp,
        nights: summary.roomOccupancy[0]!.occupiedNights,
        reservations: summary.kpis.validReservationCount,
        sales: summary.dailySales.filter(({ amountClp }) => amountClp > 0),
      };
    };
    const empty = {
      channel: { approvedAmountClp: 0, reservationCount: 0 },
      earned: 0,
      invoiceVat: 0,
      nights: 0,
      reservations: 0,
      sales: [],
    };
    const counted = {
      channel: { approvedAmountClp: 49_980, reservationCount: 1 },
      earned: 49_980,
      invoiceVat: 7_980,
      reservations: 1,
    };

    expect(await figuresOf(december)).toMatchObject({ ...counted, nights: 2 });
    expect(await figuresOf(december, "2027-01")).toMatchObject(empty);
    expect(await figuresOf(january, "2027-01")).toMatchObject({
      ...counted,
      nights: 4,
      sales: [{ amountClp: 49_980, day: "2027-01-01", reservationCount: 1 }],
    });
    expect(
      await figuresOf({ month: null, year: 2026 }, "2027-01")
    ).toMatchObject(empty);

    // Its IVA goes along: January's, so February pays it.
    const vatPaidIn = async (month: string) =>
      (await summaryOf({ month, year: 2027 }, "2027-01")).cashFlow?.vat;
    expect(await vatPaidIn("2027-01")).toEqual([
      { calculatedClp: 0, month: "2027-01" },
    ]);
    expect(await vatPaidIn("2027-02")).toEqual([
      { calculatedClp: 7_980, month: "2027-02" },
    ]);

    // Dates changed into the month it was moved to: it counts by its check-in.
    expect(await figuresOf(december, "2026-12")).toMatchObject({
      ...counted,
      nights: 2,
    });
  });

  it("never shows more than a full month", () => {
    expect(occupancyPercentageOf(33, 31)).toBe(100);
    expect(occupancyPercentageOf(0, 0)).toBe(0);
  });

  it("keeps the summary when it cannot tell which ones were moved", async () => {
    const summary = await createAdminDashboardSource("mock", {
      listAlerts: async () => [],
      listCarryovers: async () => {
        throw new Error("connection lost");
      },
      listCashFlowExpenses: async () => [],
      listManualVat: async () => [],
      listMonthlyLedger: () => [],
      listRecentReservations: () => [],
      listRooms: () => [],
    })!.getSummary({ month: "2026-12", year: 2026 });
    expect(summary.cashFlow).toMatchObject({ carryovers: null, expenses: [] });
  });
});

describe("the list to choose from", () => {
  it("saves each box on its own and can be undone", async () => {
    const user = userEvent.setup();
    render(
      <CashFlowCarryoverList
        month="2026-12"
        move={moveCashFlowReservationAction}
        reservations={[{ ...reservation, paymentPending: true }]}
      />
    );
    const box = screen.getByRole("checkbox", { name: /Ana Rojas/ });
    expect(box).not.toBeChecked();
    await user.click(box);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Ahora cuenta en enero de 2027."
    );
    expect(box).toBeChecked();
    expect(screen.getByText(/entrará a enero de 2027/)).toBeVisible();

    await user.click(box);
    expect(await screen.findByText(/Vuelve a contar/)).toBeVisible();
    expect(box).not.toBeChecked();
  });

  it("leaves the box as it was when saving fails", async () => {
    const user = userEvent.setup();
    render(
      <CashFlowCarryoverList
        month="2026-12"
        move={async () => ({ message: "No pudimos guardar.", ok: false })}
        reservations={[reservation]}
      />
    );
    await user.click(screen.getByRole("checkbox"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No pudimos guardar."
    );
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });
});
