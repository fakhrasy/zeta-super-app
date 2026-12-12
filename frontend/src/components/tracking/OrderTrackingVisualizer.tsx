import React, { useState, useEffect, useRef } from "react";
import {
  X,
  MapPin,
  Navigation,
  Clock,
  Phone,
  MessageSquare,
  ShieldCheck,
  CheckCircle2,
  Copy,
  Check,
  Play,
  Pause,
  RotateCcw,
  Bike,
  Car,
  Package,
  UtensilsCrossed,
  ShoppingBag,
  Radio,
} from "lucide-react";
import type { UnifiedOrder } from "../../types/index.ts";
import { formatRupiah, resolveLocationPoint } from "../../utils/pricing";
import { imageData, useSaved } from "../../utils/operations";
import { flush } from "../../utils/server";
import { FreeMap } from "../common/FreeMap";
import { DriverCallScreen } from "./DriverCallScreen";
import {
  calculateRemainingEta,
  interpolateDriverPosition,
  getOrderTrackingStages,
  TrackingStage,
} from "../../utils/tracking";

// Label status berbahasa Indonesia untuk lencana tahapan (bukan kode mentah server).
const STATUS_LABELS: Record<string, string> = {
  pending: "Menunggu",
  seller_confirmed: "Dikonfirmasi penjual",
  packed: "Dikemas",
  kitchen_preparing: "Disiapkan",
  food_ready: "Siap diantar",
  driver_assigned: "Driver ditugaskan",
  driver_arrived: "Driver tiba",
  in_transit: "Dalam perjalanan",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

// --- Laporkan masalah (pembeli) — audit 19 Nov 2026 §7 GAP #6, prototipe 03.
// Jenis HARUS sama persis dengan ISSUE_TYPES di
// dashboard/screens/driver/helpers.ts dan ZetaStore::ISSUE_TYPES —
// server menolak jenis lain (422). Bentuk record meniru pola driver
// (OrderDetail.tsx kirimLaporan -> buatRecord ke zeta-delivery-issues-v1);
// server mengisi reporterId/reporterRole/status "open"/createdAt.
const ISSUE_TYPES = [
  "alamat_salah",
  "penerima_tidak_ada",
  "barang_rusak",
  "kendaraan_mogok",
  "cuaca",
  "lainnya",
] as const;
type IssueType = (typeof ISSUE_TYPES)[number];
const ISSUE_TYPE_LABELS: Record<IssueType, string> = {
  alamat_salah: "Alamat salah",
  penerima_tidak_ada: "Penerima tidak ada",
  barang_rusak: "Barang rusak",
  kendaraan_mogok: "Kendaraan mogok",
  cuaca: "Cuaca",
  lainnya: "Lainnya",
};
const ISSUE_STATUS_LABELS: Record<string, string> = {
  open: "Menunggu ditindaklanjuti",
  in_progress: "Sedang ditangani",
  resolved: "Selesai",
};
interface DeliveryIssue {
  id: string;
  orderId: string;
  type: IssueType;
  description: string;
  photo?: string;
  status?: "open" | "in_progress" | "resolved";
  reporterId?: string;
  reporterRole?: string;
  createdAt?: string;
  resolutionNote?: string;
  resolvedAt?: string;
}
// Gating sisi klien — cerminkan aturan server (ZetaStore::deliveryIssue):
// tombol hanya tampil untuk pesanan yang sudah bayar / dalam pengiriman /
// selesai. Pesanan batal tidak bisa dilapor (walau sudah sempat bayar).
// "Dalam pengiriman" = driver sudah ditugaskan sampai paket di jalan.
const REPORTABLE_STATUSES = ["driver_assigned", "driver_arrived", "in_transit", "completed"];
function canReportIssue(o: UnifiedOrder): boolean {
  return (
    o.status !== "cancelled" &&
    (o.paymentState === "paid" || REPORTABLE_STATUSES.includes(o.status))
  );
}

interface OrderTrackingVisualizerProps {
  isOpen: boolean;
  onClose: () => void;
  orders: UnifiedOrder[];
  selectedOrderId?: string;
}

export const OrderTrackingVisualizer: React.FC<
  OrderTrackingVisualizerProps
> = ({ isOpen, onClose, orders, selectedOrderId }) => {
  // If no orders, handle gracefully
  const activeOrders = orders.filter((o) => o.status !== "cancelled");
  const [currentOrderId, setCurrentOrderId] = useState<string>(() => {
    if (selectedOrderId && activeOrders.some((o) => o.id === selectedOrderId)) {
      return selectedOrderId;
    }
    const ongoing = activeOrders.find((o) => o.status !== "completed");
    return ongoing ? ongoing.id : activeOrders[0]?.id || "";
  });

  // Sync only when the requested order itself changes — NOT on every
  // render: `activeOrders` is a fresh array each render, so listing it
  // as a dependency reset the user's picker choice on every poll/render.
  const prevSelectedOrderIdRef = useRef<string | undefined>(selectedOrderId);
  useEffect(() => {
    if (selectedOrderId !== prevSelectedOrderIdRef.current) {
      prevSelectedOrderIdRef.current = selectedOrderId;
      if (selectedOrderId && activeOrders.some((o) => o.id === selectedOrderId)) {
        setCurrentOrderId(selectedOrderId);
      }
    }
  }, [selectedOrderId]);

  const currentOrder =
    orders.find((o) => o.id === currentOrderId) || activeOrders[0];

  // v2.6.24 — daftar pesanan vertikal (ganti strip pil horizontal):
  // order yang dibatalkan ikut tampil; filter mempersempit daftar.
  // Label status mengikuti yang dipakai halaman riwayat (Operations.tsx).
  type ListFilter = "all" | "active" | "completed" | "cancelled";
  const [listFilter, setListFilter] = useState<ListFilter>("all");
  const LIST_STATUS_LABELS: Record<string, string> = {
    pending: "Menunggu konfirmasi",
    kitchen_preparing: "Disiapkan toko",
    food_ready: "Siap diambil",
    seller_confirmed: "Penjual mengonfirmasi",
    packed: "Pesanan dikemas",
    driver_assigned: "Driver menerima",
    driver_arrived: "Driver tiba",
    in_transit: "Dalam perjalanan",
    completed: "Selesai",
    cancelled: "Dibatalkan",
  };
  const LIST_FILTER_LABELS: Record<ListFilter, string> = {
    all: "Semua",
    active: "Aktif",
    completed: "Selesai",
    cancelled: "Dibatalkan",
  };
  const statusBadgeClass = (status: string): string => {
    if (status === "completed") return "bg-emerald-100 text-emerald-700";
    if (status === "cancelled") return "bg-slate-200 text-slate-600";
    if (status === "in_transit" || status === "driver_assigned" || status === "driver_arrived") return "bg-sky-100 text-sky-700";
    return "bg-amber-100 text-amber-700";
  };
  const orderItems = (
    o: UnifiedOrder,
  ): { name: string; quantity: number; price: number }[] =>
    o.marketDetails?.items ?? o.foodDetails?.items ?? [];
  const formatOrderDate = (iso?: string | null): string => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    const date = d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    });
    const time = d.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    });
    return `${date} • ${time} WIB`;
  };
  const filterCounts: Record<ListFilter, number> = {
    all: orders.length,
    active: orders.filter((o) => o.status !== "completed" && o.status !== "cancelled").length,
    completed: orders.filter((o) => o.status === "completed").length,
    cancelled: orders.filter((o) => o.status === "cancelled").length,
  };
  const listedOrders = orders.filter((o) => {
    if (listFilter === "active") return o.status !== "completed" && o.status !== "cancelled";
    if (listFilter === "completed") return o.status === "completed";
    if (listFilter === "cancelled") return o.status === "cancelled";
    return true;
  });

  // Simulation & Telemetry State
  const [progressPercent, setProgressPercent] = useState<number>(35);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [copiedResi, setCopiedResi] = useState<boolean>(false);

  // Layar panggilan simulasi (bukan tel:): AudioContext WAJIB dibuat di
  // dalam gestur ketuk tombol Hubungi — kalau dibuat di effect sesudah
  // render, peramban bisa menahannya (autoplay policy) dan dering tidak
  // berbunyi.
  const [callOpen, setCallOpen] = useState(false);
  const [callAudioContext, setCallAudioContext] =
    useState<AudioContext | null>(null);
  const handleCallDriver = () => {
    let ctx: AudioContext | null = null;
    try {
      const Ctor =
        window.AudioContext ??
        (
          window as unknown as {
            webkitAudioContext?: typeof AudioContext;
          }
        ).webkitAudioContext;
      if (Ctor) {
        ctx = new Ctor();
        if (ctx.state === "suspended") void ctx.resume();
      }
    } catch {
      ctx = null;
    }
    setCallAudioContext(ctx);
    setCallOpen(true);
  };
  // Laporan masalah pembeli (zeta-delivery-issues-v1): snapshot server
  // sudah terfilter ke laporan milik pembeli ini saja (buyerId = id
  // sendiri), jadi daftar di bawah hanya berisi "Laporan saya".
  const [myIssues, setMyIssues] = useSaved<DeliveryIssue[]>(
    "zeta-delivery-issues-v1",
    [],
  );
  const [reportOpen, setReportOpen] = useState(false);
  const [issueType, setIssueType] = useState<IssueType>("lainnya");
  const [issueDesc, setIssueDesc] = useState("");
  const [issuePhoto, setIssuePhoto] = useState<File | null>(null);
  const [issuePhotoName, setIssuePhotoName] = useState("");
  const [issuePhotoPreview, setIssuePhotoPreview] = useState("");
  // Pratinjau foto bukti sebelum kirim (seperti prototipe): object URL
  // dari file yang dipilih; dicabut saat file diganti/dihapus.
  useEffect(() => {
    if (!issuePhoto) {
      setIssuePhotoPreview("");
      return;
    }
    const url = URL.createObjectURL(issuePhoto);
    setIssuePhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [issuePhoto]);
  const [photoInputKey, setPhotoInputKey] = useState(0);
  const [issueBusy, setIssueBusy] = useState(false);
  const [issueNotice, setIssueNotice] = useState("");
  // Reset progress when order changes
  useEffect(() => {
    if (!currentOrder) return;
    if (currentOrder.status === "completed") {
      setProgressPercent(100);
      setIsPlaying(false);
    } else if (currentOrder.status === "in_transit") {
      setProgressPercent(45);
      setIsPlaying(true);
    } else if (
      currentOrder.status === "driver_assigned" ||
      currentOrder.status === "kitchen_preparing"
    ) {
      setProgressPercent(20);
      setIsPlaying(true);
    } else {
      setProgressPercent(0);
      setIsPlaying(false);
    }
  }, [currentOrder?.id, currentOrder?.status]);

  // Ganti pesanan -> tutup form laporan & bersihkan isian/notice-nya.
  useEffect(() => {
    setReportOpen(false);
    setIssueDesc("");
    setIssuePhoto(null);
    setIssuePhotoName("");
    setPhotoInputKey((k) => k + 1);
    setIssueNotice("");
  }, [currentOrder?.id]);

  // Real-time animation loop for driver movement along the route
  useEffect(() => {
    if (
      !isOpen ||
      !isPlaying ||
      !currentOrder?.driverId ||
      currentOrder.status === "completed"
    )
      return;

    // shortcut: posisi driver dianimasikan, bukan GPS nyata; upgrade saat ada pelacakan GPS.
    const interval = setInterval(() => {
      setProgressPercent((prev) => {
        if (prev >= 100) {
          setIsPlaying(false);
          return 100;
        }
        return Math.min(100, prev + 0.6 * speedMultiplier);
      });
    }, 500);

    return () => clearInterval(interval);
  }, [isOpen, isPlaying, speedMultiplier, currentOrder]);

  // S1: tutup modal dengan tombol Escape saat modal terbuka.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  if (!currentOrder) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pelacakan pesanan"
        className="z-tracking-modal fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      >
        <div className="bg-white rounded-2xl p-6 max-w-md w-full text-center shadow-2xl">
          <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="font-bold text-slate-900 text-lg">
            Tidak Ada Pesanan Terpilih
          </h3>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Anda belum memiliki pesanan aktif untuk dilacak saat ini.
          </p>
          <button
            onClick={onClose}
            aria-label="Tutup"
            className="px-4 py-2 min-h-11 bg-slate-900 text-white text-xs font-bold rounded-xl"
          >
            Tutup
          </button>
        </div>
      </div>
    );
  }

  // Derive points & driver interpolated GPS
  const pickupPoint =
    currentOrder.pickupCoordinates ||
    resolveLocationPoint(currentOrder.pickupLocation, 0);
  const dropoffPoint =
    currentOrder.destinationCoordinates ||
    resolveLocationPoint(currentOrder.destinationLocation, 2);
  const driverGps = interpolateDriverPosition(
    pickupPoint,
    dropoffPoint,
    progressPercent,
  );

  // S3: metrik live hanya bermakna setelah driver ditugaskan; jarak rute
  // hanya ada untuk ride/car/food/send (market: distanceKm = 0 di server).
  const hasDriver = Boolean(currentOrder.driverId);
  const hasRouteDistance = (currentOrder.distanceKm ?? 0) > 0;

  // Kecepatan yang dipakai model ETA — satu konstanta yang sama untuk
  // perhitungan ETA dan angka yang ditampilkan, bukan dua angka berbeda
  // (dulu ETA memakai 32 sementara kartu Kecepatan hardcode 34).
  const AVG_SPEED_KMH = 32;

  // Derive telemetry — tanpa fallback jarak karangan: dulu
  // `distanceKm || 3.2` membuat "JARAK TERSISA 3.2 km" tampil bersamaan
  // dengan "Total rute: 0 km". Tanpa jarak rute, telemetri bernilai 0
  // dan kartunya menampilkan "—" (lihat di bawah).
  const telemetry = calculateRemainingEta(
    currentOrder.distanceKm ?? 0,
    progressPercent,
    AVG_SPEED_KMH,
  );

  // S3: stempel jam tahap dari data pesanan yang terekam — jam dibuat
  // (createdAt) untuk tahap pertama, dan log events server ("Pembaruan
  // <status> / <paymentState>") untuk transisi berikutnya. Tahap yang
  // belum tercatat waktunya menampilkan "—", bukan jam karangan
  // (getOrderTrackingStages sendiri kini juga mengembalikan "—").
  const formatStageTime = (iso?: string | null): string => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return `${d.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    })} WIB`;
  };
  const statusEventTime = (status: string): string | undefined => {
    const ev = (currentOrder.events || []).find((e) =>
      e.action.startsWith(`Pembaruan ${status} `),
    );
    return ev?.at;
  };
  const stages: TrackingStage[] = getOrderTrackingStages(currentOrder).map(
    (stage) => ({
      ...stage,
      timestamp:
        stage.key === "pending"
          ? formatStageTime(currentOrder.createdAt)
          : formatStageTime(statusEventTime(stage.key)),
    }),
  );

  // Copy tracking ID
  const handleCopyResi = () => {
    const resi = `ZTA-${currentOrder.code.replace(/[^a-zA-Z0-9]/g, "")}`;
    navigator.clipboard?.writeText(resi);
    setCopiedResi(true);
    setTimeout(() => setCopiedResi(false), 2000);
  };

  // Laporan untuk pesanan yang sedang dibuka, terbaru dulu. Laporan yang
  // statusnya belum "resolved" (termasuk record optimistis yang statusnya
  // baru diisi server setelah flush) dihitung TERBUKA: bila ada satu saja,
  // tampilkan laporannya, bukan form baru.
  const orderIssues = myIssues
    .filter((i) => i.orderId === currentOrder.id)
    .sort(
      (a, b) =>
        (Date.parse(b.createdAt ?? "") || 0) -
        (Date.parse(a.createdAt ?? "") || 0),
    );
  const openIssue = orderIssues.find((i) => i.status !== "resolved");

  // Kirim laporan — pola driver (OrderDetail.tsx kirimLaporan): foto
  // diubah ke data URL (imageData, JPG/PNG/WebP maks 8 MB) lalu record
  // baru ditulis lewat save + flush ke zeta-delivery-issues-v1. Bila
  // flush gagal, state lokal dikembalikan server.ts ke snapshot server
  // (record optimistis hilang) dan user diberi tahu untuk mencoba lagi.
  const handleSubmitIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    const desc = issueDesc.trim();
    if (desc.length < 3 || desc.length > 500) {
      setIssueNotice("Keterangan masalah 3–500 karakter.");
      return;
    }
    setIssueBusy(true);
    setIssueNotice("");
    try {
      let photo: string | undefined;
      if (issuePhoto) photo = await imageData(issuePhoto);
      const record: DeliveryIssue = {
        id: `issue-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
        orderId: currentOrder.id,
        type: issueType,
        description: desc,
        ...(photo ? { photo } : {}),
      };
      setMyIssues((old) => [...old, record]);
      if (!(await flush())) {
        setIssueNotice("Laporan gagal terkirim ke server — silakan coba lagi.");
        return;
      }
      setReportOpen(false);
      setIssueDesc("");
      setIssuePhoto(null);
      setIssuePhotoName("");
      setPhotoInputKey((k) => k + 1);
      setIssueNotice("Laporan terkirim ke admin & toko.");
    } catch (err) {
      setIssueNotice(
        err instanceof Error ? err.message : "Laporan gagal terkirim.",
      );
    } finally {
      setIssueBusy(false);
    }
  };

  // Order icon helper
  const getOrderIcon = (type: UnifiedOrder["type"]) => {
    switch (type) {
      case "ride":
        return <Bike className="w-4 h-4 text-emerald-600" />;
      case "car":
        return <Car className="w-4 h-4 text-blue-600" />;
      case "food":
        return <UtensilsCrossed className="w-4 h-4 text-orange-600" />;
      case "send":
        return <Package className="w-4 h-4 text-purple-600" />;
      case "market":
        return <ShoppingBag className="w-4 h-4 text-emerald-600" />;
      default:
        return <Package className="w-4 h-4 text-slate-600" />;
    }
  };

  return (
    <>
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pelacakan pesanan"
      className="z-tracking-modal fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto"
    >
      <div className="bg-slate-50 w-full max-w-5xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[94vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Logistics Command Header */}
        <div className="bg-slate-900 text-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[var(--brand)] via-emerald-500 to-[var(--brand)] p-0.5 flex items-center justify-center shadow-lg">
              <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center text-white">
                <Radio className="w-5 h-5 text-emerald-400 animate-pulse" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-2">
                  <span>Pelacakan pesanan Zeta</span>
                </h2>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-300 mt-0.5">
                <span>No. Resi:</span>
                <span className="font-mono font-bold text-amber-400">
                  ZTA-{currentOrder.code.replace(/[^a-zA-Z0-9]/g, "")}
                </span>
                <button
                  onClick={handleCopyResi}
                  aria-label="Salin nomor resi"
                  className="hover:text-white p-0.5 min-h-11 min-w-11 flex items-center justify-center rounded transition-colors text-slate-400 cursor-pointer"
                  title="Salin Nomor Resi"
                >
                  {copiedResi ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
                {copiedResi && (
                  <span className="text-xs text-emerald-400 font-semibold">
                    Tersalin!
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Header Action & Close */}
          <div className="flex items-center gap-2">
            {/* S4: teks putih di atas hijau gelap solid (rasio kontras
                5,49:1, lolos WCAG AA ≥4,5:1). Sebelumnya teks hijau muda
                di atas hijau gelap semi-transparan hanya 3,23:1. */}
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 min-h-11 bg-emerald-700 border border-emerald-700 rounded-xl text-white text-xs font-semibold">
              <ShieldCheck className="w-4 h-4 text-white shrink-0" />
              {/* S6.6: lencana mengikuti status nyata, bukan selalu
                  "Pesanan aktif" — pesanan selesai/dibatalkan sebelumnya
                  tetap berlabel aktif di halaman pelacakannya. */}
              <span>
                {currentOrder.status === "completed"
                  ? "Selesai"
                  : currentOrder.status === "cancelled"
                    ? "Dibatalkan"
                    : "Pesanan aktif"}
              </span>
            </div>
            <button
              onClick={onClose}
              aria-label="Tutup"
              className="p-2 min-h-11 min-w-11 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              title="Tutup Radar Pelacakan"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Daftar pesanan (v2.6.24): ganti strip pil horizontal — tiap baris
            menampilkan nama barang, tanggal, total, dan lencana status, jadi
            order lama tidak lagi tersembunyi di ujung kanan. Order yang
            dibatalkan ikut tampil (dengan lencana "Dibatalkan"). */}
        {orders.length > 1 && (
          <div className="bg-white border-b border-slate-200 px-4 py-3 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Pesanan ({orders.length})
              </span>
              <div className="flex items-center gap-1" role="group" aria-label="Filter pesanan">
                {(["all", "active", "completed", "cancelled"] as ListFilter[]).map((f) => (
                  <button
                    key={f}
                    onClick={() => setListFilter(f)}
                    aria-pressed={listFilter === f}
                    className={`px-2.5 py-1 min-h-8 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                      listFilter === f
                        ? "bg-[var(--brand)] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {LIST_FILTER_LABELS[f]} ({filterCounts[f]})
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {listedOrders.map((ord) => {
                const isSelected = ord.id === currentOrder?.id;
                const items = orderItems(ord);
                const mainTitle = items[0]?.name ?? ord.title;
                const extraCount = items.length - 1;
                return (
                  <button
                    key={ord.id}
                    onClick={() => setCurrentOrderId(ord.id)}
                    aria-pressed={isSelected}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-[var(--brand)] bg-emerald-50/60 shadow-xs"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <span className="shrink-0 w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600">
                      {getOrderIcon(ord.type)}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-bold text-slate-900 truncate">
                        {mainTitle}
                        {extraCount > 0 && (
                          <span className="font-semibold text-slate-500"> +{extraCount} item lain</span>
                        )}
                      </span>
                      <span className="block text-xs text-slate-500 truncate">
                        {ord.code} • {formatOrderDate(ord.createdAt)}
                      </span>
                    </span>
                    <span className="shrink-0 flex flex-col items-end gap-1">
                      <span className="text-sm font-bold text-slate-900 tabular-nums">{formatRupiah(ord.fare)}</span>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${statusBadgeClass(ord.status)}`}>
                        {LIST_STATUS_LABELS[ord.status] || ord.status}
                      </span>
                    </span>
                    {isSelected && (
                      <span className="shrink-0 text-[11px] font-bold text-[var(--brand)]">Dipilih</span>
                    )}
                  </button>
                );
              })}
              {listedOrders.length === 0 && (
                <p className="text-xs text-slate-500 py-2">Tidak ada pesanan pada filter ini.</p>
              )}
            </div>
          </div>
        )}

        {/* Main Body Split: Left Visual Map & Telemetry / Right Timeline Stages */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 z-tracking-grid grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT COLUMN: Live Map, Telemetry Dashboard & Driver Card (7 cols) */}
          <div className="lg:col-span-7 space-y-4 flex flex-col">
            {/* Live Map Box */}
            <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs relative">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                  <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                    Posisi armada
                  </span>
                </div>
              </div>

              {/* Free OpenStreetMap with real-time interpolated driver position */}
              <div className="rounded-xl overflow-hidden border border-slate-200 shadow-2xs relative">
                <FreeMap
                  pickup={pickupPoint}
                  dropoff={dropoffPoint}
                  // S6.6: marker driver HANYA bila driver benar-benar
                  // ditugaskan. Sebelumnya marker "Mitra Driver ZETA"
                  // selalu dirender di titik jemput (progress 0%) meski
                  // belum ada driver, sehingga labelnya menimpa label
                  // titik jemput ("Monumen Nasional (Monas)") dan Putar
                  // terlihat bisa diputar padahal tidak ada yang dilacak.
                  driverLocation={
                    hasDriver
                      ? {
                          lat: driverGps.lat,
                          lng: driverGps.lng,
                          name: currentOrder.driverName || "Mitra Driver ZETA",
                          vehicleType: currentOrder.type === "car" ? "car" : "motor",
                        }
                      : undefined
                  }
                  height="380px"
                  interactive={true}
                />
              </div>

              {/* Simulation Playbar & Controls */}
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    disabled={!hasDriver}
                    onClick={() => setIsPlaying(!isPlaying)}
                    aria-label={isPlaying ? "Jeda animasi posisi driver" : "Putar animasi posisi driver"}
                    className={`flex items-center gap-1.5 px-3 py-1.5 min-h-11 rounded-xl font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      isPlaying
                        ? "bg-amber-500 hover:bg-amber-600 text-white shadow-2xs"
                        : "bg-[var(--brand)] hover:bg-emerald-600 text-white shadow-2xs"
                    }`}
                  >
                    {isPlaying ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-white" />
                    )}
                    <span>
                      {isPlaying ? "Jeda" : "Putar"}
                    </span>
                  </button>

                  <button
                    disabled={!hasDriver}
                    onClick={() => {
                      setProgressPercent(0);
                      setIsPlaying(true);
                    }}
                    aria-label="Ulangi animasi dari awal"
                    className="p-1.5 min-h-11 min-w-11 flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Ulangi dari Awal"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>

                  <button
                    disabled={!hasDriver}
                    onClick={() =>
                      setSpeedMultiplier((prev) =>
                        prev === 1 ? 2 : prev === 2 ? 4 : 1,
                      )
                    }
                    className="px-2 py-1 min-h-11 min-w-11 bg-slate-100 hover:bg-slate-200 text-slate-700 font-mono font-bold rounded-lg text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Kecepatan animasi"
                    aria-label={`Kecepatan animasi ${speedMultiplier} kali`}
                  >
                    {speedMultiplier}x
                  </button>
                </div>

                {/* Progress Percentage Display */}
                <div className="flex items-center gap-2">
                  <div className="w-28 bg-slate-200 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-[var(--brand)] to-[var(--brand)] h-full transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                  <span className="font-mono font-bold text-slate-700 text-xs">
                    {Math.round(progressPercent)}%
                  </span>
                </div>
              </div>
            </div>

            {/* S3: metrik live disembunyikan sampai driver benar-benar
                ditugaskan — sebelum itu hanya status penugasan yang jujur,
                tanpa kecepatan/ETA/lalu lintas/jarak karangan. Sesudah
                driver ditugaskan pun setiap metrik digerbang oleh jarak
                rute yang diketahui (hasRouteDistance): tanpa jarak rute,
                kecepatan/lalu lintas/ETA menampilkan "—". */}
            {!hasDriver ? (
              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    Menunggu penugasan driver
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Kecepatan, estimasi tiba, dan kondisi lalu lintas akan
                    tampil setelah driver ditugaskan.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {/* ETA */}
                <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Estimasi Tiba
                  </span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-xl font-black text-[var(--brand)] font-mono tabular-nums">
                      {hasRouteDistance ? telemetry.etaMinutes : "—"}
                    </span>
                    {hasRouteDistance && (
                      <span className="text-xs font-bold text-slate-600">
                        Menit
                      </span>
                    )}
                  </div>
                  {hasRouteDistance ? (
                    <span className="text-xs text-emerald-600 font-semibold mt-1 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                      Tepat Waktu
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500 mt-1">
                      Estimasi belum tersedia
                    </span>
                  )}
                </div>

                {/* Distance Remaining */}
                <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Jarak Tersisa
                  </span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-xl font-black text-slate-900 font-mono tabular-nums">
                      {hasRouteDistance ? telemetry.distanceRemainingKm : "—"}
                    </span>
                    {hasRouteDistance && (
                      <span className="text-xs font-bold text-slate-600">km</span>
                    )}
                  </div>
                  {hasRouteDistance ? (
                    <span className="text-xs text-slate-500">
                      Total rute: {(currentOrder.distanceKm ?? 0).toFixed(1)} km
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500">
                      Jarak rute belum tersedia
                    </span>
                  )}
                </div>

                {/* Speed — S3: hanya tampil bila driver ditugaskan DAN
                    jarak rute diketahui. Tanpa jarak rute tidak ada dasar
                    untuk angka kecepatan apa pun: tampil "—". Angka yang
                    tampil adalah kecepatan model ETA (AVG_SPEED_KMH),
                    dilabeli sebagai perkiraan, bukan pembacaan GPS live. */}
                <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Kecepatan
                  </span>
                  {hasRouteDistance ? (
                    <>
                      <div className="flex items-baseline gap-1 mt-1">
                        <span className="text-xl font-black text-[var(--brand)] font-mono tabular-nums">
                          {progressPercent >= 100 ? 0 : AVG_SPEED_KMH}
                        </span>
                        <span className="text-xs font-bold text-slate-600">km/j</span>
                      </div>
                      <span className="text-xs text-slate-500">
                        Perkiraan dari estimasi rute
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="flex items-baseline gap-1 mt-1">
                        <span className="text-xl font-black text-slate-900 font-mono tabular-nums">
                          —
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">
                        Kecepatan belum tersedia
                      </span>
                    </>
                  )}
                </div>

                {/* Traffic Condition — S3: sama, digerbang oleh jarak rute.
                    Tanpa rute yang diketahui, kondisi lalu lintas tidak
                    bisa diklaim: tampil "—" / "Belum tersedia". */}
                <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Lalu Lintas
                  </span>
                  {hasRouteDistance ? (
                    <>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                        <span className="text-sm font-black text-slate-800">
                          Lancar
                        </span>
                      </div>
                      <span className="text-xs text-emerald-700 font-semibold mt-1">
                        Bebas Hambatan
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="flex items-baseline gap-1 mt-1">
                        <span className="text-xl font-black text-slate-900 font-mono tabular-nums">
                          —
                        </span>
                      </div>
                      <span className="text-xs text-slate-500 mt-1">
                        Belum tersedia
                      </span>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Courier / Driver Profile Card */}
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[var(--brand)] text-white font-black text-base flex items-center justify-center shadow-md relative shrink-0 overflow-hidden">
                  {currentOrder.driverName
                    ? currentOrder.driverName.charAt(0)
                    : "M"}
                  <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-tl bg-emerald-400 flex items-center justify-center text-slate-950">
                    <Check size={10} strokeWidth={4} aria-hidden="true" />
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-black text-slate-900 text-sm">
                      {currentOrder.driverName || "Belum ada driver"}
                    </h4>
                    <span className="text-xs bg-emerald-50 text-[var(--brand)] border border-emerald-200 px-1.5 py-0.2 rounded font-bold">
                      Mitra Resmi
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    {currentOrder.driverVehicle || "Menunggu penugasan driver"}
                  </p>
                </div>
              </div>

              {/* S10: aksi driver hanya tampil setelah driver benar-benar
                  ditugaskan. "Chat Driver" membuka percakapan dengan driver
                  pesanan ini (event zeta-open-chat, sama seperti chat
                  merchant di StorePage) — bukan daftar kontak chat umum. */}
              {hasDriver && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      onClose();
                      window.dispatchEvent(
                        new CustomEvent("zeta-open-chat", {
                          detail: { userId: currentOrder.driverId },
                        }),
                      );
                    }}
                    aria-label={`Chat dengan ${currentOrder.driverName || "driver"}`}
                    className="flex items-center gap-1.5 px-3 py-2 min-h-11 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4 text-[var(--brand)]" />
                    <span>Chat Driver</span>
                  </button>
                  <button
                    onClick={handleCallDriver}
                    aria-label={`Hubungi ${currentOrder.driverName || "driver"}`}
                    className="flex items-center gap-1.5 px-3 py-2 min-h-11 bg-[var(--brand)] hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                  >
                    <Phone className="w-4 h-4" />
                    <span>Hubungi</span>
                  </button>
                </div>
              )}
            </div>

            {/* Quick Location Waypoint Cards — R5: teks lokasi membungkus
                penuh (break-words), tanpa truncate/potongan. Sebelumnya
                `truncate` memotong nama/alamat jemput & tujuan. */}
            <div className="p-3.5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[var(--brand)] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-bold text-slate-400 block uppercase">
                    Titik Jemput / Asal
                  </span>
                  <p className="font-bold text-slate-900 break-words leading-relaxed">
                    {currentOrder.pickupLocation}
                  </p>
                </div>
              </div>
              <div className="border-t border-slate-100 pt-2 flex items-start gap-2.5">
                <Navigation className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-bold text-slate-400 block uppercase">
                    Destinasi / Alamat Tujuan
                  </span>
                  <p className="font-bold text-slate-900 break-words leading-relaxed">
                    {currentOrder.destinationLocation}
                  </p>
                </div>
              </div>
              {(currentOrder.type === "car" ||
                currentOrder.type === "ride" ||
                currentOrder.type === "send") && (
                <div className="border-t border-slate-100 pt-2 flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-bold text-slate-400 block uppercase">
                      Detail perjalanan
                    </span>
                    <p className="font-bold text-slate-900 break-words leading-relaxed">
                      {[
                        currentOrder.type === "car"
                          ? `${currentOrder.carClass === "xl" ? "XL (MPV)" : "Standard"} · ${currentOrder.passengerCount ?? 1} orang${currentOrder.luggage && currentOrder.luggage !== "none" ? ` · Bagasi: ${currentOrder.luggage === "1" ? "1 koper" : "2+ koper"}` : ""}`
                          : null,
                        currentOrder.type === "ride"
                          ? `Motor · 1 orang${currentOrder.smallBag ? " · Bawa tas kecil" : ""}`
                          : null,
                        currentOrder.type === "send" &&
                        currentOrder.packageDetails
                          ? `${currentOrder.packageDetails.packageType} · ${currentOrder.packageDetails.weightKg} kg${currentOrder.packageDetails.packageSize ? ` · ${currentOrder.packageDetails.packageSize}` : ""}${currentOrder.packageDetails.fragile ? " · Barang rapuh" : ""}${currentOrder.packageDetails.vehicle ? ` · ${currentOrder.packageDetails.vehicle === "mobil" ? "Mobil Box" : "Motor"}` : ""}`
                          : null,
                        currentOrder.scheduledFor
                          ? `Dijadwalkan ${new Date(currentOrder.scheduledFor).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`
                          : null,
                        currentOrder.promoCode
                          ? `Voucher ${currentOrder.promoCode}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Professional Multi-Stage Timeline & Summary (5 cols) */}
          <div className="lg:col-span-5 space-y-4 flex flex-col">
            {/* Delivery Progress Stages Stepper */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex-1 flex flex-col">
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
                <div>
                  <h3 className="font-black text-slate-900 text-sm tracking-tight">
                    Tahapan Progres Pengiriman
                  </h3>
                  <span className="text-xs text-slate-500">
                    Dari pesanan dibuat sampai diterima.
                  </span>
                </div>
                <span className="text-xs font-black uppercase tracking-wider text-[var(--brand)] bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  {STATUS_LABELS[currentOrder.status] || currentOrder.status}
                </span>
              </div>

              {/* Checkpoint Stepper */}
              <div className="space-y-5 relative before:absolute before:left-3.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200 flex-1">
                {stages.map((stage, idx) => {
                  return (
                    <div
                      key={stage.id}
                      className="relative flex items-start gap-3 group"
                    >
                      {/* Circle Indicator */}
                      <div
                        className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-all ${
                          stage.isCompleted
                            ? "bg-[var(--brand)] text-white shadow-xs"
                            : stage.isActive
                              ? "bg-[var(--brand)] text-white ring-4 ring-orange-100 animate-pulse"
                              : "bg-slate-100 border border-slate-300 text-slate-400"
                        }`}
                      >
                        {stage.isCompleted ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : stage.isActive ? (
                          <span className="w-2 h-2 rounded-full bg-white" />
                        ) : (
                          <span className="text-xs font-bold">
                            {idx + 1}
                          </span>
                        )}
                      </div>

                      {/* Content */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <h4
                            className={`text-xs font-bold leading-tight ${
                              stage.isActive
                                ? "text-[var(--brand)]"
                                : stage.isCompleted
                                  ? "text-slate-900"
                                  : "text-slate-500"
                            }`}
                          >
                            {stage.title}
                          </h4>
                          <span className="text-xs font-mono text-slate-400 shrink-0">
                            {stage.timestamp}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                          {stage.description}
                        </p>
                        {stage.location && (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-400 mt-1 font-medium bg-slate-50 px-1.5 py-0.5 rounded border border-slate-100">
                            <MapPin className="w-2.5 h-2.5 text-slate-400" />
                            <span className="break-words">
                              {stage.location}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Order Cost Box */}
              <div className="mt-5 pt-4 border-t border-slate-100 bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/80">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-600 font-medium">
                    Total yang dibayar:
                  </span>
                  <span className="font-mono font-black text-slate-900 text-sm tabular-nums">
                    {formatRupiah(currentOrder.fare)}
                  </span>
                </div>
              </div>
            </div>

            {/* Laporkan masalah (pembeli) — audit 19 Nov 2026 §7 GAP #6,
                mengikuti prototipe 03: tombol + form di detail pesanan,
                lalu daftar "Laporan saya". Status laporan hanya bisa
                diubah admin (open -> in_progress -> resolved). */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
              <div className="pb-3 mb-3 border-b border-slate-100">
                <h3 className="font-black text-slate-900 text-sm tracking-tight">
                  Laporkan masalah
                </h3>
                <span className="text-xs text-slate-500">
                  Ada masalah dengan pengiriman ini? Laporkan — toko dan
                  admin akan melihatnya di layar “Pesanan bermasalah”.
                </span>
              </div>

              {issueNotice && (
                <p
                  role="status"
                  className="text-xs font-semibold px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 mb-3"
                >
                  {issueNotice}
                </p>
              )}

              {openIssue ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {ISSUE_TYPE_LABELS[openIssue.type] ?? openIssue.type}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      {ISSUE_STATUS_LABELS[openIssue.status ?? "open"]}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed break-words">
                    “{openIssue.description}”
                  </p>
                  <p className="text-xs text-slate-500 mt-1.5">
                    {formatOrderDate(openIssue.createdAt)}
                    {openIssue.photo ? " · dengan foto bukti" : ""}
                  </p>
                  {openIssue.photo && (
                    <a
                      href={openIssue.photo}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-bold text-[var(--brand)] hover:underline"
                    >
                      Lihat foto bukti
                    </a>
                  )}
                  <p className="text-xs text-slate-500 mt-1.5">
                    Laporanmu sudah terkirim dan sedang ditindaklanjuti —
                    satu laporan terbuka per pesanan.
                  </p>
                </div>
              ) : canReportIssue(currentOrder) ? (
                reportOpen ? (
                  <form onSubmit={handleSubmitIssue} noValidate>
                    <label
                      htmlFor="zeta-issue-type"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Jenis masalah
                    </label>
                    <select
                      id="zeta-issue-type"
                      value={issueType}
                      onChange={(e) =>
                        setIssueType(e.target.value as IssueType)
                      }
                      className="w-full min-h-11 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[var(--brand)] focus:outline-none"
                    >
                      {ISSUE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {ISSUE_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>

                    <label
                      htmlFor="zeta-issue-desc"
                      className="block text-xs font-bold text-slate-700 mt-3 mb-1"
                    >
                      Keterangan masalah
                    </label>
                    <textarea
                      id="zeta-issue-desc"
                      value={issueDesc}
                      maxLength={500}
                      onChange={(e) => setIssueDesc(e.target.value)}
                      placeholder="Contoh: Kurir sudah 2 jam tidak bergerak dari titik terakhir, saya coba hubungi tapi tidak diangkat."
                      className="w-full min-h-28 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[var(--brand)] focus:outline-none resize-y"
                    />
                    <p
                      className={`text-xs text-right mt-1 ${issueDesc.length > 0 && issueDesc.length < 3 ? "text-rose-600 font-bold" : "text-slate-500"}`}
                    >
                      {issueDesc.length} / 500 karakter · minimal 3 karakter
                    </p>
                    {issueDesc.length > 0 && issueDesc.length < 3 && (
                      <p className="text-xs text-rose-600 font-semibold">
                        Keterangan masalah 3–500 karakter (aturan server yang
                        sama dengan laporan driver).
                      </p>
                    )}

                    <label className="block text-xs font-bold text-slate-700 mt-3 mb-1">
                      Foto bukti{" "}
                      <span className="font-normal text-slate-500">
                        (opsional)
                      </span>
                    </label>
                    <input
                      key={photoInputKey}
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        setIssuePhoto(f);
                        setIssuePhotoName(f?.name ?? "");
                      }}
                      className="block w-full text-xs text-slate-600 file:mr-2 file:px-3 file:py-2 file:min-h-11 file:rounded-xl file:border file:border-slate-200 file:bg-slate-100 file:text-xs file:font-bold file:text-slate-700 hover:file:bg-slate-200 cursor-pointer"
                    />
                    {issuePhotoName && (
                      <p className="text-xs text-slate-500 mt-1 truncate">
                        {issuePhotoName}
                      </p>
                    )}
                    {issuePhotoPreview && (
                      <img
                        src={issuePhotoPreview}
                        alt={`Pratinjau foto bukti: ${issuePhotoName}`}
                        className="mt-2 max-h-40 rounded-xl border border-slate-200 object-contain"
                      />
                    )}

                    <div className="flex gap-2 mt-4">
                      <button
                        type="submit"
                        disabled={issueBusy}
                        className="flex-1 min-h-11 px-4 py-2 bg-slate-900 hover:bg-[var(--brand)] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {issueBusy ? "Mengirim..." : "Kirim laporan"}
                      </button>
                      <button
                        type="button"
                        disabled={issueBusy}
                        onClick={() => {
                          setReportOpen(false);
                          setIssueDesc("");
                          setIssuePhoto(null);
                          setIssuePhotoName("");
                          setPhotoInputKey((k) => k + 1);
                          setIssueNotice("");
                        }}
                        className="flex-1 min-h-11 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                      >
                        Batal
                      </button>
                    </div>
                    <p className="text-xs text-slate-500 mt-2">
                      Laporan tersimpan dengan status awal “Menunggu
                      ditindaklanjuti”. Toko dan admin mendapat notifikasi.
                    </p>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setIssueNotice("");
                      setReportOpen(true);
                    }}
                    className="w-full min-h-11 px-4 py-2 bg-white border border-rose-300 text-rose-700 text-xs font-bold rounded-xl hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    ⚠ Laporkan masalah
                  </button>
                )
              ) : currentOrder.status === "cancelled" ? (
                <p className="text-xs text-slate-500 leading-relaxed">
                  Pesanan ini sudah dibatalkan — pesanan batal tidak dapat
                  dilaporkan.
                </p>
              ) : (
                <p className="text-xs text-slate-500 leading-relaxed">
                  Pelaporan masalah tersedia setelah pesanan dibayar, dalam
                  pengiriman, atau selesai.
                </p>
              )}

              {/* Laporan saya — semua laporan pembeli untuk pesanan ini,
                  beserta statusnya dari server. */}
              <div className="mt-4 pt-3 border-t border-slate-100">
                <h4 className="font-bold text-slate-900 text-sm">
                  Laporan saya
                </h4>
                <p className="text-xs text-slate-500 mb-2">
                  Status laporan hanya bisa diubah admin (Menunggu → Sedang
                  ditangani → Selesai + catatan penyelesaian).
                </p>
                {orderIssues.length === 0 ? (
                  <p className="text-xs text-slate-500 py-1">
                    Belum ada laporan untuk pesanan ini.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {orderIssues.map((issue) => (
                      <li
                        key={issue.id}
                        className="rounded-xl border border-slate-200 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {ISSUE_TYPE_LABELS[issue.type] ?? issue.type}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              issue.status === "resolved"
                                ? "bg-emerald-100 text-emerald-700"
                                : issue.status === "in_progress"
                                  ? "bg-sky-100 text-sky-700"
                                  : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {ISSUE_STATUS_LABELS[issue.status ?? "open"]}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed break-words">
                          “{issue.description}”
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          {formatOrderDate(issue.createdAt)}
                          {issue.photo ? " · dengan foto bukti" : ""}
                        </p>
                        {issue.photo && (
                          <a
                            href={issue.photo}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-bold text-[var(--brand)] hover:underline"
                          >
                            Lihat foto bukti
                          </a>
                        )}
                        {issue.status === "resolved" &&
                          issue.resolutionNote && (
                            <p className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 mt-2">
                              <b className="text-slate-900">
                                Catatan admin:
                              </b>{" "}
                              <span className="text-slate-600">
                                {issue.resolutionNote}
                              </span>
                            </p>
                          )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    {callOpen && (
      <DriverCallScreen
        driverName={currentOrder.driverName || "Driver"}
        driverVehicle={currentOrder.driverVehicle}
        orderType={currentOrder.type}
        audioContext={callAudioContext}
        onClose={() => {
          setCallOpen(false);
          setCallAudioContext(null);
        }}
      />
    )}
    </>
  );
};
