// SCR-15 Dashboard Transparansi Donatur (FSD-2.18) — Template J
// Data: GET /public/donor-transparency?donor_name&year&per_page (tanpa login)
import { useState } from 'react';
import { PublicInfoPage } from '@/components/templates';
import { Alert, Badge, Button, Select } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { qs } from '@/hooks/usePaged';
import { rupiah, tanggal } from '@/lib/format';

// Bentuk data MENGIKUTI respons backend (public.service.ts → v_donor_transparency)
interface Asset {
  asset_id: string;
  asset_code: string;
  donor_display: string;
  asset_name: string;
  category_name: string;
  asset_condition: string;
  status: string;
  acquired_date: string;
  loan_count: number;
}
interface Data {
  summary: {
    total_assets: number;
    by_condition: { BAIK: number; RUSAK_RINGAN: number; RUSAK_BERAT: number };
    by_status: { DIPINJAM: number };
    total_utilization: number;
  };
  assets: Asset[];
  financial_summary: { period_id: number; period_name: string; total_public_receipts: number; total_cash_expenses: number }[];
}

const THIS_YEAR = new Date().getFullYear();
const YEARS = [{ value: '', label: 'Semua tahun' }, ...[0, 1, 2].map((i) => ({ value: String(THIS_YEAR - i), label: `Tahun ${THIS_YEAR - i}` }))];

export default function Transparansi() {
  const [name, setName] = useState('');
  const [applied, setApplied] = useState('');
  const [year, setYear] = useState('');
  const { data, error } = useFetch<Data>(`/public/donor-transparency${qs({ donor_name: applied, year, per_page: 100 })}`);

  const s = data?.summary;
  const receipts = (data?.financial_summary ?? []).reduce((a, f) => a + Number(f.total_public_receipts), 0);
  const bad = s ? s.by_condition.RUSAK_RINGAN + s.by_condition.RUSAK_BERAT : 0;
  const rows = data?.assets ?? [];
  // 404 ERR-DATA-01 = belum ada data sama sekali → bukan kesalahan teknis
  const empty = error?.code === 'ERR-DATA-01' || error?.status === 404;

  return (
    <>
      <PublicInfoPage<Asset>
        code="SCR-15"
        title="Transparansi Donatur"
        subtitle="Ringkasan donasi dan aset hasil sumbangan. Identitas donatur hanya tampil bila donatur menyetujui."
        stats={[
          { label: 'Aset Sumbangan', value: s ? `${s.total_assets} unit` : '—', sub: s ? `${s.by_condition.BAIK} baik · ${bad} perlu perbaikan` : undefined, tone: 'brand' },
          { label: 'Sedang Dipinjam', value: s ? `${s.by_status.DIPINJAM} unit` : '—' },
          { label: 'Donasi Uang Publik', value: rupiah(receipts), sub: 'Hanya donasi yang disetujui donatur tampil', tone: 'ember' },
          { label: 'Total Pemanfaatan', value: s ? `${s.total_utilization} kali` : '—', sub: 'Peminjaman aset sumbangan', tone: 'green' },
        ]}
        listTitle="Daftar Aset Sumbangan"
        filters={
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setApplied(name.trim()); }}>
            <input className="field !w-48 !py-1.5" placeholder="Cari nama donatur" value={name} onChange={(e) => setName(e.target.value)} />
            <Select className="!w-36 !py-1.5" value={year} onChange={(e) => setYear(e.target.value)} options={YEARS} />
            <Button type="submit" size="sm" variant="secondary">
              Cari
            </Button>
          </form>
        }
        rows={rows}
        rowKey={(r) => r.asset_id}
        columns={[
          { header: 'Donatur', cell: (r) => <span className="font-medium text-ink">{r.donor_display}</span> },
          { header: 'Aset', cell: (r) => r.asset_name },
          { header: 'Kategori', cell: (r) => r.category_name },
          { header: 'Kondisi', cell: (r) => <Badge status={r.asset_condition} /> },
          { header: 'Status', cell: (r) => <Badge status={r.status} /> },
          { header: 'Diterima', cell: (r) => <span className="whitespace-nowrap font-mono text-[12.5px]">{tanggal(r.acquired_date)}</span> },
          { header: 'Dipinjam', cell: (r) => (r.loan_count > 0 ? `${r.loan_count} kali` : '—'), align: 'right' },
        ]}
      />
      {empty && <Alert tone="info">Belum ada data transparansi{applied ? ' untuk nama tersebut' : ''}.</Alert>}
      {error && !empty && <Alert tone="error">{error.message}</Alert>}
    </>
  );
}
