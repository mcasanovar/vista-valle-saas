import { createDatabaseBoundary } from "@/infrastructure/database/server";
import { deliverNotificationsAfterResponse } from "@/infrastructure/database/notification-delivery-trigger";
import {
  captureServerException,
  writeStructuredLog,
} from "@/infrastructure/observability/sentry";
import { getMercadoPagoOnlinePaymentProvider } from "@/features/payments/mercado-pago-provider";
import { InvalidWebhookSignatureError } from "@/features/payments/online-payment-provider";
import {
  processOnlinePaymentWebhookEvent,
  type ProcessOnlinePaymentWebhookEventParams,
} from "@/features/payments/online-payment-webhook";
import {
  getMockMercadoPagoOnlinePaymentDependencies,
  getProductionMercadoPagoOnlinePaymentDependencies,
} from "@/features/payments/mercado-pago-dependencies";

// Generous margin over the Resend calls plus their internal network retry,
// so the best-effort delivery attempt scheduled via `after()` has room to
// finish before the invocation is torn down (same reasoning as
// `app/api/company-quotations/route.ts`).
export const maxDuration = 30;

export async function POST(request: Request) {
  const rawBody = await request.text();
  const boundary = createDatabaseBoundary();
  const isProduction = boundary.context === "production";

  // Any dependency bag exposes the same client/credentials regardless of
  // context, so the provider (needed before we know which bag we'll use
  // to process the event) can be built from whichever one we construct
  // first.
  const clientDependencies = isProduction
    ? getProductionMercadoPagoOnlinePaymentDependencies()
    : getMockMercadoPagoOnlinePaymentDependencies();
  const provider = getMercadoPagoOnlinePaymentProvider(
    clientDependencies.mercadoPagoClient
  );

  let event;
  try {
    event = await provider.parseAndVerifyWebhookEvent({
      body: rawBody,
      headers: request.headers,
      url: request.url,
    });
  } catch (error) {
    if (error instanceof InvalidWebhookSignatureError) {
      return Response.json({ error: "Invalid signature" }, { status: 400 });
    }
    throw error;
  }

  if (!event) {
    // A topic or payload this handler does not act on; acknowledge so Mercado Pago does not retry.
    return Response.json({ received: true }, { status: 200 });
  }

  try {
    const result = isProduction
      ? await handleEvent(
          event,
          provider,
          getProductionMercadoPagoOnlinePaymentDependencies()
        )
      : await handleEvent(
          event,
          provider,
          getMockMercadoPagoOnlinePaymentDependencies()
        );
    if (result.outcome === "already_processed") {
      return Response.json({ received: true }, { status: 200 });
    }
    writeStructuredLog("info", "mercado_pago_webhook.processed", {
      eventId: event.id,
      eventType: event.type,
      outcome: result.outcome,
    });
    // The reservation and its intents are committed by now, so the guest
    // gets the same prompt confirmation as a pay-at-property booking
    // instead of waiting for the next sweep of the outbox cron.
    if (result.outcome === "reservation_confirmed") {
      deliverNotificationsAfterResponse(result.notificationOutboxIds);
    }
    return Response.json({ received: true }, { status: 200 });
  } catch (error) {
    await captureServerException(
      "mercado_pago_webhook.processing_failed",
      error,
      { eventId: event.id, eventType: event.type }
    );
    const dependencies = isProduction
      ? getProductionMercadoPagoOnlinePaymentDependencies()
      : getMockMercadoPagoOnlinePaymentDependencies();
    await dependencies.fintocPaymentRepository.discardWebhookEvent(
      event.id,
      "mercado_pago"
    );
    return Response.json({ error: "Webhook handler failed" }, { status: 500 });
  }
}

/**
 * Generic over `TContext` so it type-checks against either dependency bag
 * without TypeScript having to correlate a union of two full bags (see
 * `app/api/webhooks/fintoc/route.ts` for the same pattern and why).
 */
async function handleEvent<TContext>(
  event: NonNullable<
    Awaited<
      ReturnType<
        ReturnType<
          typeof getMercadoPagoOnlinePaymentProvider
        >["parseAndVerifyWebhookEvent"]
      >
    >
  >,
  provider: ReturnType<typeof getMercadoPagoOnlinePaymentProvider>,
  dependencies: Readonly<{
    fintocPaymentRepository: ProcessOnlinePaymentWebhookEventParams<TContext>["paymentRepository"];
    guestRepository: ProcessOnlinePaymentWebhookEventParams<TContext>["guestRepository"];
    holdRepository: ProcessOnlinePaymentWebhookEventParams<TContext>["holdRepository"];
    notificationOutboxWriter: ProcessOnlinePaymentWebhookEventParams<TContext>["notificationOutboxWriter"];
    reservationRepository: ProcessOnlinePaymentWebhookEventParams<TContext>["reservationRepository"];
    roomLockGateway: ProcessOnlinePaymentWebhookEventParams<TContext>["roomLockGateway"];
  }>
) {
  const { alreadyProcessed } =
    await dependencies.fintocPaymentRepository.recordWebhookEvent({
      eventType: event.type,
      occurredAt: event.occurredAt,
      payload: event.payload,
      paymentId: null,
      provider: "mercado_pago",
      providerEventId: event.id,
    });
  if (alreadyProcessed)
    return Object.freeze({ outcome: "already_processed" as const });

  return processOnlinePaymentWebhookEvent<TContext>({
    abandonCheckoutSession: provider.abandonCheckoutSession,
    event,
    guestRepository: dependencies.guestRepository,
    notificationOutboxWriter: dependencies.notificationOutboxWriter,
    paymentProvider: "mercado_pago",
    paymentRepository: dependencies.fintocPaymentRepository,
    holdRepository: dependencies.holdRepository,
    reservationRepository: dependencies.reservationRepository,
    roomLockGateway: dependencies.roomLockGateway,
  });
}
