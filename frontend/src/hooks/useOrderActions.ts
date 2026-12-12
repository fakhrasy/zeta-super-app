import { authAction, flush, serverState } from "../utils/server";
import { isWithinLocalLimit } from "../utils/locations";
import type { Voucher } from "../utils/operations";
import { buatPesananUlang } from "../utils/operations";
import { findCheckoutGroup, keepUnpurchasedItems } from "../utils/cart";
import type { CartItem, MenuItem, UnifiedOrder, UserProfile } from "../types";

type Setter<T> = React.Dispatch<React.SetStateAction<T>>;

/**
 * Bayar SATU pesanan lewat POST /api/pay — alur bayar yang sama seperti
 * PaymentDemo (finishPayment): flush dulu, cek pesanan masih
 * paymentState pending + milik pembeli + belum batal, lalu authAction
 * "pay" (server menghitung ulang voucher/diskon/fare dan memotong saldo
 * ZetaPay bila metodenya zetapay). Dipakai finishPayment, tombol bayar
 * per pesanan, dan "Bayar semua" (berurutan, satu per satu).
 */
export async function payOrderById(
  orderId: string,
  method: UnifiedOrder["paymentMethod"],
  currentUser: UserProfile | null,
  voucherId?: string,
): Promise<{ success: boolean; error?: string }> {
  if (!orderId || !currentUser)
    return { success: false, error: "Silakan masuk dahulu." };
  if (!(await flush()))
    return { success: false, error: "Perubahan sebelumnya gagal disimpan." };
  const o = (
    serverState().data["zeta-orders-v2"] as UnifiedOrder[] | undefined
  )?.find((x) => x.id === orderId);
  if (
    !o ||
    o.paymentState !== "pending" ||
    (currentUser.role !== "admin" && o.customerId !== currentUser.id)
  )
    return { success: false, error: "Pesanan tidak dapat dibayar." };
  if (o.status === "cancelled")
    return { success: false, error: "Pesanan sudah dibatalkan." };
  // HIGH-3: pembayaran hanya lewat POST /api/pay (ZetaStore::payOrder)
  // — patch tidak lagi boleh mengubah paymentState/escrowState. Voucher,
  // diskon, fare, dan potongan saldo zetapay dihitung ulang server-side;
  // authAction() me-refresh snapshot (pesanan, voucher, saldo) dari
  // bootstrap setelah bayar, jadi tidak ada lagi mutasi lokal di sini.
  const r = await authAction("pay", {
    orderId: o.id,
    paymentMethod: method,
    ...(voucherId ? { voucherId } : {}),
  });
  return r.success === true
    ? { success: true }
    : { success: false, error: r.error || "Pembayaran gagal." };
}

/**
 * Bayar semua pesanan dalam satu grup checkout secara berurutan, masing-
 * masing lewat payOrderById (alur bayar yang sama). Tanpa
 * continueOnError, berhenti di pesanan pertama yang gagal — pesanan yang
 * sudah dibayar tetap dibayar, sisanya bisa dibayar satu per satu lewat
 * tombol bayarnya sendiri. Dengan continueOnError (dipakai "Bayar semua"
 * grup market/food), kegagalan satu pesanan — misalnya vouchernya
 * ditolak server — tidak menggagalkan pesanan lain; semua kegagalan
 * dilaporkan di `failed` supaya pemanggil bisa menyebut mana yang gagal.
 * voucherIdFor meneruskan voucher yang cocok ke tiap pesanan (voucher
 * toko hanya ke saudara tokonya; tanpa voucherId, pesanan dibayar penuh).
 */
export async function payOrdersSequentially(
  orderIds: string[],
  method: UnifiedOrder["paymentMethod"],
  currentUser: UserProfile | null,
  opts?: {
    voucherIdFor?: (orderId: string) => string | undefined;
    continueOnError?: boolean;
  },
): Promise<{
  paid: string[];
  failedOrderId?: string;
  error?: string;
  failed: Array<{ orderId: string; error?: string }>;
}> {
  const paid: string[] = [];
  const failed: Array<{ orderId: string; error?: string }> = [];
  for (const id of orderIds) {
    const r = await payOrderById(
      id,
      method,
      currentUser,
      opts?.voucherIdFor?.(id),
    );
    if (!r.success) {
      failed.push({ orderId: id, error: r.error });
      if (!opts?.continueOnError)
        return { paid, failed, failedOrderId: id, error: r.error };
      continue;
    }
    paid.push(id);
  }
  const first = failed[0];
  return {
    paid,
    failed,
    failedOrderId: first?.orderId,
    error: first?.error,
  };
}

export function useOrderActions(opts: {
  currentUser: UserProfile | null;
  cart: CartItem[];
  menuItems: MenuItem[];
  paymentId: string | null;
  setOrders: Setter<UnifiedOrder[]>;
  setVouchers: Setter<Voucher[]>;
  setPaymentId: (id: string | null) => void;
  setActivity: (tab: string) => void;
  setIsCartOpen: (open: boolean) => void;
  setCart: React.Dispatch<React.SetStateAction<CartItem[]>>;
  setTrackingOrderId: (id: string | undefined) => void;
  handleOpenLogin: () => void;
}) {
  const { currentUser, cart, menuItems, paymentId, setOrders, setPaymentId, setCart, setTrackingOrderId, handleOpenLogin } = opts;
  const finishPayment = async (
    method: UnifiedOrder["paymentMethod"],
    voucher?: Voucher,
  ) => {
    if (!paymentId) return false;
    const r = await payOrderById(
      paymentId,
      method,
      currentUser,
      voucher?.id,
    );
    return r.success;
  };

  const handleCreateOrder = async (newOrder: UnifiedOrder) => {
    if(!(await flush()))return false;
    if (
      ["ride", "car", "send", "food"].includes(newOrder.type) &&
      !isWithinLocalLimit(newOrder.distanceKm)
    ) {
      throw new Error(
        "Perjalanan atau pengiriman harus berjarak maksimal 30 km.",
      );
    }
    if (!currentUser) {
      handleOpenLogin();
      return;
    }
    const storeIds =
      newOrder.storeIds ||
      (newOrder.type === "market"
        ? [
            ...new Set(
              cart
                .filter((i) => i.selected !== false)
                .map((i) => i.product.sellerId),
            ),
          ]
        : newOrder.type === "food"
          ? [
              ...new Set(
                menuItems
                  .filter((i) =>
                    newOrder.foodDetails?.items.some((x) => x.name === i.name),
                  )
                  .map((i) => i.restaurantId),
              ),
            ]
          : []);
    const enrichedOrder: UnifiedOrder = {
      ...newOrder,
      customerId: currentUser.id,
      customerName: currentUser.name,
      customerPhone: currentUser.phone,
      storeIds,
      createdAt: new Date().toISOString(),
      status: "pending",
      driverId: undefined,
      driverName: undefined,
      driverVehicle: undefined,
      paymentState: "pending",
      paymentMethod:
        newOrder.paymentMethod ||
        newOrder.marketDetails?.paymentMethod,
      events: [
        {
          at: new Date().toISOString(),
          actor: currentUser.name,
          action: "Pesanan dibuat",
        },
      ],
    };
    setOrders((old) => [enrichedOrder, ...old]);
    if(!(await flush()))return false;
    // v2.6.24 multi-toko/multi-resto: bila server memecah checkout ini
    // menjadi beberapa pesanan segrup (groupId sama), JANGAN buka modal
    // bayar otomatis untuk pesanan pertama saja — layar sukses grup
    // (CartDrawer / FoodCart) yang menampilkan SEMUA pesanan segrup dengan
    // tombol bayar per pesanan + hitung mundur + "Bayar semua". Pesanan
    // tunggal tetap membuka modal bayar otomatis seperti sebelumnya.
    const group = findCheckoutGroup(
      serverState().data["zeta-orders-v2"] as UnifiedOrder[] | undefined,
      enrichedOrder.code,
    );
    const isMultiOrderGroup =
      group.length > 1 &&
      group.some((o) => o.code === enrichedOrder.code);
    if (!isMultiOrderGroup) setPaymentId(enrichedOrder.id);
    // Tetap di layar layanan: layar suksesnya (langkah bayar -> diproses ->
    // dikirim -> konfirmasi terima) harus terlihat; modal bayar tetap
    // terbuka otomatis di atasnya, dan menutup modal tidak memindahkan tab.
    return true;
  };

  const handleCheckout = async (newOrder: UnifiedOrder) => {
    if (!currentUser) {
      handleOpenLogin();
      return;
    }
    if(!(await handleCreateOrder(newOrder)))return false;
    // Drawer tetap terbuka agar layar sukses checkout terlihat.
    setCart(keepUnpurchasedItems);
    return await flush();
  };

  const handleReorder = (order: UnifiedOrder) => {
    // FIX 6: konstruksi pesanan ulang diekstrak ke buatPesananUlang
    // (utils/operations) agar bisa diuji unit; perilaku sama persis.
    const reorderedOrder = buatPesananUlang(order, currentUser);
    const newId = reorderedOrder.id;

    handleCreateOrder({
      ...reorderedOrder,
      review: undefined,
      decisions: undefined,
    });
    setTrackingOrderId(newId);
    return reorderedOrder;
  };

  return { finishPayment, handleCreateOrder, handleCheckout, handleReorder };
}
