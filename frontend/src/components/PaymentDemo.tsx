import React, { useState, useEffect } from "react";
import QRCode from "qrcode";
import { Check } from "lucide-react";
import { useDialogFocus } from "../utils/useDialogFocus";
import { OrderSteps } from "./common/OrderSteps";
import { UserProfile, UnifiedOrder } from "../types";
import { Voucher, voucherDiscount } from "../utils/operations";
import { formatRupiah as rp } from "../utils/pricing";

export function PaymentDemo({
  order,
  user,
  vouchers,
  onDone,
  onClose,
  onViewOrders,
}: {
  order: UnifiedOrder;
  user: UserProfile;
  vouchers: Voucher[];
  onDone: (method: UnifiedOrder["paymentMethod"], voucher?: Voucher) => Promise<boolean>;
  onClose: () => void;
  onViewOrders?: () => void;
}) {
  useDialogFocus(true, onClose, "Pembayaran");
  const [method, setMethod] = useState<UnifiedOrder["paymentMethod"]>(
    order.paymentMethod || "qris",
  );
  const [voucherId, setVoucherId] = useState(order.voucherId || "");
  const [stage, setStage] = useState<"choose" | "pay" | "success">(
    order.paymentMethod ? "pay" : "choose",
  );
  const [qr, setQr] = useState("");
  const [paymentError, setPaymentError] = useState("");
  useEffect(() => {
    QRCode.toDataURL("ZETA-" + order.code, {
      width: 220,
      margin: 2,
    }).then(setQr);
  }, [order.code]);
  const eligible = vouchers.filter(
    (v) =>
      voucherDiscount(
        v,
        order.customerId || user.id,
        order.storeIds || [],
        order.fare,
      ) > 0,
  );
  const voucher = eligible.find((v) => v.id === voucherId);
  const discount = voucher
    ? voucherDiscount(
        voucher,
        order.customerId || user.id,
        order.storeIds || [],
        order.fare,
      )
    : 0;
  return (
    <div className="ops-overlay">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Pembayaran"
        className="ops-payment ops"
      >
        <button
          className="ops-close min-h-[44px] min-w-[44px]"
          onClick={onClose}
          aria-label="Tutup pembayaran"
        >
          ×
        </button>
        {paymentError && <p role="alert">{paymentError}</p>}
        {stage === "success" ? (
          <>
            <OrderSteps current={3} />
            <div className="ops-success"><Check size={42} strokeWidth={3} aria-hidden="true" /></div>
            <h2>Pembayaran Berhasil</h2>
            <p role="status">
              Pembayaran untuk {order.code} berhasil dicatat.
            </p>
            <button className="min-h-[44px]" onClick={onViewOrders ?? onClose}>Lihat pesanan</button>
          </>
        ) : (
          <>
            <OrderSteps current={2} />
            <h2>
              {stage === "choose"
                ? "Selesaikan pesanan"
                : method === "qris"
                  ? "QRIS"
                  : method === "transfer"
                    ? "Transfer Bank"
                    : "Konfirmasi pembayaran"}
            </h2>
            <dl className="ops-summary">
              <div>
                <dt>Nomor pesanan</dt>
                <dd>{order.code}</dd>
              </div>
              <div>
                <dt>Pesanan</dt>
                {/* R2: judul lama "ZetaMarket: …" (label internal) tidak ditampilkan. */}
                <dd>{(order.title || "Pesanan").replace(/^ZetaMarket:\s*/, "")}</dd>
              </div>
              {discount > 0 && (
                <div>
                  <dt>Diskon voucher</dt>
                  <dd className="ops-summary-discount">-{rp(discount)}</dd>
                </div>
              )}
              <div className="ops-summary-total">
                <dt>Total yang dibayar</dt>
                <dd>{rp(order.fare - discount)}</dd>
              </div>
            </dl>
            {stage === "choose" ? (
              <>
                <label>
                  Metode pembayaran
                  <select
                    value={method}
                    onChange={(e) =>
                      setMethod(e.target.value as UnifiedOrder["paymentMethod"])
                    }
                  >
                    <option value="qris">QRIS</option>
                    <option value="transfer">Transfer Bank</option>
                    <option value="cod">Bayar di tempat (COD)</option>
                    <option value="zetapay">ZetaPay</option>
                  </select>
                </label>
                <label>
                  Voucher tersimpan
                  <select
                    value={voucherId}
                    onChange={(e) => setVoucherId(e.target.value)}
                  >
                    <option value="">Tanpa voucher</option>
                    {eligible.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.code} · {rp(v.amount)}
                      </option>
                    ))}
                  </select>
                </label>
                <p>
                  Voucher muncul jika memenuhi minimum, toko, dan masa berlaku.
                </p>
                <button className="min-h-[44px]" onClick={() => setStage("pay")}>Lanjut</button>
              </>
            ) : (
              <>
                {method === "qris" && (
                  <>
                    <img
                      className="ops-qr"
                      src={qr}
                      alt="Kode QR pembayaran Zeta"
                    />
                    <p>
                      Pindai kode QR ini dengan aplikasi pembayaran Anda,
                      lalu klik Selesaikan pembayaran.
                    </p>
                  </>
                )}
                {method === "transfer" && (
                  <div className="ops-card">
                    <strong>Bank Zeta</strong>
                    <p>Virtual Account</p>
                    <strong className="z-virtual-account">
                      9900{" "}
                      {order.code
                        .replace(/\D/g, "")
                        .padEnd(12, "0")
                        .slice(0, 12)}
                    </strong>
                    <p>Referensi: {order.code}</p>
                    <p>
                      Setelah transfer, klik Selesaikan pembayaran untuk
                      menyelesaikan pembayaran.
                    </p>
                  </div>
                )}
                {method === "cod" && (
                  <p>Pembayaran dilakukan saat pesanan diterima.</p>
                )}
                {method === "zetapay" && (
                  <p>
                    Pembayaran memakai saldo ZetaPay Anda.
                  </p>
                )}
                <div className="ops-actions [&>button]:min-h-[44px]">
                  <button className="ops-button-ghost" onClick={onClose}>Bayar nanti</button>
                  <button
                    className="ops-button-primary min-h-[44px]"
                    onClick={async () => {
                      if (!(await onDone(method, voucher))) {
                        setPaymentError(
                          "Pembayaran tidak dapat diproses. Periksa status pesanan.",
                        );
                        return;
                      }
                      if (method === "cod") onClose();
                      else setStage("success");
                    }}
                  >
                    {method === "cod"
                      ? "Konfirmasi COD"
                      : "Selesaikan pembayaran"}
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
