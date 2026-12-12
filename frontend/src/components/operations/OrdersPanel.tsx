import React, { useState } from "react";
import { StarRating } from "../AccountExperience";
import { RETURN_REASONS, ReturnCase, SupportTicket, UserProfile, UnifiedOrder } from "../../types";
import { escrowLabel, imageData, ownsOrder, returTerlihat } from "../../utils/operations";
import { adaUlasanTerkirim, ratingDariForm } from "../../utils/reviews";
import { formatRupiah as rp } from "../../utils/pricing";
import "../../ratings.css";

type Setter<T> = React.Dispatch<React.SetStateAction<T>>;

// S6: tanggal pesanan format Indonesia, mis. "7 Nov 2026, 07.33" — bukan
// format AS "7/11/2026, 07.33.20" dari toLocaleString("id-ID") tanpa opsi.
// Nilai createdAt lama yang bukan tanggal ("Baru saja") ditampilkan apa adanya.
function formatIdDate(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Pemetaan filter Status (revisi /akun 16 Nov 2026, sesuai prototipe):
// Menunggu pembayaran = status pending (atau paymentState pending);
// Diproses = disiapkan/dikemas/diantar; Selesai/Dibatalkan = exact.
// Audit 19 Nov 2026 §4: pesanan batal yang belum bayar tetap punya
// paymentState "pending", jadi tanpa pengecualian di bawah ia muncul di
// tab "Menunggu pembayaran" SEKALIGUS "Dibatalkan" (jumlah tidak match).
const PROCESSING_STATUSES = ["kitchen_preparing", "food_ready", "seller_confirmed", "packed", "driver_assigned", "driver_arrived", "in_transit"];
function matchStatusFilter(o: UnifiedOrder, f: string): boolean {
  switch (f) {
    case "pending": return o.status !== "cancelled" && (o.status === "pending" || o.paymentState === "pending");
    case "processing": return PROCESSING_STATUSES.includes(o.status);
    case "completed": return o.status === "completed";
    case "cancelled": return o.status === "cancelled";
    default: return true;
  }
}
// Periode memfilter createdAt (AND dengan Status). createdAt yang bukan
// tanggal ("Baru saja") tidak bisa dinilai umurnya — tetap tampil.
function matchPeriodFilter(o: UnifiedOrder, p: string): boolean {
  if (p === "all") return true;
  const d = new Date(o.createdAt);
  if (Number.isNaN(d.getTime())) return true;
  const days = p === "30" ? 30 : 7;
  return Date.now() - d.getTime() <= days * 86400000;
}

export interface OrdersPanelProps {
  user: UserProfile;
  accounts: UserProfile[];
  admin: boolean;
  orders: UnifiedOrder[];
  filter: string;
  setFilter: (f: string) => void;
  availability: Record<string, boolean>;
  setAvailability: Setter<Record<string, boolean>>;
  decision: (o: UnifiedOrder, accept: boolean) => void;
  status: (o: UnifiedOrder, value: UnifiedOrder["status"]) => void;
  onTrack: (id: string) => void;
  onPay: (id: string) => void;
  setOrders: Setter<UnifiedOrder[]>;
  setNotice: (s: string) => void;
  statuses: Record<string, string>;
  returns?: ReturnCase[];
  onDecideReturn?: (c: ReturnCase, approved: boolean, note: string) => void;
  // FIX 6: aksi pembeli dari /akun — sebelumnya hanya diteruskan ke file
  // mati ActiveOrdersSheet.tsx, jadi tidak pernah bisa dipakai.
  onReorder?: (o: UnifiedOrder) => void;
  onFileReturn?: (order: UnifiedOrder, data: { reason: string; description: string; photo?: string }) => void;
  onCreateTicket?: (t: Omit<SupportTicket, "id" | "code" | "createdAt">) => void;
}

// Sasaran ulasan per tipe order (kontrak v2.6): ride/car/send menilai driver
// (review.driverId harus sama dengan order.driverId), food menilai resto
// (review.restaurantId harus ada di order.storeIds), market tetap ulasan produk.
export function reviewTarget(o: UnifiedOrder): {
  kind: "driver" | "restaurant" | "product";
  label: string;
  placeholder: string;
  driverId?: string;
  restaurantId?: string;
} {
  if ((o.type === "ride" || o.type === "car" || o.type === "send") && o.driverId) {
    return {
      kind: "driver",
      label: `Beri rating driver ${o.driverName || "Anda"}`,
      placeholder: "Bagaimana layanan driver Anda?",
      driverId: o.driverId,
    };
  }
  if (o.type === "food" && o.storeIds?.[0]) {
    return {
      kind: "restaurant",
      label: `Beri rating resto ${o.foodDetails?.restaurantName || ""}`.trim(),
      placeholder: "Bagaimana rasa dan layanan resto ini?",
      restaurantId: o.storeIds[0],
    };
  }
  return { kind: "product", label: "Ulasan", placeholder: "Bagaimana pesanan Anda?" };
}

export function OrdersPanel(p: OrdersPanelProps) {
  const { user, accounts, admin, orders, filter, setFilter, availability, setAvailability, decision, status, onTrack, onPay, setOrders, setNotice, statuses, returns = [], onDecideReturn, onReorder, onFileReturn, onCreateTicket } = p;
  const [returnNotes, setReturnNotes] = useState<Record<string, string>>({});
  // FIX 6: state form retur & tiket per pesanan.
  const [returnFormFor, setReturnFormFor] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState<string>(RETURN_REASONS[0]);
  const [returnDesc, setReturnDesc] = useState("");
  const [returnPhoto, setReturnPhoto] = useState("");
  const [returnError, setReturnError] = useState("");
  const [ticketFor, setTicketFor] = useState<string | null>(null);
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketCategory, setTicketCategory] = useState<"layanan" | "pembayaran" | "mitra" | "sistem">("layanan");
  const [ticketMessage, setTicketMessage] = useState("");
  // Revisi /akun (16 Nov 2026): filter pesanan jadi DUA dropdown
  // berlabel — Status + Periode (kombinasi AND). "active" lama dihapus.
  const [period, setPeriod] = useState("all");
  const owned = orders.filter((o) => ownsOrder(user, o));
  const visible = owned
    .filter((o) => matchStatusFilter(o, filter))
    .filter((o) => matchPeriodFilter(o, period));
  // FIX 6 (item 3 audit): pembeli melihat retur yang ia ajukan sendiri
  // (buyerId) — filter lama selalu false untuk pembeli. Server juga
  // diperbaiki (snapshot kini menyertakan retur pembeli).
  const myReturns = returTerlihat(returns, user, admin);
  const openReturns = myReturns.filter((r) => r.status === 'open');
  return (
  <div>
    {(admin || user.role === "driver") && (
      <div className="ops-card">
        <h3>Status mitra & aktivitas</h3>
        {accounts
          .filter((a) => a.role === "driver" && (admin || a.id === user.id))
          .map((d) => (
            <div className="ops-toolbar" key={d.id}>
              <p>
                {d.name} ·{" "}
                {
                  orders.filter(
                    (o) =>
                      o.driverId === d.id && o.status === "completed",
                  ).length
                }{" "}
                pesanan selesai
              </p>
              <button
                onClick={() =>
                  setAvailability((old) => ({
                    ...old,
                    [d.id]: old[d.id] === false,
                  }))
                }
              >
                {availability[d.id] === false
                  ? "Offline · aktifkan"
                  : "Online · nonaktifkan"}
              </button>
            </div>
          ))}
      </div>
    )}
    {myReturns.length > 0 && (
      <div className="ops-card">
        <h3>Pengajuan retur</h3>
        {openReturns.length === 0 && <p className="ops-empty">Tidak ada pengajuan retur yang menunggu keputusan.</p>}
        {myReturns.map((r) => {
          const o = orders.find((x) => x.id === r.orderId);
          return (
            <div key={r.id} className="ops-return">
              <p><strong>{o?.code || r.orderId}</strong> · {o?.title || ''} · {rp(r.refundAmount)}</p>
              <p>{r.reason} · {r.description}</p>
              {r.photo && <p><a href={r.photo} target="_blank" rel="noreferrer">Lihat foto bukti</a></p>}
              <p>Status: {r.status === 'open' ? 'Menunggu keputusan' : r.status === 'approved' ? `Disetujui · ${r.decisionNote || ''}` : `Ditolak · ${r.decisionNote || ''}`}</p>
              {r.status === 'open' && onDecideReturn && (
                <form
                  className="ops-inline [&>button]:min-h-[44px]"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const note = (returnNotes[r.id] || '').trim();
                    if (note.length < 3) { setNotice('Tulis catatan keputusan minimal 3 karakter.'); return; }
                    onDecideReturn(r, (e.nativeEvent as SubmitEvent).submitter?.getAttribute('data-decision') === 'approved', note);
                  }}
                >
                  <label>
                    Catatan keputusan
                    <input value={returnNotes[r.id] || ''} maxLength={500} required onChange={(e) => setReturnNotes((old) => ({ ...old, [r.id]: e.target.value }))} placeholder="Alasan menyetujui/menolak…" />
                  </label>
                  <button type="submit" data-decision="approved">Setujui & refund</button>
                  <button type="submit" data-decision="rejected" className="ops-danger">Tolak</button>
                </form>
              )}
            </div>
          );
        })}
      </div>
    )}
    <div className="ops-toolbar ops-content-head">
      <h2>Riwayat transaksi</h2>
      <div className="ops-filters">
        <label>
          Status
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">Semua</option>
            <option value="pending">Menunggu pembayaran</option>
            <option value="processing">Diproses</option>
            <option value="completed">Selesai</option>
            <option value="cancelled">Dibatalkan</option>
          </select>
        </label>
        <label>
          Periode
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option value="all">Semua sejak awal</option>
            <option value="30">30 hari terakhir</option>
            <option value="7">7 hari terakhir</option>
          </select>
        </label>
      </div>
    </div>
    {!owned.length && (
      <p className="ops-empty">
        Belum ada transaksi. Pesanan baru akan tersimpan di sini, termasuk
        pesanan yang dibatalkan.
      </p>
    )}
    {owned.length > 0 && !visible.length && (
      <p className="ops-empty">Tidak ada pesanan dengan status ini.</p>
    )}
    {visible.map((o) => (
      <article className="ops-card" key={o.id}>
        <div className="ops-toolbar">
          <div>
            <small>
              {o.code} · {formatIdDate(o.createdAt)}
            </small>
            {/* R2: judul lama "ZetaMarket: …" (label internal) tidak
                ditampilkan; sumbernya juga sudah diubah di CartDrawer. */}
            <h3>{(o.title || "Pesanan").replace(/^ZetaMarket:\s*/, "")}</h3>
            <p>
              {o.customerName} · {o.pickupLocation} →{" "}
              {o.destinationLocation}
            </p>
          </div>
          <div className="rating-fare-block">
            <strong>{rp(o.fare)}</strong>
            {o.tip ? <small className="rating-tip-note">Termasuk tip {rp(o.tip)}</small> : null}
          </div>
        </div>
        {/* S6: kedua status dipisah dengan label — "Status pesanan" vs
            "Pembayaran" — bukan dua pill/teks yang menempel tanpa penjelasan. */}
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          <p>
            <span className="text-xs font-semibold text-slate-500">Status pesanan: </span>
            <span className="ops-badge">
              {o.status === "pending" &&
              Object.values(o.decisions || {}).includes("accepted")
                ? "Pesanan diterima"
                : statuses[o.status]}
            </span>
          </p>
          <p>
            <span className="text-xs font-semibold text-slate-500">Pembayaran: </span>
            {o.paymentState === "paid"
              ? "Pembayaran berhasil"
              : o.paymentState === "pending"
                ? "Menunggu pembayaran"
                : "Bayar di tempat"}
          </p>
        </div>
        {(o.discount || escrowLabel(o)) && (
          <p className="text-xs text-slate-500">
            {o.discount ? `Hemat ${rp(o.discount)}` : ""}
            {o.discount && escrowLabel(o) ? " · " : ""}
            {escrowLabel(o) || ""}
          </p>
        )}
        <ul>
          {(o.marketDetails?.items || o.foodDetails?.items || []).map(
            (i, n) => (
              <li key={n}>
                {i.quantity} × {i.name}
                {'variant' in i && i.variant ? ` (${i.variant})` : ''}, {rp(i.price)}
              </li>
            ),
          )}
        </ul>
        <div className="ops-actions [&>button]:min-h-[44px]">
          {!["cancelled", "completed"].includes(o.status) && (
            <>
              {/* S6.6: "Terima pesanan" disembunyikan untuk pembeli — decideOrder
                  untuk peran pembeli tidak mengubah status apa pun (hanya
                  mencatat keputusan), jadi tombol ini menyesatkan: pembeli
                  mengira pesanan diterima/selesai padahal status tetap
                  'pending' tanpa driver (akar penyebab resi
                  ZTA-SEND2611081667 macet). Konfirmasi terima pembeli yang
                  sebenarnya adalah "Konfirmasi diterima" saat in_transit;
                  penerimaan oleh mitra/penjual tetap lewat tombol ini. */}
              {o.paymentState !== "pending" && user.role !== "buyer" && (
                <button
                  onClick={() => decision(o, true)}
                  disabled={o.decisions?.[user.id] === "accepted"}
                >
                  {(user.role === "merchant" || admin) &&
                  o.type === "market"
                    ? "Konfirmasi pesanan"
                    : "Terima pesanan"}
                </button>
              )}
              {/* S6: "tolak" adalah aksi penjual/driver; pembeli membatalkan. */}
              <button
                className="ops-ghost-danger"
                onClick={() => decision(o, false)}
              >
                {user.role === "buyer" ? "Batalkan pesanan" : "Tolak pesanan"}
              </button>
              <button onClick={() => onTrack(o.id)}>Lacak</button>
              {o.status === "in_transit" &&
                (admin ||
                  (user.role === "driver" && o.driverId === user.id) ||
                  o.customerId === user.id) && (
                  <button onClick={() => status(o, "completed")}>
                    {o.customerId === user.id
                      ? "Konfirmasi diterima"
                      : "Selesaikan pesanan"}
                  </button>
                )}
              {(admin || user.role === "merchant") &&
                o.type === "market" &&
                o.status === "seller_confirmed" && (
                  <button onClick={() => status(o, "packed")}>
                    Kemas
                  </button>
                )}
              {(admin || user.role === "merchant") &&
                o.type === "food" &&
                o.status === "kitchen_preparing" && (
                  <button onClick={() => status(o, "food_ready")}>
                    Siap / kirim
                  </button>
                )}
              {user.role === "driver" &&
                o.driverId === user.id &&
                o.status === "driver_assigned" && (
                  <button onClick={() => status(o, "driver_arrived")}>
                    Tiba di lokasi
                  </button>
                )}
              {user.role === "driver" &&
                o.driverId === user.id &&
                o.status === "driver_arrived" && (
                  <button onClick={() => status(o, "in_transit")}>
                    Mulai perjalanan
                  </button>
                )}
            </>
          )}
          {o.paymentState === "pending" &&
            o.status !== "cancelled" &&
            (admin || o.customerId === user.id) && (
              <button onClick={() => onPay(o.id)}>
                Lanjut pembayaran
              </button>
            )}
          {/* FIX 6: aksi pembeli dari /akun — Pesan lagi, Ajukan retur,
              Tiket bantuan. Sebelumnya tombol ini hanya ada di file mati
              ActiveOrdersSheet.tsx sehingga tidak bisa dijangkau. */}
          {user.role === "buyer" && o.customerId === user.id && (
            <>
              {o.status === "completed" && onReorder && (
                <button
                  onClick={() => {
                    onReorder(o);
                    setNotice(`Pesanan ${o.code} dipesan lagi — lanjut ke pembayaran.`);
                  }}
                >
                  Pesan lagi
                </button>
              )}
              {(o.type === "market" || o.type === "food") &&
                ["completed", "cancelled"].includes(o.status) &&
                (o.paymentState === "paid" || o.paymentState === "cod") &&
                onFileReturn && (
                  <button
                    onClick={() => {
                      setReturnFormFor(returnFormFor === o.id ? null : o.id);
                      setReturnReason(RETURN_REASONS[0]);
                      setReturnDesc("");
                      setReturnPhoto("");
                      setReturnError("");
                    }}
                  >
                    Ajukan retur
                  </button>
                )}
              {onCreateTicket && (
                <button
                  onClick={() => {
                    setTicketFor(ticketFor === o.id ? null : o.id);
                    setTicketSubject(`Bantuan untuk pesanan ${o.code}`);
                    setTicketMessage("");
                  }}
                >
                  Tiket bantuan
                </button>
              )}
            </>
          )}
          {admin && o.status !== "cancelled" && (
            <button
              className="ops-danger"
              onClick={() => status(o, "cancelled")}
            >
              Batalkan (Admin)
            </button>
          )}
        </div>
        {/* FIX 6: status pengajuan retur + form retur untuk pesanan ini.
            Aturan server: market/food, selesai/batal berbayar, satu
            pengajuan terbuka per pesanan. */}
        {user.role === "buyer" && o.customerId === user.id && (o.type === "market" || o.type === "food") && ["completed", "cancelled"].includes(o.status) && (o.paymentState === "paid" || o.paymentState === "cod") && (() => {
          const cases = myReturns.filter((r) => r.orderId === o.id);
          const openCase = cases.find((r) => r.status === "open");
          const decided = cases.find((r) => r.status !== "open");
          if (openCase) {
            return (
              <p className="text-xs text-slate-600 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1.5">
                Retur sedang ditinjau penjual · {openCase.reason}
              </p>
            );
          }
          if (decided?.status === "approved") {
            return (
              <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-100 rounded-lg px-2 py-1.5">
                Retur disetujui · refund {rp(decided.refundAmount)} masuk ke saldo ZetaPay.
              </p>
            );
          }
          if (decided?.status === "rejected") {
            return (
              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 space-y-1">
                <p>Retur ditolak penjual: {decided.decisionNote || "tanpa catatan"}</p>
                <button type="button" className="font-bold text-[var(--brand)]" onClick={() => setReturnFormFor(o.id)}>
                  Ajukan retur lagi
                </button>
              </div>
            );
          }
          if (returnFormFor !== o.id) return null;
          return (
            <form
              className="space-y-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100"
              onSubmit={(e) => {
                e.preventDefault();
                if (returnDesc.trim().length < 3) { setReturnError("Jelaskan alasan retur minimal 3 karakter."); return; }
                onFileReturn?.(o, { reason: returnReason, description: returnDesc.trim(), photo: returnPhoto || undefined });
                setReturnFormFor(null); setReturnDesc(""); setReturnPhoto(""); setReturnError("");
                setNotice("Pengajuan retur terkirim — menunggu keputusan penjual.");
              }}
            >
              <span className="text-xs font-semibold text-slate-700 block">Ajukan Retur</span>
              <select aria-label="Alasan retur" value={returnReason} onChange={(e) => setReturnReason(e.target.value)} className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs">
                {RETURN_REASONS.map((r) => (<option key={r} value={r}>{r}</option>))}
              </select>
              <textarea aria-label="Deskripsi retur" value={returnDesc} onChange={(e) => setReturnDesc(e.target.value)} rows={2} maxLength={1000} placeholder="Jelaskan kondisi barang…" className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
              <label className="block text-xs text-slate-600">
                Foto bukti (opsional, JPG/PNG/WebP maks. 8 MB)
                <input type="file" accept="image/jpeg,image/png,image/webp" className="block mt-1" onChange={async (e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  try { setReturnPhoto(await imageData(f)); setReturnError(""); } catch (err) { setReturnError((err as Error).message); }
                  e.target.value = "";
                }} />
              </label>
              {returnError && <p role="alert" className="text-xs text-red-600">{returnError}</p>}
              <div className="flex gap-2">
                <button type="submit" className="px-3 py-1.5 bg-[var(--brand)] text-white font-bold text-xs rounded-lg">Kirim pengajuan</button>
                <button type="button" className="px-3 py-1.5 bg-white border border-slate-200 font-semibold text-xs rounded-lg" onClick={() => { setReturnFormFor(null); setReturnError(""); }}>Batal</button>
              </div>
            </form>
          );
        })()}
        {/* FIX 6: form tiket bantuan untuk pesanan ini. */}
        {user.role === "buyer" && o.customerId === user.id && ticketFor === o.id && onCreateTicket && (
          <form
            className="space-y-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100"
            onSubmit={(e) => {
              e.preventDefault();
              // FIX 6: subjek & pesan wajib diisi (min. 3 karakter) — sama
              // seperti validasi server; jangan diam-diam mengganti subjek
              // kosong dengan teks default.
              if (ticketSubject.trim().length < 3) { setNotice("Subjek tiket minimal 3 karakter."); return; }
              if (ticketMessage.trim().length < 3) { setNotice("Tulis pesan bantuan minimal 3 karakter."); return; }
              onCreateTicket({
                userName: user.name,
                userEmail: user.email || "",
                category: ticketCategory,
                subject: ticketSubject.trim(),
                message: ticketMessage.trim(),
                status: "open",
                orderId: o.id,
              });
              setTicketFor(null); setTicketMessage("");
              setNotice("Tiket bantuan terkirim — admin akan membalas.");
            }}
          >
            <span className="text-xs font-semibold text-slate-700 block">Tiket bantuan</span>
            <label className="block text-xs text-slate-600">
              Subjek
              <input value={ticketSubject} onChange={(e) => setTicketSubject(e.target.value)} maxLength={200} className="mt-1 w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
            </label>
            <label className="block text-xs text-slate-600">
              Kategori
              <select value={ticketCategory} onChange={(e) => setTicketCategory(e.target.value as "layanan" | "pembayaran" | "mitra" | "sistem")} className="mt-1 w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs">
                <option value="layanan">Layanan</option>
                <option value="pembayaran">Pembayaran</option>
                <option value="mitra">Mitra</option>
                <option value="sistem">Sistem</option>
              </select>
            </label>
            <label className="block text-xs text-slate-600">
              Pesan
              <textarea value={ticketMessage} onChange={(e) => setTicketMessage(e.target.value)} rows={2} maxLength={2000} placeholder="Jelaskan masalah pesanan ini…" className="mt-1 w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
            </label>
            <div className="flex gap-2">
              <button type="submit" className="px-3 py-1.5 bg-[var(--brand)] text-white font-bold text-xs rounded-lg">Kirim tiket</button>
              <button type="button" className="px-3 py-1.5 bg-white border border-slate-200 font-semibold text-xs rounded-lg" onClick={() => setTicketFor(null)}>Batal</button>
            </div>
          </form>
        )}
        {/* FIX 8: rating hanya tampil bila benar-benar terkirim
            (review punya submittedAt dari server). Ulasan tanpa stempel
            adalah hantu bintang-5 — tampilkan "Belum ada rating". */}
        {adaUlasanTerkirim(o.review) ? (
          <p className="ops-review">
            {o.review!.driverId ? "Rating driver · " : o.review!.restaurantId ? "Rating resto · " : ""}
            {o.review!.rating}/5{o.review!.comment ? ` · ${o.review!.comment}` : ""}
          </p>
        ) : o.status === "completed" && (admin || o.customerId === user.id) ? (
          <p className="ops-review">Belum ada rating</p>
        ) : null}
        {o.status === "completed" && (admin || o.customerId === user.id) && (
          <form
            className="ops-review-grid"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
        const d = new FormData(form);
              const target = reviewTarget(o);
              // Rating 1–5 (StarRating sudah membatasi; dijaga lagi di sini)
              // dan komentar ≤2000 karakter, sesuai aturan server.
              // Teks OPSIONAL (revisi /akun): bintang saja cukup — jangan
              // karang teks bila kosong (lihat ActiveOrdersSheet).
              // FIX 8: bintang WAJIB dipilih eksplisit — tidak ada lagi
              // fallback diam-diam ke 5 (akar hantu bintang-5). submittedAt
              // optimistis agar kartu langsung menampilkan rating; server
              // menimpanya dengan stempelnya sendiri saat pertama dibuat.
              const rating = ratingDariForm(d.get("rating"));
              if (rating === null) {
                setNotice("Pilih bintang 1–5 dulu sebelum menyimpan ulasan.");
                return;
              }
              setOrders((old) =>
                old.map((x) =>
                  x.id === o.id
                    ? {
                        ...x,
                        review: {
                          ...o.review,
                          rating,
                          comment: String(d.get("review")).trim().slice(0, 2000),
                          driverId: target.driverId,
                          restaurantId: target.restaurantId,
                          submittedAt: o.review?.submittedAt || new Date().toISOString(),
                          submittedBy: o.review?.submittedBy || user.id,
                        },
                      }
                    : x,
                ),
              );
              setNotice("Rating dan ulasan tersimpan.");
            }}
          >
            <StarRating
              key={o.id + String(o.review?.rating)}
              value={o.review?.rating || 0}
            />
            <div className="ops-review-form">
              <div className="ops-review-row">
                <label>
                  {reviewTarget(o).label} (opsional)
                  <input
                    name="review"
                    maxLength={2000}
                    defaultValue={o.review?.comment || ""}
                    placeholder={reviewTarget(o).placeholder}
                  />
                </label>
                <button className="min-h-[44px]">Simpan ulasan</button>
              </div>
            </div>
          </form>
        )}
        {admin && !["completed", "cancelled"].includes(o.status) && (
          <label>
            Atur driver
            <select
              value={o.driverId || ""}
              onChange={(e) => {
                const d = accounts.find((a) => a.id === e.target.value);
                setOrders((old) =>
                  old.map((x) =>
                    x.id === o.id
                      ? {
                          ...x,
                          driverId: d?.id,
                          driverName: d?.name,
                          driverVehicle: d?.vehicleInfo,
                          // Driver yang ditugaskan admin adalah manusia:
                          // bersihkan flag driverAutoAssigned agar sapuan
                          // simulasi tidak lagi memajukan pesanan ini
                          // seolah masih dikemudikan mitra simulasi.
                          driverAutoAssigned: false,
                          // S6.6: menugaskan driver ke pesanan pending yang
                          // sudah dibayar sekaligus memajukannya ke
                          // driver_assigned — sebelumnya hanya driverId yang
                          // terisi sementara status tetap 'pending', dan
                          // DriverView tidak menampilkan tombol langkah apa
                          // pun untuk status pending sehingga driver macet
                          // (harus lewat "Terima pesanan" di panel ini).
                          // Pesanan belum bayar dibiarkan 'pending': server
                          // menolak transisi sebelum pembayaran selesai.
                          ...(d &&
                          x.status === "pending" &&
                          x.paymentState !== "pending"
                            ? { status: "driver_assigned" as const }
                            : {}),
                          events: [
                            ...(x.events || []),
                            {
                              at: new Date().toISOString(),
                              actor: user.name,
                              action: d
                                ? "Driver ditugaskan: " + d.name
                                : "Penugasan driver dilepas",
                            },
                          ],
                        }
                      : x,
                  ),
                );
              }}
            >
              <option value="">Belum ditugaskan</option>
              {o.driverId &&
                !accounts.some((a) => a.id === o.driverId) && (
                  <option value={o.driverId}>
                    {o.driverName
                      ? `${o.driverName} (simulasi)`
                      : o.driverId}
                  </option>
                )}
              {accounts
                .filter((a) => a.role === "driver")
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        <details>
          <summary>Detail & jejak transaksi</summary>
          <p>
            Penerima: {o.customerName} · {o.customerPhone}
          </p>
          <p>Tujuan: {o.destinationLocation}</p>
          <p>
            Driver: {o.driverName || "Belum ditugaskan"} · Metode:{" "}
            {o.paymentMethod || o.marketDetails?.paymentMethod || "COD"}
          </p>
          {o.notes && <p>Catatan: {o.notes}</p>}
          {o.packageDetails && (
            <p>
              Paket: {o.packageDetails.packageType},{" "}
              {o.packageDetails.weightKg} kg
              {o.packageDetails.packageSize
                ? ` · Ukuran: ${o.packageDetails.packageSize}`
                : ""}
              {o.packageDetails.fragile ? " · Barang rapuh" : ""}
              {o.packageDetails.vehicle
                ? ` · Kendaraan: ${o.packageDetails.vehicle === "mobil" ? "Mobil Box" : "Motor"}`
                : ""}{" "}
              · {o.packageDetails.recipientName} (
              {o.packageDetails.recipientPhone})
            </p>
          )}
          {o.type === "car" && (
            <p>
              Kelas: {o.carClass === "xl" ? "XL (MPV)" : "Standard"} ·
              Penumpang: {o.passengerCount ?? 1} orang
              {o.luggage && o.luggage !== "none"
                ? ` · Bagasi: ${o.luggage === "1" ? "1 koper" : "2+ koper"}`
                : ""}
            </p>
          )}
          {o.type === "ride" && o.smallBag && (
            <p>Penumpang: 1 orang · Bawa tas kecil</p>
          )}
          {o.scheduledFor && (
            <p>
              Dijadwalkan:{" "}
              {new Date(o.scheduledFor).toLocaleString("id-ID", {
                timeZone: "Asia/Jakarta",
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          )}
          {o.promoCode && <p>Voucher: {o.promoCode}</p>}
          {o.events?.map((v, i) => (
            <p key={i}>
              {formatIdDate(v.at)} · {v.actor} ·{" "}
              {v.action}
            </p>
          ))}
        </details>
      </article>
    ))}
  </div>
  );
}
