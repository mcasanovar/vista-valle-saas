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

  it("takes the money out of its month and adds it to the next", () => {
    expect(
      cashFlowIncomeOf(100_000, items, { month: "2026-12", year: 2026 })
    ).toMatchObject({
      incomingClp: 20_000,
      outgoingClp: 40_000,
      totalClp: 80_000,
    });
    expect(
      cashFlowIncomeOf(5_000, items, { month: "2027-01", year: 2027 })
    ).toMatchObject({
      incomingClp: 40_000,
      outgoingClp: 0,
      totalClp: 45_000,
    });
  });

  it("only moves between years what crosses them", () => {
    const year = cashFlowIncomeOf(1_000_000, items, {
      month: null,
      year: 2026,
    });
    expect(year).toMatchObject({
      incomingClp: 10_000,
      outgoingClp: 40_000,
      totalClp: 970_000,
    });
    expect(year.incoming).toHaveLength(1);
    expect(year.outgoing).toHaveLength(1);
  });

  it("neither loses nor repeats money across months and years", () => {
    const earned: Record<string, number> = {
      "2025-12": 100_000,
      "2026-01": 200_000,
      "2026-11": 300_000,
      "2026-12": 400_000,
      "2027-01": 500_000,
    };
    const months = Object.entries(earned).map(
      ([month, clp]) =>
        cashFlowIncomeOf(clp, items, { month, year: Number(month.slice(0, 4)) })
          .totalClp
    );
    const years = [2025, 2026, 2027].map(
      (year) =>
        cashFlowIncomeOf(
          Object.entries(earned)
            .filter(([month]) => month.startsWith(String(year)))
            .reduce((total, [, clp]) => total + clp, 0),
          items,
          { month: null, year }
        ).totalClp
    );
    const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
    expect(sum(months)).toBe(1_500_000);
    expect(sum(years)).toBe(1_500_000);
    expect(years[1]).toBe(months[1]! + months[2]! + months[3]!);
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

  it("changes the cash flow and no other figure of the summary", async () => {
    const summaryOf = (
      month: string | null,
      listCarryovers: CashFlowCarryoverRepository["listBetween"]
    ) =>
      createAdminDashboardSource("mock", {
        listAlerts: async () => [],
        listCarryovers,
        listCashFlowExpenses: async () => [],
        listManualVat: async () => [],
        listMonthlyLedger: () => [
          {
            checkIn: "2026-12-30",
            checkOut: "2026-12-31",
            id,
            invoicedNetClp: 42_000,
            origin: "whatsapp",
            payments: [{ amountClp: 49_980, status: "approved" }],
            roomId: "valle",
            status: "confirmed",
          },
        ],
        listRecentReservations: () => [],
        listRooms: () => [],
      })!.getSummary({ month, year: 2026 });

    const { cashFlow: before, ...untouched } = await summaryOf(
      "2026-12",
      repository.listBetween
    );
    await moveCashFlowReservationAction(
      form({ moved: "true", reservationId: id })
    );
    const { cashFlow, ...others } = await summaryOf(
      "2026-12",
      repository.listBetween
    );
    expect(others).toEqual(untouched);
    expect(before?.carryovers).toEqual([]);
    expect(cashFlow?.carryovers).toHaveLength(1);
    // Its IVA is still December's, which January pays.
    expect(
      (await summaryOf("2027-01", repository.listBetween)).cashFlow?.vat
    ).toEqual([{ calculatedClp: 7_980, month: "2027-01" }]);

    const unavailable = await summaryOf("2026-12", async () => {
      throw new Error("relation does not exist");
    });
    expect(unavailable.cashFlow).toMatchObject({
      carryovers: null,
      expenses: [],
    });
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
