/**
 * Drawer detail pesanan driver — dipakai layar Ringkasan & Pesanan.
 *
 * Aksi driver:
 * - Fase 1: majukan status (driver_assigned -> driver_arrived ->
 *   in_transit -> completed; penyelesaian mengkredit driver 100%
 *   ongkir/tarif di server), chat pembeli/merchant.
 * - Fase 4: terima/tolak order (terima = decisions[driver]="accepted";
 *   tolak = batal + rejectReason, server mengisi rejectedBy), laporkan
 *   masalah pengiriman (zeta-delivery-issues-v1), foto bukti antar
 *   (upload delivery-proof -> order.deliveryProofPhoto), bagikan lokasi
 *   live ke pembeli (geolocation -> zeta-delivery-locations-v1).
 * Uang hanya dibaca; pembatalan berbayar dibalik + direfund server.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  MessageCircle,
  Navigation,
  Phone,
  Share2,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { ConfirmDialog } from "../../../components/dashboard/ConfirmDialog";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { useToast } from "../../../components/dashboard/Toast";
import { formatRupiah, formatTanggalJam } from "../../format";
import {
  LABEL_ISSUE,
  LABEL_TIPE,
  aksiDriverBerikutnya,
  bagiHasil,
  buatRecord,
  idBaru,
  isAktif,
  orderItems,
  patchSatu,
  settingNumber,
  simpanPatch,
  teksTitik,
  uploadFoto,
  useDriver,
} from "./helpers";
import { cariOrderTerbaru } from "../../../utils/operations";
import type { ZetaRecord } from "../../types";

function Baris({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-sm">
      <span className="shrink-0 text-[var(--dash-label)]">{label}</span>
      <span className="min-w-0 text-right font-medium break-words text-[#1A1A1A]">
        {children}
      </span>
    </div>
  );
}

const LABEL_STATUS_HISTORY: Record<string, string> = {
  pending: "Pesanan dibuat",
  kitchen_preparing: "Disiapkan",
  food_ready: "Siap diambil",
  seller_confirmed: "Dikonfirmasi toko",
  packed: "Dikemas",
  driver_assigned: "Driver ditugaskan",
  driver_arrived: "Driver tiba di merchant",
  in_transit: "Sedang diantar",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

// FIX 10: drawer menerima orderId dan mengambil order TERBARU dari data
// live (seperti admin OrderDetailDrawer) — sebelumnya menerima objek
// order yang ditangkap saat drawer dibuka, jadi setelah status maju
// panel tetap menampilkan status lama sampai reload.
export const OrderDetailDrawer: React.FC<{
  orderId: string | null;
  onClose: () => void;
  onChat: (otherId: string) => void;
}> = ({ orderId, onClose, onChat }) => {
  const d = useDriver();
  const order = useMemo(() => cariOrderTerbaru(d.orders, orderId), [d.orders, orderId]);
  const toast = useToast();
  const [sibuk, setSibuk] = useState(false);
  const [tolakTerbuka, setTolakTerbuka] = useState(false);
  const [alasan, setAlasan] = useState("");
  const [selesaiTerbuka, setSelesaiTerbuka] = useState(false);
  const [laporTerbuka, setLaporTerbuka] = useState(false);
  const [jenisMasalah, setJenisMasalah] = useState("alamat_salah");
  const [deskripsiMasalah, setDeskripsiMasalah] = useState("");
  const [fotoMasalah, setFotoMasalah] = useState<File | null>(null);
  const [buktiFile, setBuktiFile] = useState<File | null>(null);
  const [bagiLokasi, setBagiLokasi] = useState(false);
  const watchRef = useRef<number | null>(null);
  const terakhirPatchRef = useRef(0);
  const dRef = useRef(d);
  dRef.current = d;

  // Hentikan pelacakan lokasi & reset tombol saat drawer ditutup / order berubah.
  useEffect(() => {
    setBagiLokasi(false);
    return () => {
      if (watchRef.current !== null) {
        navigator.geolocation?.clearWatch(watchRef.current);
        watchRef.current = null;
      }
    };
  }, [order?.id]);

  if (!order) return null;

  const items = orderItems(order);
  const aksi = aksiDriverBerikutnya(order);
  const dibayar =
    order.paymentState === "paid" || order.paymentState === "cod";
  const bisaMaju = Boolean(aksi) && dibayar && isAktif(order);
  const share = bagiHasil(order, settingNumber(d.settings, "driverMinFee", 8000));
  const tarif = order.payoutDriverCredited
    ? { jumlah: Number(order.payoutDriverAmount ?? 0), sudahDikredit: true }
    : { jumlah: share.driver, sudahDikredit: false };
  const keputusan = (order.decisions as Record<string, string> | undefined)?.[
    d.user.id
  ];
  const sudahTerima = keputusan === "accepted";
  const bisaTerimaTolak = String(order.status ?? "") === "driver_assigned";
  const merchantId = (order.storeIds as string[] | undefined)?.[0];
  const history = (order.statusHistory as Array<{ status: string; at: string }> | undefined) ?? [];
  const masalahOrder = d.issues.filter((i) => i.orderId === order.id);
  const bisaBuktiFoto = ["in_transit", "completed"].includes(
    String(order.status ?? ""),
  );

  const majukan = async () => {
    if (!aksi) return;
    setSibuk(true);
    try {
      if (aksi.status === "completed") {
        setSelesaiTerbuka(true);
        return;
      }
      await patchSatu(
        d,
        "zeta-orders-v2",
        order,
        { ...order, status: aksi.status },
        "Status pesanan diperbarui.",
        toast,
      );
    } finally {
      setSibuk(false);
    }
  };

  const konfirmasiSelesai = async () => {
    setSelesaiTerbuka(false);
    setSibuk(true);
    try {
      await patchSatu(
        d,
        "zeta-orders-v2",
        order,
        { ...order, status: "completed" },
        `Pesanan selesai — Anda dikredit ${formatRupiah(tarif.jumlah)}.`,
        toast,
      );
    } finally {
      setSibuk(false);
    }
  };

  const terima = async () => {
    setSibuk(true);
    try {
      await patchSatu(
        d,
        "zeta-orders-v2",
        order,
        {
          ...order,
          decisions: { ...(order.decisions ?? {}), [d.user.id]: "accepted" },
        },
        "Order diterima — lanjut ke merchant.",
        toast,
      );
    } finally {
      setSibuk(false);
    }
  };

  const tolak = async () => {
    const r = alasan.trim();
    if (r.length < 3) {
      toast.error("Tulis alasan penolakan (minimal 3 karakter).");
      return;
    }
    setTolakTerbuka(false);
    setSibuk(true);
    try {
      await patchSatu(
        d,
        "zeta-orders-v2",
        order,
        {
          ...order,
          status: "cancelled",
          rejectReason: r.slice(0, 500),
          decisions: { ...(order.decisions ?? {}), [d.user.id]: "rejected" },
        },
        "Order ditolak — pesanan dibatalkan dengan alasan Anda.",
        toast,
      );
      setAlasan("");
    } finally {
      setSibuk(false);
    }
  };

  const kirimLaporan = async () => {
    const desc = deskripsiMasalah.trim();
    if (desc.length < 3 || desc.length > 500) {
      toast.error("Deskripsi masalah 3–500 karakter.");
      return;
    }
    setSibuk(true);
    try {
      let photo: string | undefined;
      if (fotoMasalah) {
        const up = await uploadFoto(fotoMasalah, "delivery-proof");
        if (!up.ok) {
          toast.error(up.error);
          return;
        }
        photo = up.url;
      }
      const ok = await buatRecord(
        d,
        "zeta-delivery-issues-v1",
        {
          id: idBaru("issue"),
          orderId: order.id,
          type: jenisMasalah,
          description: desc,
          ...(photo ? { photo } : {}),
        },
        "Laporan terkirim ke admin.",
        toast,
      );
      if (ok) {
        setLaporTerbuka(false);
        setDeskripsiMasalah("");
        setFotoMasalah(null);
      }
    } finally {
      setSibuk(false);
    }
  };

  const unggahBukti = async () => {
    if (!buktiFile) return;
    setSibuk(true);
    try {
      const up = await uploadFoto(buktiFile, "delivery-proof");
      if (!up.ok) {
        toast.error(up.error);
        return;
      }
      await patchSatu(
        d,
        "zeta-orders-v2",
        order,
        { ...order, deliveryProofPhoto: up.url },
        "Foto bukti antar tersimpan.",
        toast,
      );
      setBuktiFile(null);
    } finally {
      setSibuk(false);
    }
  };

  const toggleBagiLokasi = () => {
    if (bagiLokasi) {
      if (watchRef.current !== null) {
        navigator.geolocation.clearWatch(watchRef.current);
        watchRef.current = null;
      }
      setBagiLokasi(false);
      toast.info("Berbagi lokasi live dihentikan.");
      return;
    }
    if (!navigator.geolocation) {
      toast.error("Perangkat ini tidak mendukung lokasi.");
      return;
    }
    setBagiLokasi(true);
    toast.info("Lokasi live dibagikan ke pembeli selama pengantaran.");
    watchRef.current = navigator.geolocation.watchPosition(
      (p) => {
        const kini = Date.now();
        if (kini - terakhirPatchRef.current < 30000) return;
        terakhirPatchRef.current = kini;
        const cur = dRef.current;
        void simpanPatch(
          cur,
          [
            {
              key: "zeta-delivery-locations-v1",
              id: cur.user.id,
              before: cur.myLocationRaw ?? null,
              after: {
                lat: p.coords.latitude,
                lng: p.coords.longitude,
                name: "Lokasi driver",
                address: "Posisi live driver",
                updatedAt: new Date().toISOString(),
              },
            },
          ],
          undefined,
          undefined,
        );
      },
      () => {
        toast.error("Lokasi tidak bisa dibaca — periksa izin lokasi.");
        setBagiLokasi(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    );
  };

  return (
    <>
      <DetailDrawer
        open={order !== null}
        onClose={onClose}
        title={String(order.code ?? order.id)}
        subtitle={`${LABEL_TIPE[String(order.type ?? "")] ?? "Pesanan"} · ${order.createdAt ? formatTanggalJam(order.createdAt) : ""}`}
        actions={<StatusBadge status={String(order.status ?? "pending")} />}
      >
        <div className="space-y-5">
          {/* Tombol status antar — sekali tap, minimal 56px, selebar layar */}
          {aksi ? (
            <div>
              <button
                type="button"
                disabled={!bisaMaju || sibuk}
                onClick={() => void majukan()}
                className="min-h-14 w-full rounded-xl bg-[var(--dash-accent)] text-base font-semibold text-white transition-colors hover:bg-[var(--dash-accent-hover)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {aksi.label}
              </button>
              {!dibayar ? (
                <p className="mt-2 text-sm text-[#DC2626]">
                  Pembayaran belum selesai — status antar baru bisa dimajukan
                  setelah pesanan lunas atau COD.
                </p>
              ) : null}
            </div>
          ) : null}

          {/* Terima / tolak order (Fase 4) */}
          {bisaTerimaTolak ? (
            <div className="rounded-xl border border-[#E5E7EB] bg-[var(--dash-page)] p-4">
              <p className="text-sm font-semibold text-[#1A1A1A]">
                Order baru ditugaskan ke Anda
              </p>
              {sudahTerima ? (
                <p className="mt-1 flex items-center gap-1.5 text-sm text-[#15803D]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Sudah Anda terima — lanjut ke merchant.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={sibuk}
                    onClick={() => void terima()}
                    className="min-h-14 rounded-xl bg-[var(--dash-accent)] text-base font-semibold text-white transition-colors hover:bg-[var(--dash-accent-hover)] disabled:opacity-40"
                  >
                    Terima order
                  </button>
                  <button
                    type="button"
                    disabled={sibuk}
                    onClick={() => setTolakTerbuka(true)}
                    className="min-h-14 rounded-xl border-2 border-[#DC2626] text-base font-semibold text-[#DC2626] transition-colors hover:bg-[#DC2626]/5 disabled:opacity-40"
                  >
                    Tolak order
                  </button>
                </div>
              )}
            </div>
          ) : null}

          {/* Penjemputan */}
          <section aria-label="Detail penjemputan">
            <h3 className="text-sm font-semibold text-[#1A1A1A]">
              Penjemputan
            </h3>
            <div className="mt-1 rounded-xl border border-[#E5E7EB] bg-white p-3">
              <Baris label="Merchant">{d.namaToko(order)}</Baris>
              <Baris label="Alamat jemput">
                {teksTitik(order.pickupCoordinates, "Koordinat merchant")}
              </Baris>
              <Baris label="Pembeli">{d.namaPembeli(order)}</Baris>
              {order.customerPhone ? (
                <Baris label="HP pembeli">{String(order.customerPhone)}</Baris>
              ) : null}
              <Baris label="Alamat antar">
                {teksTitik(order.destinationCoordinates, "Alamat antar")}
              </Baris>
              {order.distanceKm ? (
                <Baris label="Jarak">{`${Number(order.distanceKm).toFixed(1)} km`}</Baris>
              ) : null}
              {order.packageDetails ? (
                <Baris label="Paket">
                  {`${String(order.packageDetails.packageType ?? "Paket")} · ${Number(order.packageDetails.weightKg ?? 1)} kg${order.packageDetails.packageSize ? ` · Ukuran: ${order.packageDetails.packageSize}` : ""}${order.packageDetails.fragile ? " · Barang rapuh" : ""}${order.packageDetails.vehicle ? ` · Kendaraan: ${order.packageDetails.vehicle === "mobil" ? "Mobil Box" : "Motor"}` : ""}`}
                </Baris>
              ) : null}
              {order.type === "car" ? (
                <Baris label="Kelas & penumpang">
                  {`${order.carClass === "xl" ? "XL (MPV)" : "Standard"} · ${Number(order.passengerCount ?? 1)} orang${order.luggage && order.luggage !== "none" ? ` · Bagasi: ${order.luggage === "1" ? "1 koper" : "2+ koper"}` : ""}`}
                </Baris>
              ) : null}
              {order.type === "ride" ? (
                <Baris label="Penumpang">
                  {`1 orang${order.smallBag ? " · Bawa tas kecil" : ""}`}
                </Baris>
              ) : null}
              {order.scheduledFor ? (
                <Baris label="Dijadwalkan">
                  {new Date(order.scheduledFor).toLocaleString("id-ID", {
                    timeZone: "Asia/Jakarta",
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </Baris>
              ) : null}
            </div>
            {items.length > 0 ? (
              <ul className="mt-2 divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white px-3">
                {items.map((it) => (
                  <li
                    key={it.productId || it.name}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="font-medium text-[#1A1A1A]">{it.name}</span>
                      <span className="block text-[var(--dash-label)]">
                        {it.quantity} × {formatRupiah(it.price)}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold text-[#1A1A1A]">
                      {formatRupiah(it.price * it.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          {/* Tarif & payout */}
          <section aria-label="Tarif dan payout">
            <h3 className="text-sm font-semibold text-[#1A1A1A]">
              Tarif &amp; payout
            </h3>
            <div className="mt-1 rounded-xl border border-[#E5E7EB] bg-white p-3">
              <Baris label="Subtotal">{formatRupiah(Number(order.subtotal ?? 0))}</Baris>
              <Baris label="Ongkir / tarif antar">{formatRupiah(share.ongkir)}</Baris>
              {order.tip ? (
                <Baris label="Tip">{formatRupiah(Number(order.tip))}</Baris>
              ) : null}
              {order.discount ? (
                <Baris label="Diskon">-{formatRupiah(Number(order.discount))}</Baris>
              ) : null}
              {order.promoCode ? (
                <Baris label="Voucher">{order.promoCode}</Baris>
              ) : null}
              <Baris label="Total bayar pembeli">
                {formatRupiah(Number(order.fare ?? 0))}
              </Baris>
              <Baris label="Bagian Anda (100% ongkir)">
                <span className="font-bold text-[#15803D]">
                  {formatRupiah(tarif.jumlah)}
                </span>
              </Baris>
              <Baris label="Status payout">
                {order.payoutDriverReversed ? (
                  <span className="text-[#DC2626]">Dibalik (pesanan batal)</span>
                ) : order.payoutDriverCredited ? (
                  <span className="text-[#15803D]">Sudah dikredit</span>
                ) : (
                  <span className="text-[#854D0E]">Menunggu — dikredit saat selesai</span>
                )}
              </Baris>
              <Baris label="Pembayaran">
                <StatusBadge status={String(order.paymentState ?? "pending")} />
              </Baris>
            </div>
          </section>

          {/* Foto bukti antar */}
          <section aria-label="Foto bukti antar">
            <h3 className="text-sm font-semibold text-[#1A1A1A]">
              Foto bukti antar
            </h3>
            {order.deliveryProofPhoto ? (
              <div className="mt-1 overflow-hidden rounded-xl border border-[#E5E7EB]">
                <img
                  src={String(order.deliveryProofPhoto)}
                  alt="Foto bukti antar"
                  className="max-h-64 w-full object-cover"
                />
              </div>
            ) : bisaBuktiFoto ? (
              <div className="mt-1 rounded-xl border border-dashed border-[#E5E7EB] bg-white p-3">
                <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--dash-page)] text-sm font-semibold text-[var(--dash-accent)]">
                  <Camera className="h-5 w-5" aria-hidden="true" />
                  {buktiFile ? buktiFile.name : "Pilih foto serah terima"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    className="sr-only"
                    onChange={(e) => setBuktiFile(e.target.files?.[0] ?? null)}
                  />
                </label>
                {buktiFile ? (
                  <button
                    type="button"
                    disabled={sibuk}
                    onClick={() => void unggahBukti()}
                    className="mt-2 min-h-14 w-full rounded-xl bg-[var(--dash-accent)] text-base font-semibold text-white disabled:opacity-40"
                  >
                    Unggah foto bukti
                  </button>
                ) : null}
                <p className="mt-2 text-xs text-[var(--dash-label)]">
                  Maks 5 MB, JPG/PNG. Foto tersimpan sebagai bukti pesanan
                  sudah diterima pembeli.
                </p>
              </div>
            ) : (
              <p className="mt-1 text-sm text-[var(--dash-label)]">
                Foto bukti bisa diunggah saat pesanan sedang diantar atau
                sudah selesai.
              </p>
            )}
          </section>

          {/* Chat & lokasi live */}
          <section aria-label="Komunikasi" className="space-y-2">
            <h3 className="text-sm font-semibold text-[#1A1A1A]">Komunikasi</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChat(String(order.customerId ?? ""))}
                className="flex min-h-14 items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white text-sm font-semibold text-[#1A1A1A] hover:border-[var(--dash-accent)] hover:text-[var(--dash-accent)]"
              >
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
                Chat pembeli
              </button>
              <button
                type="button"
                disabled={!merchantId}
                onClick={() => merchantId && onChat(merchantId)}
                className="flex min-h-14 items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white text-sm font-semibold text-[#1A1A1A] hover:border-[var(--dash-accent)] hover:text-[var(--dash-accent)] disabled:opacity-40"
              >
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
                Chat merchant
              </button>
            </div>
            {isAktif(order) ? (
              <button
                type="button"
                onClick={toggleBagiLokasi}
                className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold text-white transition-colors ${
                  bagiLokasi ? "bg-[var(--dash-accent)]" : "bg-[var(--dash-accent)] hover:bg-[var(--dash-accent-hover)]"
                }`}
              >
                {bagiLokasi ? (
                  <>
                    <Navigation className="h-5 w-5" aria-hidden="true" />
                    Berhenti bagikan lokasi live
                  </>
                ) : (
                  <>
                    <Share2 className="h-5 w-5" aria-hidden="true" />
                    Bagikan lokasi live ke pembeli
                  </>
                )}
              </button>
            ) : null}
            {bagiLokasi ? (
              <p className="text-sm text-[var(--dash-label)]">
                Posisi Anda diperbarui ke pembeli selama pengantaran
                (maksimal tiap 30 detik, selama drawer ini terbuka).
              </p>
            ) : null}
          </section>

          {/* Laporkan masalah */}
          <section aria-label="Laporkan masalah">
            <h3 className="text-sm font-semibold text-[#1A1A1A]">
              Laporkan masalah
            </h3>
            {masalahOrder.length > 0 ? (
              <ul className="mt-1 space-y-2">
                {masalahOrder.map((m) => (
                  <li
                    key={String(m.id)}
                    className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-sm"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#1A1A1A]">
                        {LABEL_ISSUE[String(m.type ?? "")] ?? String(m.type ?? "")}
                      </span>
                      <StatusBadge
                        status={String(m.status ?? "open")}
                        label={
                          { open: "Terbuka", in_progress: "Diproses", resolved: "Selesai" }[
                            String(m.status ?? "open")
                          ]
                        }
                      />
                    </span>
                    <span className="mt-1 block text-[var(--dash-label)]">
                      {String(m.description ?? "")}
                    </span>
                    <span className="mt-1 block text-xs text-[var(--dash-label)]">
                      {m.createdAt ? formatTanggalJam(m.createdAt) : ""}
                      {m.resolutionNote ? ` · Admin: ${String(m.resolutionNote)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {isAktif(order) ? (
              laporTerbuka ? (
                <div className="mt-2 space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-3">
                  <label className="block text-sm">
                    <span className="font-medium text-[#1A1A1A]">Jenis masalah</span>
                    <select
                      value={jenisMasalah}
                      onChange={(e) => setJenisMasalah(e.target.value)}
                      className="mt-1 min-h-11 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm outline-none focus:border-[var(--dash-accent)]"
                    >
                      {Object.entries(LABEL_ISSUE).map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-[#1A1A1A]">Deskripsi</span>
                    <textarea
                      value={deskripsiMasalah}
                      onChange={(e) => setDeskripsiMasalah(e.target.value)}
                      rows={3}
                      maxLength={500}
                      placeholder="Jelaskan kendalanya…"
                      className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2.5 text-sm outline-none placeholder:text-[var(--dash-label)] focus:border-[var(--dash-accent)]"
                    />
                  </label>
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-[var(--dash-accent)]">
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    {fotoMasalah ? fotoMasalah.name : "Lampirkan foto (opsional)"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png"
                      className="sr-only"
                      onChange={(e) => setFotoMasalah(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={sibuk}
                      onClick={() => void kirimLaporan()}
                      className="min-h-14 flex-1 rounded-xl bg-[var(--dash-accent)] text-base font-semibold text-white disabled:opacity-40"
                    >
                      Kirim laporan
                    </button>
                    <button
                      type="button"
                      onClick={() => setLaporTerbuka(false)}
                      className="min-h-14 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setLaporTerbuka(true)}
                  className="mt-2 flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white text-sm font-semibold text-[#1A1A1A] hover:border-[var(--dash-accent)] hover:text-[var(--dash-accent)]"
                >
                  <TriangleAlert className="h-5 w-5" aria-hidden="true" />
                  Laporkan masalah pengiriman
                </button>
              )
            ) : null}
          </section>

          {/* Riwayat status */}
          {history.length > 0 ? (
            <section aria-label="Riwayat status">
              <h3 className="text-sm font-semibold text-[#1A1A1A]">
                Riwayat status
              </h3>
              <ol className="mt-1 space-y-1.5 rounded-xl border border-[#E5E7EB] bg-white p-3">
                {history.map((h, i) => (
                  <li key={`${h.status}-${i}`} className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-[#1A1A1A]">
                      {LABEL_STATUS_HISTORY[h.status] ?? h.status}
                    </span>
                    <span className="shrink-0 text-[var(--dash-label)]">
                      {h.at ? formatTanggalJam(h.at) : ""}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {/* Pembatalan */}
          {String(order.status ?? "") === "cancelled" ? (
            <section aria-label="Pembatalan" className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-sm">
              <p className="font-semibold text-[#DC2626]">Pesanan dibatalkan</p>
              {order.cancelReason ? (
                <p className="mt-1 text-[var(--dash-label)]">
                  Alasan sistem: {String(order.cancelReason)}
                </p>
              ) : null}
              {order.rejectReason ? (
                <p className="mt-1 text-[var(--dash-label)]">
                  Alasan penolakan: {String(order.rejectReason)}
                </p>
              ) : null}
              <p className="mt-1 text-[var(--dash-label)]">
                {order.payoutDriverReversed
                  ? "Kredit ongkir yang sempat masuk sudah dibalik."
                  : "Tidak ada ongkir yang dikredit karena pesanan tidak selesai."}
                {order.paymentState === "paid"
                  ? " Pembayaran pembeli direfund server."
                  : ""}
              </p>
            </section>
          ) : null}

          {/* Batalkan (driver) */}
          {isAktif(order) ? (
            <button
              type="button"
              onClick={() => setTolakTerbuka(true)}
              className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#DC2626] text-base font-semibold text-[#DC2626]"
            >
              <XCircle className="h-5 w-5" aria-hidden="true" />
              Batalkan pesanan ini
            </button>
          ) : null}

          {order.customerPhone ? (
            <a
              href={`tel:${String(order.customerPhone)}`}
              className="flex min-h-14 items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white text-sm font-semibold text-[#1A1A1A]"
            >
              <Phone className="h-5 w-5" aria-hidden="true" />
              Telepon pembeli
            </a>
          ) : null}
        </div>
      </DetailDrawer>

      {/* Dialog tolak / batal dengan alasan */}
      <ConfirmDialog
        open={tolakTerbuka}
        onOpenChange={setTolakTerbuka}
        title="Tolak / batalkan pesanan"
        message="Tulis alasan penolakan. Bila pesanan sudah dibayar, pembayaran pembeli direfund dan kredit ongkir (bila ada) dibalik oleh server."
        confirmLabel="Ya, tolak pesanan"
        cancelLabel="Kembali"
        tone="danger"
        onConfirm={() => void tolak()}
        loading={sibuk}
      >
        <label className="mt-3 block text-sm">
          <span className="font-medium text-[#1A1A1A]">Alasan (wajib)</span>
          <textarea
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Mis. kendaraan mogok, alamat terlalu jauh…"
            className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2.5 text-sm outline-none placeholder:text-[var(--dash-label)] focus:border-[#DC2626]"
          />
        </label>
      </ConfirmDialog>

      {/* Dialog konfirmasi selesai */}
      <ConfirmDialog
        open={selesaiTerbuka}
        onOpenChange={setSelesaiTerbuka}
        title="Selesaikan pesanan?"
        message={`Pesanan ditandai selesai dan Anda dikredit ${formatRupiah(tarif.jumlah)} (100% ongkir/tarif). Status selesai tidak bisa dibatalkan.`}
        confirmLabel="Ya, selesai"
        cancelLabel="Belum"
        onConfirm={() => void konfirmasiSelesai()}
        loading={sibuk}
      />
    </>
  );
};
