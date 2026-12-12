import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, MessageCircle, X } from "lucide-react";
import type { UserProfile } from "../types";
import { ChatWorkspace } from "./ChatWorkspace";
import { useSaved, Conversation } from "../utils/operations";
import { unreadCount } from "../utils/chat";
import { useDialogFocus } from "../utils/useDialogFocus";
function ChatPanel({
  user,
  accounts,
  onClose,
  initialContactId,
}: {
  user: UserProfile;
  accounts: UserProfile[];
  onClose: () => void;
  initialContactId?: { userId: string; nonce: number } | null;
}) {
  useDialogFocus(true, onClose, "Chat mengambang");
  return (
    <div
      className="z-floating-chat-panel ops"
      role="dialog"
      aria-modal="true"
      aria-label="Chat mengambang"
    >
      <header className="z-floating-chat-title">
        <div>
          <strong>Chat Zeta</strong>
          <small>
            {user.role === "admin"
              ? "Super Admin · seluruh percakapan"
              : "Tetap terhubung sambil beraktivitas"}
          </small>
        </div>
        <button
          type="button"
          className="min-h-[44px] min-w-[44px]"
          onClick={onClose}
          aria-label="Tutup chat mengambang"
        >
          <X size={20} />
        </button>
      </header>
      <ChatWorkspace user={user} accounts={accounts} initialContactId={initialContactId} />
    </div>
  );
}
export function FloatingChat({
  user,
  accounts,
  onLogin,
}: {
  user: UserProfile | null;
  accounts: UserProfile[];
  onLogin: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<{ userId: string; nonce: number } | null>(null);
  // v2.6.1 Fix 3: pill bisa diciutkan jadi tombol ikon bulat (tersimpan, agar
  // tidak menutupi tombol "Isi saldo" / kartu katalog saat pengguna tidak
  // butuh chat). Klik ikon saat ciut hanya memperluas pill, bukan membuka chat.
  const [collapsed, setCollapsed] = useSaved<boolean>(
    "zeta-floating-chat-collapsed-v1",
    false,
  );
  // S9: pill Chat redundan di halaman Chat itu sendiri. Operations menandai
  // halaman chat dengan [data-zeta-chat-page]; amati DOM agar pill hilang
  // saat pengguna membuka tab Chat dan muncul lagi saat pindah modul.
  const [onChatPage, setOnChatPage] = useState(
    () => typeof document !== "undefined" && !!document.querySelector("[data-zeta-chat-page]"),
  );
  // v2.6.1 Fix 3: sembunyikan pill saat ada modal/sheet terbuka (TopUp,
  // keranjang, detail produk, panel pesanan, dsb.) agar tidak menutupi
  // konten/CTA sheet yang umumnya menempel di bawah layar. Panel chat yang
  // sudah terbuka tidak ikut disembunyikan — masih bisa ditutup dari X /
  // backdrop-nya sendiri. Dialog chat mengambang sendiri dikecualikan lewat
  // .z-floating-chat-layer; sheet pesanan ditandai [data-zeta-sheet].
  const [sheetOpen, setSheetOpen] = useState(false);
  useEffect(() => {
    const check = () => {
      setOnChatPage(!!document.querySelector("[data-zeta-chat-page]"));
      const dialogOpen = Array.from(
        document.querySelectorAll('[role="dialog"][aria-modal="true"]'),
      ).some((el) => !el.closest(".z-floating-chat-layer"));
      setSheetOpen(dialogOpen || !!document.querySelector("[data-zeta-sheet]"));
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const fn = (e: Event) => {
      const userId = (e as CustomEvent).detail?.userId;
      if (!userId) return;
      setTarget({ userId, nonce: Date.now() });
      setCollapsed(false);
      setOpen(true);
    };
    window.addEventListener("zeta-open-chat", fn);
    return () => window.removeEventListener("zeta-open-chat", fn);
  }, []);
  const [threads] = useSaved<Conversation[]>("zeta-conversations-v2", []);
  const [read] = useSaved<Record<string, Record<string, number>>>(
    "zeta-chat-read-v1",
    {},
  );
  const count = user
    ? threads
        .filter((c) => user.role === "admin" || c.members.includes(user.id))
        .reduce(
          (n, c) => n + unreadCount(c, user.id, read[user.id]?.[c.id] || 0),
          0,
        )
    : 0;
  // S9: jangan tampilkan pill (maupun panel mengambang) di halaman Chat.
  if (onChatPage) return null;
  return createPortal(
    <>
      {open && user && (
        <div className="z-floating-chat-layer">
          <div
            className="z-floating-chat-backdrop"
            onClick={() => setOpen(false)}
          />
          <ChatPanel
            user={user}
            accounts={accounts}
            onClose={() => setOpen(false)}
            initialContactId={target}
          />
        </div>
      )}
      {!onChatPage && !sheetOpen && (
        <div className="z-floating-chat-dock">
          {!open && !collapsed && (
            <button
              type="button"
              className="z-floating-chat-collapse"
              aria-label="Ciutkan tombol chat"
              title="Ciutkan tombol chat"
              onClick={() => setCollapsed(true)}
            >
              <ChevronDown size={16} />
            </button>
          )}
          {collapsed && !open ? (
            <button
              type="button"
              className="z-floating-chat-button z-floating-chat-button--collapsed"
              aria-label="Perluas tombol chat"
              aria-expanded={false}
              onClick={() => setCollapsed(false)}
            >
              <MessageCircle size={23} />
              {count > 0 && (
                <span
                  className="z-floating-chat-count"
                  aria-label={`${count} pesan belum dibaca`}
                >
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              // Posisi + safe-area diatur CSS (.z-floating-chat-dock: bottom
              // 28px desktop / 24px mobile, di atas padding bawah <main> 6rem
              // agar tidak menutupi CTA/kartu saat konten digulir sampai bawah).
              className="z-floating-chat-button min-h-[44px]"
              aria-label={open ? "Tutup chat mengambang" : "Buka chat mengambang"}
              aria-expanded={open}
              onClick={() => {
                if (!user) {
                  onLogin();
                  return;
                }
                setOpen((v) => !v);
              }}
            >
              <MessageCircle size={23} />
              <span>Chat</span>
              {count > 0 && (
                <span
                  className="z-floating-chat-count"
                  aria-label={`${count} pesan belum dibaca`}
                >
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </button>
          )}
        </div>
      )}
    </>,
    document.body,
  );
}
