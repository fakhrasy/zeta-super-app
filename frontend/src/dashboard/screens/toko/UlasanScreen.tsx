/**
 * Penilaian & ulasan pembeli — Fase 3 (baca + filter) + Fase 4 (balas).
 * Daftar semua ulasan toko; sorot bintang rendah (1–2) yang butuh
 * ditindaklanjuti; balasan merchant 1–500 karakter via PATCH order.
 */
import React, { useMemo, useState } from "react";
import { Star } from "lucide-react";
import { DataTable } from "../../../components/dashboard/DataTable";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { useToast } from "../../../components/dashboard/Toast";
import { formatTanggalJam } from "../../format";
import { patchSatu, useToko } from "./helpers";
import type { ZetaRecord } from "../../types";

export const UlasanScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [hanyaRendah, setHanyaRendah] = useState(false);
  const [detail, setDetail] = useState<ZetaRecord | null>(null);
  const [balasan, setBalasan] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const ulasan = useMemo(
    () =>
      toko.orders
        .filter((o) => o.review && typeof o.review.rating === "number")
        .sort((a, b) => (Date.parse(String(b.createdAt ?? "")) || 0) - (Date.parse(String(a.createdAt ?? "")) || 0)),
    [toko.orders],
  );
  const rendah = ulasan.filter((o) => Number(o.review.rating) <= 2);
  const belumDibalas = ulasan.filter((o) => !o.review.reply);
  const rata = ulasan.length
    ? ulasan.reduce((s, o) => s + Number(o.review.rating), 0) / ulasan.length
    : null;

  const tampil = hanyaRendah ? rendah : ulasan;

  const bukaDetail = (o: ZetaRecord) => {
    setDetail(o);
    setBalasan(String(o.review?.reply?.text ?? ""));
  };

  const kirimBalasan = async () => {
    if (!detail) return;
    const teks = balasan.trim();
    if (teks.length < 1 || teks.length > 500) {
      toast.error("Balasan 1–500 karakter.");
      return;
    }
    setSibuk(true);
    const ok = await patchSatu(
      toko,
      "zeta-orders-v2",
      detail,
      {
        ...detail,
        review: {
          ...detail.review,
          reply: { text: teks, by: toko.user.id, at: new Date().toISOString() },
        },
      },
      "Balasan terkirim.",
      toast,
    );
    setSibuk(false);
    if (ok) setDetail(null);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <p className="flex items-center gap-1 text-sm text-[var(--dash-label)]">
            <Star className="h-4 w-4 text-[#EAB308]" aria-hidden="true" /> Rating rata-rata
          </p>
          <p className="mt-1 text-3xl font-bold">{rata === null ? "—" : rata.toFixed(1)}</p>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <p className="text-sm text-[var(--dash-label)]">Jumlah ulasan</p>
          <p className="mt-1 text-3xl font-bold">{ulasan.length}</p>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <p className="text-sm text-[var(--dash-label)]">Bintang rendah (1–2)</p>
          <p className={`mt-1 text-3xl font-bold ${rendah.length > 0 ? "text-[#DC2626]" : ""}`}>{rendah.length}</p>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <p className="text-sm text-[var(--dash-label)]">Belum dibalas</p>
          <p className="mt-1 text-3xl font-bold">{belumDibalas.length}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter ulasan">
        <button
          type="button"
          aria-pressed={!hanyaRendah}
          onClick={() => setHanyaRendah(false)}
          className={`min-h-11 rounded-lg px-4 text-sm font-semibold ${!hanyaRendah ? "bg-[var(--dash-accent)] text-white" : "border border-[#E5E7EB] bg-white"}`}
        >
          Semua ulasan ({ulasan.length})
        </button>
        <button
          type="button"
          aria-pressed={hanyaRendah}
          onClick={() => setHanyaRendah(true)}
          className={`min-h-11 rounded-lg px-4 text-sm font-semibold ${hanyaRendah ? "bg-[#DC2626] text-white" : "border border-[#E5E7EB] bg-white"}`}
        >
          Bintang rendah 1–2 ({rendah.length})
        </button>
      </div>

      <DataTable
        columns={[
          {
            key: "rating",
            label: "Bintang",
            render: (r) => (
              <span className="font-semibold text-[#854D0E]">
                {"★".repeat(Number(r.review.rating ?? 0))}
                {"☆".repeat(Math.max(0, 5 - Number(r.review.rating ?? 0)))}
              </span>
            ),
          },
          { key: "code", label: "Pesanan", render: (r) => String(r.code ?? r.id) },
          { key: "customerName", label: "Pembeli", render: (r) => String(r.customerName ?? toko.namaAkun(r.customerId) ?? "—") },
          { key: "comment", label: "Ulasan", render: (r) => String(r.review.comment ?? "") },
          { key: "createdAt", label: "Tanggal", render: (r) => formatTanggalJam(r.createdAt) },
          { key: "reply", label: "Balasan", render: (r) => (r.review.reply ? "Sudah dibalas" : "Belum dibalas") },
        ]}
        rows={tampil as Array<ZetaRecord & { id: string }>}
        searchFields={["code", "customerName"]}
        searchPlaceholder="Cari pesanan atau pembeli…"
        onSelect={(r) => bukaDetail(r)}
        emptyTitle={hanyaRendah ? "Tidak ada ulasan bintang rendah" : "Belum ada ulasan"}
        emptyMessage={hanyaRendah ? "Tidak ada ulasan 1–2 bintang untuk ditindaklanjuti." : "Ulasan pembeli untuk toko ini akan muncul di sini."}
      />

      <DetailDrawer
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Ulasan ${String(detail.code ?? detail.id)}` : "Ulasan"}
        subtitle={detail ? `${detail.customerName ?? toko.namaAkun(detail.customerId) ?? "Pembeli"} · ${formatTanggalJam(detail.createdAt)}` : undefined}
      >
        {detail ? (
          <div className="space-y-4">
            <p className="text-lg font-semibold text-[#854D0E]">
              {"★".repeat(Number(detail.review.rating ?? 0))}
              {"☆".repeat(Math.max(0, 5 - Number(detail.review.rating ?? 0)))}
            </p>
            {detail.review.comment ? <p className="text-sm leading-relaxed text-[#1A1A1A]">{String(detail.review.comment)}</p> : null}
            {detail.review.reply?.text ? (
              <div className="rounded-lg bg-[var(--dash-page)] p-3">
                <p className="text-xs font-semibold text-[var(--dash-label)]">Balasan toko</p>
                <p className="mt-1 text-sm text-[#1A1A1A]">{String(detail.review.reply.text)}</p>
              </div>
            ) : null}
            <div>
              <label className="text-sm font-medium" htmlFor="balasan-ulasan">
                {detail.review.reply ? "Ubah balasan" : "Balas ulasan"}
              </label>
              <textarea
                id="balasan-ulasan"
                value={balasan}
                onChange={(e) => setBalasan(e.target.value)}
                rows={4}
                maxLength={500}
                placeholder="Terima kasih atas ulasannya…"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
              />
              <p className="mt-1 text-xs text-[var(--dash-label)]">{balasan.length}/500 karakter</p>
            </div>
            <button
              type="button"
              disabled={sibuk}
              onClick={() => void kirimBalasan()}
              className="min-h-11 w-full rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {sibuk ? "Mengirim…" : "Kirim balasan"}
            </button>
          </div>
        ) : null}
      </DetailDrawer>
    </div>
  );
};
