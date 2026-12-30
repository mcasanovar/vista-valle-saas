import {
  missingFixedExpenses,
  previousMonth,
  repeatsMonthly,
  type CashFlowExpense,
  type CashFlowExpenseEdit,
  type CashFlowExpenseInput,
} from "./cash-flow";

type Actor = Readonly<{ actorUserId: string }>;

/**
 * `update` and `remove` take the month the administrator is looking at. An
 * installment changes from that month on and keeps its previous months exactly
 * as they were; any other expense belongs to a single month, which `update`
 * can correct. Both answer `false` when the expense does not count for it.
 */
export type CashFlowExpenseRepository = Readonly<{
  /** Copies the fixed expenses of the previous month that are still missing. */
  copyFixedFromPreviousMonth: (
    month: string,
    actor: Actor
  ) => Promise<Readonly<{ copied: number; found: number }>>;
  create: (input: CashFlowExpenseInput & Actor) => Promise<void>;
  /** Expenses counting for at least one month from `from` to `to`, inclusive. */
  listBetween: (
    from: string,
    to: string
  ) => Promise<readonly CashFlowExpense[]>;
  remove: (id: string, month: string) => Promise<boolean>;
  update: (
    id: string,
    month: string,
    edit: CashFlowExpenseEdit & Actor
  ) => Promise<boolean>;
}>;

type StoredExpense = CashFlowExpense & Readonly<{ copiedFromId?: string }>;

export function createMockCashFlowExpenseRepository(): CashFlowExpenseRepository {
  const expenses = new Map<string, StoredExpense>();

  const save = (expense: StoredExpense) =>
    expenses.set(expense.id, Object.freeze(expense));
  const listStored = (from: string, to = from) =>
    [...expenses.values()].filter(
      (expense) =>
        expense.startsMonth <= to &&
        (expense.endsMonth === undefined || expense.endsMonth >= from)
    );
  const findIn = (id: string, month: string) =>
    listStored(month).find((expense) => expense.id === id);

  return Object.freeze({
    copyFixedFromPreviousMonth: async (month) => {
      const previous = listStored(previousMonth(month));
      const missing = missingFixedExpenses(previous, listStored(month));
      for (const { amountClp, category, description, id } of missing)
        save({
          amountClp,
          category,
          copiedFromId: id,
          description,
          endsMonth: month,
          id: crypto.randomUUID(),
          startsMonth: month,
        });
      return Object.freeze({
        copied: missing.length,
        found: previous.filter((expense) => expense.category === "fixed")
          .length,
      });
    },
    create: async ({ amountClp, category, description, month }) => {
      save({
        amountClp,
        category,
        description,
        ...(repeatsMonthly(category) ? {} : { endsMonth: month }),
        id: crypto.randomUUID(),
        startsMonth: month,
      });
    },
    listBetween: async (from, to) =>
      Object.freeze(
        listStored(from, to).map(
          ({ copiedFromId: _copiedFromId, ...expense }) =>
            Object.freeze(expense)
        )
      ),
    remove: async (id, month) => {
      const expense = findIn(id, month);
      if (!expense) return false;
      if (expense.startsMonth === month) expenses.delete(id);
      else save({ ...expense, endsMonth: previousMonth(month) });
      return true;
    },
    update: async (id, month, edit) => {
      const expense = findIn(id, month);
      if (!expense) return false;
      const { amountClp, description } = edit;
      if (!repeatsMonthly(expense.category)) {
        const { copiedFromId, ...rest } = expense;
        save({
          ...rest,
          amountClp,
          ...(copiedFromId && edit.month === month ? { copiedFromId } : {}),
          description,
          endsMonth: edit.month,
          startsMonth: edit.month,
        });
        return true;
      }
      if (expense.startsMonth === month) {
        save({ ...expense, amountClp, description });
        return true;
      }
      save({ ...expense, endsMonth: previousMonth(month) });
      save({
        ...expense,
        amountClp,
        description,
        id: crypto.randomUUID(),
        startsMonth: month,
      });
      return true;
    },
  });
}

const canonicalMockRepositoryKey = Symbol.for(
  "vista-valle.mock.canonical-cash-flow-expenses"
);

export function getCanonicalMockCashFlowExpenseRepository(): CashFlowExpenseRepository {
  const scope = globalThis as typeof globalThis & {
    [canonicalMockRepositoryKey]?: CashFlowExpenseRepository;
  };
  return (scope[canonicalMockRepositoryKey] ??=
    createMockCashFlowExpenseRepository());
}
