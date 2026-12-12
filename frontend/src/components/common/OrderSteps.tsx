import React from "react";
import { Check } from "lucide-react";

// Penanda langkah alur pemesanan: pembeli selalu tahu sedang di langkah mana.
// Dipakai di keranjang (1), checkout (2), pembayaran (3), dan selesai (4).
// `steps` bisa diganti untuk alur lain (mis. ride/food: Perjalanan, Pembayaran, Selesai).
export function OrderSteps({
  current,
  steps = ["Keranjang", "Checkout", "Pembayaran", "Selesai"],
}: {
  current: number;
  steps?: string[];
}) {
  return (
    <nav
      aria-label="Langkah pemesanan"
      className="z-order-steps"
    >
      <ol>
        {steps.map((label, i) => {
          const state =
            i < current ? "done" : i === current ? "current" : "next";
          return (
            <li
              key={label}
              data-state={state}
              aria-current={state === "current" ? "step" : undefined}
            >
              <span className="z-order-steps-dot" aria-hidden="true">
                {state === "done" ? <Check size={13} strokeWidth={3.5} /> : i + 1}
              </span>
              <span className="z-order-steps-label">{label}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
