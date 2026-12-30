import "server-only";

import { and, eq, gte, lte } from "drizzle-orm";

import type { CashFlowVatRepository } from "@/features/admin";
import { cashFlowVatAmounts } from "@/persistence/schema";
import type { ProductionDatabase } from "./client";

/** Months are stored as their first day. */
const firstDayOf = (month: string) => `${month}-01`;

export function createDrizzleCashFlowVatRepository(
  db: ProductionDatabase
): CashFlowVatRepository {
  return Object.freeze({
    clear: async (month) => {
      await db
        .delete(cashFlowVatAmounts)
        .where(eq(cashFlowVatAmounts.month, firstDayOf(month)));
    },
    listBetween: async (from, to) => {
      const rows = await db
        .select({
          amountClp: cashFlowVatAmounts.amountClp,
          month: cashFlowVatAmounts.month,
        })
        .from(cashFlowVatAmounts)
        .where(
          and(
            gte(cashFlowVatAmounts.month, firstDayOf(from)),
            lte(cashFlowVatAmounts.month, firstDayOf(to))
          )
        );
      return Object.freeze(
        rows.map(({ amountClp, month }) =>
          Object.freeze({ amountClp, month: month.slice(0, 7) })
        )
      );
    },
    set: async ({ actorUserId, amountClp, month }) => {
      const values = { amountClp, updatedByUserId: actorUserId };
      await db
        .insert(cashFlowVatAmounts)
        .values({ ...values, month: firstDayOf(month) })
        .onConflictDoUpdate({
          set: { ...values, updatedAt: new Date() },
          target: cashFlowVatAmounts.month,
        });
    },
  });
}
