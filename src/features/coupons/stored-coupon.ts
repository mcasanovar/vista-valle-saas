/**
 * Carries a code from the coupon page to the pre-booking, across the
 * availability search. Browser storage may be blocked; the guest can then
 * type the code by hand.
 */
const storageKey = "vv-coupon";

export function readStoredCouponCode() {
  try {
    return window.localStorage.getItem(storageKey) ?? undefined;
  } catch {
    return undefined;
  }
}

export function storeCouponCode(code: string) {
  try {
    window.localStorage.setItem(storageKey, code);
  } catch {}
}

export function clearStoredCouponCode() {
  try {
    window.localStorage.removeItem(storageKey);
  } catch {}
}
