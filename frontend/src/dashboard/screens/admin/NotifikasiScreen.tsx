/**
 * Notifikasi admin (v2.6.20) — tujuan tombol lonceng di header admin.
 *
 * Kotak masuk khusus admin: pesanan baru, pembayaran, retur, penarikan,
 * dan pengumuman/broadcast. Hanya notifikasi milik akun admin yang login
 * (server memfilter zeta-notifications-v2 per userId, termasuk admin).
 * Klik baris menandai dibaca lalu membuka halaman terkait (detail pesanan
 * lewat `?order=`, penarikan, monitor top-up). Tandai dibaca via PATCH —
 * server hanya mengizinkan perubahan field `read`.
 */
import React, { useMemo, useState } from "react";
import { Bell } from "lucide-react";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { useToast } from "../../../components/dashboard/Toast";
import { useDashboard } from "../../DashboardContext";
import { dashboardPatch } from "../../api";
import { formatTanggalJam } from "../../format";
import { daftar } from "./helpers";

const LABEL_TIPE: Record<string, string> = {
  order: "Pesanan",
  chat: "Chat",
  return: "Retur",
  withdrawal: "Penarikan",
  topup: "Top-up",
  broadcast: "Pengumuman",
  announcement: "Pengumuman",
};

export const NotifikasiAdmin: React.FC = () => {
  const { data, refresh, setSnapshot, navigate } = useDashboard();
  const toast = useToast();
  const [filter, setFilter] = useState("semua");
  const [sibukId, setSibukId] = useState<string | null>(null);

  const notifications = useMemo(
    () =>
      [...daftar(data, "zeta-notifications-v2")].sort(
        (a, b) =>
          (Date.parse(String(b.createdAt ?? "")) || 0) -
          (Date.parse(String(a.createdAt ?? "")) || 0),
      ),
    [data],
  );

  const daftarTampil = useMemo(() => {
    if (filter === "belum-dibaca") return notifications.filter((n) => n.read !== true);
    if (filter === "pesanan") return notifications.filter((n) => n.type === "order");
    if (filter === "pengumuman") {
      return notifications.filter(
        (n) =>
          n.type === "broadcast" ||
          n.type === "announcement" ||
          /pengumuman|aturan|promo platform/i.test(String(n.title ?? "") + String(n.body ?? "")),
      );
    }
    return notifications;
  }, [notifications, filter]);

  const belumDibaca = notifications.filter((n) => n.read !== true).length;

  /** Patch diam-diam (tanpa toast sukses per item — patchAdmin selalu toast). */
  const patchDiam = async (notif: (typeof notifications)[number]): Promise<boolean> => {
    try {
      const res = await dashboardPatch("admin", [
        { key: "zeta-notifications-v2", id: String(notif.id), before: notif, after: { ...notif, read: true } },
      ]);
      setSnapshot(res);
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Gagal menyimpan.";
      toast.error(msg);
      if (msg.includes("Data sudah berubah")) await refresh();
      return false;
    }
  };

  const tandaiDibaca = async (id: string) => {
    const notif = notifications.find((n) => String(n.id) === id);
    if (!notif || notif.read === true) return;
    setSibukId(id);
    await patchDiam(notif);
    setSibukId(null);
  };

  const tandaiSemua = async () => {
    const target = notifications.filter((n) => n.read !== true);
    if (target.length === 0) return;
    setSibukId("semua");
    let berhasil = 0;
    for (const n of target) {
      if (await patchDiam(n)) berhasil += 1;
    }
    setSibukId(null);
    if (berhasil > 0) toast.success(`${berhasil} notifikasi ditandai sudah dibaca.`);
  };

  /** Klik baris: tandai dibaca, lalu buka halaman terkait notifikasi. */
  const buka = (n: (typeof notifications)[number]) => {
    void tandaiDibaca(String(n.id));
    if (n.orderId) {
      navigate(`/dashboard/admin/pesanan?order=${encodeURIComponent(String(n.orderId))}`);
    } else if (n.type === "withdrawal") {
      navigate("/dashboard/admin/penarikan");
    } else if (n.type === "topup") {
      navigate("/dashboard/admin/topup");
    } else if (n.type === "return") {
      navigate("/dashboard/admin/retur");
    }
    // chat / broadcast / pengumuman: tanpa halaman tujuan — cukup ditandai dibaca.
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter notifikasi">
          {(
            [
              { v: "semua", label: `Semua (${notifications.length})` },
              { v: "belum-dibaca", label: `Belum dibaca (${belumDibaca})` },
              { v: "pesanan", label: "Pesanan baru" },
              { v: "pengumuman", label: "Pengumuman" },
            ] as const
          ).map((f) => (
            <button
              key={f.v}
              type="button"
              aria-pressed={filter === f.v}
              onClick={() => setFilter(f.v)}
              className={`min-h-11 rounded-lg px-4 text-sm font-semibold ${
                filter === f.v ? "bg-[var(--dash-accent)] text-white" : "border border-[#E5E7EB] bg-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        {belumDibaca > 0 ? (
          <button
            type="button"
            disabled={sibukId === "semua"}
            onClick={() => void tandaiSemua()}
            className="min-h-11 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-semibold hover:border-[var(--dash-accent)] hover:text-[var(--dash-accent)]"
          >
            {sibukId === "semua" ? "Menyimpan…" : "Tandai semua sudah dibaca"}
          </button>
        ) : null}
      </div>

      {daftarTampil.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="Belum ada notifikasi"
          message="Notifikasi pesanan baru, pembayaran, retur, penarikan, dan pengumuman akan muncul di sini."
        />
      ) : (
        <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white">
          {daftarTampil.map((n) => (
            <li
              key={String(n.id)}
              className={`flex items-start gap-3 px-4 py-3 ${n.read === true ? "" : "bg-[var(--dash-page)]"}`}
            >
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--dash-accent)]/10 text-[var(--dash-accent)]">
                <Bell className="h-4 w-4" aria-hidden="true" />
              </span>
              <button
                type="button"
                disabled={sibukId === String(n.id)}
                onClick={() => buka(n)}
                className="min-w-0 flex-1 text-left disabled:opacity-50"
              >
                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#1A1A1A]">
                  {String(n.title ?? "Notifikasi")}
                  <StatusBadge
                    status={String(n.type ?? "order")}
                    label={LABEL_TIPE[String(n.type ?? "")] ?? String(n.type ?? "Lainnya")}
                    tone="info"
                  />
                  {n.read !== true ? (
                    <span className="rounded-full bg-[var(--dash-accent)] px-2 py-0.5 text-[11px] font-bold text-white">
                      Baru
                    </span>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-sm leading-relaxed text-[var(--dash-label)]">
                  {String(n.body ?? "")}
                </span>
                <span className="mt-0.5 block text-xs text-[var(--dash-label)]">
                  {formatTanggalJam(n.createdAt)}
                </span>
              </button>
              {n.read !== true ? (
                <button
                  type="button"
                  disabled={sibukId === String(n.id)}
                  onClick={() => void tandaiDibaca(String(n.id))}
                  className="shrink-0 text-sm font-semibold text-[var(--dash-accent)] hover:underline disabled:opacity-50"
                >
                  Tandai dibaca
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
