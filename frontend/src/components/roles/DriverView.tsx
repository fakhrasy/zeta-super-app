import React, { useState } from 'react';
import { Bike, Car, CheckCircle2, MapPin, Navigation, Power, DollarSign, Award, Clock, Star } from 'lucide-react';
import { DriverPartner, UnifiedOrder } from '../../types';
import { formatRupiah, resolveLocationPoint } from '../../utils/pricing';
import { driverCompletedTrips, driverRating } from '../../utils/reviews';
import { FreeMap } from '../common/FreeMap';

interface DriverViewProps {
  drivers: DriverPartner[];
  orders: UnifiedOrder[];
  onTakeOrder: (orderId: string, driver: DriverPartner) => void;
  onUpdateOrderStatus: (orderId: string, newStatus: UnifiedOrder['status']) => void;
  onToggleOnline: (driverId: string) => void;
}

export const DriverView: React.FC<DriverViewProps> = ({
  drivers,
  orders,
  onTakeOrder,
  onUpdateOrderStatus,
  onToggleOnline,
}) => {
  // Allow switching between active driver profiles (Motor vs Mobil)
  const [selectedDriverId, setSelectedDriverId] = useState<string>(drivers[0]?.id || 'driver-1');

  const currentDriver = drivers.find((d) => d.id === selectedDriverId) || drivers[0];

  // Rating & jumlah perjalanan nyata dari ulasan dan order selesai
  // (bukan angka seed di profil driver).
  const realRating = driverRating(orders, currentDriver.id);
  const realTrips = driverCompletedTrips(orders, currentDriver.id);

  // Active task handled by this driver
  const activeTask = orders.find(
    (o) => o.driverId === currentDriver.id && o.status !== 'completed' && o.status !== 'cancelled'
  );

  const activePickupPoint = activeTask ? resolveLocationPoint(activeTask.pickupLocation, 0) : null;
  const activeDropoffPoint = activeTask ? resolveLocationPoint(activeTask.destinationLocation, 2) : null;
  const activeDriverLoc = (activePickupPoint && activeDropoffPoint) ? {
    lat: (activePickupPoint.lat + activeDropoffPoint.lat) / 2,
    lng: (activePickupPoint.lng + activeDropoffPoint.lng) / 2,
    name: `${currentDriver.name} (${currentDriver.vehiclePlate})`,
    vehicleType: currentDriver.vehicleType,
  } : null;

  // Available tasks in dispatch queue matching this driver's vehicle
  // For Motor: can take 'ride', 'food' (if food_ready), 'send'
  // For Car: can take 'car', 'send'
  const availableOrders = orders.filter((o) => {
    if (o.driverId) return false; // already taken
    if (o.status === 'completed' || o.status === 'cancelled') return false;

    if (currentDriver.vehicleType === 'motor') {
      if (o.type === 'ride' || o.type === 'send') return true;
      if (o.type === 'food' && (o.status === 'food_ready' || o.status === 'kitchen_preparing')) return true;
      return false;
    } else {
      // Car driver — XL (MPV, 6 penumpang) hanya untuk driver bermobil MPV.
      if (
        o.type === 'car' &&
        o.carClass === 'xl' &&
        !/avanza|innova|xenia|ertiga|veloz|xpander|livina|freed|serena|voxy|alphard|calya|sigra/i.test(
          currentDriver.vehicleModel || '',
        )
      )
        return false;
      return o.type === 'car' || o.type === 'send';
    }
  });

  return (
    <div className="space-y-6">
      {/* Driver Profile & Online Toggle Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
            {currentDriver.vehicleType === 'motor' ? (
              <Bike className="w-6 h-6" />
            ) : (
              <Car className="w-6 h-6" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
              <span>Ruang Mitra Pengemudi</span>
              <span aria-hidden="true">·</span>
              <span className={currentDriver.isOnline ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                {currentDriver.isOnline ? 'Status: Online (Siap Bertugas)' : 'Status: Offline'}
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">{currentDriver.name}</h2>
            <p className="text-xs text-slate-600">
              {currentDriver.vehicleModel} · Plat: <span className="font-mono font-semibold">{currentDriver.vehiclePlate}</span>
            </p>
          </div>
        </div>

        {/* Driver Selector & Online Toggle */}
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedDriverId}
            onChange={(e) => setSelectedDriverId(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          >
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.vehicleType === 'motor' ? 'Motor' : 'Mobil'}) · {d.vehiclePlate}
              </option>
            ))}
          </select>

          <button
            onClick={() => onToggleOnline(currentDriver.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              currentDriver.isOnline
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
            }`}
          >
            <Power className="w-4 h-4" />
            <span>{currentDriver.isOnline ? 'Online' : 'Offline'}</span>
          </button>
        </div>
      </div>

      {/* Driver Performance Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 font-medium block">Pendapatan Hari Ini</span>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold text-slate-900 font-mono tabular-nums">
              {formatRupiah(currentDriver.todayEarnings)}
            </span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 font-medium block">Total Layanan Sukses</span>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold text-slate-900 font-mono tabular-nums">
              {realTrips} Perjalanan
            </span>
            <Award className="w-4 h-4 text-blue-600" />
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 font-medium block">Rating Pengemudi</span>
          <div className="flex items-baseline justify-between mt-1">
            {realRating.count > 0 ? (
              <>
                <div className="flex items-center gap-1.5">
                  <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                  <span className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                    {realRating.avg!.toFixed(1)} / 5.0
                  </span>
                </div>
                <span className="text-xs text-slate-400">{realRating.count} ulasan</span>
              </>
            ) : (
              <span className="text-sm font-semibold text-slate-500">Belum ada rating</span>
            )}
          </div>
        </div>
      </div>

      {/* Active In-Progress Task (if any) */}
      {activeTask && (
        <div className="p-6 bg-blue-50/50 border-2 border-blue-600 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-blue-200">
            <div>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">{activeTask.title}</h3>
            </div>
            <span className="text-base font-bold text-blue-700 font-mono tabular-nums text-right">
              Tarif: {formatRupiah(activeTask.fare)}
              {activeTask.tip ? (
                <span className="block text-xs font-semibold text-emerald-700">
                  Termasuk tip {formatRupiah(activeTask.tip)}
                </span>
              ) : null}
            </span>
          </div>

          {/* Live GPS Route FreeMap */}
          {activePickupPoint && activeDropoffPoint && (
            <div className="mt-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-blue-900 uppercase tracking-wider">
                  Peta Navigasi Driver Real-Time
                </span>
              </div>
              <FreeMap
                pickup={activePickupPoint}
                dropoff={activeDropoffPoint}
                driverLocation={activeDriverLoc}
                height="220px"
              />
            </div>
          )}

          <div className="py-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700">
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <span className="text-slate-400 block text-xs">Lokasi Jemput</span>
                  <span className="font-semibold text-slate-900">{activeTask.pickupLocation}</span>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Navigation className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="text-slate-400 block text-xs">Tujuan Pengantaran</span>
                  <span className="font-semibold text-slate-900">{activeTask.destinationLocation}</span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5 p-3 bg-white rounded-lg border border-blue-100">
              <div className="flex justify-between">
                <span className="text-slate-400">Pemesan:</span>
                <span className="font-medium text-slate-900">{activeTask.customerName} ({activeTask.customerPhone})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Jarak:</span>
                <span className="font-mono">{activeTask.distanceKm} km</span>
              </div>
              {activeTask.tip ? (
                <div className="flex justify-between">
                  <span className="text-slate-400">Tip:</span>
                  <span className="font-mono font-semibold text-emerald-700">{formatRupiah(activeTask.tip)}</span>
                </div>
              ) : null}
              {activeTask.notes && (
                <div className="text-slate-600 pt-1 border-t border-slate-100">
                  <span className="font-medium text-slate-700">Catatan:</span> {activeTask.notes}
                </div>
              )}
            </div>
          </div>

          {/* Stepper buttons for driver workflow */}
          <div className="pt-4 border-t border-blue-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Status saat ini:{' '}
              <span className="font-bold text-blue-800">
                {activeTask.status === 'driver_assigned' && 'Menuju Lokasi Jemput'}
                {activeTask.status === 'driver_arrived' && 'Telah Tiba di Lokasi'}
                {activeTask.status === 'in_transit' && 'Dalam Perjalanan / Pengantaran'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {activeTask.status === 'driver_assigned' && (
                <button
                  onClick={() => onUpdateOrderStatus(activeTask.id, 'driver_arrived')}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer"
                >
                  Tiba di Lokasi Jemput
                </button>
              )}

              {activeTask.status === 'driver_arrived' && (
                <button
                  onClick={() => onUpdateOrderStatus(activeTask.id, 'in_transit')}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer"
                >
                  Mulai Perjalanan
                </button>
              )}

              {activeTask.status === 'in_transit' && (
                <button
                  onClick={() => onUpdateOrderStatus(activeTask.id, 'completed')}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  {activeTask.paymentMethod === "cod"
                    ? `Terima Uang Tunai & Selesaikan (${formatRupiah(activeTask.fare)})`
                    : "Selesaikan Pesanan"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Available Jobs Queue */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            Daftar Tugas Siap Diambil ({availableOrders.length})
          </h3>
          <span className="text-xs text-slate-500 font-medium">
            Sesuai armada: {currentDriver.vehicleType === 'motor' ? 'Motor (Ride/Food/Send)' : 'Mobil (Car/Send)'}
          </span>
        </div>

        {!currentDriver.isOnline ? (
          <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-slate-500">
            <Power className="w-8 h-8 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">Status Mitra Sedang Offline</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Aktifkan status Online di kanan atas untuk menerima order perjalanan dan pengantaran.
            </p>
          </div>
        ) : availableOrders.length === 0 ? (
          <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-slate-500">
            <Clock className="w-8 h-8 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">Belum Ada Tugas Baru</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Beralih ke peran Pembeli untuk membuat order ZetaRide, ZetaCar, ZetaFood, atau ZetaSend.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {availableOrders.map((order) => (
              <div
                key={order.id}
                className="p-5 bg-white rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div>
                      <span className="text-xs font-mono font-semibold text-slate-500">{order.code}</span>
                      <h4 className="font-bold text-slate-900 text-sm">{order.title}</h4>
                    </div>
                    <span className="text-sm font-bold text-blue-700 font-mono tabular-nums text-right">
                      {formatRupiah(order.fare)}
                      {order.tip ? (
                        <span className="block text-xs font-semibold text-emerald-700">
                          Termasuk tip {formatRupiah(order.tip)}
                        </span>
                      ) : null}
                    </span>
                  </div>

                  <div className="py-3 space-y-2 text-xs text-slate-600">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                      <span>{order.pickupLocation}</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <Navigation className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{order.destinationLocation} ({order.distanceKm} km)</span>
                    </div>
                    {order.notes && (
                      <div className="p-2 bg-slate-50 rounded-md text-xs text-slate-600">
                        Catatan: {order.notes}
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-500 font-medium">
                    {order.paymentMethod === "cod"
                      ? "Bayar di tempat (COD)"
                      : order.paymentMethod === "qris"
                        ? "QRIS"
                        : order.paymentMethod === "transfer"
                          ? "Transfer Bank"
                          : order.paymentMethod === "zetapay"
                            ? "ZetaPay"
                            : "Pembayaran selesai"}
                  </span>
                  <button
                    onClick={() => onTakeOrder(order.id, currentDriver)}
                    disabled={Boolean(activeTask)}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-medium text-xs rounded-lg transition-colors shadow-xs"
                  >
                    {activeTask ? 'Selesaikan Tugas Aktif Dulu' : 'Ambil Tugas'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
