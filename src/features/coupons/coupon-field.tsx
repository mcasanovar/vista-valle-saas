"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button, Input, Label } from "@/presentation/atoms";

import {
  couponDateLabel,
  couponDiscountLabel,
  type CouponTerms,
} from "./coupon";
import {
  clearStoredCouponCode,
  readStoredCouponCode,
  storeCouponCode,
} from "./stored-coupon";

/** The booking controller posts the query string, so the code travels in it. */
function setCouponInUrl(code?: string) {
  const params = new URLSearchParams(window.location.search);
  if (code) params.set("couponCode", code);
  else params.delete("couponCode");
  window.history.replaceState(
    {},
    "",
    `${window.location.pathname}?${params.toString()}`
  );
}

export function CouponField({
  checkOut,
  coupon,
  onChange,
}: Readonly<{
  checkOut: string;
  coupon?: CouponTerms;
  onChange: (coupon?: CouponTerms) => void;
}>) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  const apply = useCallback(
    async (code: string) => {
      setValue(code);
      setPending(true);
      setError(undefined);
      try {
        const response = await fetch("/api/coupons/preview", {
          body: JSON.stringify({ checkOut, code }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        });
        const body = (await response.json()) as CouponTerms & {
          message?: string;
        };
        if (!response.ok) {
          setCouponInUrl();
          onChangeRef.current(undefined);
          setError(body.message ?? "No pudimos revisar el cupón.");
          return;
        }
        setValue(body.code);
        setCouponInUrl(body.code);
        storeCouponCode(body.code);
        onChangeRef.current(body);
      } catch {
        setError("No pudimos revisar el cupón. Inténtalo nuevamente.");
      } finally {
        setPending(false);
      }
    },
    [checkOut]
  );

  // Applies a code that arrived from the coupon page, and checks it again
  // whenever the stay changes.
  useEffect(() => {
    const code =
      new URLSearchParams(window.location.search).get("couponCode") ??
      readStoredCouponCode();
    if (!code) return;
    const timer = window.setTimeout(() => void apply(code), 0);
    return () => window.clearTimeout(timer);
  }, [apply]);

  const remove = () => {
    clearStoredCouponCode();
    setCouponInUrl();
    setValue("");
    setError(undefined);
    onChange(undefined);
  };

  return (
    <section
      aria-label="Cupón de descuento"
      className="rounded-2xl bg-card p-5 shadow-md tablet:p-6"
    >
      {coupon ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-sm">
            <span className="block font-semibold">
              Cupón {coupon.code}: {couponDiscountLabel(coupon)} de descuento
            </span>
            <span className="text-muted-foreground">
              Válido para estadías que terminen hasta el{" "}
              {couponDateLabel(coupon.expiresOn)}.
            </span>
          </p>
          <Button type="button" variant="secondary" onClick={remove}>
            Quitar cupón
          </Button>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (value.trim()) void apply(value.trim());
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <div className="min-w-0 flex-1">
            <Label htmlFor="coupon-code">¿Tienes un cupón?</Label>
            <Input
              id="coupon-code"
              name="couponCode"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder="VV-XXXX-XXXX-XXXX"
              autoCapitalize="characters"
              autoComplete="off"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "coupon-code-error" : undefined}
            />
          </div>
          <Button type="submit" variant="secondary" loading={pending}>
            Aplicar
          </Button>
          {error ? (
            <p
              id="coupon-code-error"
              role="alert"
              className="w-full text-sm text-destructive"
            >
              {error}
            </p>
          ) : null}
        </form>
      )}
    </section>
  );
}
