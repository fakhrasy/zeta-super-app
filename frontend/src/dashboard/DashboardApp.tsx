/**
 * DashboardApp — shell dashboard ZETA v2.6.19.
 *
 * Cara kerja:
 * 1. Baca window.location.pathname. Bila diawali /dashboard/, render
 *    shell ini (bukan aplikasi user). Selain itu aplikasi user tetap
 *    seperti semula — percabangan itu ada di main.tsx.
 * 2. Panggil GET /api/dashboard/bootstrap sekali saat mount
 *    (kredensial sesi same-origin, tanpa CSRF karena ini GET —
 *    mengikuti cara utils/server.ts memanggil /api/bootstrap).
 *    Saat memuat tampilkan LoadingState; 401 → halaman "Silakan
 *    masuk"; 403 → halaman "Tidak punya akses" (guard peran juga ada
 *    di sisi server — Zeta::dashboard()).
 * 3. Data bootstrap disediakan ke layar lewat DashboardContext
 *    (useDashboard). Layar TIDAK fetch sendiri.
 * 4. Routing per peran memakai registry (adminScreens / tokoScreens /
 *    driverScreens). Registry masih kosong sampai agen layar
 *    mengisinya — shell menampilkan placeholder, bukan crash.
 * 5. Live layer: useLivePolling mem-poll bootstrap tiap 30 detik
 *    (jeda saat tab tidak aktif) + refresh manual; order baru sejak
 *    poll terakhir tersedia di context sebagai newOrderIds.
 *
 * Tema Astryx "Zeta Hijau" (zetaTheme) hanya membungkus shell ini —
 * CSS Astryx tidak pernah dimuat aplikasi user.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Theme } from "@astryxdesign/core/theme";
import { zetaTheme } from "./astryxTheme";
import "./dashboard.css";
import { fetchDashboardBootstrap, dashboardLogout } from "./api";
import {
  DASHBOARD_SLUGS,
  ROLE_TO_SLUG,
  SLUG_TO_ROLE,
  type DashboardBootstrap,
  type DashboardRole,
  type DashboardRoute,
  type DashboardSlug,
} from "./types";
import {
  DashboardProvider,
  koleksiArray,
  type DashboardContextValue,
} from "./DashboardContext";
import { useLivePolling } from "./useLivePolling";
import { adminRoutes } from "./adminScreens";
import { tokoRoutes } from "./tokoScreens";
import { tokoMakananRoutes } from "./tokoMakananScreens";
import { driverRoutes } from "./driverScreens";
import { DashboardLayout } from "../components/dashboard/DashboardLayout";
import { FloatingChatWidget } from "./FloatingChatWidget";
import { DriverOnlineSwitch } from "./screens/driver/OnlineSwitch";
import { LoadingState } from "../components/dashboard/LoadingState";
import { EmptyState } from "../components/dashboard/EmptyState";
import { ProfileCard } from "../components/dashboard/ProfileCard";
import { ToastProvider, useToast } from "../components/dashboard/Toast";

const ROUTES: Record<DashboardSlug, DashboardRoute[]> = {
  admin: adminRoutes,
  toko: tokoRoutes,
  "toko-makanan": tokoMakananRoutes,
  driver: driverRoutes,
};

const ROLE_LABEL: Record<DashboardRole, string> = {
  admin: "Admin",
  merchant: "Merchant",
  driver: "Driver",
};

/** Label per slug untuk judul/heading shell — 'toko-makanan' memakai
 * "Toko Makanan" (bukan "Merchant") supaya sidebar/header jelas
 * menyebut toko makanan. */
const SLUG_LABEL: Record<DashboardSlug, string> = {
  admin: "Admin",
  toko: "Merchant",
  "toko-makanan": "Toko Makanan",
  driver: "Driver",
};

type Status = "loading" | "ready" | "denied" | "login" | "error";

function slugDariPath(path: string): DashboardSlug | null {
  const seg = path.split("/")[2] ?? "";
  return (DASHBOARD_SLUGS as string[]).includes(seg) ? (seg as DashboardSlug) : null;
}

/** Halaman statis shell (di luar layout): masuk / tanpa akses / galat. */
function HalamanShell({
  judul,
  pesan,
  tombol,
  onTombol,
  href,
}: {
  judul: string;
  pesan: string;
  tombol: string;
  onTombol?: () => void;
  href?: string;
}) {
  return (
    <div className="dash flex min-h-dvh items-center justify-center bg-[var(--dash-page)] px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-[var(--dash-border)] bg-white p-8 text-center shadow-sm">
        <img
          src="/images/zeta-logo.png"
          alt="ZETA"
          className="mx-auto h-12 w-12 object-contain"
        />
        <h1 className="mt-4 text-xl font-bold text-[var(--dash-text)]">{judul}</h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--dash-label)]">{pesan}</p>
        {href ? (
          <a
            href={href}
            className="mt-6 inline-block rounded-lg bg-[var(--dash-accent)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--dash-accent-hover)]"
          >
            {tombol}
          </a>
        ) : (
          <button
            type="button"
            onClick={onTombol}
            className="mt-6 rounded-lg bg-[var(--dash-accent)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--dash-accent-hover)]"
          >
            {tombol}
          </button>
        )}
      </div>
    </div>
  );
}

function Shell({
  bootstrap,
  slug,
  onSnapshot,
}: {
  bootstrap: DashboardBootstrap;
  slug: DashboardSlug;
  onSnapshot: (next: DashboardBootstrap) => void;
}) {
  const toast = useToast();
  const [currentPath, setCurrentPath] = useState(
    () => window.location.pathname,
  );
  const [dimuatPada] = useState(() => new Date());

  const polling = useLivePolling(onSnapshot, { enabled: true });
  const lastUpdated = polling.lastUpdated ?? dimuatPada;

  // Navigasi SPA: currentPath selalu pathname saja (tanpa `?q=`) supaya
  // pencocokan rute tetap exact; query dibaca layar dari
  // window.location.search (mis. pencarian header). Layar di-remount
  // bila pathname + query berubah (lihat `key` di bawah).
  const navigate = useCallback((path: string) => {
    window.history.pushState(null, "", path);
    setCurrentPath(window.location.pathname);
    // Scroll konten direset DashboardLayout (ref <main> + useEffect
    // pada activePath) — dokumen tidak lagi scroll sejak shell jadi
    // h-dvh, jadi window.scrollTo di sini tidak berpengaruh.
  }, []);

  useEffect(() => {
    const onPop = () => setCurrentPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const routes = ROUTES[slug];
  const role = bootstrap.dashboardRole;
  const user = bootstrap.user;
  const base = `/dashboard/${slug}`;

  // v2.6.18 fix: path dasar tanpa rute dialihkan ke ringkasan (driver &
  // toko memakai /ringkasan; admin memakai path persis /dashboard/admin
  // sebagai ringkasan, jadi tidak dialihkan).
  useEffect(() => {
    if (
      (currentPath === base || currentPath === `${base}/`) &&
      slug !== "admin"
    ) {
      navigate(`${base}/ringkasan`);
    }
  }, [currentPath, base, slug, navigate]);

  const cocok = useMemo(
    () => routes.find((r) => r.path === currentPath),
    [routes, currentPath],
  );
  const diBeranda = currentPath === base || currentPath === `${base}/`;

  const belumDibaca = useMemo(() => {
    const notif = koleksiArray(bootstrap.data, "zeta-notifications-v2");
    return notif.filter((n) => n.read !== true).length;
  }, [bootstrap.data]);

  const onBellClick = useCallback(() => {
    const tujuan = routes.find((r) => r.path.includes("notifikasi"));
    if (tujuan) navigate(tujuan.path);
    else toast.info("Layar notifikasi belum dibangun.");
  }, [routes, navigate, toast]);

  const onLogout = useCallback(() => {
    void dashboardLogout()
      .catch(() => undefined)
      .finally(() => {
        window.location.href = "/";
      });
  }, []);

  /**
   * Pencarian header (v2.6.19 — sebelumnya mati): admin punya layar
   * pencarian global sungguhan, jadi query diteruskan ke sana lewat
   * `?q=`; toko/driver tidak punya pencarian global, jadi query
   * diteruskan sebagai filter pencarian daftar pesanannya sendiri
   * (juga lewat `?q=`). Query kosong tetap membuka layar targetnya.
   */
  const onHeaderSearch = useCallback(
    (query: string) => {
      const q = query.trim();
      const param = q ? `?q=${encodeURIComponent(q)}` : "";
      if (slug === "admin") navigate(`/dashboard/admin/pencarian-global${param}`);
      else if (slug === "toko") navigate(`/dashboard/toko/pesanan${param}`);
      else if (slug === "toko-makanan") navigate(`/dashboard/toko-makanan/pesanan${param}`);
      else navigate(`/dashboard/driver/pesanan${param}`);
    },
    [slug, navigate],
  );
  const headerSearchPlaceholder =
    slug === "admin"
      ? "Cari pesanan, pelanggan, produk…"
      : slug === "toko" || slug === "toko-makanan"
        ? "Cari kode atau nama pembeli…"
        : "Cari kode pesanan…";

  const ctx: DashboardContextValue = {
    bootstrap,
    slug,
    role,
    user,
    accounts: bootstrap.accounts,
    data: bootstrap.data,
    lastUpdated,
    refreshing: polling.refreshing,
    refresh: polling.refresh,
    setSnapshot: onSnapshot,
    newOrderIds: polling.newOrderIds,
    clearNew: polling.clearNew,
    navigate,
    currentPath,
  };

  const judul = cocok?.label ?? `Dashboard ${SLUG_LABEL[slug]}`;
  const subjudul = cocok
    ? undefined
    : (user.storeName ?? `${user.name} · ${SLUG_LABEL[slug]}`);

  return (
    <DashboardProvider value={ctx}>
      <DashboardLayout
        routes={routes}
        activePath={currentPath}
        onNavigate={navigate}
        title={judul}
        subtitle={subjudul}
        user={user}
        heading={`Dashboard ${SLUG_LABEL[slug]}`}
        unreadNotifications={belumDibaca}
        onBellClick={onBellClick}
        onLogout={onLogout}
        onHeaderSearch={onHeaderSearch}
        headerSearchPlaceholder={headerSearchPlaceholder}
        topSlot={
          slug === "driver" ? (
            <div className="mb-4">
              <DriverOnlineSwitch />
            </div>
          ) : undefined
        }
      >
        {cocok ? (
          <cocok.component
            key={`${window.location.pathname}${window.location.search}`}
          />
        ) : diBeranda ? (
          <div className="space-y-4">
            <ProfileCard
              name={user.name}
              roleLabel={`${ROLE_LABEL[role]}${user.storeName ? ` · ${user.storeName}` : ""}`}
              email={user.email}
              phone={user.phone}
              avatarUrl={user.avatarUrl}
              initials={user.avatarInitials}
              accountStatus={user.accountStatus}
              bank={
                user.bankName || user.bankAccountLast4
                  ? {
                      bankName: user.bankName,
                      holder: user.bankAccountHolder,
                      last4: user.bankAccountLast4,
                    }
                  : undefined
              }
            />
            <EmptyState
              title="Layar ringkasan belum dibangun"
              message="Registry layar untuk peran ini masih kosong — agen layar akan mengisi rute-rutenya, lalu menu dan halaman muncul di sini."
            />
          </div>
        ) : (
          <EmptyState
            title="Halaman belum tersedia"
            message={`Rute ${currentPath} belum ada di registry dashboard ${ROLE_LABEL[role]}.`}
            actionLabel="Kembali ke dashboard"
            onAction={() => navigate(base)}
          />
        )}
      </DashboardLayout>
      {/* v2.6.20: widget chat mengambang — ada di semua dashboard, di
          samping menu chat sidebar; sumber data sama (bootstrap
          context), jadi thread widget & sidebar tidak pernah berbeda. */}
      <FloatingChatWidget />
    </DashboardProvider>
  );
}

export default function DashboardApp() {
  const [status, setStatus] = useState<Status>("loading");
  const [bootstrap, setBootstrap] = useState<DashboardBootstrap | null>(null);
  const [pesan, setPesan] = useState("");
  const [slug, setSlug] = useState<DashboardSlug | null>(() =>
    slugDariPath(window.location.pathname),
  );

  const muat = useCallback(async () => {
    setStatus("loading");
    const res = await fetchDashboardBootstrap();
    if (res.ok) {
      const s = slugDariPath(window.location.pathname);
      const perlu = s ?? ROLE_TO_SLUG[res.data.dashboardRole];
      // Guard klien (server sudah 403 duluan): peran bootstrap harus
      // cocok dengan slug rute yang dibuka.
      if (s && SLUG_TO_ROLE[s] !== res.data.dashboardRole) {
        setPesan(
          `Dashboard ini untuk ${ROLE_LABEL[SLUG_TO_ROLE[s]]}, sedangkan akun ${res.data.user.name} adalah ${ROLE_LABEL[res.data.dashboardRole]}.`,
        );
        setStatus("denied");
        return;
      }
      if (!s) {
        window.history.replaceState(null, "", `/dashboard/${perlu}`);
      }
      setSlug(perlu);
      setBootstrap(res.data);
      setStatus("ready");
    } else if (res.error.status === 401) {
      setPesan(res.error.message || "Silakan masuk dulu untuk membuka dashboard.");
      setStatus("login");
    } else if (res.error.status === 403) {
      setPesan(
        res.error.message ||
          "Dashboard hanya untuk admin, merchant, atau driver.",
      );
      setStatus("denied");
    } else {
      setPesan(res.error.message);
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void muat();
  }, [muat]);

  const onSnapshot = useCallback((next: DashboardBootstrap) => {
    setBootstrap(next);
  }, []);

  return (
    <Theme theme={zetaTheme}>
      <ToastProvider>
        {status === "loading" || !bootstrap || !slug ? (
          status === "loading" ? (
            <div className="dash flex min-h-dvh items-center justify-center bg-[var(--dash-page)]">
              <LoadingState message="Memuat dashboard…" />
            </div>
          ) : status === "login" ? (
            <HalamanShell
              judul="Silakan masuk"
              pesan={pesan}
              tombol="Masuk ke Zeta"
              href="/"
            />
          ) : status === "denied" ? (
            <HalamanShell
              judul="Tidak punya akses"
              pesan={pesan}
              tombol="Kembali ke Zeta"
              href="/"
            />
          ) : (
            <HalamanShell
              judul="Dashboard gagal dimuat"
              pesan={pesan || "Terjadi galat saat memuat dashboard."}
              tombol="Coba lagi"
              onTombol={() => void muat()}
            />
          )
        ) : (
          <Shell bootstrap={bootstrap} slug={slug} onSnapshot={onSnapshot} />
        )}
      </ToastProvider>
    </Theme>
  );
}
