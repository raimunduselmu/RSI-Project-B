// SCR-11 bagian 2 — Pemakaian Internal yang sedang berlangsung (FSD-2.13)
// Data: GET /usage-reports?status=BERLANGSUNG · GET /usage-reports/:id (daftar aset) · POST /usage-reports/:id/finish
// Sarpras/PHT/Admin melihat semua; pengurus lain hanya laporannya sendiri (diatur backend).
import { useState } from 'react';
import { Alert, Badge, Button, Card, Input, Select } from '@/components/ui';
import { usePaged, qs } from '@/hooks/usePaged';
import { api, ApiError } from '@/lib/api';
import { tanggalJam } from '@/lib/format';

interface UsageRow {
  report_id: string;
  reporter_name: string;
  division: string;
  activity_name: string;
  room_name: string | null;
  start_at: string;
  planned_end_at: string;
  is_overdue: number | boolean;
  asset_count: number;
}
interface UsageItem {
  asset_id: string;
  asset_code: string;
  asset_name: string;
}
type Condition = 'BAIK' | 'RUSAK';

/** Status di database tetap BERLANGSUNG; "Terjadwal" = waktu mulai belum tiba */
const belumMulai = (u: UsageRow) => new Date(u.start_at).getTime() > Date.now();

/** refreshKey: naikkan setelah laporan baru dikirim agar daftar ikut diperbarui */
export default function UsageActive({ refreshKey = 0 }: { refreshKey?: number }) {
  const list = usePaged<UsageRow>(`/usage-reports${qs({ status: 'BERLANGSUNG', per_page: 50, r: refreshKey })}`);
  const [open, setOpen] = useState<UsageRow | null>(null);
  const [items, setItems] = useState<UsageItem[]>([]);
  const [cond, setCond] = useState<Record<string, Condition>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [extending, setExtending] = useState<UsageRow | null>(null);
  const [newEnd, setNewEnd] = useState('');

  const pick = async (u: UsageRow) => {
    setError(null);
    setNotice(null);
    setOpen(u);
    setItems([]);
    setCond({});
    if (u.asset_count > 0) {
      try {
        const d = await api.get<{ items: UsageItem[] }>(`/usage-reports/${u.report_id}`);
        setItems(d.items ?? []);
      } catch (e) {
        setError(e as ApiError);
      }
    }
  };

  /** Perpanjang jam selesai; bentrok dengan jadwal lain ditolak server (ERR-LOAN-01) */
  const extend = async () => {
    if (!extending || !newEnd) return;
    setBusy(true);
    setError(null);
    try {
      await api.post(`/usage-reports/${extending.report_id}/extend`, { planned_end_at: new Date(newEnd).toISOString() });
      setNotice(`Jam selesai "${extending.activity_name}" diperpanjang.`);
      setExtending(null);
      setNewEnd('');
      list.reload();
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    if (!open) return;
    setBusy(true);
    setError(null);
    try {
      await api.post(`/usage-reports/${open.report_id}/finish`, {
        items: items.map((i) => ({ asset_id: i.asset_id, condition_after: cond[i.asset_id] ?? 'BAIK' })),
      });
      setNotice(`Pemakaian "${open.activity_name}" selesai. Aset kembali tersedia.`);
      setOpen(null);
      list.reload();
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={`Pemakaian Terjadwal & Berlangsung${list.meta ? ` (${list.meta.total})` : ''}`}>
      <div className="space-y-4">
        {notice && <Alert tone="success">{notice}</Alert>}
        {list.error && <Alert tone="error">{list.error.message}</Alert>}
        {!list.loading && list.rows.length === 0 && <p className="text-sm text-ink/60">Tidak ada pemakaian yang terjadwal atau sedang berlangsung.</p>}
        {list.rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left font-mono text-[11px] uppercase tracking-wide text-ink/50">
                <tr>
                  <th className="p-2">Kegiatan</th>
                  <th className="p-2">Penanggung Jawab</th>
                  <th className="p-2">Ruangan / Aset</th>
                  <th className="p-2">Waktu</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {list.rows.map((u) => (
                  <tr key={u.report_id} className="border-t border-slate-900/[0.06]">
                    <td className="p-2 font-medium text-ink">{u.activity_name}</td>
                    <td className="p-2">
                      {u.reporter_name}
                      <span className="block text-xs text-ink/55">{u.division}</span>
                    </td>
                    <td className="p-2">
                      {u.room_name ?? '—'}
                      {u.asset_count > 0 && <span className="block text-xs text-ink/55">{u.asset_count} aset</span>}
                    </td>
                    <td className="whitespace-nowrap p-2 font-mono text-[12px]">
                      {tanggalJam(u.start_at)} – {tanggalJam(u.planned_end_at)}
                      <span className="ml-2 align-middle">
                        {belumMulai(u) ? <Badge status="TERJADWAL" tone="blue" /> : !u.is_overdue && <Badge status="BERLANGSUNG" tone="green" />}
                      </span>
                      {Boolean(u.is_overdue) && (
                        <span className="ml-2 align-middle">
                          <Badge status="TERLAMBAT" tone="red" />
                        </span>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {belumMulai(u) ? (
                        <span className="text-xs text-ink/55">Bisa diselesaikan setelah mulai</span>
                      ) : (
                        <span className="inline-flex gap-2">
                          <Button size="sm" variant="secondary" onClick={() => { setError(null); setNotice(null); setOpen(null); setExtending(u); setNewEnd(''); }}>
                            Perpanjang
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => { setExtending(null); pick(u); }}>
                            Selesai
                          </Button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {extending && (
          <div className="space-y-3 rounded-xl border border-slate-900/[0.08] p-4">
            <p className="font-medium text-ink">Perpanjang: {extending.activity_name}</p>
            <p className="text-xs text-ink/55">Jam selesai sekarang: {tanggalJam(extending.planned_end_at)}. Jam baru harus lebih akhir dan tidak boleh bentrok dengan jadwal lain.</p>
            {error && <Alert tone="error">{error.message}</Alert>}
            <Input label="Jam selesai baru" type="datetime-local" value={newEnd} onChange={(e) => setNewEnd(e.target.value)} />
            <div className="flex gap-2">
              <Button loading={busy} onClick={extend} disabled={!newEnd}>
                Simpan Perpanjangan
              </Button>
              <Button variant="ghost" onClick={() => setExtending(null)}>
                Batal
              </Button>
            </div>
          </div>
        )}

        {open && (
          <div className="space-y-3 rounded-xl border border-slate-900/[0.08] p-4">
            <p className="font-medium text-ink">Selesaikan: {open.activity_name}</p>
            {error && <Alert tone="error">{error.message}</Alert>}
            {items.length > 0 ? (
              <div className="space-y-2">
                <p className="text-sm text-ink/60">Kondisi setiap aset setelah dipakai:</p>
                {items.map((i) => (
                  <div key={i.asset_id} className="grid items-center gap-3 sm:grid-cols-[1fr_200px]">
                    <span className="text-sm">
                      <span className="font-mono text-[12px]">{i.asset_code}</span> — {i.asset_name}
                    </span>
                    <Select
                      value={cond[i.asset_id] ?? 'BAIK'}
                      onChange={(e) => setCond((c) => ({ ...c, [i.asset_id]: e.target.value as Condition }))}
                      options={['BAIK', 'RUSAK']}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink/60">Hanya ruangan yang dipakai; tidak ada aset yang perlu dicek.</p>
            )}
            <div className="flex gap-2">
              <Button loading={busy} onClick={finish}>
                Tandai Selesai
              </Button>
              <Button variant="ghost" onClick={() => setOpen(null)}>
                Batal
              </Button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
