// SCR-16 Laporan Inventaris (FSD-2.19) — Template F
// Data: GET /reports/inventory?report_type&period_id&date_from&date_to&category_id
//       GET /reports/inventory/export?...&format=PDF|XLSX (Sarpras/Admin, BR-44; tercatat DATA_EXPORTED, BR-45)
import { useState, type ReactNode } from 'react';
import { DashboardPage } from '@/components/templates';
import { Alert, Badge, Button, Card, Input, Segmented, Select, Table } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useFetch } from '@/hooks/useFetch';
import { qs } from '@/hooks/usePaged';
import { ApiError, BASE } from '@/lib/api';
import { rupiah, tanggal, tanggalJam } from '@/lib/format';
import type { Category } from '@/lib/types';

type ReportType = 'INVENTARIS' | 'PEMINJAMAN' | 'PEMELIHARAAN' | 'INSIDEN';
type Row = Record<string, unknown>;
type Summary = Record<string, unknown>;

interface ReportData {
  report_type: ReportType;
  range: { from: string; to: string; label: string } | null;
  summary: Summary;
  by_category?: Row[];
  rows: Row[];
}
interface Period {
  period_id: number;
  period_name: string;
  status?: string;
}

const TYPES: { value: ReportType; label: string }[] = [
  { value: 'INVENTARIS', label: 'Inventaris (posisi saat ini)' },
  { value: 'PEMINJAMAN', label: 'Peminjaman' },
  { value: 'PEMELIHARAAN', label: 'Pemeliharaan' },
  { value: 'INSIDEN', label: 'Kehilangan & Kerusakan' },
];

const n = (v: unknown) => Number(v ?? 0);
const s = (v: unknown) => (v == null || v === '' ? '—' : String(v));
const tgl = (v: unknown) => (v ? tanggal(String(v)) : '—');

/** Kolom tabel rincian per jenis laporan (mengikuti kolom ekspor di backend) */
const COLUMNS: Record<ReportType, { header: string; cell: (r: Row) => ReactNode; align?: 'right' }[]> = {
  INVENTARIS: [
    { header: 'Kode', cell: (r) => <span className="font-mono text-[12px]">{s(r.asset_code)}</span> },
    { header: 'Nama Aset', cell: (r) => <span className="font-medium text-ink">{s(r.asset_name)}</span> },
    { header: 'Kategori', cell: (r) => s(r.category_name) },
    { header: 'Kondisi', cell: (r) => <Badge status={s(r.asset_condition)} /> },
    { header: 'Status', cell: (r) => <Badge status={s(r.status)} /> },
    { header: 'Nilai', cell: (r) => (r.acquisition_value == null ? '—' : rupiah(n(r.acquisition_value))), align: 'right' },
    { header: 'Dipakai', cell: (r) => `${n(r.frekuensi_pemanfaatan)}×`, align: 'right' },
  ],
  PEMINJAMAN: [
    { header: 'Kode', cell: (r) => <span className="font-mono text-[12px]">{s(r.loan_code)}</span> },
    { header: 'Peminjam', cell: (r) => s(r.borrower_name) },
    { header: 'Ruangan / Aset', cell: (r) => s(r.objek) },
    { header: 'Waktu', cell: (r) => (r.start_at ? tanggalJam(String(r.start_at)) : '—') },
    { header: 'Status', cell: (r) => <Badge status={s(r.status)} /> },
  ],
  PEMELIHARAAN: [
    { header: 'Tanggal', cell: (r) => tgl(r.performed_date) },
    { header: 'Aset', cell: (r) => `${s(r.asset_code)} — ${s(r.asset_name)}` },
    { header: 'Tugas', cell: (r) => s(r.task_name) },
    { header: 'Pelaksana', cell: (r) => s(r.performed_by) },
    { header: 'Hasil', cell: (r) => <Badge status={s(r.result_condition)} /> },
  ],
  INSIDEN: [
    { header: 'Tanggal', cell: (r) => tgl(r.occurred_date) },
    { header: 'Aset', cell: (r) => `${s(r.asset_code)} — ${s(r.asset_name)}` },
    { header: 'Jenis', cell: (r) => <Badge status={s(r.incident_type)} /> },
    { header: 'Status', cell: (r) => <Badge status={s(r.status)} /> },
    { header: 'Penanggung Jawab', cell: (r) => s(r.responsible_name) },
  ],
};

/** Kartu ringkasan per jenis laporan, dari field `summary` respons backend */
function statsFor(type: ReportType, sm: Summary | undefined) {
  const g = (k: string) => n(sm?.[k]);
  const sub = (k: string) => (sm?.[k] ?? {}) as Record<string, unknown>;
  if (!sm) return [{ label: 'Memuat…', value: '—' }];
  if (type === 'INVENTARIS') {
    const st = sub('status');
    return [
      { label: 'Total Aset', value: g('total_aset') },
      { label: 'Tersedia', value: n(st.tersedia), tone: 'green' as const },
      { label: 'Dipinjam / Digunakan', value: n(st.dipinjam) + n(st.digunakan), tone: 'brand' as const },
      { label: 'Pemeliharaan', value: n(st.pemeliharaan), tone: 'amber' as const },
      { label: 'Hilang', value: n(st.hilang), tone: 'ember' as const },
    ];
  }
  if (type === 'PEMINJAMAN') {
    const ps = sub('per_status');
    const pi = sub('pemakaian_internal');
    const pg = sub('pengembalian');
    return [
      { label: 'Total Pengajuan', value: g('total_pengajuan') },
      { label: 'Disetujui / Selesai', value: n(ps.DISETUJUI) + n(ps.DIAMBIL) + n(ps.SELESAI), tone: 'green' as const },
      { label: 'Tepat Waktu', value: n(pg.tepat_waktu), tone: 'green' as const },
      { label: 'Terlambat', value: n(pg.terlambat) + n(pg.terlambat_belum_kembali), sub: `${n(pg.terlambat_belum_kembali)} belum kembali`, tone: 'ember' as const },
      { label: 'Menunggu', value: n(ps.MENUNGGU), tone: 'amber' as const },
      { label: 'Ditolak / Batal', value: n(ps.DITOLAK) + n(ps.DIBATALKAN), tone: 'ember' as const },
      { label: 'Pemakaian Internal', value: n(pi.total), sub: `${n(pi.selesai)} selesai`, tone: 'brand' as const },
    ];
  }
  if (type === 'PEMELIHARAAN') {
    return [
      { label: 'Pelaksanaan', value: g('total_pelaksanaan') },
      { label: 'Jadwal Aktif', value: g('jadwal_aktif'), tone: 'brand' as const },
      { label: 'Jadwal Terlambat', value: g('jadwal_terlambat'), tone: 'ember' as const },
    ];
  }
  return [
    { label: 'Total Laporan', value: g('total_laporan') },
    { label: 'Hilang', value: g('hilang'), tone: 'ember' as const },
    { label: 'Rusak', value: g('rusak'), tone: 'amber' as const },
    { label: 'Dalam Proses', value: g('dilaporkan') + g('diproses'), tone: 'brand' as const },
    { label: 'Selesai', value: g('selesai'), tone: 'green' as const },
  ];
}

export default function InventoryReport() {
  const { hasRole } = useAuth();
  const canExport = hasRole('Sarpras'); // Admin otomatis lolos (BR-44)

  const [type, setType] = useState<ReportType>('INVENTARIS');
  const [periodId, setPeriodId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [fmt, setFmt] = useState<'PDF' | 'XLSX'>('PDF');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const { data: categories } = useFetch<Category[]>('/asset-categories?all=1');
  const { data: periods } = useFetch<Period[]>('/periods');

  // Inventaris = posisi saat ini, jadi filter waktu hanya berlaku untuk jenis lain.
  const timed = type !== 'INVENTARIS';
  const params = {
    report_type: type,
    period_id: timed && !dateFrom && !dateTo ? periodId : '',
    date_from: timed ? dateFrom : '',
    date_to: timed ? dateTo : '',
    category_id: categoryId,
  };
  const { data, loading, error } = useFetch<ReportData>(`/reports/inventory${qs(params)}`);

  const doExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const res = await fetch(`${BASE}/reports/inventory/export${qs({ ...params, format: fmt })}`, { credentials: 'include' });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new ApiError(res.status, j.error_code ?? 'ERR-SYS-01', j.message ?? 'Gagal membuat file laporan');
      }
      const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? `laporan-${type.toLowerCase()}.${fmt.toLowerCase()}`;
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setExportError(e instanceof Error ? e.message : 'Gagal membuat file laporan');
    } finally {
      setExporting(false);
    }
  };

  const cur = data && data.report_type === type ? data : undefined;

  return (
    <DashboardPage
      code="SCR-16"
      eyebrow="Sarana Prasarana"
      title="Laporan Inventaris"
      topSlot={
        <Card>
          <div className="space-y-4">
            <div className="grid items-end gap-4 lg:grid-cols-3">
              <Select no={1} label="Jenis Laporan" required value={type} onChange={(e) => setType(e.target.value as ReportType)} options={TYPES} />
              <Select no={2} label="Periode" value={periodId} onChange={(e) => setPeriodId(e.target.value)} disabled={!timed || !!dateFrom || !!dateTo}>
                <option value="">Periode aktif</option>
                {(periods ?? []).map((p) => (
                  <option key={p.period_id} value={p.period_id}>
                    {p.period_name}
                    {p.status === 'AKTIF' ? ' (aktif)' : ''}
                  </option>
                ))}
              </Select>
              <Select no={3} label="Kategori" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Semua kategori</option>
                {(categories ?? []).map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    {c.category_name}
                  </option>
                ))}
              </Select>
            </div>
            {timed && (
              <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Input label="Dari tanggal (opsional)" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
                <Input label="Sampai tanggal (opsional)" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
                <p className="pb-2 text-xs text-ink/55">Kalau tanggal diisi, pilihan periode diabaikan.</p>
              </div>
            )}
            {!timed && <p className="text-xs text-ink/55">Laporan inventaris menampilkan posisi aset saat ini, jadi tidak memakai periode.</p>}
            {canExport && (
              <div className="flex flex-wrap items-end gap-3 border-t border-slate-900/[0.06] pt-4">
                <div className="space-y-1.5">
                  <p className="field-label">Format Ekspor</p>
                  <Segmented value={fmt} onChange={setFmt} options={[{ value: 'PDF', label: 'PDF' }, { value: 'XLSX', label: 'XLSX' }]} />
                </div>
                <Button icon="download" loading={exporting} onClick={doExport}>
                  Ekspor
                </Button>
              </div>
            )}
            {exportError && <Alert tone="error">{exportError}</Alert>}
          </div>
        </Card>
      }
      statsTitle={cur?.range ? cur.range.label : undefined}
      stats={statsFor(type, cur?.summary)}
      panelCols={1}
    >
      {error && <Alert tone="error">{error.message}</Alert>}
      {type === 'INVENTARIS' && (
        <Card title="Ringkasan per Kategori">
          <Table
            rows={cur?.by_category ?? []}
            rowKey={(r) => String(r.category_id)}
            empty={loading ? 'Memuat…' : 'Belum ada aset'}
            columns={[
              { header: 'Kategori', cell: (r) => <span className="font-medium text-ink">{s(r.category_name)}</span> },
              { header: 'Jumlah', cell: (r) => n(r.total), align: 'right' },
              { header: 'Baik', cell: (r) => n(r.kondisi_baik), align: 'right' },
              { header: 'Rusak', cell: (r) => n(r.kondisi_rusak), align: 'right' },
              { header: 'Hilang', cell: (r) => n(r.status_hilang), align: 'right' },
            ]}
          />
        </Card>
      )}
      <Card title={`Rincian${cur ? ` (${cur.rows.length} baris)` : ''}`}>
        <Table
          rows={cur?.rows ?? []}
          rowKey={(_, i) => i}
          empty={loading ? 'Memuat…' : 'Tidak ada data untuk filter ini'}
          columns={COLUMNS[type]}
        />
      </Card>
    </DashboardPage>
  );
}
