"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  animate,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";

import {
  couponDateLabel,
  couponDiscountLabel,
  type CouponStatus,
  type CouponTerms,
} from "@/features/coupons/coupon";
import { storeCouponCode } from "@/features/coupons/stored-coupon";

import { usePublicReducedMotion } from "./motion";
import styles from "./coupon-ticket.module.css";

const stampLabels: Record<CouponStatus, string | null> = {
  available: null,
  expired: "Vencido",
  redeemed: "Usado",
  reserved: "Tomado",
};

const statusNotices: Record<CouponStatus, string | null> = {
  available: null,
  expired: "Este cupón ya venció.",
  redeemed: "Este cupón ya fue usado.",
  reserved: "Este cupón está tomado por una reserva en curso.",
};

/** Gold paper scraps thrown once when an available coupon arrives. */
const specks = Array.from({ length: 22 }, (_, index) => {
  const angle = (index / 22) * Math.PI * 2;
  const reach = 150 + (index % 4) * 45;
  return {
    rotate: (index % 2 ? 1 : -1) * (180 + index * 12),
    x: Math.round(Math.cos(angle) * reach),
    y: Math.round(Math.sin(angle) * reach),
  };
});

/** Decorative bars, stable for each code. */
function barWidths(code: string) {
  return Array.from(code.replace(/-/g, "").repeat(3), (character) => {
    return (character.charCodeAt(0) % 3) + 1;
  });
}

export function CouponTicket({
  coupon,
  recipientName,
  status,
}: Readonly<{
  coupon: CouponTerms;
  recipientName?: string;
  status: CouponStatus;
}>) {
  const reducedMotion = usePublicReducedMotion();
  const [flipped, setFlipped] = useState(false);
  const [copyMessage, setCopyMessage] = useState<string>();
  const available = status === "available";
  const discount = couponDiscountLabel(coupon);
  const expiry = couponDateLabel(coupon.expiresOn);
  const stamp = stampLabels[status];

  const pointerX = useMotionValue(0.5);
  const pointerY = useMotionValue(0.3);
  const springX = useSpring(pointerX, { damping: 18, stiffness: 140 });
  const springY = useSpring(pointerY, { damping: 18, stiffness: 140 });
  const rotateY = useTransform(springX, [0, 1], [-14, 14]);
  const rotateX = useTransform(springY, [0, 1], [10, -10]);
  const glintX = useTransform(springX, [0, 1], [0, 100]);
  const glintY = useTransform(springY, [0, 1], [0, 100]);
  const glint = useMotionTemplate`radial-gradient(circle at ${glintX}% ${glintY}%, rgb(255 255 255 / 0.95), rgb(255 214 120 / 0.55) 18%, transparent 48%)`;

  // Phones have no hover: the foil glints by itself until someone touches it.
  const idleRef = useRef<{ stop: () => void } | null>(null);
  useEffect(() => {
    if (reducedMotion) return;
    idleRef.current = animate(pointerX, [0.5, 0.85, 0.15], {
      delay: 1.4,
      duration: 6,
      ease: "easeInOut",
      repeat: Infinity,
      repeatType: "mirror",
    });
    return () => idleRef.current?.stop();
  }, [pointerX, reducedMotion]);

  const follow = (event: PointerEvent<HTMLDivElement>) => {
    if (reducedMotion) return;
    idleRef.current?.stop();
    const box = event.currentTarget.getBoundingClientRect();
    pointerX.set((event.clientX - box.left) / box.width);
    pointerY.set((event.clientY - box.top) / box.height);
  };
  const rest = () => {
    pointerX.set(0.5);
    pointerY.set(0.3);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(coupon.code);
      setCopyMessage("Código copiado.");
    } catch {
      setCopyMessage(`Anota tu código: ${coupon.code}`);
    }
  };

  return (
    <main className={styles.scene}>
      <div aria-hidden="true" className={styles.stars} />
      <h1 className={styles.title}>
        {recipientName
          ? `${recipientName}, este cupón es para ti`
          : "Un cupón para tu próxima estadía"}
      </h1>

      <motion.div
        className={styles.stage}
        initial={
          reducedMotion ? false : { opacity: 0, rotate: -9, scale: 0.8, y: -90 }
        }
        animate={{ opacity: 1, rotate: 0, scale: 1, y: 0 }}
        transition={{ damping: 13, mass: 0.9, stiffness: 110, type: "spring" }}
      >
        <motion.div
          animate={reducedMotion ? undefined : { y: [0, -9, 0] }}
          transition={{ duration: 6, ease: "easeInOut", repeat: Infinity }}
        >
          <motion.div
            className={styles.tilt}
            onPointerMove={follow}
            onPointerLeave={rest}
            onPointerCancel={rest}
            style={reducedMotion ? undefined : { rotateX, rotateY }}
          >
            {/* The buttons below do the same for keyboard users. */}
            <div
              className={`${styles.flipper} ${flipped ? styles.flipped : ""} ${available ? "" : styles.spent}`}
              onClick={() => setFlipped((current) => !current)}
            >
              <article
                aria-label={`Cupón de ${discount} de descuento`}
                className={styles.face}
                inert={flipped}
              >
                <div className={styles.main}>
                  <div className={styles.photo}>
                    <Image
                      src="/brand/panoramic-bg.png"
                      alt="Vista del valle de Illapel al atardecer"
                      fill
                      preload
                      sizes="(min-width: 48rem) 24rem, 21rem"
                    />
                    <p className={styles.brand}>Vista Valle · Illapel</p>
                  </div>
                  <div className={styles.offer}>
                    <p
                      className={`${styles.value} ${coupon.discountType === "amount" ? styles.valueLong : ""}`}
                    >
                      {discount}
                    </p>
                    <p className={styles.offerText}>
                      de descuento en tu estadía
                    </p>
                    {recipientName ? (
                      <p className={styles.recipient}>Para {recipientName}</p>
                    ) : null}
                  </div>
                </div>
                <div className={styles.stub}>
                  <p className={styles.code}>{coupon.code}</p>
                  <div aria-hidden="true" className={styles.bars}>
                    {barWidths(coupon.code).map((width, index) => (
                      <span key={index} style={{ width }} />
                    ))}
                  </div>
                  <p className={styles.expiry}>Válido hasta el {expiry}</p>
                </div>
              </article>

              <article
                aria-label="Condiciones del cupón"
                className={`${styles.face} ${styles.back}`}
                inert={!flipped}
              >
                <div className={styles.main}>
                  <div className={styles.conditions}>
                    <h2>Cómo usarlo</h2>
                    <ul>
                      <li>
                        Elige tus fechas en la web y escribe el código al
                        revisar tu reserva.
                      </li>
                      <li>Sirve una sola vez.</li>
                      <li>
                        Te recomendamos no compartir el enlace con otras
                        personas.
                      </li>
                      <li>
                        Tu estadía tiene que terminar a más tardar el {expiry}.
                      </li>
                      <li>
                        Queda tomado al reservar y se usa cuando se registra el
                        pago.
                      </li>
                      <li>
                        Si la reserva se cancela o no llegas antes de pagar,
                        vuelve a quedar disponible.
                      </li>
                    </ul>
                  </div>
                </div>
                <div className={styles.stub}>
                  <p className={styles.code}>{coupon.code}</p>
                  <p className={styles.expiry}>{discount} de descuento</p>
                </div>
              </article>
            </div>
            {reducedMotion ? null : (
              <motion.div
                aria-hidden="true"
                className={styles.sheen}
                style={{ background: glint }}
              />
            )}
            {stamp && !flipped ? (
              <p aria-hidden="true" className={styles.stamp}>
                {stamp}
              </p>
            ) : null}
          </motion.div>
        </motion.div>
        {available && !reducedMotion ? (
          <div aria-hidden="true">
            {specks.map((speck, index) => (
              <motion.span
                key={index}
                className={styles.speck}
                initial={{ opacity: 0, rotate: 0, x: 0, y: 0 }}
                animate={{
                  opacity: [0, 1, 0],
                  rotate: speck.rotate,
                  x: speck.x,
                  y: speck.y + 60,
                }}
                transition={{ delay: 0.45, duration: 1.6, ease: "easeOut" }}
              />
            ))}
          </div>
        ) : null}
      </motion.div>

      {statusNotices[status] ? (
        <p role="status" className={styles.notice}>
          {statusNotices[status]}
        </p>
      ) : null}

      {available ? (
        <p className={styles.warning}>
          Este cupón es de uso único. Te recomendamos no compartir el enlace, ya
          que otra persona podría utilizarlo antes que tú.
        </p>
      ) : null}

      <div className={styles.actions}>
        {available ? (
          <Link
            href="/disponibilidad"
            className={styles.primary}
            onClick={() => storeCouponCode(coupon.code)}
          >
            Reservar con este cupón
          </Link>
        ) : null}
        {available ? (
          <button type="button" className={styles.secondary} onClick={copy}>
            Copiar código
          </button>
        ) : null}
        <button
          type="button"
          className={styles.secondary}
          aria-pressed={flipped}
          onClick={() => setFlipped((current) => !current)}
        >
          {flipped ? "Ver el cupón" : "Ver condiciones"}
        </button>
      </div>
      <p role="status" className={styles.notice}>
        {copyMessage}
      </p>
    </main>
  );
}
