import "server-only";

import { createDrizzleCashFlowExpenseRepository } from "@/infrastructure/database/cash-flow-expense-repository";
import { createDrizzleCashFlowVatRepository } from "@/infrastructure/database/cash-flow-vat-repository";
import { createProductionDatabase } from "@/infrastructure/database/client";
import { createDatabaseBoundary } from "@/infrastructure/database/server";

import {
  getCanonicalMockCashFlowExpenseRepository,
  type CashFlowExpenseRepository,
} from "./cash-flow-repository";
import {
  getCanonicalMockCashFlowVatRepository,
  type CashFlowVatRepository,
} from "./cash-flow-vat-repository";

export function getCashFlowExpenseRepository(): CashFlowExpenseRepository {
  const boundary = createDatabaseBoundary();
  return boundary.context === "production"
    ? createDrizzleCashFlowExpenseRepository(createProductionDatabase(boundary))
    : getCanonicalMockCashFlowExpenseRepository();
}

export function getCashFlowVatRepository(): CashFlowVatRepository {
  const boundary = createDatabaseBoundary();
  return boundary.context === "production"
    ? createDrizzleCashFlowVatRepository(createProductionDatabase(boundary))
    : getCanonicalMockCashFlowVatRepository();
}
