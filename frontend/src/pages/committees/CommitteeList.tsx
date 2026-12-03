// SCR-17 Profil Kepanitiaan Proker Utama (FSD-2.20) — Template B
// Data: GET /events?main_only=true (maks. 3 proker utama per periode) · GET /events/:id (panitia)
// Proker utama ditandai di menu Kegiatan (isian "Proker Utama"); halaman ini menampilkan profil kepanitiaannya.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/shared/PageHeader';
import { Alert, Badge, Button, Card, InfoGrid, Table } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { rentang, typeLabel, type EventDetail, type EventRow } from '@/lib/events';
import { rupiah } from '@/lib/format';

export default function CommitteeList() {
  const nav = useNavigate();
  const { data: programs, error } = useFetch<EventRow[]>('/events?main_only=true');
  const [selId, setSelId] = useState<string | null>(null);
  useEffect(() => {
    if (!selId && programs?.length) setSelId(programs[0].event_id);
  }, [programs, selId]);
  const { data: detail } = useFetch<EventDetail>(selId ? `/events/${selId}` : null);

  const slots = [1, 2, 3].map((n) => programs?.find((p) => p.program_order === n) ?? null);

  return (
    <>
      <PageHeader
        code="SCR-17"
        eyebrow="Kepengurusan"
        title="Profil Kepanitiaan Proker Utama"
        subtitle="Maksimal 3 program kerja utama per periode. Tandai proker utama lewat menu Kegiatan."
        actions={<Button variant="secondary" onClick={() => nav('/events')}>Kelola di Kegiatan →</Button>}
      />
      {error && <Alert tone="error">{error.message}</Alert>}
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {slots.map((p, i) =>
          p ? (
            <button key={i} type="button" onClick={() => setSelId(p.event_id)} className={`glass p-5 text-left transition ${selId === p.event_id ? 'ring-2 ring-brand-300' : 'hover:-translate-y-0.5'}`}>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-ink/55">PROKER {i + 1}</span>
                <Badge status={p.status} />
              </div>
              <p className="mt-2 font-display text-xl">{p.event_name}</p>
              <p className="mt-1 text-xs text-ink/60">
                {rentang(p.start_at, p.end_at)} · Ketua: {p.pic_name}
              </p>
            </button>
          ) : (
            <div key={i} className="glass border-dashed p-5 text-ink/45">
              <span className="font-mono text-[11px]">PROKER {i + 1}</span>
              <p className="mt-2 text-sm">Belum ditentukan</p>
            </div>
          ),
        )}
      </div>
      {detail && (
        <Card title={detail.event_name}>
          <InfoGrid
            items={[
              { label: 'Jenis', value: typeLabel(detail.event_type) },
              { label: 'Periode', value: detail.period_name },
              { label: 'Waktu', value: rentang(detail.start_at, detail.end_at) },
              { label: 'Ketua / Kontak', value: `${detail.pic_name}${detail.pic_phone ? ` · ${detail.pic_phone}` : ''}` },
              { label: 'Anggaran', value: detail.budget == null ? '—' : rupiah(Number(detail.budget)) },
              { label: 'Status LPJ', value: detail.report_status ?? 'Belum diajukan' },
            ]}
          />
          <div className="mt-5 space-y-2">
            <p className="field-label">Anggota Panitia ({detail.committee.length})</p>
            <Table
              rows={detail.committee}
              rowKey={(m, i) => m.member_name + i}
              empty="Belum ada panitia. Tambahkan lewat menu Kegiatan."
              columns={[
                { header: 'Nama', cell: (m) => <span className="font-medium text-ink">{m.member_name}</span> },
                { header: 'Jabatan', cell: (m) => m.committee_role },
                { header: 'Seksi', cell: (m) => m.section ?? '—' },
                { header: 'Telepon', cell: (m) => <span className="font-mono text-[12.5px]">{m.phone ?? '—'}</span> },
              ]}
            />
          </div>
        </Card>
      )}
    </>
  );
}
