/**
 * Chat driver — pembeli & merchant (Fase 1).
 *
 * Percakapan: zeta-conversations-v2, members tepat 2 orang (driver +
 * lawan bicara). Pesan baru ditambah lewat patch (pesan lama tidak boleh
 * diubah — ditegakkan server); percakapan baru dibuat saat pesan pertama
 * dikirim. Server memberi notifikasi ke lawan bicara.
 */
import React, { useEffect, useRef, useState } from "react";
import { MessageCircle, Send } from "lucide-react";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { useToast } from "../../../components/dashboard/Toast";
import { formatTanggalJam } from "../../format";
import {
  buatRecord,
  idBaru,
  patchSatu,
  useDriver,
} from "./helpers";
import { cariAkun } from "../../DashboardContext";
import type { ZetaRecord } from "../../types";

interface Pesan {
  id: string;
  sender: string;
  text: string;
  image?: string;
  at: string;
}

export const ChatDrawer: React.FC<{
  /** Id akun lawan bicara (pembeli/merchant). Null = drawer tertutup. */
  otherId: string | null;
  onClose: () => void;
}> = ({ otherId, onClose }) => {
  const d = useDriver();
  const toast = useToast();
  const [teks, setTeks] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const bawahRef = useRef<HTMLDivElement | null>(null);

  const lawan = otherId ? cariAkun(d.accounts, otherId) : undefined;
  const percakapan = otherId ? d.cariPercakapan(otherId) : undefined;
  const pesan: Pesan[] = Array.isArray(percakapan?.messages)
    ? (percakapan.messages as Pesan[])
    : [];

  useEffect(() => {
    bawahRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [pesan.length, otherId]);

  if (!otherId) return null;

  const peranLawan =
    lawan?.role === "merchant"
      ? `Merchant${lawan.storeName ? ` · ${lawan.storeName}` : ""}`
      : "Pembeli";

  const kirim = async () => {
    const isi = teks.trim();
    if (!isi || sibuk) return;
    setSibuk(true);
    try {
      const msg: Pesan = {
        id: idBaru("msg"),
        sender: d.user.id,
        text: isi,
        at: new Date().toISOString(),
      };
      let ok: boolean;
      if (percakapan) {
        ok = await patchSatu(
          d,
          "zeta-conversations-v2",
          percakapan,
          { ...percakapan, messages: [...pesan, msg] },
          undefined,
          toast,
        );
      } else {
        const baru: ZetaRecord = {
          id: idBaru("conv"),
          members: [d.user.id, otherId],
          messages: [msg],
        };
        ok = await buatRecord(d, "zeta-conversations-v2", baru, undefined, toast);
      }
      if (ok) setTeks("");
    } finally {
      setSibuk(false);
    }
  };

  return (
    <DetailDrawer
      open={otherId !== null}
      onClose={onClose}
      title={`Chat — ${lawan?.name ?? "Lawan bicara"}`}
      subtitle={peranLawan}
    >
      <div className="flex h-[calc(100dvh-220px)] min-h-[320px] flex-col">
        {pesan.length === 0 ? (
          <EmptyState
            icon={MessageCircle}
            title="Belum ada pesan"
            message="Tulis pesan pertama Anda di bawah — pembeli/merchant akan menerima notifikasi."
            className="border-none"
          />
        ) : (
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
            {pesan.map((m) => {
              const saya = m.sender === d.user.id;
              return (
                <div
                  key={m.id}
                  className={`flex ${saya ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      saya
                        ? "bg-[var(--dash-accent)] text-white"
                        : "bg-[var(--dash-page)] text-[#1A1A1A] ring-1 ring-inset ring-[#E5E7EB]"
                    }`}
                  >
                    <p className="break-words">{m.text}</p>
                    <p
                      className={`mt-1 text-[11px] ${saya ? "text-white/70" : "text-[var(--dash-label)]"}`}
                    >
                      {saya ? "Anda" : (lawan?.name ?? "Lawan bicara")}
                      {m.at ? ` · ${formatTanggalJam(m.at)}` : ""}
                    </p>
                  </div>
                </div>
              );
            })}
            <div ref={bawahRef} />
          </div>
        )}
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void kirim();
          }}
        >
          <label className="min-w-0 flex-1">
            <span className="sr-only">Tulis pesan</span>
            <input
              type="text"
              value={teks}
              onChange={(e) => setTeks(e.target.value)}
              placeholder="Tulis pesan…"
              maxLength={500}
              className="min-h-14 w-full rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm text-[#1A1A1A] outline-none placeholder:text-[var(--dash-label)] focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
            />
          </label>
          <button
            type="submit"
            disabled={!teks.trim() || sibuk}
            aria-label="Kirim pesan"
            className="flex min-h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[var(--dash-accent)] text-white transition-colors hover:bg-[var(--dash-accent-hover)] disabled:opacity-40"
          >
            <Send className="h-5 w-5" aria-hidden="true" />
          </button>
        </form>
      </div>
    </DetailDrawer>
  );
};
