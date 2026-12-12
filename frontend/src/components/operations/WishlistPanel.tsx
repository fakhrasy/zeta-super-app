import React, { useState } from "react";
import { MarketProduct, UnifiedOrder, UserProfile } from "../../types";
import { produkWishlist } from "../../utils/operations";
import { formatRupiah as rp } from "../../utils/pricing";
import { ProductDetailModal } from "../modals/ProductDetailModal";

export interface WishlistPanelProps {
  user: UserProfile;
  products: MarketProduct[];
  orders: UnifiedOrder[];
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onAddToCart: (product: MarketProduct, quantity?: number) => void;
  onDirectBuy: (product: MarketProduct, quantity: number, variant?: string) => void;
  onOpenStore: (sellerId: string) => void;
  onReplyReview: (orderId: string, text: string) => void;
  setNotice: (s: string) => void;
}

/**
 * FIX 7 (8 Des 2026): halaman wishlist khusus pembeli — sebelumnya
 * wishlist hanya toggle hati + filter di katalog, tanpa halaman yang
 * menampilkan daftarnya. Item diklik membuka detail produk yang benar
 * (ProductDetailModal yang sama dengan katalog).
 */
export function WishlistPanel(p: WishlistPanelProps) {
  const items = produkWishlist(p.products, p.favorites);
  const [selected, setSelected] = useState<MarketProduct | null>(null);
  return (
    <div>
      <div className="ops-toolbar ops-content-head">
        <h2>Wishlist saya</h2>
        <p className="text-sm text-slate-500">{items.length} produk disimpan</p>
      </div>
      {items.length === 0 ? (
        <p className="ops-empty">
          Belum ada produk di wishlist. Ketuk ikon hati di katalog untuk
          menyimpan produk di sini.
        </p>
      ) : (
        items.map((prod) => (
          <article className="ops-card" key={prod.id}>
            <button
              type="button"
              onClick={() => setSelected(prod)}
              className="flex w-full gap-3 text-left"
            >
              {prod.imageUrl ? (
                <img src={prod.imageUrl} alt={prod.name} className="h-20 w-20 shrink-0 rounded-lg object-cover" />
              ) : null}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{prod.name}</span>
                <span className="block text-sm text-slate-500">{prod.sellerName} · {prod.category}</span>
                <span className="block font-semibold">{rp(prod.price)}</span>
                <span className="block text-xs text-slate-500">{prod.stock > 0 ? `Stok ${prod.stock}` : "Stok habis"}</span>
              </span>
            </button>
            <div className="ops-actions [&>button]:min-h-[44px]">
              <button
                disabled={prod.stock <= 0}
                onClick={() => {
                  p.onAddToCart(prod, 1);
                  p.setNotice(`${prod.name} masuk keranjang.`);
                }}
              >
                + Keranjang
              </button>
              <button
                className="ops-ghost-danger"
                onClick={() => {
                  p.onToggleFavorite(prod.id);
                  p.setNotice(`${prod.name} dihapus dari wishlist.`);
                }}
              >
                Hapus dari wishlist
              </button>
            </div>
          </article>
        ))
      )}
      <ProductDetailModal
        key={selected?.id || "empty"}
        product={selected}
        isOpen={!!selected}
        onClose={() => setSelected(null)}
        onAddToCart={(prod, qty) => p.onAddToCart(prod, qty)}
        onDirectBuy={(prod, qty, v) => { setSelected(null); p.onDirectBuy(prod, qty, v); }}
        orders={p.orders}
        favorites={p.favorites}
        onToggleFavorite={p.onToggleFavorite}
        onOpenStore={(sellerId) => { setSelected(null); p.onOpenStore(sellerId); }}
        currentUser={p.user}
        onReplyReview={p.onReplyReview}
        products={p.products}
      />
    </div>
  );
}
