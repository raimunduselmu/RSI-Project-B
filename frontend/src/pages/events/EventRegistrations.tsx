// SCR-28 Pendaftaran & Presensi Kegiatan (FSD-2.30) — Template A (versi pengurus)
// Data: GET /events/:id · GET /events/:id/registrations?q&attended · PATCH /events/:id/registrations/:regId (presensi)
//       GET /events/:id/registrations/export?format=PDF|XLSX
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { TablePage } from '@/components/templates';
import { Alert, Badge, Button, StatCard } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { qs } from '@/hooks/usePaged';
import { api, ApiError, BASE } from '@/lib/api';
import type { EventDetail } from '@/lib/events';

interface Reg {
  registration_id: string;
  reg_code: string;
  participant_name: string;
  participant_phone: string;
  participant_email: string | null;
  status: 'TERDAFTAR' | 'DIBATALKAN';
  attended: boolean;
}

export default function EventRegistrations() {
  const { id = '' } = useParams();
  const { data: ev, reload: reloadEvent } = useFetch<EventDetail>(`/events/${id}`);
  const [q, setQ] = useState('');
  const [att, setAtt] = useState('');
  const { data: rows, error, reload } = useFetch<Reg[]>(`/events/${id}/registrations${qs({ q, attended: att })}`);
  const [actError, setActError] = useState<string | null>(null);

  const toggle = async (r: Reg, attended: boolean) => {
    setActError(null);
    try {
      await api.patch(`/events/${id}/registrations/${r.registration_id}`, { attended });
      reload();
      reloadEvent();
    } catch (e) {
      setActError(e instanceof ApiError ? e.message : 'Gagal menyimpan presensi');
    }
  };

  const registered = Number(ev?.registered ?? 0);
  const canAttend = ev?.status === 'TERBIT' || ev?.status === 'SELESAI';

  return (
    <TablePage<Reg>
      code="SCR-28"
      eyebrow={`Kegiatan / ${ev?.event_name ?? '…'}`}
      title="Pendaftaran & Presensi"
      subtitle="Status kehadiran hanya diisi panitia/pengurus."
      actions={
        <>
          <Button variant="secondary" icon="download" onClick={() => window.open(`${BASE}/events/${id}/registrations/export?format=PDF`, '_blank')}>Ekspor PDF</Button>
          <Button variant="secondary" icon="download" onClick={() => window.location.assign(`${BASE}/events/${id}/registrations/export?format=XLSX`)}>Ekspor Excel</Button>
        </>
      }
      topSlot={
        <div className="space-y-3">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Terdaftar" value={ev?.quota ? `${registered} / ${ev.quota}` : registered} tone="brand" />
            <StatCard label="Hadir" value={Number(ev?.attended ?? 0)} tone="green" />
            <StatCard label="Sisa Kuota" value={ev?.quota ? Math.max(0, ev.quota - registered) : 'Tanpa batas'} />
          </div>
          {!ev?.is_public && ev && <Alert tone="info">Pendaftaran publik untuk kegiatan ini belum dibuka (atur di menu Kegiatan).</Alert>}
          {!canAttend && ev && <Alert tone="info">Presensi bisa diisi setelah kegiatan diterbitkan.</Alert>}
          {(error || actError) && <Alert tone="error">{actError ?? error?.message}</Alert>}
        </div>
      }
      filters={
        <>
          <input className="field" placeholder="Cari nama / kode REG…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="field" value={att} onChange={(e) => setAtt(e.target.value)}>
            <option value="">Semua kehadiran</option>
            <option value="true">Hadir</option>
            <option value="false">Belum hadir</option>
          </select>
        </>
      }
      filtersClassName="md:grid-cols-[2fr_1fr]"
      rows={rows ?? []}
      rowKey={(r) => r.registration_id}
      columns={[
        { header: 'Kode', cell: (r) => <span className="whitespace-nowrap font-mono text-[12.5px] text-brand-700">{r.reg_code}</span> },
        { header: 'Nama Peserta', cell: (r) => <span className="font-medium text-ink">{r.participant_name}</span> },
        { header: 'Telepon', cell: (r) => <span className="font-mono text-[12.5px]">{r.participant_phone}</span> },
        { header: 'Email', cell: (r) => r.participant_email ?? '—' },
        {
          header: 'Kehadiran',
          cell: (r) =>
            r.status === 'DIBATALKAN' ? (
              <Badge status="DIBATALKAN" />
            ) : (
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" className="check" disabled={!canAttend} checked={!!r.attended} onChange={(e) => toggle(r, e.target.checked)} />
                {r.attended ? <Badge status="HADIR" /> : <span className="text-ink/50">Belum</span>}
              </label>
            ),
        },
      ]}
    />
  );
}
