export type UserRole = "buyer" | "merchant" | "driver" | "admin";

export interface UserProfile {
  storeId?: string;
  storeType?: "food" | "retail";
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  avatarInitials: string;
  avatarUrl?: string;
  address?: string;
  bio?: string;
  membershipTier: string;
  zetaPayBalance: number;
  zetaPoints: number;
  isVerified: boolean;
  storeName?: string;
  vehicleInfo?: string;
  createdAt: string;
}

export interface ReviewReply {
  text: string;
  by: string;
  at: string;
}

export interface OrderReview {
  rating: number;
  comment: string;
  productId?: string;
  driverId?: string;
  restaurantId?: string;
  reply?: ReviewReply;
  /** FIX2 BUG-4: true bila disembunyikan admin (moderasi, data tetap ada). */
  hidden?: boolean;
  /** FIX 8 (8 Des 2026): stempel server saat ulasan pertama kali
   * dikirim. Ulasan tanpa submittedAt dianggap belum pernah dikirim
   * (hantu bintang-5) dan tidak dirender. */
  submittedAt?: string;
  submittedBy?: string;
}

export interface FlashSaleItem {
  id: string;
  productId: string;
  promoPrice: number;
  quotaTotal: number;
  quotaLeft: number;
  day: string;
}

export type EscrowState = "none" | "held" | "released" | "refunded";

export interface NotificationItem {
  id: string;
  userId: string;
  type: "order" | "chat" | "return" | "wallet";
  title: string;
  body: string;
  orderId?: string | null;
  returnId?: string | null;
  read: boolean;
  createdAt: string;
}

export const RETURN_REASONS = [
  "Barang rusak/cacat",
  "Barang tidak sesuai deskripsi",
  "Barang salah kirim",
  "Ukuran/varian salah",
  "Berubah pikiran",
] as const;

export interface ReturnCase {
  id: string;
  orderId: string;
  buyerId: string;
  sellerId: string;
  reason: string;
  description: string;
  photo?: string;
  status: "open" | "approved" | "rejected";
  decisionNote?: string;
  refundAmount: number;
  createdAt: string;
  decidedAt?: string;
}

export interface WalletTx {
  id: string;
  userId: string;
  kind: "topup" | "payment" | "refund" | "cashback" | "payout_merchant" | "payout_driver" | "payout_reversal_merchant" | "payout_reversal_driver";
  amount: number;
  orderId?: string | null;
  note: string;
  createdAt: string;
}

export type ServiceModule = "all" | "ride" | "car" | "food" | "send" | "market" | "transport";

export type VehicleType = "motor" | "car";

export type OrderStatus =
  | "pending"
  | "kitchen_preparing"
  | "food_ready"
  | "seller_confirmed"
  | "packed"
  | "driver_assigned"
  | "driver_arrived"
  | "in_transit"
  | "completed"
  | "cancelled";

export interface LocationItem {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  restaurantName: string;
  name: string;
  description: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  stock: number;
  category: string;
  rating?: number;
  salesCount?: number;
  estimatedMinutes?: number;
  imageUrl?: string;
}

export interface MarketProduct {
  id: string;
  sellerId: string;
  sellerName: string;
  name: string;
  description: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  stock: number;
  category: string;
  rating: number;
  salesCount: number;
  reviewsCount?: number;
  city?: string;
  isOfficialStore?: boolean;
  freeShipping?: boolean;
  cashbackTag?: string;
  stockSoldProgress?: number;
  imageUrl?: string;
}

export interface CartItem {
  product: MarketProduct;
  quantity: number;
  selected?: boolean;
  variant?: string;
  flashSaleId?: string;
}

export interface UnifiedOrder {
  checkout?: {shippingType:string;promoCode?:string;useCoins?:boolean};
  pickupCoordinates?: {
    lat: number;
    lng: number;
    name?: string;
    address?: string;
  };
  destinationCoordinates?: {
    lat: number;
    lng: number;
    name?: string;
    address?: string;
  };
  customerId?: string;
  storeIds?: string[];
  paymentState?: "pending" | "paid" | "cod";
  paymentMethod?: "qris" | "transfer" | "cod" | "zetapay";
  escrowState?: EscrowState;
  voucherId?: string;
  discount?: number;
  groupId?: string;
  groupIndex?: number;
  groupCount?: number;
  tip?: number;
  // Transportasi v2.6.24: kelas mobil, penumpang, bagasi, jadwal, voucher.
  carClass?: "standard" | "xl";
  passengerCount?: number;
  luggage?: "none" | "1" | "2+";
  scheduledFor?: string;
  promoCode?: string;
  smallBag?: boolean;
  subtotal?: number;
  cashbackEarned?: number;
  cashbackCredited?: boolean;
  payoutMerchantCredited?: boolean;
  payoutMerchantAmount?: number;
  payoutDriverCredited?: boolean;
  payoutDriverAmount?: number;
  payoutMerchantReversed?: boolean;
  payoutDriverReversed?: boolean;
  decisions?: Record<string, "accepted" | "rejected">;
  events?: { at: string; actor: string; action: string }[];
  id: string;
  code: string;
  type: "ride" | "car" | "food" | "send" | "market";
  title: string;
  pickupLocation: string;
  destinationLocation: string;
  distanceKm: number;
  fare: number;
  status: OrderStatus;
  createdAt: string;
  customerName: string;
  customerPhone: string;
  driverId?: string;
  driverName?: string;
  driverVehicle?: string;
  driverAutoAssigned?: boolean;
  notes?: string;
  packageDetails?: {
    weightKg: number;
    packageType: string;
    recipientName: string;
    recipientPhone: string;
    packageSize?: "Dokumen" | "Kecil" | "Sedang" | "Besar";
    fragile?: boolean;
    vehicle?: "motor" | "mobil";
  };
  foodDetails?: {
    restaurantName: string;
    items: { name: string; quantity: number; price: number; productId?: string }[];
  };
  marketDetails?: {
    sellerName: string;
    items: { name: string; quantity: number; price: number; productId?: string; flashSaleId?: string; variant?: string }[];
    paymentMethod: "cod" | "transfer" | "qris" | "zetapay";
  };
  review?: OrderReview;
}

export interface DriverPartner {
  id: string;
  name: string;
  email: string;
  phone: string;
  vehicleType: VehicleType;
  vehiclePlate: string;
  vehicleModel: string;
  isOnline: boolean;
  isVerified: boolean;
  rating: number;
  totalTrips: number;
  todayEarnings: number;
  joinedDate: string;
}

export interface SupportTicket {
  id: string;
  code: string;
  userEmail: string;
  userName: string;
  orderId?: string;
  category: "layanan" | "pembayaran" | "mitra" | "sistem";
  subject: string;
  message: string;
  status: "open" | "in_progress" | "resolved";
  createdAt: string;
  adminReply?: string;
}
