import { ImageResponse } from "next/og";

import {
  couponDateLabel,
  couponDiscountLabel,
  normalizeCouponCode,
} from "@/features/coupons/coupon";
import { getCouponRepository } from "@/features/coupons/source";

export const alt = "Cupón de descuento de Vista Valle";
export const size = { height: 630, width: 1200 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

/** The preview WhatsApp and mail apps draw next to a shared coupon link. */
export default async function CouponImage({
  params,
}: Readonly<{ params: Promise<{ code: string }> }>) {
  const code = normalizeCouponCode((await params).code);
  const coupon = code ? await getCouponRepository().findByCode(code) : null;
  const value = coupon ? couponDiscountLabel(coupon) : "Vista Valle";

  return new ImageResponse(
    <div
      style={{
        alignItems: "center",
        background: "#0b0f22",
        display: "flex",
        height: "100%",
        justifyContent: "center",
        width: "100%",
      }}
    >
      <div
        style={{
          background: "#f7f0e1",
          borderRadius: 32,
          color: "#241a12",
          display: "flex",
          height: 470,
          width: 1060,
        }}
      >
        <div
          style={{
            alignItems: "center",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            width: 720,
          }}
        >
          <div style={{ display: "flex", fontSize: 40 }}>
            Vista Valle · Illapel
          </div>
          <div
            style={{
              color: "#9c4a22",
              display: "flex",
              fontSize: value.length > 6 ? 116 : 200,
            }}
          >
            {value}
          </div>
          <div style={{ display: "flex", fontSize: 38 }}>
            de descuento en tu estadía
          </div>
        </div>
        <div
          style={{
            alignItems: "center",
            borderLeft: "5px dashed #b9a98f",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            width: 340,
          }}
        >
          <div style={{ display: "flex", fontSize: 36 }}>Tu cupón</div>
          <div style={{ display: "flex", fontSize: 26, marginTop: 24 }}>
            {coupon ? `Hasta el ${couponDateLabel(coupon.expiresOn)}` : ""}
          </div>
          <div style={{ display: "flex", fontSize: 24, marginTop: 24 }}>
            Ábrelo para verlo
          </div>
        </div>
      </div>
    </div>,
    size
  );
}
