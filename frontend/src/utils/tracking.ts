/**
 * Logistics and order tracking utility functions
 */

import type { UnifiedOrder, OrderStatus } from '../types/index.ts';

export interface TrackingStage {
  id: string;
  key: OrderStatus | 'placed' | 'picked_up';
  title: string;
  description: string;
  timestamp: string;
  isCompleted: boolean;
  isActive: boolean;
  location?: string;
}

export interface TelemetryData {
  etaMinutes: number;
  distanceRemainingKm: number;
  speedKmh: number;
  trafficCondition: 'lancar' | 'ramai_lancar' | 'padat';
}

/**
 * Calculates remaining ETA in minutes and remaining distance in km
 * based on trip distance and progress percentage (0 - 100).
 */
export function calculateRemainingEta(
  distanceKm: number,
  progressPercent: number,
  averageSpeedKmh: number = 30
): { etaMinutes: number; distanceRemainingKm: number } {
  const clampedProgress = Math.max(0, Math.min(100, progressPercent));
  const remainingFraction = (100 - clampedProgress) / 100;
  const distanceRemainingKm = Math.max(0, parseFloat((distanceKm * remainingFraction).toFixed(1)));
  
  // ETA in minutes = (distance / speed) * 60 + buffer for traffic/parking
  const rawMinutes = (distanceRemainingKm / Math.max(10, averageSpeedKmh)) * 60;
  const etaMinutes = Math.max(1, Math.round(rawMinutes + (distanceRemainingKm > 0 ? 2 : 0)));

  return {
    etaMinutes: clampedProgress >= 100 ? 0 : etaMinutes,
    distanceRemainingKm,
  };
}

/**
 * Linearly interpolates coordinates between pickup and dropoff points
 * with a slight realistic curve offset based on progress (0 - 100).
 */
export function interpolateDriverPosition(
  pickup: { lat: number; lng: number },
  dropoff: { lat: number; lng: number },
  progressPercent: number
): { lat: number; lng: number } {
  const t = Math.max(0, Math.min(1, progressPercent / 100));
  
  // Arc deviation perpendicular to direction to simulate street route curve
  const midArc = Math.sin(t * Math.PI) * 0.0018;

  const lat = pickup.lat + (dropoff.lat - pickup.lat) * t + midArc;
  const lng = pickup.lng + (dropoff.lng - pickup.lng) * t - midArc * 0.5;

  return {
    lat: parseFloat(lat.toFixed(6)),
    lng: parseFloat(lng.toFixed(6)),
  };
}

/**
 * Generates standard multi-stage delivery progress checkpoints based on order type and status.
 *
 * S3: sumber jam tahap TIDAK BOLEH dikarang di sini — semua timestamp
 * default "—". Jam nyata diisi pemanggil (OrderTrackingVisualizer) dari
 * order.createdAt untuk tahap pertama dan order.events server
 * ("Pembaruan <status> / <paymentState>") untuk transisi berikutnya.
 * Nilai hardcode lama (08:00/09:00/10:00 WIB dan "Estimasi HH:MM WIB")
 * bisa berstempel waktu masa depan dari jam pesanan, jadi dihapus.
 */
export function getOrderTrackingStages(order: UnifiedOrder): TrackingStage[] {
  const isFood = order.type === 'food';
  const isMarket = order.type === 'market';
  const isRide = order.type === 'ride' || order.type === 'car';
  const isSend = order.type === 'send';

  const status = order.status;

  // Rank status hierarchy
  const statusRankMap: Record<string, number> = {
    pending: 1,
    kitchen_preparing: 2,
    food_ready: 2,
    seller_confirmed: 2,
    packed: 2,
    driver_assigned: 3,
    driver_arrived: 4,
    in_transit: 5,
    completed: 6,
    cancelled: 0,
  };

  const currentRank = statusRankMap[status] || 1;

  if (isFood) {
    return [
      {
        id: 's1',
        key: 'pending',
        title: 'Pesanan Dikonfirmasi',
        description: 'Pesanan dibuat. Selesaikan pembayaran agar restoran memprosesnya.',
        timestamp: '—',
        isCompleted: currentRank >= 1,
        isActive: currentRank === 1,
        location: order.pickupLocation,
      },
      {
        id: 's2',
        key: 'kitchen_preparing',
        title: 'Dapur Restoran Memasak',
        description: 'Menu favorit Anda sedang diracik segar oleh merchant.',
        timestamp: '—',
        isCompleted: currentRank >= 2,
        isActive: currentRank === 2,
        location: order.pickupLocation,
      },
      {
        id: 's3',
        key: 'driver_assigned',
        title: 'Driver Menuju Resto & Mengambil Makanan',
        description: order.driverName
          ? `Mitra ${order.driverName} telah menerima pesanan dan menuju resto.`
          : 'Mencari mitra driver terdekat.',
        timestamp: '—',
        isCompleted: currentRank >= 3,
        isActive: currentRank === 3 || currentRank === 4,
        location: order.pickupLocation,
      },
      {
        id: 's4',
        key: 'in_transit',
        title: 'Makanan Dalam Perjalanan ke Tujuan',
        description: 'Driver melaju aman membawa makanan dalam thermal delivery bag.',
        timestamp: '—',
        isCompleted: currentRank >= 5,
        isActive: currentRank === 5,
        location: 'Sedang di jalan',
      },
      {
        id: 's5',
        key: 'completed',
        title: 'Pesanan Diterima di Tujuan',
        description: 'Makanan telah diserahkan.',
        timestamp: '—',
        isCompleted: currentRank >= 6,
        isActive: currentRank >= 6,
        location: order.destinationLocation,
      },
    ];
  }

  if (isMarket || isSend) {
    return [
      {
        id: 's1',
        key: 'pending',
        title: 'Pesanan Dibuat',
        description: 'Pesanan dibuat. Selesaikan pembayaran agar diproses.',
        timestamp: '—',
        isCompleted: currentRank >= 1,
        isActive: currentRank === 1,
        location: order.pickupLocation,
      },
      {
        id: 's2',
        key: 'driver_assigned',
        title: 'Kurir / Penjual Mengemas Paket',
        description: 'Barang dicek kualitas & dipacking rapi dengan segel pengaman.',
        timestamp: '—',
        isCompleted: currentRank >= 3,
        isActive: currentRank === 2 || currentRank === 3,
        location: order.pickupLocation,
      },
      {
        id: 's3',
        key: 'driver_arrived',
        title: 'Paket Diambil oleh Kurir ZetaSend',
        description: order.driverName
          ? `Kurir ${order.driverName} telah mengambil paket dari titik penjemputan.`
          : 'Paket diserahkan ke kurir logistik.',
        timestamp: '—',
        isCompleted: currentRank >= 4,
        isActive: currentRank === 4,
        location: order.pickupLocation,
      },
      {
        id: 's4',
        key: 'in_transit',
        title: 'Paket Dalam Pengantaran ke Alamat Tujuan',
        description: 'Kurir sedang dalam perjalanan menuju alamat Anda.',
        timestamp: '—',
        isCompleted: currentRank >= 5,
        isActive: currentRank === 5,
        location: 'Dalam rute pengantaran',
      },
      {
        id: 's5',
        key: 'completed',
        title: 'Paket Tiba & Selesai Diterima',
        description: 'Paket telah diterima pemesan.',
        timestamp: '—',
        isCompleted: currentRank >= 6,
        isActive: currentRank >= 6,
        location: order.destinationLocation,
      },
    ];
  }

  // Ride / Car on-demand
  return [
    {
      id: 's1',
      key: 'pending',
      title: 'Mencari Mitra Pengemudi Terdekat',
      description: 'Sistem mencocokkan rute perjalanan dengan driver terverifikasi.',
      timestamp: '—',
      isCompleted: currentRank >= 1,
      isActive: currentRank === 1,
      location: order.pickupLocation,
    },
    {
      id: 's2',
      key: 'driver_assigned',
      title: 'Driver Mengonfirmasi & Menuju Titik Jemput',
      description: order.driverName
        ? `Mitra ${order.driverName}${order.driverVehicle ? ` (${order.driverVehicle})` : ""} sedang menuju lokasi jemput.`
        : 'Driver telah ditugaskan.',
      timestamp: '—',
      isCompleted: currentRank >= 3,
      isActive: currentRank === 3,
      location: order.pickupLocation,
    },
    {
      id: 's3',
      key: 'driver_arrived',
      title: 'Driver Telah Tiba di Titik Jemput',
      description: 'Silakan temui mitra pengemudi di shelter / lobi penjemputan.',
      timestamp: '—',
      isCompleted: currentRank >= 4,
      isActive: currentRank === 4,
      location: order.pickupLocation,
    },
    {
      id: 's4',
      key: 'in_transit',
      title: 'Dalam Perjalanan Menuju Destinasi',
      description: 'Rute dipandu navigasi GPS real-time dengan kecepatan aman.',
      timestamp: '—',
      isCompleted: currentRank >= 5,
      isActive: currentRank === 5,
      location: 'Sedang di jalan',
    },
    {
      id: 's5',
      key: 'completed',
      title: 'Tiba di Tujuan & Perjalanan Selesai',
      description: 'Terima kasih telah berkendara dengan aman bersama ZETA.',
      timestamp: '—',
      isCompleted: currentRank >= 6,
      isActive: currentRank >= 6,
      location: order.destinationLocation,
    },
  ];
}
