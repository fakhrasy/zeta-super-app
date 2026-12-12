import React, { useRef, useState } from 'react';
import {
  X,
  Star,
  MapPin,
  ShieldCheck,
  Truck,
  ShoppingCart,
  Check,
  Heart,
  Share2,
  Lock,
  Plus,
  Minus,
  Award,
} from 'lucide-react';
import { MarketProduct, UnifiedOrder, UserProfile } from '../../types';
import { productRating, productReviews } from '../../utils/reviews';
import { formatRupiah } from '../../utils/pricing';
import { FREE_SHIPPING_DISCOUNT, FREE_SHIPPING_MIN, SHIPPING_FEES } from '../../utils/cart';
import {
  PRODUCT_VARIANTS,
  variantMaxUnits,
  variantPcsPerUnit,
  variantSavingPerUnit,
  variantUnitPrice,
} from '../../utils/variants';
import { showCashbackTag } from '../../utils/productTags';
import { shareProductLink } from '../../utils/share';
import { useDialogFocus } from '../../utils/useDialogFocus';

interface ProductDetailModalProps {
  product: MarketProduct | null;
  isOpen: boolean;
  onClose: () => void;
  onAddToCart: (product: MarketProduct, quantity: number, flashSaleId?: string, variant?: string) => void;
  onDirectBuy: (product: MarketProduct, quantity: number, variant?: string) => void;
  orders: UnifiedOrder[];
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onOpenStore: (sellerId: string) => void;
  currentUser: UserProfile | null;
  onReplyReview: (orderId: string, text: string) => void;
  /** Katalog penuh — untuk rekomendasi "Sering dibeli bareng". */
  products?: MarketProduct[];
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  isOpen,
  onClose,
  onAddToCart,
  onDirectBuy,
  orders,
  favorites,
  onToggleFavorite,
  onOpenStore,
  currentUser,
  onReplyReview,
  products = [],
}) => {
  const [quantity, setQuantity] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState(0);
  const [activeTab, setActiveTab] = useState<'desc' | 'reviews' | 'policy'>('desc');
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  // Status berbagi yang jujur: 'copied' hanya bila clipboard benar-benar
  // berhasil, 'shared' bila lembar berbagi dituntaskan, 'error' bila tidak
  // ada mekanisme berbagi yang berhasil — tidak pernah sukses palsu.
  const [shareStatus, setShareStatus] = useState<
    'idle' | 'copied' | 'shared' | 'error'
  >('idle');
  const shareTimer = useRef<number | null>(null);
  const [addedAnimation, setAddedAnimation] = useState(false);
  const [addedRelated, setAddedRelated] = useState('');
  useDialogFocus(isOpen, onClose, 'Detail produk Zeta');

  if (!isOpen || !product) return null;

  const reviews = productReviews(orders, product.id);
  const ratingAgg = productRating(orders, product.id);
  const isWishlisted = favorites.includes(product.id);
  const canReply =
    !!currentUser &&
    (currentUser.role === 'admin' ||
      (currentUser.role === 'merchant' && currentUser.storeId === product.sellerId));

  // Varian paket — harga satuan + stok dihitung per paket (lihat
  // utils/variants): Hemat = 2 pcs/paket @ 2×harga − 10%, Gift Box = 1 pcs
  // + Rp15.000/paket, Reguler = harga katalog. Modal di-remount per produk
  // (key={product.id} di pemanggil), jadi pilihan varian + jumlah reset
  // sendiri tiap ganti produk.
  const variants = PRODUCT_VARIANTS;

  // Harga satuan + batas jumlah untuk varian yang dipilih.
  const selectedVariantLabel = variants[selectedVariant];
  const unitPrice = variantUnitPrice(product.price, selectedVariantLabel);
  const pcsPerUnit = variantPcsPerUnit(selectedVariantLabel);
  const maxUnits = variantMaxUnits(product.stock, selectedVariantLabel);
  const savingPerUnit = variantSavingPerUnit(product.price, selectedVariantLabel);
  const canBuyVariant = maxUnits >= 1;

  const handleQtyChange = (delta: number) => {
    setQuantity((prev) => {
      const next = prev + delta;
      if (next < 1) return 1;
      if (next > maxUnits) return Math.max(1, maxUnits);
      return next;
    });
  };

  const handleSelectVariant = (i: number) => {
    setSelectedVariant(i);
    // Jumlah dijepit ke stok pcs varian baru (Hemat makan 2 pcs/paket).
    setQuantity((prev) =>
      Math.min(prev, Math.max(1, variantMaxUnits(product.stock, variants[i]))),
    );
  };

  const handleAdd = () => {
    onAddToCart(product, quantity, undefined, selectedVariantLabel);
    // ITEM 1: tamu diarahkan ke login oleh onAddToCart (App.tsx) — jangan
    // tampilkan animasi "Berhasil Ditambah!" bila tidak ada yang ditambah.
    if (!currentUser) return;
    setAddedAnimation(true);
    setTimeout(() => setAddedAnimation(false), 1500);
  };

  const handleBuy = () => {
    onDirectBuy(product, quantity, selectedVariantLabel);
    onClose();
  };

  // SPA ini tidak punya URL per produk (tidak ada rute /produk/:id), jadi
  // tautan produknya adalah URL halaman katalog tempat produk ini tampil
  // (mis. /belanja) — tautan nyata yang bisa dibuka, bukan deep link palsu.
  const handleShare = async () => {
    if (shareTimer.current) window.clearTimeout(shareTimer.current);
    try {
      const result = await shareProductLink(
        window.location.href,
        product.name,
      );
      if (result === 'cancelled') return; // pengguna menutup lembar berbagi
      setShareStatus(result);
      shareTimer.current = window.setTimeout(
        () => setShareStatus('idle'),
        2500,
      );
    } catch {
      setShareStatus('error');
      shareTimer.current = window.setTimeout(
        () => setShareStatus('idle'),
        3000,
      );
    }
  };

  const totalPrice = unitPrice * quantity;
  const totalPcs = pcsPerUnit * quantity;

  // "Sering dibeli bareng" (pola cross-sell Alfagift "Don't Miss This"):
  // produk se-kategori yang masih ada stoknya, paling laris dulu.
  const related = products
    .filter((rel) => rel.id !== product.id && rel.category === product.category && rel.stock > 0)
    .sort((a, b) => b.salesCount - a.salesCount)
    .slice(0, 4);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div
        className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200 my-auto max-h-[92vh] flex flex-col"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70 shrink-0">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="shrink-0 whitespace-nowrap text-xs font-bold text-emerald-800 bg-emerald-100/70 px-2.5 py-0.5 rounded-full">
              Detail Produk ZETA
            </span>
            <span className="truncate text-xs text-slate-500 font-medium">
              Kategori: {product.category}
            </span>
          </div>

          <button
            onClick={onClose}
            className="w-11 h-11 shrink-0 flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
            aria-label="Tutup Detail Produk"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            {/* Left Column: Product Image Gallery */}
            <div className="md:col-span-5 space-y-4">
              <div className="relative rounded-2xl overflow-hidden bg-slate-50 aspect-square border border-slate-200 shadow-inner group flex items-center justify-center p-3">
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain max-h-full max-w-full transition-transform duration-300 group-hover:scale-105"
                />

                {product.discountPercent && (
                  <div className="absolute top-3 left-3 bg-[var(--brand)] text-white font-black text-xs px-2.5 py-1 rounded-lg shadow-sm">
                    DISKON {product.discountPercent}%
                  </div>
                )}

                {product.isOfficialStore && (
                  <div className="absolute bottom-3 left-3 flex items-center gap-1.5 z-10">
                    <div className="bg-[var(--brand)] text-white font-black text-xs px-2 py-0.5 rounded shadow-sm">
                      ZETA Mall
                    </div>
                    <div className="bg-[var(--brand)] text-white font-bold text-xs px-2 py-0.5 rounded flex items-center gap-1 shadow-sm">
                      <ShieldCheck className="w-3 h-3" />
                      <span>Official Store</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons: Wishlist & Share */}
              <div className="flex items-center justify-between text-xs text-slate-600 px-1">
                <button
                  onClick={() => onToggleFavorite(product.id)}
                  className={`flex min-h-11 items-center gap-1.5 px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                    isWishlisted
                      ? 'border-orange-300 bg-orange-50 text-[var(--brand)] font-semibold'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-[var(--brand)]' : ''}`} />
                  <span>{isWishlisted ? 'Tersimpan di Favorit' : 'Tambah Favorit'}</span>
                </button>

                <button
                  onClick={handleShare}
                  aria-label="Bagikan produk"
                  className="flex min-h-11 items-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-slate-500" />
                  <span>
                    {shareStatus === 'copied'
                      ? 'Link Tersalin!'
                      : shareStatus === 'shared'
                        ? 'Dibagikan!'
                        : shareStatus === 'error'
                          ? 'Gagal membagikan'
                          : 'Bagikan Produk'}
                  </span>
                </button>
              </div>

              {/* Pembayaran */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-xs">
                  <Lock className="w-4 h-4 text-[var(--brand)] shrink-0" />
                  <span>Pembayaran</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Dana yang sudah dibayar ditahan sampai pembeli konfirmasi terima.
                </p>
              </div>
            </div>

            {/* Right Column: Pricing, Seller & Buy Actions */}
            <div className="md:col-span-7 flex flex-col justify-between space-y-6">
              <div>
                {/* Seller & Origin info */}
                <div className="flex items-center justify-between gap-2 pb-2">
                  <div className="flex items-center gap-2">
                    <button
                      className="font-bold text-xs text-slate-900 underline decoration-slate-300 underline-offset-2 hover:text-[var(--brand)]"
                      onClick={() => onOpenStore(product.sellerId)}
                      title={`Lihat toko ${product.sellerName}`}
                    >
                      {product.sellerName}
                    </button>
                    {product.isOfficialStore && (
                      <span className="text-xs bg-emerald-100 text-[var(--brand)] font-bold px-2 py-0.2 rounded-full">
                        Official Store
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{product.city || 'Jakarta Pusat'}</span>
                  </div>
                </div>

                {/* Title */}
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
                  {product.name}
                </h3>

                {/* Rating & Sales stats — angka hanya dari ulasan nyata; tanpa
                    ulasan, tampilkan "Belum ada ulasan" tanpa rating/terjual. */}
                <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-600">
                  {ratingAgg.count > 0 ? (
                    <>
                      <div className="flex items-center gap-1">
                        <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                        <span className="font-extrabold text-slate-900">{ratingAgg.avg!.toFixed(1)}</span>
                        <span className="text-slate-400">
                          ({ratingAgg.count} ulasan)
                        </span>
                      </div>
                      <span className="text-slate-300">·</span>
                      <span className="font-semibold text-slate-800">{product.salesCount} terjual</span>
                      <span className="text-slate-300">·</span>
                    </>
                  ) : (
                    <>
                      <span className="text-slate-500">Belum ada ulasan</span>
                      <span className="text-slate-300">·</span>
                    </>
                  )}
                  <span className="text-[var(--brand)] font-semibold flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    <span>Stok Siap Kirim</span>
                  </span>
                </div>

                {/* Big Price Box (ZETA Style) — harga mengikuti varian yang dipilih. */}
                <div className="p-4 bg-orange-50/50 border border-orange-100 rounded-xl my-4">
                  <div className="flex items-baseline gap-3">
                    <span className="text-2xl sm:text-3xl font-bold text-[var(--brand)] tabular-nums">
                      {formatRupiah(unitPrice)}
                    </span>
                    {selectedVariantLabel === 'Paket Hemat (2x)' ? (
                      <span className="text-sm text-slate-400 line-through tabular-nums">
                        {formatRupiah(product.price * 2)}
                      </span>
                    ) : (
                      product.originalPrice && (
                        <span className="text-sm text-slate-400 line-through tabular-nums">
                          {formatRupiah(product.originalPrice)}
                        </span>
                      )
                    )}
                    <span className="text-xs text-slate-500">/ paket</span>
                  </div>

                  {selectedVariantLabel === 'Paket Hemat (2x)' && (
                    <p className="mt-1 text-xs font-semibold text-emerald-700">
                      Hemat 10% · hemat {formatRupiah(savingPerUnit)} / paket · 1 paket = 2 pcs
                    </p>
                  )}
                  {selectedVariantLabel === 'Gift Box Spesial' && (
                    <p className="mt-1 text-xs font-semibold text-slate-600">
                      Termasuk biaya gift box Rp15.000 / paket
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    {product.freeShipping && (
                      <span className="inline-flex items-center gap-1 bg-emerald-50 text-[var(--brand)] text-xs font-bold px-2 py-0.5 rounded border border-emerald-200">
                        <Truck className="w-3.5 h-3.5" />
                        <span>Bebas Ongkir ke Seluruh Indonesia</span>
                      </span>
                    )}
                    {showCashbackTag(product) && (
                      <span className="z-save-tag">
                        {product.cashbackTag}
                      </span>
                    )}
                  </div>
                </div>

                {/* Info pengiriman (v2.6.24): tarif + ETA + aturan gratis ongkir
                    per toko — angka yang sama dengan yang dipakai keranjang. */}
                <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                  <div className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5" /> Pengiriman
                  </div>
                  <div className="space-y-1 text-sm text-slate-700">
                    <div className="flex items-center justify-between gap-2"><span>Reguler (2-3 hari)</span><strong className="tabular-nums">{formatRupiah(SHIPPING_FEES.reguler)}</strong></div>
                    <div className="flex items-center justify-between gap-2"><span>ZETA Instant (1-2 jam)</span><strong className="tabular-nums">{formatRupiah(SHIPPING_FEES.instant)}</strong></div>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Gratis ongkir min. belanja {formatRupiah(FREE_SHIPPING_MIN)} per toko — Reguler jadi gratis, Instant jadi {formatRupiah(SHIPPING_FEES.instant - FREE_SHIPPING_DISCOUNT)}.</p>
                </div>

                {/* Variant Selection */}
                <div>
                  <span className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    Pilihan Paket / Varian:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {variants.map((v, i) => (
                      <button
                        key={v}
                        onClick={() => handleSelectVariant(i)}
                        className={`min-h-11 px-3 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                          selectedVariant === i
                            ? 'bg-[var(--brand)] text-white shadow-xs'
                            : 'bg-white border border-slate-200 text-slate-700 hover:border-[var(--brand)]'
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quantity Controls */}
                <div className="mt-4 flex items-center gap-4">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Jumlah:
                  </span>
                  <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white">
                    <button
                      onClick={() => handleQtyChange(-1)}
                      disabled={quantity <= 1}
                      className="w-11 h-11 flex items-center justify-center hover:bg-slate-100 text-slate-600 disabled:opacity-40 transition-colors"
                      aria-label="Kurangi Jumlah"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3 text-xs font-bold font-mono tabular-nums text-slate-900">
                      {quantity}
                    </span>
                    <button
                      onClick={() => handleQtyChange(1)}
                      disabled={quantity >= maxUnits}
                      className="w-11 h-11 flex items-center justify-center hover:bg-slate-100 text-slate-600 disabled:opacity-40 transition-colors"
                      aria-label="Tambah Jumlah"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="text-xs text-slate-500">
                    Sisa stok: <span className="font-bold text-slate-800">{product.stock} pcs</span>
                    {pcsPerUnit > 1 && (
                      <span> · maks. {maxUnits} paket {selectedVariantLabel}</span>
                    )}
                  </span>
                </div>

                {/* Total subtotal */}
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-slate-500">Subtotal:</span>
                    <span className="text-lg font-black text-slate-900 font-mono tabular-nums">
                      {formatRupiah(totalPrice)}
                    </span>
                  </div>
                  <p className="text-right text-xs text-slate-500 mt-0.5">
                    {quantity} paket {selectedVariantLabel} = {totalPcs} pcs · {formatRupiah(unitPrice)} / paket
                  </p>
                </div>

                {!canBuyVariant && (
                  <p className="mt-3 text-xs font-semibold text-red-600">
                    Stok tidak cukup untuk {selectedVariantLabel} (butuh {pcsPerUnit} pcs per paket).
                  </p>
                )}
              </div>

              {/* Direct Buy & Add to Cart Action Buttons */}
              <div className="space-y-3 pt-2">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={handleAdd}
                    disabled={!canBuyVariant}
                    className={`min-h-11 py-3 px-4 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      addedAnimation
                        ? 'bg-[var(--brand)] text-white'
                        : 'bg-emerald-50 text-[var(--brand)] border-2 border-[var(--brand)] hover:bg-emerald-100'
                    }`}
                  >
                    {addedAnimation ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Berhasil Ditambah!</span>
                      </>
                    ) : (
                      <>
                        <ShoppingCart className="w-4 h-4" />
                        <span>+ Keranjang</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={handleBuy}
                    disabled={!canBuyVariant}
                    className="min-h-11 py-3 px-4 rounded-xl font-black text-xs bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <span>Beli Sekarang</span>
                  </button>
                </div>
              </div>

              {/* Sering dibeli bareng — rekomendasi se-kategori, tambah langsung ke keranjang. */}
              {related.length > 0 && (
                <div className="pt-4 border-t border-slate-100">
                  <p className="text-xs font-bold text-slate-900 mb-2">Sering dibeli bareng</p>
                  <ul className="space-y-2">
                    {related.map((rel) => (
                      <li key={rel.id} className="flex items-center gap-3">
                        <button
                          className="flex-1 min-w-0 flex items-center gap-3 text-left"
                          onClick={() => onAddToCart(rel, 1)}
                          aria-label={`Tambah ${rel.name} ke keranjang`}
                        >
                          <span className="w-10 h-10 shrink-0 rounded-lg bg-slate-50 border border-slate-200 overflow-hidden flex items-center justify-center">
                            {rel.imageUrl ? (
                              <img src={rel.imageUrl} alt="" className="w-full h-full object-cover" loading="lazy" />
                            ) : (
                              <ShoppingCart className="w-4 h-4 text-slate-400" />
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-semibold text-slate-900">{rel.name}</span>
                            <span className="block text-xs font-bold text-[var(--brand)] tabular-nums">{formatRupiah(rel.price)}</span>
                          </span>
                        </button>
                        <button
                          onClick={() => { onAddToCart(rel, 1); if (currentUser) setAddedRelated(rel.id); }}
                          className="shrink-0 min-h-11 px-3 py-2 rounded-lg bg-[var(--brand)] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                          aria-label={`Tambah ${rel.name} ke keranjang`}
                        >
                          {addedRelated === rel.id ? <><Check className="w-3.5 h-3.5" /> Ditambahkan</> : <><Plus className="w-3.5 h-3.5" /> Tambah</>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Tabs: Description, Reviews, Kebijakan */}
          <div className="mt-8 pt-6 border-t border-slate-200">
            <div className="flex items-center gap-4 border-b border-slate-200 mb-4">
              <button
                onClick={() => setActiveTab('desc')}
                className={`min-h-11 px-1 pb-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'desc'
                    ? 'border-[var(--brand)] text-[var(--brand)]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Spesifikasi & Deskripsi
              </button>
              <button
                onClick={() => setActiveTab('reviews')}
                className={`min-h-11 px-1 pb-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'reviews'
                    ? 'border-[var(--brand)] text-[var(--brand)]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Ulasan Pembeli{reviews.length ? ` (${reviews.length})` : ''}
              </button>
              <button
                onClick={() => setActiveTab('policy')}
                className={`min-h-11 px-1 pb-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'policy'
                    ? 'border-[var(--brand)] text-[var(--brand)]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Kebijakan
              </button>
            </div>

            {activeTab === 'desc' && (
              <div className="text-xs text-slate-600 space-y-3 leading-relaxed">
                <p>{product.description}</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <div>
                    <span className="text-slate-400 block text-xs">Kondisi</span>
                    <span className="font-semibold text-slate-800">100% Baru & Segel</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs">Min. Pemesanan</span>
                    <span className="font-semibold text-slate-800">1 Buah</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs">Etalase Toko</span>
                    <span className="font-semibold text-slate-800">{product.category}</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'reviews' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-400">
                  Ulasan dari pesanan selesai yang terlihat oleh akun Anda
                  {ratingAgg.count > 0 ? ` · rata-rata ${ratingAgg.avg!.toFixed(1)} dari ${ratingAgg.count} ulasan` : ''}.
                </p>
                {reviews.length === 0 && (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs text-slate-500">
                    Belum ada ulasan untuk produk ini. Ulasan muncul setelah pembeli menyelesaikan pesanan dan memberi rating.
                  </div>
                )}
                {reviews.map((r) => (
                  <div key={r.orderId} className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-slate-900">{r.customerName}</span>
                      <span className="text-slate-400 text-xs">
                        {new Date(r.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-amber-400 mb-1">
                      {[...Array(5)].map((_, k) => (
                        <Star key={k} className={`w-3 h-3 ${k < r.rating ? 'fill-amber-400' : 'text-slate-300'}`} />
                      ))}
                      <span className="text-slate-500 ml-1">{r.rating}.0</span>
                    </div>
                    {r.comment ? <p className="text-slate-600">{r.comment}</p> : null}
                    {r.reply && (
                      <div className="mt-2 p-2 bg-emerald-50 border border-emerald-100 rounded-lg">
                        <span className="font-bold text-emerald-900">Balasan penjual ({r.reply.by}): </span>
                        <span className="text-emerald-800">{r.reply.text}</span>
                      </div>
                    )}
                    {canReply && !r.reply && (
                      <form
                        className="mt-2 flex items-center gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const text = (replyText[r.orderId] || '').trim();
                          if (!text) return;
                          onReplyReview(r.orderId, text);
                          setReplyText((old) => ({ ...old, [r.orderId]: '' }));
                        }}
                      >
                        <input
                          aria-label="Balas ulasan"
                          className="flex-1 px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                          placeholder="Balas ulasan ini…"
                          value={replyText[r.orderId] || ''}
                          maxLength={500}
                          onChange={(e) => setReplyText((old) => ({ ...old, [r.orderId]: e.target.value }))}
                        />
                        <button className="min-h-11 px-3 py-2.5 bg-[var(--brand)] text-white font-bold text-xs rounded-lg">Balas</button>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'policy' && (
              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs space-y-2">
                <div className="flex items-center gap-2 text-emerald-900 font-bold">
                  <Award className="w-4 h-4 text-emerald-700" />
                  <span>Yang Perlu Diketahui</span>
                </div>
                <ul className="list-disc list-inside space-y-1 text-emerald-800/90 leading-relaxed">
                  <li>Dana pesanan yang sudah dibayar ditahan sampai pembeli konfirmasi terima, lalu diteruskan ke penjual.</li>
                  <li>Retur yang disetujui penjual dikembalikan ke saldo ZetaPay.</li>
                  <li>Penjual dan kurir siap melayani pesanan Anda.</li>
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
