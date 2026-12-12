import type { MenuItem, MarketProduct, UserProfile } from "../types";
export function storeOwner(item: MenuItem | MarketProduct) {
  return "restaurantId" in item ? item.restaurantId : item.sellerId;
}
export function canManageProduct(
  user: UserProfile,
  item: MenuItem | MarketProduct,
) {
  return (
    user.role === "admin" ||
    (user.role === "merchant" &&
      !!user.storeId &&
      storeOwner(item) === user.storeId)
  );
}
export function scopedCatalog<T extends MenuItem | MarketProduct>(
  user: UserProfile | null,
  items: T[],
): T[] {
  return user?.role === "merchant"
    ? items.filter((x) => canManageProduct(user, x))
    : items;
}
export function storePoint(storeId: string, name = "Restoran") {
  const n = [...storeId].reduce((a, c) => a + c.charCodeAt(0), 0);
  return {
    lat: -6.1953 + (n % 9) * 0.001,
    lng: 106.8322 + (n % 7) * 0.001,
    name,
    address: "Jakarta",
  };
}
export function seedEmptyStores(
  accounts: UserProfile[],
  food: MenuItem[],
  retail: MarketProduct[],
) {
  const nextFood = [...food],
    nextRetail = [...retail];
  for (const a of accounts.filter((a) => a.role === "merchant" && a.storeId)) {
    const id = a.storeId!,
      name = a.storeName || a.name;
    const hash = [...id].reduce((n, c) => n + c.charCodeAt(0), 0);
    if (a.storeType === "food" && !nextFood.some((x) => x.restaurantId === id))
      for (let i = 0; i < 3; i++)
        nextFood.push({
          id: `demo-food-${id}-${i}`,
          restaurantId: id,
          restaurantName: name,
          name:
            ["Nasi Ayam", "Es Teh", "Camilan Spesial"][(hash + i) % 3] +
            " · " +
            name,
          description: "Menu pilihan dari toko ini",
          price: 10000 + ((hash + i) % 8) * 3000,
          stock: 15 + i * 5,
          category: ["Makanan Utama", "Minuman", "Kudapan"][i],
          imageUrl: "/images/food_navafood_nasgor_1792062315905.jpg",
        });
    if (a.storeType === "retail" && !nextRetail.some((x) => x.sellerId === id))
      for (let i = 0; i < 3; i++)
        nextRetail.push({
          id: `demo-retail-${id}-${i}`,
          sellerId: id,
          sellerName: name,
          name:
            ["Paket Kopi", "Kopi Bubuk", "Biji Kopi Pilihan"][(hash + i) % 3] +
            " · " +
            name,
          description: "Produk pilihan dari toko ini",
          price: 25000 + ((hash + i) % 9) * 5000,
          stock: 20 + i * 5,
          category: "Kopi & Minuman",
          rating: 0,
          salesCount: 0,
          imageUrl: "/images/product_coffee_beans_1792062340868.jpg",
        });
  }
  return { food: nextFood, retail: nextRetail };
}
