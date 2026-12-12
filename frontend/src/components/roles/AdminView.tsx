import React, { useEffect, useState } from 'react';
import { ShieldCheck, UserCheck, MessageSquare, AlertTriangle, Check, X, Send, FileText } from 'lucide-react';
import { DriverPartner, SupportTicket, UnifiedOrder } from '../../types';
import { formatRupiah } from '../../utils/pricing';
import { api, flush } from '../../utils/server';
import { useSaved } from '../../utils/operations';

/* Verifikasi dokumen driver per dokumen (SIM/STNK) — koleksi zeta-driver-docs-v1.
   Alur tulis memakai useSaved + flush() yang sama seperti roster driver di
   App.tsx (save -> POST /api/patch); server (ZetaStore.php) yang menegakkan:
   dokumen baru = pending, hanya admin boleh ubah status, field id/driverId/
   docType/fileUrl/uploadedAt tidak boleh diubah, dokumen terverifikasi tidak
   bisa diubah, verifiedAt dicatat server saat disetujui. KTP di luar scope:
   koleksi dokumen hanya mengenal SIM/STNK. */
type DocStatus = 'pending' | 'verified' | 'rejected';
type DocFilter = 'pending' | 'all' | 'verified' | 'rejected';

interface DriverDoc {
  id: string;
  driverId: string;
  docType: string;
  fileUrl?: string;
  status: DocStatus;
  uploadedAt?: string;
  verifiedAt?: string;
  rejectReason?: string;
}

const STATUS_LABEL: Record<DocStatus, string> = {
  pending: 'Menunggu verifikasi',
  verified: 'Terverifikasi',
  rejected: 'Ditolak',
};

const STATUS_PILL: Record<DocStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  verified: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
};

function formatWaktu(value: unknown): string {
  if (typeof value !== 'string' || !value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** fileUrl upload driver adalah URL gambar (/api/upload, divalidasi server
 *  sebagai image); bila bukan gambar, tampilkan sebagai tautan. */
function isImageUrl(url: string): boolean {
  return (
    /^data:image\//i.test(url) ||
    /\.(jpe?g|png|webp|gif|bmp|avif)(\?.*)?$/i.test(url)
  );
}

interface AdminViewProps {
  drivers: DriverPartner[];
  orders: UnifiedOrder[];
  tickets: SupportTicket[];
  onVerifyDriver: (driverId: string, approved: boolean) => void;
  onReplyTicket: (ticketId: string, reply: string) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({
  drivers,
  orders,
  tickets,
  onVerifyDriver,
  onReplyTicket,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'drivers' | 'tickets'>('overview');
  const [replyTextMap, setReplyTextMap] = useState<Record<string, string>>({});
  const [auditEvents, setAuditEvents] = useState<{id:number;actor_id:string;action:string;target:string;created_at:string}[]>([]);
  const [auditError, setAuditError] = useState('');
  useEffect(()=>{let cancelled=false;api('audit').then((d)=>{if(!cancelled) setAuditEvents(d.events||[]);}).catch((e)=>{if(!cancelled) setAuditError((e as Error).message);});return ()=>{cancelled=true;};},[]);

  /* --- Verifikasi dokumen driver per dokumen (tab drivers) --- */
  const [driverDocs, setDriverDocs] = useSaved<DriverDoc[]>('zeta-driver-docs-v1', []);
  const [docFilter, setDocFilter] = useState<DocFilter>('pending');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [docBusy, setDocBusy] = useState(false);
  const [docNotice, setDocNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [previewGagal, setPreviewGagal] = useState(false);

  const docCounts = {
    pending: driverDocs.filter((d) => d.status === 'pending').length,
    verified: driverDocs.filter((d) => d.status === 'verified').length,
    rejected: driverDocs.filter((d) => d.status === 'rejected').length,
    all: driverDocs.length,
  };
  const filteredDocs = [...driverDocs]
    .filter((d) => (docFilter === 'all' ? true : d.status === docFilter))
    .sort(
      (a, b) =>
        (Date.parse(String(b.uploadedAt ?? '')) || 0) -
        (Date.parse(String(a.uploadedAt ?? '')) || 0),
    );
  const selectedDoc = driverDocs.find((d) => d.id === selectedDocId) ?? null;
  const selectedDriver = selectedDoc
    ? drivers.find((d) => d.id === String(selectedDoc.driverId))
    : undefined;
  const selectedFileUrl = selectedDoc ? String(selectedDoc.fileUrl ?? '') : '';

  const driverOfDoc = (driverId: string) => drivers.find((d) => d.id === driverId);
  const docsOfDriver = (driverId: string) =>
    driverDocs.filter((d) => String(d.driverId) === driverId);
  const docStatusOf = (driverId: string, type: 'SIM' | 'STNK'): DocStatus | null =>
    docsOfDriver(driverId).find((d) => String(d.docType) === type)?.status ?? null;
  /* "Setujui Mitra" hanya bila SIM dan STNK driver itu keduanya terverifikasi. */
  const bothDocsVerified = (driverId: string) =>
    docStatusOf(driverId, 'SIM') === 'verified' &&
    docStatusOf(driverId, 'STNK') === 'verified';
  const selectedSiapMitra = selectedDoc
    ? bothDocsVerified(String(selectedDoc.driverId))
    : false;

  const pilihDokumen = (id: string) => {
    setSelectedDocId(id);
    setShowRejectBox(false);
    setRejectReason('');
    setRejectError('');
    setPreviewGagal(false);
  };

  const putuskanDokumen = async (
    doc: DriverDoc,
    status: 'verified' | 'rejected',
    reason?: string,
  ) => {
    // Cermin aturan server di klien: dokumen terverifikasi tidak bisa diubah lagi.
    if (doc.status === 'verified' || docBusy) return;
    setDocBusy(true);
    setDocNotice(null);
    const next: DriverDoc =
      status === 'rejected'
        ? { ...doc, status, rejectReason: reason ?? '' }
        : { ...doc, status };
    setDriverDocs((prev) => prev.map((d) => (d.id === doc.id ? next : d)));
    const ok = await flush();
    setDocBusy(false);
    if (!ok) {
      setDocNotice({
        kind: 'err',
        text: 'Gagal menyimpan keputusan — server menolak atau data sudah berubah. Silakan coba lagi.',
      });
      return;
    }
    const nama = driverOfDoc(String(doc.driverId))?.name ?? String(doc.driverId);
    setDocNotice({
      kind: 'ok',
      text:
        status === 'verified'
          ? `Dokumen ${doc.docType} ${nama} disetujui.`
          : `Dokumen ${doc.docType} ${nama} ditolak — alasan diteruskan ke driver.`,
    });
    setShowRejectBox(false);
    setRejectReason('');
    setRejectError('');
  };

  const konfirmasiTolak = () => {
    if (!selectedDoc) return;
    if (rejectReason.trim().length < 3) {
      setRejectError('Alasan penolakan minimal 3 karakter.');
      return;
    }
    void putuskanDokumen(selectedDoc, 'rejected', rejectReason.trim());
  };

  const pendingDrivers = drivers.filter((d) => !d.isVerified);
  const openTickets = tickets.filter((t) => t.status === 'open');

  const totalRevenue = orders
    .filter((o) => o.status === 'completed')
    .reduce((sum, o) => sum + o.fare, 0);

  const handleReplySubmit = (ticketId: string) => {
    const reply = replyTextMap[ticketId];
    if (!reply || !reply.trim()) return;
    onReplyTicket(ticketId, reply);
    setReplyTextMap((prev) => ({ ...prev, [ticketId]: '' }));
  };

  return (
    <div className="space-y-6">
      {/* Admin Header Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold">
            <ShieldCheck className="w-6 h-6 text-blue-400" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Pusat Kendali ZETA</h2>
            <p className="text-xs text-slate-600">Audit Transaksi & Aktivitas, Verifikasi Mitra SIM/STNK, & Helpdesk</p>
          </div>
        </div>

        {/* Tab switchers */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              activeTab === 'overview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Ringkasan Operasional
          </button>
          <button
            onClick={() => setActiveTab('drivers')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
              activeTab === 'drivers' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Verifikasi Mitra</span>
            {pendingDrivers.length > 0 && (
              <span className="bg-amber-500 text-white text-xs font-bold px-1.5 py-0.2 rounded-full tabular-nums">
                {pendingDrivers.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('tickets')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
              activeTab === 'tickets' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Tiket Bantuan</span>
            {openTickets.length > 0 && (
              <span className="bg-blue-600 text-white text-xs font-bold px-1.5 py-0.2 rounded-full tabular-nums">
                {openTickets.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Key Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-500 font-medium block">Total Transaksi Selesai</span>
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums block mt-1">
                {orders.filter((o) => o.status === 'completed').length} Pesanan
              </span>
              <span className="text-xs text-slate-400 mt-1 block">Dari {orders.length} total pesanan dibuat</span>
            </div>

            <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-500 font-medium block">Perputaran Tunai Layanan</span>
              <span className="text-2xl font-bold text-blue-700 font-mono tabular-nums block mt-1">
                {formatRupiah(totalRevenue)}
              </span>
              <span className="text-xs text-emerald-600 font-medium mt-1 block">Tarif bersih diterima mitra</span>
            </div>

            <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-500 font-medium block">Mitra Pengemudi Terdaftar</span>
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums block mt-1">
                {drivers.filter((d) => d.isVerified).length} Aktif
              </span>
              <span className="text-xs text-amber-600 font-medium mt-1 block">
                {pendingDrivers.length} Menunggu verifikasi KTP
              </span>
            </div>

            <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-500 font-medium block">Tiket Layanan Masuk</span>
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums block mt-1">
                {tickets.length} Tiket
              </span>
              <span className="text-xs text-slate-500 mt-1 block">
                {openTickets.length} Perlu tanggapan admin
              </span>
            </div>
          </div>

          {/* Audit Log of Recent Orders */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
            <h3 className="text-base font-bold text-slate-900 mb-4">Log Transaksi Sistem Terkini</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Kode Order</th>
                    <th className="py-2.5 px-3">Layanan</th>
                    <th className="py-2.5 px-3">Pelanggan</th>
                    <th className="py-2.5 px-3">Rute / Detail</th>
                    <th className="py-2.5 px-3">Tarif</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/50">
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">{o.code}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-800 uppercase">{o.type}</td>
                      <td className="py-2.5 px-3 text-slate-600">{o.customerName}</td>
                      <td className="py-2.5 px-3 text-slate-600 max-w-xs truncate">
                        {o.pickupLocation} → {o.destinationLocation}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900 tabular-nums">
                        {formatRupiah(o.fare)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-slate-800">
                          {o.status === 'completed' && 'Selesai'}
                          {o.status === 'pending' && 'Menunggu'}
                          {o.status === 'in_transit' && 'Dalam Perjalanan'}
                          {o.status === 'food_ready' && 'Makanan Siap'}
                          {o.status === 'driver_assigned' && 'Driver Menuju Lokasi'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Jejak Audit Sistem (audit_events) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
            <h3 className="text-base font-bold text-slate-900 mb-4">Jejak Audit Sistem</h3>
            {auditError ? (
              <p className="text-xs text-red-600">Gagal memuat jejak audit: {auditError}</p>
            ) : auditEvents.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada aktivitas tercatat.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Waktu</th>
                      <th className="py-2.5 px-3">Aktor</th>
                      <th className="py-2.5 px-3">Aksi</th>
                      <th className="py-2.5 px-3">Target</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditEvents.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2.5 px-3 font-mono text-slate-600">{new Date(e.created_at).toLocaleString('id-ID')}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">{e.actor_id}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{e.action}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">{e.target}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'drivers' && (
        <div className="space-y-6">
          {/* Verifikasi per dokumen (SIM/STNK) — baru, prototipe 04 */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
              <h3 className="text-base font-bold text-slate-900">Verifikasi Dokumen Mitra</h3>
              <span className="text-xs text-slate-500">
                Setujui atau tolak SIM & STNK per dokumen — dokumen terverifikasi tidak bisa diubah lagi.
              </span>
            </div>

            {/* Filter status + jumlah */}
            <div className="flex flex-wrap gap-2 mb-4" role="tablist" aria-label="Filter status dokumen">
              {(
                [
                  { key: 'pending', label: 'Menunggu verifikasi', count: docCounts.pending },
                  { key: 'all', label: 'Semua', count: docCounts.all },
                  { key: 'verified', label: 'Terverifikasi', count: docCounts.verified },
                  { key: 'rejected', label: 'Ditolak', count: docCounts.rejected },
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
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:border-emerald-600 hover:text-emerald-700'
                  }`}
                >
                  {f.label}{' '}
                  <span
                    className={`text-xs font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                      docFilter === f.key ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {f.count}
                  </span>
                </button>
              ))}
            </div>

            {docNotice && (
              <p
                className={`text-xs font-semibold px-3 py-2 rounded-lg border mb-4 ${
                  docNotice.kind === 'ok'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-red-50 text-red-700 border-red-200'
                }`}
              >
                {docNotice.text}
              </p>
            )}

            {/* Daftar pengajuan per dokumen */}
            {filteredDocs.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-6">
                {driverDocs.length === 0
                  ? 'Belum ada dokumen driver yang diunggah — tidak ada pengajuan untuk diverifikasi.'
                  : 'Tidak ada pengajuan dokumen dengan status ini.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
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
                        if (e.key === 'Enter') pilihDokumen(doc.id);
                      }}
                      className={`py-3 px-2 rounded-xl flex flex-col sm:flex-row sm:items-start gap-3 cursor-pointer ${
                        aktif ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="w-10 h-10 flex-none rounded-lg bg-slate-100 text-emerald-700 flex items-center justify-center">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-bold text-slate-900 text-sm">
                            {driver?.name ?? String(doc.driverId)}
                          </h4>
                          <span className="text-[10px] font-bold tracking-wide bg-slate-900 text-white rounded px-1.5 py-0.5">
                            {doc.docType}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {driver ? (
                            <>
                              Armada:{' '}
                              <span className="font-semibold uppercase">{driver.vehicleType}</span>{' '}
                              : {driver.vehicleModel} (Plat: {driver.vehiclePlate}) · No HP:{' '}
                              {driver.phone}
                            </>
                          ) : (
                            'Driver tidak ditemukan di roster'
                          )}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Diunggah {formatWaktu(doc.uploadedAt)}
                          {doc.verifiedAt ? ` · Diputuskan ${formatWaktu(doc.verifiedAt)}` : ''}
                          {doc.rejectReason ? ` · Alasan: “${doc.rejectReason}”` : ''}
                        </p>
                      </div>
                      <div className="flex sm:flex-col items-start sm:items-end gap-2 flex-none">
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded-md ${STATUS_PILL[doc.status]}`}
                        >
                          {STATUS_LABEL[doc.status]}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            pilihDokumen(doc.id);
                          }}
                          className="px-3 py-1 bg-white border border-slate-300 text-slate-700 font-medium text-xs rounded-full hover:border-emerald-600 hover:text-emerald-700 transition-colors"
                        >
                          Lihat dokumen
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Detail + keputusan untuk dokumen yang dipilih */}
            {selectedDoc && (
              <div className="mt-5 border-t border-slate-200 pt-5">
                <h4 className="text-sm font-bold text-slate-900">Periksa dokumen</h4>
                <p className="text-xs text-slate-500 mt-0.5 mb-4">
                  {selectedDriver?.name ?? String(selectedDoc.driverId)} · Dokumen{' '}
                  {selectedDoc.docType} · Diunggah {formatWaktu(selectedDoc.uploadedAt)}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Pratinjau file yang diupload driver */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                    <p className="text-[10px] font-bold tracking-widest uppercase text-slate-500 text-center mb-3">
                      Pratinjau dokumen
                    </p>
                    {selectedFileUrl ? (
                      isImageUrl(selectedFileUrl) && !previewGagal ? (
                        <img
                          src={selectedFileUrl}
                          alt={`Dokumen ${selectedDoc.docType} ${selectedDriver?.name ?? ''}`}
                          onError={() => setPreviewGagal(true)}
                          className="w-full max-h-96 object-contain rounded-lg border border-slate-200 bg-white"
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
                      <p className="text-xs text-slate-500 text-center py-6">
                        Tidak ada file terlampir pada pengajuan ini.
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 text-center mt-2 break-all">
                      File: {selectedFileUrl || '—'}
                    </p>
                  </div>

                  <div>
                    <h5 className="text-sm font-bold text-slate-900 mb-2">Data pengajuan</h5>
                    <div className="text-xs">
                      {[
                        ['Driver', selectedDriver?.name ?? String(selectedDoc.driverId)],
                        [
                          'Kendaraan',
                          selectedDriver
                            ? `${selectedDriver.vehicleType.toUpperCase()} : ${selectedDriver.vehicleModel}`
                            : '—',
                        ],
                        ['Plat nomor', selectedDriver?.vehiclePlate ?? '—'],
                        ['No. HP', selectedDriver?.phone ?? '—'],
                        ['Jenis dokumen', String(selectedDoc.docType)],
                        ['Status saat ini', STATUS_LABEL[selectedDoc.status]],
                        ['Diunggah', formatWaktu(selectedDoc.uploadedAt)],
                        ...(selectedDoc.verifiedAt
                          ? [['Diputuskan', formatWaktu(selectedDoc.verifiedAt)] as [string, string]]
                          : []),
                        ...(selectedDoc.rejectReason
                          ? [['Alasan penolakan', selectedDoc.rejectReason] as [string, string]]
                          : []),
                      ].map(([label, value]) => (
                        <div
                          key={label}
                          className="flex justify-between gap-3 py-1.5 border-t border-dashed border-slate-200 first:border-t-0"
                        >
                          <span className="text-slate-500">{label}</span>
                          <span className="font-semibold text-slate-900 text-right">{value}</span>
                        </div>
                      ))}
                    </div>

                    {/* Keputusan per dokumen */}
                    {selectedDoc.status === 'pending' && (
                      <div className="flex gap-2 mt-4 flex-wrap">
                        <button
                          type="button"
                          disabled={docBusy}
                          onClick={() => void putuskanDokumen(selectedDoc, 'verified')}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-medium text-xs rounded-lg transition-colors"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Setujui dokumen</span>
                        </button>
                        <button
                          type="button"
                          disabled={docBusy}
                          onClick={() => {
                            setShowRejectBox(true);
                            setRejectError('');
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-red-600 text-red-700 hover:bg-red-50 disabled:opacity-50 font-medium text-xs rounded-lg transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Tolak dokumen</span>
                        </button>
                      </div>
                    )}
                    {selectedDoc.status === 'verified' && (
                      <p className="mt-4 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-2 rounded-lg border border-emerald-200">
                        Dokumen terverifikasi — tidak bisa diubah lagi (aturan server).
                      </p>
                    )}
                    {selectedDoc.status === 'rejected' && (
                      <p className="mt-4 text-xs font-semibold text-red-700 bg-red-50 px-3 py-2 rounded-lg border border-red-200">
                        Dokumen ditolak — driver bisa upload ulang dari Profil & Kendaraan →
                        Dokumen mitra (SIM/STNK).
                      </p>
                    )}

                    {/* Alasan penolakan (wajib, min. 3 karakter) */}
                    {showRejectBox && selectedDoc.status === 'pending' && (
                      <div className="mt-4">
                        <label
                          htmlFor="alasanTolak"
                          className="block text-xs font-bold text-slate-900 mb-1"
                        >
                          Alasan penolakan{' '}
                          <span className="font-normal text-slate-500">
                            (wajib, minimal 3 karakter — diteruskan ke driver)
                          </span>
                        </label>
                        <textarea
                          id="alasanTolak"
                          value={rejectReason}
                          onChange={(e) => {
                            setRejectReason(e.target.value);
                            setRejectError('');
                          }}
                          maxLength={500}
                          placeholder="Contoh: Foto STNK buram di bagian nomor polisi, silakan upload ulang yang lebih jelas."
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600/30 min-h-16"
                        />
                        {rejectError && (
                          <p className="text-xs text-red-600 font-semibold mt-1">{rejectError}</p>
                        )}
                        <div className="flex gap-2 mt-2 flex-wrap">
                          <button
                            type="button"
                            disabled={docBusy}
                            onClick={konfirmasiTolak}
                            className="px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-medium text-xs rounded-lg transition-colors"
                          >
                            Tolak dokumen ini
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowRejectBox(false);
                              setRejectError('');
                            }}
                            className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 font-medium text-xs rounded-lg transition-colors"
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
                          Kedua dokumen {selectedDriver?.name ?? ''} terverifikasi (SIM & STNK).
                        </p>
                        <p className="mt-0.5">
                          Driver ini sekarang bisa disetujui sebagai mitra lewat tombol “Setujui
                          Mitra” di bawah.
                        </p>
                        {selectedDriver && !selectedDriver.isVerified && (
                          <button
                            type="button"
                            onClick={() => onVerifyDriver(selectedDriver.id, true)}
                            className="mt-2 flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-lg transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Setujui Mitra — {selectedDriver.name}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Verifikasi mitra keseluruhan (sudah ada) — "Setujui Mitra" kini
              hanya muncul bila SIM dan STNK driver itu keduanya terverifikasi. */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Verifikasi Mitra</h3>
              <span className="text-xs text-slate-500">
                Sesuai standar operasional ZETA, setiap mitra wajib diverifikasi sebelum dapat menerima order.
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {drivers.map((driver) => (
                <div key={driver.id} className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-slate-900 text-sm">{driver.name}</h4>
                      <span className="text-xs text-slate-400 font-mono">({driver.email})</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Armada: <span className="font-semibold uppercase">{driver.vehicleType}</span> : {driver.vehicleModel} (Plat: {driver.vehiclePlate}) · No HP: {driver.phone}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Dokumen: SIM{' '}
                      {docStatusOf(driver.id, 'SIM')
                        ? STATUS_LABEL[docStatusOf(driver.id, 'SIM') as DocStatus]
                        : 'Belum diunggah'}{' '}
                      · STNK{' '}
                      {docStatusOf(driver.id, 'STNK')
                        ? STATUS_LABEL[docStatusOf(driver.id, 'STNK') as DocStatus]
                        : 'Belum diunggah'}{' '}
                      · Tanggal Daftar: {driver.joinedDate}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    {driver.isVerified ? (
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                        <UserCheck className="w-4 h-4" />
                        <span>Terverifikasi Aktif</span>
                      </span>
                    ) : (
                      <div className="flex items-center gap-2">
                        {bothDocsVerified(driver.id) ? (
                          <button
                            onClick={() => onVerifyDriver(driver.id, true)}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-lg transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Setujui Mitra</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-500 max-w-56 text-right">
                            Setujui Mitra tersedia setelah SIM & STNK terverifikasi.
                          </span>
                        )}
                        <button
                          onClick={() => onVerifyDriver(driver.id, false)}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 font-medium text-xs rounded-lg transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Tolak</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'tickets' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900">Tiket Bantuan & Komplain Pelanggan</h3>
            <span className="text-xs text-slate-500 font-medium">Layanan Bantuan Terpadu</span>
          </div>

          <div className="space-y-4">
            {tickets.map((t) => (
              <div key={t.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs text-slate-900">{t.code}</span>
                    <span className="text-xs text-slate-500">· Oleh {t.userName} ({t.userEmail})</span>
                  </div>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                      t.status === 'resolved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {t.status === 'resolved' ? 'Terselesaikan' : 'Menunggu Tanggapan'}
                  </span>
                </div>

                <div>
                  <h4 className="font-bold text-slate-900 text-sm">{t.subject}</h4>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{t.message}</p>
                </div>

                {t.adminReply ? (
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
                    <span className="font-semibold block mb-0.5">Balasan Admin:</span>
                    <span>{t.adminReply}</span>
                  </div>
                ) : (
                  <div className="pt-2 flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Tulis balasan untuk pelanggan..."
                      value={replyTextMap[t.id] || ''}
                      onChange={(e) =>
                        setReplyTextMap((prev) => ({ ...prev, [t.id]: e.target.value }))
                      }
                      className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                    <button
                      onClick={() => handleReplySubmit(t.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Kirim & Selesaikan</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
            {tickets.length === 0 && (
              <p className="text-sm text-slate-500 text-center py-6">
                Belum ada tiket bantuan.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
