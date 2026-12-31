import "server-only";

import { createDrizzleCashFlowCarryoverRepository } from "@/infrastructure/database/cash-flow-carryover-repository";
import { createDrizzleCashFlowExpenseRepository } from "@/infrastructure/database/cash-flow-expense-repository";
import { createDrizzleCashFlowVatRepository } from "@/infrastructure/database/cash-flow-vat-repository";
import { createProductionDatabase } from "@/infrastructure/database/client";
import { createDatabaseBoundary } from "@/infrastructure/database/server";

import {
  getCanonicalMockCashFlowCarryoverRepository,
  type CashFlowCarryoverRepository,
} from "./cash-flow-carryover-repository";
import {
  getCanonicalMockCashFlowExpenseRepository,
  type CashFlowExpenseRepository,
} from "./cash-flow-repository";
import {
  getCanonicalMockCashFlowVatRepository,
  type CashFlowVatRepository,
} from "./cash-flow-vat-repository";

export function getCashFlowCarryoverRepository(): CashFlowCarryoverRepository {
  const boundary = createDatabaseBoundary();
  return boundary.context === "production"
    ? createDrizzleCashFlowCarryoverRepository(
        createProductionDatabase(boundary)
      )
    : getCanonicalMockCashFlowCarryoverRepository();
}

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
