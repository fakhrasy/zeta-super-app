/**
 * Broadcast & pengumuman — kirim pengumuman ke semua pengguna atau satu
 * peran (POST /api/broadcast, admin saja; v2.6.18 fix) + daftar
 * notifikasi yang sudah terkirim (dari zeta-notifications-v2,
 * dikelompokkan per jenis). Satu notification dibuat server per
 * pengguna target.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { dashboardPost } from "../../api";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { useToast } from "../../../components/dashboard/Toast";
import { formatAngka, formatTanggalJam } from "../../format";
import { daftar, namaAkun } from "./helpers";

const LABEL_JENIS: Record<string, string> = {
  order: "Pesanan",
  chat: "Chat",
  return: "Retur",
  withdrawal: "Penarikan",
  broadcast: "Pengumuman",
};

const AUDIENCE_OPSI: Array<{ value: string; label: string }> = [
  { value: "all", label: "Semua pengguna" },
  { value: "buyer", label: "Pembeli" },
  { value: "merchant", label: "Merchant" },
  { value: "driver", label: "Driver" },
];

const inputCls =
  "min-h-14 w-full rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm text-[#1A1A1A] outline-none placeholder:text-[var(--dash-label)] focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20";

export const BroadcastAdmin: React.FC = () => {
  const { data, accounts, lastUpdated, refresh } = useDashboard();
  const toast = useToast();
  const [audience, setAudience] = useState("all");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const notifikasi = useMemo(
    () =>
      [...daftar(data, "zeta-notifications-v2")].sort((a, b) =>
        String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
      ),
    [data],
  );

  const perJenis = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of notifikasi) {
      m.set(String(n.type), (m.get(String(n.type)) ?? 0) + 1);
    }
    return [...m.entries()];
  }, [notifikasi]);

  const terkirimBroadcast = useMemo(
    () => notifikasi.filter((n) => String(n.type) === "broadcast"),
    [notifikasi],
  );

  const kirim = async () => {
    const judul = title.trim();
    const isi = message.trim();
    if (judul.length < 1 || judul.length > 200) {
      toast.error("Judul pengumuman 1–200 karakter.");
      return;
    }
    if (isi.length < 1 || isi.length > 1000) {
      toast.error("Isi pengumuman 1–1000 karakter.");
      return;
    }
    setSibuk(true);
    try {
      const j = (await dashboardPost("broadcast", {
        audience,
        title: judul,
        message: isi,
      })) as Record<string, unknown>;
      toast.success(
        `Pengumuman terkirim ke ${formatAngka(Number(j.terkirim ?? 0))} pengguna.`,
      );
      setTitle("");
      setMessage("");
      await refresh();
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Pengumuman gagal dikirim.",
      );
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Form kirim pengumuman */}
      <section aria-label="Kirim pengumuman baru">
        <h2 className="mb-2 text-base font-semibold text-[#1A1A1A]">
          Kirim pengumuman baru
        </h2>
        <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-4">
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Penerima</span>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              className={`${inputCls} mt-1`}
            >
              {AUDIENCE_OPSI.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Judul</span>
            <input
              type="text"
              value={title}
              maxLength={200}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Mis. Promo akhir pekan"
              className={`${inputCls} mt-1`}
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Isi pengumuman</span>
            <textarea
              value={message}
              maxLength={1000}
              rows={3}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tulis isi pengumuman untuk penerima…"
              className={`${inputCls} mt-1 py-3`}
            />
          </label>
          <button
            type="button"
            disabled={sibuk}
            onClick={() => void kirim()}
            className="min-h-14 w-full rounded-xl bg-[var(--dash-accent)] text-base font-semibold text-white transition-colors hover:bg-[var(--dash-accent-hover)] disabled:opacity-40"
          >
            {sibuk ? "Mengirim…" : "Kirim pengumuman"}
          </button>
          <p className="text-sm text-[var(--dash-label)]">
            Satu notifikasi dibuat untuk tiap pengguna target — penerima
            melihatnya di daftar notifikasi masing-masing.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiCard label="Notifikasi terkirim" value={formatAngka(notifikasi.length)} subtext="seluruh jenis" updatedAt={lastUpdated} />
        <KpiCard label="Pengumuman terkirim" value={formatAngka(terkirimBroadcast.length)} subtext="jenis broadcast" updatedAt={lastUpdated} />
      </div>

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">Per jenis notifikasi</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {perJenis.map(([type, n]) => (
            <div key={type} className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <p className="text-sm text-[var(--dash-label)]">{LABEL_JENIS[type] ?? type}</p>
              <p className="mt-1 text-2xl font-bold text-[#1A1A1A]">{formatAngka(n)}</p>
            </div>
          ))}
        </div>
      </section>

      <DataTable
        columns={[
          { key: "createdAt", label: "Waktu", render: (r) => formatTanggalJam(r.createdAt) },
          { key: "type", label: "Jenis", render: (r) => LABEL_JENIS[String(r.type)] ?? String(r.type) },
          { key: "userId", label: "Penerima", render: (r) => namaAkun(accounts, r.userId) },
          { key: "title", label: "Judul", render: (r) => <span className="font-semibold">{String(r.title ?? "")}</span> },
          { key: "body", label: "Isi", render: (r) => String(r.body ?? "") },
          { key: "read", label: "Dibaca", render: (r) => (r.read ? "Ya" : "Belum") },
        ]}
        rows={notifikasi}
        searchFields={["title", "body"]}
        searchPlaceholder="Cari judul atau isi…"
        emptyTitle="Belum ada notifikasi terkirim"
        emptyMessage="Notifikasi dari event pesanan, retur, penarikan, dan pengumuman akan muncul di sini."
      />
    </div>
  );
};
