// SCR-03 Dashboard Internal (FSD-2.2, 2.21, 2.40) — Template F
// Data (backend sudah jadi): GET /assets?status=…&per_page=1 (pakai meta.total) · GET /loans?status=MENUNGGU
// Panel pemeliharaan: GET /maintenance-schedules?is_active=true&due_within_days=14 (termasuk yang terlambat).
import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { DashboardPage, ListPanel } from '@/components/templates';
import { Alert, Badge } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { qs, usePaged } from '@/hooks/usePaged';
import { tanggal, tanggalJam } from '@/lib/format';
import type { LoanRow } from '@/lib/types';

const greeting = () => {
  const h = new Date().getHours();
  return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
};

interface MaintRow {
  schedule_id: string;
  asset_code: string;
  asset_name: string;
  task_name: string;
  next_due_date: string;
  due_state: 'TERLAMBAT' | 'SEGERA' | 'TERJADWAL' | 'NONAKTIF';
}
const DUE_TONE = { TERLAMBAT: 'red', SEGERA: 'amber', TERJADWAL: 'slate', NONAKTIF: 'slate' } as const;

type Counts = { total: number; TERSEDIA: number; DIPINJAM: number; PEMELIHARAAN: number; HILANG: number };
const STATUS_KEYS = ['TERSEDIA', 'DIPINJAM', 'PEMELIHARAAN', 'HILANG'] as const;

/** Jumlah aset per status, diambil dari meta.total tiap filter (1 baris per permintaan). */
function useAssetCounts() {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => {
    const total = (status?: string) => api.page(`/assets${qs({ status, per_page: 1 })}`).then((r) => r.meta.total);
    Promise.all([total(), ...STATUS_KEYS.map((s) => total(s))])
      .then(([t, ...rest]) => setCounts({ total: t, ...Object.fromEntries(STATUS_KEYS.map((k, i) => [k, rest[i]])) } as Counts))
      .catch((e) => setError(e as ApiError));
  }, []);
  return { counts, error };
}

export default function Dashboard() {
  const { user, hasRole } = useAuth();
  const first = user?.full_name.split(' ')[0] ?? '';
  const today = new Intl.DateTimeFormat('id-ID', { dateStyle: 'full' }).format(new Date());
  const canSeeLoans = hasRole('Sarpras', 'PHT');

  const { counts, error } = useAssetCounts();
  const loans = usePaged<LoanRow>(canSeeLoans ? `/loans${qs({ status: 'MENUNGGU', per_page: 5 })}` : null);
  const maint = usePaged<MaintRow>(`/maintenance-schedules${qs({ is_active: 'true', due_within_days: 14, per_page: 5 })}`);
  const n = (v?: number) => (counts ? v ?? 0 : error ? '—' : '…');

  return (
    <DashboardPage
      code="SCR-03"
      eyebrow="Dashboard"
      title={
        <>
          {greeting()}, <em className="text-ember-600">{first}</em>
        </>
      }
      subtitle={`Ringkasan Sarana Prasarana hari ini, ${today}.`}
      topSlot={error && <Alert tone="error">Gagal memuat ringkasan aset: {error.message}</Alert>}
      statsTitle="Ringkasan Aset"
      stats={[
        { label: 'Total Aset', value: n(counts?.total) },
        { label: 'Tersedia', value: n(counts?.TERSEDIA), tone: 'green' },
        { label: 'Dipinjam', value: n(counts?.DIPINJAM), tone: 'brand' },
        { label: 'Pemeliharaan', value: n(counts?.PEMELIHARAAN), tone: 'amber' },
        { label: 'Hilang', value: n(counts?.HILANG), tone: 'ember' },
      ]}
    >
      {canSeeLoans && (
        <ListPanel
          no={2}
          title={`Pengajuan Menunggu${loans.meta ? ` (${loans.meta.total})` : ''}`}
          to="/admin/loans"
          items={
            loans.loading
              ? [{ key: 'l', title: <span className="text-ink/50">Memuat…</span> }]
              : loans.error
                ? [{ key: 'e', title: <span className="text-rose-600">{loans.error.message}</span> }]
                : loans.rows.length === 0
                  ? [{ key: '0', title: <span className="text-ink/50">Tidak ada pengajuan yang menunggu.</span> }]
                  : loans.rows.map((l) => ({
                      key: l.loan_id,
                      title: <span className="font-mono">{l.loan_code}</span>,
                      subtitle: `${l.borrower_name}${l.borrower_org ? ` · ${l.borrower_org}` : ''} · ${l.request_type === 'RUANGAN' ? l.room_name : l.asset_names}`,
                      right: <Badge status={l.status} />,
                      meta: tanggalJam(l.start_at),
                    }))
          }
        />
      )}
      <ListPanel
        no={3}
        title={`Pemeliharaan Jatuh Tempo${maint.meta ? ` (${maint.meta.total})` : ''}`}
        to="/maintenance"
        items={
          maint.loading
            ? [{ key: 'l', title: <span className="text-ink/50">Memuat…</span> }]
            : maint.error
              ? [{ key: 'e', title: <span className="text-rose-600">{maint.error.message}</span> }]
              : maint.rows.length === 0
                ? [{ key: '0', title: <span className="text-ink/50">Tidak ada pemeliharaan yang jatuh tempo dalam 14 hari.</span> }]
                : maint.rows.map((m) => ({
                    key: m.schedule_id,
                    title: m.asset_name,
                    subtitle: `${m.task_name} · ${m.asset_code}`,
                    right: <Badge status={m.due_state} tone={DUE_TONE[m.due_state]} />,
                    meta: tanggal(m.next_due_date),
                  }))
        }
      />
    </DashboardPage>
  );
}
