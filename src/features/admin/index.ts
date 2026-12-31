// Public API boundary for the admin capability. Exports are added as other
// features need them — see `src/features/assistant/index.ts` for the
// readiness notes this barrel is filling in.
export {
  getAdminDashboardSummary,
  resolveAdminDashboardPeriod,
  type AdminDashboardPeriod,
  type AdminDashboardSummary,
} from "./dashboard";
export type {
  CashFlowCarryover,
  CashFlowExpense,
  CashFlowReservation,
} from "./cash-flow";
export type { CashFlowCarryoverRepository } from "./cash-flow-carryover-repository";
export type { CashFlowExpenseRepository } from "./cash-flow-repository";
export type { CashFlowVatRepository } from "./cash-flow-vat-repository";
export {
  createManualReservationFromInputResolved,
  manualOrigins,
  type ManualOrigin,
  type ManualReservationInput,
  type ManualReservationInvoiceInput,
  type ManualReservationRoomSelection,
} from "./manual-reservation";
export {
  editAdminReservationDatesWithResult,
  type EditReservationDatesActionResult,
} from "./edit-reservation-dates-core";
export {
  transitionAdminReservationWithResult,
  type AdminReservationTransition,
  type TransitionAdminReservationResult,
} from "./reservation-actions-core";
export {
  markPaymentPaidWithResult,
  type MarkPaymentPaidResult,
} from "./mark-payment-paid-core";
export {
  collectPayAtPropertyWithResult,
  type CollectPayAtPropertyInput,
  type CollectPayAtPropertyResult,
} from "./pay-at-property-admin-collect-core";
