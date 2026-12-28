import "server-only";

import type { RoomLockGateway } from "@/features/availability";
import type { HoldRepository } from "@/features/reservations";
import { createDatabaseBoundary } from "@/infrastructure/database/server";

import { getFintocClient } from "./fintoc-client";
import type { FintocPaymentRepository } from "./fintoc-payment-repository";
import { createFintocOnlinePaymentProvider } from "./fintoc-provider";
import type { MercadoPagoClient } from "./mercado-pago-client";
import {
  getMockMercadoPagoOnlinePaymentDependencies,
  getProductionMercadoPagoOnlinePaymentDependencies,
} from "./mercado-pago-dependencies";
import { createMercadoPagoOnlinePaymentProvider } from "./mercado-pago-provider";
import { releaseAbandonedCheckout } from "./release-abandoned-checkout";

/** Both providers share the hold and payment storage, so one bag serves both. */
export function releaseAbandonedPublicCheckout(paymentId: string) {
  return createDatabaseBoundary().context === "production"
    ? release(paymentId, getProductionMercadoPagoOnlinePaymentDependencies())
    : release(paymentId, getMockMercadoPagoOnlinePaymentDependencies());
}

function release<TContext>(
  paymentId: string,
  dependencies: Readonly<{
    fintocPaymentRepository: FintocPaymentRepository;
    holdRepository: HoldRepository<TContext>;
    mercadoPagoClient: MercadoPagoClient;
    roomLockGateway: RoomLockGateway<TContext>;
  }>
) {
  return releaseAbandonedCheckout<TContext>({
    abandonCheckoutSession: (provider, externalReference) =>
      (provider === "mercado_pago"
        ? createMercadoPagoOnlinePaymentProvider(dependencies.mercadoPagoClient)
        : createFintocOnlinePaymentProvider(getFintocClient())
      ).abandonCheckoutSession(externalReference),
    holdRepository: dependencies.holdRepository,
    paymentId,
    paymentRepository: dependencies.fintocPaymentRepository,
    roomLockGateway: dependencies.roomLockGateway,
  });
}
