"use client";

import { useEffect } from "react";

import {
  clearPendingCheckout,
  readPendingCheckout,
  requestCheckoutRelease,
} from "./pending-checkout";

/**
 * On the pre-booking page: releases the checkout this tab came back from and
 * reloads, so the room and the coupon show as free again.
 */
export function PendingCheckoutRelease() {
  useEffect(() => {
    const release = async () => {
      const pending = readPendingCheckout();
      if (!pending) return;
      try {
        const status = await requestCheckoutRelease(pending.paymentId);
        if (status === "in_progress") return;
        clearPendingCheckout();
        window.location.reload();
      } catch {
        // Retried on the next visit; the hold expires anyway.
      }
    };
    // `persisted`: the browser restored the page as it was left.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void release();
    };
    void release();
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  return null;
}
