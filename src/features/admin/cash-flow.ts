/**
 * Monthly cash flow of the admin summary (`add-admin-cash-flow`). Pure rules,
 * free of server-only imports so the section and the server actions share them.
 * Months are `YYYY-MM`.
 */
export const cashFlowCategories = ["variable", "fixed", "financial"] as const;

export type CashFlowCategory = (typeof cashFlowCategories)[number];

export type CashFlowExpense = Readonly<{
  amountClp: number;
  category: CashFlowCategory;
  description: string;
  /** Last month it counts for. Absent on an installment that keeps repeating. */
  endsMonth?: string;
  id: string;
  startsMonth: string;
}>;

/** The IVA paid in `month`, which is the one invoiced the month before. */
export type CashFlowVat = Readonly<{
  calculatedClp: number;
  /** Amount the administrator set by hand; it replaces the calculated one. */
  manualClp?: number;
  month: string;
}>;

/** A reservation the summary counts in a later month than its check-in. */
export type CashFlowCarryover = Readonly<{
  /** What it adds to «Total ganado» today: approved payments plus its IVA. */
  amountClp: number;
  checkIn: string;
  guest: string;
  /** The month it counts in. */
  month: string;
  /** Its payment is not fully recorded yet, so the amount will grow. */
  paymentPending: boolean;
  reservationId: string;
}>;

/** A reservation of a month, to choose whether it counts in the next one. */
export type CashFlowReservation = Readonly<{
  /** `YYYY-MM-DD`. */
  checkIn: string;
  checkOut: string;
  /** Later month it was moved to; absent while it counts in its own. */
  countsInMonth?: string;
  createdAt: Date;
  guest: string;
  id: string;
  paymentPending: boolean;
  /** What the guest owes in total, IVA included when invoiced. */
  totalClp: number;
}>;

/** What the summary loads to draw the cash flow of its period. */
export type CashFlowData = Readonly<{
  /**
   * Reservations moved into or out of the period, already counted in the total
   * earned of the month they moved to; `null` when they could not be read.
   */
  carryovers: readonly CashFlowCarryover[] | null;
  /** The calendar month in course: a year does not count installments past it. */
  currentMonth: string;
  expenses: readonly CashFlowExpense[];
  /** One per month the period adds up. */
  vat: readonly CashFlowVat[];
  /** `false` when the amounts set by hand could not be read. */
  vatEditable: boolean;
}>;

export type CashFlowExpenseInput = Readonly<{
  amountClp: number;
  category: CashFlowCategory;
  description: string;
  month: string;
}>;

export type CashFlowExpenseEdit = Omit<CashFlowExpenseInput, "category">;

export type CashFlowResult = Readonly<{
  /** Share of the income, from 0 to 1; `null` without income. */
  margin: number | null;
  profitClp: number;
}>;

/** Which part of the period's income was moved in, and what was moved out. */
export type CashFlowIncome = Readonly<{
  /** Moved in from an earlier period: the «remanente». */
  incoming: readonly CashFlowCarryover[];
  incomingClp: number;
  /** Moved out to a later period: not part of this income. */
  outgoing: readonly CashFlowCarryover[];
  outgoingClp: number;
  /** Earned by the reservations of the period itself. */
  ownClp: number;
}>;

export type CashFlowStatement = Readonly<{
  earnedClp: number;
  expensesClp: Readonly<Record<CashFlowCategory, number>>;
  /** Months without a single variable or fixed expense. */
  missingMonths: readonly string[];
  /**
   * `null` while the period has no variable or fixed expense at all: the
   * profit would just repeat the income.
   */
  results: Readonly<{
    /** Operating profit minus loan installments. */
    afterCredits: CashFlowResult;
    /** Profit after credits minus the IVA paid during the period. */
    net: Readonly<{ profitClp: number }>;
    /** Earned minus variable and fixed expenses. */
    operating: CashFlowResult;
  }> | null;
  vatClp: number;
}>;

export const maxCashFlowAmountClp = 1_000_000_000;
export const maxCashFlowDescriptionLength = 80;

const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const idPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Loan installments are entered once; every other expense is entered monthly. */
export function repeatsMonthly(category: CashFlowCategory) {
  return category === "financial";
}

/** `2026-12` to `diciembre de 2026`. */
export function cashFlowMonthLabel(month: string) {
  return new Intl.DateTimeFormat("es-CL", {
    month: "long",
    timeZone: "UTC",
    year: "numeric",
  }).format(new Date(`${month}-01T12:00:00.000Z`));
}

function addMonths(month: string, count: number) {
  const [year, monthNumber] = month.split("-");
  return new Date(Date.UTC(Number(year), Number(monthNumber) - 1 + count, 1))
    .toISOString()
    .slice(0, 7);
}

export function previousMonth(month: string) {
  return addMonths(month, -1);
}

export function nextMonth(month: string) {
  return addMonths(month, 1);
}

/** The months a form offers: three years back and one year ahead of `month`. */
export function cashFlowMonthOptions(month: string): readonly string[] {
  return Array.from({ length: 49 }, (_, index) => addMonths(month, index - 36));
}

/** The months a period adds up: one, or those of the year already begun. */
export function cashFlowMonthsOf(
  period: Readonly<{ month: string | null; year: number }>,
  currentMonth: string
): readonly string[] {
  if (period.month) return [period.month];
  return Array.from({ length: 12 }, (_, index) =>
    addMonths(`${period.year}-01`, index)
  ).filter((month) => month <= currentMonth);
}

/** First and last month of a period. */
export function cashFlowBoundsOf(
  period: Readonly<{ month: string | null; year: number }>
): Readonly<{ from: string; to: string }> {
  return Object.freeze({
    from: period.month ?? `${period.year}-01`,
    to: period.month ?? `${period.year}-12`,
  });
}

/**
 * Splits the total earned, which already counts each reservation in the month
 * it was moved to, so the cash flow and the rest of the summary always match.
 * One moved between two months of the same year stays in that year.
 */
export function cashFlowIncomeOf(
  earnedClp: number,
  carryovers: readonly CashFlowCarryover[],
  period: Readonly<{ month: string | null; year: number }>
): CashFlowIncome {
  const { from, to } = cashFlowBoundsOf(period);
  const within = (month: string) => month >= from && month <= to;
  const totalOf = (items: readonly CashFlowCarryover[]) =>
    items.reduce((total, item) => total + item.amountClp, 0);
  const incoming = carryovers.filter(
    (item) => within(item.month) && !within(item.checkIn.slice(0, 7))
  );
  const outgoing = carryovers.filter(
    (item) => !within(item.month) && within(item.checkIn.slice(0, 7))
  );
  const incomingClp = totalOf(incoming);
  return Object.freeze({
    incoming: Object.freeze(incoming),
    incomingClp,
    outgoing: Object.freeze(outgoing),
    outgoingClp: totalOf(outgoing),
    ownClp: earnedClp - incomingClp,
  });
}

/**
 * In Chile the IVA of a month is declared and paid the following one: December
 * pays November's. An amount set by hand replaces the calculated one.
 */
export function cashFlowVatOf(
  months: readonly string[],
  invoicedByMonthClp: Readonly<Record<string, number>>,
  manual: readonly Readonly<{ amountClp: number; month: string }>[]
): readonly CashFlowVat[] {
  const manualByMonth = new Map(
    manual.map(({ amountClp, month }) => [month, amountClp])
  );
  return Object.freeze(
    months.map((month) => {
      const manualClp = manualByMonth.get(month);
      return Object.freeze({
        calculatedClp: invoicedByMonthClp[previousMonth(month)] ?? 0,
        ...(manualClp === undefined ? {} : { manualClp }),
        month,
      });
    })
  );
}

export function paidVatClp(vat: readonly CashFlowVat[]) {
  return vat.reduce(
    (total, item) => total + (item.manualClp ?? item.calculatedClp),
    0
  );
}

function countsFor(expense: CashFlowExpense, month: string) {
  return (
    expense.startsMonth <= month &&
    (expense.endsMonth === undefined || expense.endsMonth >= month)
  );
}

const nameKey = (description: string) =>
  description.trim().replace(/\s+/g, " ").toLocaleLowerCase("es-CL");

/**
 * Fixed expenses of the previous month still missing in the current one. One
 * that was already copied stays out even after being renamed, and so does one
 * typed by hand with the same name.
 */
export function missingFixedExpenses<
  Expense extends Pick<CashFlowExpense, "category" | "description" | "id">,
>(
  previous: readonly Expense[],
  current: readonly (Pick<CashFlowExpense, "category" | "description"> &
    Readonly<{ copiedFromId?: string | null }>)[]
): readonly Expense[] {
  const fixed = current.filter((expense) => expense.category === "fixed");
  const copied = new Set(fixed.map((expense) => expense.copiedFromId));
  const names = new Set(fixed.map((expense) => nameKey(expense.description)));
  return previous.filter(
    (expense) =>
      expense.category === "fixed" &&
      !copied.has(expense.id) &&
      !names.has(nameKey(expense.description))
  );
}

function resultOf(profitClp: number, earnedClp: number): CashFlowResult {
  return Object.freeze({
    margin: earnedClp > 0 ? profitClp / earnedClp : null,
    profitClp,
  });
}

/**
 * From the period's income down to what is left. An installment counts once
 * per month of `months` it covers; any other expense, once.
 */
export function cashFlowStatementOf(
  input: Readonly<{
    earnedClp: number;
    expenses: readonly CashFlowExpense[];
    months: readonly string[];
    vatClp: number;
  }>
): CashFlowStatement {
  const { earnedClp, expenses, months, vatClp } = input;
  const totalOf = (category: CashFlowCategory) =>
    expenses
      .filter((expense) => expense.category === category)
      .reduce((total, expense) => {
        const times = repeatsMonthly(category)
          ? months.filter((month) => countsFor(expense, month)).length
          : 1;
        return total + expense.amountClp * times;
      }, 0);
  const expensesClp = Object.freeze({
    financial: totalOf("financial"),
    fixed: totalOf("fixed"),
    variable: totalOf("variable"),
  });
  // An installment does not make up for the expenses a month still lacks.
  const running = expenses.filter(
    (expense) => !repeatsMonthly(expense.category)
  );
  const operatingClp = earnedClp - expensesClp.variable - expensesClp.fixed;
  const afterCreditsClp = operatingClp - expensesClp.financial;

  return Object.freeze({
    earnedClp,
    expensesClp,
    missingMonths: Object.freeze(
      months.filter(
        (month) => !running.some((expense) => countsFor(expense, month))
      )
    ),
    results:
      running.length === 0
        ? null
        : Object.freeze({
            afterCredits: resultOf(afterCreditsClp, earnedClp),
            net: Object.freeze({ profitClp: afterCreditsClp - vatClp }),
            operating: resultOf(operatingClp, earnedClp),
          }),
    vatClp,
  });
}

export class CashFlowInputError extends Error {
  readonly code = "INVALID_CASH_FLOW_INPUT" as const;

  constructor(message: string) {
    super(message);
    this.name = "CashFlowInputError";
  }
}

export function parseCashFlowMonth(value: unknown) {
  if (typeof value !== "string" || !monthPattern.test(value))
    throw new CashFlowInputError("Elige el mes del gasto.");
  return value;
}

export function parseCashFlowExpenseId(value: unknown) {
  if (typeof value !== "string" || !idPattern.test(value))
    throw new CashFlowInputError("No encontramos ese gasto.");
  return value;
}

export function parseCashFlowReservationId(value: unknown) {
  if (typeof value !== "string" || !idPattern.test(value))
    throw new CashFlowInputError("No encontramos esa reserva.");
  return value;
}

function parseAmount(value: unknown, minimum: number) {
  const amountClp = Number(value);
  if (
    String(value ?? "").trim() === "" ||
    !Number.isSafeInteger(amountClp) ||
    amountClp < minimum
  )
    throw new CashFlowInputError("Indica un monto en pesos, sin decimales.");
  if (amountClp > maxCashFlowAmountClp)
    throw new CashFlowInputError("El monto es demasiado alto.");
  return amountClp;
}

/** Unlike an expense, the IVA paid in a month can be zero. */
export function parseCashFlowVatAmount(value: unknown) {
  return parseAmount(value, 0);
}

export function parseCashFlowExpenseInput(
  candidate: Readonly<Record<string, unknown>>
): CashFlowExpenseInput {
  const month = parseCashFlowMonth(candidate.month);
  const category = cashFlowCategories.find(
    (item) => item === candidate.category
  );
  if (!category) throw new CashFlowInputError("Elige el tipo de gasto.");

  const description = String(candidate.description ?? "").trim();
  if (!description)
    throw new CashFlowInputError("Indica el concepto del gasto.");
  if (description.length > maxCashFlowDescriptionLength)
    throw new CashFlowInputError(
      `El concepto admite hasta ${maxCashFlowDescriptionLength} caracteres.`
    );

  return Object.freeze({
    amountClp: parseAmount(candidate.amountClp, 1),
    category,
    description,
    month,
  });
}
