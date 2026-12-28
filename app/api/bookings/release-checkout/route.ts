import { releaseAbandonedPublicCheckout } from "@/features/payments/release-abandoned-checkout-service";
import { getCheckoutReleaseRequestLimiter } from "@/infrastructure/security/request-limiter";
import { captureServerException } from "@/infrastructure/observability/sentry";

const paymentIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The random payment id is only known to the browser that started it. */
export async function POST(request: Request) {
  const limit = getCheckoutReleaseRequestLimiter().consume(request);
  if (!limit.allowed) {
    return Response.json(
      { message: "Intenta nuevamente en unos minutos." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }
  try {
    const body = (await request.json()) as { paymentId?: unknown };
    const paymentId = String(body.paymentId ?? "");
    if (!paymentIdPattern.test(paymentId)) {
      return Response.json({ status: "not_found" });
    }
    return Response.json({
      status: await releaseAbandonedPublicCheckout(paymentId),
    });
  } catch (error) {
    await captureServerException("checkout.release_failed", error);
    return Response.json(
      { message: "No pudimos liberar la reserva todavía." },
      { status: 503 }
    );
  }
}
