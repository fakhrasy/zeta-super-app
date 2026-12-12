import { useState } from "react";
import { useSaved } from "../utils/operations";
import { FoodCartItem, addFoodItem } from "../utils/foodCart";
import { addCartProduct, updateCartQuantity, isBundleCartItem } from "../utils/cart";
import {
  cartLineKey,
  lineKeyMatches,
  normalizeVariant,
  variantMaxUnits,
} from "../utils/variants";
import type { CartItem, MarketProduct, MenuItem, UserProfile } from "../types";

export function useCartState(opts: {
  currentUser: UserProfile | null;
  menuItems: MenuItem[];
  setIsCartOpen: (open: boolean) => void;
}) {
  const { currentUser, menuItems, setIsCartOpen } = opts;
  const [carts, setCarts] = useSaved<Record<string, CartItem[]>>(
    "zeta-carts-v2",
    {},
  );
  const [foodCarts, setFoodCarts] = useSaved<Record<string, FoodCartItem[]>>(
    "zeta-food-carts-v1",
    {},
  );
  const [cartTab, setCartTab] = useState<"retail" | "food">("retail");
  const cartOwner = currentUser?.id || "guest";
  const foodCart = foodCarts[cartOwner] || [];
  // ITEM 1: tamu tidak boleh menambah ke keranjang makanan — server menolak
  // tamu (401 di /api/patch), jadi item hilang diam-diam saat flush gagal.
  // Hook ini tidak punya akses ke modal login; gate + modal login ada di
  // App.tsx untuk jalur retail. Di sini cukup tolak tanpa mengubah state.
  const addFood = (item: MenuItem, quantity: number) => {
    if (!currentUser) return;
    setFoodCarts((old) => ({
      ...old,
      [cartOwner]: addFoodItem(old[cartOwner] || [], item, quantity),
    }));
    setCartTab("food");
    /* v2.6.7: drawer TIDAK dibuka otomatis saat tambah makanan - sama seperti
       "+ Keranjang" di Belanja. Drawer hanya dibuka atas aksi eksplisit
       pengguna (ikon keranjang di header, atau "Beli Langsung"). Sebelumnya
       drawer selalu meloncat terbuka tiap kali makanan ditambahkan. */
  };
  const updateFoodQuantity = (id: string, q: number) =>
    setFoodCarts((old) => ({
      ...old,
      [cartOwner]: (old[cartOwner] || [])
        .flatMap((x) =>
          x.item.id !== id
            ? [x]
            : q === 0
              ? []
              : Number.isInteger(q) && q > 0
                ? [
                    {
                      ...x,
                      quantity: Math.min(
                        q,
                        menuItems.find((m) => m.id === id)?.stock || 0,
                      ),
                    },
                  ]
                : [x],
        )
        .filter((x) => x.quantity > 0),
    }));

  const cart = carts[cartOwner] || [];
  const setCart: React.Dispatch<React.SetStateAction<CartItem[]>> = (next) =>
    setCarts((old) => ({
      ...old,
      [cartOwner]:
        typeof next === "function" ? next(old[cartOwner] || []) : next,
    }));

  // ITEM 1: tamu tidak boleh menambah ke keranjang (lihat addFood di atas).
  // Varian paket diteruskan ke addCartProduct — baris dipisah per produk +
  // varian, jadi Reguler dan Hemat produk yang sama jadi dua baris.
  const handleAddToCart = (product: MarketProduct, quantity: number = 1, variant?: string) => {
    if (!currentUser) return;
    setCart((prev) => addCartProduct(prev, product, quantity, variant));
  };

  const handleDirectBuy = (product: MarketProduct, quantity: number = 1, variant?: string) => {
    // ITEM 1: tanpa gate ini, Beli Langsung tamu tetap membuka drawer
    // keranjang (kosong) walau handleAddToCart di atas sudah menolak.
    if (!currentUser) return;
    handleAddToCart(product, quantity, variant);
    setCartTab("retail");
    setIsCartOpen(true);
  };

  // Kunci baris (produk + varian + flash sale) — bukan id produk saja — agar
  // stepper/hapus/pilih di keranjang hanya mengenai baris yang dimaksud
  // bila satu produk punya dua varian. Kunci lama (id produk saja) tetap
  // jalan untuk satu baris (lihat lineKeyMatches).
  const handleUpdateCartQuantity = (lineKey: string, quantity: number) => {
    setCart((prev) => updateCartQuantity(prev, lineKey, quantity));
  };

  const handleRemoveCartItem = (lineKey: string) => {
    setCart((prev) => prev.filter((item) => !lineKeyMatches(prev, item, lineKey)));
  };

  const handleToggleCartSelect = (lineKey: string, selected?: boolean) => {
    setCart((prev) =>
      prev.map((item) =>
        lineKeyMatches(prev, item, lineKey)
          ? {
              ...item,
              selected: selected !== undefined ? selected : !item.selected,
            }
          : item,
      ),
    );
  };

  // Ganti varian satu baris keranjang (dari pemilih varian di drawer):
  // harga satuan ikut varian baru; jumlah dijepit ke stok pcs; bila sudah
  // ada baris produk + varian tujuan, gabungkan (dijepit stok). Baris
  // bundel dan flash sale tidak punya varian — tidak diubah.
  const handleChangeVariant = (lineKey: string, variant: string) => {
    const label = normalizeVariant(variant);
    setCart((prev) => {
      const idx = prev.findIndex((i) => lineKeyMatches(prev, i, lineKey));
      if (idx < 0) return prev;
      const target = prev[idx];
      if (target.flashSaleId || isBundleCartItem(target)) return prev;
      if (normalizeVariant(target.variant) === label) return prev;
      const maxUnits = variantMaxUnits(target.product.stock, label);
      if (maxUnits <= 0) return prev;
      const clampedQty = Math.min(target.quantity, maxUnits);
      const mergeIdx = prev.findIndex(
        (i, j) =>
          j !== idx &&
          i.product.id === target.product.id &&
          normalizeVariant(i.variant) === label &&
          !i.flashSaleId &&
          !isBundleCartItem(i),
      );
      if (mergeIdx >= 0) {
        const merged = prev[mergeIdx];
        const mergedQty = Math.min(maxUnits, merged.quantity + clampedQty);
        return prev
          .filter((_, j) => j !== idx && j !== mergeIdx)
          .concat([{ ...merged, quantity: mergedQty }]);
      }
      return prev.map((i, j) =>
        j === idx ? { ...i, variant: label, quantity: clampedQty } : i,
      );
    });
  };

  const handleToggleCartSelectAll = (selectAll: boolean) => {
    setCart((prev) => prev.map((item) => ({ ...item, selected: selectAll })));
  };

  const handleRemoveSelectedCartItems = () => {
    setCart((prev) => prev.filter((item) => !item.selected));
  };


  return {
    cartOwner, cart, setCart, foodCart, setFoodCarts, cartTab, setCartTab,
    addFood, updateFoodQuantity,
    handleAddToCart, handleDirectBuy, handleUpdateCartQuantity,
    handleRemoveCartItem, handleToggleCartSelect, handleToggleCartSelectAll,
    handleRemoveSelectedCartItems, handleChangeVariant,
  };
}
