// Tipe & utilitas bersama modul Kegiatan (FSD-2.20, 2.29–2.31)
export interface EventRow {
  event_id: string;
  period_id: number;
  period_name: string;
  event_name: string;
  event_type: 'ROHANI' | 'SOSIAL' | 'RAPAT' | 'LAINNYA';
  description: string | null;
  location: string | null;
  start_at: string;
  end_at: string;
  pic_name: string;
  pic_phone: string | null;
  budget: number | null;
  quota: number | null;
  registration_deadline: string | null;
  is_public: boolean;
  program_order: number | null;
  status: 'DRAFT' | 'TERBIT' | 'SELESAI' | 'DIBATALKAN';
  registered: number;
  attended: number;
  committee_count: number;
  report_status: string | null;
}
export interface CommitteeMember {
  member_name: string;
  committee_role: string;
  section: string | null;
  phone: string | null;
}
export interface EventDetail extends EventRow {
  committee: CommitteeMember[];
}

export const EVENT_TYPES = [
  { value: 'ROHANI', label: 'Rohani' },
  { value: 'SOSIAL', label: 'Sosial' },
  { value: 'RAPAT', label: 'Rapat' },
  { value: 'LAINNYA', label: 'Lainnya' },
];
export const typeLabel = (v: string) => EVENT_TYPES.find((t) => t.value === v)?.label ?? v;

/** Rentang tanggal WIB ringkas: 05/12 07.00 – 06/12/2026 15.00 */
export function rentang(start: string, end: string) {
  const f = (iso: string, withYear: boolean) =>
    new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: '2-digit', ...(withYear ? { year: 'numeric' } : {}), hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  return `${f(start, false)} – ${f(end, true)}`;
}
/** ISO (UTC) → nilai input datetime-local WIB, dan sebaliknya */
export const toLocal = (iso: string | null | undefined) => (iso ? new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString().slice(0, 16) : '');
export const fromLocal = (v: string) => (v ? `${v}:00+07:00` : '');
