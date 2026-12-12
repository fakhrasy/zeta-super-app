/**
 * Chat pembeli, driver & admin — Fase 1 (+ paritas ChatWorkspace lama,
 * v2.6.20).
 * Balas chat pembeli (tanya stok, konfirmasi pesanan), koordinasi
 * dengan driver yang ditugaskan ke pesanan toko, dan chat dengan
 * Super Admin — seperti chat ZETA yang sudah ada (ChatWorkspace):
 * semua peran bisa saling ngechat, percakapan baru bisa dimulai dari
 * daftar "Kontak lainnya", pesan teks + foto. Pesan dikirim lewat
 * PATCH conversations (pesan lama tidak boleh diubah — server 422);
 * foto dikirim sebagai data URL (imageData, sama seperti chat lama).
 * Model percakapan yang sama: conversations members[] + messages.
 */
import React, { useMemo, useState } from "react";
import { ImagePlus, MessageSquare, Send, X } from "lucide-react";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { useToast } from "../../../components/dashboard/Toast";
import { formatTanggalJam } from "../../format";
import { imageData } from "../../../utils/operations";
import { buatRecord, idBaru, patchSatu, useToko } from "./helpers";
import type { ZetaRecord } from "../../types";

interface Pesan {
  sender?: string;
  text?: string;
  image?: string;
  createdAt?: string;
}

type TabChat = "pembeli" | "driver" | "admin";

const PERAN_TAB: Record<TabChat, string> = {
  pembeli: "buyer",
  driver: "driver",
  admin: "admin",
};

const LABEL_PERAN: Record<string, string> = {
  admin: "Super Admin",
  buyer: "Pembeli",
  driver: "Mitra driver",
  merchant: "Toko",
};

export const ChatScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [tab, setTab] = useState<TabChat>("pembeli");
  const [aktifId, setAktifId] = useState<string | null>(null);
  const [teks, setTeks] = useState("");
  const [foto, setFoto] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const percakapan = useMemo(() => {
    const saya = toko.user.id;
    return toko.conversations
      .filter((c) => (c.members as string[] | undefined)?.includes(saya))
      .map((c) => {
        const lawanId = ((c.members as string[]) ?? []).find((m) => m !== saya);
        const lawan = toko.accounts.find((a) => a.id === lawanId);
        return { conv: c, lawanId, lawan, peran: lawan?.role ?? "" };
      })
      .filter((x) => x.peran === PERAN_TAB[tab])
      .sort((a, b) => {
        const ma = (a.conv.messages as Pesan[] | undefined) ?? [];
        const mb = (b.conv.messages as Pesan[] | undefined) ?? [];
        const ta = Date.parse(String(ma[ma.length - 1]?.createdAt ?? a.conv.createdAt ?? "")) || 0;
        const tb = Date.parse(String(mb[mb.length - 1]?.createdAt ?? b.conv.createdAt ?? "")) || 0;
        return tb - ta;
      });
  }, [toko.conversations, toko.user.id, toko.accounts, tab]);

  /** Akun yang bisa diajak chat — semua akun bootstrap, termasuk yang
   * sudah punya percakapan 2 orang dengan saya (memilihnya membuka
   * thread yang sudah ada, bukan membuat duplikat). Daftar akun
   * bootstrap merchant memang hanya berisi diri + counterparty +
   * admin (lihat ZetaStore::dashboardSnapshot), jadi inilah seluruh
   * kontak yang bisa dijangkau dari dashboard. Difilter mengikuti tab
   * yang aktif (pembeli/driver/admin), seperti filter peran chat lama. */
  const kontakLainnya = useMemo(() => {
    const saya = toko.user.id;
    return toko.accounts
      .filter((a) => a.id !== saya)
      .filter((a) => (a.role ?? "") === PERAN_TAB[tab])
      .sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? "")));
  }, [toko.accounts, toko.user.id, tab]);

  const aktif = percakapan.find((x) => String(x.conv.id) === aktifId)?.conv ?? null;
  const pesanAktif = ((aktif?.messages as Pesan[] | undefined) ?? []) as Pesan[];

  const mulaiChat = async (lawanId: string, peran: string) => {
    // Thread 2 orang yang sudah ada dibuka ulang — jangan buat duplikat.
    const sudahAda = toko.conversations.find(
      (c) =>
        ((c.members as string[]) ?? []).length === 2 &&
        ((c.members as string[]) ?? []).includes(toko.user.id) &&
        ((c.members as string[]) ?? []).includes(lawanId),
    );
    if (sudahAda) {
      setTab(peran === "buyer" ? "pembeli" : peran === "driver" ? "driver" : "admin");
      setAktifId(String(sudahAda.id));
      return;
    }
    const id = idBaru("conv");
    const ok = await buatRecord(
      toko,
      "zeta-conversations-v2",
      { id, members: [toko.user.id, lawanId], messages: [] },
      "Percakapan baru dibuka.",
      toast,
    );
    if (!ok) return;
    setTab(peran === "buyer" ? "pembeli" : peran === "driver" ? "driver" : "admin");
    setAktifId(id);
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
    const pesanBaru: Pesan = {
      sender: toko.user.id,
      text: isi || undefined,
      image: foto || undefined,
      createdAt: new Date().toISOString(),
    };
    const ok = await patchSatu(
      toko,
      "zeta-conversations-v2",
      aktif,
      { ...aktif, messages: [...pesanAktif, pesanBaru] },
      "Pesan terkirim.",
      toast,
    );
    setSibuk(false);
    if (ok) {
      setTeks("");
      setFoto("");
    }
  };

  const judulKosong: Record<TabChat, string> = {
    pembeli: "Belum ada chat pembeli",
    driver: "Belum ada chat driver",
    admin: "Belum ada chat admin",
  };
  const pesanKosong: Record<TabChat, string> = {
    pembeli: "Chat dari pembeli toko Anda akan muncul di sini.",
    driver: "Chat dengan driver yang mengantar pesanan toko Anda akan muncul di sini.",
    admin: "Chat dengan Super Admin akan muncul di sini — atau mulai dari Kontak lainnya di bawah.",
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <section className="rounded-xl border border-[#E5E7EB] bg-white p-4 lg:col-span-1">
        <div className="flex gap-2" role="tablist" aria-label="Jenis chat">
          {(
            [
              { v: "pembeli", label: "Chat pembeli" },
              { v: "driver", label: "Chat driver" },
              { v: "admin", label: "Chat admin" },
            ] as const
          ).map((t) => (
            <button
              key={t.v}
              type="button"
              role="tab"
              aria-selected={tab === t.v}
              onClick={() => {
                setTab(t.v);
                setAktifId(null);
              }}
              className={`min-h-11 flex-1 rounded-lg px-3 text-sm font-semibold ${
                tab === t.v ? "bg-[var(--dash-accent)] text-white" : "border border-[#E5E7EB] text-[#1A1A1A]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {percakapan.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title={judulKosong[tab]}
            message={pesanKosong[tab]}
            className="mt-4 border-none py-6"
          />
        ) : (
          <ul className="mt-3 divide-y divide-[#E5E7EB]">
            {percakapan.map(({ conv, lawan, lawanId }) => {
              const msgs = (conv.messages as Pesan[] | undefined) ?? [];
              const terakhir = msgs[msgs.length - 1];
              return (
                <li key={String(conv.id)}>
                  <button
                    type="button"
                    onClick={() => setAktifId(String(conv.id))}
                    className={`w-full rounded-lg px-2 py-3 text-left hover:bg-[var(--dash-page)] ${
                      aktifId === String(conv.id) ? "bg-[var(--dash-page)]" : ""
                    }`}
                  >
                    <span className="block truncate text-sm font-semibold text-[#1A1A1A]">
                      {lawan?.name ?? lawanId ?? "Pengguna"}
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-[var(--dash-label)]">
                      {terakhir?.text ?? (terakhir?.image ? "Foto" : "Belum ada pesan")}
                    </span>
                    {terakhir?.createdAt ? (
                      <span className="mt-0.5 block text-xs text-[var(--dash-label)]">
                        {formatTanggalJam(terakhir.createdAt)}
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {kontakLainnya.length > 0 ? (
          <div className="mt-4 border-t border-[#E5E7EB] pt-3">
            <p className="px-2 text-xs font-semibold uppercase tracking-wider text-[var(--dash-label)]">
              Kontak lainnya
            </p>
            <ul className="mt-1 divide-y divide-[#E5E7EB]">
              {kontakLainnya.map((a) => (
                <li key={String(a.id)}>
                  <button
                    type="button"
                    onClick={() => void mulaiChat(String(a.id), String(a.role ?? ""))}
                    className="w-full rounded-lg px-2 py-2.5 text-left hover:bg-[var(--dash-page)]"
                  >
                    <span className="block truncate text-sm font-semibold text-[#1A1A1A]">
                      {a.name ?? "Pengguna"}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-[var(--dash-label)]">
                      {a.storeName ?? LABEL_PERAN[String(a.role ?? "")] ?? String(a.role ?? "")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className="flex min-h-[480px] flex-col rounded-xl border border-[#E5E7EB] bg-white p-4 lg:col-span-2">
        {!aktif ? (
          <EmptyState
            icon={MessageSquare}
            title="Pilih percakapan"
            message="Pilih salah satu chat di sebelah kiri untuk membaca dan membalas."
            className="m-auto border-none"
          />
        ) : (
          <>
            <h3 className="border-b border-[#E5E7EB] pb-3 text-base font-semibold text-[#1A1A1A]">
              {toko.accounts.find(
                (a) => a.id === ((aktif.members as string[]) ?? []).find((m) => m !== toko.user.id),
              )?.name ?? "Percakapan"}
            </h3>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto py-4">
              {pesanAktif.length === 0 ? (
                <EmptyState title="Belum ada pesan" message="Mulai percakapan dengan mengirim pesan di bawah." className="border-none py-6" />
              ) : (
                pesanAktif.map((m, i) => {
                  const saya = m.sender === toko.user.id;
                  return (
                    <div key={i} className={`flex ${saya ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[80%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                          saya ? "bg-[var(--dash-accent)] text-white" : "bg-[var(--dash-page)] text-[#1A1A1A]"
                        }`}
                      >
                        {m.image ? (
                          <img src={m.image} alt="Foto dalam percakapan" className="mb-1.5 max-h-56 rounded-lg object-contain" />
                        ) : null}
                        {m.text ? <p>{m.text}</p> : null}
                        {m.createdAt ? (
                          <p className={`mt-1 text-[11px] ${saya ? "text-white/70" : "text-[var(--dash-label)]"}`}>
                            {formatTanggalJam(m.createdAt)}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            {foto ? (
              <div className="relative mb-2 w-fit">
                <img src={foto} alt="Foto siap dikirim" className="max-h-40 rounded-lg object-contain" />
                <button
                  type="button"
                  aria-label="Hapus foto dari pesan"
                  onClick={() => setFoto("")}
                  className="absolute -right-2 -top-2 rounded-full bg-white p-1 shadow"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : null}
            <div className="flex gap-2 border-t border-[#E5E7EB] pt-3">
              <label className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm font-semibold text-[#1A1A1A] hover:bg-[var(--dash-page)]">
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Foto</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  aria-label="Kirim foto di chat"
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
                placeholder="Tulis balasan…"
                aria-label="Tulis balasan"
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
              />
              <button
                type="button"
                disabled={sibuk || (!teks.trim() && !foto)}
                onClick={() => void kirim()}
                className="flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--dash-accent-hover)] disabled:opacity-50"
              >
                <Send className="h-4 w-4" aria-hidden="true" /> Kirim
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
