import "server-only";

import { and, asc, eq, gte, isNull, lte, or } from "drizzle-orm";

import type {
  CashFlowExpense,
  CashFlowExpenseRepository,
} from "@/features/admin";
// eslint-disable-next-line architecture/feature-public-api -- pure rules: the admin barrel would load the whole panel, and it imports this adapter.
import {
  missingFixedExpenses,
  previousMonth,
  repeatsMonthly,
} from "@/features/admin/cash-flow";
import { cashFlowExpenses } from "@/persistence/schema";
import type {
  ProductionDatabase,
  ProductionDatabaseTransaction,
} from "./client";

type CashFlowExpenseRow = typeof cashFlowExpenses.$inferSelect;

/** Months are stored as their first day. */
const firstDayOf = (month: string) => `${month}-01`;

/** Counts for at least one month from `from` to `to`, inclusive. */
function countsBetween(from: string, to = from) {
  return and(
    lte(cashFlowExpenses.startsMonth, firstDayOf(to)),
    or(
      isNull(cashFlowExpenses.endsMonth),
      gte(cashFlowExpenses.endsMonth, firstDayOf(from))
    )
  );
}

function toCashFlowExpense(row: CashFlowExpenseRow): CashFlowExpense {
  return Object.freeze({
    amountClp: row.amountClp,
    category: row.category,
    description: row.description,
    endsMonth: row.endsMonth?.slice(0, 7),
    id: row.id,
    startsMonth: row.startsMonth.slice(0, 7),
  });
}

function selectBetween(
  db: Pick<ProductionDatabase, "select">,
  from: string,
  to = from
): Promise<CashFlowExpenseRow[]> {
  return db
    .select()
    .from(cashFlowExpenses)
    .where(countsBetween(from, to))
    .orderBy(asc(cashFlowExpenses.createdAt), asc(cashFlowExpenses.id));
}

/** Locks the expense for the rest of the transaction, if it counts for the month. */
async function lockExpense(
  tx: ProductionDatabaseTransaction,
  id: string,
  month: string
) {
  const [row] = await tx
    .select()
    .from(cashFlowExpenses)
    .where(and(eq(cashFlowExpenses.id, id), countsBetween(month)))
    .for("update");
  return row;
}

async function endBefore(
  tx: ProductionDatabaseTransaction,
  id: string,
  month: string
) {
  await tx
    .update(cashFlowExpenses)
    .set({
      endsMonth: firstDayOf(previousMonth(month)),
      updatedAt: new Date(),
    })
    .where(eq(cashFlowExpenses.id, id));
}

export function createDrizzleCashFlowExpenseRepository(
  db: ProductionDatabase
): CashFlowExpenseRepository {
  return Object.freeze({
    copyFixedFromPreviousMonth: async (month, { actorUserId }) => {
      const previous = await selectBetween(db, previousMonth(month));
      const missing = missingFixedExpenses(
        previous,
        await selectBetween(db, month)
      );
      const found = previous.filter((row) => row.category === "fixed").length;
      if (missing.length === 0) return Object.freeze({ copied: 0, found });

      const firstDay = firstDayOf(month);
      // Two copies at the same time: the unique index lets only one through.
      const rows = await db
        .insert(cashFlowExpenses)
        .values(
          missing.map((row) => ({
            amountClp: row.amountClp,
            category: row.category,
            copiedFromId: row.id,
            createdByUserId: actorUserId,
            description: row.description,
            endsMonth: firstDay,
            startsMonth: firstDay,
          }))
        )
        .onConflictDoNothing()
        .returning({ id: cashFlowExpenses.id });
      return Object.freeze({ copied: rows.length, found });
    },
    create: async (input) => {
      const firstDay = firstDayOf(input.month);
      await db.insert(cashFlowExpenses).values({
        amountClp: input.amountClp,
        category: input.category,
        createdByUserId: input.actorUserId,
        description: input.description,
        endsMonth: repeatsMonthly(input.category) ? null : firstDay,
        startsMonth: firstDay,
      });
    },
    listBetween: async (from, to) =>
      Object.freeze((await selectBetween(db, from, to)).map(toCashFlowExpense)),
    remove: async (id, month) =>
      db.transaction(async (tx) => {
        const row = await lockExpense(tx, id, month);
        if (!row) return false;
        if (row.startsMonth === firstDayOf(month))
          await tx.delete(cashFlowExpenses).where(eq(cashFlowExpenses.id, id));
        else await endBefore(tx, id, month);
        return true;
      }),
    update: async (id, month, edit) =>
      db.transaction(async (tx) => {
        const row = await lockExpense(tx, id, month);
        if (!row) return false;
        const { amountClp, description } = edit;

        if (!repeatsMonthly(row.category)) {
          const firstDay = firstDayOf(edit.month);
          await tx
            .update(cashFlowExpenses)
            .set({
              amountClp,
              // Moved to another month, it is no longer this month's copy.
              copiedFromId: edit.month === month ? row.copiedFromId : null,
              description,
              endsMonth: firstDay,
              startsMonth: firstDay,
              updatedAt: new Date(),
            })
            .where(eq(cashFlowExpenses.id, id));
          return true;
        }

        if (row.startsMonth === firstDayOf(month)) {
          await tx
            .update(cashFlowExpenses)
            .set({ amountClp, description, updatedAt: new Date() })
            .where(eq(cashFlowExpenses.id, id));
          return true;
        }

        await endBefore(tx, id, month);
        await tx.insert(cashFlowExpenses).values({
          amountClp,
          category: row.category,
          // Keeps its place in the list next to the other installments.
          createdAt: row.createdAt,
          createdByUserId: edit.actorUserId,
          description,
          endsMonth: row.endsMonth,
          startsMonth: firstDayOf(month),
        });
        return true;
      }),
  });
}
