/**
 * Manajemen peran & hak akses — siapa saja yang berstatus admin, dan
 * apa yang dilakukan tiap admin (dari log aktivitas). Catatan jujur:
 * menambah/menghapus admin tidak bisa dilakukan dari dashboard —
 * pendaftaran menolak peran admin dan endpoint akun tidak mengubah
 * peran; perubahan peran hanya dari server.
 */
import React, { useEffect, useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { LoadingState } from "../../../components/dashboard/LoadingState";
import { formatTanggalJam } from "../../format";
import { namaAkun } from "./helpers";

interface AuditEvent {
  id: number;
  actor_id: string;
  action: string;
  target: string;
  created_at: string;
}

export const PeranAdmin: React.FC = () => {
  const { accounts } = useDashboard();
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState("");

  const admins = useMemo(() => accounts.filter((a) => a.role === "admin"), [accounts]);
  const adminIds = useMemo(() => new Set(admins.map((a) => a.id)), [admins]);

  useEffect(() => {
    let batal = false;
    setMemuat(true);
    fetch("/api/audit?page=1&limit=200", { credentials: "same-origin" })
      .then(async (res) => {
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(typeof j?.error === "string" ? j.error : "Gagal memuat log aktivitas.");
        return j as { events: AuditEvent[] };
      })
      .then((j) => {
        if (!batal) setEvents(Array.isArray(j.events) ? j.events : []);
      })
      .catch((e: unknown) => {
        if (!batal) setGalat(e instanceof Error ? e.message : "Gagal memuat log aktivitas.");
      })
      .finally(() => {
        if (!batal) setMemuat(false);
      });
    return () => {
      batal = true;
    };
  }, []);

  const aktivitasAdmin = useMemo(
    () =>
      events
        .filter((e) => adminIds.has(e.actor_id))
        .sort((a, b) => b.id - a.id)
        .slice(0, 50),
    [events, adminIds],
  );

  const hitungAksi = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of events.filter((x) => adminIds.has(x.actor_id))) {
      m.set(e.actor_id, (m.get(e.actor_id) ?? 0) + 1);
    }
    return m;
  }, [events, adminIds]);

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title="Perubahan peran hanya dari server"
        message="Pendaftaran menolak peran admin dan endpoint akun tidak mengubah peran, jadi admin baru tidak bisa ditambahkan dari dashboard ini. Layar ini menampilkan siapa saja adminnya dan apa yang mereka lakukan."
      />

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">
          Akun admin ({admins.length})
        </h2>
        <DataTable
          columns={[
            { key: "name", label: "Nama", render: (r) => <span className="font-semibold">{r.name}</span> },
            { key: "email", label: "Email", render: (r) => r.email ?? "—" },
            { key: "phone", label: "HP", render: (r) => r.phone ?? "—" },
            { key: "aksi", label: "Aksi tercatat (200 event terakhir)", align: "right", render: (r) => String(hitungAksi.get(r.id) ?? 0) },
          ]}
          rows={admins}
          searchFields={["name", "email"]}
          searchPlaceholder="Cari nama atau email…"
          emptyTitle="Belum ada admin"
        />
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">
          Aktivitas admin (50 terbaru dari 200 event terakhir)
        </h2>
        {memuat ? (
          <LoadingState message="Memuat log aktivitas…" />
        ) : galat ? (
          <AlertBanner tone="error" title="Gagal memuat log aktivitas" message={galat} />
        ) : (
          <DataTable
            columns={[
              { key: "created_at", label: "Waktu", render: (r) => formatTanggalJam(r.created_at) },
              { key: "actor_id", label: "Admin", render: (r) => namaAkun(accounts, r.actor_id) },
              { key: "action", label: "Aksi", render: (r) => String(r.action) },
              { key: "target", label: "Target", render: (r) => String(r.target) },
            ]}
            rows={aktivitasAdmin.map((e) => ({ ...e, id: String(e.id) }))}
            searchFields={["action", "target"]}
            searchPlaceholder="Cari aksi atau target…"
            emptyTitle="Belum ada aktivitas admin tercatat"
            emptyMessage="Aksi admin yang tercatat di audit log akan muncul di sini."
          />
        )}
      </section>
    </div>
  );
};
