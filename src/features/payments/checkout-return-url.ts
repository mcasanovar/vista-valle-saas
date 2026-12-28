/**
 * Where the payment provider sends the guest back. A preview deployment keeps
 * them on itself, so the branch under review is the one that handles it.
 */
export function checkoutReturnBaseUrl(siteUrl: string) {
  return process.env.VERCEL_ENV === "preview" && process.env.VERCEL_BRANCH_URL
    ? `https://${process.env.VERCEL_BRANCH_URL}`
    : siteUrl;
}
