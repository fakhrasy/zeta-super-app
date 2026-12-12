/**
 * Manajemen retur & komplain — tiga tab: pengajuan retur (putuskan
 * setuju/tolak + catatan; persetujuan merefund ke ZetaPay pembeli di
 * server), tiket komplain (balas sebagai admin), dan laporan masalah
 * pengiriman (ubah status open → in_progress → resolved + catatan).
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { useToast } from "../../../components/dashboard/Toast";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { Tabs } from "../../../components/dashboard/Tabs";
import { ConfirmDialog } from "../../../components/dashboard/ConfirmDialog";
import { formatRupiah, formatTanggalJam } from "../../format";
import { daftar, namaAkun, namaToko, patchAdmin } from "./helpers";
import type { ZetaRecord } from "../../types";

const ISSUE_LABEL: Record<string, string> = {
  alamat_salah: "Alamat salah",
  penerima_tidak_ada: "Penerima tidak ada",
  barang_rusak: "Barang rusak",
  kendaraan_mogok: "Kendaraan mogok",
  cuaca: "Cuaca",
  lainnya: "Lainnya",
};

export const ReturAdmin: React.FC = () => {
  const { data, accounts, refresh, setSnapshot } = useDashboard();
  const toast = useToast();
  const [tab, setTab] = useState("retur");
  const [pilih, setPilih] = useState<ZetaRecord | null>(null);
  const [catatan, setCatatan] = useState("");
  const [balasanTiket, setBalasanTiket] = useState("");
  const [konfirm, setKonfirm] = useState<"approved" | "rejected" | null>(null);
  const [memproses, setMemproses] = useState(false);

  const semuaReturns = useMemo(() => daftar(data, "zeta-returns-v2"), [data]);
  const semuaTiket = useMemo(() => daftar(data, "zeta-tickets-v2"), [data]);
  const semuaIssues = useMemo(() => daftar(data, "zeta-delivery-issues-v1"), [data]);
  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const kodeOrder = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of semuaOrder) m.set(String(o.id), String(o.code ?? o.id));
    return m;
  }, [semuaOrder]);

  const returUrut = useMemo(
    () =>
      [...semuaReturns].sort((a, b) =>
        String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
      ),
    [semuaReturns],
  );
  const tiketUrut = useMemo(
    () =>
      [...semuaTiket].sort((a, b) =>
        String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
      ),
    [semuaTiket],
  );
  const isuUrut = useMemo(
    () =>
      [...semuaIssues].sort((a, b) =>
        String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
      ),
    [semuaIssues],
  );

  const returBuka = returUrut.filter((r) => r.status === "open").length;
  const tiketBuka = tiketUrut.filter((t) => t.status === "open").length;
  const isuBuka = isuUrut.filter((i) => i.status !== "resolved").length;

  function tutupDetail() {
    setPilih(null);
    setCatatan("");
    setBalasanTiket("");
    setKonfirm(null);
  }

  async function putuskanRetur(keputusan: "approved" | "rejected") {
    if (!pilih) return;
    if (catatan.trim().length < 3 || catatan.trim().length > 500) {
      toast.error("Catatan keputusan 3–500 karakter.");
      return;
    }
    setMemproses(true);
    const ok = await patchAdmin(
      [
        {
          key: "zeta-returns-v2",
          id: String(pilih.id),
          before: pilih,
          after: { ...pilih, status: keputusan, decisionNote: catatan.trim() },
        },
      ],
      { setSnapshot, refresh },
      toast,
      keputusan === "approved"
        ? `Retur disetujui — refund ${formatRupiah(Number(pilih.refundAmount) || 0)} masuk ke ZetaPay pembeli.`
        : "Retur ditolak.",
    );
    setMemproses(false);
    if (ok) tutupDetail();
  }

  async function balasTiket() {
    if (!pilih) return;
    const teks = balasanTiket.trim();
    if (teks.length < 1) {
      toast.error("Tulis balasan dulu.");
      return;
    }
    setMemproses(true);
    const ok = await patchAdmin(
      [
        {
          key: "zeta-tickets-v2",
          id: String(pilih.id),
          before: pilih,
          after: { ...pilih, adminReply: teks, status: "in_progress" },
        },
      ],
      { setSnapshot, refresh },
      toast,
      "Balasan tiket terkirim.",
    );
    setMemproses(false);
    if (ok) tutupDetail();
  }

  async function selesaikanTiket() {
    if (!pilih) return;
    setMemproses(true);
    const ok = await patchAdmin(
      [
        {
          key: "zeta-tickets-v2",
          id: String(pilih.id),
          before: pilih,
          after: { ...pilih, status: "resolved" },
        },
      ],
      { setSnapshot, refresh },
      toast,
      "Tiket ditandai selesai.",
    );
    setMemproses(false);
    if (ok) tutupDetail();
  }

  async function ubahStatusIsu(statusBaru: "in_progress" | "resolved") {
    if (!pilih) return;
    if (statusBaru === "resolved" && (catatan.trim().length < 1 || catatan.trim().length > 500)) {
      toast.error("Catatan penyelesaian 1–500 karakter.");
      return;
    }
    setMemproses(true);
    const ok = await patchAdmin(
      [
        {
          key: "zeta-delivery-issues-v1",
          id: String(pilih.id),
          before: pilih,
          after: {
            ...pilih,
            status: statusBaru,
            ...(statusBaru === "resolved" ? { resolutionNote: catatan.trim() } : {}),
          },
        },
      ],
      { setSnapshot, refresh },
      toast,
      statusBaru === "resolved" ? "Laporan ditandai selesai." : "Laporan sedang ditangani.",
    );
    setMemproses(false);
    if (ok) tutupDetail();
  }

  return (
    <div className="space-y-5">
      <Tabs
        tabs={[
          { value: "retur", label: "Retur", count: returBuka },
          { value: "tiket", label: "Komplain", count: tiketBuka },
          { value: "isu", label: "Laporan pengiriman", count: isuBuka },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "retur" ? (
        <DataTable
          columns={[
            { key: "orderId", label: "Pesanan", render: (r) => <span className="font-semibold">{kodeOrder.get(String(r.orderId)) ?? String(r.orderId)}</span> },
            { key: "buyerId", label: "Pembeli", render: (r) => namaAkun(accounts, r.buyerId) },
            { key: "sellerId", label: "Toko", render: (r) => namaToko(accounts, r.sellerId) },
            { key: "reason", label: "Alasan", render: (r) => String(r.reason ?? "") },
            { key: "refundAmount", label: "Refund", align: "right", render: (r) => formatRupiah(Number(r.refundAmount) || 0) },
            { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status)} /> },
            { key: "createdAt", label: "Diajukan", render: (r) => formatTanggalJam(r.createdAt) },
          ]}
          rows={returUrut}
          searchFields={["orderId", "reason"]}
          searchPlaceholder="Cari kode pesanan atau alasan…"
          onSelect={(r) => setPilih(r)}
          emptyTitle="Belum ada pengajuan retur"
          emptyMessage="Pengajuan retur dari pembeli akan muncul di sini."
        />
      ) : null}

      {tab === "tiket" ? (
        <DataTable
          columns={[
            { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
            { key: "subject", label: "Subjek", render: (r) => String(r.subject ?? "") },
            { key: "userId", label: "Pelapor", render: (r) => namaAkun(accounts, r.userId) },
            { key: "category", label: "Kategori", render: (r) => String(r.category ?? "") },
            { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status)} /> },
            { key: "createdAt", label: "Dibuat", render: (r) => formatTanggalJam(r.createdAt) },
          ]}
          rows={tiketUrut}
          searchFields={["code", "subject", "message"]}
          searchPlaceholder="Cari kode, subjek, atau isi…"
          onSelect={(r) => setPilih(r)}
          emptyTitle="Belum ada tiket komplain"
          emptyMessage="Komplain dari pengguna akan muncul di sini."
        />
      ) : null}

      {tab === "isu" ? (
        <DataTable
          columns={[
            { key: "orderId", label: "Pesanan", render: (r) => <span className="font-semibold">{kodeOrder.get(String(r.orderId)) ?? String(r.orderId)}</span> },
            { key: "type", label: "Jenis", render: (r) => ISSUE_LABEL[String(r.type)] ?? String(r.type) },
            { key: "reporterId", label: "Pelapor", render: (r) => `${namaAkun(accounts, r.reporterId)} (${String(r.reporterRole ?? "")})` },
            { key: "description", label: "Deskripsi", render: (r) => String(r.description ?? "") },
            { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status)} /> },
            { key: "createdAt", label: "Dilaporkan", render: (r) => formatTanggalJam(r.createdAt) },
          ]}
          rows={isuUrut}
          searchFields={["orderId", "description"]}
          searchPlaceholder="Cari kode pesanan atau deskripsi…"
          onSelect={(r) => setPilih(r)}
          emptyTitle="Belum ada laporan pengiriman"
          emptyMessage="Laporan masalah pengiriman dari driver/pembeli akan muncul di sini."
        />
      ) : null}

      <DetailDrawer
        open={pilih !== null}
        onClose={tutupDetail}
        title={
          tab === "retur"
            ? `Retur ${pilih ? kodeOrder.get(String(pilih.orderId)) ?? String(pilih.orderId) : ""}`
            : tab === "tiket"
              ? `Tiket ${pilih ? String(pilih.code ?? pilih.id) : ""}`
              : `Laporan ${pilih ? kodeOrder.get(String(pilih.orderId)) ?? String(pilih.orderId) : ""}`
        }
        subtitle={pilih ? formatTanggalJam(pilih.createdAt) : undefined}
      >
        {pilih ? (
          <div className="space-y-4 text-sm">
            {tab === "retur" ? (
              <>
                <p><span className="text-[var(--dash-label)]">Pembeli: </span><span className="font-medium">{namaAkun(accounts, pilih.buyerId)}</span></p>
                <p><span className="text-[var(--dash-label)]">Toko: </span><span className="font-medium">{namaToko(accounts, pilih.sellerId)}</span></p>
                <p><span className="text-[var(--dash-label)]">Alasan: </span><span className="font-medium">{String(pilih.reason ?? "")}</span></p>
                <p><span className="text-[var(--dash-label)]">Deskripsi: </span>{String(pilih.description ?? "")}</p>
                <p><span className="text-[var(--dash-label)]">Refund: </span><span className="font-semibold">{formatRupiah(Number(pilih.refundAmount) || 0)}</span></p>
                <p><span className="text-[var(--dash-label)]">Status: </span><StatusBadge status={String(pilih.status)} /></p>
                {pilih.decisionNote ? <p><span className="text-[var(--dash-label)]">Catatan keputusan: </span>{String(pilih.decisionNote)}</p> : null}
                {pilih.status === "open" ? (
                  <>
                    <textarea
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      placeholder="Catatan keputusan (3–500 karakter, wajib)…"
                      maxLength={500}
                      rows={3}
                      className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={memproses}
                        onClick={() => setKonfirm("approved")}
                        className="rounded-lg bg-[var(--dash-accent)] px-4 py-2 font-semibold text-white disabled:opacity-50"
                      >
                        Setujui & refund
                      </button>
                      <button
                        type="button"
                        disabled={memproses}
                        onClick={() => setKonfirm("rejected")}
                        className="rounded-lg bg-[#DC2626] px-4 py-2 font-semibold text-white disabled:opacity-50"
                      >
                        Tolak
                      </button>
                    </div>
                    <p className="text-xs text-[var(--dash-label)]">
                      Persetujuan merefund {formatRupiah(Number(pilih.refundAmount) || 0)} ke
                      ZetaPay pembeli dan membalik payout merchant/driver — dihitung server.
                    </p>
                  </>
                ) : null}
              </>
            ) : null}

            {tab === "tiket" ? (
              <>
                <p><span className="text-[var(--dash-label)]">Pelapor: </span><span className="font-medium">{namaAkun(accounts, pilih.userId)}</span></p>
                <p><span className="text-[var(--dash-label)]">Kategori: </span>{String(pilih.category ?? "")}</p>
                <p><span className="text-[var(--dash-label)]">Subjek: </span><span className="font-medium">{String(pilih.subject ?? "")}</span></p>
                <p>{String(pilih.message ?? "")}</p>
                <p><span className="text-[var(--dash-label)]">Status: </span><StatusBadge status={String(pilih.status)} /></p>
                {pilih.adminReply ? <p><span className="text-[var(--dash-label)]">Balasan admin: </span>{String(pilih.adminReply)}</p> : null}
                {pilih.status !== "resolved" ? (
                  <>
                    <textarea
                      value={balasanTiket}
                      onChange={(e) => setBalasanTiket(e.target.value)}
                      placeholder="Tulis balasan untuk pelapor…"
                      rows={3}
                      className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={memproses}
                        onClick={() => void balasTiket()}
                        className="rounded-lg bg-[var(--dash-accent)] px-4 py-2 font-semibold text-white disabled:opacity-50"
                      >
                        Kirim balasan
                      </button>
                      <button
                        type="button"
                        disabled={memproses}
                        onClick={() => void selesaikanTiket()}
                        className="rounded-lg border border-[#E5E7EB] px-4 py-2 font-semibold hover:bg-[var(--dash-page)] disabled:opacity-50"
                      >
                        Tandai selesai
                      </button>
                    </div>
                  </>
                ) : null}
              </>
            ) : null}

            {tab === "isu" ? (
              <>
                <p><span className="text-[var(--dash-label)]">Jenis: </span><span className="font-medium">{ISSUE_LABEL[String(pilih.type)] ?? String(pilih.type)}</span></p>
                <p><span className="text-[var(--dash-label)]">Pelapor: </span><span className="font-medium">{namaAkun(accounts, pilih.reporterId)} ({String(pilih.reporterRole ?? "")})</span></p>
                <p><span className="text-[var(--dash-label)]">Driver: </span>{namaAkun(accounts, pilih.driverId)}</p>
                <p>{String(pilih.description ?? "")}</p>
                <p><span className="text-[var(--dash-label)]">Status: </span><StatusBadge status={String(pilih.status)} /></p>
                {pilih.resolutionNote ? <p><span className="text-[var(--dash-label)]">Catatan penyelesaian: </span>{String(pilih.resolutionNote)}</p> : null}
                {pilih.status !== "resolved" ? (
                  <>
                    {pilih.status === "resolved" ? null : (
                      <textarea
                        value={catatan}
                        onChange={(e) => setCatatan(e.target.value)}
                        placeholder="Catatan penyelesaian (wajib saat menandai selesai, 1–500 karakter)…"
                        maxLength={500}
                        rows={3}
                        className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2"
                      />
                    )}
                    <div className="flex gap-2">
                      {pilih.status === "open" ? (
                        <button
                          type="button"
                          disabled={memproses}
                          onClick={() => void ubahStatusIsu("in_progress")}
                          className="rounded-lg bg-[var(--dash-accent)] px-4 py-2 font-semibold text-white disabled:opacity-50"
                        >
                          Tangani
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={memproses}
                        onClick={() => void ubahStatusIsu("resolved")}
                        className="rounded-lg border border-[#E5E7EB] px-4 py-2 font-semibold hover:bg-[var(--dash-page)] disabled:opacity-50"
                      >
                        Tandai selesai
                      </button>
                    </div>
                  </>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}
      </DetailDrawer>

      <ConfirmDialog
        open={konfirm !== null}
        onOpenChange={(b) => { if (!b) setKonfirm(null); }}
        title={konfirm === "approved" ? "Setujui retur & refund?" : "Tolak retur?"}
        message={
          konfirm === "approved"
            ? `Refund ${pilih ? formatRupiah(Number(pilih.refundAmount) || 0) : ""} akan masuk ke ZetaPay pembeli dan payout merchant/driver dibalik oleh server.`
            : "Pengajuan retur akan ditolak dan pembeli diberi tahu."
        }
        confirmLabel={konfirm === "approved" ? "Ya, setujui" : "Ya, tolak"}
        tone={konfirm === "approved" ? "primary" : "danger"}
        loading={memproses}
        onConfirm={() => {
          if (konfirm) void putuskanRetur(konfirm);
        }}
      />
    </div>
  );
};
