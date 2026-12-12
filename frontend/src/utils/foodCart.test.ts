import { test } from "node:test";
import assert from "node:assert/strict";
import { addFoodItem, foodGroups, removeFoodGroup } from "./foodCart";
import type { MenuItem } from "../types";
const meal: MenuItem = {
  id: "meal-a",
  restaurantId: "a",
  restaurantName: "Resto A",
  name: "Nasi",
  description: "",
  price: 20000,
  stock: 3,
  category: "Makanan",
};
test("food quantities merge within stock and reject invalid quantities", () => {
  const initial = addFoodItem([], meal, 2);
  assert.equal(addFoodItem(initial, meal, 5)[0].quantity, 3);
  assert.equal(initial[0].quantity, 2);
  for (const q of [0, -1, 1.5, NaN])
    assert.strictEqual(addFoodItem(initial, meal, q), initial);
  assert.deepEqual(addFoodItem([], { ...meal, stock: 0 }, 1), []);
});
test("checkout removes only chosen restaurant and leaves original cart intact", () => {
  const cart = addFoodItem(
    addFoodItem([], meal, 1),
    { ...meal, id: "meal-b", restaurantId: "b", restaurantName: "Resto B" },
    2,
  );
  assert.deepEqual(
    foodGroups(cart).map((g) => [g.id, g.items.length]),
    [
      ["a", 1],
      ["b", 1],
    ],
  );
  assert.deepEqual(
    removeFoodGroup(cart, "a").map((x) => x.item.id),
    ["meal-b"],
  );
  assert.equal(cart.length, 2);
  assert.deepEqual(removeFoodGroup(cart, "unknown"), cart);
});

/* v2.6 — makanan tetap per resto, tidak dipecah */
import { foodGroupSubtotal } from "./foodCart";

test("setiap grup makanan hanya berisi satu restoran (pesanan makanan tidak dipecah)", () => {
  const cart = addFoodItem(
    addFoodItem([], meal, 1),
    { ...meal, id: "meal-b", restaurantId: "b", restaurantName: "Resto B" },
    2,
  );
  const groups = foodGroups(cart);
  assert.equal(groups.length, 2);
  for (const g of groups) {
    assert.ok(g.items.every((x) => x.item.restaurantId === g.id));
  }
  assert.equal(foodGroupSubtotal(groups[0]), 20000);
  assert.equal(foodGroupSubtotal(groups[1]), 40000);
});
