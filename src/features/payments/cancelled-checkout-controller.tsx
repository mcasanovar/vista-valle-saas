"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

import { Feedback } from "@/presentation/atoms";

import {
  clearPendingCheckout,
  readPendingCheckout,
  requestCheckoutRelease,
} from "./pending-checkout";

type State = "error" | "in_progress" | "releasing" | "released";

const messages: Record<State, Readonly<{ title: string; text: string }>> = {
  releasing: {
    title: "No completaste el pago en línea",
    text: "Estamos liberando tu habitación…",
  },
  released: {
    title: "No completaste el pago en línea",
    text: "No se hizo la reserva. Liberamos tu habitación y tu cupón, así que puedes intentarlo nuevamente.",
  },
  in_progress: {
    title: "Tu pago todavía se está procesando",
    text: "No vuelvas a pagar: te confirmaremos la reserva por correo cuando el pago termine.",
  },
  error: {
    title: "No completaste el pago en línea",
    text: "Tu habitación y tu cupón se liberan solos en unos minutos. Después puedes intentarlo nuevamente.",
  },
};

export function CancelledCheckoutController() {
  const searchParams = useSearchParams();
  const paymentId = searchParams?.get("payment");
  const [state, setState] = useState<State>("releasing");
  const [returnQuery, setReturnQuery] = useState<string>();
  const visibleState: State = paymentId ? state : "error";

  useEffect(() => {
    if (!paymentId) return;
    let cancelled = false;
    const release = async () => {
      const pending = readPendingCheckout();
      try {
        const status = await requestCheckoutRelease(paymentId);
        if (cancelled) return;
        if (pending && pending.paymentId === paymentId) {
          setReturnQuery(pending.returnQuery);
          if (status !== "in_progress") clearPendingCheckout();
        }
        setState(status === "in_progress" ? "in_progress" : "released");
      } catch {
        if (!cancelled) setState("error");
      }
    };
    void release();
    return () => {
      cancelled = true;
    };
  }, [paymentId]);

  const { title, text } = messages[visibleState];
  return (
    <>
      <Feedback variant="warning" title={title}>
        {text}
      </Feedback>
      <Link
        href={returnQuery ? `/pre-reserva?${returnQuery}` : "/disponibilidad"}
        className="inline-block font-sans text-body text-primary underline-offset-4 hover:underline"
      >
        {returnQuery ? "Volver a tu reserva" : "Ver disponibilidad"}
      </Link>
    </>
  );
}
