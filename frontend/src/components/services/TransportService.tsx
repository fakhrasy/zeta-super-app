import { LocationSearch } from "../common/LocationSearch";
import { rideDistance, validateRide } from "../../utils/locations";
import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  Bike,
  Briefcase,
  CalendarClock,
  Car,
  CheckCircle2,
  AlertCircle,
  Navigation,
  Package,
  ShieldCheck,
  TicketPercent,
  Truck,
  Users,
  X,
} from "lucide-react";
import {
  JAKARTA_LOCATIONS,
  calculateFare,
  formatRupiah,
  generateBookingCode,
  applyPromoCode,
  resolveLocationPoint,
} from "../../utils/pricing";
import { serverState } from "../../utils/server";
import type { UnifiedOrder, UserProfile } from "../../types";
import { FreeMap } from "../common/FreeMap";
import type { MapPoint } from "../common/FreeMap";
import { OrderSteps } from "../common/OrderSteps";
import "../../ratings.css";

/** Pilihan tip untuk driver/kurir (opsional): 0–Rp10.000, kelipatan Rp500. */
export const TIP_OPTIONS = [0, 2000, 5000, 10000];

export type TransportMode = "ride" | "car" | "send";

interface TransportServiceProps {
  /** Mode awal saat halaman dibuka (kartu beranda / tab nav masuk ke sini). */
  initialMode?: TransportMode;
  onCreateOrder: (order: UnifiedOrder) => Promise<boolean | undefined>;
}

// Geocoding balik Photon (langsung, tanpa proxy — sama seperti jalur
// cadangan LocationSearch). Dipakai chip "Lokasi saya" (GPS).
async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<{ name: string; address: string } | null> {
  try {
    const r = await fetch(
      `https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!r.ok) return null;
    const j = await r.json();
    const f = j?.features?.[0];
    if (!f) return null;
    const p = f.properties || {};
    const name = p.name || p.street || "Lokasi saya (GPS)";
    const address =
      [p.street, p.district, p.city, p.postcode].filter(Boolean).join(", ") ||
      "Lokasi dari GPS";
    return { name, address };
  } catch {
    return null;
  }
}

const MODE_META: Record<
  TransportMode,
  { title: string; short: string; steps: string[] }
> = {
  ride: {
    title: "ZetaRide",
    short: "Motor",
    steps: ["Perjalanan", "Pembayaran", "Selesai"],
  },
  car: {
    title: "ZetaCar",
    short: "Mobil",
    steps: ["Perjalanan", "Pembayaran", "Selesai"],
  },
  send: {
    title: "ZetaSend",
    short: "Kirim",
    steps: ["Pengiriman", "Pembayaran", "Selesai"],
  },
};

export const TransportService: React.FC<TransportServiceProps> = ({
  initialMode = "ride",
  onCreateOrder,
}) => {
  const [mode, setMode] = useState<TransportMode>(initialMode);
  // Masuk lewat kartu beranda / tab nav lain mengganti mode halaman ini
  // (rute & isian tetap tersimpan — tidak ada lagi reset saat pindah tab).
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // Saldo ZetaPay akun yang sedang masuk (untuk pemilih pembayaran).
  // serverState dibaca ulang tiap render + saat data server berubah.
  const [, setServerTick] = useState(0);
  useEffect(() => {
    const sync = () => setServerTick((t) => t + 1);
    window.addEventListener("zeta-server-data", sync);
    return () => window.removeEventListener("zeta-server-data", sync);
  }, []);
  const serverUser = serverState().user as UserProfile | null;

  const [pickupReady, setPickupReady] = useState(true);
  const [dropoffReady, setDropoffReady] = useState(true);

  const initialPickup =
    initialMode === "send"
      ? JAKARTA_LOCATIONS.find((l) => l.id === "monas") || JAKARTA_LOCATIONS[1]
      : JAKARTA_LOCATIONS.find((l) => l.id === "sudirman") ||
        JAKARTA_LOCATIONS[0];
  const initialDropoff =
    initialMode === "send"
      ? JAKARTA_LOCATIONS.find((l) => l.id === "tebet") || JAKARTA_LOCATIONS[5]
      : JAKARTA_LOCATIONS.find((l) => l.id === "gi") || JAKARTA_LOCATIONS[2];

  const [pickupPoint, setPickupPoint] = useState<MapPoint>({
    lat: initialPickup.lat,
    lng: initialPickup.lng,
    name: initialPickup.name,
    address: initialPickup.address,
  });
  const [dropoffPoint, setDropoffPoint] = useState<MapPoint>({
    lat: initialDropoff.lat,
    lng: initialDropoff.lng,
    name: initialDropoff.name,
    address: initialDropoff.address,
  });

  const [customerName, setCustomerName] = useState<string>(
    serverUser?.name || "Fakhri Rasyid",
  );
  const [customerPhone, setCustomerPhone] = useState<string>(
    serverUser?.phone || "0812-4411-9022",
  );
  const [notes, setNotes] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [successBookingCode, setSuccessBookingCode] = useState<string>("");
  const [tip, setTip] = useState<number>(0);
  const [gpsStatus, setGpsStatus] = useState<string>("");

  // Detail perjalanan (motor/mobil).
  const [carClass, setCarClass] = useState<"standard" | "xl">("standard");
  const [passengerCount, setPassengerCount] = useState<number>(1);
  const [luggage, setLuggage] = useState<"none" | "1" | "2+">("none");
  const [smallBag, setSmallBag] = useState<boolean>(false);

  // Detail kirim paket.
  const [senderName, setSenderName] = useState<string>(
    serverUser?.name || "Fakhri Rasyid",
  );
  const [senderPhone, setSenderPhone] = useState<string>(
    serverUser?.phone || "0812-4411-9022",
  );
  const [recipientName, setRecipientName] =
    useState<string>("Nabil Nurfadillah");
  const [recipientPhone, setRecipientPhone] =
    useState<string>("0857-3321-9988");
  const [packageType, setPackageType] = useState<string>("Dokumen & Berkas");
  const [weightKg, setWeightKg] = useState<number>(2);
  const [packageSize, setPackageSize] = useState<
    "Dokumen" | "Kecil" | "Sedang" | "Besar"
  >("Dokumen");
  const [fragile, setFragile] = useState<boolean>(false);
  const [sendVehicle, setSendVehicle] = useState<"motor" | "mobil">("motor");

  // Jadwal keberangkatan / pengiriman — TETAP ADA (jangan dihapus).
  const [scheduleMode, setScheduleMode] = useState<"now" | "later">("now");
  const [scheduledDate, setScheduledDate] = useState<string>("");
  const [scheduledTime, setScheduledTime] = useState<string>("");
  const [bookedSchedule, setBookedSchedule] = useState<string>("");

  // Voucher + pembayaran.
  const [voucherCode, setVoucherCode] = useState<string>("");
  const [appliedVoucher, setAppliedVoucher] = useState<string | null>(null);
  const [voucherError, setVoucherError] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<"zetapay" | "qris">(
    "zetapay",
  );
  const zetaPayBalance = serverUser?.zetaPayBalance ?? 0;

  const distanceKm = useMemo(() => {
    return rideDistance(pickupPoint, dropoffPoint);
  }, [pickupPoint, dropoffPoint]);

  const estimatedFare = useMemo(() => {
    if (mode === "send") return calculateFare("send", distanceKm, weightKg);
    return calculateFare(
      mode === "ride" ? "ride" : "car",
      distanceKm,
      1,
      carClass,
    );
  }, [mode, distanceKm, weightKg, carClass]);

  // Voucher (ZETAPROMO/DISKON50) memotong tarif dasar; dihitung ulang live
  // supaya tetap benar bila jarak/berat berubah setelah kode dipakai. Server
  // menghitung ulang potongan yang sama saat pesanan dibuat.
  const voucherDiscount = useMemo(() => {
    if (!appliedVoucher) return 0;
    const result = applyPromoCode(appliedVoucher, estimatedFare);
    return result.valid ? result.discountAmount : 0;
  }, [appliedVoucher, estimatedFare]);

  // Total yang dibayar = tarif dasar − voucher + tip. Tip dikirim terpisah
  // di payload (`tip`) agar server bisa memvalidasi dan driver/kurir bisa
  // melihatnya; fare yang dikirim sudah termasuk tip supaya pembayaran
  // menagih total yang sama.
  const totalFare = estimatedFare - voucherDiscount + tip;

  // Waktu tempuh rute (bukan waktu jemput driver — driver baru dicari
  // setelah pembayaran, jadi jangan tampilkan angka jemput sebelum pesan).
  const estimatedMinutes = useMemo(
    () =>
      mode === "send"
        ? Math.max(10, Math.round(distanceKm * 4))
        : Math.max(5, Math.round(distanceKm * 3.5)),
    [mode, distanceKm],
  );

  // Harga akhir per baris strip banding (setelah voucher, bila dipakai).
  const discountedFare = (base: number) => {
    if (!appliedVoucher) return base;
    const r = applyPromoCode(appliedVoucher, base);
    return r.valid ? base - r.discountAmount : base;
  };

  const handleMapSelect = (
    type: "pickup" | "dropoff",
    lat: number,
    lng: number,
    name?: string,
  ) => {
    if (type === "pickup") {
      setPickupReady(true);
      setPickupPoint({
        lat,
        lng,
        name: name || `Titik Jemput (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        address: "Lokasi dipilih langsung lewat peta",
      });
    } else {
      setDropoffReady(true);
      setDropoffPoint({
        lat,
        lng,
        name: name || `Titik Tujuan (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        address: "Lokasi tujuan dipilih lewat peta",
      });
    }
  };

  const maxPassengers = mode === "ride" ? 1 : carClass === "xl" ? 6 : 4;

  const todayStr = useMemo(() => {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }, []);

  const formatScheduled = (iso: string) =>
    new Date(iso).toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  const scheduledForIso = useMemo(() => {
    if (scheduleMode !== "later" || !scheduledDate || !scheduledTime)
      return null;
    const d = new Date(`${scheduledDate}T${scheduledTime}:00`);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }, [scheduleMode, scheduledDate, scheduledTime]);

  const handleModeChange = (next: TransportMode) => {
    setMode(next);
    setErrorMessage("");
    if (next === "ride") {
      setPassengerCount(1);
    }
  };

  const handleCarClassChange = (cls: "standard" | "xl") => {
    setCarClass(cls);
    if (cls === "standard" && passengerCount > 4) setPassengerCount(4);
  };

  const handleApplyVoucher = () => {
    const result = applyPromoCode(voucherCode, estimatedFare);
    if (result.valid) {
      setAppliedVoucher(voucherCode.trim().toUpperCase());
      setVoucherError("");
    } else {
      setVoucherError(result.message || "Kode promo tidak valid.");
    }
  };

  const handleQuickPlace = (kind: "rumah" | "kampus" | "sudirman") => {
    const point =
      kind === "sudirman"
        ? JAKARTA_LOCATIONS.find((l) => l.id === "sudirman")!
        : resolveLocationPoint(
            kind === "rumah"
              ? "Jl. Kebon Sirih No. 45, Menteng, Jakarta Pusat 10340"
              : "Cyber University",
          );
    setPickupPoint({
      lat: point.lat,
      lng: point.lng,
      name: kind === "rumah" ? "Rumah (Alamat tersimpan)" : point.name,
      address: point.address,
    });
    setPickupReady(true);
    setErrorMessage("");
  };

  // Chip "Lokasi saya": isi jemput dari GPS HP. Izin ditolak / GPS tidak
  // tersedia → fallback ke alamat Rumah, bukan jalan buntu.
  const handleUseGps = () => {
    if (!("geolocation" in navigator)) {
      setGpsStatus("Perangkat ini tidak mendukung lokasi GPS.");
      return;
    }
    setGpsStatus("Mendeteksi lokasi Anda…");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const rev = await reverseGeocode(lat, lng);
        setPickupPoint({
          lat,
          lng,
          name: rev?.name || "Lokasi saya (GPS)",
          address: rev?.address || "Lokasi dari GPS",
        });
        setPickupReady(true);
        setGpsStatus(
          rev
            ? `Jemput diisi dari GPS: ${rev.name}.`
            : "Jemput diisi dari GPS.",
        );
        setErrorMessage("");
      },
      () => {
        handleQuickPlace("rumah");
        setGpsStatus(
          "Izin lokasi ditolak — dipakai alamat Rumah. Aktifkan izin lokasi di browser bila ingin pakai GPS.",
        );
      },
      { timeout: 10000, maximumAge: 60000 },
    );
  };

  // Tukar jemput ↔ tujuan: benar-benar membalik rute (nilai + pin peta
  // + garis rute). Jarak simetris, jadi tarif tidak berubah.
  const handleSwapRoute = () => {
    setPickupPoint(dropoffPoint);
    setDropoffPoint(pickupPoint);
    setPickupReady(dropoffReady);
    setDropoffReady(pickupReady);
    setErrorMessage("");
  };

  const validateSchedule = (): string | undefined => {
    if (scheduleMode !== "later") return undefined;
    if (!scheduledForIso) {
      return mode === "send"
        ? "Pilih tanggal dan jam pengiriman."
        : "Pilih tanggal dan jam keberangkatan.";
    }
    if (new Date(scheduledForIso).getTime() < Date.now() + 30 * 60 * 1000) {
      return "Jadwal minimal 30 menit dari sekarang.";
    }
    return undefined;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    const routeError = validateRide(
      pickupPoint,
      dropoffPoint,
      pickupReady && dropoffReady,
    );
    if (routeError) {
      setErrorMessage(routeError);
      return;
    }

    if (mode === "send") {
      if (!Number.isFinite(weightKg) || weightKg <= 0) {
        setErrorMessage("Berat paket harus lebih dari 0 kg.");
        return;
      }
      if (!senderName || !senderPhone || !recipientName || !recipientPhone) {
        setErrorMessage("Lengkapi data pengirim dan penerima paket");
        return;
      }
    } else if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMessage("Silakan lengkapi nama dan nomor telepon pemesan");
      return;
    }

    const scheduleError = validateSchedule();
    if (scheduleError) {
      setErrorMessage(scheduleError);
      return;
    }
    const scheduledFor = scheduledForIso ?? undefined;

    if (mode === "send") {
      const code = generateBookingCode("SEND");
      const newOrder: UnifiedOrder = {
        id: `ord-${Date.now()}`,
        code,
        type: "send",
        title: `ZetaSend: ${packageType}`,
        pickupLocation: pickupPoint.name || "Titik Pengirim",
        destinationLocation: dropoffPoint.name || "Titik Penerima",
        pickupCoordinates: pickupPoint,
        destinationCoordinates: dropoffPoint,
        distanceKm,
        fare: totalFare,
        tip,
        paymentMethod,
        scheduledFor,
        promoCode: appliedVoucher ?? undefined,
        status: "pending",
        createdAt: "Baru saja",
        customerName: senderName,
        customerPhone: senderPhone,
        notes: notes.trim() || undefined,
        packageDetails: {
          weightKg,
          packageType,
          recipientName,
          recipientPhone,
          packageSize,
          fragile,
          vehicle: sendVehicle,
        },
      };
      if (!(await onCreateOrder(newOrder))) {
        setErrorMessage("Pesanan gagal disimpan. Periksa pesan server.");
        return;
      }
      setBookedSchedule(scheduledFor ?? "");
      setSuccessBookingCode(code);
      return;
    }

    const code = generateBookingCode(mode === "ride" ? "RIDE" : "CAR");
    const newOrder: UnifiedOrder = {
      id: `ord-${Date.now()}`,
      code,
      type: mode,
      title:
        mode === "ride"
          ? "Perjalanan ZetaRide (Motor)"
          : carClass === "xl"
            ? "Perjalanan ZetaCar XL (MPV)"
            : "Perjalanan ZetaCar (Mobil)",
      pickupLocation: pickupPoint.name || "Titik Jemput",
      destinationLocation: dropoffPoint.name || "Titik Tujuan",
      pickupCoordinates: pickupPoint,
      destinationCoordinates: dropoffPoint,
      distanceKm,
      fare: totalFare,
      tip,
      paymentMethod,
      carClass: mode === "car" ? carClass : undefined,
      passengerCount,
      luggage: mode === "car" ? luggage : undefined,
      smallBag: mode === "ride" ? smallBag : undefined,
      scheduledFor,
      promoCode: appliedVoucher ?? undefined,
      status: "pending",
      createdAt: "Baru saja",
      customerName,
      customerPhone,
      notes: notes.trim() || undefined,
    };
    if (!(await onCreateOrder(newOrder))) {
      setErrorMessage("Pesanan gagal disimpan. Periksa pesan server.");
      return;
    }
    setBookedSchedule(scheduledFor ?? "");
    setSuccessBookingCode(code);
  };

  const resetAfterSuccess = () => {
    setSuccessBookingCode("");
    setTip(0);
    setBookedSchedule("");
    setAppliedVoucher(null);
    setVoucherCode("");
    setVoucherError("");
  };

  const submitLabel =
    mode === "send"
      ? scheduleMode === "later"
        ? "Jadwalkan Pengiriman"
        : "Panggil Kurir ZetaSend"
      : `Pesan ${
          mode === "ride"
            ? "ZetaRide"
            : carClass === "xl"
              ? "ZetaCar XL"
              : "ZetaCar"
        } ${scheduleMode === "later" ? "Terjadwal" : "Sekarang"}`;

  const zetaPayInsufficient =
    serverUser !== null && zetaPayBalance < totalFare;

  // Saldo ZetaPay kurang → pindah otomatis ke QRIS supaya pesanan tidak
  // dibuat lalu gagal di dialog bayar (server juga menolaknya).
  useEffect(() => {
    if (paymentMethod === "zetapay" && zetaPayInsufficient)
      setPaymentMethod("qris");
  }, [paymentMethod, zetaPayInsufficient]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--brand)] mb-1">
            <span className="whitespace-nowrap">Transportasi On-Demand</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap text-slate-500 font-normal">
              Armada Mitra Terlatih
            </span>
          </div>
          <h2 className="font-bold text-slate-900 text-[clamp(1.375rem,2.5vw,1.875rem)]">
            Transportasi
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Motor, Mobil, dan Kirim barang dalam satu tempat. Rute dan jadwal
            tetap tersimpan saat pindah layanan. Maksimal 30 km per perjalanan.
          </p>
        </div>

        {/* Pemilih layanan: Motor / Mobil / Kirim barang */}
        <div className="grid grid-cols-3 gap-2 w-full md:w-auto md:shrink-0">
          <button
            type="button"
            aria-pressed={mode === "ride"}
            onClick={() => handleModeChange("ride")}
            className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
              mode === "ride"
                ? "border-[var(--brand)] bg-emerald-50/70 shadow-xs"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Bike className="w-4 h-4 text-[var(--brand)]" />
              Motor
            </span>
            <span className="block text-xs text-slate-500 mt-0.5">
              1 penumpang
            </span>
            <span className="block text-xs font-mono font-bold text-[var(--brand)] mt-0.5">
              mulai Rp 9.000
            </span>
          </button>

          <button
            type="button"
            aria-pressed={mode === "car"}
            onClick={() => handleModeChange("car")}
            className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
              mode === "car"
                ? "border-[var(--brand)] bg-emerald-50/70 shadow-xs"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Car className="w-4 h-4 text-[var(--brand)]" />
              Mobil
            </span>
            <span className="block text-xs text-slate-500 mt-0.5">
              s.d. 6 penumpang
            </span>
            <span className="block text-xs font-mono font-bold text-[var(--brand)] mt-0.5">
              mulai Rp 18.000
            </span>
          </button>

          <button
            type="button"
            aria-pressed={mode === "send"}
            onClick={() => handleModeChange("send")}
            className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
              mode === "send"
                ? "border-[var(--brand)] bg-emerald-50/70 shadow-xs"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Package className="w-4 h-4 text-[var(--brand)]" />
              Kirim
            </span>
            <span className="block text-xs text-slate-500 mt-0.5">
              Paket &amp; dokumen
            </span>
            <span className="block text-xs font-mono font-bold text-[var(--brand)] mt-0.5">
              mulai Rp 10.000
            </span>
          </button>
        </div>
      </div>

      <div className="pt-5">
        <OrderSteps
          current={successBookingCode ? 1 : 0}
          steps={MODE_META[mode].steps}
        />
      </div>

      {successBookingCode ? (
        <div className="py-8 text-center max-w-lg mx-auto">
          <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-bold text-slate-900 mb-1">
            Pesanan dibuat — selesaikan pembayaran agar diproses
          </h3>
          <p className="text-sm text-slate-600 mb-4">
            {mode === "send" ? "Resi Pelacakan: " : "Kode Booking: "}
            <span className="font-mono font-semibold text-slate-900">
              {successBookingCode}
            </span>
          </p>
          <p className="text-xs text-slate-500 mb-4">
            Pembayaran belum selesai. Selesaikan pembayaran dalam 30 menit —
            setelah itu {mode === "send" ? "kurir" : "driver"} baru bisa
            menerima pesanan Anda.
          </p>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-left text-xs text-slate-600 space-y-2 mb-6">
            {mode === "send" ? (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-500">Jenis Barang:</span>
                  <span className="font-semibold text-slate-800">
                    {packageType} ({weightKg} kg)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Ukuran paket:</span>
                  <span className="font-semibold text-slate-800">
                    {packageSize}
                    {fragile ? " · Barang rapuh" : ""}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Kendaraan kurir:</span>
                  <span className="font-semibold text-slate-800">
                    {sendVehicle === "motor" ? "Motor" : "Mobil Box"}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-500">Layanan:</span>
                  <span className="font-semibold text-slate-800">
                    {mode === "ride"
                      ? "ZetaRide"
                      : carClass === "xl"
                        ? "ZetaCar XL"
                        : "ZetaCar"}
                  </span>
                </div>
                {mode === "car" && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      Kelas &amp; penumpang:
                    </span>
                    <span className="font-semibold text-slate-800">
                      {carClass === "xl" ? "XL (MPV)" : "Standard"} ·{" "}
                      {passengerCount} orang
                    </span>
                  </div>
                )}
                {mode === "ride" && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Penumpang:</span>
                    <span className="font-semibold text-slate-800">
                      1 orang{smallBag ? " · bawa tas kecil" : ""}
                    </span>
                  </div>
                )}
                {mode === "car" && luggage !== "none" && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Bagasi:</span>
                    <span className="font-semibold text-slate-800">
                      {luggage === "1" ? "1 koper" : "2+ koper"}
                    </span>
                  </div>
                )}
              </>
            )}
            {bookedSchedule && (
              <div className="flex justify-between">
                <span className="text-slate-500">Dijadwalkan:</span>
                <span className="font-semibold text-slate-800">
                  {formatScheduled(bookedSchedule)}
                </span>
              </div>
            )}
            {appliedVoucher && voucherDiscount > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">
                  Voucher {appliedVoucher}:
                </span>
                <span className="font-semibold text-emerald-700 tabular-nums">
                  −{formatRupiah(voucherDiscount)}
                </span>
              </div>
            )}
            {mode === "send" && (
              <div className="flex justify-between">
                <span className="text-slate-500">Penerima:</span>
                <span className="font-medium text-slate-800">
                  {recipientName} ({recipientPhone})
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">Rute:</span>
              <span className="font-medium text-slate-800">
                {pickupPoint.name} menuju {dropoffPoint.name}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">
                {mode === "send" ? "Biaya kirim:" : "Estimasi Biaya:"}
              </span>
              <span className="font-bold text-slate-800 tabular-nums">
                {formatRupiah(estimatedFare)}
              </span>
            </div>
            {tip > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">
                  Tip untuk {mode === "send" ? "kurir" : "driver"}:
                </span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {formatRupiah(tip)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">Bayar pakai:</span>
              <span className="font-semibold text-slate-800">
                {paymentMethod === "zetapay" ? "ZetaPay" : "QRIS"}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2">
              <span className="text-slate-500">Total yang dibayar:</span>
              <span className="font-bold text-[var(--brand)] tabular-nums">
                {formatRupiah(totalFare)}
              </span>
            </div>
          </div>
          <ol className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-left text-xs text-slate-600 space-y-1.5 mb-6 list-decimal list-inside">
            <li>Selesaikan pembayaran (batas 30 menit).</li>
            <li>
              {mode === "send" ? "Kurir" : "Driver"} menerima pesanan, lalu
              menuju titik jemput.
            </li>
            <li>
              {mode === "send" ? "Kurir" : "Driver"} tiba dan{" "}
              {mode === "send"
                ? "mengantar paket ke penerima."
                : "mengantar Anda ke tujuan."}
            </li>
            <li>Konfirmasi terima setelah {mode === "send" ? "paket sampai." : "tiba di tujuan."}</li>
          </ol>
          <button
            type="button"
            onClick={resetAfterSuccess}
            className="min-h-11 px-5 py-3 bg-[var(--brand)] text-white font-medium text-sm rounded-lg hover:bg-[var(--brand-hover)] transition-colors"
          >
            {mode === "send" ? "Kirim Paket Lain" : "Buat Pesanan Lainnya"}
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8"
        >
          {/* Form Left: Route inputs */}
          <div className="lg:col-span-7 space-y-5">
            <div>
              <span className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Lokasi cepat — isi titik jemput
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleUseGps}
                  className="min-h-9 px-3 py-1.5 rounded-full border border-[var(--brand)] bg-emerald-50/70 text-xs font-semibold text-[var(--brand)] hover:border-[var(--brand)] transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5" />
                    Lokasi saya
                  </span>
                </button>
                {(
                  [
                    { kind: "rumah", label: "Rumah" },
                    { kind: "kampus", label: "Kampus" },
                    { kind: "sudirman", label: "Stasiun Sudirman" },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.kind}
                    type="button"
                    onClick={() => handleQuickPlace(c.kind)}
                    className="min-h-9 px-3 py-1.5 rounded-full border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:border-[var(--brand)] hover:text-[var(--brand)] transition-colors"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-1.5">
                {gpsStatus ||
                  "Rumah memakai alamat tersimpan di akun; Kampus memakai lokasi Cyber University; Lokasi saya memakai GPS perangkat Anda."}
              </p>
            </div>
            <LocationSearch
              label={mode === "send" ? "Titik Penjemputan" : "Titik Penjemputan"}
              value={pickupPoint}
              onDirty={() => setPickupReady(false)}
              onSelect={(p) => {
                setPickupPoint(p);
                setPickupReady(true);
                setErrorMessage("");
              }}
            />
            <div className="flex justify-end -my-2">
              <button
                type="button"
                onClick={handleSwapRoute}
                aria-label="Tukar titik jemput dan tujuan"
                className="flex min-h-9 items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:border-[var(--brand)] hover:text-[var(--brand)] transition-colors"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                Tukar jemput–tujuan
              </button>
            </div>
            <LocationSearch
              label="Titik Tujuan"
              value={dropoffPoint}
              onDirty={() => setDropoffReady(false)}
              onSelect={(p) => {
                setDropoffPoint(p);
                setDropoffReady(true);
                setErrorMessage("");
              }}
            />
            <p className="text-xs text-slate-500">
              Ketik alamat lalu klik Cari dan pilih hasilnya. Data lokasi ©{" "}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
              >
                OpenStreetMap
              </a>
              , pencarian oleh Photon. Estimasi jarak menggunakan koordinat
              dengan faktor jalan 1,3, bukan rute jalan aktual.
              {mode === "send" ? " Maksimal pengiriman 30 km." : ""}
            </p>
            {validateRide(
              pickupPoint,
              dropoffPoint,
              pickupReady && dropoffReady,
            ) && (
              <p role="alert" className="z-route-warning">
                {validateRide(
                  pickupPoint,
                  dropoffPoint,
                  pickupReady && dropoffReady,
                )}
              </p>
            )}

            {mode === "send" ? (
              <>
                {/* Pengirim */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Nama Pengirim
                    </label>
                    <input
                      type="text"
                      placeholder="Fakhri Rasyid"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Nomor HP Pengirim
                    </label>
                    <input
                      type="text"
                      placeholder="0812-xxxx-xxxx"
                      value={senderPhone}
                      onChange={(e) => setSenderPhone(e.target.value)}
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)] font-mono"
                    />
                  </div>
                </div>
                {/* Penerima */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Nama Penerima
                    </label>
                    <input
                      type="text"
                      placeholder="Nabil Nurfadillah"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Nomor HP Penerima
                    </label>
                    <input
                      type="text"
                      placeholder="0857-xxxx-xxxx"
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)] font-mono"
                    />
                  </div>
                </div>
                {/* Kategori + berat */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Kategori Paket
                    </label>
                    <select
                      value={packageType}
                      onChange={(e) => setPackageType(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
                    >
                      {[
                        "Dokumen & Berkas",
                        "Paket Kecil / Pakaian",
                        "Makanan Kering",
                        "Barang Pecah Belah",
                      ].map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Perkiraan Berat
                      </label>
                      <span className="text-xs font-bold text-slate-900 font-mono">
                        {weightKg} Kilogram
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={20}
                      step={1}
                      value={weightKg}
                      aria-label="Perkiraan berat paket dalam kilogram"
                      onChange={(e) => setWeightKg(Number(e.target.value))}
                      className="w-full accent-[var(--brand)] cursor-pointer"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Nama Pemesan
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Fakhri Rasyid"
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Nomor Telepon
                    </label>
                    <input
                      type="text"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="0812-xxxx-xxxx"
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)] font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Catatan Lokasi Jemput (Opsional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Menunggu di lobi barat depan gerai kopi"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
                  />
                </div>
              </>
            )}

            {/* Detail layanan */}
            <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              {mode === "ride" ? (
                <>
                  <p className="text-sm font-semibold text-slate-900">
                    1 penumpang · helm disediakan
                  </p>
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-sm text-slate-700">
                      Bawa tas kecil
                    </span>
                    <input
                      type="checkbox"
                      checked={smallBag}
                      onChange={(e) => setSmallBag(e.target.checked)}
                      className="w-5 h-5 accent-[var(--brand)]"
                    />
                  </label>
                </>
              ) : mode === "car" ? (
                <>
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Kelas mobil
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        aria-pressed={carClass === "standard"}
                        onClick={() => handleCarClassChange("standard")}
                        className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                          carClass === "standard"
                            ? "border-[var(--brand)] bg-emerald-50/70"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <span className="block text-sm font-semibold text-slate-900">
                          Standard
                        </span>
                        <span className="block text-xs text-slate-500">
                          Sedan · s.d. 4 penumpang
                        </span>
                        <span className="block text-xs font-mono font-bold text-[var(--brand)] mt-0.5">
                          mulai Rp 18.000
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={carClass === "xl"}
                        onClick={() => handleCarClassChange("xl")}
                        className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                          carClass === "xl"
                            ? "border-[var(--brand)] bg-emerald-50/70"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <span className="block text-sm font-semibold text-slate-900">
                          XL
                        </span>
                        <span className="block text-xs text-slate-500">
                          MPV · s.d. 6 penumpang
                        </span>
                        <span className="block text-xs font-mono font-bold text-[var(--brand)] mt-0.5">
                          mulai Rp 27.000
                        </span>
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-slate-700 flex items-center gap-2">
                      <Users className="w-4 h-4 text-slate-500" />
                      Jumlah penumpang
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Kurangi penumpang"
                        disabled={passengerCount <= 1}
                        onClick={() =>
                          setPassengerCount((v) => Math.max(1, v - 1))
                        }
                        className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-lg font-bold text-slate-700 disabled:opacity-40 hover:border-[var(--brand)]"
                      >
                        −
                      </button>
                      <span className="w-6 text-center font-bold tabular-nums text-slate-900">
                        {passengerCount}
                      </span>
                      <button
                        type="button"
                        aria-label="Tambah penumpang"
                        disabled={passengerCount >= maxPassengers}
                        onClick={() =>
                          setPassengerCount((v) =>
                            Math.min(maxPassengers, v + 1),
                          )
                        }
                        className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-lg font-bold text-slate-700 disabled:opacity-40 hover:border-[var(--brand)]"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">
                    Jumlah penumpang tidak mengubah tarif — info untuk driver.
                  </p>
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Bagasi
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {(["none", "1", "2+"] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          aria-pressed={luggage === v}
                          onClick={() => setLuggage(v)}
                          className={`min-h-9 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors ${
                            luggage === v
                              ? "border-[var(--brand)] bg-emerald-50/70 text-[var(--brand)]"
                              : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <Briefcase className="w-3.5 h-3.5" />
                            {v === "none"
                              ? "Tanpa bagasi"
                              : v === "1"
                                ? "1 koper"
                                : "2+ koper"}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Ukuran paket
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          { v: "Dokumen", d: "Amplop / map" },
                          { v: "Kecil", d: "Kotak kecil" },
                          { v: "Sedang", d: "Kotak sedang" },
                          { v: "Besar", d: "Kotak besar" },
                        ] as const
                      ).map((s) => (
                        <button
                          key={s.v}
                          type="button"
                          aria-pressed={packageSize === s.v}
                          onClick={() => setPackageSize(s.v)}
                          className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                            packageSize === s.v
                              ? "border-[var(--brand)] bg-emerald-50/70"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <span className="block text-sm font-semibold text-slate-900">
                            {s.v}
                          </span>
                          <span className="block text-xs text-slate-500">
                            {s.d}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-sm text-slate-700">
                      Barang rapuh — butuh penanganan ekstra
                    </span>
                    <input
                      type="checkbox"
                      checked={fragile}
                      onChange={(e) => setFragile(e.target.checked)}
                      className="w-5 h-5 accent-[var(--brand)]"
                    />
                  </label>
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Kendaraan kurir
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        aria-pressed={sendVehicle === "motor"}
                        onClick={() => setSendVehicle("motor")}
                        className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                          sendVehicle === "motor"
                            ? "border-[var(--brand)] bg-emerald-50/70"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <Bike className="w-4 h-4 text-[var(--brand)]" />
                          Motor
                        </span>
                        <span className="block text-xs text-slate-500 mt-0.5">
                          Cepat · sampai 20 kg
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={sendVehicle === "mobil"}
                        onClick={() => setSendVehicle("mobil")}
                        className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                          sendVehicle === "mobil"
                            ? "border-[var(--brand)] bg-emerald-50/70"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <Truck className="w-4 h-4 text-[var(--brand)]" />
                          Mobil Box
                        </span>
                        <span className="block text-xs text-slate-500 mt-0.5">
                          Muat lebih besar · tarif sama
                        </span>
                      </button>
                    </div>
                    <p className="text-xs text-slate-500 mt-1.5">
                      Pilihan kendaraan tidak mengubah tarif — info untuk kurir.
                    </p>
                  </div>
                </>
              )}
            </div>

            {mode === "send" && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Catatan untuk Kurir (Opsional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Paket harap dibawa hati-hati, jangan terkena air hujan"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
                />
              </div>
            )}

            {/* Jadwal keberangkatan / pengiriman — TETAP ADA */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200 w-fit">
                <button
                  type="button"
                  aria-pressed={scheduleMode === "now"}
                  onClick={() => setScheduleMode("now")}
                  className={`min-h-9 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-all ${
                    scheduleMode === "now"
                      ? "bg-white text-[var(--brand)] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Sekarang
                </button>
                <button
                  type="button"
                  aria-pressed={scheduleMode === "later"}
                  onClick={() => setScheduleMode("later")}
                  className={`flex min-h-9 items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-all ${
                    scheduleMode === "later"
                      ? "bg-white text-[var(--brand)] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <CalendarClock className="w-4 h-4" />
                  Jadwalkan
                </button>
              </div>
              {scheduleMode === "later" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Tanggal
                    </label>
                    <input
                      type="date"
                      value={scheduledDate}
                      min={todayStr}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Jam
                    </label>
                    <input
                      type="time"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
                    />
                  </div>
                </div>
              )}
              <p className="text-xs text-slate-500">
                {scheduleMode === "later"
                  ? "Jadwal minimal 30 menit dari sekarang. Pembayaran tetap harus selesai dalam 30 menit."
                  : mode === "send"
                    ? "Kurir dicarikan begitu pesanan dibayar."
                    : "Driver dicarikan begitu pesanan dibayar."}
              </p>
            </div>

            {errorMessage && (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>
          {/* Form Right: Peta putar & ringkasan harga */}
          <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
            <div>
              {/* Bandingkan tarif untuk rute ini */}
              <div className="mb-4 rounded-xl border border-slate-200 bg-white p-3.5">
                <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  Bandingkan untuk rute ini
                </span>
                <div className="space-y-1.5">
                  {mode === "send"
                    ? (
                        [
                          {
                            key: "motor",
                            label: "Kirim via Motor",
                            desc: "Cepat · sampai 20 kg",
                            fare: estimatedFare,
                          },
                          {
                            key: "mobil",
                            label: "Kirim via Mobil Box",
                            desc: "Muat lebih besar · tarif sama",
                            fare: estimatedFare,
                          },
                        ] as const
                      ).map((opt) => {
                        const final = discountedFare(opt.fare);
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() =>
                              setSendVehicle(opt.key as "motor" | "mobil")
                            }
                            className={`w-full flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                              sendVehicle === opt.key
                                ? "border-[var(--brand)] bg-emerald-50/60"
                                : "border-slate-200 bg-white hover:border-slate-300"
                            }`}
                          >
                            <span>
                              <span className="block font-semibold text-slate-900">
                                {opt.label}
                              </span>
                              <span className="block text-xs text-slate-500">
                                {opt.desc} · Perjalanan ±{estimatedMinutes} mnt
                              </span>
                            </span>
                            <span className="font-mono font-bold text-slate-900 tabular-nums text-right">
                              {final < opt.fare && (
                                <span className="block text-xs font-normal text-slate-400 line-through">
                                  {formatRupiah(opt.fare)}
                                </span>
                              )}
                              {formatRupiah(final)}
                            </span>
                          </button>
                        );
                      })
                    : (
                        [
                          {
                            key: "ride",
                            label: "Motor",
                            desc: "1 penumpang",
                            fare: calculateFare("ride", distanceKm),
                          },
                          {
                            key: "car-standard",
                            label: "Mobil Standard",
                            desc: "Sedan · s.d. 4 penumpang",
                            fare: calculateFare("car", distanceKm, 1, "standard"),
                          },
                          {
                            key: "car-xl",
                            label: "Mobil XL",
                            desc: "MPV · s.d. 6 penumpang",
                            fare: calculateFare("car", distanceKm, 1, "xl"),
                          },
                        ] as const
                      ).map((opt) => {
                        const active =
                          (opt.key === "ride" && mode === "ride") ||
                          (opt.key === "car-standard" &&
                            mode === "car" &&
                            carClass === "standard") ||
                          (opt.key === "car-xl" &&
                            mode === "car" &&
                            carClass === "xl");
                        const final = discountedFare(opt.fare);
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => {
                              if (opt.key === "ride") {
                                handleModeChange("ride");
                              } else {
                                handleModeChange("car");
                                handleCarClassChange(
                                  opt.key === "car-xl" ? "xl" : "standard",
                                );
                              }
                            }}
                            className={`w-full flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                              active
                                ? "border-[var(--brand)] bg-emerald-50/60"
                                : "border-slate-200 bg-white hover:border-slate-300"
                            }`}
                          >
                            <span>
                              <span className="block font-semibold text-slate-900">
                                {opt.label}
                              </span>
                              <span className="block text-xs text-slate-500">
                                {opt.desc} · Perjalanan ±{estimatedMinutes} mnt
                              </span>
                            </span>
                            <span className="font-mono font-bold text-slate-900 tabular-nums text-right">
                              {final < opt.fare && (
                                <span className="block text-xs font-normal text-slate-400 line-through">
                                  {formatRupiah(opt.fare)}
                                </span>
                              )}
                              {formatRupiah(final)}
                            </span>
                          </button>
                        );
                      })}
                </div>
              </div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Peta Rute &amp; GPS Interaktif
                </span>
              </div>

              {/* Peta Leaflet (peta lama) */}
              <FreeMap
                pickup={pickupPoint}
                dropoff={dropoffPoint}
                onSelectLocation={handleMapSelect}
                height="300px"
                className="mb-3"
                distanceText={`${distanceKm.toFixed(1)} km`}
                etaText={`±${estimatedMinutes} menit`}
              />

              {/* Route Schematic */}
              <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-[var(--brand)] mt-1.5 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                      {mode === "send" ? "Penjemputan" : "Penjemputan"}
                    </span>
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {pickupPoint.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {pickupPoint.address}
                    </p>
                  </div>
                </div>

                <div className="pl-1.5 border-l-2 border-dashed border-slate-300 ml-1 py-0.5">
                  <span className="text-xs text-[var(--brand)] font-mono font-semibold pl-2">
                    {distanceKm.toFixed(1)} km · ±{estimatedMinutes} menit
                    waktu tempuh
                  </span>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-[var(--accent)] mt-1.5 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                      Tujuan
                    </span>
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {dropoffPoint.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {dropoffPoint.address}
                    </p>
                  </div>
                </div>
              </div>

              {/* Fare Calculation Details */}
              <div className="mt-4 pt-4 border-t border-slate-200 space-y-2 text-xs text-slate-600">
                {mode === "send" ? (
                  <>
                    <div className="flex justify-between">
                      <span>Tarif dasar paket (hingga 3 km):</span>
                      <span className="font-mono">Rp 10.000</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Jarak kirim (faktor rute 1.3x):</span>
                      <span className="font-mono tabular-nums">
                        {distanceKm.toFixed(1)} km
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Biaya berat ({weightKg} kg):</span>
                      <span className="font-mono tabular-nums">
                        {weightKg > 1
                          ? formatRupiah((weightKg - 1) * 2000)
                          : "Termasuk"}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span>
                        Tarif dasar{" "}
                        {mode === "ride"
                          ? "motor"
                          : carClass === "xl"
                            ? "mobil XL"
                            : "mobil"}{" "}
                        (2 km pertama):
                      </span>
                      <span className="font-mono">
                        {mode === "ride"
                          ? "Rp 9.000"
                          : carClass === "xl"
                            ? "Rp 27.000"
                            : "Rp 18.000"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Jarak perjalanan (faktor rute 1.3x):</span>
                      <span className="font-mono tabular-nums">
                        {distanceKm.toFixed(1)} km
                      </span>
                    </div>
                  </>
                )}
                {voucherDiscount > 0 && appliedVoucher && (
                  <div className="flex justify-between">
                    <span>Voucher {appliedVoucher}:</span>
                    <span className="font-mono tabular-nums text-emerald-700 font-semibold">
                      −{formatRupiah(voucherDiscount)}
                    </span>
                  </div>
                )}
                {tip > 0 && (
                  <div className="flex justify-between">
                    <span>
                      Tip untuk {mode === "send" ? "kurir" : "driver"}:
                    </span>
                    <span className="font-mono tabular-nums text-emerald-700 font-semibold">
                      {formatRupiah(tip)}
                    </span>
                  </div>
                )}
              </div>

              {/* Bayar pakai — dipilih di halaman pesan (bukan baru di dialog) */}
              <div className="mt-4">
                <span className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Bayar pakai
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={paymentMethod === "zetapay"}
                    disabled={zetaPayInsufficient}
                    onClick={() => {
                      if (!zetaPayInsufficient) setPaymentMethod("zetapay");
                    }}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                      paymentMethod === "zetapay"
                        ? "border-[var(--brand)] bg-emerald-50/70"
                        : zetaPayInsufficient
                          ? "border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed"
                          : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <span className="block text-sm font-semibold text-slate-900">
                      ZetaPay
                    </span>
                    <span className="block text-xs text-slate-500">
                      {serverUser
                        ? zetaPayInsufficient
                          ? "Saldo tidak cukup"
                          : `Saldo ${formatRupiah(zetaPayBalance)}`
                        : "Masuk untuk melihat saldo"}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={paymentMethod === "qris"}
                    onClick={() => setPaymentMethod("qris")}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                      paymentMethod === "qris"
                        ? "border-[var(--brand)] bg-emerald-50/70"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <span className="block text-sm font-semibold text-slate-900">
                      QRIS
                    </span>
                    <span className="block text-xs text-slate-500">
                      Scan kode QR saat bayar
                    </span>
                  </button>
                </div>
                {zetaPayInsufficient && (
                  <p role="alert" className="text-xs text-red-600 mt-1.5">
                    Saldo ZetaPay {formatRupiah(zetaPayBalance)} tidak cukup
                    untuk total {formatRupiah(totalFare)} — pembayaran
                    dialihkan ke QRIS. Isi saldo dulu bila ingin pakai
                    ZetaPay.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200">
              <div className="mb-4">
                <span className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Tip untuk {mode === "send" ? "kurir" : "driver"} (opsional)
                </span>
                <div className="tip-chips" role="group" aria-label="Tip untuk driver (opsional)">
                  {TIP_OPTIONS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={tip === v}
                      onClick={() => setTip(v)}
                      className={`tip-chip${tip === v ? " tip-chip-active" : ""}`}
                    >
                      {v === 0 ? "Rp0" : formatRupiah(v)}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500 mt-1.5">
                  {tip > 0
                    ? `Tip ${formatRupiah(tip)} diteruskan ke ${mode === "send" ? "kurir" : "driver"} dan sudah termasuk di total.`
                    : `Boleh dikosongkan — ${mode === "send" ? "kurir" : "driver"} tetap menerima pesanan Anda.`}
                </p>
              </div>
              <div className="mb-4">
                <span className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Kode voucher (opsional)
                </span>
                {appliedVoucher ? (
                  <div className="mt-1.5 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm">
                    <span className="flex items-center gap-2 font-semibold text-emerald-800">
                      <TicketPercent className="w-4 h-4" />
                      {appliedVoucher} · −{formatRupiah(voucherDiscount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedVoucher(null);
                        setVoucherCode("");
                        setVoucherError("");
                      }}
                      className="flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      <X className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="mt-1.5 flex gap-2">
                      <input
                        type="text"
                        value={voucherCode}
                        onChange={(e) => {
                          setVoucherCode(e.target.value.toUpperCase());
                          setVoucherError("");
                        }}
                        placeholder="ZETAPROMO / DISKON50"
                        aria-label="Kode voucher"
                        className="min-w-0 flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-mono uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
                      />
                      <button
                        type="button"
                        onClick={handleApplyVoucher}
                        className="shrink-0 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-xl hover:bg-slate-800 transition-colors"
                      >
                        Pakai
                      </button>
                    </div>
                    {voucherError && (
                      <p role="alert" className="text-xs text-red-600 mt-1.5">
                        {voucherError}
                      </p>
                    )}
                  </>
                )}
              </div>
              <div className="flex items-baseline justify-between mb-4">
                <span className="text-sm font-medium text-slate-700">
                  {mode === "send" ? "Total Ongkir" : "Total Tarif Estimasi"}
                </span>
                <span className="text-2xl font-bold text-[var(--brand)] font-mono tabular-nums">
                  {formatRupiah(totalFare)}
                </span>
              </div>

              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white font-medium text-sm rounded-xl shadow-xs transition-colors"
              >
                <span>{submitLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="flex items-center justify-center gap-1.5 mt-3 text-xs text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  Setelah pembayaran selesai,{" "}
                  {mode === "send" ? "kurir" : "driver"} terdekat menerima
                  pesanan Anda
                </span>
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
