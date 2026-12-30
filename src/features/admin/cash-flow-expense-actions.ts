"use server";
import { revalidatePath } from "next/cache";

import { requireAdministrator } from "@/infrastructure/auth/authorization";
import { captureServerException } from "@/infrastructure/observability/sentry";

import {
  cashFlowMonthLabel,
  CashFlowInputError,
  parseCashFlowExpenseId,
  parseCashFlowExpenseInput,
  parseCashFlowMonth,
  previousMonth,
  repeatsMonthly,
  type CashFlowExpense,
} from "./cash-flow";
import { getCashFlowExpenseRepository } from "./cash-flow-source";

/**
 * On success, the expenses of the month on screen as they were left, so the
 * cash flow updates without loading the whole summary again.
 */
export type CashFlowExpenseActionResult =
  | Readonly<{
      expenses: readonly CashFlowExpense[];
      message: string;
      ok: true;
    }>
  | Readonly<{ message: string; ok: false }>;

async function resultFor(
  month: string,
  message: string
): Promise<CashFlowExpenseActionResult> {
  revalidatePath("/admin");
  return Object.freeze({
    expenses: await getCashFlowExpenseRepository().listBetween(month, month),
    message,
    ok: true as const,
  });
}

async function failureOf(
  error: unknown,
  event: string,
  message: string
): Promise<CashFlowExpenseActionResult> {
  if (error instanceof CashFlowInputError)
    return Object.freeze({ message: error.message, ok: false as const });
  await captureServerException(event, error);
  return Object.freeze({ message, ok: false as const });
}

/** Adds an expense, or edits it when the form carries its `id`. */
export async function saveCashFlowExpenseAction(
  data: FormData
): Promise<CashFlowExpenseActionResult> {
  const session = await requireAdministrator();
  try {
    const viewedMonth = parseCashFlowMonth(data.get("viewedMonth"));
    const input = parseCashFlowExpenseInput(Object.fromEntries(data));
    const values = { ...input, actorUserId: session.user.id };
    const repository = getCashFlowExpenseRepository();
    if (data.has("id")) {
      const id = parseCashFlowExpenseId(data.get("id"));
      if (!(await repository.update(id, viewedMonth, values)))
        throw new CashFlowInputError("Ese gasto ya no está en este mes.");
    } else {
      await repository.create(values);
    }
    const shown =
      input.month === viewedMonth ||
      (repeatsMonthly(input.category) && input.month < viewedMonth);
    return await resultFor(
      viewedMonth,
      shown
        ? "Gasto guardado."
        : `Gasto guardado en ${cashFlowMonthLabel(input.month)}.`
    );
  } catch (error) {
    return failureOf(
      error,
      "cash_flow.expense_save_failed",
      "No pudimos guardar el gasto. Inténtalo nuevamente."
    );
  }
}

export async function removeCashFlowExpenseAction(
  data: FormData
): Promise<CashFlowExpenseActionResult> {
  await requireAdministrator();
  try {
    const viewedMonth = parseCashFlowMonth(data.get("viewedMonth"));
    const id = parseCashFlowExpenseId(data.get("id"));
    if (!(await getCashFlowExpenseRepository().remove(id, viewedMonth)))
      throw new CashFlowInputError("Ese gasto ya no está en este mes.");
    return await resultFor(viewedMonth, "Gasto eliminado.");
  } catch (error) {
    return failureOf(
      error,
      "cash_flow.expense_removal_failed",
      "No pudimos eliminar el gasto. Inténtalo nuevamente."
    );
  }
}

export async function copyFixedCashFlowExpensesAction(
  data: FormData
): Promise<CashFlowExpenseActionResult> {
  const session = await requireAdministrator();
  try {
    const viewedMonth = parseCashFlowMonth(data.get("viewedMonth"));
    const { copied, found } =
      await getCashFlowExpenseRepository().copyFixedFromPreviousMonth(
        viewedMonth,
        { actorUserId: session.user.id }
      );
    const source = cashFlowMonthLabel(previousMonth(viewedMonth));
    if (found === 0)
      throw new CashFlowInputError(`No hay gastos fijos en ${source}.`);
    return await resultFor(
      viewedMonth,
      copied === 0
        ? `Los gastos fijos de ${source} ya están en este mes.`
        : `${copied === 1 ? "Se copió 1 gasto fijo" : `Se copiaron ${copied} gastos fijos`} de ${source}.`
    );
  } catch (error) {
    return failureOf(
      error,
      "cash_flow.fixed_expenses_copy_failed",
      "No pudimos copiar los gastos fijos. Inténtalo nuevamente."
    );
  }
}
