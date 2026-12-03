// Pembantu halaman Liturgi: label jenis ibadah, tampilan waktu WIB, konversi input datetime-local.
export const WORSHIP_TYPES = [
  { value: 'MISA', label: 'Misa' },
  { value: 'IBADAH', label: 'Ibadah' },
  { value: 'DOA', label: 'Doa' },
  { value: 'LAINNYA', label: 'Lainnya' },
];
export const worshipLabel = (v: string) => WORSHIP_TYPES.find((w) => w.value === v)?.label ?? v;

export const scheduleTone = (s: string): 'green' | 'amber' | 'slate' => (s === 'TERBIT' ? 'green' : s === 'DRAFT' ? 'amber' : 'slate');

const TZ = 'Asia/Jakarta';

/** "Min, 29/11 08.00" (WIB) */
export const waktuWib = (iso: string) =>
  new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ })
    .format(new Date(iso))
    .replace(',', '');

/** ISO -> nilai untuk <input type="datetime-local"> dalam WIB */
export const toInput = (iso: string) =>
  new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TZ })
    .format(new Date(iso))
    .replace(' ', 'T');

/** nilai datetime-local (WIB) -> ISO dengan offset eksplisit, supaya server (UTC) tidak menggeser jam */
export const fromInput = (v: string) => `${v}:00+07:00`;

/** pesan error + rincian validasi dari backend */
export const errText = (e: { message: string; details?: Record<string, string[]> | null }) =>
  [e.message, ...Object.values(e.details ?? {}).flat()].join(' — ');
