import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  CashFlowCarryover,
  CashFlowData,
  CashFlowExpense,
} from "@/features/admin/cash-flow";
import {
  CashFlowSection,
  type CashFlowActions,
} from "@/features/admin/cash-flow-section";

const light: CashFlowExpense = {
  amountClp: 45_000,
  category: "fixed",
  description: "Luz",
  endsMonth: "2026-12",
  id: "00000000-0000-4000-8000-000000000001",
  startsMonth: "2026-12",
};
const loan: CashFlowExpense = {
  amountClp: 30_000,
  category: "financial",
  description: "Crédito",
  id: "00000000-0000-4000-8000-000000000002",
  startsMonth: "2026-01",
};

const late: CashFlowCarryover = {
  amountClp: 42_000,
  checkIn: "2026-12-30",
  guest: "Ana Rojas",
  month: "2027-01",
  paymentPending: true,
  reservationId: "00000000-0000-4000-8000-000000000009",
};

const dataWith = (
  expenses: readonly CashFlowExpense[],
  change: Partial<CashFlowData> = {}
): CashFlowData => ({
  carryovers: [],
  currentMonth: "2026-12",
  expenses,
  vat: [{ calculatedClp: 19_000, month: "2026-12" }],
  vatEditable: true,
  ...change,
});

function actionsWith(overrides: Partial<CashFlowActions> = {}) {
  return {
    copyFixed: vi.fn(),
    remove: vi.fn(),
    restoreVat: vi.fn(),
    save: vi.fn(),
    saveVat: vi.fn(),
    ...overrides,
  };
}

function Harness({
  actions = actionsWith(),
  data,
  month = "2026-12",
}: Readonly<{
  actions?: CashFlowActions;
  data: CashFlowData | null;
  month?: string | null;
}>) {
  const [current, setCurrent] = useState(data);
  return (
    <CashFlowSection
      actions={actions}
      data={current}
      earnedClp={119_000}
      onChange={(_month, change) =>
        setCurrent((value) => (value ? { ...value, ...change } : value))
      }
      period={{ month, year: 2026 }}
    />
  );
}

const rowOf = (name: string) =>
  screen.getByRole("heading", { name }).closest("div.flex")!;
const digits = (element: Element) => element.textContent?.replace(/\s/g, "");

afterEach(() => vi.unstubAllGlobals());

describe("cash flow section", () => {
  it("lists every step from the income to the net profit, in order", () => {
    render(<Harness data={dataWith([light, loan])} />);
    expect(
      screen
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent)
    ).toEqual([
      "Ingresos",
      "Gastos variables",
      "Gastos fijos",
      "Utilidad operacional",
      "Gastos financieros",
      "Utilidad después de créditos",
      "IVA de noviembre",
      "Utilidad neta",
    ]);
    expect(digits(rowOf("Utilidad operacional"))).toContain("74.000");
    expect(digits(rowOf("Utilidad después de créditos"))).toContain("44.000");
    expect(digits(rowOf("Utilidad neta"))).toContain("25.000");
    expect(digits(rowOf("IVA de noviembre"))).toContain("19.000");
    expect(screen.getByText("Se paga en diciembre")).toBeVisible();
    expect(screen.getByText(/62,2/)).toBeInTheDocument();
    expect(screen.getByText(/^37/)).toBeInTheDocument();
    expect(screen.getByText("El negocio fue rentable este mes.")).toBeVisible();
  });

  it("leaves the results blank and says so while the month has no costs", () => {
    render(<Harness data={dataWith([loan])} />);
    expect(
      screen.getByText(/Faltan los gastos fijos y variables de este mes/)
    ).toBeVisible();
    expect(digits(rowOf("Utilidad neta"))).toContain("—");
    expect(digits(rowOf("Utilidad operacional"))).toContain("—");
  });

  it("adds an expense next to its group and recalculates", async () => {
    const save = vi.fn<CashFlowActions["save"]>(async () => ({
      expenses: [light],
      message: "Gasto guardado.",
      ok: true as const,
    }));
    const user = userEvent.setup();
    render(<Harness actions={actionsWith({ save })} data={dataWith([])} />);
    await user.click(
      screen.getByRole("button", { name: "Agregar gasto fijo" })
    );
    const form = screen.getByRole("form", { name: "Agregar gasto fijo" });
    await user.type(within(form).getByLabelText("Concepto"), "Luz");
    await user.type(within(form).getByLabelText("Monto"), "45000");
    expect(within(form).getByLabelText("Mes")).toHaveValue("2026-12");
    await user.click(within(form).getByRole("button", { name: "Guardar" }));

    expect(Object.fromEntries(save.mock.calls[0]![0])).toEqual({
      amountClp: "45000",
      category: "fixed",
      description: "Luz",
      month: "2026-12",
      viewedMonth: "2026-12",
    });
    expect(await screen.findByText("Gasto guardado.")).toBeVisible();
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    expect(digits(rowOf("Utilidad operacional"))).toContain("74.000");
  });

  it("keeps the form open with the reason when saving fails", async () => {
    const save = vi.fn(async () => ({
      message: "El monto es demasiado alto.",
      ok: false as const,
    }));
    const user = userEvent.setup();
    render(
      <Harness actions={actionsWith({ save })} data={dataWith([light])} />
    );
    await user.click(screen.getByRole("button", { name: "Editar Luz" }));
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "El monto es demasiado alto."
    );
    expect(screen.getByLabelText("Concepto")).toHaveValue("Luz");
  });

  it("edits an installment from the month on screen on", async () => {
    const save = vi.fn<CashFlowActions["save"]>(async () => ({
      expenses: [loan],
      message: "Gasto guardado.",
      ok: true as const,
    }));
    const user = userEvent.setup();
    render(<Harness actions={actionsWith({ save })} data={dataWith([loan])} />);
    expect(
      screen.getByText("Desde enero de 2026, todos los meses")
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Editar Crédito" }));
    expect(screen.queryByLabelText("Se paga desde")).not.toBeInTheDocument();
    expect(
      screen.getByText(/El cambio vale desde diciembre de 2026/)
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(Object.fromEntries(save.mock.calls[0]![0])).toMatchObject({
      id: loan.id,
      month: "2026-12",
      viewedMonth: "2026-12",
    });
  });

  it("removes only after confirming, and copies the previous month", async () => {
    const remove = vi.fn<CashFlowActions["save"]>(async () => ({
      expenses: [],
      message: "Gasto eliminado.",
      ok: true as const,
    }));
    const copyFixed = vi.fn<CashFlowActions["save"]>(async () => ({
      expenses: [light],
      message: "Se copió 1 gasto fijo de noviembre de 2026.",
      ok: true as const,
    }));
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    const user = userEvent.setup();
    render(
      <Harness
        actions={actionsWith({ copyFixed, remove })}
        data={dataWith([light])}
      />
    );
    await user.click(screen.getByRole("button", { name: "Eliminar Luz" }));
    expect(remove).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    await user.click(screen.getByRole("button", { name: "Eliminar Luz" }));
    expect(await screen.findByText("Gasto eliminado.")).toBeVisible();

    await user.click(
      screen.getByRole("button", { name: "Copiar del mes anterior" })
    );
    expect(await screen.findByText(/Se copió 1 gasto fijo/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Editar Luz" })).toBeVisible();
  });

  it("adds up the year without entry controls and names the months that lack costs", () => {
    render(
      <Harness
        data={dataWith([light, loan], {
          vat: Array.from({ length: 12 }, (_, index) => ({
            calculatedClp: index === 11 ? 19_000 : 0,
            month: `2026-${String(index + 1).padStart(2, "0")}`,
          })),
        })}
        month={null}
      />
    );
    expect(
      screen.getByRole("heading", { name: "Flujo de caja del año" })
    ).toBeVisible();
    expect(
      screen.getByText(/Faltan gastos en 11 meses \(enero, /)
    ).toBeVisible();
    expect(
      screen.getByText(/margen del año todavía no es definitivo/)
    ).toBeVisible();
    expect(digits(rowOf("IVA pagado en el año"))).toContain("19.000");
    expect(
      screen.getByText(/El de diciembre de 2025 a noviembre de 2026/)
    ).toBeVisible();
    // 12 installments of 30.000.
    expect(digits(rowOf("Gastos financieros"))).toContain("360.000");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows no figures when the expenses could not be loaded", () => {
    render(<Harness data={null} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "No pudimos cargar los gastos"
    );
    expect(screen.queryByText("Utilidad neta")).not.toBeInTheDocument();
  });

  it("shows the remanente inside the income, and apart what left the month", () => {
    const { unmount } = render(
      <Harness data={dataWith([light], { carryovers: [late] })} />
    );
    // The total earned already leaves it out.
    expect(digits(rowOf("Ingresos"))).toContain("119.000");
    expect(
      digits(
        screen.getByRole("list", {
          name: "Pasan a enero y no cuentan en este mes",
        })
      )
    ).toBe("AnaRojas,entradael30dic(pagopendiente)$42.000");
    expect(digits(rowOf("Utilidad operacional"))).toContain("74.000");
    expect(
      screen.getByRole("link", { name: "Elegir reservas que pasan a enero" })
    ).toHaveAttribute("href", "/admin/reservas/mes-siguiente?month=2026-12");
    unmount();

    render(
      <CashFlowSection
        actions={actionsWith()}
        data={dataWith([], { carryovers: [late], currentMonth: "2027-01" })}
        earnedClp={142_000}
        onChange={vi.fn()}
        period={{ month: "2027-01", year: 2027 }}
      />
    );
    expect(digits(rowOf("Ingresos"))).toContain("142.000");
    expect(
      screen.getByText("Reservas del mes").parentElement
    ).toHaveTextContent("100.000");
    expect(
      screen.getByRole("list", { name: "Remanente del mes anterior" })
    ).toHaveTextContent("Ana Rojas");
  });

  it("says that it cannot name the moved reservations", () => {
    render(<Harness data={dataWith([light], { carryovers: null })} />);
    expect(digits(rowOf("Ingresos"))).toContain("119.000");
    expect(
      screen.getByText(/No pudimos mostrar qué reservas pasaron/)
    ).toBeVisible();
  });

  it("lets the IVA be set by hand, says so, and goes back to the calculated one", async () => {
    const saveVat = vi.fn<CashFlowActions["saveVat"]>(async () => ({
      manualClp: 10_000,
      message: "IVA guardado.",
      ok: true as const,
    }));
    const restoreVat = vi.fn<CashFlowActions["restoreVat"]>(async () => ({
      manualClp: null,
      message: "El IVA volvió al monto calculado.",
      ok: true as const,
    }));
    const user = userEvent.setup();
    render(
      <Harness
        actions={actionsWith({ restoreVat, saveVat })}
        data={dataWith([light, loan])}
      />
    );
    expect(
      screen.queryByRole("button", { name: "Volver al calculado" })
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Editar IVA" }));
    const amount = screen.getByLabelText(
      "IVA que se paga en diciembre de 2026"
    );
    expect(amount).toHaveValue(19_000);
    await user.clear(amount);
    await user.type(amount, "10000");
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    expect(await screen.findByText("IVA guardado.")).toBeVisible();
    expect(Object.fromEntries(saveVat.mock.calls[0]![0])).toEqual({
      amountClp: "10000",
      viewedMonth: "2026-12",
    });
    expect(screen.getByText(/Monto puesto a mano/)).toHaveTextContent("19.000");
    expect(digits(rowOf("Utilidad neta"))).toContain("34.000");

    await user.click(
      screen.getByRole("button", { name: "Volver al calculado" })
    );
    expect(await screen.findByText(/volvió al monto calculado/)).toBeVisible();
    expect(screen.queryByText(/Monto puesto a mano/)).not.toBeInTheDocument();
    expect(digits(rowOf("Utilidad neta"))).toContain("25.000");
  });

  it("offers no IVA editing when the amounts set by hand cannot be read", () => {
    render(<Harness data={dataWith([light], { vatEditable: false })} />);
    expect(
      screen.queryByRole("button", { name: "Editar IVA" })
    ).not.toBeInTheDocument();
    expect(screen.getByText(/no pudimos leer los que pusiste/)).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Agregar gasto fijo" })
    ).toBeEnabled();
  });
});
