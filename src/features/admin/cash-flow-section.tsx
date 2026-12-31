"use client";

import { Landmark, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useId, useState, type FormEvent, type ReactNode } from "react";

import { Button, Input, Label } from "@/presentation/atoms";

import {
  cashFlowIncomeOf,
  cashFlowMonthLabel,
  cashFlowMonthOptions,
  cashFlowMonthsOf,
  cashFlowStatementOf,
  maxCashFlowAmountClp,
  maxCashFlowDescriptionLength,
  nextMonth,
  paidVatClp,
  previousMonth,
  repeatsMonthly,
  type CashFlowCarryover,
  type CashFlowCategory,
  type CashFlowData,
  type CashFlowExpense,
  type CashFlowStatement,
  type CashFlowVat,
} from "./cash-flow";
import type {
  CashFlowExpenseActionResult,
  CashFlowVatActionResult,
} from "./cash-flow-expense-actions";

type CashFlowAction = (data: FormData) => Promise<CashFlowExpenseActionResult>;
type CashFlowVatAction = (data: FormData) => Promise<CashFlowVatActionResult>;

export type CashFlowActions = Readonly<{
  copyFixed: CashFlowAction;
  remove: CashFlowAction;
  restoreVat: CashFlowVatAction;
  save: CashFlowAction;
  saveVat: CashFlowVatAction;
}>;

/** What a saved change replaces in the month on screen. */
export type CashFlowChange = Partial<Pick<CashFlowData, "expenses" | "vat">>;

type Props = Readonly<{
  actions: CashFlowActions;
  data: CashFlowData | null;
  earnedClp: number;
  onChange: (month: string, change: CashFlowChange) => void;
  period: Readonly<{ month: string | null; year: number }>;
}>;

const currency = new Intl.NumberFormat("es-CL", {
  currency: "CLP",
  maximumFractionDigits: 0,
  style: "currency",
});
const percentage = new Intl.NumberFormat("es-CL", {
  maximumFractionDigits: 1,
  style: "percent",
});
const lodgingDate = new Intl.DateTimeFormat("es-CL", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const monthNames = new Intl.ListFormat("es-CL", { type: "conjunction" });

const categoryLabels: Record<CashFlowCategory, string> = {
  financial: "Gastos financieros",
  fixed: "Gastos fijos",
  variable: "Gastos variables",
};
const addLabels: Record<CashFlowCategory, string> = {
  financial: "Agregar cuota",
  fixed: "Agregar gasto fijo",
  variable: "Agregar gasto variable",
};

const controlClass =
  "min-h-11 w-full rounded-md border border-border bg-card px-3 text-sm";
const iconButtonClass =
  "flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60";

const signedAmount = (amountClp: number) =>
  amountClp < 0
    ? `−${currency.format(-amountClp)}`
    : currency.format(amountClp);
const costAmount = (amountClp: number) =>
  amountClp === 0 ? currency.format(0) : signedAmount(-amountClp);
const resultColor = (value: number) =>
  value < 0 ? "text-[var(--admin-danger)]" : "text-[#181d2b]";

function ExpenseForm({
  category,
  disabled,
  expense,
  month,
  onCancel,
  onSubmit,
}: Readonly<{
  category: CashFlowCategory;
  disabled: boolean;
  expense?: CashFlowExpense;
  month: string;
  onCancel: () => void;
  onSubmit: (data: FormData) => void;
}>) {
  const formId = useId();
  const repeats = repeatsMonthly(category);
  // An installment is edited from the month on screen on, so its first month stays.
  const asksMonth = !(expense && repeats);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("category", category);
    data.set("viewedMonth", month);
    if (expense) data.set("id", expense.id);
    if (!asksMonth) data.set("month", month);
    onSubmit(data);
  };

  return (
    <form
      aria-label={
        expense ? `Editar ${expense.description}` : addLabels[category]
      }
      className="mt-3 grid gap-3 rounded-lg bg-muted p-3 tablet:grid-cols-3"
      onSubmit={submit}
    >
      <div>
        <Label htmlFor={`${formId}-description`}>Concepto</Label>
        <Input
          autoFocus
          defaultValue={expense?.description}
          id={`${formId}-description`}
          maxLength={maxCashFlowDescriptionLength}
          name="description"
          required
        />
      </div>
      <div>
        <Label htmlFor={`${formId}-amount`}>
          {repeats ? "Monto de la cuota" : "Monto"}
        </Label>
        <Input
          defaultValue={expense?.amountClp}
          id={`${formId}-amount`}
          inputMode="numeric"
          max={maxCashFlowAmountClp}
          min={1}
          name="amountClp"
          required
          step={1}
          type="number"
        />
      </div>
      {asksMonth ? (
        <div>
          <Label htmlFor={`${formId}-month`}>
            {repeats ? "Se paga desde" : "Mes"}
          </Label>
          <select
            className={controlClass}
            defaultValue={month}
            id={`${formId}-month`}
            name="month"
          >
            {cashFlowMonthOptions(month).map((option) => (
              <option key={option} value={option}>
                {cashFlowMonthLabel(option)}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {repeats ? (
        <p className="text-[13px] text-muted-foreground tablet:col-span-3">
          {expense
            ? `El cambio vale desde ${cashFlowMonthLabel(month)}. Los meses anteriores quedan igual.`
            : "La cuota se repite sola todos los meses hasta que la elimines."}
        </p>
      ) : null}
      <div className="flex gap-2 tablet:col-span-3">
        <Button loading={disabled} type="submit">
          Guardar
        </Button>
        <Button disabled={disabled} onClick={onCancel} variant="secondary">
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function ResultRow({
  label,
  value,
}: Readonly<{ label: string; value: number | null }>) {
  return (
    <div className="flex items-baseline justify-between gap-3 rounded-lg bg-muted px-3 py-3">
      <h3 className="text-sm font-bold text-[#181d2b]">{label}</h3>
      <p
        className={`shrink-0 font-heading text-lg font-extrabold ${resultColor(value ?? 0)}`}
      >
        {value === null ? "—" : signedAmount(value)}
      </p>
    </div>
  );
}

function MarginCard({
  hint,
  label,
  margin,
}: Readonly<{ hint: string; label: string; margin: number | null }>) {
  return (
    <div className="rounded-lg border border-border p-3">
      <p className="text-[13px] font-semibold text-muted-foreground">{label}</p>
      <p
        className={`mt-1 font-heading text-xl font-extrabold ${resultColor(margin ?? 0)}`}
      >
        {margin === null ? "—" : percentage.format(margin)}
      </p>
      <p className="mt-1 text-[13px] text-muted-foreground">{hint}</p>
    </div>
  );
}

function creditsMarginHint(
  results: CashFlowStatement["results"],
  periodNoun: "mes" | "año"
) {
  const margin = results?.afterCredits.margin ?? null;
  if (!results || margin === null)
    return "Se calcula cuando hay ingresos y gastos.";
  if (margin > 0 && results.net.profitClp < 0)
    return `Está sobre cero, pero al descontar el IVA este ${periodNoun} no alcanzó.`;
  if (margin > 0) return `El negocio fue rentable este ${periodNoun}.`;
  if (margin < 0) return `Este ${periodNoun} se gastó más de lo que entró.`;
  return `Este ${periodNoun} no dejó ganancia ni pérdida.`;
}

const monthName = (month: string) => cashFlowMonthLabel(month).split(" ")[0]!;

function vatLabels(month: string | null, vat: readonly CashFlowVat[]) {
  const [first, last] = [vat[0], vat.at(-1)];
  if (month)
    return {
      hint: `Se paga en ${monthName(month)}`,
      title: `IVA de ${monthName(previousMonth(month))}`,
    };
  return {
    hint:
      first && last
        ? `El de ${cashFlowMonthLabel(previousMonth(first.month))} a ${cashFlowMonthLabel(previousMonth(last.month))}: cada mes se paga el del anterior`
        : "Todavía no se paga IVA en este año",
    title: "IVA pagado en el año",
  };
}

/** A step between «Total ganado» and the income: reservations moved in or out. */
function CarryoverRows({
  amountClp,
  items,
  label,
}: Readonly<{
  /** Signed: below zero when they leave the period. */
  amountClp: number;
  items: readonly CashFlowCarryover[];
  label: string;
}>) {
  if (items.length === 0) return null;
  return (
    <li className="py-2">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold text-[#181d2b]">{label}</span>
        <span className={`shrink-0 font-semibold ${resultColor(amountClp)}`}>
          {signedAmount(amountClp)}
        </span>
      </div>
      <ul aria-label={label}>
        {items.map((item) => (
          <li
            className="flex items-baseline justify-between gap-3 text-[13px] text-muted-foreground"
            key={item.reservationId}
          >
            <span className="min-w-0 break-words">
              {item.guest}, entrada el{" "}
              {lodgingDate.format(new Date(`${item.checkIn}T12:00:00.000Z`))}
              {item.paymentPending ? " (pago pendiente)" : ""}
            </span>
            <span className="shrink-0">{currency.format(item.amountClp)}</span>
          </li>
        ))}
      </ul>
    </li>
  );
}

function VatForm({
  amountClp,
  disabled,
  month,
  onCancel,
  onSubmit,
}: Readonly<{
  amountClp: number;
  disabled: boolean;
  month: string;
  onCancel: () => void;
  onSubmit: (data: FormData) => void;
}>) {
  const inputId = useId();
  return (
    <form
      aria-label="Editar IVA"
      className="mt-3 space-y-3 rounded-lg bg-muted p-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        data.set("viewedMonth", month);
        onSubmit(data);
      }}
    >
      <div>
        <Label htmlFor={inputId}>
          IVA que se paga en {cashFlowMonthLabel(month)}
        </Label>
        <Input
          autoFocus
          defaultValue={amountClp}
          id={inputId}
          inputMode="numeric"
          max={maxCashFlowAmountClp}
          min={0}
          name="amountClp"
          required
          step={1}
          type="number"
        />
      </div>
      <div className="flex gap-2">
        <Button loading={disabled} type="submit">
          Guardar
        </Button>
        <Button disabled={disabled} onClick={onCancel} variant="secondary">
          Cancelar
        </Button>
      </div>
    </form>
  );
}

/**
 * The period's cash flow, from the income down to what is left
 * (`add-admin-cash-flow`). A month lets the administrator enter its expenses;
 * a year only adds up its months.
 */
export function CashFlowSection({
  actions,
  data,
  earnedClp,
  onChange,
  period,
}: Props) {
  const titleId = useId();
  const [form, setForm] = useState<Readonly<{
    category: CashFlowCategory;
    expense?: CashFlowExpense;
  }> | null>(null);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Readonly<{
    message: string;
    ok: boolean;
    target: CashFlowCategory | "vat";
  }> | null>(null);
  const [editingVat, setEditingVat] = useState(false);

  const { month } = period;
  const periodNoun = month ? "mes" : "año";

  const run = async <Result extends Readonly<{ message: string; ok: true }>>(
    target: CashFlowCategory | "vat",
    action: () => Promise<Result | Readonly<{ message: string; ok: false }>>,
    onSuccess: (result: Result) => void
  ) => {
    setPending(true);
    setFeedback(null);
    try {
      const result = await action();
      setFeedback({ message: result.message, ok: result.ok, target });
      if (result.ok) onSuccess(result);
    } catch {
      setFeedback({
        message:
          "No pudimos confirmar el cambio. Actualiza los datos antes de repetirlo.",
        ok: false,
        target,
      });
    } finally {
      setPending(false);
    }
  };

  const changeExpenses = (
    category: CashFlowCategory,
    action: CashFlowAction,
    formData: FormData
  ) => {
    if (!month) return;
    void run(
      category,
      () => action(formData),
      ({ expenses }) => {
        setForm(null);
        onChange(month, { expenses });
      }
    );
  };

  const changeVat = (action: CashFlowVatAction, formData: FormData) => {
    const current = data?.vat[0];
    if (!month || !current) return;
    void run(
      "vat",
      () => action(formData),
      ({ manualClp }) => {
        setEditingVat(false);
        onChange(month, {
          vat: [
            {
              calculatedClp: current.calculatedClp,
              ...(manualClp === null ? {} : { manualClp }),
              month,
            },
          ],
        });
      }
    );
  };

  const monthData = (id?: string) => {
    const formData = new FormData();
    formData.set("viewedMonth", month ?? "");
    if (id) formData.set("id", id);
    return formData;
  };

  const remove = (expense: CashFlowExpense) => {
    if (!month) return;
    const question = repeatsMonthly(expense.category)
      ? `¿Eliminar «${expense.description}» desde ${cashFlowMonthLabel(month)}? Los meses anteriores quedan igual.`
      : `¿Eliminar «${expense.description}» de ${cashFlowMonthLabel(month)}?`;
    if (!confirm(question)) return;
    changeExpenses(expense.category, actions.remove, monthData(expense.id));
  };

  const heading = (
    <h2
      className="flex items-center gap-2 font-heading text-base font-bold text-[#181d2b]"
      id={titleId}
    >
      <Landmark aria-hidden="true" className="size-4 text-accent" />
      Flujo de caja del {periodNoun}
    </h2>
  );

  if (!data)
    return (
      <section
        aria-labelledby={titleId}
        className="rounded-xl border border-border bg-card p-4 laptop:p-5"
      >
        {heading}
        <p className="mt-3.5 text-sm text-muted-foreground" role="alert">
          No pudimos cargar los gastos, así que no mostramos el flujo de caja.
          Usa «Actualizar datos» para intentarlo de nuevo.
        </p>
      </section>
    );

  const income = cashFlowIncomeOf(earnedClp, data.carryovers ?? [], period);
  const carriesOver = income.incoming.length + income.outgoing.length > 0;
  const { expensesClp, missingMonths, results, vatClp } = cashFlowStatementOf({
    earnedClp: income.totalClp,
    expenses: data.expenses,
    months: cashFlowMonthsOf(period, data.currentMonth),
    vatClp: paidVatClp(data.vat),
  });
  const vat = vatLabels(month, data.vat);
  const manualVat = data.vat.filter((item) => item.manualClp !== undefined);

  const feedbackFor = (target: CashFlowCategory | "vat") =>
    feedback?.target === target ? (
      <p
        className={`mt-2 text-sm ${feedback.ok ? "text-[var(--admin-success)]" : "text-[var(--admin-danger)]"}`}
        role={feedback.ok ? "status" : "alert"}
      >
        {feedback.message}
      </p>
    ) : null;

  const group = (category: CashFlowCategory, extraAction?: ReactNode) => {
    const rows = data.expenses.filter((item) => item.category === category);
    return (
      <section aria-label={categoryLabels[category]} className="px-3 py-3">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-sm font-bold text-[#181d2b]">
            {categoryLabels[category]}
          </h3>
          <p className="shrink-0 text-sm font-bold text-[var(--admin-danger)]">
            {costAmount(expensesClp[category])}
          </p>
        </div>
        {month ? (
          <>
            {rows.length > 0 ? (
              <ul className="mt-2 divide-y divide-border">
                {rows.map((expense) => (
                  <li
                    className="flex items-center justify-between gap-2 py-1"
                    key={expense.id}
                  >
                    <span className="min-w-0 text-sm text-muted-foreground">
                      <span className="break-words">{expense.description}</span>
                      {repeatsMonthly(category) ? (
                        <span className="block text-xs">
                          Desde {cashFlowMonthLabel(expense.startsMonth)}
                          {expense.endsMonth
                            ? ` hasta ${cashFlowMonthLabel(expense.endsMonth)}`
                            : ", todos los meses"}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 items-center">
                      <span className="text-sm">
                        {currency.format(expense.amountClp)}
                      </span>
                      <button
                        aria-label={`Editar ${expense.description}`}
                        className={iconButtonClass}
                        disabled={pending}
                        onClick={() => {
                          setFeedback(null);
                          setForm({ category, expense });
                        }}
                        type="button"
                      >
                        <Pencil aria-hidden="true" className="size-4" />
                      </button>
                      <button
                        aria-label={`Eliminar ${expense.description}`}
                        className={iconButtonClass}
                        disabled={pending}
                        onClick={() => remove(expense)}
                        type="button"
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {form?.category === category ? (
              <ExpenseForm
                category={category}
                disabled={pending}
                expense={form.expense}
                key={form.expense?.id ?? "new"}
                month={month}
                onCancel={() => setForm(null)}
                onSubmit={(formData) =>
                  changeExpenses(category, actions.save, formData)
                }
              />
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  disabled={pending}
                  onClick={() => {
                    setFeedback(null);
                    setForm({ category });
                  }}
                  variant="secondary"
                >
                  {addLabels[category]}
                </Button>
                {extraAction}
              </div>
            )}
            {feedbackFor(category)}
          </>
        ) : null}
      </section>
    );
  };

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-xl border border-border bg-card p-4 laptop:p-5"
    >
      {heading}
      {missingMonths.length > 0 ? (
        <p className="mt-3 rounded-lg bg-[var(--admin-warning-background)] px-3 py-2 text-sm text-[var(--admin-warning)]">
          {month
            ? "Faltan los gastos fijos y variables de este mes. Las utilidades y los márgenes aparecen cuando los agregues."
            : `Faltan gastos en ${missingMonths.length} ${missingMonths.length === 1 ? "mes" : "meses"} (${monthNames.format(missingMonths.map((item) => monthName(item)))}). ${results ? "El margen del año todavía no es definitivo." : "Las utilidades y los márgenes aparecen cuando los agregues."}`}
        </p>
      ) : null}
      <div className="mt-3 space-y-1">
        <div className="flex items-baseline justify-between gap-3 px-3 py-2">
          <div>
            <h3 className="text-base font-bold text-[#181d2b]">Ingresos</h3>
            <p className="text-[13px] text-muted-foreground">
              {carriesOver
                ? "Con las reservas que pasan de un período a otro, con IVA"
                : `Total ganado del ${periodNoun}, con IVA`}
            </p>
          </div>
          <p className="shrink-0 font-heading text-[23px] font-extrabold text-[#181d2b] laptop:text-[26px]">
            {signedAmount(income.totalClp)}
          </p>
        </div>
        <div className="px-3 pb-2">
          {carriesOver ? (
            <ul className="divide-y divide-border rounded-lg bg-muted px-3">
              <li className="flex items-baseline justify-between gap-3 py-2 text-sm">
                <span className="font-semibold text-[#181d2b]">
                  Total ganado del {periodNoun}
                </span>
                <span className="shrink-0 font-semibold">
                  {currency.format(earnedClp)}
                </span>
              </li>
              <CarryoverRows
                amountClp={-income.outgoingClp}
                items={income.outgoing}
                label={
                  month
                    ? `Pasa a ${monthName(nextMonth(month))}`
                    : "Pasa al año siguiente"
                }
              />
              <CarryoverRows
                amountClp={income.incomingClp}
                items={income.incoming}
                label={`Remanente del ${periodNoun} anterior`}
              />
            </ul>
          ) : null}
          {data.carryovers ? null : (
            <p className="text-[13px] text-muted-foreground">
              No pudimos leer las reservas que pasaste al mes siguiente: aquí
              cada una cuenta en el mes de su entrada.
            </p>
          )}
          {month && data.carryovers ? (
            <Link
              className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline"
              href={`/admin/reservas/mes-siguiente?month=${month}`}
            >
              Elegir reservas que pasan a {monthName(nextMonth(month))}
            </Link>
          ) : null}
        </div>
        {group("variable")}
        {group(
          "fixed",
          month ? (
            <Button
              disabled={pending}
              onClick={() =>
                changeExpenses("fixed", actions.copyFixed, monthData())
              }
              title={`Trae los gastos fijos de ${cashFlowMonthLabel(previousMonth(month))}`}
              variant="secondary"
            >
              Copiar del mes anterior
            </Button>
          ) : null
        )}
        <ResultRow
          label="Utilidad operacional"
          value={results ? results.operating.profitClp : null}
        />
        {group("financial")}
        <ResultRow
          label="Utilidad después de créditos"
          value={results ? results.afterCredits.profitClp : null}
        />
        <section aria-label="IVA" className="px-3 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#181d2b]">{vat.title}</h3>
              <p className="text-[13px] text-muted-foreground">{vat.hint}</p>
            </div>
            <p className="shrink-0 text-sm font-bold text-[var(--admin-danger)]">
              {costAmount(vatClp)}
            </p>
          </div>
          {manualVat.length > 0 ? (
            <p className="mt-1 text-[13px] font-semibold text-[var(--admin-warning)]">
              {month
                ? `Monto puesto a mano. El calculado es ${currency.format(manualVat[0]!.calculatedClp)}.`
                : `Incluye montos puestos a mano: ${monthNames.format(manualVat.map((item) => monthName(item.month)))}.`}
            </p>
          ) : null}
          {data.vatEditable ? null : (
            <p className="mt-1 text-[13px] text-muted-foreground">
              Es el monto calculado: no pudimos leer los que pusiste a mano.
            </p>
          )}
          {month && data.vatEditable ? (
            <>
              {editingVat ? (
                <VatForm
                  amountClp={vatClp}
                  disabled={pending}
                  month={month}
                  onCancel={() => setEditingVat(false)}
                  onSubmit={(formData) => changeVat(actions.saveVat, formData)}
                />
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    disabled={pending}
                    onClick={() => {
                      setFeedback(null);
                      setEditingVat(true);
                    }}
                    variant="secondary"
                  >
                    Editar IVA
                  </Button>
                  {manualVat.length > 0 ? (
                    <Button
                      disabled={pending}
                      onClick={() => changeVat(actions.restoreVat, monthData())}
                      variant="secondary"
                    >
                      Volver al calculado
                    </Button>
                  ) : null}
                </div>
              )}
              {feedbackFor("vat")}
            </>
          ) : null}
        </section>
        <div className="flex items-baseline justify-between gap-3 border-t-2 border-border px-3 pt-4">
          <div>
            <h3 className="text-base font-bold text-[#181d2b]">
              Utilidad neta
            </h3>
            <p className="text-[13px] text-muted-foreground">
              Lo que te queda en el bolsillo
            </p>
          </div>
          <p
            className={`shrink-0 font-heading text-[26px] font-extrabold laptop:text-[30px] ${resultColor(results?.net.profitClp ?? 0)}`}
          >
            {results ? signedAmount(results.net.profitClp) : "—"}
          </p>
        </div>
      </div>
      <div className="mt-4 grid gap-3 tablet:grid-cols-2">
        <MarginCard
          hint="Lo que deja el hospedaje antes de pagar los créditos."
          label="Margen operacional"
          margin={results?.operating.margin ?? null}
        />
        <MarginCard
          hint={creditsMarginHint(results, periodNoun)}
          label="Margen después de créditos"
          margin={results?.afterCredits.margin ?? null}
        />
      </div>
      {month ? null : (
        <p className="mt-3 text-[13px] text-muted-foreground">
          Para agregar o corregir gastos, elige un mes.
        </p>
      )}
    </section>
  );
}
