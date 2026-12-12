/**
 * Klien API dashboard — API-CONTRACT §3–§5.
 *
 * Satu-satunya sumber data dashboard: GET /api/dashboard/bootstrap
 * (terfilter per peran di server). JANGAN pakai GET /api/bootstrap
 * untuk dashboard. Semua POST tulis wajib header X-Zeta-CSRF + kunci
 * "dashboard" ("admin" | "toko" | "toko-makanan" | "driver") di body.
 *
 * Cara panggil mengikuti utils/server.ts (api): fetch same-origin
 * dengan kredensial sesi; token CSRF diambil dari bootstrap dan
 * diperbarui setiap kali server mengembalikannya.
 */
import type { DashboardBootstrap, DashboardSlug, DriverAggregates } from "./types";

let csrf = "";

/** Token CSRF terakhir dari bootstrap (untuk POST tulis). */
export function getCsrf(): string {
  return csrf;
}

function setCsrf(next: string | undefined): void {
  if (next) csrf = next;
}

export interface ApiError {
  status: number;
  message: string;
}

export type BootstrapResult =
  | { ok: true; data: DashboardBootstrap }
  | { ok: false; error: ApiError };

async function bacaError(res: Response, fallback: string): Promise<ApiError> {
  let message = fallback;
  try {
    const j = await res.json();
    if (typeof j?.error === "string" && j.error) message = j.error;
  } catch {
    /* biarkan fallback */
  }
  return { status: res.status, message };
}

/**
 * GET /api/dashboard/bootstrap — sekali saat mount DashboardApp, lalu
 * tiap 30 detik oleh useLivePolling. Tanpa header CSRF (ini GET).
 */
export async function fetchDashboardBootstrap(): Promise<BootstrapResult> {
  let res: Response;
  try {
    res = await fetch("/api/dashboard/bootstrap", {
      method: "GET",
      credentials: "same-origin",
    });
  } catch {
    return {
      ok: false,
      error: { status: 0, message: "Server tidak dapat dihubungi." },
    };
  }
  if (!res.ok) {
    return { ok: false, error: await bacaError(res, "Gagal memuat dashboard.") };
  }
  const data = (await res.json()) as DashboardBootstrap;
  setCsrf(data.csrf);
  return { ok: true, data };
}

/**
 * POST generik dashboard (tulis). Menyertakan X-Zeta-CSRF; bila body
 * membawa perubahan patch, pemanggil wajib menyertakan kunci
 * "dashboard" ("admin" | "toko" | "toko-makanan" | "driver").
 */
export async function dashboardPost<T = unknown>(
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const res = await fetch(`/api/${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "X-Zeta-CSRF": csrf,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (typeof data?.csrf === "string") setCsrf(data.csrf);
  if (!res.ok) {
    throw new Error(
      typeof data?.error === "string" && data.error
        ? data.error
        : "Server tidak dapat dihubungi.",
    );
  }
  return data as T;
}

/**
 * FIX2 BUG-3: buang field client-only dari `before`/`after` sebelum
 * dikirim ke server. Akar masalah: `useToko()` menambahkan `_kind` ke
 * baris produk, lalu layar toko mengirim baris itu sebagai `before` —
 * server membandingkan `before` persis dengan record tersimpan
 * (optimistic concurrency, ZetaStore::patch), jadi satu kunci ekstra
 * saja membuat SEMUA patch 409; kunci itu juga ikut tersimpan bila
 * `after` lolos (authorize() mengembalikan `$n` apa adanya). Record
 * server tidak pernah memakai kunci berawalan `_`, jadi strip ini aman.
 * Rekursif (objek bersarang ikut dibersihkan) dan berlaku untuk semua
 * peran — admin (Katalog memakai `_asli`/`_jenis`), toko, driver —
 * karena semua helper patch memanggil dashboardPatch().
 */
function buangFieldClient<T>(v: T): T {
  if (Array.isArray(v)) return v.map(buangFieldClient) as T;
  if (v !== null && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (k.startsWith("_")) continue;
      out[k] = buangFieldClient(val);
    }
    return out as T;
  }
  return v;
}

/**
 * POST /api/patch dari dashboard — API-CONTRACT §4.
 * 409 = data sudah berubah: pemanggil WAJIB muat ulang bootstrap lalu
 * minta pengguna mengulang aksinya; jangan menimpa diam-diam.
 */
export async function dashboardPatch(
  slug: DashboardSlug,
  changes: Array<{ key: string; id: string; before: unknown; after: unknown }>,
): Promise<DashboardBootstrap & { success: boolean }> {
  const bersih = changes.map((c) => ({
    ...c,
    before: buangFieldClient(c.before),
    after: buangFieldClient(c.after),
  }));
  return dashboardPost<DashboardBootstrap & { success: boolean }>("patch", {
    changes: bersih,
    dashboard: slug,
  });
}

/** POST /api/logout — dipakai tombol keluar di Sidebar. */
export async function dashboardLogout(): Promise<void> {
  await dashboardPost("logout", {});
}

/**
 * GET /api/dashboard/aggregates — agregat ANONIM driver (v2.6.18 fix).
 * Dipakai layar driver Performa & Penghasilan (leaderboard + perbandingan
 * rata-rata). Tanpa header CSRF (ini GET). Gagal -> throw Error berisi
 * pesan server (mis. peran tidak diizinkan).
 */
export async function fetchDriverAggregates(): Promise<DriverAggregates> {
  let res: Response;
  try {
    res = await fetch("/api/dashboard/aggregates", {
      method: "GET",
      credentials: "same-origin",
    });
  } catch {
    throw new Error("Server tidak dapat dihubungi.");
  }
  let data: Record<string, unknown>;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    throw new Error(
      `Gagal memuat agregat driver (HTTP ${res.status}): respons bukan JSON.`,
    );
  }
  if (!res.ok) {
    throw new Error(
      typeof data?.error === "string" && data.error
        ? data.error
        : `Gagal memuat agregat driver (HTTP ${res.status}).`,
    );
  }
  // Validasi bentuk respons sebelum dipakai layar driver: leaderboard
  // HARUS array (sebelumnya non-JSON jadi {} lalu crash di
  // agregat.leaderboard.length), dan field lain harus sesuai tipe
  // DriverAggregates (rataRata object, jumlahDriver angka, saya object/null).
  if (
    !Array.isArray(data.leaderboard) ||
    typeof data.rataRata !== "object" ||
    data.rataRata === null ||
    typeof data.jumlahDriver !== "number" ||
    (data.saya !== null && typeof data.saya !== "object")
  ) {
    throw new Error(
      `Gagal memuat agregat driver (HTTP ${res.status}): respons tidak berisi agregat driver yang lengkap.`,
    );
  }
  return data as unknown as DriverAggregates;
}
