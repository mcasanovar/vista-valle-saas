import "server-only";

import { requireAdministrator } from "@/infrastructure/auth/authorization";
import { captureServerException } from "@/infrastructure/observability/sentry";

import type { CashFlowReservation } from "./cash-flow";
import { getCashFlowCarryoverRepository } from "./cash-flow-source";

/** The month's valid reservations; `null` when they could not be read. */
export async function getCashFlowReservations(
  month: string
): Promise<readonly CashFlowReservation[] | null> {
  await requireAdministrator();
  try {
    return await getCashFlowCarryoverRepository().listReservations(month);
  } catch (error) {
    await captureServerException("cash_flow.reservations_load_failed", error);
    return null;
  }
}
