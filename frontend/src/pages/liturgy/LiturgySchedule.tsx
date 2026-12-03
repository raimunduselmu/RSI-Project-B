// SCR-25 Jadwal Ibadah & Tata Ibadah (FSD-2.27) — Template C (versi pengurus)
// Data: GET/POST /liturgy-schedules · PATCH /liturgy-schedules/:id · POST /:id/publish · PATCH /:id/worship-order · GET /rooms
import { useState, type FormEvent } from 'react';
import { PanelSection, ProcessPage } from '@/components/templates';
import { Alert, Badge, Button, Input, Select, Textarea } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { usePaged, qs } from '@/hooks/usePaged';
import { api, ApiError } from '@/lib/api';
import { WORSHIP_TYPES, errText, fromInput, scheduleTone, toInput, waktuWib, worshipLabel } from '@/lib/liturgy';

// Bentuk data MENGIKUTI respons backend (liturgy.service.ts)
interface Sched {
  schedule_id: string;
  title: string;
  worship_type: string;
  room_id: number;
  room_name: string;
  start_at: string;
  end_at: string;
  celebrant_name: string | null;
  status: 'DRAFT' | 'TERBIT' | 'BATAL';
  worship_order: string | null;
}
interface Room {
  room_id: number;
  room_name: string;
}

const NEW: Sched = { schedule_id: '', title: '', worship_type: 'MISA', room_id: 0, room_name: '', start_at: '', end_at: '', celebrant_name: null, status: 'DRAFT', worship_order: null };

function SchedulePanel({ s, rooms, onDone }: { s: Sched; rooms: Room[]; onDone: (msg: string) => void }) {
  const isNew = !s.schedule_id;
  const [title, setTitle] = useState(s.title);
  const [type, setType] = useState(s.worship_type);
  const [roomId, setRoomId] = useState(s.room_id ? String(s.room_id) : '');
  const [start, setStart] = useState(s.start_at ? toInput(s.start_at) : '');
  const [end, setEnd] = useState(s.end_at ? toInput(s.end_at) : '');
  const [repeat, setRepeat] = useState('');
  const [order, setOrder] = useState(s.worship_order ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const rid = roomId || String(rooms[0]?.room_id ?? '');
  const locked = s.status === 'BATAL';

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onDone(msg);
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = { title: title.trim(), worship_type: type, room_id: Number(rid), start_at: fromInput(start), end_at: fromInput(end) };
    if (isNew) {
      return run(
        () => api.post('/liturgy-schedules', { ...body, ...(repeat ? { repeat_until: repeat } : {}), ...(order.trim() ? { worship_order: order } : {}) }),
        repeat ? 'Jadwal mingguan dibuat (DRAFT).' : 'Jadwal dibuat (DRAFT).',
      );
    }
    // Satu tombol Simpan: data jadwal + tata ibadah (bila isinya berubah; backend menyimpannya sebagai revisi baru)
    const orderChanged = order.trim() !== '' && order !== (s.worship_order ?? '');
    return run(async () => {
      await api.patch(`/liturgy-schedules/${s.schedule_id}`, body);
      if (orderChanged) await api.patch(`/liturgy-schedules/${s.schedule_id}/worship-order`, { content: order });
    }, orderChanged ? 'Jadwal dan tata ibadah disimpan.' : 'Jadwal diperbarui.');
  };

  return (
    <PanelSection title={isNew ? 'Jadwal Baru' : s.title}>
      <form className="space-y-4" onSubmit={submit}>
        {error && <Alert tone="error">{errText(error)}</Alert>}
        {locked && <Alert tone="info">Jadwal ini sudah dibatalkan dan tidak dapat diubah.</Alert>}
        <div className="grid grid-cols-[1.4fr_1fr] gap-3">
          <Input no={1} label="Judul / Jenis Ibadah" required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} disabled={locked} />
          <Select label="Jenis" value={type} onChange={(e) => setType(e.target.value)} options={WORSHIP_TYPES} disabled={locked} />
        </div>
        <Select no={2} label="Ruangan" required value={rid} onChange={(e) => setRoomId(e.target.value)} options={rooms.map((r) => ({ value: String(r.room_id), label: r.room_name }))} disabled={locked} />
        <div className="grid grid-cols-2 gap-3">
          <Input no={3} label="Waktu Mulai (WIB)" type="datetime-local" required value={start} onChange={(e) => setStart(e.target.value)} disabled={locked} />
          <Input label="Selesai (WIB)" type="datetime-local" required value={end} onChange={(e) => setEnd(e.target.value)} disabled={locked} />
        </div>
        {isNew && <Input no={4} label="Ulangi mingguan sampai (opsional)" type="date" value={repeat} onChange={(e) => setRepeat(e.target.value)} />}
        <Textarea no={5} label="Tata Ibadah (teks)" rows={5} value={order} onChange={(e) => setOrder(e.target.value)} disabled={locked} />
        {!isNew && (
          <p className="text-xs text-ink/55">
            Status: <Badge status={s.status} tone={scheduleTone(s.status)} />
          </p>
        )}
        {!locked && (
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={busy}>
              {isNew ? 'Buat Jadwal' : 'Simpan'}
            </Button>
            {!isNew && s.status === 'DRAFT' && (
              <Button type="button" variant="secondary" disabled={busy} onClick={() => run(() => api.post(`/liturgy-schedules/${s.schedule_id}/publish`, {}), 'Jadwal diterbitkan.')}>
                Terbitkan
              </Button>
            )}
            {!isNew && (
              <Button type="button" variant="ghost" disabled={busy} onClick={() => window.confirm('Batalkan jadwal ini?') && run(() => api.patch(`/liturgy-schedules/${s.schedule_id}`, { status: 'BATAL' }), 'Jadwal dibatalkan.')}>
                Batalkan Jadwal
              </Button>
            )}
          </div>
        )}
      </form>
    </PanelSection>
  );
}

export default function LiturgySchedule() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [sel, setSel] = useState<Sched | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const { rows, meta, error, reload } = usePaged<Sched>(`/liturgy-schedules${qs({ month, per_page: 50 })}`);
  const { data: rooms } = useFetch<Room[]>('/rooms');

  return (
    <ProcessPage<Sched>
      code="SCR-25"
      eyebrow="Liturgi"
      title="Jadwal Ibadah & Tata Ibadah"
      actions={
        <Button icon="plus" onClick={() => { setFlash(null); setSel(NEW); }}>
          Buat Jadwal
        </Button>
      }
      filters={<Input type="month" label="Bulan" value={month} onChange={(e) => setMonth(e.target.value)} />}
      listTitle={meta ? `Jadwal (${meta.total})` : 'Jadwal'}
      listActions={flash ? <span className="text-xs text-emerald-600">{flash}</span> : undefined}
      rows={rows}
      rowKey={(s) => s.schedule_id}
      selected={sel}
      onSelect={(s) => { setFlash(null); setSel(s); }}
      emptyPanel={error ? error.message : 'Pilih jadwal untuk diubah, atau klik "Buat Jadwal".'}
      columns={[
        { header: 'Tanggal', cell: (s) => <span className="whitespace-nowrap font-mono text-[12.5px]">{waktuWib(s.start_at)}</span> },
        { header: 'Ibadah', cell: (s) => <span className="font-medium text-ink">{s.title}</span> },
        { header: 'Jenis', cell: (s) => worshipLabel(s.worship_type) },
        { header: 'Ruangan', cell: (s) => s.room_name },
        { header: 'Status', cell: (s) => <Badge status={s.status} tone={scheduleTone(s.status)} /> },
      ]}
      panel={(s) => (
        <SchedulePanel
          key={s.schedule_id || 'new'}
          s={s}
          rooms={rooms ?? []}
          onDone={(msg) => { setFlash(msg); setSel(null); reload(); }}
        />
      )}
    />
  );
}
