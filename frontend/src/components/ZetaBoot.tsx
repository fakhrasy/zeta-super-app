import React from "react";

/** Layar muat bermerek Zeta (sama seperti layar boot di app/Views/zeta.php).
 *  Dipakai sebagai fallback Suspense saat modul layanan dimuat malas. */
export function ZetaBoot({ message = "Memuat Zeta…" }: { message?: string }) {
  return (
    <div className="zeta-boot" role="status" aria-live="polite">
      <h1 className="zeta-boot-lockup">
        <img src="/images/zeta-logo.png" alt="Zeta" />
        <span aria-hidden="true">eta</span>
      </h1>
      <div className="zeta-boot-bar">
        <i />
      </div>
      <p>{message}</p>
    </div>
  );
}
