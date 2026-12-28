import {
  releaseFailedPayNowHold,
  type HoldRepository,
} from "@/features/reservations";
import type { RoomLockGateway } from "@/features/availability";

import type { FintocPaymentRepository } from "./fintoc-payment-repository";

export type ReleaseCheckoutResult = "in_progress" | "not_found" | "released";

/**
 * Frees the room and the coupon of an online checkout the guest walked away
 * from. Nothing is released while money is paid or may still arrive; a guest
 * who never comes back is covered by the hold's own expiry.
 */
export async function releaseAbandonedCheckout<TContext>(
  params: Readonly<{
    abandonCheckoutSession: (
      provider: string,
      externalReference: string
    ) => Promise<boolean>;
    holdRepository: HoldRepository<TContext>;
    paymentId: string;
    paymentRepository: FintocPaymentRepository;
    roomLockGateway: RoomLockGateway<TContext>;
  }>
): Promise<ReleaseCheckoutResult> {
  const { holdRepository, paymentRepository, roomLockGateway } = params;
  const payment = await paymentRepository.getPaymentById(params.paymentId);
  if (!payment) return "not_found";
  // Already failed: the hold is still let go below, in case that step did not
  // finish the first time.
  const failed =
    payment.status === "rejected" || payment.status === "cancelled";
  if (!failed) {
    if (payment.status !== "pending") return "in_progress";
    const abandoned = await params.abandonCheckoutSession(
      payment.provider,
      payment.externalReference
    );
    if (!abandoned) return "in_progress";
  }

  const hold = payment.holdId
    ? await holdRepository.getHoldById(payment.holdId)
    : null;
  if (!failed) await paymentRepository.markFailed(payment, "cancelled");
  if (hold) {
    await releaseFailedPayNowHold({ hold, holdRepository, roomLockGateway });
  }
  return "released";
}
