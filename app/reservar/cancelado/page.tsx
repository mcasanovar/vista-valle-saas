import type { Metadata } from "next";
import { Suspense } from "react";

import { Heading, LoadingState } from "@/presentation/atoms";
import { CancelledCheckoutController } from "@/features/payments/cancelled-checkout-controller";

export const metadata: Metadata = {
  title: "Pago cancelado",
  robots: { index: false, follow: true },
};

export default function FintocCancelledPage() {
  return (
    <main className="min-h-dvh bg-warm text-foreground">
      <div className="mx-auto max-w-content space-y-4 px-4 py-16 text-center">
        <Heading level={1}>Pago cancelado</Heading>
        <Suspense fallback={<LoadingState />}>
          <CancelledCheckoutController />
        </Suspense>
      </div>
    </main>
  );
}
