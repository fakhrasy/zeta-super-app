/**
 * Tiket bantuan — F-A8 (v2.6.20 fix round).
 *
 * Paritas panel Kendali lama (AdminView "Tiket Bantuan"): admin membalas
 * + menyelesaikan tiket pelanggan. Sebelum fix ini dashboard admin tidak
 * punya layar tiket sama sekali — Ringkasan hanya menghitung tiket terbuka.
 *
 * Data: koleksi zeta-tickets-v2 dari bootstrap admin (semua tiket terlihat
 * admin; authorize() server mengizinkan admin mengubah status + adminReply
 * tiket mana pun). Balas = status "resolved" + adminReply, sama seperti
 * AdminView lama ("Kirim & Selesaikan"). "Tandai selesai" menyelesaikan
 * tanpa balasan; "Buka kembali" mengembalikan status open (balasan lama
 * tetap tersimpan).
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { Tabs } from "../../../components/dashboard/Tabs";
import { useToast } from "../../../components/dashboard/Toast";
import { formatTanggalJam } from "../../format";
import { daftar, namaAkun, patchAdmin } from "./helpers";

const LABEL_STATUS: Record<string, string> = {
  open: "Terbuka",
  in_progress: "Diproses",
  resolved: "Selesai",
};

const LABEL_KATEGORI: Record<string, string> = {
  layanan: "Layanan",
  pembayaran: "Pembayaran",
  mitra: "Mitra",
  sistem: "Sistem",
};

export const TiketAdmin: React.FC = () => {
  const { data, accounts, refresh, setSnapshot } = useDashboard();
  const toast = useToast();
  const [tab, setTab] = useState("terbuka");
  const [balasan, setBalasan] = useState<Record<string, string>>({});
  const [sibukId, setSibukId] = useState<string | null>(null);

  const semuaTiket = useMemo(
    () =>
      [...daftar(data, "zeta-tickets-v2")].sort((a, b) =>
        String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
      ),
    [data],
  );

  const terbuka = useMemo(
    () => semuaTiket.filter((t) => String(t.status) !== "resolved"),
    [semuaTiket],
  );
  const selesai = useMemo(
    () => semuaTiket.filter((t) => String(t.status) === "resolved"),
    [semuaTiket],
  );
  const tampil = tab === "terbuka" ? terbuka : tab === "selesai" ? selesai : semuaTiket;

  const tabs = [
    { value: "terbuka", label: "Terbuka", count: terbuka.length },
    { value: "semua", label: "Semua", count: semuaTiket.length },
    { value: "selesai", label: "Selesai", count: selesai.length },
  ];

  const ubahTiket = async (
    tiket: (typeof semuaTiket)[number],
    sesudah: Record<string, unknown>,
    pesanSukses: string,
  ): Promise<boolean> => {
    setSibukId(String(tiket.id));
    const ok = await patchAdmin(
      [
        {
          key: "zeta-tickets-v2",
          id: String(tiket.id),
          before: tiket,
          after: { ...tiket, ...sesudah },
        },
      ],
      { setSnapshot, refresh },
      toast,
      pesanSukses,
    );
    setSibukId(null);
    return ok;
  };

  const kirimBalasan = async (tiket: (typeof semuaTiket)[number]) => {
    const teks = (balasan[String(tiket.id)] ?? "").trim();
    if (!teks) {
      toast.error("Tulis balasan dulu.");
      return;
    }
    const ok = await ubahTiket(
      tiket,
      { status: "resolved", adminReply: teks },
      "Balasan terkirim — tiket diselesaikan.",
    );
    if (ok) {
      setBalasan((prev) => ({ ...prev, [String(tiket.id)]: "" }));
    }
  };

  if (semuaTiket.length === 0) {
    return (
      <EmptyState
        title="Belum ada tiket bantuan"
        message="Tiket yang dibuat pelanggan (dari pesanan bermasalah) akan muncul di sini."
      />
    );
  }

  return (
    <div className="space-y-5">
      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      {tampil.length === 0 ? (
        <EmptyState
          title={tab === "terbuka" ? "Tidak ada tiket terbuka" : "Tidak ada tiket selesai"}
          message={
            tab === "terbuka"
              ? "Semua tiket sudah ditanggapi."
              : "Tiket yang diselesaikan akan muncul di sini."
          }
        />
      ) : (
        <div className="space-y-4">
          {tampil.map((t) => {
            const status = String(t.status ?? "open");
            const selesai_ = status === "resolved";
            const sibuk = sibukId === String(t.id);
            return (
              <article
                key={String(t.id)}
                className="rounded-xl border border-[#E5E7EB] bg-white p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2">
                  <p className="text-sm">
                    <span className="font-mono font-bold text-[#1A1A1A]">{String(t.code ?? t.id)}</span>
                    <span className="text-[var(--dash-label)]">
                      {" · "}
                      {String(t.userName ?? namaAkun(accounts, String(t.userId ?? "")))}
                      {t.userEmail ? ` (${String(t.userEmail)})` : ""}
                    </span>
                  </p>
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                      selesai_
                        ? "bg-[#EAF3EE] text-[#0E6B4F]"
                        : "bg-[#FEF3C7] text-[#92400E]"
                    }`}
                  >
                    {LABEL_STATUS[status] ?? status}
                  </span>
                </div>

                <h3 className="mt-3 text-sm font-bold text-[#1A1A1A]">{String(t.subject ?? "—")}</h3>
                <p className="mt-1 text-sm leading-relaxed text-[var(--dash-label)]">
                  {String(t.message ?? "")}
                </p>
                <p className="mt-2 text-xs text-[var(--dash-label)]">
                  {LABEL_KATEGORI[String(t.category ?? "")] ?? String(t.category ?? "—")}
                  {t.orderId ? ` · Pesanan ${String(t.orderId)}` : ""}
                  {t.createdAt ? ` · ${formatTanggalJam(t.createdAt)}` : ""}
                </p>

                {t.adminReply ? (
                  <div className="mt-3 rounded-lg border border-[#E5E7EB] bg-[var(--dash-page)] p-3 text-sm">
                    <span className="block font-semibold text-[#1A1A1A]">Balasan admin:</span>
                    <span className="text-[var(--dash-label)]">{String(t.adminReply)}</span>
                  </div>
                ) : null}

                {selesai_ ? (
                  <button
                    type="button"
                    disabled={sibuk}
                    onClick={() => void ubahTiket(t, { status: "open" }, "Tiket dibuka kembali.")}
                    className="mt-3 min-h-11 rounded-lg border border-[#E5E7EB] px-4 py-2 text-sm font-semibold text-[#1A1A1A] hover:bg-[var(--dash-page)] disabled:opacity-50"
                  >
                    {sibuk ? "Menyimpan…" : "Buka kembali"}
                  </button>
                ) : (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      aria-label={`Balasan untuk tiket ${String(t.code ?? t.id)}`}
                      placeholder="Tulis balasan untuk pelanggan…"
                      value={balasan[String(t.id)] ?? ""}
                      onChange={(e) =>
                        setBalasan((prev) => ({ ...prev, [String(t.id)]: e.target.value }))
                      }
                      className="min-h-11 flex-1 rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={sibuk}
                        onClick={() => void kirimBalasan(t)}
                        className="min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--dash-accent-hover)] disabled:opacity-50"
                      >
                        {sibuk ? "Mengirim…" : "Kirim & selesaikan"}
                      </button>
                      <button
                        type="button"
                        disabled={sibuk}
                        onClick={() => void ubahTiket(t, { status: "resolved" }, "Tiket diselesaikan.")}
                        className="min-h-11 rounded-lg border border-[#E5E7EB] px-4 py-2 text-sm font-semibold text-[#1A1A1A] hover:bg-[var(--dash-page)] disabled:opacity-50"
                      >
                        Tandai selesai
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
