// SCR-25 Jadwal Ibadah — versi publik, mode baca (FSD-2.27) — Template J
// Data: GET /liturgy-schedules?month=YYYY-MM (tanpa login → hanya yang TERBIT)
import { useState } from 'react';
import { PublicInfoPage } from '@/components/templates';
import { Alert, Badge, Select } from '@/components/ui';
import { usePaged, qs } from '@/hooks/usePaged';
import { waktuWib, worshipLabel } from '@/lib/liturgy';

interface Row {
  schedule_id: string;
  title: string;
  worship_type: string;
  room_name: string;
  start_at: string;
  worship_order: string | null;
}

// 4 bulan: bulan ini dan 3 bulan berikutnya
const MONTHS = Array.from({ length: 4 }, (_, i) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + i);
  return { value: d.toISOString().slice(0, 7), label: d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) };
});

export default function JadwalIbadah() {
  const [month, setMonth] = useState(MONTHS[0].value);
  const { rows, meta, error } = usePaged<Row>(`/liturgy-schedules${qs({ month, per_page: 100 })}`);
  const next = rows.find((r) => new Date(r.start_at).getTime() >= Date.now());
  const withOrder = rows.filter((r) => r.worship_order).length;

  return (
    <>
    {error && <Alert tone="error">Jadwal ibadah gagal dimuat: {error.message}</Alert>}
    <PublicInfoPage<Row>
      code="SCR-25"
      title="Jadwal Ibadah"
      subtitle="Hanya jadwal yang sudah TERBIT. Tata ibadah ditampilkan bila tersedia."
      stats={[
        { label: 'Ibadah bulan ini', value: meta?.total ?? 0, tone: 'brand' },
        { label: 'Berikutnya', value: next ? waktuWib(next.start_at) : '—', sub: next?.title, tone: 'ember' },
        { label: 'Tata ibadah tersedia', value: withOrder, tone: 'green' },
      ]}
      listTitle="Jadwal Terbit"
      filters={<Select className="!w-44 !py-1.5" value={month} onChange={(e) => setMonth(e.target.value)} options={MONTHS} />}
      rows={rows}
      rowKey={(r) => r.schedule_id}
      columns={[
        { header: 'Tanggal', cell: (r) => <span className="whitespace-nowrap font-mono text-[12.5px]">{waktuWib(r.start_at)}</span> },
        { header: 'Ibadah', cell: (r) => <span className="font-medium text-ink">{r.title}</span> },
        { header: 'Jenis', cell: (r) => worshipLabel(r.worship_type) },
        { header: 'Ruangan', cell: (r) => r.room_name },
        { header: 'Status', cell: () => <Badge status="TERBIT" /> },
        { header: 'Tata Ibadah', align: 'right', cell: (r) => (r.worship_order ? <Badge status="TERSEDIA" /> : <span className="text-ink/40">—</span>) },
      ]}
    />
    </>
  );
}
