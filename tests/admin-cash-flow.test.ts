import { beforeEach, describe, expect, it, vi } from "vitest";

const { captureServerException, repositoryRef, requireAdministrator, vatRef } =
  vi.hoisted(() => ({
    captureServerException: vi.fn(),
    repositoryRef: { current: undefined as unknown },
    requireAdministrator: vi.fn(),
    vatRef: { current: undefined as unknown },
  }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/infrastructure/auth/authorization", () => ({
  requireAdministrator,
}));
vi.mock("@/infrastructure/observability/sentry", () => ({
  captureServerException,
}));
vi.mock("@/features/admin/cash-flow-source", () => ({
  getCashFlowExpenseRepository: () => repositoryRef.current,
  getCashFlowVatRepository: () => vatRef.current,
}));

import {
  cashFlowMonthLabel,
  cashFlowMonthOptions,
  cashFlowMonthsOf,
  cashFlowStatementOf,
  cashFlowVatOf,
  paidVatClp,
  parseCashFlowExpenseInput,
  previousMonth,
  type CashFlowCategory,
  type CashFlowExpense,
} from "@/features/admin/cash-flow";
import {
  copyFixedCashFlowExpensesAction,
  removeCashFlowExpenseAction,
  restoreCashFlowVatAction,
  saveCashFlowExpenseAction,
  saveCashFlowVatAction,
} from "@/features/admin/cash-flow-expense-actions";
import {
  createMockCashFlowExpenseRepository,
  type CashFlowExpenseRepository,
} from "@/features/admin/cash-flow-repository";
import {
  createMockCashFlowVatRepository,
  type CashFlowVatRepository,
} from "@/features/admin/cash-flow-vat-repository";
import { createAdminDashboardSource } from "@/features/admin/dashboard";

const actorUserId = "00000000-0000-4000-8000-000000000003";

function expense(
  category: CashFlowCategory,
  amountClp: number,
  startsMonth: string,
  endsMonth: string | undefined = category === "financial"
    ? undefined
    : startsMonth
): CashFlowExpense {
  return {
    amountClp,
    category,
    description: category,
    ...(endsMonth ? { endsMonth } : {}),
    id: `${category}-${startsMonth}-${amountClp}`,
    startsMonth,
  };
}

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

describe("cash flow statement", () => {
  it("goes from the income down to the net profit, subtracting the IVA last", () => {
    expect(
      cashFlowStatementOf({
        earnedClp: 2_000_000,
        expenses: [
          expense("variable", 200_000, "2026-12"),
          expense("variable", 50_000, "2026-12"),
          expense("fixed", 750_000, "2026-12"),
          expense("financial", 500_000, "2026-01"),
        ],
        months: ["2026-12"],
        vatClp: 100_000,
      })
    ).toEqual({
      earnedClp: 2_000_000,
      expensesClp: { financial: 500_000, fixed: 750_000, variable: 250_000 },
      missingMonths: [],
      results: {
        afterCredits: { margin: 0.25, profitClp: 500_000 },
        net: { profitClp: 400_000 },
        operating: { margin: 0.5, profitClp: 1_000_000 },
      },
      vatClp: 100_000,
    });
  });

  it("goes below zero when the costs exceed the income", () => {
    const { results } = cashFlowStatementOf({
      earnedClp: 100_000,
      expenses: [
        expense("fixed", 120_000, "2026-12"),
        expense("financial", 30_000, "2026-12"),
      ],
      months: ["2026-12"],
      vatClp: 0,
    });
    expect(results?.operating).toEqual({ margin: -0.2, profitClp: -20_000 });
    expect(results?.afterCredits).toEqual({ margin: -0.5, profitClp: -50_000 });
  });

  it("has no margin without income", () => {
    const { results } = cashFlowStatementOf({
      earnedClp: 0,
      expenses: [expense("fixed", 10_000, "2026-12")],
      months: ["2026-12"],
      vatClp: 0,
    });
    expect(results?.operating).toEqual({ margin: null, profitClp: -10_000 });
    expect(results?.afterCredits.margin).toBeNull();
  });

  it("leaves the results out of a month that only has installments", () => {
    const statement = cashFlowStatementOf({
      earnedClp: 100_000,
      expenses: [expense("financial", 30_000, "2026-01")],
      months: ["2026-02"],
      vatClp: 0,
    });
    expect(statement.results).toBeNull();
    expect(statement.missingMonths).toEqual(["2026-02"]);
    expect(statement.expensesClp.financial).toBe(30_000);
  });

  it("adds up a year: each installment once per month it covers, and names the months without costs", () => {
    const months = cashFlowMonthsOf({ month: null, year: 2026 }, "2026-04");
    expect(months).toEqual(["2026-01", "2026-02", "2026-03", "2026-04"]);
    const statement = cashFlowStatementOf({
      earnedClp: 1_000_000,
      expenses: [
        expense("fixed", 100_000, "2026-01"),
        expense("variable", 20_000, "2026-03"),
        // Started the year before: 4 months. Ended in February: 2 months.
        expense("financial", 50_000, "2025-06"),
        expense("financial", 10_000, "2026-01", "2026-02"),
      ],
      months,
      vatClp: 0,
    });
    expect(statement.expensesClp).toEqual({
      financial: 220_000,
      fixed: 100_000,
      variable: 20_000,
    });
    expect(statement.missingMonths).toEqual(["2026-02", "2026-04"]);
    expect(statement.results?.operating.margin).toBeCloseTo(0.88);
    expect(statement.results?.afterCredits.margin).toBeCloseTo(0.66);
  });

  it("counts every month of a past year and none of a future one", () => {
    expect(
      cashFlowMonthsOf({ month: null, year: 2025 }, "2026-04")
    ).toHaveLength(12);
    expect(cashFlowMonthsOf({ month: null, year: 2027 }, "2026-04")).toEqual(
      []
    );
    expect(
      cashFlowMonthsOf({ month: "2027-02", year: 2027 }, "2026-04")
    ).toEqual(["2027-02"]);
  });

  it("pays each month the IVA of the previous one, unless it was set by hand", () => {
    const invoiced = { "2026-11": 55_100, "2026-12": 65_170 };
    const vat = cashFlowVatOf(["2026-12", "2027-01", "2027-02"], invoiced, []);
    expect(vat).toEqual([
      { calculatedClp: 55_100, month: "2026-12" },
      { calculatedClp: 65_170, month: "2027-01" },
      { calculatedClp: 0, month: "2027-02" },
    ]);
    expect(paidVatClp(vat)).toBe(120_270);

    const corrected = cashFlowVatOf(["2026-12", "2027-01"], invoiced, [
      { amountClp: 0, month: "2026-12" },
      { amountClp: 60_000, month: "2027-01" },
    ]);
    expect(corrected[0]).toEqual({
      calculatedClp: 55_100,
      manualClp: 0,
      month: "2026-12",
    });
    expect(paidVatClp(corrected)).toBe(60_000);
  });

  it("crosses the year in its months", () => {
    expect(previousMonth("2027-01")).toBe("2026-12");
    expect(cashFlowMonthLabel("2026-12")).toBe("diciembre de 2026");
    const options = cashFlowMonthOptions("2026-12");
    expect(options[0]).toBe("2023-12");
    expect(options.at(-1)).toBe("2027-12");
    expect(new Set(options).size).toBe(options.length);
  });
});

describe("cash flow expense input", () => {
  const valid = {
    amountClp: "45000",
    category: "fixed",
    description: "  Luz ",
    month: "2026-12",
  };

  it("accepts a concept, an amount and a month", () => {
    expect(parseCashFlowExpenseInput(valid)).toEqual({
      amountClp: 45_000,
      category: "fixed",
      description: "Luz",
      month: "2026-12",
    });
  });

  it.each([
    ["concepto vacío", { description: " " }],
    ["concepto largo", { description: "x".repeat(81) }],
    ["monto cero", { amountClp: "0" }],
    ["monto negativo", { amountClp: "-1" }],
    ["monto con decimales", { amountClp: "10.5" }],
    ["monto vacío", { amountClp: "" }],
    ["monto excesivo", { amountClp: "1000000001" }],
    ["mes inválido", { month: "2026-13" }],
    ["tipo desconocido", { category: "other" }],
  ])("rejects %s", (_name, change) => {
    expect(() => parseCashFlowExpenseInput({ ...valid, ...change })).toThrow();
  });
});

describe("cash flow expenses", () => {
  let repository: CashFlowExpenseRepository;
  let vatRepository: CashFlowVatRepository;
  const namesIn = async (month: string) =>
    (await repository.listBetween(month, month)).map(
      (item) => `${item.description} ${item.amountClp}`
    );
  const add = (
    category: CashFlowCategory,
    description: string,
    amountClp: number,
    month: string
  ) =>
    repository.create({ actorUserId, amountClp, category, description, month });

  beforeEach(() => {
    repository = createMockCashFlowExpenseRepository();
    repositoryRef.current = repository;
    vatRepository = createMockCashFlowVatRepository();
    vatRef.current = vatRepository;
    captureServerException.mockReset();
    requireAdministrator.mockReset();
    requireAdministrator.mockResolvedValue({ user: { id: actorUserId } });
  });

  it("keeps a variable or fixed expense in its month and repeats an installment", async () => {
    await add("variable", "Aseo", 20_000, "2026-01");
    await add("fixed", "Luz", 45_000, "2026-01");
    await add("financial", "Crédito", 300_000, "2026-01");
    expect(await namesIn("2025-12")).toEqual([]);
    expect(await namesIn("2026-01")).toHaveLength(3);
    expect(await namesIn("2028-07")).toEqual(["Crédito 300000"]);
  });

  it("changes an installment from the month on screen on", async () => {
    await add("financial", "Crédito", 300_000, "2026-01");
    const [installment] = await repository.listBetween("2026-06", "2026-06");
    await repository.update(installment!.id, "2026-06", {
      actorUserId,
      amountClp: 310_000,
      description: "Crédito",
      month: "2026-06",
    });
    expect(await namesIn("2026-05")).toEqual(["Crédito 300000"]);
    expect(await namesIn("2026-06")).toEqual(["Crédito 310000"]);
    expect(await namesIn("2027-06")).toEqual(["Crédito 310000"]);
  });

  it("ends an installment without touching the months before", async () => {
    await add("financial", "Crédito", 300_000, "2026-01");
    const [installment] = await repository.listBetween("2026-06", "2026-06");
    expect(await repository.remove(installment!.id, "2026-06")).toBe(true);
    expect(await namesIn("2026-05")).toEqual(["Crédito 300000"]);
    expect(await namesIn("2026-06")).toEqual([]);
    expect(await repository.remove(installment!.id, "2026-06")).toBe(false);
  });

  it("copies the previous month's fixed expenses only once", async () => {
    await add("fixed", "Luz", 45_000, "2026-11");
    await add("fixed", "Agua", 15_000, "2026-11");
    await add("variable", "Aseo", 20_000, "2026-11");
    await add("fixed", " luz ", 50_000, "2026-12");
    const copy = () =>
      repository.copyFixedFromPreviousMonth("2026-12", { actorUserId });

    expect(await copy()).toEqual({ copied: 1, found: 2 });
    expect(await namesIn("2026-12")).toEqual([" luz  50000", "Agua 15000"]);

    // Renamed after the copy, it is still the same expense.
    const water = (await repository.listBetween("2026-12", "2026-12"))[1]!;
    await repository.update(water.id, "2026-12", {
      actorUserId,
      amountClp: 16_000,
      description: "Agua potable",
      month: "2026-12",
    });
    expect(await copy()).toEqual({ copied: 0, found: 2 });
    expect(await namesIn("2026-11")).toContain("Agua 15000");
  });

  it("saves, corrects the month and removes through the actions", async () => {
    const added = await saveCashFlowExpenseAction(
      form({
        amountClp: "45000",
        category: "fixed",
        description: "Luz",
        month: "2026-12",
        viewedMonth: "2026-12",
      })
    );
    expect(added).toMatchObject({ message: "Gasto guardado.", ok: true });
    const id = added.ok ? added.expenses[0]!.id : "";

    const moved = await saveCashFlowExpenseAction(
      form({
        amountClp: "46000",
        category: "fixed",
        description: "Luz",
        id,
        month: "2026-11",
        viewedMonth: "2026-12",
      })
    );
    expect(moved).toEqual({
      expenses: [],
      message: "Gasto guardado en noviembre de 2026.",
      ok: true,
    });
    expect(await namesIn("2026-11")).toEqual(["Luz 46000"]);

    expect(
      await removeCashFlowExpenseAction(form({ id, viewedMonth: "2026-11" }))
    ).toEqual({ expenses: [], message: "Gasto eliminado.", ok: true });
  });

  it("explains what the copy did", async () => {
    const copy = () =>
      copyFixedCashFlowExpensesAction(form({ viewedMonth: "2026-12" }));
    expect(await copy()).toEqual({
      message: "No hay gastos fijos en noviembre de 2026.",
      ok: false,
    });
    await add("fixed", "Luz", 45_000, "2026-11");
    expect(await copy()).toMatchObject({
      message: "Se copió 1 gasto fijo de noviembre de 2026.",
      ok: true,
    });
    expect(await copy()).toMatchObject({
      message: "Los gastos fijos de noviembre de 2026 ya están en este mes.",
      ok: true,
    });
  });

  it("writes nothing without an administrator", async () => {
    requireAdministrator.mockRejectedValue(new Error("denied"));
    const data = form({
      amountClp: "45000",
      category: "fixed",
      description: "Luz",
      month: "2026-12",
      viewedMonth: "2026-12",
    });
    await expect(saveCashFlowExpenseAction(data)).rejects.toThrow("denied");
    await expect(removeCashFlowExpenseAction(data)).rejects.toThrow("denied");
    await expect(copyFixedCashFlowExpensesAction(data)).rejects.toThrow(
      "denied"
    );
    await expect(saveCashFlowVatAction(data)).rejects.toThrow("denied");
    await expect(restoreCashFlowVatAction(data)).rejects.toThrow("denied");
    expect(await namesIn("2026-12")).toEqual([]);
    expect(await vatRepository.listBetween("2026-12", "2026-12")).toEqual([]);
  });

  it("keeps the summary available when the expenses cannot be read", async () => {
    const source = createAdminDashboardSource("mock", {
      listAlerts: async () => [],
      listCarryovers: async () => [],
      listCashFlowExpenses: async () => {
        throw new Error("relation does not exist");
      },
      listManualVat: async () => [],
      listMonthlyLedger: () => [],
      listRecentReservations: () => [],
      listRooms: () => [],
    });
    const summary = await source?.getSummary({ month: "2026-12", year: 2026 });
    expect(summary?.cashFlow).toBeNull();
    expect(summary?.kpis.totalEarnedClp).toBe(0);
    expect(captureServerException).toHaveBeenCalled();
  });

  it("subtracts the previous month's IVA and leaves the month's own in its card", async () => {
    const invoiced = (
      id: string,
      checkIn: string,
      invoicedNetClp: number,
      status: "cancelled" | "confirmed" = "confirmed"
    ) => ({
      checkIn,
      checkOut: checkIn,
      id,
      invoicedNetClp,
      origin: "website" as const,
      payments: [],
      roomId: "valle",
      status,
    });
    const source = createAdminDashboardSource("mock", {
      listAlerts: async () => [],
      listCarryovers: async () => [],
      listCashFlowExpenses: async () => [],
      listManualVat: async () => [],
      listMonthlyLedger: () => [
        invoiced("previous-year", "2024-12-31", 10_000),
        invoiced("november", "2025-11-30", 100_000),
        invoiced("november-cancelled", "2025-11-10", 500_000, "cancelled"),
        invoiced("december", "2025-12-01", 200_000),
      ],
      listRecentReservations: () => [],
      listRooms: () => [],
    });
    const december = await source?.getSummary({ month: "2025-12", year: 2025 });
    expect(december?.cashFlow?.vat).toEqual([
      { calculatedClp: 19_000, month: "2025-12" },
    ]);
    expect(december?.kpis.invoiceVatClp).toBe(38_000);
    // December 2024 to November 2025.
    const year = await source?.getSummary({ month: null, year: 2025 });
    expect(paidVatClp(year!.cashFlow!.vat)).toBe(20_900);
    expect(year?.kpis.invoiceVatClp).toBe(57_000);
  });

  it("saves the IVA set by hand, uses it in the month and the year, and restores the calculated one", async () => {
    const summaryOf = (month: string | null) =>
      createAdminDashboardSource("mock", {
        listAlerts: async () => [],
        listCarryovers: async () => [],
        listCashFlowExpenses: async () => [],
        listManualVat: vatRepository.listBetween,
        listMonthlyLedger: () => [
          {
            checkIn: "2025-11-30",
            checkOut: "2025-12-01",
            id: "november",
            invoicedNetClp: 100_000,
            origin: "website",
            payments: [],
            roomId: "valle",
            status: "confirmed",
          },
        ],
        listRecentReservations: () => [],
        listRooms: () => [],
      })!.getSummary({ month, year: 2025 });

    expect(
      await saveCashFlowVatAction(
        form({ amountClp: "0", viewedMonth: "2025-12" })
      )
    ).toEqual({ manualClp: 0, message: "IVA guardado.", ok: true });
    await saveCashFlowVatAction(
      form({ amountClp: "15000", viewedMonth: "2025-12" })
    );
    expect((await summaryOf("2025-12")).cashFlow?.vat).toEqual([
      { calculatedClp: 19_000, manualClp: 15_000, month: "2025-12" },
    ]);
    expect(paidVatClp((await summaryOf(null)).cashFlow!.vat)).toBe(15_000);
    expect((await summaryOf("2025-11")).kpis.invoiceVatClp).toBe(19_000);

    expect(
      await restoreCashFlowVatAction(form({ viewedMonth: "2025-12" }))
    ).toMatchObject({ manualClp: null, ok: true });
    expect((await summaryOf("2025-12")).cashFlow?.vat).toEqual([
      { calculatedClp: 19_000, month: "2025-12" },
    ]);
  });

  it.each(["", "-1", "10.5", "abc"])(
    "rejects %j as the IVA of a month",
    async (amountClp) => {
      expect(
        await saveCashFlowVatAction(form({ amountClp, viewedMonth: "2025-12" }))
      ).toMatchObject({ ok: false });
      expect(await vatRepository.listBetween("2025-12", "2025-12")).toEqual([]);
    }
  );

  it("keeps the expenses and the calculated IVA when the amounts set by hand cannot be read", async () => {
    await add("fixed", "Luz", 45_000, "2026-12");
    const source = createAdminDashboardSource("mock", {
      listAlerts: async () => [],
      listCarryovers: async () => [],
      listCashFlowExpenses: repository.listBetween,
      listManualVat: async () => {
        throw new Error("relation does not exist");
      },
      listMonthlyLedger: () => [],
      listRecentReservations: () => [],
      listRooms: () => [],
    });
    const summary = await source?.getSummary({ month: "2026-12", year: 2026 });
    expect(summary?.cashFlow).toMatchObject({
      expenses: [{ description: "Luz" }],
      vat: [{ calculatedClp: 0, month: "2026-12" }],
      vatEditable: false,
    });
  });

  it("asks for the whole year when no month is selected", async () => {
    const listCashFlowExpenses = vi.fn(async () => []);
    const source = createAdminDashboardSource("mock", {
      listAlerts: async () => [],
      listCarryovers: async () => [],
      listCashFlowExpenses,
      listManualVat: async () => [],
      listMonthlyLedger: () => [],
      listRecentReservations: () => [],
      listRooms: () => [],
    });
    await source?.getSummary({ month: null, year: 2026 });
    expect(listCashFlowExpenses).toHaveBeenCalledWith("2026-01", "2026-12");
  });
});
