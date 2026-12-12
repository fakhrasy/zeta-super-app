import {flush} from '../utils/server';
import React, { useEffect, useRef, useState } from "react";
import {
  Search,
  ImagePlus,
  Send,
  MessageCircle,
  ArrowLeft,
  X,
} from "lucide-react";
import type { UserProfile } from "../types";
import { useSaved, imageData, Conversation } from "../utils/operations";
import { unreadCount } from "../utils/chat";
export function ChatWorkspace({
  user,
  accounts,
  initialContactId,
}: {
  user: UserProfile;
  accounts: UserProfile[];
  initialContactId?: { userId: string; nonce: number } | null;
}) {
  const [all, setAll] = useSaved<Conversation[]>("zeta-conversations-v2", []);
  const [read, setRead] = useSaved<Record<string, Record<string, number>>>(
    "zeta-chat-read-v1",
    {},
  );
  const [selected, setSelected] = useState("");
  const handledNonce = useRef(0);
  useEffect(() => {
    if (!initialContactId || handledNonce.current === initialContactId.nonce) return;
    handledNonce.current = initialContactId.nonce;
    const a = accounts.find((x) => x.id === initialContactId.userId);
    if (a) contact(a);
  }, [initialContactId?.nonce]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const uploadGeneration = useRef(0);
  const threads = all.filter(
    (c) => user.role === "admin" || c.members.includes(user.id),
  );
  const thread = threads.find((c) => c.id === selected);
  const names = (c: Conversation) =>
    c.members
      .filter((id) => id !== user.id)
      .map((id) => accounts.find((a) => a.id === id)?.name || "Akun Zeta")
      .join(" ↔ ");
  const peers = (c: Conversation) =>
    accounts.filter((a) => c.members.includes(a.id) && a.id !== user.id);
  const unread = (c: Conversation) =>
    unreadCount(c, user.id, read[user.id]?.[c.id] || 0);
  function open(id: string) {
    uploadGeneration.current++;
    setSelected(id);
    setText("");
    setPhoto("");
    setError("");
    setBusy(false);
  }
  useEffect(() => {
    if (thread && (read[user.id]?.[thread.id] || 0) !== thread.messages.length)
      setRead((old) => ({
        ...old,
        [user.id]: { ...old[user.id], [thread.id]: thread.messages.length },
      }));
    end.current?.scrollIntoView({ block: "nearest" });
  }, [thread?.id, thread?.messages.length, user.id]);
  function contact(a: UserProfile) {
    const found = threads.find(
      (c) =>
        c.members.length === 2 &&
        c.members.includes(user.id) &&
        c.members.includes(a.id),
    );
    if (found) {
      open(found.id);
      return;
    }
    const c = {
      id: crypto.randomUUID(),
      members: [user.id, a.id],
      messages: [],
    };
    setAll((old) => [c, ...old]);
    open(c.id);
  }
  const matches = (name: string, role: string, isUnread: boolean) =>
    name.toLowerCase().includes(query.toLowerCase()) &&
    (filter === "all" || (filter === "unread" ? isUnread : role === filter));
  const sorted = [...threads].sort((a, b) =>
    (b.messages.at(-1)?.at || "").localeCompare(a.messages.at(-1)?.at || ""),
  );
  const filtered = sorted.filter(
    (c) =>
      names(c).toLowerCase().includes(query.toLowerCase()) &&
      (filter === "all" ||
        (filter === "unread"
          ? unread(c) > 0
          : peers(c).some((a) => a.role === filter))),
  );
  const contacts = accounts
    .filter(
      (a) =>
        a.id !== user.id &&
        !threads.some(
          (c) =>
            c.members.length === 2 &&
            c.members.includes(user.id) &&
            c.members.includes(a.id),
        ),
    )
    .filter((a) => matches(a.name + " " + (a.storeName || ""), a.role, false));
  async function attach(file?: File) {
    if (!file) return;
    const generation = ++uploadGeneration.current;
    setBusy(true);
    setError("");
    try {
      const result = await imageData(file);
      if (generation === uploadGeneration.current) setPhoto(result);
    } catch (e) {
      if (generation === uploadGeneration.current)
        setError((e as Error).message);
    } finally {
      if (generation === uploadGeneration.current) setBusy(false);
    }
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!thread || busy || (!text.trim() && !photo)) return;
    const m = {
      id: crypto.randomUUID(),
      sender: user.id,
      text: text.trim(),
      image: photo || undefined,
      at: new Date().toISOString(),
    };
    setAll((old) =>
      old.map((c) =>
        c.id === thread.id ? { ...c, messages: [...c.messages, m] } : c,
      ),
    );
    setBusy(true);
    const ok=await flush();setBusy(false);
    if(!ok){setError("Pesan gagal disimpan. Silakan kirim lagi.");return;}
    setText("");
    setPhoto("");
  }
  const avatar = (a?: UserProfile) => (
    <span className="z-chat-avatar">
      {a?.avatarUrl ? (
        <img src={a.avatarUrl} alt="" />
      ) : (
        a?.avatarInitials || "Z"
      )}
    </span>
  );
  return (
    <div className={"z-messenger " + (thread ? "has-thread" : "")}>
      <aside className="z-chat-sidebar">
        <header>
          <h2>Chat</h2>
          <span>{threads.reduce((n, c) => n + unread(c), 0)} pesan baru</span>
        </header>
        <label className="z-chat-search">
          <Search size={18} />
          <input
            aria-label="Cari kontak atau toko"
            placeholder="Cari kontak atau toko"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <nav className="z-chat-filters" aria-label="Filter chat">
          {[
            ["all", "Semua"],
            ["unread", "Belum dibaca"],
            ["merchant", "Toko"],
            ["buyer", "Pembeli"],
            ["driver", "Driver"],
          ].map(([id, label]) => (
            <button
              key={id}
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="z-contact-list">
          {filtered.map((c) => (
            <button
              key={c.id}
              className={"z-contact " + (selected === c.id ? "selected" : "")}
              onClick={() => open(c.id)}
            >
              {avatar(peers(c)[0])}
              <span className="z-contact-copy">
                <strong>{names(c)}</strong>
                <small>
                  {c.messages.at(-1)?.text ||
                    (c.messages.at(-1)?.image ? "Foto" : "Mulai percakapan")}
                </small>
              </span>
              {unread(c) > 0 && (
                <span
                  className="z-unread"
                  aria-label={`${unread(c)} pesan belum dibaca`}
                >
                  {unread(c)}
                </span>
              )}
            </button>
          ))}
          {contacts.length > 0 && (
            <p className="z-contact-label">Kontak lainnya</p>
          )}
          {contacts.map((a) => (
            <button key={a.id} className="z-contact" onClick={() => contact(a)}>
              {avatar(a)}
              <span className="z-contact-copy">
                <strong>{a.name}</strong>
                <small>
                  {a.storeName ||
                    {
                      buyer: "Pembeli",
                      driver: "Mitra driver",
                      admin: "Super Admin",
                      merchant: "Toko",
                    }[a.role]}
                </small>
              </span>
            </button>
          ))}
          {!filtered.length && !contacts.length && (
            <p className="ops-empty">Tidak ada kontak atau pesan yang cocok.</p>
          )}
        </div>
      </aside>
      <section className="z-chat-content" aria-label="Area obrolan">
        {thread ? (
          <>
            <header className="z-chat-heading">
              <button
                className="z-chat-back"
                aria-label="Kembali ke daftar chat"
                onClick={() => open("")}
              >
                <ArrowLeft size={20} />
              </button>
              {avatar(peers(thread)[0])}
              <div>
                <h3>{names(thread)}</h3>
                <small>
                  {user.role === "admin"
                    ? "Akses Super Admin · seluruh percakapan"
                    : "Percakapan pembeli, toko, dan mitra"}
                </small>
              </div>
            </header>
            <div
              className="z-chat-messages"
              role="log"
              aria-label="Pesan percakapan"
              aria-live="polite"
            >
              {!thread.messages.length && (
                <p className="ops-empty">
                  Sapa kontak Anda untuk memulai percakapan.
                </p>
              )}
              {thread.messages.map((m) => (
                <article
                  key={m.id}
                  className={
                    "z-chat-bubble " + (m.sender === user.id ? "mine" : "")
                  }
                >
                  <small>
                    {accounts.find((a) => a.id === m.sender)?.name ||
                      "Akun Zeta"}
                  </small>
                  {m.text && <p>{m.text}</p>}
                  {m.image && (
                    <a href={m.image} target="_blank" rel="noreferrer">
                      <img src={m.image} alt="Foto dalam percakapan" />
                    </a>
                  )}
                  <time>
                    {new Date(m.at).toLocaleString("id-ID", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </article>
              ))}
              <div ref={end} />
            </div>
            <form className="z-chat-compose" onSubmit={send}>
              {error && <p role="alert">{error}</p>}
              {photo && (
                <div className="z-chat-photo">
                  <img src={photo} alt="Foto siap dikirim" />
                  <button
                    type="button"
                    aria-label="Hapus foto dari pesan"
                    onClick={() => setPhoto("")}
                  >
                    <X size={16} />
                  </button>
                </div>
              )}
              <textarea
                aria-label="Tulis pesan"
                placeholder="Tulis pesan untuk kontak ini…"
                value={text}
                maxLength={4000}
                onChange={(e) => setText(e.target.value)}
              />
              <div className="z-compose-actions">
                <label className="z-photo-button">
                  <ImagePlus size={21} />
                  <span>{busy ? "Memproses foto…" : "Kirim foto"}</span>
                  <input
                    aria-label="Kirim foto di chat"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busy}
                    onChange={(e) => {
                      attach(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy || (!text.trim() && !photo)}
                >
                  <Send size={17} /> Kirim
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="z-chat-welcome">
            <MessageCircle size={52} />
            <h2>Percakapan Anda, di sini</h2>
            <p>
              Pilih kontak di sebelah kiri untuk bertanya, mengatur pengiriman,
              atau mengirim foto.
            </p>
            {user.role === "admin" && (
              <small>
                Super Admin dapat memantau dan membalas seluruh percakapan.
              </small>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
