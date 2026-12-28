/**
 * The online checkout this tab left for, kept so that coming back (failed
 * payment, cancel or the browser's back button) can release it.
 */
export type PendingCheckout = Readonly<{
  paymentId: string;
  /** The pre-booking query, to send the guest back to the same selection. */
  returnQuery: string;
}>;

const storageKey = "vista-valle.pending-checkout";

export function storePendingCheckout(checkout: PendingCheckout) {
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(checkout));
  } catch {
    // Without storage the hold still expires on its own.
  }
}

export function readPendingCheckout(): PendingCheckout | null {
  try {
    const value = window.sessionStorage.getItem(storageKey);
    return value ? (JSON.parse(value) as PendingCheckout) : null;
  } catch {
    return null;
  }
}

export function clearPendingCheckout() {
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch {
    // Nothing to clear.
  }
}

export async function requestCheckoutRelease(paymentId: string) {
  const response = await fetch("/api/bookings/release-checkout", {
    body: JSON.stringify({ paymentId }),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
  if (!response.ok) throw new Error("Checkout release failed");
  const body = (await response.json()) as {
    status: "in_progress" | "not_found" | "released";
  };
  return body.status;
}
