"use server";

import { revalidatePath } from "next/cache";

import { requireAdministrator } from "@/infrastructure/auth/authorization";
import { captureServerException } from "@/infrastructure/observability/sentry";

import {
  CouponInputError,
  generateCouponCode,
  parseNewCouponInput,
} from "./coupon";
import { getCouponRepository } from "./source";

export type CreateCouponActionResult =
  | Readonly<{ code: string; ok: true }>
  | Readonly<{ message: string; ok: false }>;

export async function createCouponAction(
  data: FormData
): Promise<CreateCouponActionResult> {
  const session = await requireAdministrator();
  try {
    const input = parseNewCouponInput(Object.fromEntries(data));
    const coupon = await getCouponRepository().create({
      ...input,
      actorUserId: session.user.id,
      code: generateCouponCode(),
    });
    revalidatePath("/admin/cupones");
    return Object.freeze({ code: coupon.code, ok: true as const });
  } catch (error) {
    if (error instanceof CouponInputError)
      return Object.freeze({ message: error.message, ok: false as const });
    await captureServerException("coupon.creation_failed", error);
    return Object.freeze({
      message: "No pudimos crear el cupón. Inténtalo nuevamente.",
      ok: false as const,
    });
  }
}
