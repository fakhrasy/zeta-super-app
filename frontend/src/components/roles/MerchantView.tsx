import React, { useState } from 'react';
import { Store, Clock, ChefHat, Check, Plus, DollarSign, Package, CheckCircle2, AlertCircle } from 'lucide-react';
import { MenuItem, UnifiedOrder } from '../../types';
import { formatRupiah } from '../../utils/pricing';

interface MerchantViewProps {
  menuItems: MenuItem[];
  orders: UnifiedOrder[];
  onUpdateOrderStatus: (orderId: string, newStatus: UnifiedOrder['status']) => void;
  onUpdateStock: (itemId: string, newStock: number) => void;
  onAddMenuItem?: (item: Omit<MenuItem, 'id'>) => void;
  onUpdatePrice?: (itemId: string, newPrice: number) => void;
}

export const MerchantView: React.FC<MerchantViewProps> = ({
  menuItems,
  orders,
  onUpdateOrderStatus,
  onUpdateStock,
  onAddMenuItem,
  onUpdatePrice,
}) => {
  const [activeTab, setActiveTab] = useState<'orders' | 'menu'>('orders');
  const [showAddModal, setShowAddModal] = useState<boolean>(false);

  // New menu item form state
  const [newName, setNewName] = useState<string>('');
  const [newPrice, setNewPrice] = useState<number>(30000);
  const [newCategory, setNewCategory] = useState<string>('Makanan Utama');
  const [newStock, setNewStock] = useState<number>(20);
  const [newDescription, setNewDescription] = useState<string>('');
  const [addNotice, setAddNotice] = useState<string>('');

  // Editable price state map for existing items
  const [editingPriceMap, setEditingPriceMap] = useState<Record<string, number>>({});

  // Filter food orders intended for this merchant
  const foodOrders = orders.filter((o) => o.type === 'food');
  const activeOrders = foodOrders.filter((o) => o.status !== 'completed' && o.status !== 'cancelled');

  // Omzet = uang yang diterima merchant (payout), bukan fare penuh (termasuk ongkir).
  const totalOmzet = foodOrders
    .filter((o) => o.status === 'completed')
    .reduce((sum, o) => sum + (o.payoutMerchantAmount ?? o.subtotal ?? 0), 0);

  const handleCreateMenuItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || newPrice <= 0) {
      setAddNotice('Lengkapi nama menu dan harga yang valid.');
      return;
    }

    if (onAddMenuItem) {
      onAddMenuItem({
        restaurantId: 'resto-1',
        restaurantName: 'Dapur Zeta Spesial',
        name: newName.trim(),
        description: newDescription.trim() || 'Menu lezat racikan bumbu khas Dapur Zeta.',
        price: newPrice,
        stock: newStock,
        category: newCategory,
        rating: 5.0,
        salesCount: 0,
        estimatedMinutes: 20,
        imageUrl: '/images/food_navafood_nasgor_1792062315905.jpg',
      });
    }

    setAddNotice('Menu baru berhasil ditambahkan ke katalog resto!');
    setNewName('');
    setNewPrice(30000);
    setNewDescription('');
    setNewStock(20);
    setTimeout(() => {
      setAddNotice('');
      setShowAddModal(false);
    }, 1200);
  };

  const handleSavePrice = (itemId: string) => {
    const price = editingPriceMap[itemId];
    if (price && price > 0 && onUpdatePrice) {
      onUpdatePrice(itemId, price);
    }
  };

  return (
    <div className="space-y-6">
      {/* Merchant Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
            <Store className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
              <span>Ruang Penjual & Restoran</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 font-semibold">Toko Buka (Aktif)</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">Dapur Zeta Spesial</h2>
            <p className="text-xs text-slate-600">ID Mitra: RESTO-001 · Lokasi: Menteng Hub, Jakarta Pusat</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-right">
            <span className="text-xs text-slate-500 block">Total Omzet Makanan</span>
            <span className="text-lg font-bold text-slate-900 font-mono tabular-nums">
              {formatRupiah(totalOmzet > 0 ? totalOmzet : 142000)}
            </span>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              onClick={() => setActiveTab('orders')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === 'orders' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pesanan Masuk ({activeOrders.length})
            </button>
            <button
              onClick={() => setActiveTab('menu')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === 'menu' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Kelola Menu & Stok
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'orders' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Antrean Pesanan Masuk ZetaFood</h3>
            <span className="text-xs text-slate-500 font-medium">
              Alur: Pesanan Masuk → Masak di Dapur → Makanan Siap (Driver Ambil)
            </span>
          </div>

          {foodOrders.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 text-slate-500">
              <ChefHat className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-medium">Belum ada pesanan makanan masuk.</p>
              <p className="text-xs text-slate-400 mt-1">Coba buat pesanan ZetaFood dari menu Pembeli terlebih dahulu.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {foodOrders.map((order) => {
                const isPending = order.status === 'pending';
                const isPreparing = order.status === 'kitchen_preparing';
                const isFoodReady = order.status === 'food_ready';
                const isDriverAssigned =
                  order.status === 'driver_assigned' ||
                  order.status === 'driver_arrived' ||
                  order.status === 'in_transit';
                const isCompleted = order.status === 'completed';

                return (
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
                        <span className="text-xs font-bold text-blue-700 font-mono tabular-nums">
                          {formatRupiah(order.fare)}
                        </span>
                      </div>

                      <div className="py-3 space-y-2 text-xs text-slate-600">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Pemesan:</span>
                          <span className="font-medium text-slate-800">
                            {order.customerName} ({order.customerPhone})
                          </span>
                        </div>

                        <div className="flex justify-between">
                          <span className="text-slate-400">Alamat Antar:</span>
                          <span className="font-medium text-slate-800">{order.destinationLocation}</span>
                        </div>

                        {order.notes && (
                          <div className="p-2 bg-amber-50/70 border border-amber-200 rounded-lg text-amber-900">
                            <span className="font-bold">Catatan Pemesan:</span> {order.notes}
                          </div>
                        )}

                        {order.foodDetails?.items && (
                          <div className="p-2 bg-slate-50 rounded-lg space-y-1">
                            <span className="font-semibold text-slate-700 block text-xs">Daftar Porsi:</span>
                            {order.foodDetails.items.map((item, idx) => (
                              <div key={idx} className="flex justify-between text-slate-800">
                                <span>{item.quantity}x {item.name}</span>
                                <span className="font-mono">{formatRupiah(item.price * item.quantity)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                      <div className="text-xs">
                        <span className="text-slate-400">Status: </span>
                        <span
                          className={`font-semibold ${
                            isCompleted
                              ? 'text-emerald-700'
                              : isDriverAssigned
                              ? 'text-blue-700'
                              : isFoodReady
                              ? 'text-purple-700'
                              : isPreparing
                              ? 'text-amber-700'
                              : 'text-slate-700'
                          }`}
                        >
                          {isCompleted
                            ? 'Selesai Terantar'
                            : isDriverAssigned
                            ? 'Mitra Mengantar'
                            : isFoodReady
                            ? 'Siap Diambil Driver'
                            : isPreparing
                            ? 'Sedang Dimasak'
                            : 'Menunggu Konfirmasi Resto'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {isPending && (
                          <button
                            onClick={() => onUpdateOrderStatus(order.id, 'kitchen_preparing')}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer"
                          >
                            <ChefHat className="w-3.5 h-3.5" />
                            <span>Mulai Masak</span>
                          </button>
                        )}

                        {isPreparing && (
                          <button
                            onClick={() => onUpdateOrderStatus(order.id, 'food_ready')}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Tandai Makanan Siap</span>
                          </button>
                        )}

                        {isFoodReady && (
                          <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Menunggu Driver Ambil</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Menu & Stock Management with Typeable Fields */
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Daftar Menu & Ketersediaan Stok</h3>
                <p className="text-xs text-slate-500">Anda dapat mengetik stok dan harga secara langsung.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(!showAddModal)}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{showAddModal ? 'Batal Tambah' : 'Tambah Menu Baru'}</span>
              </button>
            </div>

            {/* Add Menu Form (Collapsible) */}
            {showAddModal && (
              <form onSubmit={handleCreateMenuItem} className="p-4 bg-slate-50 border border-slate-200 rounded-xl mb-6 space-y-3">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                  Formulir Tambah Menu Resto Baru
                </span>

                {addNotice && (
                  <div className="p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{addNotice}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nama Menu Masakan
                    </label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Ayam Geprek Sambal Matah"
                      required
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Harga Jual (Rp)
                    </label>
                    <input
                      type="number"
                      min="1000"
                      step="500"
                      value={newPrice}
                      onChange={(e) => setNewPrice(Number(e.target.value) || 0)}
                      required
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Kategori Menu
                    </label>
                    <select
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                    >
                      <option value="Makanan Utama">Makanan Utama</option>
                      <option value="Minuman">Minuman</option>
                      <option value="Kudapan">Kudapan</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Jumlah Stok Porsi
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      value={newStock}
                      onChange={(e) => setNewStock(Number(e.target.value) || 1)}
                      required
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Deskripsi Rasa & Rempah
                  </label>
                  <input
                    type="text"
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Daging ayam renyah empuk dengan irisan serai dan cabai segar"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Simpan & Rilis Menu Baru
                </button>
              </form>
            )}

            {/* Existing Menu Items with Editable Stock & Price */}
            <div className="divide-y divide-slate-100">
              {menuItems.map((item) => (
                <div key={item.id} className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {item.imageUrl && (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-xl object-cover bg-slate-100 shrink-0"
                      />
                    )}
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">{item.name}</h4>
                      <span className="text-xs text-blue-600 font-semibold bg-blue-50 px-1.5 py-0.2 rounded">
                        {item.category}
                      </span>
                      <p className="text-xs text-slate-500 mt-1">{item.description}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    {/* Editable Price Input */}
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-500">Harga:</span>
                      <div className="relative">
                        <span className="absolute left-2.5 top-2 text-xs font-bold text-slate-400">Rp</span>
                        <input
                          type="number"
                          step="500"
                          defaultValue={item.price}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setEditingPriceMap((prev) => ({ ...prev, [item.id]: val }));
                          }}
                          onBlur={() => handleSavePrice(item.id)}
                          className="w-24 pl-7 pr-2 py-1.5 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                        />
                      </div>
                    </div>

                    {/* Editable Stock Input */}
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500">Stok:</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onUpdateStock(item.id, Math.max(0, item.stock - 1))}
                          className="w-7 h-7 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="0"
                          max="999"
                          value={item.stock}
                          onChange={(e) => onUpdateStock(item.id, Math.max(0, Number(e.target.value) || 0))}
                          className="w-12 text-center font-mono font-bold text-xs py-1 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
                        />
                        <button
                          type="button"
                          onClick={() => onUpdateStock(item.id, item.stock + 1)}
                          className="w-7 h-7 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
