/**
 * OrderDetailDrawer — detail pesanan sekali klik (dipakai semua layar
 * admin yang menampilkan pesanan). Isi: item, pembeli, merchant, driver,
 * pembayaran + payout, riwayat status, transaksi dompet, review +
 * balasan, dan aksi cepat admin (maju status, tugaskan driver,
 * batalkan dengan alasan). Data selalu dibaca dari context supaya
 * tetap segar setelah patch.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { useToast } from "../../../components/dashboard/Toast";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import {
  formatRupiah,
  formatAngka,
  formatTanggalJam,
} from "../../format";
import {
  daftar,
  itemPesanan,
  labelLayanan,
  namaAkun,
  namaTokoOrder,
  patchAdmin,
  statusBerikutnya,
  LABEL_STATUS,
} from "./helpers";
import type { ZetaRecord } from "../../types";

function Baris({ label, isi }: { label: string; isi: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-sm">
      <span className="shrink-0 text-[var(--dash-label)]">{label}</span>
      <span className="text-right font-medium text-[#1A1A1A]">{isi}</span>
    </div>
  );
}

export const OrderDetailDrawer: React.FC<{
  orderId: string | null;
  onClose: () => void;
}> = ({ orderId, onClose }) => {
  const { data, accounts, refresh, setSnapshot } = useDashboard();
  const toast = useToast();
  const [memproses, setMemproses] = useState(false);
  const [tampilBatal, setTampilBatal] = useState(false);
  const [alasanBatal, setAlasanBatal] = useState("");
  const [driverPilih, setDriverPilih] = useState("");
  const [balasan, setBalasan] = useState("");

  const order = useMemo(
    () => daftar(data, "zeta-orders-v2").find((o) => o.id === orderId),
    [data, orderId],
  );

  const tx = useMemo(
    () =>
      order
        ? daftar(data, "zeta-wallet-tx-v2").filter((t) => t.orderId === order.id)
        : [],
    [data, order],
  );

  const roster = useMemo(() => daftar(data, "zeta-drivers-v2"), [data]);

  const driverTersedia = useMemo(() => {
    const sibuk = new Set(
      daftar(data, "zeta-orders-v2")
        .filter((o) => o.driverId && !["completed", "cancelled"].includes(o.status))
        .map((o) => String(o.driverId)),
    );
    return roster.filter(
      (d) => d.isVerified === true && d.isOnline === true && !sibuk.has(String(d.id)),
    );
  }, [data, roster]);

  const percakapan = useMemo(() => {
    if (!order) return null;
    const pemilikToko = accounts.find((a) => a.storeId === (order.storeIds?.[0] as string | undefined));
    return (
      daftar(data, "zeta-conversations-v2").find((c) => {
        const m = (c.members as string[] | undefined) ?? [];
        return (
          m.includes(order.customerId) &&
          (m.includes(order.driverId) || (pemilikToko && m.includes(pemilikToko.id)))
        );
      }) ?? null
    );
  }, [data, order, accounts]);

  if (!order) {
    return (
      <DetailDrawer open={orderId !== null} onClose={onClose} title="Detail pesanan">
        <EmptyState
          title="Pesanan tidak ditemukan"
          message="Pesanan mungkin sudah berubah — tutup lalu buka lagi dari daftar."
        />
      </DetailDrawer>
    );
  }

  const o: ZetaRecord = order;
  const items = itemPesanan(o);
  const berikut = statusBerikutnya(o);
  const bisaTugaskan =
    !o.driverId && (TRANSISI_DRIVER.includes(o.status as string) ?? false) && berikut.includes("driver_assigned");
  const history = (o.statusHistory as Array<{ status: string; at: string }> | undefined) ?? [];
  const events = (o.events as Array<{ at: string; actor: string; action: string }> | undefined) ?? [];

  async function ubahStatus(statusBaru: string, tambahan: Record<string, unknown> = {}) {
    setMemproses(true);
    const ok = await patchAdmin(
      [
        {
          key: "zeta-orders-v2",
          id: String(o.id),
          before: o,
          after: { ...o, status: statusBaru, ...tambahan },
        },
      ],
      { setSnapshot, refresh },
      toast,
      `Pesanan ${o.code ?? o.id} diubah ke “${LABEL_STATUS[statusBaru] ?? statusBaru}”.`,
    );
    setMemproses(false);
    if (ok) setTampilBatal(false);
  }

  async function tugaskanDriver() {
    const d = roster.find((r) => String(r.id) === driverPilih);
    if (!d) {
      toast.error("Pilih driver dulu.");
      return;
    }
    setMemproses(true);
    await patchAdmin(
      [
        {
          key: "zeta-orders-v2",
          id: String(o.id),
          before: o,
          after: {
            ...o,
            driverId: d.id,
            driverName: d.name,
            driverVehicle: `${d.vehicleModel ?? ""} (${d.vehiclePlate ?? ""})`.trim(),
            status: "driver_assigned",
          },
        },
      ],
      { setSnapshot, refresh },
      toast,
      `Driver ${d.name} ditugaskan ke pesanan ${o.code ?? o.id}.`,
    );
    setMemproses(false);
  }

  async function kirimBalasan() {
    const teks = balasan.trim();
    if (teks.length < 1 || teks.length > 500) {
      toast.error("Balasan ulasan 1–500 karakter.");
      return;
    }
    setMemproses(true);
    await patchAdmin(
      [
        {
          key: "zeta-orders-v2",
          id: String(o.id),
          before: o,
          after: {
            ...o,
            review: {
              ...(o.review as ZetaRecord),
              reply: { text: teks, by: "Admin ZETA", at: new Date().toISOString() },
            },
          },
        },
      ],
      { setSnapshot, refresh },
      toast,
      "Balasan ulasan terkirim.",
    );
    setMemproses(false);
    setBalasan("");
  }

  return (
    <DetailDrawer
      open={orderId !== null}
      onClose={onClose}
      title={`Pesanan ${o.code ?? o.id}`}
      subtitle={`${labelLayanan(o.type)} · ${formatTanggalJam(o.createdAt)}`}
      actions={
        <StatusBadge status={String(o.status ?? "pending")} />
      }
    >
      <div className="space-y-5">
        <section>
          <h3 className="text-sm font-semibold text-[#1A1A1A]">Item</h3>
          {items.length === 0 ? (
            <p className="mt-1 text-sm text-[var(--dash-label)]">
              {o.title ?? "Pesanan layanan (tanpa item barang)."}
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB]">
              {items.map((it, i) => (
                <li key={`${it.productId}-${i}`} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    {it.name}
                    <span className="block text-xs text-[var(--dash-label)]">
                      {formatAngka(it.quantity)} × {formatRupiah(it.price)}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold">{formatRupiah(it.price * it.quantity)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h3 className="text-sm font-semibold text-[#1A1A1A]">Pihak terkait</h3>
          <div className="mt-1 divide-y divide-[#E5E7EB]">
            <Baris label="Pembeli" isi={`${namaAkun(accounts, o.customerId)}${o.customerPhone ? ` · ${o.customerPhone}` : ""}`} />
            <Baris label="Merchant" isi={namaTokoOrder(accounts, o)} />
            <Baris
              label="Driver"
              isi={o.driverId ? `${namaAkun(accounts, o.driverId)}${o.driverVehicle ? ` · ${o.driverVehicle}` : ""}` : "Belum ditugaskan"}
            />
            {o.distanceKm ? <Baris label="Jarak" isi={`${Number(o.distanceKm).toFixed(1)} km`} /> : null}
          </div>
        </section>

        <section>
          <h3 className="text-sm font-semibold text-[#1A1A1A]">Pembayaran & payout</h3>
          <div className="mt-1 divide-y divide-[#E5E7EB]">
            <Baris label="Subtotal" isi={formatRupiah(Number(o.subtotal) || 0)} />
            {Number(o.discount) > 0 ? <Baris label="Diskon" isi={`-${formatRupiah(Number(o.discount))}`} /> : null}
            {Number(o.tip) > 0 ? <Baris label="Tip driver" isi={formatRupiah(Number(o.tip))} /> : null}
            <Baris label="Total bayar" isi={formatRupiah(Number(o.fare) || 0)} />
            <Baris label="Status bayar" isi={<StatusBadge status={String(o.paymentState ?? "pending")} />} />
            <Baris label="Escrow" isi={<StatusBadge status={String(o.escrowState ?? "none")} />} />
            <Baris
              label="Payout merchant"
              isi={
                o.payoutMerchantCredited
                  ? `${formatRupiah(Number(o.payoutMerchantAmount) || 0)}${o.payoutMerchantReversed ? " (dibalik)" : ""}`
                  : "Belum dikredit"
              }
            />
            <Baris
              label="Payout driver"
              isi={
                o.payoutDriverCredited
                  ? `${formatRupiah(Number(o.payoutDriverAmount) || 0)}${o.payoutDriverReversed ? " (dibalik)" : ""}`
                  : "Belum dikredit"
              }
            />
            {o.cashbackEarned ? <Baris label="Cashback" isi={`${formatAngka(Number(o.cashbackEarned))} koin`} /> : null}
            {o.cancelReason ? <Baris label="Alasan batal" isi={String(o.cancelReason)} /> : null}
            {o.rejectReason ? <Baris label="Alasan penolakan" isi={String(o.rejectReason)} /> : null}
          </div>
        </section>

        <section>
          <h3 className="text-sm font-semibold text-[#1A1A1A]">Riwayat status</h3>
          {history.length === 0 && events.length === 0 ? (
            <p className="mt-1 text-sm text-[var(--dash-label)]">Belum ada riwayat tercatat.</p>
          ) : (
            <ol className="mt-2 space-y-2">
              {(history.length > 0 ? history : events.map((e) => ({ status: e.action, at: e.at }))).map((h, i) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--dash-accent)]" aria-hidden="true" />
                  <span>
                    <span className="font-medium">{LABEL_STATUS[h.status] ?? h.status}</span>
                    <span className="block text-xs text-[var(--dash-label)]">{formatTanggalJam(h.at)}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section>
          <h3 className="text-sm font-semibold text-[#1A1A1A]">Transaksi dompet pesanan ini</h3>
          {tx.length === 0 ? (
            <p className="mt-1 text-sm text-[var(--dash-label)]">Belum ada transaksi dompet untuk pesanan ini.</p>
          ) : (
            <ul className="mt-2 divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB]">
              {tx.map((t) => (
                <li key={String(t.id)} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span>
                    {String(t.kind)}
                    <span className="block text-xs text-[var(--dash-label)]">{formatTanggalJam(t.createdAt)}</span>
                  </span>
                  <span className={`font-semibold ${Number(t.amount) < 0 ? "text-[#DC2626]" : ""}`}>
                    {formatRupiah(Number(t.amount) || 0)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {o.review ? (
          <section>
            <h3 className="text-sm font-semibold text-[#1A1A1A]">Ulasan</h3>
            <div className="mt-2 rounded-xl border border-[#E5E7EB] p-3 text-sm">
              <p>
                <span className="font-semibold">{"★".repeat(Number((o.review as ZetaRecord).rating) || 0)}</span>
                <span className="text-[var(--dash-label)]"> ({Number((o.review as ZetaRecord).rating) || 0}/5)</span>
              </p>
              {(o.review as ZetaRecord).comment ? <p className="mt-1">{String((o.review as ZetaRecord).comment)}</p> : null}
              {(o.review as ZetaRecord).reply ? (
                <p className="mt-2 rounded-lg bg-[var(--dash-page)] p-2 text-sm">
                  <span className="font-semibold">Balasan: </span>
                  {String(((o.review as ZetaRecord).reply as ZetaRecord).text ?? "")}
                </p>
              ) : (
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={balasan}
                    onChange={(e) => setBalasan(e.target.value)}
                    placeholder="Tulis balasan ulasan (maks 500 karakter)…"
                    maxLength={500}
                    className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    disabled={memproses}
                    onClick={() => void kirimBalasan()}
                    className="shrink-0 rounded-lg bg-[var(--dash-accent)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    Balas
                  </button>
                </div>
              )}
            </div>
          </section>
        ) : null}

        {percakapan ? (
          <section>
            <h3 className="text-sm font-semibold text-[#1A1A1A]">Chat terkait</h3>
            <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto rounded-xl border border-[#E5E7EB] p-3 text-sm">
              {((percakapan.messages as Array<{ sender: string; text?: string; image?: string }> | undefined) ?? []).map((m, i) => (
                <li key={i} className="rounded-lg bg-[var(--dash-page)] px-3 py-2">
                  <span className="font-semibold">{namaAkun(accounts, m.sender)}: </span>
                  {m.text ?? (m.image ? "Foto" : "")}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {o.status !== "completed" && o.status !== "cancelled" ? (
          <section className="rounded-xl border border-[#E5E7EB] p-4">
            <h3 className="text-sm font-semibold text-[#1A1A1A]">Aksi cepat admin</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {berikut.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={memproses}
                  onClick={() => void ubahStatus(s)}
                  className="rounded-lg bg-[var(--dash-accent)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {LABEL_STATUS[s] ?? s}
                </button>
              ))}
              <button
                type="button"
                disabled={memproses}
                onClick={() => setTampilBatal((v) => !v)}
                className="rounded-lg bg-[#DC2626] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Batalkan pesanan
              </button>
            </div>
            {bisaTugaskan ? (
              <div className="mt-3 flex gap-2">
                <select
                  value={driverPilih}
                  onChange={(e) => setDriverPilih(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
                  aria-label="Pilih driver"
                >
                  <option value="">Pilih driver yang online…</option>
                  {driverTersedia.map((d) => (
                    <option key={String(d.id)} value={String(d.id)}>
                      {String(d.name)} · {String(d.vehicleModel ?? "")} ({String(d.vehiclePlate ?? "")})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={memproses || !driverPilih}
                  onClick={() => void tugaskanDriver()}
                  className="shrink-0 rounded-lg bg-[var(--dash-accent)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Tugaskan
                </button>
              </div>
            ) : null}
            {tampilBatal ? (
              <div className="mt-3 space-y-2">
                <textarea
                  value={alasanBatal}
                  onChange={(e) => setAlasanBatal(e.target.value)}
                  placeholder="Alasan pembatalan (maks 500 karakter)…"
                  maxLength={500}
                  rows={2}
                  className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  disabled={memproses}
                  onClick={() => void ubahStatus("cancelled", { rejectReason: alasanBatal.trim() })}
                  className="rounded-lg bg-[#DC2626] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Ya, batalkan & refund bila sudah dibayar
                </button>
                <p className="text-xs text-[var(--dash-label)]">
                  Pembatalan pesanan berbayar membalik payout merchant/driver lalu
                  merefund ke ZetaPay pembeli — semua dihitung server.
                </p>
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
    </DetailDrawer>
  );
};

/** Status yang boleh menerima penugasan driver langsung. */
const TRANSISI_DRIVER = ["pending", "food_ready", "packed"];
