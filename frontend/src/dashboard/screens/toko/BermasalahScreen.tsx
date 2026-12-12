/**
 * Pesanan bermasalah & komplain — Fase 1 (ringkasnya juga dipakai Fase 3).
 * Satu layar: pesanan sudah bayar tapi macet (melewati SLA), retur yang
 * masuk (keputusan merchant: setujui/tolak + catatan), laporan masalah
 * pengiriman, dan ulasan bintang rendah yang belum dibalas.
 */
import React, { useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { ConfirmDialog } from "../../../components/dashboard/ConfirmDialog";
import { useToast } from "../../../components/dashboard/Toast";
import { formatRupiah, formatTanggalJam } from "../../format";
import { labelStatusToko } from "../../../utils/orderLabels";
import { patchSatu, settingNumber, umurMenit, useToko } from "./helpers";
import { OrderDetailDrawer } from "./OrderDetail";
import type { ZetaRecord } from "../../types";

const LABEL_MASALAH: Record<string, string> = {
  alamat_salah: "Alamat salah",
  penerima_tidak_ada: "Penerima tidak ada",
  barang_rusak: "Barang rusak",
  kendaraan_mogok: "Kendaraan mogok",
  cuaca: "Cuaca",
  lainnya: "Lainnya",
};

export const BermasalahScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [detailOrder, setDetailOrder] = useState<ZetaRecord | null>(null);
  const [returAktif, setReturAktif] = useState<ZetaRecord | null>(null);
  const [keputusan, setKeputusan] = useState<"approved" | "rejected">("approved");
  const [catatan, setCatatan] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const slaSiap = settingNumber(toko.settings, "slaPrepareMinutes", 30);
  const slaAntar = settingNumber(toko.settings, "slaDeliverMinutes", 60);

  const macet = useMemo(
    () =>
      toko.orders.filter((o) => {
        if (o.paymentState !== "paid") return false;
        const umur = umurMenit(o);
        if (umur === null) return false;
        if (["pending", "kitchen_preparing", "seller_confirmed"].includes(String(o.status))) {
          return umur > slaSiap;
        }
        if (["driver_assigned", "driver_arrived", "in_transit"].includes(String(o.status))) {
          return umur > slaAntar;
        }
        return false;
      }),
    [toko.orders, slaSiap, slaAntar],
  );

  const returTerbuka = useMemo(
    () => toko.returns.filter((r) => r.status === "open"),
    [toko.returns],
  );
  const ulasanRendah = useMemo(
    () =>
      toko.orders.filter(
        (o) => o.review && Number(o.review.rating ?? 5) <= 2 && !o.review.reply,
      ),
    [toko.orders],
  );
  const masalahTerbuka = useMemo(
    () => toko.issues.filter((i) => i.status === "open" || i.status === "in_progress"),
    [toko.issues],
  );

  const putuskanRetur = async () => {
    if (!returAktif) return;
    if (catatan.trim().length < 3) {
      toast.error("Catatan keputusan minimal 3 karakter.");
      return;
    }
    setSibuk(true);
    const ok = await patchSatu(
      toko,
      "zeta-returns-v2",
      returAktif,
      { ...returAktif, status: keputusan, decisionNote: catatan.trim() },
      keputusan === "approved"
        ? "Retur disetujui — refund diproses server."
        : "Retur ditolak.",
      toast,
    );
    setSibuk(false);
    if (ok) {
      setReturAktif(null);
      setCatatan("");
    }
  };

  const orderDariRetur = (r: ZetaRecord) =>
    toko.orders.find((o) => String(o.id) === String(r.orderId));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Pesanan macet", nilai: macet.length },
          { label: "Retur terbuka", nilai: returTerbuka.length },
          { label: "Laporan pengiriman", nilai: masalahTerbuka.length },
          { label: "Ulasan rendah belum dibalas", nilai: ulasanRendah.length },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <p className="text-sm text-[var(--dash-label)]">{k.label}</p>
            <p className={`mt-1 text-3xl font-bold ${k.nilai > 0 ? "text-[#DC2626]" : "text-[#1A1A1A]"}`}>
              {k.nilai}
            </p>
          </div>
        ))}
      </div>

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">
          Pesanan sudah bayar tapi macet (melewati SLA {slaSiap}/{slaAntar} menit)
        </h3>
        <DataTable
          columns={[
            { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
            { key: "customerName", label: "Pembeli", render: (r) => String(r.customerName ?? toko.namaAkun(r.customerId) ?? "—") },
            { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status ?? "pending")} label={labelStatusToko(String(r.status ?? "pending"), String(r.paymentState ?? "pending"))} /> },
            {
              key: "createdAt",
              label: "Masuk",
              render: (r) => `${formatTanggalJam(r.createdAt)} (${umurMenit(r) ?? "?"} mnt lalu)`,
            },
            { key: "fare", label: "Total", align: "right", render: (r) => formatRupiah(Number(r.fare ?? r.subtotal ?? 0)) },
          ]}
          rows={macet as Array<ZetaRecord & { id: string }>}
          searchFields={["code", "customerName"]}
          onSelect={(r) => setDetailOrder(r)}
          emptyTitle="Tidak ada pesanan macet"
          emptyMessage="Pesanan yang melewati batas SLA akan muncul di sini."
        />
      </section>

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">Retur yang masuk</h3>
        {returTerbuka.length === 0 ? (
          <EmptyState title="Tidak ada retur terbuka" message="Pengajuan retur pembeli akan muncul di sini untuk diputuskan." />
        ) : (
          <ul className="space-y-3">
            {returTerbuka.map((r) => {
              const o = orderDariRetur(r);
              return (
                <li key={String(r.id)} className="rounded-xl border border-[#E5E7EB] bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1A1A1A]">
                        Retur {o ? String(o.code ?? o.id) : String(r.orderId ?? "")} ·{" "}
                        {formatRupiah(Number(r.refundAmount ?? o?.fare ?? 0))}
                      </p>
                      <p className="mt-1 text-sm text-[var(--dash-label)]">
                        {String(r.reason ?? "")} — {String(r.description ?? "")}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--dash-label)]">
                        Pembeli: {toko.namaAkun(r.buyerId) ?? "—"} · {formatTanggalJam(r.createdAt)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {o ? (
                        <button
                          type="button"
                          onClick={() => setDetailOrder(o)}
                          className="min-h-11 rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm font-semibold"
                        >
                          Lihat pesanan
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          setReturAktif(r);
                          setKeputusan("approved");
                          setCatatan("");
                        }}
                        className="min-h-11 rounded-lg bg-[var(--dash-accent)] px-3 py-2.5 text-sm font-semibold text-white"
                      >
                        Putuskan
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">Laporan masalah pengiriman</h3>
        {masalahTerbuka.length === 0 ? (
          <EmptyState
            icon={AlertTriangle}
            title="Tidak ada laporan terbuka"
            message="Laporan masalah dari driver atau pembeli akan muncul di sini. Keputusan laporan hanya oleh admin — toko hanya melihat."
          />
        ) : (
          <ul className="space-y-3">
            {masalahTerbuka.map((i) => (
              <li key={String(i.id)} className="rounded-xl border border-[#E5E7EB] bg-white p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={String(i.status ?? "open")} />
                  <span className="text-sm font-semibold">{LABEL_MASALAH[String(i.type ?? "lainnya")] ?? String(i.type)}</span>
                </div>
                <p className="mt-1 text-sm text-[var(--dash-label)]">{String(i.description ?? "")}</p>
                <p className="mt-0.5 text-xs text-[var(--dash-label)]">
                  Pesanan {String(i.orderId ?? "")} · {formatTanggalJam(i.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">Ulasan bintang rendah yang belum dibalas</h3>
        {ulasanRendah.length === 0 ? (
          <EmptyState title="Tidak ada ulasan rendah yang tertunda" message="Ulasan 1–2 bintang yang belum dibalas akan muncul di sini." />
        ) : (
          <ul className="space-y-3">
            {ulasanRendah.map((o) => (
              <li key={String(o.id)} className="rounded-xl border border-[#E5E7EB] bg-white p-4">
                <p className="text-sm font-semibold">
                  {"★".repeat(Number(o.review.rating ?? 0))} · {String(o.code ?? o.id)}
                </p>
                {o.review.comment ? <p className="mt-1 text-sm text-[var(--dash-label)]">{String(o.review.comment)}</p> : null}
                <button
                  type="button"
                  onClick={() => toko.navigate(`${toko.base}/ulasan`)}
                  className="mt-2 text-sm font-semibold text-[var(--dash-accent)] hover:underline"
                >
                  Balas di layar Ulasan →
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <OrderDetailDrawer orderId={detailOrder?.id ?? null} onClose={() => setDetailOrder(null)} />

      <ConfirmDialog
        open={Boolean(returAktif)}
        onOpenChange={(b) => {
          if (!b) setReturAktif(null);
        }}
        title="Putuskan retur ini"
        message={
          keputusan === "approved"
            ? "Retur disetujui — server mengembalikan dana ke pembeli dan membalik payout toko."
            : "Retur ditolak — dana tetap di toko."
        }
        confirmLabel={keputusan === "approved" ? "Setujui retur" : "Tolak retur"}
        tone={keputusan === "approved" ? "primary" : "danger"}
        loading={sibuk}
        onConfirm={() => void putuskanRetur()}
      >
        <div className="mt-3 flex gap-2" role="group" aria-label="Keputusan retur">
          {(
            [
              { v: "approved", label: "Setujui" },
              { v: "rejected", label: "Tolak" },
            ] as const
          ).map((k) => (
            <button
              key={k.v}
              type="button"
              aria-pressed={keputusan === k.v}
              onClick={() => setKeputusan(k.v)}
              className={`min-h-11 flex-1 rounded-lg border px-3 text-sm font-semibold ${
                keputusan === k.v ? "border-[var(--dash-accent)] bg-[var(--dash-accent)] text-white" : "border-[#E5E7EB]"
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>
        <label className="mt-3 block text-sm font-medium" htmlFor="catatan-retur">
          Catatan keputusan (wajib, 3–500 karakter)
        </label>
        <textarea
          id="catatan-retur"
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
          rows={3}
          maxLength={500}
          className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
        />
      </ConfirmDialog>
    </div>
  );
};
