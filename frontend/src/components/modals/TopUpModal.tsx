import { useDialogFocus } from '../../utils/useDialogFocus';
import React, { useState, useEffect } from 'react';
import { X, Wallet, CheckCircle2, ShieldCheck, ArrowRight, AlertCircle } from 'lucide-react';
import { UserProfile } from '../../types';

/** Kode QRIS dummy (demo) — BUKAN kode pembayaran asli. */
const QRIS_DUMMY_NMID = 'ID1021234567890';
const QRIS_DUMMY_MERCHANT = 'ZETA · ZetaPay';

/**
 * Placeholder kode QR (pola QR tiruan, digambar sebagai SVG — bukan kode
 * QR yang bisa dipindai). Modul data dibuat deterministik dari payload
 * dummy supaya tampilannya stabil antar render; tiga pola pencari di
 * sudut mengikuti bentuk kode QR.
 */
const QrDummy: React.FC = () => {
  const size = 25;
  const payload = '00020101021226570011ID.DUMMY.WWW01189360091400000000000208ID10212345678900303UMI52044814530336054061000005802ID5910ZETAPAY6007JAKARTA61051034062070703A016304DUMMY';
  let seed = 0;
  for (let i = 0; i < payload.length; i++) seed = (seed * 31 + payload.charCodeAt(i)) >>> 0;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return seed / 4294967296;
  };
  const inFinder = (x: number, y: number) =>
    (x < 8 && y < 8) || (x >= size - 8 && y < 8) || (x < 8 && y >= size - 8);
  const isFinderModule = (x: number, y: number) => {
    const corners: Array<[number, number]> = [[0, 0], [size - 7, 0], [0, size - 7]];
    for (const [cx, cy] of corners) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx >= 0 && dx < 7 && dy >= 0 && dy < 7) {
        return dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
      }
    }
    return false;
  };
  const cells: Array<[number, number]> = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (inFinder(x, y)) {
        if (isFinderModule(x, y)) cells.push([x, y]);
      } else if ((x === 6 || y === 6) ? (x + y) % 2 === 0 : rand() > 0.52) {
        cells.push([x, y]);
      }
    }
  }
  return (
    <svg
      width="120"
      height="120"
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="Kode QRIS dummy (bukan kode pembayaran asli)"
      className="shrink-0 rounded-lg border border-slate-200 bg-white p-1"
    >
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#0f172a" />
      ))}
    </svg>
  );
};

interface TopUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile | null;
  onConfirmTopUp: (amount: number) => Promise<{ success: boolean; error?: string }>;
}

export const TopUpModal: React.FC<TopUpModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onConfirmTopUp,
}) => {
  useDialogFocus(isOpen, onClose, 'TopUpModal Zeta');
  const PRESET_AMOUNTS = [25000, 50000, 100000, 250000, 500000, 1000000];
  const [selectedAmount, setSelectedAmount] = useState<number>(100000);
  const [customAmount, setCustomAmount] = useState<string>('');
  const [isCustom, setIsCustom] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<'bca' | 'mandiri' | 'qris'>('qris');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [successNotice, setSuccessNotice] = useState<boolean>(false);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIsProcessing(false);
      setSuccessNotice(false);
      setErrorNotice(null);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const currentAmount = isCustom ? Number(customAmount) || 0 : selectedAmount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentAmount < 10000 || isProcessing) return;

    // Tunggu jawaban server DULU: sukses hanya ditampilkan bila server
    // benar-benar menerima top-up. Sebelumnya sukses ditampilkan setelah
    // timeout 500ms tanpa memeriksa respons, sehingga top-up yang ditolak
    // server (mis. saldo melewati batas Rp10.000.000) tetap terlihat berhasil.
    setIsProcessing(true);
    setErrorNotice(null);
    const result = await onConfirmTopUp(currentAmount);
    setIsProcessing(false);
    if (result.success) {
      setSuccessNotice(true);
      setTimeout(() => {
        onClose();
      }, 1000);
    } else {
      setErrorNotice(result.error || 'Top-up gagal. Coba lagi.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-900"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-sm text-slate-900">Isi Saldo ZetaPay</h2>
              <p className="text-xs text-slate-500">Saldo saat ini: Rp {currentUser?.zetaPayBalance.toLocaleString('id-ID') || '0'} · Poin: {(currentUser?.zetaPoints ?? 0).toLocaleString('id-ID')}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {successNotice ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Top Up Berhasil!</h3>
            <p className="text-xs text-slate-600">
              Saldo sebesar <span className="font-bold text-slate-900">Rp {currentAmount.toLocaleString('id-ID')}</span> telah masuk ke akun Anda.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">
                Pilih Nominal Top Up
              </label>
              <div className="grid grid-cols-3 gap-2">
                {PRESET_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setSelectedAmount(amt);
                      setIsCustom(false);
                    }}
                    className={`py-2 px-1 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                      !isCustom && selectedAmount === amt
                        ? 'bg-blue-50 border-blue-600 text-blue-700 ring-1 ring-blue-600'
                        : 'border-slate-200 hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    Rp {(amt / 1000).toLocaleString('id-ID')}k
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Atau Masukkan Nominal Lain (Min. Rp 10.000)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">Rp</span>
                <input
                  type="number"
                  min="10000"
                  step="5000"
                  value={customAmount}
                  onChange={(e) => {
                    setCustomAmount(e.target.value);
                    setIsCustom(true);
                  }}
                  placeholder="150000"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Metode Pembayaran
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('qris')}
                  className={`p-2 border rounded-xl text-center text-xs font-semibold cursor-pointer ${
                    paymentMethod === 'qris'
                      ? 'border-blue-600 bg-blue-50 text-blue-700 ring-1 ring-blue-600'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="font-bold">QRIS</div>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('bca')}
                  className={`p-2 border rounded-xl text-center text-xs font-semibold cursor-pointer ${
                    paymentMethod === 'bca'
                      ? 'border-blue-600 bg-blue-50 text-blue-700 ring-1 ring-blue-600'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="font-bold">BCA VA</div>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('mandiri')}
                  className={`p-2 border rounded-xl text-center text-xs font-semibold cursor-pointer ${
                    paymentMethod === 'mandiri'
                      ? 'border-blue-600 bg-blue-50 text-blue-700 ring-1 ring-blue-600'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="font-bold">Mandiri</div>
                </button>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
              <div className="flex justify-between text-slate-500">
                <span>Nominal Top Up:</span>
                <span className="font-bold text-slate-800">Rp {currentAmount.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Biaya Layanan:</span>
                <span className="font-bold text-emerald-600">Gratis (Rp 0)</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Batas saldo maksimal:</span>
                <span className="font-bold text-slate-800">Rp 10.000.000</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Sisa ruang top-up:</span>
                <span className="font-bold text-slate-800">Rp {Math.max(10000000 - (currentUser?.zetaPayBalance ?? 0), 0).toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between text-slate-800 pt-1 border-t border-slate-200 font-bold">
                <span>Total Bayar:</span>
                <span className="text-blue-700 text-sm">Rp {currentAmount.toLocaleString('id-ID')}</span>
              </div>
            </div>

            {errorNotice && (
              <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0 mt-px text-red-600" />
                <span>{errorNotice}</span>
              </div>
            )}

            {/* QRIS dummy (audit 19 Nov 2026 §2): kode QR + NMID dummy
                tampil SEBELUM tombol Bayar saat metode QRIS dipilih.
                Tanpa endpoint baru; metode tetap tidak dikirim ke server
                (sesuai perilaku sekarang). BCA/Mandiri tidak berubah. */}
            {paymentMethod === 'qris' && (
              <div className="p-3 bg-white border border-slate-200 rounded-xl text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">Bayar dengan QRIS</span>
                  <span className="px-2 py-0.5 bg-amber-100 text-amber-800 font-bold rounded-full shrink-0">
                    DUMMY — bukan kode asli
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <QrDummy />
                  <div className="space-y-1 text-slate-600 min-w-0">
                    <p>Scan kode QRIS di samping dengan aplikasi pembayaran apa pun.</p>
                    <p>
                      NMID: <span className="font-mono font-bold text-slate-800">{QRIS_DUMMY_NMID}</span>
                    </p>
                    <p>
                      Merchant: <span className="font-bold text-slate-800">{QRIS_DUMMY_MERCHANT}</span>
                    </p>
                    <p>
                      Nominal: <span className="font-bold text-slate-800">Rp {currentAmount.toLocaleString('id-ID')}</span>
                    </p>
                  </div>
                </div>
                <p className="text-slate-400">
                  Kode QRIS dummy untuk keperluan demo — pembayaran tidak benar-benar diproses lewat QRIS.
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={isProcessing || currentAmount < 10000}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isProcessing ? (
                <span>Memproses...</span>
              ) : (
                <>
                  <span>Bayar Rp {currentAmount.toLocaleString('id-ID')}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Top-up saldo ZetaPay</span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
