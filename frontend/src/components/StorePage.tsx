import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Heart, MapPin, MessageCircle, Package, Plus, Minus, Check, ShieldCheck, Star, Store as StoreIcon, Truck } from "lucide-react";
import type { MarketProduct, MenuItem, UnifiedOrder, UserProfile } from "../types";
import { formatRupiah } from "../utils/pricing";
import { FREE_SHIPPING_MIN, SHIPPING_FEES, bundleContents, bundleOriginalPrice, makeBundleCartProduct, storeBundles } from "../utils/cart";
import { serverState } from "../utils/server";
import { restaurantRating, restaurantReviews, storeProducts, storeRating } from "../utils/reviews";
import { ProductDetailModal } from "./modals/ProductDetailModal";
import { showCashbackTag } from "../utils/productTags";
import "../ratings.css";

interface Props {
  sellerId: string;
  products: MarketProduct[];
  orders: UnifiedOrder[];
  accounts: UserProfile[];
  currentUser: UserProfile | null;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onReplyReview: (orderId: string, text: string) => void;
  onAddToCart: (p: MarketProduct, quantity?: number, flashSaleId?: string, variant?: string) => void;
  onDirectBuy: (p: MarketProduct, quantity: number, variant?: string) => void;
  onClose: () => void;
  onOpenLogin: () => void;
  /** Mode resto: bila diisi, halaman ini menampilkan resto food (rating + ulasan nyata + menu), bukan toko market. */
  restaurantId?: string;
  menuItems?: MenuItem[];
  /** Jumlah per produk di keranjang (tanpa item flash sale) — untuk stepper di kartu. */
  cartQuantities?: Record<string, number>;
  onUpdateCartQuantity?: (productId: string, quantity: number) => void;
}

/** Halaman toko: profil, rating nyata dari ulasan produknya, etalase, chat toko. */
export function StorePage(p: Props) {
  // Semua hooks di ATAS early return cabang resto (Rules of Hooks):
  // restaurantId bisa berubah antar render (resto -> toko), jadi urutan
  // hooks harus tetap sama di semua render. Cabang resto tidak memakai
  // nilai hooks ini — diabaikan di sana.
  const [selected, setSelected] = useState<MarketProduct | null>(null);
  const [addedId, setAddedId] = useState('');
  // Sama seperti katalog Belanja: "Ditambahkan" hanya umpan balik sesaat.
  // Begitu qty produk kembali 0, tombol harus kembali "+ Keranjang".
  useEffect(()=>{ if(addedId && (p.cartQuantities?.[addedId]||0)===0) setAddedId(''); },[p.cartQuantities,addedId]);
  const [storeCategory, setStoreCategory] = useState('Semua');
  // Paket bundling (v2.6.24, audit 19 Nov 2026 §1): dibaca dari koleksi
  // zeta-bundles-v1 di snapshot bootstrap — aturan baca server mengizinkan
  // pembeli — lalu disaring ke toko ini + yang aktif saja.
  const [bundleTick, setBundleTick] = useState(0);
  useEffect(() => {
    const sync = () => setBundleTick((v) => v + 1);
    window.addEventListener("zeta-server-data", sync);
    return () => window.removeEventListener("zeta-server-data", sync);
  }, []);
  const bundles = useMemo(
    () => storeBundles(serverState().data["zeta-bundles-v1"], p.sellerId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.sellerId, bundleTick],
  );

  // Mode resto (food): rating + ulasan nyata resto dan daftar menunya.
  // Pemesanan tetap lewat FoodService; halaman ini hanya menampilkan.
  if (p.restaurantId) {
    const menu = (p.menuItems || []).filter((m) => m.restaurantId === p.restaurantId);
    const rRating = restaurantRating(p.orders, p.restaurantId);
    const rReviews = restaurantReviews(p.orders, p.restaurantId);
    const name = menu[0]?.restaurantName || "Resto Zeta";
    return (
      <section className="z-container" aria-labelledby="store-title">
        <button className="z-text-button" onClick={p.onClose}>
          <ArrowLeft size={16} /> Kembali ke menu makanan
        </button>
        <div className="z-store-head">
          <span className="z-store-avatar" aria-hidden="true"><StoreIcon size={26} /></span>
          <div className="z-store-copy">
            <h1 id="store-title">{name}</h1>
            <p className="z-store-meta">
              {rRating.count > 0 ? (
                <>
                  <Star size={13} /> {rRating.avg!.toFixed(1)} · {rRating.count} ulasan · {menu.length} menu
                </>
              ) : (
                <>Belum ada ulasan · {menu.length} menu</>
              )}
            </p>
          </div>
        </div>
        {rReviews.length > 0 ? (
          <div className="rating-reviews-block">
            <h2>Ulasan pembeli</h2>
            <ul className="rating-reviews">
              {rReviews.map((r) => (
                <li key={r.orderId} className="rating-review">
                  <p>
                    <strong>{r.customerName}</strong> · {r.rating}/5
                  </p>
                  {r.comment ? <p>{r.comment}</p> : null}
                  {r.reply && <p className="rating-reply">Balasan resto: {r.reply.text}</p>}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="rating-empty">Belum ada ulasan untuk resto ini.</p>
        )}
        {menu.length === 0 ? (
          <div className="z-empty">
            <Package size={35} />
            <h3>Resto ini belum punya menu.</h3>
          </div>
        ) : (
          <div className="z-product-grid">
            {menu.map((m) => (
              <article className="z-product" key={m.id}>
                <div className="z-product-info">
                  <h3 className="z-product-title">{m.name}</h3>
                  <p className="rating-menu-desc">{m.description}</p>
                  <div className="z-price"><strong>{formatRupiah(m.price)}</strong></div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    );
  }
  const items = storeProducts(p.products, p.sellerId);
  const storeCategories = ['Semua', ...new Set(items.map((x) => x.category))];
  const shownItems = storeCategory === 'Semua' ? items : items.filter((x) => x.category === storeCategory);
  const rating = storeRating(p.orders, p.products, p.sellerId);
  const merchant = p.accounts.find((a) => a.storeId === p.sellerId);
  const name = items[0]?.sellerName || merchant?.storeName || merchant?.name || "Toko Zeta";
  const city = items[0]?.city || "Jakarta";
  const isOfficial = items.some((x) => x.isOfficialStore);
  const sold = items.reduce((n, x) => n + x.salesCount, 0);
  const chat = () => {
    if (!p.currentUser) { p.onOpenLogin(); return; }
    if (!merchant) return;
    window.dispatchEvent(new CustomEvent("zeta-open-chat", { detail: { userId: merchant.id } }));
  };
  return (
    <section className="z-container" aria-labelledby="store-title">
      <button className="z-text-button" onClick={p.onClose}>
        <ArrowLeft size={16} /> Kembali ke katalog
      </button>
      <div className="z-store-head">
        <span className="z-store-avatar" aria-hidden="true"><StoreIcon size={26} /></span>
        <div className="z-store-copy">
          <h1 id="store-title">{name}</h1>
          <p>
            <MapPin size={14} /> {city}
            {merchant?.createdAt ? ` · Bergabung ${merchant.createdAt}` : ""}
          </p>
          <p className="z-store-meta">
            {rating.count > 0 ? (
              <>
                <Star size={13} /> {rating.avg!.toFixed(1)} · {rating.count} ulasan · {items.length} produk
                <span> · {sold.toLocaleString("id-ID")} terjual</span>
              </>
            ) : (
              <>Belum ada ulasan · {items.length} produk</>
            )}
          </p>
        </div>
        <div className="z-store-actions">
          {isOfficial && (
            <span className="z-store-badge"><ShieldCheck size={15} /> Official Store</span>
          )}
          <button className="z-button" onClick={chat}>
            <MessageCircle size={17} /> Chat toko
          </button>
        </div>
      </div>
      {bundles.length > 0 && (
        <section aria-labelledby="bundle-title" style={{ marginBottom: "2rem" }}>
          <div className="z-section-heading">
            <h2 id="bundle-title">Paket Bundling</h2>
            <span className="z-store-meta">Dibuat toko · beli sekali, hemat langsung</span>
          </div>
          <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginBottom: "1rem", maxWidth: "60ch" }}>
            Paket hemat dari {name}. Harga paket sudah termasuk semua item di bawah — tidak perlu menambahkan satu per satu.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: "1rem" }}>
            {bundles.map((bundle) => {
              const contents = bundleContents(bundle, items);
              const original = bundleOriginalPrice(bundle, items);
              const savings = original > bundle.bundlePrice ? original - bundle.bundlePrice : 0;
              // Satu baris keranjang kind 'bundle' (produk sintetis id
              // "bundle:<bundleId>", harga bundlePrice) — pola tambah ke
              // keranjang + stepper sama seperti kartu produk.
              const bundleProduct = makeBundleCartProduct(bundle, name, items, city);
              const inCartQty = p.cartQuantities?.[bundleProduct.id] || 0;
              const freeShip = bundle.bundlePrice >= FREE_SHIPPING_MIN;
              return (
                <article
                  key={bundle.id}
                  style={{ background: "var(--surface)", border: "1px solid var(--line)", borderTop: "4px solid var(--brand)", borderRadius: "var(--radius-panel)", padding: "1.25rem", display: "flex", flexDirection: "column" }}
                >
                  <span className="z-save-tag" style={{ alignSelf: "flex-start", marginBottom: "0.7rem" }}>Paket Bundling</span>
                  <h3 style={{ fontSize: "1.1rem", lineHeight: 1.3 }}>{bundle.name}</h3>
                  {bundle.description ? (
                    <p style={{ fontSize: "0.82rem", color: "var(--muted)", marginTop: "0.15rem" }}>{bundle.description}</p>
                  ) : null}
                  <ul style={{ listStyle: "none", borderTop: "1px dashed var(--line)", borderBottom: "1px dashed var(--line)", padding: "0.6rem 0", margin: "0.8rem 0 0.9rem" }}>
                    {contents.map((c) => (
                      <li key={c.productId} style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", fontSize: "0.85rem", padding: "0.22rem 0" }}>
                        <span>{c.name}</span>
                        <span style={{ color: "var(--muted)", whiteSpace: "nowrap" }}>× {c.quantity}{c.price > 0 ? ` · ${formatRupiah(c.price)}` : ""}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="z-price" style={{ marginBottom: "0.25rem" }}>
                    <strong>{formatRupiah(bundle.bundlePrice)}</strong>
                    {savings > 0 && <del>{formatRupiah(original)}</del>}
                    {savings > 0 && <span className="z-save-tag">Hemat {formatRupiah(savings)}</span>}
                  </div>
                  <div className="z-ship-info" style={{ marginBottom: "1rem" }}>
                    <Truck size={12} />
                    <span>Ongkir Reguler 2-3 hari</span>
                    {freeShip ? (
                      <span className="z-ship-free">Gratis ongkir min. belanja {formatRupiah(FREE_SHIPPING_MIN)}/toko</span>
                    ) : (
                      <span>Ongkir mulai {formatRupiah(SHIPPING_FEES.reguler)}</span>
                    )}
                  </div>
                  <div style={{ marginTop: "auto" }}>
                    {inCartQty > 0 && p.onUpdateCartQuantity ? (
                      <span className="z-qty-stepper">
                        <button aria-label={`Kurangi jumlah ${bundle.name} di keranjang`} onClick={() => p.onUpdateCartQuantity!(bundleProduct.id, inCartQty - 1)}><Minus size={15} /></button>
                        <span aria-live="polite">{inCartQty}</span>
                        <button disabled={inCartQty >= bundleProduct.stock} aria-label={`Tambah jumlah ${bundle.name} di keranjang`} onClick={() => p.onUpdateCartQuantity!(bundleProduct.id, inCartQty + 1)}><Plus size={15} /></button>
                      </span>
                    ) : (
                      <button className="z-button" style={{ width: "100%" }} aria-label={`Beli paket ${bundle.name}`} onClick={() => { p.onAddToCart(bundleProduct); setAddedId(bundleProduct.id); }}>
                        {addedId === bundleProduct.id ? <><Check size={16} /> Ditambahkan</> : "Beli paket"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
      {items.length === 0 ? (
        <div className="z-empty">
          <Package size={35} />
          <h3>Toko ini belum punya produk.</h3>
        </div>
      ) : (
        <>
        {storeCategories.length > 2 && (
          <div className="z-category-tabs" aria-label="Kategori etalase toko" style={{ marginBottom: 'var(--s4)' }}>
            {storeCategories.map((c) => (
              <button key={c} aria-pressed={c === storeCategory} onClick={() => setStoreCategory(c)}>
                {c} <span className="z-chip-count">{c === 'Semua' ? items.length : items.filter((x) => x.category === c).length}</span>
              </button>
            ))}
          </div>
        )}
        <div className="z-product-grid">
          {shownItems.map((prod) => (
            <article className="z-product" key={prod.id}>
              <div className="z-product-media">
                <button className="z-product-image" aria-label={`Lihat ${prod.name}`} onClick={() => setSelected(prod)}>
                  {prod.imageUrl ? <img src={prod.imageUrl} width="360" height="360" loading="lazy" alt={prod.name} /> : <Package size={48} />}
                </button>
                {prod.discountPercent && <span className="z-discount">−{prod.discountPercent}%</span>}
                <button
                  className="z-favorite"
                  style={{ width: 44, height: 44 }}
                  aria-label={`${p.favorites.includes(prod.id) ? "Hapus" : "Simpan"} ${prod.name} ${p.favorites.includes(prod.id) ? "dari" : "ke"} favorit`}
                  aria-pressed={p.favorites.includes(prod.id)}
                  onClick={() => p.onToggleFavorite(prod.id)}
                >
                  <Heart size={17} fill={p.favorites.includes(prod.id) ? "currentColor" : "none"} />
                </button>
              </div>
              <div className="z-product-info">
                <button className="z-product-title" onClick={() => setSelected(prod)}>{prod.name}</button>
                <div className="z-price"><strong>{formatRupiah(prod.price)}</strong>{prod.originalPrice && <del>{formatRupiah(prod.originalPrice)}</del>}</div>
                {(prod.originalPrice && prod.originalPrice > prod.price) || prod.freeShipping || showCashbackTag(prod) ? (
                  <div className="z-card-tags">
                    {prod.originalPrice && prod.originalPrice > prod.price && <span className="z-save-tag">Hemat {formatRupiah(prod.originalPrice - prod.price)}</span>}
                    {prod.freeShipping && <span className="z-ship-tag"><Truck size={12} /> Gratis ongkir</span>}
                    {showCashbackTag(prod) && <span className="z-save-tag">{prod.cashbackTag}</span>}
                  </div>
                ) : null}
                <div className="z-ship-info"><Truck size={12} /><span>Ongkir mulai {formatRupiah(SHIPPING_FEES.reguler)} • Reguler 2-3 hari</span><span className="z-ship-free">Gratis ongkir min. belanja {formatRupiah(FREE_SHIPPING_MIN)}/toko</span></div>
                <div className="z-product-bottom">
                  <span>{prod.city}</span>
                  {(p.cartQuantities?.[prod.id] || 0) > 0 && p.onUpdateCartQuantity ? (
                    <span className="z-qty-stepper">
                      <button aria-label={`Kurangi jumlah ${prod.name} di keranjang`} onClick={() => p.onUpdateCartQuantity!(prod.id, (p.cartQuantities![prod.id] || 0) - 1)}><Minus size={15} /></button>
                      <span aria-live="polite">{p.cartQuantities![prod.id]}</span>
                      <button disabled={p.cartQuantities![prod.id] >= prod.stock} aria-label={`Tambah jumlah ${prod.name} di keranjang`} onClick={() => p.onUpdateCartQuantity!(prod.id, (p.cartQuantities![prod.id] || 0) + 1)}><Plus size={15} /></button>
                    </span>
                  ) : (
                    <button disabled={prod.stock === 0} aria-label={`Tambah ${prod.name} ke keranjang`} className="z-add-text" onClick={() => { p.onAddToCart(prod); setAddedId(prod.id); }}>
                      {addedId === prod.id ? <><Check size={16} /> Ditambahkan</> : <><Plus size={16} /> Keranjang</>}
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
        </>
      )}
      <ProductDetailModal
        key={selected?.id || "empty"}
        product={selected}
        isOpen={!!selected}
        onClose={() => setSelected(null)}
        onAddToCart={p.onAddToCart}
        onDirectBuy={(prod, q, v) => { setSelected(null); p.onDirectBuy(prod, q, v); }}
        orders={p.orders}
        favorites={p.favorites}
        onToggleFavorite={p.onToggleFavorite}
        onOpenStore={() => setSelected(null)}
        currentUser={p.currentUser}
        onReplyReview={p.onReplyReview}
        products={p.products}
      />
    </section>
  );
}
