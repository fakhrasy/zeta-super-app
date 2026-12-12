import type { MenuItem } from "../types";
export interface FoodCartItem {
  item: MenuItem;
  quantity: number;
}
export function addFoodItem(
  cart: FoodCartItem[],
  item: MenuItem,
  quantity: number,
): FoodCartItem[] {
  if (!Number.isInteger(quantity) || quantity <= 0 || item.stock <= 0)
    return cart;
  const existing = cart.find((x) => x.item.id === item.id);
  return existing
    ? cart.map((x) =>
        x.item.id === item.id
          ? { item, quantity: Math.min(item.stock, x.quantity + quantity) }
          : x,
      )
    : [...cart, { item, quantity: Math.min(item.stock, quantity) }];
}
export function foodGroups(cart: FoodCartItem[]) {
  return [...new Set(cart.map((x) => x.item.restaurantId))].map((id) => ({
    id,
    name: cart.find((x) => x.item.restaurantId === id)!.item.restaurantName,
    items: cart.filter((x) => x.item.restaurantId === id),
  }));
}
export function removeFoodGroup(cart: FoodCartItem[], id: string) {
  return cart.filter((x) => x.item.restaurantId !== id);
}

/** Subtotal satu grup restoran (v2.6: makanan per resto, tidak dipecah). */
export function foodGroupSubtotal(group: {
  items: FoodCartItem[];
}): number {
  return group.items.reduce((sum, x) => sum + x.item.price * x.quantity, 0);
}
