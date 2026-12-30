/** The IVA amounts set by hand in the cash flow, one per month of payment. */
export type CashFlowVatRepository = Readonly<{
  clear: (month: string) => Promise<void>;
  /** From `from` to `to`, inclusive. */
  listBetween: (
    from: string,
    to: string
  ) => Promise<readonly Readonly<{ amountClp: number; month: string }>[]>;
  set: (
    input: Readonly<{ actorUserId: string; amountClp: number; month: string }>
  ) => Promise<void>;
}>;

export function createMockCashFlowVatRepository(): CashFlowVatRepository {
  const amounts = new Map<string, number>();
  return Object.freeze({
    clear: async (month) => {
      amounts.delete(month);
    },
    listBetween: async (from, to) =>
      Object.freeze(
        [...amounts]
          .filter(([month]) => month >= from && month <= to)
          .map(([month, amountClp]) => Object.freeze({ amountClp, month }))
      ),
    set: async ({ amountClp, month }) => {
      amounts.set(month, amountClp);
    },
  });
}

const canonicalMockRepositoryKey = Symbol.for(
  "vista-valle.mock.canonical-cash-flow-vat"
);

export function getCanonicalMockCashFlowVatRepository(): CashFlowVatRepository {
  const scope = globalThis as typeof globalThis & {
    [canonicalMockRepositoryKey]?: CashFlowVatRepository;
  };
  return (scope[canonicalMockRepositoryKey] ??=
    createMockCashFlowVatRepository());
}
