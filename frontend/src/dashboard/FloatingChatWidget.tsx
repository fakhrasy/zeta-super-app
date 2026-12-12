/**
 * FloatingChatWidget — widget chat mengambang dashboard ZETA v2.6.20.
 *
 * Hadir di SEMUA dashboard (admin, toko, toko-makanan, driver): dipasang
 * sekali di DashboardApp (di dalam DashboardProvider, di samping
 * DashboardLayout) sehingga tidak perlu diulang per layar. Bukan mock:
 * daftar percakapan, thread, kirim/terima pesan, dan percakapan baru
 * semuanya memakai model yang sama dengan sidebar chat —
 * `zeta-conversations-v2` (members[] tepat 2 id + messages) lewat
 * POST /api/patch jalur dashboard (`dashboardPatch`, kunci "dashboard"
 * = slug yang sedang dibuka). Karena sumber datanya sama (bootstrap
 * context), widget dan sidebar selalu menampilkan thread yang sama;
 * pesan yang dikirim dari widget muncul di sidebar, begitu pula
 * sebaliknya.
 *
 * Aturan jangkauan lawan chat mengikuti server (`ZetaStore::
 * dashboardSnapshot`): admin melihat semua akun; toko/driver melihat
 * admin (selalu) + counterparty dari order/chat-nya. Jadi daftar
 * "Chat baru" hanya berisi akun yang memang dikirim server — widget
 * tidak pernah mengarang kontak di luar itu. Percakapan yang anggotanya
 * bukan saya (admin melihat SEMUA percakapan di snapshot) disaring
 * habis di sini, sama seperti ChatScreen toko.
 *
 * Pesan ditulis dengan dua stempel waktu (`createdAt` + `at`) supaya
 * ketiga perender yang ada menampilkannya: ChatScreen toko membaca
 * `createdAt`, ChatDrawer driver + ChatWorkspace user membaca `at`.
 * Foto memakai util `imageData` yang sama dengan ChatScreen (resize
 * ≤1000px, JPEG 0.72, ≤8 MB) dan disimpan sebagai `image` data URL di
 * pesan, persis seperti chat lama.
 *
 * Belum dibaca: tidak ada flag read di server untuk percakapan, jadi
 * widget menyimpan "terakhir dilihat" per percakapan di localStorage
 * (`zeta-dash-chat-seen:<id saya>`). Badge FAB = jumlah percakapan
 * dengan pesan masuk yang lebih baru dari terakhir dilihat; membuka
 * thread menandainya sudah dibaca.
 *
 * Mobile: FAB + panel mengambang di atas BottomNav (panel mulai dari
 * bottom 140px di layar kecil); panel selalu mulai tertutup (hanya FAB)
 * supaya tidak menutupi navigasi bawah driver.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ImagePlus,
  MessageCircle,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  X,
} from "lucide-react";
import { dashboardPatch } from "./api";
import { koleksiArray, useDashboard } from "./DashboardContext";
import { useToast } from "../components/dashboard/Toast";
import { formatTanggalJam } from "./format";
import { imageData } from "../utils/operations";
import type { DashboardUser, ZetaRecord } from "./types";

interface Pesan {
  id?: string;
  sender?: string;
  text?: string;
  image?: string;
  createdAt?: string;
  at?: string;
}

type Tampilan = "daftar" | "thread" | "baru";

const LABEL_PERAN: Record<string, string> = {
  admin: "Super Admin",
  buyer: "Pembeli",
  driver: "Driver",
  merchant: "Toko",
};

const FILTER_PERAN = [
  { v: "semua", label: "Semua" },
  { v: "admin", label: "Admin" },
  { v: "buyer", label: "Pembeli" },
  { v: "driver", label: "Driver" },
  { v: "merchant", label: "Toko" },
] as const;

function idBaru(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function waktuPesan(m: Pesan): number {
  return Date.parse(String(m.createdAt ?? m.at ?? "")) || 0;
}

function labelAkun(a: DashboardUser): string {
  if ((a.role ?? "") === "merchant") return a.storeName ?? a.name ?? "Toko";
  return a.name ?? "Pengguna";
}

function subAkun(a: DashboardUser): string {
  const peran = LABEL_PERAN[String(a.role ?? "")] ?? String(a.role ?? "");
  if ((a.role ?? "") === "merchant" && a.storeName && a.name !== a.storeName)
    return `${peran} · ${a.name}`;
  return peran;
}

export const FloatingChatWidget: React.FC = () => {
  const ctx = useDashboard();
  const toast = useToast();
  const saya = ctx.user.id;
  const [terbuka, setTerbuka] = useState(false);
  const [tampilan, setTampilan] = useState<Tampilan>("daftar");
  const [aktifId, setAktifId] = useState<string | null>(null);
  const [cari, setCari] = useState("");
  const [filterPeran, setFilterPeran] = useState<string>("semua");
  const [teks, setTeks] = useState("");
  const [foto, setFoto] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const bawahRef = useRef<HTMLDivElement | null>(null);
  const kunciSeen = `zeta-dash-chat-seen:${saya}`;
  const [seen, setSeen] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem(kunciSeen) ?? "{}") as Record<
        string,
        string
      >;
    } catch {
      return {};
    }
  });

  /** Hanya percakapan yang anggotanya saya (admin melihat semua di
   * snapshot — yang bukan anggotanya disaring di sini). */
  const percakapan = useMemo(() => {
    const semua = koleksiArray(ctx.data, "zeta-conversations-v2");
    return semua
      .filter((c) => ((c.members as string[] | undefined) ?? []).includes(saya))
      .sort((a, b) => {
        const ma = ((a.messages as Pesan[] | undefined) ?? []) as Pesan[];
        const mb = ((b.messages as Pesan[] | undefined) ?? []) as Pesan[];
        const ta = ma.length ? waktuPesan(ma[ma.length - 1]) : Date.parse(String(a.createdAt ?? "")) || 0;
        const tb = mb.length ? waktuPesan(mb[mb.length - 1]) : Date.parse(String(b.createdAt ?? "")) || 0;
        return tb - ta;
      });
  }, [ctx.data, saya]);

  const lawanDari = (c: ZetaRecord): DashboardUser | undefined => {
    const lawanId = ((c.members as string[] | undefined) ?? []).find(
      (m) => m !== saya,
    );
    return ctx.accounts.find((a) => a.id === lawanId);
  };

  /** Jumlah percakapan dengan pesan masuk yang belum dilihat. */
  const belumDibaca = useMemo(() => {
    let n = 0;
    for (const c of percakapan) {
      const msgs = ((c.messages as Pesan[] | undefined) ?? []) as Pesan[];
      const masuk = [...msgs].reverse().find((m) => m.sender !== saya);
      if (!masuk) continue;
      const terakhirDilihat = Date.parse(seen[String(c.id)] ?? "") || 0;
      if (waktuPesan(masuk) > terakhirDilihat) n += 1;
    }
    return n;
  }, [percakapan, seen, saya]);

  const tandaiDibaca = (convId: string, sampaiIso: string) => {
    setSeen((prev) => {
      const next = { ...prev, [convId]: sampaiIso };
      try {
        localStorage.setItem(kunciSeen, JSON.stringify(next));
      } catch {
        /* penyimpanan penuh — badge tetap jalan di sesi ini */
      }
      return next;
    });
  };

  const aktif = percakapan.find((c) => String(c.id) === aktifId) ?? null;
  const pesanAktif = ((aktif?.messages as Pesan[] | undefined) ?? []) as Pesan[];

  // Thread yang sedang dibuka ikut menandai pesan masuk baru sebagai
  // dibaca (polling 30 detik membawa pesan balasan ke context).
  useEffect(() => {
    if (!aktif || tampilan !== "thread") return;
    const masuk = [...pesanAktif].reverse().find((m) => m.sender !== saya);
    if (!masuk) return;
    const terakhirDilihat = Date.parse(seen[String(aktif.id)] ?? "") || 0;
    if (waktuPesan(masuk) > terakhirDilihat) {
      tandaiDibaca(
        String(aktif.id),
        String(masuk.createdAt ?? masuk.at ?? ""),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pesanAktif, aktifId, tampilan]);

  useEffect(() => {
    bawahRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [pesanAktif.length, aktifId, tampilan]);

  const simpan = async (
    changes: Array<{ key: string; id: string; before: unknown; after: unknown }>,
  ): Promise<boolean> => {
    try {
      const res = await dashboardPatch(ctx.slug, changes);
      ctx.setSnapshot(res);
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Gagal menyimpan.";
      if (/sudah berubah/i.test(msg)) {
        await ctx.refresh();
        toast.error("Data sudah berubah. Muat ulang selesai — silakan ulangi tindakan Anda.");
      } else {
        toast.error(msg);
      }
      return false;
    }
  };

  const bukaThread = (conv: ZetaRecord) => {
    setAktifId(String(conv.id));
    setTampilan("thread");
    const msgs = ((conv.messages as Pesan[] | undefined) ?? []) as Pesan[];
    if (msgs.length > 0) {
      const terakhir = msgs[msgs.length - 1];
      tandaiDibaca(
        String(conv.id),
        String(terakhir.createdAt ?? terakhir.at ?? new Date().toISOString()),
      );
    } else {
      tandaiDibaca(String(conv.id), new Date().toISOString());
    }
  };

  /** Kontak yang bisa diajak chat baru: semua akun bootstrap (server
   * yang mengirimnya) — termasuk yang sudah punya percakapan 2 orang
   * dengan saya; memilihnya membuka thread yang sudah ada, bukan
   * membuat duplikat. */
  const kontakBaru = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return ctx.accounts
      .filter((a) => a.id !== saya)
      .filter((a) => filterPeran === "semua" || String(a.role ?? "") === filterPeran)
      .filter(
        (a) =>
          !q ||
          `${labelAkun(a)} ${a.name ?? ""} ${a.storeName ?? ""} ${subAkun(a)}`
            .toLowerCase()
            .includes(q),
      )
      .sort((a, b) => labelAkun(a).localeCompare(labelAkun(b)));
  }, [ctx.accounts, saya, cari, filterPeran]);

  const daftarTersaring = useMemo(() => {
    const q = cari.trim().toLowerCase();
    if (!q) return percakapan;
    return percakapan.filter((c) => {
      const lawan = lawanDari(c);
      return `${labelAkun(lawan ?? ({} as DashboardUser))} ${lawan?.name ?? ""} ${lawan?.storeName ?? ""}`
        .toLowerCase()
        .includes(q);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [percakapan, cari]);

  const mulaiChat = async (lawanId: string) => {
    // Thread 2 orang yang sudah ada dibuka ulang — jangan buat duplikat.
    const sudahAda = percakapan.find(
      (c) =>
        ((c.members as string[] | undefined) ?? []).length === 2 &&
        ((c.members as string[] | undefined) ?? []).includes(lawanId),
    );
    if (sudahAda) {
      setCari("");
      bukaThread(sudahAda);
      return;
    }
    if (sibuk) return;
    setSibuk(true);
    const id = idBaru("conv");
    const ok = await simpan([
      {
        key: "zeta-conversations-v2",
        id,
        before: null,
        after: { id, members: [saya, lawanId], messages: [] },
      },
    ]);
    setSibuk(false);
    if (!ok) return;
    setCari("");
    setAktifId(id);
    setTampilan("thread");
    tandaiDibaca(id, new Date().toISOString());
  };

  const lampirkanFoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      setFoto(await imageData(file));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Foto tidak valid.");
    }
  };

  const kirim = async () => {
    if (!aktif) return;
    const isi = teks.trim();
    if (!isi && !foto) return;
    setSibuk(true);
    const sekarang = new Date().toISOString();
    const pesanBaru: Pesan = {
      id: idBaru("msg"),
      sender: saya,
      text: isi || undefined,
      image: foto || undefined,
      createdAt: sekarang,
      at: sekarang,
    };
    const ok = await simpan([
      {
        key: "zeta-conversations-v2",
        id: String(aktif.id),
        before: aktif,
        after: { ...aktif, messages: [...pesanAktif, pesanBaru] },
      },
    ]);
    setSibuk(false);
    if (ok) {
      setTeks("");
      setFoto("");
    }
  };

  const lawanAktif = aktif ? lawanDari(aktif) : undefined;

  return (
    <div className="dash">
      {/* Tombol mengambang — selalu terlihat, di atas BottomNav. */}
      <button
        type="button"
        onClick={() => {
          setTerbuka((v) => !v);
          if (!terbuka) setTampilan("daftar");
        }}
        aria-label={terbuka ? "Tutup chat" : "Buka chat"}
        aria-expanded={terbuka}
        data-testid="floating-chat-fab"
        className="fixed bottom-[76px] right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--dash-accent)] text-white shadow-lg transition-colors hover:bg-[var(--dash-accent-hover)] lg:bottom-6 lg:right-6"
      >
        {terbuka ? (
          <X className="h-6 w-6" aria-hidden="true" />
        ) : (
          <MessageCircle className="h-6 w-6" aria-hidden="true" />
        )}
        {belumDibaca > 0 && !terbuka ? (
          <span
            data-testid="floating-chat-badge"
            className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-[var(--dash-card)] px-1.5 text-xs font-bold text-[var(--dash-accent)] ring-2 ring-[var(--dash-accent)]"
          >
            {belumDibaca > 99 ? "99+" : belumDibaca}
          </span>
        ) : null}
      </button>

      {terbuka ? (
        <section
          aria-label="Chat"
          data-testid="floating-chat-panel"
          className="fixed bottom-[140px] right-3 z-[60] flex h-[min(68dvh,540px)] w-[calc(100vw-1.5rem)] max-w-[380px] flex-col overflow-hidden rounded-xl border border-[var(--dash-border)] bg-[var(--dash-card)] text-[var(--dash-text)] shadow-xl lg:bottom-24 lg:right-6"
        >
          {/* Kepala panel */}
          <div className="flex items-center gap-2 border-b border-[var(--dash-border)] bg-[var(--dash-accent)] px-3 py-2.5 text-white">
            {tampilan === "thread" ? (
              <button
                type="button"
                onClick={() => {
                  setTampilan("daftar");
                  setAktifId(null);
                }}
                aria-label="Kembali ke daftar chat"
                className="flex min-h-9 min-w-9 items-center justify-center rounded-lg text-sm font-bold text-white hover:bg-white/10"
              >
                ←
              </button>
            ) : null}
            <MessageSquare className="h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-bold leading-tight">
                {tampilan === "thread"
                  ? (lawanAktif
                      ? labelAkun(lawanAktif)
                      : "Percakapan")
                  : tampilan === "baru"
                    ? "Chat baru"
                    : "Chat"}
              </h2>
              <p className="truncate text-xs text-white/80">
                {tampilan === "thread"
                  ? (lawanAktif
                      ? subAkun(lawanAktif)
                      : "")
                  : tampilan === "baru"
                    ? "Pilih kontak untuk memulai percakapan"
                    : `${percakapan.length} percakapan${belumDibaca > 0 ? ` · ${belumDibaca} belum dibaca` : ""}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void ctx.refresh()}
              aria-label="Muat ulang chat"
              title="Muat ulang chat"
              className="flex min-h-9 min-w-9 items-center justify-center rounded-lg text-white hover:bg-white/10"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setTerbuka(false)}
              aria-label="Tutup chat"
              className="flex min-h-9 min-w-9 items-center justify-center rounded-lg text-white hover:bg-white/10"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {tampilan === "thread" && aktif ? (
            <>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-[var(--dash-page)] px-3 py-3">
                {pesanAktif.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[var(--dash-label)]">
                    Belum ada pesan — tulis pesan pertama di bawah.
                  </p>
                ) : (
                  pesanAktif.map((m, i) => {
                    const milikSaya = m.sender === saya;
                    return (
                      <div
                        key={m.id ?? i}
                        className={`flex ${milikSaya ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-xl px-3 py-2 text-sm leading-relaxed ${
                            milikSaya
                              ? "bg-[var(--dash-accent)] text-white"
                              : "bg-[var(--dash-card)] text-[var(--dash-text)] ring-1 ring-inset ring-[var(--dash-border)]"
                          }`}
                        >
                          {m.image ? (
                            <img
                              src={m.image}
                              alt="Foto dalam percakapan"
                              className="mb-1.5 max-h-48 rounded-lg object-contain"
                            />
                          ) : null}
                          {m.text ? <p className="break-words">{m.text}</p> : null}
                          {m.createdAt ?? m.at ? (
                            <p
                              className={`mt-1 text-[11px] ${milikSaya ? "text-white/70" : "text-[var(--dash-label)]"}`}
                            >
                              {formatTanggalJam(m.createdAt ?? m.at)}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bawahRef} />
              </div>
              {foto ? (
                <div className="relative w-fit border-t border-[var(--dash-border)] bg-[var(--dash-card)] px-3 pt-2">
                  <img
                    src={foto}
                    alt="Foto siap dikirim"
                    className="max-h-32 rounded-lg object-contain"
                  />
                  <button
                    type="button"
                    aria-label="Hapus foto dari pesan"
                    onClick={() => setFoto("")}
                    className="absolute -right-1 -top-1 rounded-full bg-[var(--dash-card)] p-1 shadow ring-1 ring-[var(--dash-border)]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
              <div className="flex gap-2 border-t border-[var(--dash-border)] bg-[var(--dash-card)] p-2.5">
                <label className="flex min-h-11 cursor-pointer items-center rounded-lg border border-[var(--dash-border)] px-2.5 text-[var(--dash-text)] hover:bg-[var(--dash-page)]">
                  <ImagePlus className="h-5 w-5" aria-hidden="true" />
                  <span className="sr-only">Kirim foto di chat</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-label="Kirim foto di chat"
                    data-testid="floating-chat-photo-input"
                    onChange={(e) => {
                      void lampirkanFoto(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                    className="sr-only"
                  />
                </label>
                <input
                  type="text"
                  value={teks}
                  onChange={(e) => setTeks(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void kirim();
                  }}
                  placeholder="Tulis pesan…"
                  aria-label="Tulis pesan"
                  data-testid="floating-chat-input"
                  className="min-h-11 min-w-0 flex-1 rounded-lg border border-[var(--dash-border)] bg-[var(--dash-card)] px-3 py-2.5 text-sm text-[var(--dash-text)] outline-none placeholder:text-[var(--dash-label)] focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
                />
                <button
                  type="button"
                  disabled={sibuk || (!teks.trim() && !foto)}
                  onClick={() => void kirim()}
                  aria-label="Kirim pesan"
                  data-testid="floating-chat-send"
                  className="flex min-h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--dash-accent)] text-white transition-colors hover:bg-[var(--dash-accent-hover)] disabled:opacity-40"
                >
                  <Send className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Pencarian + tombol chat baru */}
              <div className="border-b border-[var(--dash-border)] bg-[var(--dash-card)] px-3 py-2.5">
                <div className="flex gap-2">
                  <label className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-[var(--dash-border)] px-3">
                    <Search className="h-4 w-4 shrink-0 text-[var(--dash-label)]" aria-hidden="true" />
                    <span className="sr-only">Cari chat atau kontak</span>
                    <input
                      type="text"
                      value={cari}
                      onChange={(e) => setCari(e.target.value)}
                      placeholder={tampilan === "baru" ? "Cari nama kontak…" : "Cari percakapan…"}
                      aria-label="Cari chat atau kontak"
                      data-testid="floating-chat-search"
                      className="min-w-0 flex-1 bg-transparent text-sm text-[var(--dash-text)] outline-none placeholder:text-[var(--dash-label)]"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setTampilan(tampilan === "baru" ? "daftar" : "baru");
                      setCari("");
                    }}
                    aria-label={tampilan === "baru" ? "Kembali ke daftar chat" : "Mulai chat baru"}
                    data-testid="floating-chat-new"
                    className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--dash-accent)] px-3 text-sm font-semibold text-white hover:bg-[var(--dash-accent-hover)]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {tampilan === "baru" ? "Batal" : "Baru"}
                  </button>
                </div>
                {tampilan === "baru" ? (
                  <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Saring kontak menurut peran">
                    {FILTER_PERAN.map((f) => (
                      <button
                        key={f.v}
                        type="button"
                        onClick={() => setFilterPeran(f.v)}
                        aria-pressed={filterPeran === f.v}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          filterPeran === f.v
                            ? "bg-[var(--dash-accent)] text-white"
                            : "border border-[var(--dash-border)] text-[var(--dash-text)]"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto bg-[var(--dash-card)]" data-testid="floating-chat-list">
                {tampilan === "baru" ? (
                  kontakBaru.length === 0 ? (
                    <p className="px-4 py-8 text-center text-sm text-[var(--dash-label)]">
                      Tidak ada kontak
                      {filterPeran !== "semua" ? " untuk peran ini" : ""} yang
                      cocok dengan pencarian — coba kata kunci atau peran lain.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[var(--dash-border)]">
                      {kontakBaru.map((a) => (
                        <li key={String(a.id)}>
                          <button
                            type="button"
                            onClick={() => void mulaiChat(String(a.id))}
                            data-testid="floating-chat-contact"
                            data-account-id={String(a.id)}
                            className="w-full px-4 py-3 text-left hover:bg-[var(--dash-page)]"
                          >
                            <span className="block truncate text-sm font-semibold text-[var(--dash-text)]">
                              {labelAkun(a)}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-[var(--dash-label)]">
                              {subAkun(a)}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )
                ) : daftarTersaring.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-[var(--dash-label)]">
                    {percakapan.length === 0
                      ? "Belum ada percakapan — tekan “Baru” untuk mulai chat dengan admin atau kontak Anda."
                      : "Tidak ada percakapan yang cocok."}
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--dash-border)]">
                    {daftarTersaring.map((c) => {
                      const lawan = lawanDari(c);
                      const msgs = ((c.messages as Pesan[] | undefined) ?? []) as Pesan[];
                      const terakhir = msgs[msgs.length - 1];
                      const masukTerakhir = [...msgs]
                        .reverse()
                        .find((m) => m.sender !== saya);
                      const adaBaru =
                        masukTerakhir &&
                        waktuPesan(masukTerakhir) >
                          (Date.parse(seen[String(c.id)] ?? "") || 0);
                      return (
                        <li key={String(c.id)}>
                          <button
                            type="button"
                            onClick={() => bukaThread(c)}
                            data-testid="floating-chat-thread"
                            data-conv-id={String(c.id)}
                            className="w-full px-4 py-3 text-left hover:bg-[var(--dash-page)]"
                          >
                            <span className="flex items-center gap-2">
                              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--dash-text)]">
                                {lawan ? labelAkun(lawan) : "Pengguna"}
                              </span>
                              {adaBaru ? (
                                <span
                                  data-testid="floating-chat-unread-dot"
                                  className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--dash-accent)]"
                                  aria-label="Ada pesan belum dibaca"
                                />
                              ) : null}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-[var(--dash-label)]">
                              {lawan ? subAkun(lawan) : ""}
                              {terakhir?.text
                                ? ` · ${terakhir.text}`
                                : terakhir?.image
                                  ? " · Foto"
                                  : ""}
                            </span>
                            {terakhir?.createdAt ?? terakhir?.at ? (
                              <span className="mt-0.5 block text-[11px] text-[var(--dash-label)]">
                                {formatTanggalJam(terakhir.createdAt ?? terakhir.at)}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>
      ) : null}
    </div>
  );
};
