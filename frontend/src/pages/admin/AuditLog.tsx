// SCR-19 Audit Log (FSD-2.22) — Template C
// Data: GET /admin/audit-logs?user_email&action_type&ip_address&date_from&date_to&page&per_page (hanya baca, append-only)
import { useState } from 'react';
import { PanelSection, ProcessPage } from '@/components/templates';
import { Alert, Badge, Button, Input, Select } from '@/components/ui';
import { usePaged, qs } from '@/hooks/usePaged';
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

const ACTIONS = ['', 'LOGIN_SUCCESS', 'LOGIN_FAILED', 'PASSWORD_RESET_BY_ADMIN', 'SETTING_UPDATED', 'ROLE_CHANGED', 'DATA_EXPORTED', 'DOCUMENT_UPLOADED', 'DOCUMENT_DELETED', 'LABEL_PRINTED'];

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

export default function AuditLog() {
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
          <Input no={1} label="Pengguna (email)" placeholder="email pengguna" value={draft.user_email} onChange={set('user_email')} />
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
