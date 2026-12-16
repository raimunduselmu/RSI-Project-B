// SCR-19 Audit Log (FSD-2.22) — Template C
// Data: GET /admin/audit-logs?user_email&action_type&ip_address&date_from&date_to&page&per_page (hanya baca, append-only)
import { useState } from 'react';
import { PanelSection, ProcessPage } from '@/components/templates';
import { Alert, Badge, Button, Input, Select } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { usePaged, qs } from '@/hooks/usePaged';
import { api, BASE } from '@/lib/api';
import { tanggalJam } from '@/lib/format';

// Bentuk data MENGIKUTI respons backend (view v_audit_detail)
interface Log {
  log_id: string;
  created_at: string;
  user_email: string | null;
  username: string | null;
  full_name: string | null;
  role_names: string | null;
  action_type: string;
  resource_type: string | null;
  resource_id: string | null;
  old_values: string | null;
  new_values: string | null;
  ip_address: string | null;
}

const ACTIONS = ['', 'LOGIN_SUCCESS', 'LOGIN_FAILED', 'PASSWORD_RESET_BY_ADMIN', 'SETTING_UPDATED', 'DATA_EXPORTED', 'DOCUMENT_UPLOADED', 'DOCUMENT_DELETED'];

// Tampilkan JSON dengan rapi; bila bukan JSON tampilkan apa adanya
const pretty = (v: string | null) => {
  if (!v) return '—';
  try {
    return JSON.stringify(JSON.parse(v), null, 2);
  } catch {
    return v;
  }
};

const who = (l: Log) => l.username ?? l.user_email ?? 'sistem';
const objectOf = (l: Log) => (l.resource_type ? `${l.resource_type}${l.resource_id ? ` · ${l.resource_id.slice(0, 8)}` : ''}` : '—');

interface ExportPlan {
  total: number;
  part_size: number;
  parts: { part: number; rows: number; cursor: string | null }[];
}

type Filters = { user_email: string; action_type: string; ip_address: string; date_from: string; date_to: string };

/** Ekspor Excel (SuperAdmin): rentang tanggal wajib (maks 31 hari), dipecah per 20.000 baris */
function ExportPanel({ filters }: { filters: Filters }) {
  const [plan, setPlan] = useState<ExportPlan | null>(null);
  const [busy, setBusy] = useState<number | 'plan' | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const base = { ...filters, user_email: filters.user_email, action_type: filters.action_type, ip_address: filters.ip_address };

  const loadPlan = async () => {
    setErr('');
    setMsg('');
    setPlan(null);
    if (!filters.date_from || !filters.date_to) return setErr('Isi "Dari Tanggal" dan "Sampai Tanggal" lalu klik Terapkan (maks. 31 hari).');
    setBusy('plan');
    try {
      const p = await api.get<ExportPlan>(`/admin/audit-logs/export/plan${qs(base)}`);
      setPlan(p);
      if (p.total === 0) setMsg('Tidak ada data pada rentang ini.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal menyiapkan ekspor');
    } finally {
      setBusy(null);
    }
  };

  const download = async (part: { part: number; cursor: string | null }) => {
    setErr('');
    setBusy(part.part);
    try {
      const res = await fetch(`${BASE}/admin/audit-logs/export${qs({ ...base, part: part.part, cursor: part.cursor ?? '' })}`, { credentials: 'include' });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.message ?? 'Gagal mengunduh bagian ekspor');
      }
      const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? `audit-log-bagian-${part.part}.xlsx`;
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal mengunduh bagian ekspor');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-slate-900/[0.08] p-3 md:col-span-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" loading={busy === 'plan'} onClick={loadPlan}>
          Ekspor Excel…
        </Button>
        <span className="text-xs text-ink/55">Khusus SuperAdmin · sesuai filter di atas · rentang tanggal wajib, maks. 31 hari · dipecah per 20.000 baris.</span>
      </div>
      {err && <Alert tone="error">{err}</Alert>}
      {msg && <p className="text-sm text-ink/60">{msg}</p>}
      {plan && plan.total > 0 && (
        <div className="space-y-1 text-sm">
          <p>
            Total <b>{plan.total.toLocaleString('id-ID')}</b> baris → {plan.parts.length} file.
          </p>
          <div className="flex flex-wrap gap-2">
            {plan.parts.map((p) => (
              <Button key={p.part} size="sm" variant="ghost" loading={busy === p.part} disabled={busy !== null} onClick={() => download(p)}>
                Bagian {p.part} ({p.rows.toLocaleString('id-ID')} baris) ↓
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AuditLog() {
  const { user } = useAuth();
  const isSuper = !!user?.roles.includes('SuperAdmin');
  // Nilai di kolom filter (draf) dan filter yang benar-benar dipakai (diterapkan lewat tombol)
  const [draft, setDraft] = useState({ user_email: '', action_type: '', ip_address: '', date_from: '', date_to: '' });
  const [applied, setApplied] = useState(draft);
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<Log | null>(null);

  const { rows, meta, error, loading } = usePaged<Log>(`/admin/audit-logs${qs({ ...applied, page, per_page: 15 })}`);
  const set = (k: keyof typeof draft) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [k]: e.target.value }));

  const apply = () => {
    setPage(1);
    setSel(null);
    setApplied(draft);
  };
  const reset = () => {
    const empty = { user_email: '', action_type: '', ip_address: '', date_from: '', date_to: '' };
    setDraft(empty);
    setApplied(empty);
    setPage(1);
    setSel(null);
  };

  return (
    <ProcessPage<Log>
      code="SCR-19"
      eyebrow="Administrasi"
      title="Audit Log"
      subtitle="Catatan append-only seluruh aksi penting."
      filters={
        <>
          <Input no={1} label="Username" placeholder="mis. gregorius.pht" value={draft.user_email} onChange={set('user_email')} />
          <Select no={2} label="Jenis Aksi" value={draft.action_type} onChange={set('action_type')} options={ACTIONS.map((a) => ({ value: a, label: a || 'Semua aksi' }))} />
          <Input no={3} label="Dari Tanggal" type="date" value={draft.date_from} onChange={set('date_from')} />
          <Input no={4} label="Sampai Tanggal" type="date" value={draft.date_to} onChange={set('date_to')} hint="Harus setelah tanggal awal" />
          <Input no={5} label="IP" placeholder="mis. 103.23.x.x" value={draft.ip_address} onChange={set('ip_address')} />
          <div className="flex items-end gap-2 md:col-span-3">
            <Button icon="search" onClick={apply}>
              Terapkan
            </Button>
            <Button variant="ghost" onClick={reset}>
              Reset
            </Button>
          </div>
          {isSuper && <ExportPanel filters={applied} />}
        </>
      }
      listTitle={meta ? `Log (${meta.total})` : 'Log'}
      listActions={
        meta && meta.last_page > 1 ? (
          <div className="flex items-center gap-2 text-sm text-ink/70">
            <Button size="sm" variant="ghost" icon="chevronLeft" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Sebelumnya
            </Button>
            <span>
              {meta.current_page} / {meta.last_page}
            </span>
            <Button size="sm" variant="ghost" disabled={page >= meta.last_page} onClick={() => setPage((p) => p + 1)}>
              Berikutnya
            </Button>
          </div>
        ) : undefined
      }
      rows={rows}
      rowKey={(l) => l.log_id}
      selected={sel}
      onSelect={setSel}
      emptyPanel={loading ? 'Memuat…' : error ? error.message : 'Pilih salah satu baris untuk melihat detail perubahan.'}
      columns={[
        { header: 'Waktu', cell: (l) => <span className="whitespace-nowrap font-mono text-[12.5px]">{tanggalJam(l.created_at)}</span> },
        { header: 'Pengguna', cell: (l) => who(l) },
        { header: 'Aksi', cell: (l) => <Badge status={l.action_type} /> },
        { header: 'Objek', cell: (l) => objectOf(l) },
        { header: 'IP', cell: (l) => <span className="font-mono text-[12.5px]">{l.ip_address ?? '—'}</span> },
      ]}
      panel={(l) => (
        <PanelSection title="Detail Perubahan">
          {error && <Alert tone="error">{error.message}</Alert>}
          <p className="mb-3 font-mono text-[11px] text-ink/55">
            {l.action_type} · {objectOf(l)}
          </p>
          <pre className="overflow-x-auto rounded-xl border border-slate-900/[0.08] bg-white p-4 font-mono text-[12px] leading-relaxed text-ink/90">
{`old_values: ${pretty(l.old_values)}
new_values: ${pretty(l.new_values)}
user: ${who(l)}${l.role_names ? ` (${l.role_names})` : ''}
ip: ${l.ip_address ?? '—'}`}
          </pre>
        </PanelSection>
      )}
    />
  );
}
