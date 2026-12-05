// SCR-27 Kegiatan & Kepanitiaan (FSD-2.29) — Template B
// Data: GET /events · GET /events/:id · POST /events · PATCH /events/:id (PHT/Admin)
// Alur status: DRAFT → TERBIT (muncul di halaman publik bila "buka pendaftaran") → SELESAI → LPJ; atau DIBATALKAN.
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/shared/PageHeader';
import { Alert, Badge, Button, Card, Input, Select, Table, Textarea } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useFetch } from '@/hooks/useFetch';
import { qs } from '@/hooks/usePaged';
import { api, ApiError } from '@/lib/api';
import { EVENT_TYPES, fromLocal, rentang, toLocal, typeLabel, type CommitteeMember, type EventDetail, type EventRow } from '@/lib/events';
import { rupiah } from '@/lib/format';

const CORE_ROLES = ['Ketua', 'Wakil Ketua', 'Sekretaris', 'Bendahara']; // masing-masing hanya satu orang per kegiatan
const COORD = 'Koordinator Seksi'; // satu per seksi
const COMMITTEE_SECTIONS = ['Acara', 'Konsumsi', 'Perlengkapan', 'Dokumentasi', 'Publikasi & Humas', 'Liturgi & Musik', 'Keamanan', 'Dana Usaha'];

const EMPTY = {
  event_name: '',
  event_type: 'ROHANI',
  description: '',
  location: '',
  start_at: '',
  end_at: '',
  pic_name: '',
  pic_phone: '',
  budget: '',
  quota: '',
  registration_deadline: '',
  is_public: false,
  program_order: '',
};
type Form = typeof EMPTY;

export default function EventList() {
  const nav = useNavigate();
  const { hasRole } = useAuth();
  const canManage = hasRole('PHT');
  const [status, setStatus] = useState('');
  const { data: events, error: listError, reload } = useFetch<EventRow[]>(`/events${qs({ status })}`);

  const [editing, setEditing] = useState<EventDetail | 'new' | null>(null);
  const [f, setF] = useState<Form>(EMPTY);
  const [committee, setCommittee] = useState<CommitteeMember[]>([]);
  // ubah baris panitia pada indeks idx; bila belum ada (idx < 0) dibuat dari `base`
  const setSlot = (idx: number, base: Partial<CommitteeMember>, patch: Partial<CommitteeMember>) =>
    setCommittee((xs) =>
      idx >= 0
        ? xs.map((x, k) => (k === idx ? { ...x, ...patch } : x))
        : [...xs, { member_name: '', committee_role: 'Anggota', section: null, phone: null, ...base, ...patch }],
    );
  const sectionsInUse = Array.from(new Set(committee.filter((x) => x.section && !CORE_ROLES.includes(x.committee_role)).map((x) => x.section as string)));
  const generalIdx = committee.map((x, i) => (!x.section && !CORE_ROLES.includes(x.committee_role) ? i : -1)).filter((i) => i >= 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fe = error?.details as Record<string, string[] | undefined> | undefined;
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  const openNew = () => {
    setEditing('new');
    setF(EMPTY);
    setCommittee([]);
    setError(null);
    setNotice(null);
  };
  const openEdit = async (id: string) => {
    setError(null);
    setNotice(null);
    const d = await api.get<EventDetail>(`/events/${id}`);
    setEditing(d);
    setF({
      event_name: d.event_name,
      event_type: d.event_type,
      description: d.description ?? '',
      location: d.location ?? '',
      start_at: toLocal(d.start_at),
      end_at: toLocal(d.end_at),
      pic_name: d.pic_name,
      pic_phone: d.pic_phone ?? '',
      budget: d.budget == null ? '' : String(Number(d.budget)),
      quota: d.quota == null ? '' : String(d.quota),
      registration_deadline: d.registration_deadline ?? '',
      is_public: d.is_public,
      program_order: d.program_order == null ? '' : String(d.program_order),
    });
    setCommittee(d.committee);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const body = () => ({
    ...f,
    start_at: fromLocal(f.start_at),
    end_at: fromLocal(f.end_at),
    committee: committee.filter((c) => c.member_name.trim()),
  });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const d =
        editing === 'new' ? await api.post<EventDetail>('/events', body()) : await api.patch<EventDetail>(`/events/${(editing as EventDetail).event_id}`, body());
      setEditing(d);
      setNotice('Kegiatan tersimpan.');
      reload();
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (next: EventRow['status']) => {
    if (!editing || editing === 'new') return;
    setBusy(true);
    setError(null);
    try {
      const d = await api.patch<EventDetail>(`/events/${editing.event_id}`, { status: next });
      setEditing(d);
      setNotice(`Status kegiatan menjadi ${next}.`);
      reload();
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setBusy(false);
    }
  };

  const locked = editing !== null && editing !== 'new' && (editing.status === 'SELESAI' || editing.status === 'DIBATALKAN');

  return (
    <>
      <PageHeader
        code="SCR-27"
        eyebrow="Kegiatan"
        title="Kegiatan & Kepanitiaan"
        actions={canManage && <Button icon="plus" onClick={openNew}>Kegiatan Baru</Button>}
      />

      {editing && (
        <Card
          title={editing === 'new' ? 'Kegiatan Baru' : editing.event_name}
          className="mb-6"
        >
          <form className="space-y-5" onSubmit={save}>
            {notice && <Alert tone="success">{notice}</Alert>}
            {error && !fe && <Alert tone="error">{error.message}</Alert>}
            {editing !== 'new' && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge status={editing.status} />
                {canManage && editing.status === 'DRAFT' && (
                  <Button size="sm" variant="success" loading={busy} onClick={() => changeStatus('TERBIT')}>Terbitkan</Button>
                )}
                {canManage && editing.status === 'TERBIT' && (
                  <Button size="sm" variant="success" loading={busy} onClick={() => changeStatus('SELESAI')}>Tandai Selesai</Button>
                )}
                {canManage && (editing.status === 'DRAFT' || editing.status === 'TERBIT') && (
                  <Button size="sm" variant="danger" loading={busy} onClick={() => changeStatus('DIBATALKAN')}>Batalkan Kegiatan</Button>
                )}
                {locked && <span className="text-xs text-ink/55">Kegiatan {editing.status.toLowerCase()} tidak bisa diubah.</span>}
              </div>
            )}
            <fieldset disabled={locked || !canManage} className="space-y-5">
              <div className="grid gap-4 md:grid-cols-3">
                <Input no={1} label="Nama Kegiatan" required maxLength={150} value={f.event_name} onChange={set('event_name')} error={fe?.event_name?.[0]} />
                <Select no={2} label="Jenis Kegiatan" required value={f.event_type} onChange={set('event_type')} options={EVENT_TYPES} />
                <Input no={3} label="Lokasi" maxLength={150} value={f.location} onChange={set('location')} />
                <Input no={4} label="Waktu Mulai" type="datetime-local" required value={f.start_at} onChange={set('start_at')} error={fe?.start_at?.[0]} />
                <Input no={5} label="Waktu Selesai" type="datetime-local" required value={f.end_at} onChange={set('end_at')} error={fe?.end_at?.[0]} />
                <Input no={6} label="Penanggung Jawab" required value={f.pic_name} onChange={set('pic_name')} error={fe?.pic_name?.[0]} />
                <Input no={7} label="Telepon PJ" inputMode="tel" value={f.pic_phone} onChange={set('pic_phone')} error={fe?.pic_phone?.[0]} />
                <Input no={8} label="Anggaran (Rp)" inputMode="numeric" value={f.budget} onChange={set('budget')} error={fe?.budget?.[0]} />
                <Select no={9} label="Proker Utama" value={f.program_order} onChange={set('program_order')} hint="Maks. 3 per periode" error={fe?.program_order?.[0]}>
                  <option value="">Bukan proker utama</option>
                  <option value="1">Proker 1</option>
                  <option value="2">Proker 2</option>
                  <option value="3">Proker 3</option>
                </Select>
              </div>
              <Textarea label="Deskripsi singkat (tampil di halaman publik)" maxLength={500} rows={2} value={f.description} onChange={set('description')} />
              <div className="grid items-end gap-4 md:grid-cols-3">
                <label className="flex items-center gap-2 pb-2 text-sm text-ink/80">
                  <input type="checkbox" className="check" checked={f.is_public} onChange={(e) => setF((x) => ({ ...x, is_public: e.target.checked }))} />
                  Buka pendaftaran publik
                </label>
                <Input label="Kuota Peserta" type="number" min={1} value={f.quota} onChange={set('quota')} hint="Kosong = tanpa batas" error={fe?.quota?.[0]} />
                <Input label="Batas Pendaftaran" type="date" value={f.registration_deadline} onChange={set('registration_deadline')} />
              </div>

              <div className="space-y-2">
                <p className="field-label">Panitia</p>
                <div className="space-y-4 rounded-xl border border-slate-900/[0.08] bg-white p-3">
                  {/* Pengurus inti: satu slot per jabatan, jadi tidak mungkin dobel */}
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-ink">Pengurus Inti</p>
                    {CORE_ROLES.map((role) => {
                      const idx = committee.findIndex((x) => x.committee_role === role);
                      const m = idx >= 0 ? committee[idx] : null;
                      return (
                        <div key={role} className="grid items-center gap-2 sm:grid-cols-[9rem_2fr_1fr]">
                          <span className="text-sm text-ink/70">{role}</span>
                          <input className="field py-1" placeholder="Nama" value={m?.member_name ?? ''} onChange={(e) => setSlot(idx, { committee_role: role, section: null }, { member_name: e.target.value })} />
                          <input className="field py-1" placeholder="Telepon" value={m?.phone ?? ''} onChange={(e) => setSlot(idx, { committee_role: role, section: null }, { phone: e.target.value })} />
                        </div>
                      );
                    })}
                  </div>

                  {/* Per seksi: satu koordinator + anggota */}
                  {sectionsInUse.map((sec) => {
                    const coordIdx = committee.findIndex((x) => x.section === sec && x.committee_role === COORD);
                    const coord = coordIdx >= 0 ? committee[coordIdx] : null;
                    const memberIdx = committee.map((x, i) => (x.section === sec && !CORE_ROLES.includes(x.committee_role) && i !== coordIdx ? i : -1)).filter((i) => i >= 0);
                    return (
                      <div key={sec} className="space-y-2 rounded-lg bg-stone-50 p-3">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold text-ink">Seksi {sec}</p>
                          <button type="button" className="text-xs text-rose-600 hover:underline" onClick={() => setCommittee((xs) => xs.filter((x) => x.section !== sec || CORE_ROLES.includes(x.committee_role)))}>Hapus seksi</button>
                        </div>
                        <div className="grid items-center gap-2 sm:grid-cols-[9rem_2fr_1fr]">
                          <span className="text-sm text-ink/70">Koordinator</span>
                          <input className="field py-1" placeholder="Nama" value={coord?.member_name ?? ''} onChange={(e) => setSlot(coordIdx, { committee_role: COORD, section: sec }, { member_name: e.target.value })} />
                          <input className="field py-1" placeholder="Telepon" value={coord?.phone ?? ''} onChange={(e) => setSlot(coordIdx, { committee_role: COORD, section: sec }, { phone: e.target.value })} />
                        </div>
                        {memberIdx.map((i) => (
                          <div key={i} className="grid items-center gap-2 sm:grid-cols-[9rem_2fr_1fr_auto]">
                            <span className="text-sm text-ink/70">Anggota</span>
                            <input className="field py-1" placeholder="Nama" value={committee[i].member_name} onChange={(e) => setSlot(i, {}, { member_name: e.target.value })} />
                            <input className="field py-1" placeholder="Telepon" value={committee[i].phone ?? ''} onChange={(e) => setSlot(i, {}, { phone: e.target.value })} />
                            <button type="button" className="text-xs text-rose-600 hover:underline" onClick={() => setCommittee((xs) => xs.filter((_, k) => k !== i))}>Hapus</button>
                          </div>
                        ))}
                        <Button size="sm" variant="secondary" icon="plus" onClick={() => setCommittee((xs) => [...xs, { member_name: '', committee_role: 'Anggota', section: sec, phone: null }])}>
                          Tambah Anggota {sec}
                        </Button>
                      </div>
                    );
                  })}

                  {/* Anggota umum (tanpa seksi) */}
                  {generalIdx.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-ink">Anggota Umum</p>
                      {generalIdx.map((i) => (
                        <div key={i} className="grid items-center gap-2 sm:grid-cols-[2fr_1fr_auto]">
                          <input className="field py-1" placeholder="Nama" value={committee[i].member_name} onChange={(e) => setSlot(i, {}, { member_name: e.target.value })} />
                          <input className="field py-1" placeholder="Telepon" value={committee[i].phone ?? ''} onChange={(e) => setSlot(i, {}, { phone: e.target.value })} />
                          <button type="button" className="text-xs text-rose-600 hover:underline" onClick={() => setCommittee((xs) => xs.filter((_, k) => k !== i))}>Hapus</button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <select className="field w-auto py-1" aria-label="Tambah seksi" value="" onChange={(e) => { const sec = e.target.value; if (sec) setCommittee((xs) => [...xs, { member_name: '', committee_role: COORD, section: sec, phone: null }]); }}>
                      <option value="">+ Tambah seksi…</option>
                      {COMMITTEE_SECTIONS.filter((x) => !sectionsInUse.includes(x)).map((x) => <option key={x} value={x}>{x}</option>)}
                    </select>
                    <Button size="sm" variant="secondary" icon="plus" onClick={() => setCommittee((xs) => [...xs, { member_name: '', committee_role: 'Anggota', section: null, phone: null }])}>
                      Tambah Anggota Umum
                    </Button>
                  </div>
                </div>
                {fe && Object.keys(fe).some((k) => k.startsWith('committee')) && <p className="text-xs text-rose-600">Periksa lagi isian panitia (nama minimal 2 huruf, telepon valid).</p>}
              </div>
            </fieldset>
            <div className="flex flex-wrap justify-between gap-2">
              <div className="flex gap-2">
                <Button variant="secondary" icon="clipboard" onClick={() => nav('/borrow')}>Ajukan Ruangan/Aset</Button>
                <Button variant="ghost" onClick={() => setEditing(null)}>Tutup</Button>
              </div>
              {canManage && !locked && <Button type="submit" loading={busy}>Simpan Kegiatan</Button>}
            </div>
          </form>
        </Card>
      )}

      <Card
        title={`Daftar Kegiatan${events ? ` (${events.length})` : ''}`}
        actions={
          <select className="field py-1 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Semua status</option>
            {['DRAFT', 'TERBIT', 'SELESAI', 'DIBATALKAN'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        }
      >
        {listError && <Alert tone="error">{listError.message}</Alert>}
        <Table
          rows={events ?? []}
          rowKey={(e) => e.event_id}
          empty="Belum ada kegiatan di periode aktif."
          columns={[
            {
              header: 'Kegiatan',
              cell: (e) => (
                <button className="text-left font-medium text-ink hover:underline" onClick={() => openEdit(e.event_id)}>
                  {e.event_name}
                  {e.program_order && <span className="ml-2 align-middle"><Badge status="AKTIF" label={`Proker ${e.program_order}`} tone="blue" /></span>}
                </button>
              ),
            },
            { header: 'Jenis', cell: (e) => typeLabel(e.event_type) },
            { header: 'Tanggal', cell: (e) => <span className="whitespace-nowrap font-mono text-[12.5px]">{rentang(e.start_at, e.end_at)}</span> },
            { header: 'Penanggung Jawab', cell: (e) => e.pic_name },
            { header: 'Peserta', cell: (e) => (e.is_public ? `${e.registered}${e.quota ? ` / ${e.quota}` : ''}` : '—') },
            { header: 'Anggaran', cell: (e) => (e.budget == null ? '—' : rupiah(Number(e.budget))), align: 'right' },
            { header: 'Status', cell: (e) => <Badge status={e.status} /> },
            {
              header: '',
              align: 'right',
              cell: (e) => (
                <span className="flex justify-end gap-3 whitespace-nowrap font-mono text-xs">
                  {canManage && <button className="text-ink/70 hover:text-ink" onClick={() => nav(`/events/${e.event_id}/participants`)}>Peserta →</button>}
                  {canManage && <button className="text-ink/70 hover:text-ink" onClick={() => nav(`/events/${e.event_id}/lpj`)}>LPJ{e.report_status ? ` (${e.report_status})` : ''} →</button>}
                </span>
              ),
            },
          ]}
        />
      </Card>
    </>
  );
}
