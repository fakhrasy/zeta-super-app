/**
 * Pesanan driver — antrean & pengantaran (Fase 1 + terima/tolak,
 * laporan masalah, foto bukti & lokasi live Fase 4 di drawer detail).
 *
 * Peta rute diutamakan di atas daftar; antrean berupa kartu-kartu
 * (bukan tabel lebar). Tab: Antrean / Selesai / Batal / Semua / Laporan.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Package } from "lucide-react";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { FilterBar } from "../../../components/dashboard/FilterBar";
import { Tabs } from "../../../components/dashboard/Tabs";
import { DriverMap } from "../../DriverMap";
import { LABEL_ISSUE, LABEL_TIPE, isAktif, isBatal, isSelesai, titikKoordinat, useDriver } from "./helpers";
import { OrderCard } from "./OrderCard";
import { OrderDetailDrawer } from "./OrderDetail";
import { ChatDrawer } from "./ChatDrawer";
import { formatJam, formatTanggalJam } from "../../format";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import type { DriverPosition, ZetaRecord } from "../../types";

type TabKey = "antrean" | "selesai" | "batal" | "semua" | "laporan";

export const PesananScreen: React.FC = () => {
  const d = useDriver();
  // Bila dibuka lewat pencarian header (`?q=` tidak kosong), mulai dari
  // tab "Semua" supaya pesanan selesai pun bisa ditemukan (D-02).
  const [tab, setTab] = useState<TabKey>(() =>
    new URLSearchParams(window.location.search).get("q")?.trim()
      ? "semua"
      : "antrean",
  );
  // Query awal dari pencarian header (`?q=` dari DashboardApp).
  const [cari, setCari] = useState(
    () => new URLSearchParams(window.location.search).get("q") ?? "",
  );
  // `?q=` terakhir yang sudah diterapkan ke kotak pencarian — dipakai
  // supaya sinkronisasi URL tidak menimpa ketikan pengguna di FilterBar.
  const qDiterapkan = useRef(cari);
  // v2.6.20 D-02: sinkronkan kotak pencarian dari `?q=` setiap kali URL
  // berubah — bukan hanya saat mount. Pencarian header menuju layar yang
  // sama (`/dashboard/driver/pesanan?q=...`) tidak me-remount layar
  // (DashboardApp hanya menyimpan pathname di state), jadi initializer
  // useState di atas tidak jalan lagi; popstate + pengecekan berkala
  // menangkap perubahan pushState itu. Query baru yang tidak kosong
  // memindahkan tab ke "Semua"; query yang dikosongkan hanya mengosongkan
  // kotak pencarian, tab dibiarkan seperti terakhir diatur pengguna.
  useEffect(() => {
    const sinkron = () => {
      const q = new URLSearchParams(window.location.search).get("q") ?? "";
      if (q === qDiterapkan.current) return;
      qDiterapkan.current = q;
      setCari(q);
      if (q.trim() !== "") setTab("semua");
    };
    sinkron();
    window.addEventListener("popstate", sinkron);
    const timer = window.setInterval(sinkron, 500);
    return () => {
      window.removeEventListener("popstate", sinkron);
      window.clearInterval(timer);
    };
  }, []);

  const [detail, setDetail] = useState<ZetaRecord | null>(null);
  const [chatOtherId, setChatOtherId] = useState<string | null>(null);
  // v2.6.20: buka drawer detail langsung dari notifikasi (`?order=<id>`).
  // Sekali saja per mount — polling tidak boleh membuka ulang drawer
  // yang sudah ditutup pengguna.
  const orderParamDibuka = useRef(false);
  useEffect(() => {
    if (orderParamDibuka.current) return;
    const id = new URLSearchParams(window.location.search).get("order");
    if (!id) return;
    const o = d.orders.find((x) => String(x.id) === id);
    if (o) {
      orderParamDibuka.current = true;
      setDetail(o);
    }
  }, [d.orders]);

  const posisi: DriverPosition[] = useMemo(() => {
    if (d.aktif.length === 0) return [];
    const saya = d.myLocation;
    return d.aktif
      .map((o) => {
        const jemput = titikKoordinat(o.pickupCoordinates);
        const antar = titikKoordinat(o.destinationCoordinates);
        const lat = typeof saya?.lat === "number" ? Number(saya.lat) : jemput?.lat;
        const lng = typeof saya?.lng === "number" ? Number(saya.lng) : jemput?.lng;
        if (lat === undefined || lng === undefined) return null;
        return {
          driverId: d.user.id,
          driverName: d.user.name,
          lat,
          lng,
          vehicleType: (d.user.vehicleType ?? "motor") as "motor" | "car",
          pickup: jemput
            ? { ...jemput, name: d.namaToko(o) }
            : undefined,
          dropoff: antar ? { ...antar, name: "Tujuan antar" } : undefined,
          orderId: String(o.code ?? o.id),
          updatedAt: saya?.updatedAt ? formatJam(saya.updatedAt) : undefined,
        } as DriverPosition;
      })
      .filter((p): p is DriverPosition => p !== null);
  }, [d.aktif, d.myLocation, d.user, d.namaToko]);

  const daftar = useMemo(() => {
    let out: ZetaRecord[];
    switch (tab) {
      case "antrean":
        out = d.aktif;
        break;
      case "selesai":
        out = d.selesai;
        break;
      case "batal":
        out = d.batal;
        break;
      case "laporan":
        out = [];
        break;
      default:
        out = d.orders;
    }
    const q = cari.trim().toLowerCase();
    if (q) {
      out = out.filter((o) =>
        [
          String(o.code ?? ""),
          String(o.id ?? ""),
          d.namaPembeli(o),
          d.namaToko(o),
          LABEL_TIPE[String(o.type ?? "")] ?? "",
        ]
          .join(" ")
          .toLowerCase()
          .includes(q),
      );
    }
    return out;
  }, [tab, cari, d]);

  const tabs = [
    { value: "antrean", label: "Antrean", count: d.aktif.length },
    { value: "selesai", label: "Selesai", count: d.selesai.length },
    { value: "batal", label: "Batal", count: d.batal.length },
    { value: "semua", label: "Semua", count: d.orders.length },
    { value: "laporan", label: "Laporan", count: d.issues.length },
  ];

  return (
    <div className="space-y-4">
      {/* Peta rute diutamakan */}
      <DriverMap drivers={posisi} />

      <Tabs
        tabs={tabs}
        value={tab}
        onChange={(v) => setTab(v as TabKey)}
      />

      {tab !== "laporan" ? (
        <>
          <FilterBar
            search={{
              value: cari,
              onChange: setCari,
              placeholder: "Cari kode, pembeli, atau toko…",
            }}
            onReset={() => setCari("")}
            hasActiveFilter={cari.trim() !== ""}
          />
          {daftar.length === 0 ? (
            <EmptyState
              icon={Package}
              title={
                tab === "antrean"
                  ? "Belum ada pesanan masuk"
                  : tab === "selesai"
                    ? "Belum ada pesanan selesai"
                    : tab === "batal"
                      ? "Belum ada pesanan batal"
                      : "Belum ada pesanan"
              }
              message={
                tab === "antrean"
                  ? "Pesanan baru yang ditugaskan ke Anda akan muncul di sini secara otomatis."
                  : "Pesanan yang sesuai filter akan tampil di sini."
              }
            />
          ) : (
            <div className="space-y-3">
              {daftar.map((o) => (
                <OrderCard
                  key={String(o.id)}
                  order={o}
                  baru={d.newOrderIds.includes(String(o.id))}
                  onSelect={setDetail}
                />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-3">
          {d.issues.length === 0 ? (
            <EmptyState
              icon={Package}
              title="Belum ada laporan masalah"
              message="Laporan masalah pengiriman yang Anda buat akan tampil di sini beserta status tindak lanjutnya dari admin."
            />
          ) : (
            d.issues.map((m) => {
              const order = d.orders.find((o) => o.id === m.orderId);
              return (
                <article
                  key={String(m.id)}
                  className="rounded-xl border border-[#E5E7EB] bg-white p-4"
                >
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#1A1A1A]">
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
                  </p>
                  <p className="mt-1 text-sm text-[#1A1A1A]">
                    {String(m.description ?? "")}
                  </p>
                  <p className="mt-1 text-sm text-[var(--dash-label)]">
                    {order ? `Pesanan ${String(order.code ?? order.id)} · ` : ""}
                    {m.createdAt ? formatTanggalJam(m.createdAt) : ""}
                  </p>
                  {m.resolutionNote ? (
                    <p className="mt-1 text-sm text-[var(--dash-accent)]">
                      Admin: {String(m.resolutionNote)}
                    </p>
                  ) : null}
                  {order ? (
                    <button
                      type="button"
                      onClick={() => setDetail(order)}
                      className="mt-2 text-sm font-semibold text-[var(--dash-accent)] hover:underline"
                    >
                      Lihat pesanan
                    </button>
                  ) : null}
                </article>
              );
            })
          )}
        </div>
      )}

      <OrderDetailDrawer
        orderId={detail?.id ?? null}
        onClose={() => setDetail(null)}
        onChat={(otherId) => {
          setDetail(null);
          setChatOtherId(otherId);
        }}
      />
      <ChatDrawer otherId={chatOtherId} onClose={() => setChatOtherId(null)} />
    </div>
  );
};
