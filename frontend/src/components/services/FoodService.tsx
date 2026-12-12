import { DeliveryLocation } from "../DeliveryLocation";
import { useDeliveryLocation } from "../../utils/useDeliveryLocation";
import { storePoint } from "../../utils/inventory";
import { rideDistance, validateRide } from "../../utils/locations";
import React, { useState, useMemo, useEffect } from "react";
import {
  Utensils,
  MapPin,
  Plus,
  Minus,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Star,
  Store,
  X,
} from "lucide-react";
import { MenuItem, UnifiedOrder } from "../../types";
import { FoodCartItem } from "../../utils/foodCart";
import { restaurantRating, restaurantReviews } from "../../utils/reviews";
import "../../ratings.css";
import {
  JAKARTA_LOCATIONS,
  calculateDistanceKm,
  calculateFare,
  formatRupiah,
  generateBookingCode,
} from "../../utils/pricing";
import { FreeMap, MapPoint } from "../common/FreeMap";
import { OrderSteps } from "../common/OrderSteps";

interface FoodServiceProps {
  userId: string;
  menuItems: MenuItem[];
  onAddToFoodCart?: (item: MenuItem, quantity: number) => void;
  onCreateOrder: (order: UnifiedOrder) => Promise<boolean | undefined>;
  /** Order selesai (untuk rating resto nyata). Jika tidak diisi, resto tampil "Belum ada ulasan". */
  orders?: UnifiedOrder[];
  /** Dipanggil saat nama resto diklik; induk bisa membuka halaman resto (StorePage mode food). */
  onOpenRestaurant?: (restaurantId: string) => void;
  /** Isi keranjang makanan saat ini (untuk stepper jumlah di kartu). */
  foodCart?: FoodCartItem[];
  /** Ubah jumlah hidangan di keranjang makanan. */
  onUpdateFoodQuantity?: (id: string, quantity: number) => void;
  /** Teks pencarian dari header; memfilter nama hidangan, resto, dan kategori. */
  searchFilter?: string;
}

export const FoodService: React.FC<FoodServiceProps> = ({
  menuItems,
  searchFilter = "",
  userId,
  onCreateOrder,
  onAddToFoodCart,
  orders = [],
  onOpenRestaurant,
  foodCart = [],
  onUpdateFoodQuantity,
}) => {
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(
    menuItems[0] || null,
  );
  const [paymentMethod, setPaymentMethod] =
    useState<UnifiedOrder["paymentMethod"]>("qris");
  const [quantity, setQuantity] = useState<number>(1);
  const location = useDeliveryLocation(userId);
  const restaurantPoint = storePoint(
    selectedItem?.restaurantId || "",
    selectedItem?.restaurantName,
  );
  const deliveryPoint = location.point;
  const [routeError, setRouteError] = useState("");
  const [customerName, setCustomerName] = useState<string>("Fakhri Rasyid");
  const [customerPhone, setCustomerPhone] = useState<string>("0812-4411-9022");
  const [notes, setNotes] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("Semua");
  const [successOrderCode, setSuccessOrderCode] = useState<string>("");
  const [showRestoReviews, setShowRestoReviews] = useState<boolean>(false);
  const [addedId, setAddedId] = useState<string>("");
  /* v2.6.10: konfigurasi pesanan jadi slide-over/drawer — dibuka saat kartu
     hidangan diklik, bukan panel permanen di samping grid. */
  const [isConfigOpen, setIsConfigOpen] = useState<boolean>(false);
  const foodCartQuantities = useMemo(() => {
    const m: Record<string, number> = {};
    for (const x of foodCart) m[x.item.id] = x.quantity;
    return m;
  }, [foodCart]);
  // "Ditambahkan" hanya umpan balik sesaat: begitu qty kembali 0, tombol
  // kartu harus kembali "+ Keranjang" — jangan nyangkut "Ditambahkan".
  useEffect(() => {
    if (addedId && (foodCartQuantities[addedId] || 0) === 0) setAddedId("");
  }, [foodCartQuantities, addedId]);
  // Drawer: tutup dengan Escape + kunci scroll body selagi terbuka.
  useEffect(() => {
    if (!isConfigOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsConfigOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [isConfigOpen]);

  // Rating nyata per resto dari ulasan order food selesai.
  const ratingsByResto = useMemo(() => {
    const m = new Map<string, { count: number; avg: number | null }>();
    for (const item of menuItems) {
      if (!m.has(item.restaurantId)) m.set(item.restaurantId, restaurantRating(orders, item.restaurantId));
    }
    return m;
  }, [menuItems, orders]);
  const selectedRestoRating = selectedItem
    ? ratingsByResto.get(selectedItem.restaurantId) || { count: 0, avg: null }
    : { count: 0, avg: null };
  const selectedRestoReviews = selectedItem
    ? restaurantReviews(orders, selectedItem.restaurantId)
    : [];

  const deliveryDistanceKm = deliveryPoint
    ? rideDistance(restaurantPoint, deliveryPoint)
    : NaN;
  const deliveryFare = Number.isFinite(deliveryDistanceKm)
    ? calculateFare("food", deliveryDistanceKm)
    : 0;
  const foodSubtotal = (selectedItem?.price || 0) * quantity;
  const grandTotal = foodSubtotal + deliveryFare;
  const validation = deliveryPoint
    ? validateRide(restaurantPoint, deliveryPoint, location.ready)
    : "Pilih lokasi pengantaran dahulu.";
  const handleMapSelect = (
    _type: "pickup" | "dropoff",
    lat: number,
    lng: number,
    name?: string,
  ) =>
    location.select({
      lat,
      lng,
      name: name || "Lokasi pengantaran",
      address: "Dipilih di peta",
    });
  // Chip kategori dihitung dari data (kategori baru dari item baru otomatis
  // muncul), diurutkan sesuai urutan yang rapi; "Semua" selalu di depan.
  const CATEGORY_ORDER = [
    "Makanan Utama",
    "Mie & Pasta",
    "Ayam & Bebek",
    "Seafood",
    "Minuman",
    "Kudapan",
    "Dessert",
  ];
  const categories = useMemo(() => {
    const fromData = [...new Set(menuItems.map((i) => i.category))];
    const ordered = CATEGORY_ORDER.filter((c) => fromData.includes(c));
    const extra = fromData.filter((c) => !CATEGORY_ORDER.includes(c));
    return ["Semua", ...ordered, ...extra];
  }, [menuItems]);
  // Pencarian header (cerminan katalog produk): cocokkan nama hidangan,
  // nama resto, dan kategori; digabung dengan chip kategori yang aktif.
  const searchNeedle = searchFilter.trim().toLowerCase();
  const filteredItems = menuItems.filter((i) => {
    if (categoryFilter !== "Semua" && i.category !== categoryFilter)
      return false;
    if (
      searchNeedle &&
      !`${i.name} ${i.restaurantName} ${i.category}`
        .toLowerCase()
        .includes(searchNeedle)
    )
      return false;
    return true;
  });

  const handleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    if (validation) {
      setRouteError(validation);
      return;
    }
    if (quantity > selectedItem.stock || selectedItem.stock < 1) {
      setRouteError("Stok tidak mencukupi.");
      return;
    }

    const code = generateBookingCode("FOOD");
    const newOrder: UnifiedOrder = {
      id: `ord-${Date.now()}`,
      code,
      type: "food",
      paymentMethod,
      storeIds: [selectedItem.restaurantId],
      title: `ZetaFood: ${selectedItem.name}`,
      pickupLocation: `${selectedItem.restaurantName} (Menteng Hub)`,
      destinationLocation: deliveryPoint?.name || "Tujuan Antar",
      pickupCoordinates: restaurantPoint,
      destinationCoordinates: deliveryPoint!,
      distanceKm: deliveryDistanceKm,
      fare: grandTotal,
      status: "pending",
      createdAt: "Baru saja",
      customerName,
      customerPhone,
      notes: notes.trim() || undefined,
      foodDetails: {
        restaurantName: selectedItem.restaurantName,
        items: [
          { name: selectedItem.name, quantity, price: selectedItem.price },
        ],
      },
    };

    if(!(await onCreateOrder(newOrder))){setRouteError("Pesanan gagal disimpan. Periksa pesan server.");return;}
    setSuccessOrderCode(code);
    setIsConfigOpen(false);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 lg:p-8 shadow-xs">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h2 className="font-bold text-slate-900 text-[clamp(1.375rem,2.5vw,1.875rem)]">
            Pesan Menu Restoran Favorit
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Pesanan langsung diteruskan ke dapur resto, disiapkan segar, lalu
            dijemput mitra pengantar.
          </p>
        </div>

        {/* Chip kategori — membungkus seperti di Belanja (z-category-tabs),
            tanpa geser horizontal. */}
        <div className="z-category-tabs" aria-label="Kategori makanan">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={categoryFilter === cat}
              onClick={() => setCategoryFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="pt-5">
        <OrderSteps
          current={successOrderCode ? 1 : 0}
          steps={["Pilih Menu", "Pembayaran", "Selesai"]}
        />
      </div>

      {successOrderCode ? (
        <div className="py-8 text-center max-w-lg mx-auto">
          <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-bold text-slate-900 mb-1">
            Pesanan dibuat — selesaikan pembayaran agar diproses
          </h3>
          <p className="text-sm text-slate-600 mb-4">
            Kode Pesanan:{" "}
            <span className="font-mono font-semibold text-slate-900">
              {successOrderCode}
            </span>
          </p>
          <p className="text-xs text-slate-500 mb-4">
            Pembayaran belum selesai. Selesaikan pembayaran dalam 30 menit —
            restoran baru bisa menerima pesanan setelah pembayaran selesai.
          </p>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-left text-xs text-slate-600 space-y-2 mb-6">
            <div className="flex justify-between">
              <span className="text-slate-500">Restoran:</span>
              <span className="font-semibold text-slate-800">
                {selectedItem?.restaurantName}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Menu:</span>
              <span className="font-medium text-slate-800">
                {quantity}x {selectedItem?.name}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Lokasi Antar:</span>
              <span className="font-medium text-slate-800">
                {deliveryPoint?.name}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Metode bayar:</span>
              <span className="font-medium text-slate-800">
                {paymentMethod === "qris"
                  ? "QRIS"
                  : paymentMethod === "transfer"
                    ? "Transfer Bank"
                    : paymentMethod === "cod"
                      ? "Bayar di tempat (COD)"
                      : "ZetaPay"}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-[var(--brand)]">
              <span>Total yang dibayar:</span>
              <span className="tabular-nums font-mono">
                {formatRupiah(grandTotal)}
              </span>
            </div>
          </div>
          <ol className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-left text-xs text-slate-600 space-y-1.5 mb-6 list-decimal list-inside">
            <li>Selesaikan pembayaran (batas 30 menit).</li>
            <li>Restoran menerima pesanan dan memasak.</li>
            <li>Driver mengambil dan mengantar makanan.</li>
            <li>Konfirmasi terima setelah makanan sampai.</li>
          </ol>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setSuccessOrderCode("")}
              className="px-5 py-2.5 bg-[var(--brand)] text-white font-medium text-sm rounded-lg hover:bg-[var(--brand-hover)] transition-colors"
            >
              Pesan Menu Lain
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-6">
          {/* Menu Catalog Grid — v2.6.10: full-width 4 kolom seperti Belanja */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {filteredItems.map((item) => {
                const isSelected = selectedItem?.id === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setSelectedItem(item);
                      setQuantity(1);
                      setIsConfigOpen(true);
                    }}
                    className={`cursor-pointer rounded-xl border p-3 sm:p-4 transition-all flex flex-col justify-between ${
                      isSelected
                        ? "border-[var(--brand)] bg-[var(--brand-soft)] ring-1 ring-[var(--brand)] shadow-xs"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs"
                    }`}
                  >
                    <div>
                      {item.imageUrl && (
                        <div className="relative aspect-square w-full rounded-lg overflow-hidden mb-3 bg-slate-100">
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-center"
                          />
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                        <Store className="w-3.5 h-3.5 text-slate-400" />
                        {onOpenRestaurant ? (
                          <button
                            type="button"
                            className="rating-resto-link"
                            onClick={(e) => { e.stopPropagation(); onOpenRestaurant(item.restaurantId); }}
                            title={`Lihat halaman ${item.restaurantName}`}
                          >
                            {item.restaurantName}
                          </button>
                        ) : (
                          <span>{item.restaurantName}</span>
                        )}
                      </div>
                      {(() => {
                        const rr = ratingsByResto.get(item.restaurantId) || { count: 0, avg: null };
                        return rr.count > 0 ? (
                          <p className="rating-badge">
                            <Star size={13} /> {rr.avg!.toFixed(1)} · {rr.count} ulasan
                          </p>
                        ) : (
                          <p className="rating-badge rating-badge-empty">Belum ada ulasan</p>
                        );
                      })()}
                      <h4 className="font-semibold text-slate-900 text-[15px] leading-snug line-clamp-3 min-h-[4.125em]">
                        {item.name}
                      </h4>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-3 min-h-[4.875em] leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                      <span className="font-bold text-lg text-slate-900 font-mono tabular-nums">
                        {formatRupiah(item.price)}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">
                        Stok: {item.stock}
                      </span>
                    </div>

                    {/* v2.6.10: tambah ke keranjang langsung dari kartu —
                        tanpa lewat panel konfigurasi (klik tombol tidak
                        memilih hidangan / membuka drawer). */}
                    <div className="mt-3">
                      {(foodCartQuantities[item.id] || 0) > 0 &&
                      onUpdateFoodQuantity ? (
                        <span className="z-qty-stepper">
                          <button
                            type="button"
                            aria-label={`Kurangi jumlah ${item.name} di keranjang`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateFoodQuantity(
                                item.id,
                                (foodCartQuantities[item.id] || 0) - 1,
                              );
                            }}
                          >
                            <Minus size={15} />
                          </button>
                          <span aria-live="polite">
                            {foodCartQuantities[item.id]}
                          </span>
                          <button
                            type="button"
                            disabled={
                              foodCartQuantities[item.id] >= item.stock
                            }
                            aria-label={`Tambah jumlah ${item.name} di keranjang`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateFoodQuantity(
                                item.id,
                                (foodCartQuantities[item.id] || 0) + 1,
                              );
                            }}
                          >
                            <Plus size={15} />
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={item.stock === 0}
                          aria-label={`Tambah ${item.name} ke keranjang`}
                          className="z-add-text"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAddToFoodCart?.(item, 1);
                            setAddedId(item.id);
                          }}
                        >
                          {addedId === item.id ? (
                            <>
                              <Check size={16} /> Ditambahkan
                            </>
                          ) : (
                            <>
                              <Plus size={16} /> Keranjang
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {filteredItems.length === 0 && (
                <p className="col-span-full py-10 text-center text-sm text-slate-500">
                  {searchNeedle
                    ? `Tidak ada hidangan yang cocok dengan “${searchFilter.trim()}”.`
                    : "Tidak ada hidangan pada kategori ini."}
                </p>
              )}
            </div>
          </div>

          {/* Konfigurasi pesanan — v2.6.10: slide-over/drawer dari kanan
              (desktop) / panel bawah (HP), dibuka saat hidangan dipilih. */}
          {isConfigOpen && selectedItem && (
            <div
              className="fixed inset-0 z-50"
              role="dialog"
              aria-modal="true"
              aria-label="Konfigurasi Pesanan ZetaFood"
            >
              <div
                className="absolute inset-0 bg-black/50"
                onClick={() => setIsConfigOpen(false)}
              />
              <div className="absolute inset-x-0 bottom-0 max-h-[92vh] overflow-y-auto rounded-t-2xl bg-white shadow-xl md:inset-x-auto md:bottom-0 md:right-0 md:top-0 md:h-full md:max-h-none md:w-[460px] md:max-w-[94vw] md:rounded-none">
                <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Konfigurasi Pesanan ZetaFood
                  </span>
                  <button
                    type="button"
                    aria-label="Tutup konfigurasi pesanan"
                    onClick={() => setIsConfigOpen(false)}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <form onSubmit={handleOrder} className="space-y-4 p-5">

              {selectedItem && (
                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <div className="flex justify-between items-start gap-2 mb-2">
                    <div>
                      <span className="text-xs text-[var(--brand)] font-medium">
                        {selectedItem.restaurantName}
                      </span>
                      <h5 className="font-semibold text-slate-900 text-sm">
                        {selectedItem.name}
                      </h5>
                    </div>
                    <span className="font-bold text-slate-900 text-sm font-mono tabular-nums">
                      {formatRupiah(selectedItem.price)}
                    </span>
                  </div>

                  {/* Rating resto nyata + ulasan pembeli */}
                  <p className={selectedRestoRating.count > 0 ? "rating-badge" : "rating-badge rating-badge-empty"}>
                    {selectedRestoRating.count > 0 ? (
                      <>
                        <Star size={13} /> {selectedRestoRating.avg!.toFixed(1)} · {selectedRestoRating.count} ulasan
                      </>
                    ) : (
                      "Belum ada ulasan"
                    )}
                    {selectedRestoReviews.length > 0 && (
                      <button
                        type="button"
                        className="rating-reviews-toggle"
                        onClick={() => setShowRestoReviews((v) => !v)}
                        aria-expanded={showRestoReviews}
                      >
                        {showRestoReviews ? "Sembunyikan ulasan" : "Lihat ulasan"}
                      </button>
                    )}
                  </p>
                  {showRestoReviews && selectedRestoReviews.length > 0 && (
                    <ul className="rating-reviews">
                      {selectedRestoReviews.map((r) => (
                        <li key={r.orderId} className="rating-review">
                          <p>
                            <strong>{r.customerName}</strong> · {r.rating}/5
                          </p>
                          <p>{r.comment}</p>
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* Quantity Stepper */}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="text-xs text-slate-600 font-medium">
                      Jumlah Pesanan
                    </span>
                    <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg p-0.5">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        disabled={quantity <= 1}
                        className="p-1 text-slate-600 hover:text-slate-900 disabled:opacity-30"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-bold text-xs text-slate-900 px-2 font-mono tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setQuantity((q) =>
                            Math.min(selectedItem.stock, q + 1),
                          )
                        }
                        disabled={quantity >= selectedItem.stock}
                        className="p-1 text-slate-600 hover:text-slate-900 disabled:opacity-30"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Delivery Destination */}
              <div>
                <DeliveryLocation location={location} />
                <p>
                  Jarak:{" "}
                  {Number.isFinite(deliveryDistanceKm)
                    ? deliveryDistanceKm.toFixed(1) + " km"
                    : "Pilih lokasi"}
                </p>
                {(validation || routeError) && (
                  <p role="alert" className="z-route-warning">
                    {validation || routeError}
                  </p>
                )}
                {/* Interactive Free Leaflet Map */}
                <div className="mt-2.5">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Peta Rute Pengantaran
                    </span>
                    <span className="text-xs text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0">
                      Resto ke Alamat
                    </span>
                  </div>
                  <FreeMap
                    pickup={restaurantPoint}
                    dropoff={deliveryPoint}
                    onSelectLocation={handleMapSelect}
                    height="180px"
                    distanceText={
                      Number.isFinite(deliveryDistanceKm)
                        ? `${deliveryDistanceKm.toFixed(1)} km`
                        : undefined
                    }
                    etaText={
                      Number.isFinite(deliveryDistanceKm)
                        ? `±${Math.max(10, Math.round(deliveryDistanceKm * 4))} menit`
                        : undefined
                    }
                  />
                </div>
              </div>

              {/* Customer Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Nama
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Nomor HP
                  </label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Catatan untuk Resto / Driver
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Sambal dipisah, kuah banyak"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30"
                />
              </div>

              {/* Price Calculation */}
              <div className="pt-3 border-t border-slate-200 space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between gap-2">
                  <span>Subtotal makanan ({quantity}x):</span>
                  <span className="font-mono tabular-nums whitespace-nowrap">
                    {formatRupiah(foodSubtotal)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Ongkir pengantaran ({Number.isFinite(deliveryDistanceKm) ? `${deliveryDistanceKm.toFixed(1)} km` : "pilih lokasi"}):</span>
                  <span className="font-mono tabular-nums whitespace-nowrap">
                    {Number.isFinite(deliveryDistanceKm) ? formatRupiah(deliveryFare) : "Belum dihitung"}
                  </span>
                </div>
                <div className="flex justify-between gap-2 pt-1 border-t border-slate-200 font-bold text-slate-900 text-sm">
                  <span>Total Tagihan:</span>
                  <span className="text-[var(--brand)] font-mono tabular-nums whitespace-nowrap">
                    {Number.isFinite(deliveryDistanceKm) ? formatRupiah(grandTotal) : "Pilih lokasi"}
                  </span>
                </div>
              </div>

              <label className="ops">
                Metode pembayaran makanan
                <select
                  aria-label="Metode pembayaran makanan"
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(
                      e.target.value as UnifiedOrder["paymentMethod"],
                    )
                  }
                >
                  <option value="qris">QRIS</option>
                  <option value="transfer">Transfer Bank</option>
                  <option value="cod">Bayar di tempat (COD)</option>
                  <option value="zetapay">ZetaPay</option>
                </select>
              </label>
              <button
                type="button"
                className="z-button w-full my-3"
                disabled={!selectedItem || selectedItem.stock < 1}
                onClick={() =>
                  selectedItem && onAddToFoodCart?.(selectedItem, quantity)
                }
              >
                Tambah ke Keranjang Makanan
              </button>
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white font-medium text-sm rounded-xl shadow-xs transition-colors mt-4"
              >
                <span>Pesan ZetaFood Sekarang</span>
                <ArrowRight className="w-4 h-4" />
              </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
