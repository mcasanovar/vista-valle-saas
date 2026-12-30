"use client";

import { Landmark, Pencil, Trash2 } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";

import { Button, Input, Label } from "@/presentation/atoms";

import {
  cashFlowMonthLabel,
  cashFlowMonthOptions,
  cashFlowMonthsOf,
  cashFlowStatementOf,
  maxCashFlowAmountClp,
  maxCashFlowDescriptionLength,
  previousMonth,
  repeatsMonthly,
  type CashFlowCategory,
  type CashFlowData,
  type CashFlowExpense,
  type CashFlowStatement,
} from "./cash-flow";
import type { CashFlowExpenseActionResult } from "./cash-flow-expense-actions";

type CashFlowAction = (data: FormData) => Promise<CashFlowExpenseActionResult>;

export type CashFlowActions = Readonly<{
  copyFixed: CashFlowAction;
  remove: CashFlowAction;
  save: CashFlowAction;
}>;

type Props = Readonly<{
  actions: CashFlowActions;
  data: CashFlowData | null;
  earnedClp: number;
  onExpensesChange: (
    month: string,
    expenses: readonly CashFlowExpense[]
  ) => void;
  period: Readonly<{ month: string | null; year: number }>;
  vatClp: number;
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

/**
 * The period's cash flow, from the income down to what is left
 * (`add-admin-cash-flow`). A month lets the administrator enter its expenses;
 * a year only adds up its months.
 */
export function CashFlowSection({
  actions,
  data,
  earnedClp,
  onExpensesChange,
  period,
  vatClp,
}: Props) {
  const titleId = useId();
  const [form, setForm] = useState<Readonly<{
    category: CashFlowCategory;
    expense?: CashFlowExpense;
  }> | null>(null);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Readonly<{
    category: CashFlowCategory;
    message: string;
    ok: boolean;
  }> | null>(null);

  const { month } = period;
  const periodNoun = month ? "mes" : "año";

  const run = async (
    category: CashFlowCategory,
    action: CashFlowAction,
    formData: FormData
  ) => {
    if (!month) return;
    setPending(true);
    setFeedback(null);
    try {
      const result = await action(formData);
      setFeedback({ category, message: result.message, ok: result.ok });
      if (result.ok) {
        setForm(null);
        onExpensesChange(month, result.expenses);
      }
    } catch {
      setFeedback({
        category,
        message:
          "No pudimos confirmar el cambio. Actualiza los datos antes de repetirlo.",
        ok: false,
      });
    } finally {
      setPending(false);
    }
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
    void run(expense.category, actions.remove, monthData(expense.id));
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

  const { expensesClp, missingMonths, results } = cashFlowStatementOf({
    earnedClp,
    expenses: data.expenses,
    months: cashFlowMonthsOf(period, data.currentMonth),
    vatClp,
  });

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
                  void run(category, actions.save, formData)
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
            {feedback?.category === category ? (
              <p
                className={`mt-2 text-sm ${feedback.ok ? "text-[var(--admin-success)]" : "text-[var(--admin-danger)]"}`}
                role={feedback.ok ? "status" : "alert"}
              >
                {feedback.message}
              </p>
            ) : null}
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
            : `Faltan gastos en ${missingMonths.length} ${missingMonths.length === 1 ? "mes" : "meses"} (${monthNames.format(missingMonths.map((item) => cashFlowMonthLabel(item).split(" ")[0]!))}). ${results ? "El margen del año todavía no es definitivo." : "Las utilidades y los márgenes aparecen cuando los agregues."}`}
        </p>
      ) : null}
      <div className="mt-3 space-y-1">
        <div className="flex items-baseline justify-between gap-3 px-3 py-2">
          <div>
            <h3 className="text-base font-bold text-[#181d2b]">Ingresos</h3>
            <p className="text-[13px] text-muted-foreground">
              Total ganado del {periodNoun}, con IVA
            </p>
          </div>
          <p className="shrink-0 font-heading text-[23px] font-extrabold text-[#181d2b] laptop:text-[26px]">
            {signedAmount(earnedClp)}
          </p>
        </div>
        {group("variable")}
        {group(
          "fixed",
          month ? (
            <Button
              disabled={pending}
              onClick={() => void run("fixed", actions.copyFixed, monthData())}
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
        <div className="flex items-baseline justify-between gap-3 px-3 py-3">
          <h3 className="text-sm font-bold text-[#181d2b]">
            IVA del {periodNoun}
          </h3>
          <p className="shrink-0 text-sm font-bold text-[var(--admin-danger)]">
            {costAmount(vatClp)}
          </p>
        </div>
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
