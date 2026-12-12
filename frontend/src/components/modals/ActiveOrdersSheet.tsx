import React, { useState, useEffect } from 'react';
import {
  X,
  Star,
  MessageSquare,
  Clock,
  MapPin,
  Navigation,
  CheckCircle2,
  Map,
  ChevronDown,
  ChevronUp,
  Radio,
  RotateCcw,
  Utensils,
  Bike,
  Car,
  Package,
  ShoppingBag,
  Store,
  Check,
  AlertCircle,
  LogIn
} from 'lucide-react';
import { ReturnCase, RETURN_REASONS, UnifiedOrder, SupportTicket, UserProfile } from '../../types';
import { formatRupiah, resolveLocationPoint } from '../../utils/pricing';
import { escrowLabel, imageData } from '../../utils/operations';
import {
  getOrderGroupInfo,
  paymentRemainingMs,
  formatPaymentCountdown,
} from '../../utils/cart';
import { FreeMap } from '../common/FreeMap';
import '../../checkout-v26.css';

/** Hitung mundur batas bayar 30 menit satu pesanan (berdetak tiap detik). */
const PaymentCountdown: React.FC<{ order: UnifiedOrder }> = ({ order }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const remaining = paymentRemainingMs(order, now);
  return (
    <span
      className={`z26-countdown${remaining <= 0 ? ' z26-expired' : ''}`}
      role="timer"
      aria-label={
        remaining <= 0
          ? 'Batas waktu bayar habis'
          : `Sisa waktu bayar ${formatPaymentCountdown(remaining)}`
      }
    >
      <Clock className="w-3.5 h-3.5" />
      <span>{formatPaymentCountdown(remaining)}</span>
    </span>
  );
};

interface ActiveOrdersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  orders: UnifiedOrder[];
  onSubmitReview: (orderId: string, rating: number, comment: string) => void;
  onCreateTicket: (ticket: Omit<SupportTicket, 'id' | 'code' | 'createdAt'>) => void;
  onOpenTrackingVisualizer?: (orderId: string) => void;
  onReorder?: (order: UnifiedOrder) => void;
  returns?: ReturnCase[];
  onFileReturn?: (order: UnifiedOrder, data: { reason: string; description: string; photo?: string }) => void;
  /** Buka alur bayar (PaymentDemo) untuk satu pesanan pecahan. */
  onPay?: (orderId: string) => void;
  currentUser?: UserProfile | null;
  /** Buka modal masuk (dipakai empty state tamu di bawah). */
  onOpenLogin?: () => void;
}

export const ActiveOrdersSheet: React.FC<ActiveOrdersSheetProps> = ({
  isOpen,
  onClose,
  orders,
  onSubmitReview,
  onCreateTicket,
  onOpenTrackingVisualizer,
  onReorder,
  returns = [],
  onFileReturn,
  onPay,
  currentUser,
  onOpenLogin,
}) => {
  const [activeTab, setActiveTab] = useState<'active' | 'completed'>('active');
  const [ratingMap, setRatingMap] = useState<Record<string, number>>({});
  const [commentMap, setCommentMap] = useState<Record<string, string>>({});
  const [showTicketModal, setShowTicketModal] = useState<boolean>(false);
  const [ticketSubject, setTicketSubject] = useState<string>('');
  const [ticketCategory, setTicketCategory] = useState<SupportTicket['category']>('layanan');
  const [ticketMessage, setTicketMessage] = useState<string>('');
  const [ticketSuccess, setTicketSuccess] = useState<boolean>(false);
  const [expandedMapOrderId, setExpandedMapOrderId] = useState<string | null>(null);
  const [reorderNotification, setReorderNotification] = useState<{
    show: boolean;
    orderCode: string;
    title: string;
  } | null>(null);
  const [returnFormFor, setReturnFormFor] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState<string>(RETURN_REASONS[0]);
  const [returnDesc, setReturnDesc] = useState('');
  const [returnPhoto, setReturnPhoto] = useState('');
  const [returnError, setReturnError] = useState('');
  const returnCaseFor = (orderId: string) => returns.filter((r) => r.orderId === orderId);

  if (!isOpen) return null;

  const activeOrders = orders.filter(
    (order) => order.status !== 'completed' && order.status !== 'cancelled'
  );
  const completedOrders = orders.filter((order) => order.status === 'completed');
  /** Tamu (belum masuk) tidak punya pesanan: tampilkan ajakan masuk,
      bukan empty state "tidak ada pesanan" milik pengguna yang sudah masuk. */
  const isGuest = !currentUser;

  const handleReview = (orderId: string) => {
    const rating = ratingMap[orderId] || 5;
    // Bintang saja cukup, teks opsional — jangan karang teks ulasan.
    const comment = commentMap[orderId] || '';
    onSubmitReview(orderId, rating, comment);
  };

  const handleReorderClick = (order: UnifiedOrder) => {
    if (onReorder) {
      onReorder(order);
    }
    setReorderNotification({
      show: true,
      orderCode: order.code,
      title: order.title,
    });

    // Auto-switch to active tab so user sees the newly generated order in progress
    setTimeout(() => {
      setActiveTab('active');
    }, 800);

    setTimeout(() => {
      setReorderNotification(null);
    }, 4000);
  };

  const handleSendTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMessage.trim()) return;

    onCreateTicket({
      userName: currentUser?.name || 'Pengguna Zeta',
      userEmail: currentUser?.email || '',
      category: ticketCategory,
      subject: ticketSubject,
      message: ticketMessage,
      status: 'open',
    });

    setTicketSuccess(true);
    setTimeout(() => {
      setTicketSuccess(false);
      setShowTicketModal(false);
      setTicketSubject('');
      setTicketMessage('');
    }, 1500);
  };

  const renderServiceBadge = (type: UnifiedOrder['type']) => {
    switch (type) {
      case 'ride':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Bike className="w-3 h-3 text-emerald-600" />
            <span>ZetaRide</span>
          </span>
        );
      case 'car':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <Car className="w-3 h-3 text-blue-600" />
            <span>ZetaCar</span>
          </span>
        );
      case 'food':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-orange-50 text-orange-700 border border-orange-200">
            <Utensils className="w-3 h-3 text-orange-600" />
            <span>ZetaFood</span>
          </span>
        );
      case 'send':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
            <Package className="w-3 h-3 text-purple-600" />
            <span>ZetaSend</span>
          </span>
        );
      case 'market':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200">
            <ShoppingBag className="w-3 h-3 text-teal-600" />
            <span>ZetaMarket</span>
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div data-zeta-sheet className="fixed inset-0 z-50 overflow-hidden bg-slate-900/50 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col">
        {/* Top Dock: Header & Tabs */}
        <div className="bg-white border-b border-slate-200 shrink-0 shadow-2xs z-20">
          <div className="p-4 sm:p-5 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-lg text-slate-900">Pesanan & Layanan Saya</h3>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Pelacakan status real-time, riwayat pesanan, dan reorder mudah
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowTicketModal(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Bantuan CS</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup panel pesanan"
                className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Tab Navigation — disembunyikan untuk tamu: tab pesanan
              hanya bermakna setelah masuk, tamu langsung diarahkan masuk. */}
          {!showTicketModal && !isGuest && (
            <div className="flex items-center border-t border-slate-100 px-4 sm:px-5 bg-slate-50/70">
              <button
                type="button"
                onClick={() => setActiveTab('active')}
                className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
                  activeTab === 'active'
                    ? 'border-[var(--brand)] text-[var(--brand)]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>Pesanan Berjalan</span>
                {activeOrders.length > 0 && (
                  <span className="px-1.5 py-0.5 text-xs rounded-full font-bold bg-emerald-100 text-emerald-800">
                    {activeOrders.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('completed')}
                className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
                  activeTab === 'completed'
                    ? 'border-[var(--brand)] text-[var(--brand)]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Riwayat Selesai (Past Orders)</span>
                {completedOrders.length > 0 && (
                  <span className="px-1.5 py-0.5 text-xs rounded-full font-bold bg-slate-200 text-slate-700">
                    {completedOrders.length}
                  </span>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto">
          {/* Reorder Notification Toast */}
          {reorderNotification && reorderNotification.show && (
            <div className="mx-4 mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3 shadow-xs animate-fadeIn">
              <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                <Check className="w-4 h-4" />
              </div>
              <div className="flex-1 text-xs">
                <span className="font-bold text-emerald-900 block">
                  Pemesanan Ulang (Reorder) Berhasil!
                </span>
                <p className="text-emerald-700 mt-0.5">
                  {reorderNotification.title} ({reorderNotification.orderCode}) telah aktif kembali dan dialihkan ke tab Pesanan Berjalan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReorderNotification(null)}
                className="text-emerald-600 hover:text-emerald-800 p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

        {/* Empty state tamu: hanya saat belum masuk. Pengguna yang sudah
            masuk tapi belum ada pesanan tetap memakai empty state
            "Tidak ada pesanan berjalan" di tab masing-masing di bawah. */}
        {isGuest ? (
          <div className="p-12 text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center mx-auto mb-3">
              <LogIn className="w-7 h-7 text-[var(--brand)]" />
            </div>
            <p className="text-sm font-bold text-slate-900">Masuk untuk melihat pesananmu</p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Pesanan ZetaRide, ZetaCar, ZetaFood, ZetaSend, dan ZetaMarket kamu tersimpan di sini setelah kamu masuk.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLogin?.();
              }}
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Masuk ke Akun Zeta</span>
            </button>
            <p className="text-xs text-slate-400 mt-3">
              Belum punya akun? Kamu bisa daftar gratis di halaman masuk.
            </p>
          </div>
        ) : showTicketModal ? (
          <div className="p-6 flex-1 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h4 className="font-bold text-slate-900 text-base">Buat Tiket Bantuan Pelanggan</h4>
              <button
                type="button"
                onClick={() => setShowTicketModal(false)}
                className="text-xs text-slate-500 hover:text-slate-800 font-medium"
              >
                Kembali ke Pesanan
              </button>
            </div>

            {ticketSuccess ? (
              <div className="py-8 text-center">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto mb-2" />
                <h5 className="font-bold text-slate-900 text-base">Tiket Terkirim!</h5>
                <p className="text-xs text-slate-500">
                  Tim operasional Admin ZETA akan segera merespons tiket Anda.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSendTicket} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Kategori Masalah
                  </label>
                  <select
                    value={ticketCategory}
                    onChange={(e) => setTicketCategory(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                  >
                    <option value="layanan">Layanan & Pengemudi</option>
                    <option value="pembayaran">Pembayaran & Tarif</option>
                    <option value="mitra">Restoran & Menu</option>
                    <option value="sistem">Teknis & Akun</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Judul Pertanyaan / Kendala
                  </label>
                  <input
                    type="text"
                    value={ticketSubject}
                    onChange={(e) => setTicketSubject(e.target.value)}
                    placeholder="Titik penjemputan Stasiun Sudirman tidak muncul"
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Penjelasan Lengkap
                  </label>
                  <textarea
                    value={ticketMessage}
                    onChange={(e) => setTicketMessage(e.target.value)}
                    rows={4}
                    placeholder="Tuliskan detail pertanyaan atau keluhan Anda..."
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Kirim Tiket ke Admin
                </button>
              </form>
            )}
          </div>
        ) : activeTab === 'active' ? (
          /* TAB 1: ACTIVE ORDERS */
          <div className="p-4 sm:p-5 space-y-4 flex-1">
            {activeOrders.length === 0 ? (
              <div className="p-12 text-center text-slate-400">
                <Clock className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-semibold text-slate-700">Tidak ada pesanan berjalan saat ini.</p>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  Pesan ZetaRide, ZetaCar, ZetaFood, ZetaSend, atau produk ZetaMarket sekarang untuk melihat pelacakan di sini!
                </p>
                {completedOrders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('completed')}
                    className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Lihat Riwayat Selesai & Reorder ({completedOrders.length})</span>
                  </button>
                )}
              </div>
            ) : (
              activeOrders.map((order) => {
                // v2.6: pesanan pecahan segrup tampil sebagai baris
                // berkelompok dengan label "1 dari 2" + total grup.
                const groupInfo = getOrderGroupInfo(orders, order);
                return (
                  <div
                    key={order.id}
                    className={`p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-3${groupInfo ? ' z26-grouped-card' : ''}`}
                  >
                    {groupInfo && (
                      <div className="z26-group-strip">
                        <span>
                          Pesanan{' '}
                          <strong>
                            {groupInfo.groupIndex} dari {groupInfo.groupCount}
                          </strong>{' '}
                          · grup {groupInfo.groupCount} pesanan (satu per toko)
                        </span>
                        <span>
                          Total grup:{' '}
                          <strong>{formatRupiah(groupInfo.groupTotal)}</strong>
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          {renderServiceBadge(order.type)}
                          <span className="text-xs font-mono text-slate-400">{order.code}</span>
                        </div>
                        <h4 className="font-bold text-slate-900 text-sm mt-1">{order.title}</h4>
                      </div>
                      <span className="font-bold text-sm text-[var(--brand)] font-mono tabular-nums">
                        {formatRupiah(order.fare)}
                      </span>
                    </div>

                    {/* Food Items Summary if Food order */}
                    {order.foodDetails && (
                      <div className="p-2.5 bg-amber-50/60 border border-amber-100 rounded-lg text-xs">
                        <div className="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
                          <Store className="w-3.5 h-3.5 text-amber-600" />
                          <span>{order.foodDetails.restaurantName}</span>
                        </div>
                        <div className="space-y-0.5 pl-5 text-slate-600">
                          {order.foodDetails.items.map((it, idx) => (
                            <div key={idx} className="flex justify-between">
                              <span>{it.quantity}x {it.name}</span>
                              <span className="font-mono text-slate-500">{formatRupiah(it.price * it.quantity)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Market Items Summary if Market order */}
                    {order.marketDetails && (
                      <div className="p-2.5 bg-teal-50/60 border border-teal-100 rounded-lg text-xs">
                        <div className="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
                          <Store className="w-3.5 h-3.5 text-teal-600" />
                          <span>{order.marketDetails.sellerName}</span>
                        </div>
                        <div className="space-y-0.5 pl-5 text-slate-600">
                          {order.marketDetails.items.map((it, idx) => (
                            <div key={idx} className="flex justify-between">
                              <span>{it.quantity}x {it.name}</span>
                              <span className="font-mono text-slate-500">{formatRupiah(it.price * it.quantity)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5 text-xs text-slate-600">
                      <div className="flex items-start gap-2">
                        <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                        <span className="truncate">{order.pickupLocation}</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <Navigation className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span className="truncate">{order.destinationLocation} ({order.distanceKm} km)</span>
                      </div>
                      {order.driverName && (
                        <div className="p-2 bg-slate-50 rounded-lg text-slate-700 mt-2 flex items-center justify-between">
                          <span>Driver: <strong className="text-slate-900">{order.driverName}</strong></span>
                          <span className="text-slate-500 font-mono text-xs">{order.driverVehicle}</span>
                        </div>
                      )}
                    </div>

                    {/* Status Badge */}
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <span className="text-slate-400 font-normal">Status:</span>
                        <span className="text-blue-700">
                          {order.status === 'pending' && 'Mencari Mitra / Menunggu Resto'}
                          {order.status === 'kitchen_preparing' && 'Dapur Sedang Memasak'}
                          {order.status === 'food_ready' && 'Makanan Siap Dipickup'}
                          {order.status === 'driver_assigned' && 'Driver Menuju Lokasi'}
                          {order.status === 'driver_arrived' && 'Driver Telah Tiba'}
                          {order.status === 'in_transit' && 'Dalam Perjalanan Antar'}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400 font-medium">{order.createdAt}</span>
                    </div>
                    {escrowLabel(order) && (
                      <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-100 rounded-lg px-2 py-1">
                        {escrowLabel(order)}
                      </p>
                    )}
                    {/* v2.6: tiap pesanan pecahan dibayar sendiri — hitung
                        mundur 30 menit + tombol bayarnya sendiri. */}
                    {groupInfo && order.paymentState === 'pending' && order.status !== 'cancelled' && (
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        <PaymentCountdown order={order} />
                        {onPay && (
                          <button
                            type="button"
                            onClick={() => onPay(order.id)}
                            aria-label={`Bayar pesanan ${order.code}`}
                            className="z26-pay-btn"
                          >
                            Bayar {formatRupiah(order.fare)}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Radar Tracking Visualizer Button */}
                    <div className="pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          onOpenTrackingVisualizer?.(order.id);
                          onClose();
                        }}
                        className="w-full py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-xs flex items-center justify-between transition-all cursor-pointer group"
                      >
                        <span className="flex items-center gap-2">
                          <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
                          <span>Buka Visualisasi Radar Pelacakan GPS</span>
                        </span>
                        <span className="text-xs bg-[var(--brand)] text-white px-2 py-0.5 rounded-full font-bold">
                          Live Tracking
                        </span>
                      </button>
                    </div>

                    {/* Live GPS Map Tracking Accordion */}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setExpandedMapOrderId(expandedMapOrderId === order.id ? null : order.id)}
                        className="w-full flex items-center justify-between py-1.5 px-2.5 bg-blue-50/70 hover:bg-blue-100/70 text-blue-700 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <Map className="w-3.5 h-3.5 text-blue-600" />
                          <span>{expandedMapOrderId === order.id ? 'Tutup Peta Rute' : 'Lihat Peta Rute GPS'}</span>
                        </span>
                        {expandedMapOrderId === order.id ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {expandedMapOrderId === order.id && (() => {
                        const pPoint = resolveLocationPoint(order.pickupLocation, 0);
                        const dPoint = resolveLocationPoint(order.destinationLocation, 2);
                        const drvLoc = order.driverName ? {
                          lat: (pPoint.lat + dPoint.lat) / 2,
                          lng: (pPoint.lng + dPoint.lng) / 2,
                          name: order.driverName,
                          vehicleType: (order.type === 'car' ? 'car' : 'motor') as 'car' | 'motor',
                        } : null;

                        return (
                          <div className="mt-2 rounded-xl overflow-hidden border border-slate-200">
                            <FreeMap
                              pickup={pPoint}
                              dropoff={dPoint}
                              driverLocation={drvLoc}
                              height="190px"
                            />
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          /* TAB 2: COMPLETED ORDERS WITH REORDER BUTTON */
          <div className="p-4 sm:p-5 space-y-4 flex-1">
            {completedOrders.length === 0 ? (
              <div className="p-12 text-center text-slate-400">
                <CheckCircle2 className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-semibold text-slate-700">Belum ada riwayat pesanan selesai.</p>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  Semua transaksi selesai Anda akan tersimpan di sini agar Anda bisa melakukan pemesanan ulang (Reorder) hanya dengan satu klik!
                </p>
              </div>
            ) : (
              completedOrders.map((order) => {
                // v2.6: pesanan pecahan segrup tampil sebagai baris
                // berkelompok dengan label "1 dari 2" + total grup.
                const groupInfo = getOrderGroupInfo(orders, order);
                return (
                  <div
                    key={order.id}
                    className={`p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-3 hover:border-slate-300 transition-colors${groupInfo ? ' z26-grouped-card' : ''}`}
                  >
                    {groupInfo && (
                      <div className="z26-group-strip">
                        <span>
                          Pesanan{' '}
                          <strong>
                            {groupInfo.groupIndex} dari {groupInfo.groupCount}
                          </strong>{' '}
                          · grup {groupInfo.groupCount} pesanan (satu per toko)
                        </span>
                        <span>
                          Total grup:{' '}
                          <strong>{formatRupiah(groupInfo.groupTotal)}</strong>
                        </span>
                      </div>
                    )}
                    {/* Header Row */}
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          {renderServiceBadge(order.type)}
                          <span className="text-xs font-mono text-slate-400">{order.code}</span>
                        </div>
                        <h4 className="font-bold text-slate-900 text-sm mt-1">{order.title}</h4>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-sm text-slate-900 font-mono tabular-nums block">
                          {formatRupiah(order.fare)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 mt-0.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Selesai</span>
                        </span>
                      </div>
                    </div>

                    {/* Food Items Summary */}
                    {order.foodDetails && (
                      <div className="p-2.5 bg-amber-50/60 border border-amber-100 rounded-lg text-xs">
                        <div className="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
                          <Store className="w-3.5 h-3.5 text-amber-600" />
                          <span>{order.foodDetails.restaurantName}</span>
                        </div>
                        <div className="space-y-0.5 pl-5 text-slate-600">
                          {order.foodDetails.items.map((it, idx) => (
                            <div key={idx} className="flex justify-between">
                              <span>{it.quantity}x {it.name}</span>
                              <span className="font-mono text-slate-500">{formatRupiah(it.price * it.quantity)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Market Items Summary */}
                    {order.marketDetails && (
                      <div className="p-2.5 bg-teal-50/60 border border-teal-100 rounded-lg text-xs">
                        <div className="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
                          <Store className="w-3.5 h-3.5 text-teal-600" />
                          <span>{order.marketDetails.sellerName}</span>
                        </div>
                        <div className="space-y-0.5 pl-5 text-slate-600">
                          {order.marketDetails.items.map((it, idx) => (
                            <div key={idx} className="flex justify-between">
                              <span>{it.quantity}x {it.name}</span>
                              <span className="font-mono text-slate-500">{formatRupiah(it.price * it.quantity)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Route Details */}
                    <div className="space-y-1.5 text-xs text-slate-600">
                      <div className="flex items-start gap-2">
                        <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                        <span className="truncate">{order.pickupLocation}</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <Navigation className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span className="truncate">{order.destinationLocation} ({order.distanceKm} km)</span>
                      </div>
                      {order.driverName && (
                        <div className="p-2 bg-slate-50 rounded-lg text-slate-700 mt-1 flex items-center justify-between">
                          <span>Driver: <strong className="text-slate-900">{order.driverName}</strong></span>
                          <span className="text-slate-500 font-mono text-xs">{order.driverVehicle}</span>
                        </div>
                      )}
                    </div>

                    {/* Timestamps */}
                    <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                      <span>Waktu Pesanan:</span>
                      <span className="font-medium text-slate-600">{order.createdAt}</span>
                    </div>

                    {/* Customer Review Section */}
                    <div className="pt-2 border-t border-slate-100">
                      {order.review ? (
                        <div className="bg-slate-50 p-2.5 rounded-lg text-xs space-y-1 border border-slate-100">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-700">Ulasan Anda:</span>
                            <div className="flex items-center gap-1 text-amber-500">
                              {Array.from({ length: order.review.rating }).map((_, i) => (
                                <Star key={i} className="w-3.5 h-3.5 fill-amber-500" />
                              ))}
                              <span className="text-xs font-bold text-amber-600 ml-1">
                                {order.review.rating}.0
                              </span>
                            </div>
                          </div>
                          {order.review.comment ? (
                            <p className="text-slate-600 italic">"{order.review.comment}"</p>
                          ) : null}
                        </div>
                      ) : (
                        <div className="space-y-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                          <span className="text-xs font-semibold text-slate-700 block">
                            Beri Ulasan Layanan Ini:
                          </span>
                          <div className="flex items-center gap-2">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() =>
                                  setRatingMap((prev) => ({ ...prev, [order.id]: star }))
                                }
                                className="p-1 hover:scale-110 transition-transform cursor-pointer"
                              >
                                <Star
                                  className={`w-4 h-4 ${
                                    star <= (ratingMap[order.id] || 5)
                                      ? 'fill-amber-500 text-amber-500'
                                      : 'text-slate-300'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              placeholder="Tulis ulasan Anda..."
                              value={commentMap[order.id] || ''}
                              onChange={(e) =>
                                setCommentMap((prev) => ({ ...prev, [order.id]: e.target.value }))
                              }
                              className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleReview(order.id)}
                              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer"
                            >
                              Kirim
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Retur & perlindungan pembeli */}
                    {(order.type === 'market' || order.type === 'food') && order.paymentState === 'paid' && (() => {
                      const cases = returnCaseFor(order.id);
                      const openCase = cases.find((r) => r.status === 'open');
                      const decided = cases.find((r) => r.status !== 'open');
                      return (
                        <div className="pt-2 border-t border-slate-100 space-y-2">
                          {escrowLabel(order) && (
                            <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-100 rounded-lg px-2 py-1">
                              {escrowLabel(order)}
                            </p>
                          )}
                          {openCase ? (
                            <p className="text-xs text-slate-600 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1.5">
                              Retur sedang ditinjau penjual · {openCase.reason}
                            </p>
                          ) : decided?.status === 'approved' ? (
                            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-100 rounded-lg px-2 py-1.5">
                              Retur disetujui · refund {formatRupiah(decided.refundAmount)} masuk ke saldo ZetaPay.
                            </p>
                          ) : decided?.status === 'rejected' ? (
                            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 space-y-1">
                              <p>Retur ditolak penjual: {decided.decisionNote || 'tanpa catatan'}</p>
                              <button type="button" className="font-bold text-[var(--brand)]" onClick={() => setReturnFormFor(order.id)}>
                                Ajukan retur lagi
                              </button>
                            </div>
                          ) : returnFormFor === order.id ? (
                            <form
                              className="space-y-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100"
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (returnDesc.trim().length < 3) { setReturnError('Jelaskan alasan retur minimal 3 karakter.'); return; }
                                onFileReturn?.(order, { reason: returnReason, description: returnDesc.trim(), photo: returnPhoto || undefined });
                                setReturnFormFor(null); setReturnDesc(''); setReturnPhoto(''); setReturnError('');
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
                                  try { setReturnPhoto(await imageData(f)); setReturnError(''); } catch (err) { setReturnError((err as Error).message); }
                                  e.target.value = '';
                                }} />
                              </label>
                              {returnError && <p role="alert" className="text-xs text-red-600">{returnError}</p>}
                              <div className="flex gap-2">
                                <button type="submit" className="px-3 py-1.5 bg-[var(--brand)] text-white font-bold text-xs rounded-lg">Kirim pengajuan</button>
                                <button type="button" className="px-3 py-1.5 bg-white border border-slate-200 font-semibold text-xs rounded-lg" onClick={() => { setReturnFormFor(null); setReturnError(''); }}>Batal</button>
                              </div>
                            </form>
                          ) : (
                            <button type="button" className="text-xs font-bold text-[var(--brand)]" onClick={() => setReturnFormFor(order.id)}>
                              Ajukan Retur
                            </button>
                          )}
                        </div>
                      );
                    })()}

                    {/* Action Buttons: REORDER BUTTON & VIEW MAP */}
                    <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleReorderClick(order)}
                        className="flex-1 py-2 px-3 bg-[var(--brand)] hover:bg-[var(--brand-hover)] active:scale-98 text-white rounded-xl text-xs font-bold shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Pesan Lagi (Reorder)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedMapOrderId(expandedMapOrderId === order.id ? null : order.id)}
                        className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        title="Lihat rute perjalanan sebelumnya"
                      >
                        <Map className="w-3.5 h-3.5 text-slate-600" />
                        <span>{expandedMapOrderId === order.id ? 'Tutup Peta' : 'Rute'}</span>
                      </button>
                    </div>

                    {/* Map Expansion */}
                    {expandedMapOrderId === order.id && (() => {
                      const pPoint = resolveLocationPoint(order.pickupLocation, 0);
                      const dPoint = resolveLocationPoint(order.destinationLocation, 2);

                      return (
                        <div className="mt-2 rounded-xl overflow-hidden border border-slate-200">
                          <FreeMap
                            pickup={pPoint}
                            dropoff={dPoint}
                            driverLocation={null}
                            height="180px"
                          />
                        </div>
                      );
                    })()}
                  </div>
                );
              })
            )}
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
