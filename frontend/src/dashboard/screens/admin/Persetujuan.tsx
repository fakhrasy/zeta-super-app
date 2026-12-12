/**
 * Antrean persetujuan merchant & driver — pendaftar driver yang
 * roster-nya belum terverifikasi (isVerified false) bisa disetujui
 * satu klik atau ditolak (hapus entri roster). Merchant baru tampil
 * di sini bila profilnya belum terverifikasi; verifikasi merchant
 * saat ini hanya bisa diubah dari server (endpoint akun tidak
 * menyediakan field isVerified), jadi tombolnya dijelaskan jujur.
 *
 * Verifikasi dokumen driver per dokumen (SIM/STNK) — tab "Dokumen
 * driver": antrean dari koleksi zeta-driver-docs-v1 (paritas kartu
 * "Verifikasi Dokumen Mitra", prototipe 04). Kartu ini sempat dibangun
 * di roles/AdminView.tsx yang ternyata dead code sejak v2.6.20 —
 * rumah live-nya adalah layar ini (AppMain.tsx:242: "Antrean
 * persetujuan untuk verifikasi mitra"). "Setujui Mitra" hanya muncul
 * bila SIM dan STNK driver itu keduanya terverifikasi; tombol Setujui
 * di bagian Keputusan digate dengan syarat yang sama. Server
 * (ZetaStore::validate zeta-driver-docs-v1) yang menegakkan: dokumen
 * baru = pending, hanya admin boleh ubah status, field id/driverId/
 * docType/fileUrl/uploadedAt tidak boleh diubah, dokumen terverifikasi
 * tidak bisa diubah, verifiedAt dicatat server saat disetujui. KTP di
 * luar scope: koleksi dokumen hanya mengenal SIM/STNK.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { useToast } from "../../../components/dashboard/Toast";
import { DataTable } from "../../../components/dashboard/DataTable";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { ConfirmDialog } from "../../../components/dashboard/ConfirmDialog";
import { Tabs } from "../../../components/dashboard/Tabs";
import { formatTanggal, formatTanggalJam } from "../../format";
import { daftar, patchAdmin, type Baris } from "./helpers";
import type { ZetaRecord } from "../../types";

type DocStatus = "pending" | "verified" | "rejected";
type DocFilter = "pending" | "all" | "verified" | "rejected";

const STATUS_LABEL: Record<DocStatus, string> = {
  pending: "Menunggu verifikasi",
  verified: "Terverifikasi",
  rejected: "Ditolak",
};

const STATUS_PILL: Record<DocStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  verified: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
};

/** fileUrl upload driver adalah URL gambar (/api/upload, divalidasi server
 *  sebagai image); bila bukan gambar, tampilkan sebagai tautan. */
function isImageUrl(url: string): boolean {
  return (
    /^data:image\//i.test(url) ||
    /\.(jpe?g|png|webp|gif|bmp|avif)(\?.*)?$/i.test(url)
  );
}

export const PersetujuanAdmin: React.FC = () => {
  const { data, accounts, refresh, setSnapshot } = useDashboard();
  const toast = useToast();
  const [tab, setTab] = useState("driver");
  const [tolak, setTolak] = useState<ZetaRecord | null>(null);
  const [memproses, setMemproses] = useState(false);

  const roster = useMemo(() => daftar(data, "zeta-drivers-v2"), [data]);
  const menungguDriver = useMemo(
    () => roster.filter((d) => d.isVerified !== true),
    [roster],
  );
  const menungguMerchant = useMemo(
    () => accounts.filter((a) => a.role === "merchant" && a.isVerified !== true),
    [accounts],
  );

  /* --- Verifikasi dokumen driver per dokumen (tab "Dokumen driver") --- */
  const docs = useMemo(() => daftar(data, "zeta-driver-docs-v1"), [data]);
  const [docFilter, setDocFilter] = useState<DocFilter>("pending");
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState("");
  const [docBusy, setDocBusy] = useState(false);
  const [previewGagal, setPreviewGagal] = useState(false);

  const docCounts = useMemo(
    () => ({
      pending: docs.filter((d) => d.status === "pending").length,
      verified: docs.filter((d) => d.status === "verified").length,
      rejected: docs.filter((d) => d.status === "rejected").length,
      all: docs.length,
    }),
    [docs],
  );
  const filteredDocs = useMemo(
    () =>
      [...docs]
        .filter((d) => (docFilter === "all" ? true : d.status === docFilter))
        .sort(
          (a, b) =>
            (Date.parse(String(b.uploadedAt ?? "")) || 0) -
            (Date.parse(String(a.uploadedAt ?? "")) || 0),
        ),
    [docs, docFilter],
  );
  const selectedDoc = docs.find((d) => d.id === selectedDocId) ?? null;
  const selectedDriver = selectedDoc
    ? roster.find((d) => String(d.id) === String(selectedDoc.driverId))
    : undefined;
  const selectedFileUrl = selectedDoc ? String(selectedDoc.fileUrl ?? "") : "";

  const driverOfDoc = (driverId: string) =>
    roster.find((d) => String(d.id) === driverId);
  const docsOfDriver = (driverId: string) =>
    docs.filter((d) => String(d.driverId) === driverId);
  const docStatusOf = (driverId: string, type: "SIM" | "STNK"): DocStatus | null =>
    (docsOfDriver(driverId).find((d) => String(d.docType) === type)?.status as
      | DocStatus
      | undefined) ?? null;
  /* "Setujui Mitra" hanya bila SIM dan STNK driver itu keduanya terverifikasi. */
  const bothDocsVerified = (driverId: string) =>
    docStatusOf(driverId, "SIM") === "verified" &&
    docStatusOf(driverId, "STNK") === "verified";
  const selectedSiapMitra = selectedDoc
    ? bothDocsVerified(String(selectedDoc.driverId))
    : false;

  const pilihDokumen = (id: string) => {
    setSelectedDocId(id);
    setShowRejectBox(false);
    setRejectReason("");
    setRejectError("");
    setPreviewGagal(false);
  };

  async function putuskanDokumen(
    doc: Baris,
    status: "verified" | "rejected",
    reason?: string,
  ) {
    // Cermin aturan server di klien: dokumen terverifikasi tidak bisa diubah lagi.
    if (doc.status === "verified" || docBusy) return;
    setDocBusy(true);
    const nama = driverOfDoc(String(doc.driverId))?.name ?? String(doc.driverId);
    const after: Record<string, unknown> =
      status === "rejected"
        ? { ...doc, status, rejectReason: reason ?? "" }
        : { ...doc, status };
    const ok = await patchAdmin(
      [{ key: "zeta-driver-docs-v1", id: String(doc.id), before: doc, after }],
      { setSnapshot, refresh },
      toast,
      status === "verified"
        ? `Dokumen ${String(doc.docType)} ${nama} disetujui.`
        : `Dokumen ${String(doc.docType)} ${nama} ditolak — alasan diteruskan ke driver.`,
    );
    setDocBusy(false);
    if (!ok) return;
    setShowRejectBox(false);
    setRejectReason("");
    setRejectError("");
  }

  const konfirmasiTolak = () => {
    if (!selectedDoc) return;
    if (rejectReason.trim().length < 3) {
      setRejectError("Alasan penolakan minimal 3 karakter.");
      return;
    }
    void putuskanDokumen(selectedDoc, "rejected", rejectReason.trim());
  };

  async function setujui(d: ZetaRecord) {
    setMemproses(true);
    await patchAdmin(
      [
        {
          key: "zeta-drivers-v2",
          id: String(d.id),
          before: d,
          after: { ...d, isVerified: true },
        },
      ],
      { setSnapshot, refresh },
      toast,
      `Driver ${d.name} disetujui dan terverifikasi.`,
    );
    setMemproses(false);
  }

  async function tolakDriver() {
    if (!tolak) return;
    setMemproses(true);
    const ok = await patchAdmin(
      [{ key: "zeta-drivers-v2", id: String(tolak.id), before: tolak, after: null }],
      { setSnapshot, refresh },
      toast,
      `Pendaftaran driver ${tolak.name} ditolak (entri roster dihapus).`,
    );
    setMemproses(false);
    if (ok) setTolak(null);
  }

  return (
    <div className="space-y-5">
      <Tabs
        tabs={[
          { value: "driver", label: "Driver", count: menungguDriver.length },
          { value: "dokumen", label: "Dokumen driver", count: docCounts.pending },
          { value: "merchant", label: "Merchant", count: menungguMerchant.length },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "driver" ? (
        <DataTable
          columns={[
            { key: "name", label: "Nama", render: (r) => <span className="font-semibold">{String(r.name)}</span> },
            { key: "email", label: "Email", render: (r) => String(r.email ?? "—") },
            { key: "phone", label: "HP", render: (r) => String(r.phone ?? "—") },
            { key: "vehicleModel", label: "Kendaraan", render: (r) => `${String(r.vehicleModel ?? "")} (${String(r.vehiclePlate ?? "")})` },
            { key: "joinedDate", label: "Mendaftar", render: (r) => formatTanggal(r.joinedDate) },
          ]}
          rows={menungguDriver}
          searchFields={["name", "email", "phone"]}
          searchPlaceholder="Cari nama, email, atau HP…"
          emptyTitle="Tidak ada driver menunggu persetujuan"
          emptyMessage="Driver baru yang mendaftar akan muncul di sini sebelum terverifikasi."
        />
      ) : tab === "dokumen" ? (
        <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-base font-semibold text-[#1A1A1A]">Verifikasi Dokumen Mitra</h2>
            <span className="text-xs text-[var(--dash-label)]">
              Setujui atau tolak SIM &amp; STNK per dokumen — dokumen terverifikasi tidak bisa diubah lagi.
            </span>
          </div>

          {/* Filter status + jumlah */}
          <div className="flex flex-wrap gap-2 mt-4" role="tablist" aria-label="Filter status dokumen">
            {(
              [
                { key: "pending", label: "Menunggu", count: docCounts.pending },
                { key: "all", label: "Semua", count: docCounts.all },
                { key: "verified", label: "Terverifikasi", count: docCounts.verified },
                { key: "rejected", label: "Ditolak", count: docCounts.rejected },
              ] as { key: DocFilter; label: string; count: number }[]
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={docFilter === f.key}
                onClick={() => setDocFilter(f.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full border transition-colors ${
                  docFilter === f.key
                    ? "bg-[var(--dash-accent)] border-[var(--dash-accent)] text-white"
                    : "bg-white border-[#E5E7EB] text-[#1A1A1A] hover:border-[var(--dash-accent)]"
                }`}
              >
                {f.label}{" "}
                <span
                  className={`text-xs font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                    docFilter === f.key ? "bg-white/25 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {f.count}
                </span>
              </button>
            ))}
          </div>

          {/* Daftar pengajuan per dokumen */}
          {filteredDocs.length === 0 ? (
            <p className="text-sm text-[var(--dash-label)] text-center py-6">
              {docs.length === 0
                ? "Belum ada dokumen driver yang diunggah — tidak ada pengajuan untuk diverifikasi."
                : "Tidak ada pengajuan dokumen dengan status ini."}
            </p>
          ) : (
            <div className="divide-y divide-[#E5E7EB] mt-2">
              {filteredDocs.map((doc) => {
                const driver = driverOfDoc(String(doc.driverId));
                const aktif = selectedDocId === doc.id;
                return (
                  <div
                    key={doc.id}
                    onClick={() => pilihDokumen(doc.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") pilihDokumen(doc.id);
                    }}
                    className={`py-3 px-2 rounded-xl flex flex-col sm:flex-row sm:items-start gap-3 cursor-pointer ${
                      aktif ? "bg-emerald-50/70" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="w-10 h-10 flex-none rounded-lg bg-slate-100 text-emerald-700 flex items-center justify-center text-xs font-bold">
                      {String(doc.docType)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-semibold text-[#1A1A1A] text-sm">
                          {driver?.name ?? String(doc.driverId)}
                        </h4>
                        <span className="text-[10px] font-bold tracking-wide bg-slate-900 text-white rounded px-1.5 py-0.5">
                          {String(doc.docType)}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--dash-label)] mt-0.5">
                        {driver ? (
                          <>
                            Armada:{" "}
                            <span className="font-semibold uppercase">{String(driver.vehicleType)}</span>{" "}
                            : {String(driver.vehicleModel)} (Plat: {String(driver.vehiclePlate)}) · No HP:{" "}
                            {String(driver.phone)}
                          </>
                        ) : (
                          "Driver tidak ditemukan di roster"
                        )}
                      </p>
                      <p className="text-xs text-[var(--dash-label)] mt-0.5">
                        Diunggah {formatTanggalJam(doc.uploadedAt)}
                        {doc.verifiedAt ? ` · Diputuskan ${formatTanggalJam(doc.verifiedAt)}` : ""}
                        {doc.rejectReason ? ` · Alasan: “${String(doc.rejectReason)}”` : ""}
                      </p>
                    </div>
                    <div className="flex sm:flex-col items-start sm:items-end gap-2 flex-none">
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-md ${STATUS_PILL[doc.status as DocStatus]}`}
                      >
                        {STATUS_LABEL[doc.status as DocStatus] ?? String(doc.status)}
                      </span>
                      <span className="px-3 py-1 bg-white border border-[#E5E7EB] text-[#1A1A1A] font-medium text-xs rounded-full">
                        Lihat dokumen
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Detail + keputusan untuk dokumen yang dipilih */}
          {selectedDoc && (
            <div className="mt-5 border-t border-[#E5E7EB] pt-5">
              <h3 className="text-sm font-semibold text-[#1A1A1A]">Periksa dokumen</h3>
              <p className="text-xs text-[var(--dash-label)] mt-0.5 mb-4">
                {selectedDriver?.name ?? String(selectedDoc.driverId)} · Dokumen{" "}
                {String(selectedDoc.docType)} · Diunggah {formatTanggalJam(selectedDoc.uploadedAt)}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Pratinjau file yang diupload driver */}
                <div className="bg-slate-50 border border-[#E5E7EB] rounded-xl p-4">
                  <p className="text-[10px] font-bold tracking-widest uppercase text-[var(--dash-label)] text-center mb-3">
                    Pratinjau dokumen
                  </p>
                  {selectedFileUrl ? (
                    isImageUrl(selectedFileUrl) && !previewGagal ? (
                      <img
                        src={selectedFileUrl}
                        alt={`Dokumen ${String(selectedDoc.docType)} ${selectedDriver?.name ?? ""}`}
                        onError={() => setPreviewGagal(true)}
                        className="w-full max-h-96 object-contain rounded-lg border border-[#E5E7EB] bg-white"
                      />
                    ) : (
                      <a
                        href={selectedFileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="block text-center text-sm font-semibold text-emerald-700 hover:underline py-6"
                      >
                        Buka file dokumen di tab baru
                      </a>
                    )
                  ) : (
                    <p className="text-xs text-[var(--dash-label)] text-center py-6">
                      Tidak ada file terlampir pada pengajuan ini.
                    </p>
                  )}
                  <p className="text-[11px] text-[var(--dash-label)] text-center mt-2 break-all">
                    File: {selectedFileUrl || "—"}
                  </p>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-[#1A1A1A] mb-2">Data pengajuan</h4>
                  <div className="text-xs">
                    {[
                      ["Driver", selectedDriver?.name ?? String(selectedDoc.driverId)],
                      [
                        "Kendaraan",
                        selectedDriver
                          ? `${String(selectedDriver.vehicleType).toUpperCase()} : ${String(selectedDriver.vehicleModel)}`
                          : "—",
                      ],
                      ["Plat nomor", selectedDriver?.vehiclePlate ?? "—"],
                      ["No. HP", selectedDriver?.phone ?? "—"],
                      ["Jenis dokumen", String(selectedDoc.docType)],
                      ["Status saat ini", STATUS_LABEL[selectedDoc.status as DocStatus] ?? String(selectedDoc.status)],
                      ["Diunggah", formatTanggalJam(selectedDoc.uploadedAt)],
                      ...(selectedDoc.verifiedAt
                        ? [["Diputuskan", formatTanggalJam(selectedDoc.verifiedAt)] as [string, string]]
                        : []),
                      ...(selectedDoc.rejectReason
                        ? [["Alasan penolakan", String(selectedDoc.rejectReason)] as [string, string]]
                        : []),
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        className="flex justify-between gap-3 py-1.5 border-t border-dashed border-[#E5E7EB] first:border-t-0"
                      >
                        <span className="text-[var(--dash-label)]">{label}</span>
                        <span className="font-semibold text-[#1A1A1A] text-right">{String(value)}</span>
                      </div>
                    ))}
                  </div>

                  {/* Keputusan per dokumen */}
                  {selectedDoc.status === "pending" && (
                    <div className="flex gap-2 mt-4 flex-wrap">
                      <button
                        type="button"
                        disabled={docBusy}
                        onClick={() => void putuskanDokumen(selectedDoc, "verified")}
                        className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-xs rounded-lg transition-colors"
                      >
                        Setujui dokumen
                      </button>
                      <button
                        type="button"
                        disabled={docBusy}
                        onClick={() => {
                          setShowRejectBox(true);
                          setRejectError("");
                        }}
                        className="px-3 py-2 bg-white border border-red-600 text-red-700 hover:bg-red-50 disabled:opacity-50 font-semibold text-xs rounded-lg transition-colors"
                      >
                        Tolak dokumen
                      </button>
                    </div>
                  )}
                  {selectedDoc.status === "verified" && (
                    <p className="mt-4 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-2 rounded-lg border border-emerald-200">
                      Dokumen terverifikasi — tidak bisa diubah lagi (aturan server).
                    </p>
                  )}
                  {selectedDoc.status === "rejected" && (
                    <p className="mt-4 text-xs font-semibold text-red-700 bg-red-50 px-3 py-2 rounded-lg border border-red-200">
                      Dokumen ditolak — driver bisa upload ulang dari Profil &amp; Kendaraan →
                      Dokumen mitra (SIM/STNK).
                    </p>
                  )}

                  {/* Alasan penolakan (wajib, min. 3 karakter) */}
                  {showRejectBox && selectedDoc.status === "pending" && (
                    <div className="mt-4">
                      <label
                        htmlFor="alasanTolak"
                        className="block text-xs font-bold text-[#1A1A1A] mb-1"
                      >
                        Alasan penolakan{" "}
                        <span className="font-normal text-[var(--dash-label)]">
                          (wajib, minimal 3 karakter — diteruskan ke driver)
                        </span>
                      </label>
                      <textarea
                        id="alasanTolak"
                        value={rejectReason}
                        onChange={(e) => {
                          setRejectReason(e.target.value);
                          setRejectError("");
                        }}
                        maxLength={500}
                        placeholder="Contoh: Foto STNK buram di bagian nomor polisi, silakan upload ulang yang lebih jelas."
                        className="w-full px-3 py-2 bg-white border border-[#E5E7EB] rounded-lg text-xs text-[#1A1A1A] focus:outline-none focus:ring-2 focus:ring-red-600/30 min-h-16"
                      />
                      {rejectError && (
                        <p className="text-xs text-red-600 font-semibold mt-1">{rejectError}</p>
                      )}
                      <div className="flex gap-2 mt-2 flex-wrap">
                        <button
                          type="button"
                          disabled={docBusy}
                          onClick={konfirmasiTolak}
                          className="px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-semibold text-xs rounded-lg transition-colors"
                        >
                          Tolak dokumen ini
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowRejectBox(false);
                            setRejectError("");
                          }}
                          className="px-3 py-1.5 bg-white border border-[#E5E7EB] text-[#1A1A1A] font-medium text-xs rounded-lg transition-colors"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Banner: kedua dokumen terverifikasi -> mitra bisa disetujui */}
                  {selectedSiapMitra && (
                    <div className="mt-4 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-900">
                      <p className="font-bold">
                        Kedua dokumen {selectedDriver?.name ?? ""} terverifikasi (SIM &amp; STNK).
                      </p>
                      <p className="mt-0.5">
                        Driver ini sekarang bisa disetujui sebagai mitra lewat tombol “Setujui
                        Mitra” di bawah.
                      </p>
                      {selectedDriver && selectedDriver.isVerified !== true && (
                        <button
                          type="button"
                          disabled={memproses}
                          onClick={() => void setujui(selectedDriver)}
                          className="mt-2 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-xs rounded-lg transition-colors"
                        >
                          Setujui Mitra — {String(selectedDriver.name)}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      ) : (
        <>
          <AlertBanner
            tone="info"
            title="Verifikasi merchant diubah dari server"
            message="Endpoint akun tidak menyediakan perubahan field isVerified, jadi persetujuan merchant belum bisa dilakukan dari dashboard — daftar di bawah hanya pemantauan."
          />
          <DataTable
            columns={[
              { key: "name", label: "Nama", render: (r) => <span className="font-semibold">{r.name}</span> },
              { key: "storeName", label: "Toko", render: (r) => r.storeName ?? "—" },
              { key: "email", label: "Email", render: (r) => r.email ?? "—" },
              { key: "phone", label: "HP", render: (r) => r.phone ?? "—" },
              { key: "createdAt", label: "Mendaftar", render: (r) => formatTanggal(r.createdAt) },
            ]}
            rows={menungguMerchant}
            searchFields={["name", "email", "storeName"]}
            searchPlaceholder="Cari nama, email, atau toko…"
            emptyTitle="Tidak ada merchant menunggu persetujuan"
            emptyMessage="Merchant baru yang belum terverifikasi akan muncul di sini."
          />
        </>
      )}

      {tab === "driver" && menungguDriver.length > 0 ? (
        <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h2 className="text-base font-semibold text-[#1A1A1A]">Keputusan</h2>
          <ul className="mt-3 divide-y divide-[#E5E7EB]">
            {menungguDriver.map((d) => (
              <li key={String(d.id)} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <span className="font-semibold">{String(d.name)}</span>
                  <span className="block text-xs text-[var(--dash-label)]">
                    {String(d.vehicleModel ?? "")} ({String(d.vehiclePlate ?? "")})
                  </span>
                  <span className="block text-xs text-[var(--dash-label)]">
                    Dokumen: SIM{" "}
                    {docStatusOf(String(d.id), "SIM")
                      ? STATUS_LABEL[docStatusOf(String(d.id), "SIM") as DocStatus]
                      : "Belum diunggah"}{" "}
                    · STNK{" "}
                    {docStatusOf(String(d.id), "STNK")
                      ? STATUS_LABEL[docStatusOf(String(d.id), "STNK") as DocStatus]
                      : "Belum diunggah"}
                  </span>
                </span>
                <span className="flex gap-2 items-center">
                  {bothDocsVerified(String(d.id)) ? (
                    <button
                      type="button"
                      disabled={memproses}
                      onClick={() => void setujui(d)}
                      className="rounded-lg bg-[var(--dash-accent)] px-3 py-2 font-semibold text-white disabled:opacity-50"
                    >
                      Setujui
                    </button>
                  ) : (
                    <span className="text-xs text-[var(--dash-label)] max-w-56 text-right">
                      Setujui tersedia setelah SIM &amp; STNK terverifikasi.
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={memproses}
                    onClick={() => setTolak(d)}
                    className="rounded-lg bg-[#DC2626] px-3 py-2 font-semibold text-white disabled:opacity-50"
                  >
                    Tolak
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ConfirmDialog
        open={tolak !== null}
        onOpenChange={(b) => { if (!b) setTolak(null); }}
        title={`Tolak pendaftaran ${tolak ? String(tolak.name) : ""}?`}
        message="Entri roster driver akan dihapus. Pendaftar bisa mendaftar ulang."
        confirmLabel="Ya, tolak"
        tone="danger"
        loading={memproses}
        onConfirm={() => void tolakDriver()}
      />
    </div>
  );
};
