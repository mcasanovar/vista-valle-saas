import "server-only";

import { createDrizzleCashFlowExpenseRepository } from "@/infrastructure/database/cash-flow-expense-repository";
import { createProductionDatabase } from "@/infrastructure/database/client";
import { createDatabaseBoundary } from "@/infrastructure/database/server";

import {
  getCanonicalMockCashFlowExpenseRepository,
  type CashFlowExpenseRepository,
} from "./cash-flow-repository";

export function getCashFlowExpenseRepository(): CashFlowExpenseRepository {
  const boundary = createDatabaseBoundary();
  return boundary.context === "production"
    ? createDrizzleCashFlowExpenseRepository(createProductionDatabase(boundary))
    : getCanonicalMockCashFlowExpenseRepository();
}
