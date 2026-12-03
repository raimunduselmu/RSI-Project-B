// SCR-24 Serah Terima Jabatan (FSD-2.26) — Template E
// Data: GET /divisions (periode aktif) · GET /handovers · POST /handovers
//       POST /handovers/:id/approve · POST /handovers/:id/reject (hanya PHT, BR: tidak boleh memutuskan pengajuan sendiri)
import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Split } from '@/components/templates';
import { Alert, Badge, Button, Card, Input, Select, Textarea } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useFetch } from '@/hooks/useFetch';
import { api, ApiError } from '@/lib/api';
import { tanggalJam } from '@/lib/format';

interface Item {
  label: string;
  done: boolean;
}
interface Handover {
  handover_id: string;
  period_name: string;
  division_name: string;
  receiver_name: string;
  next_period_name: string | null;
  checklist: Item[];
  items_done: number;
  items_total: number;
  notes: string | null;
  status: 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK';
  submitted_by: string;
  submitted_by_name: string;
  decided_by_name: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
}
interface DivisionData {
  period: { period_id: number; period_name: string } | null;
  divisions: { division_id: number; division_name: string }[];
}

const CONTOH_BUTIR = ['Daftar aset & dokumen divisi', 'Program kerja yang sedang berjalan', 'Dokumen penting (SOP, kontrak, arsip)', 'Kunci / akses fisik'];

export default function HandoverPage() {
  const { user, hasRole } = useAuth();
  const isPht = hasRole('PHT');
  const { data: div } = useFetch<DivisionData>('/divisions');
  const { data: list, loading, error: listError, reload } = useFetch<Handover[]>('/handovers');

  // Form pengajuan
  const [divisionId, setDivisionId] = useState('');
  const [receiver, setReceiver] = useState('');
  const [nextPeriod, setNextPeriod] = useState('');
  const [items, setItems] = useState<Item[]>(CONTOH_BUTIR.map((label) => ({ label, done: false })));
  const [newItem, setNewItem] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Keputusan PHT
  const [open, setOpen] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [deciding, setDeciding] = useState(false);
  const [decideError, setDecideError] = useState<string | null>(null);

  const addItem = () => {
    const label = newItem.trim();
    if (!label) return;
    setItems((xs) => [...xs, { label, done: false }]);
    setNewItem('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      await api.post('/handovers', {
        division_id: Number(divisionId),
        receiver_name: receiver,
        next_period_name: nextPeriod,
        checklist: items.filter((i) => i.label.trim()),
        notes: notes || undefined,
      });
      setNotice('Serah terima diajukan dan menunggu persetujuan PHT.');
      setDivisionId('');
      setReceiver('');
      setNotes('');
      setItems(CONTOH_BUTIR.map((label) => ({ label, done: false })));
      reload();
    } catch (err) {
      setFormError(err as ApiError);
    } finally {
      setBusy(false);
    }
  };

  const decide = async (h: Handover, approve: boolean) => {
    setDeciding(true);
    setDecideError(null);
    try {
      await api.post(`/handovers/${h.handover_id}/${approve ? 'approve' : 'reject'}`, approve ? {} : { reason });
      setOpen(null);
      setReason('');
      reload();
    } catch (err) {
      setDecideError(err instanceof ApiError ? err.message : 'Gagal menyimpan keputusan');
    } finally {
      setDeciding(false);
    }
  };

  const fe = formError?.details as Record<string, string[] | undefined> | undefined;

  return (
    <>
      <PageHeader code="SCR-24" eyebrow="Kepengurusan" title="Serah Terima Jabatan" subtitle={div?.period ? `Periode aktif ${div.period.period_name}` : undefined} />
      <Split
        sideWidth={400}
        main={
          <Card title="Ajukan Serah Terima">
            <form className="space-y-5" onSubmit={submit}>
              {notice && <Alert tone="success">{notice}</Alert>}
              {formError && !fe && <Alert tone="error">{formError.message}</Alert>}
              <div className="grid gap-4 md:grid-cols-2">
                <Select no={1} label="Divisi" required value={divisionId} onChange={(e) => setDivisionId(e.target.value)} error={fe?.division_id?.[0]}>
                  <option value="">Pilih divisi</option>
                  {(div?.divisions ?? []).map((d) => (
                    <option key={d.division_id} value={d.division_id}>
                      {d.division_name}
                    </option>
                  ))}
                </Select>
                <Input no={2} label="Nama penerima (pengurus baru)" required value={receiver} onChange={(e) => setReceiver(e.target.value)} error={fe?.receiver_name?.[0]} />
                <Input no={3} label="Periode berikutnya" placeholder="2027/2028" value={nextPeriod} onChange={(e) => setNextPeriod(e.target.value)} error={fe?.next_period_name?.[0]} hint="Opsional. Periode baru dibuat setelah periode ini diarsipkan." />
              </div>

              <div className="space-y-2">
                <p className="field-label">
                  4. Daftar Serah Terima <span className="text-rose-600">*</span>
                </p>
                <p className="text-xs text-ink/55">Centang butir yang sudah benar-benar diserahkan. PHT hanya bisa menyetujui bila semua butir tercentang.</p>
                <div className="space-y-2 rounded-xl border border-slate-900/[0.08] bg-white p-4">
                  {items.map((it, idx) => (
                    <div key={idx} className="flex items-center gap-3 text-sm text-ink/90">
                      <input
                        type="checkbox"
                        className="check"
                        checked={it.done}
                        onChange={(e) => setItems((xs) => xs.map((x, i) => (i === idx ? { ...x, done: e.target.checked } : x)))}
                      />
                      <input
                        className="field flex-1 py-1"
                        value={it.label}
                        onChange={(e) => setItems((xs) => xs.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))}
                      />
                      <button type="button" className="text-xs text-rose-600 hover:underline" onClick={() => setItems((xs) => xs.filter((_, i) => i !== idx))}>
                        Hapus
                      </button>
                    </div>
                  ))}
                  <div className="flex gap-2 pt-2">
                    <input
                      className="field flex-1 py-1"
                      placeholder="Tambah butir, misalnya: Saldo kas divisi Rp ..."
                      value={newItem}
                      onChange={(e) => setNewItem(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addItem();
                        }
                      }}
                    />
                    <Button size="sm" variant="secondary" onClick={addItem}>
                      Tambah
                    </Button>
                  </div>
                </div>
                {fe?.checklist?.[0] && <p className="text-xs text-rose-600">{fe.checklist[0]}</p>}
              </div>
              <Textarea no={5} label="Catatan" maxLength={255} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              <Button type="submit" loading={busy} disabled={!div?.period}>
                Ajukan ke PHT
              </Button>
            </form>
          </Card>
        }
        side={
          <Card title={`Daftar Serah Terima${list ? ` (${list.length})` : ''}`}>
            <div className="space-y-3">
              {listError && <Alert tone="error">{listError.message}</Alert>}
              {!loading && list?.length === 0 && <p className="text-sm text-ink/60">Belum ada serah terima pada periode ini.</p>}
              {(list ?? []).map((h) => {
                const own = user && h.submitted_by.toLowerCase() === user.id.toLowerCase();
                const canDecide = isPht && h.status === 'MENUNGGU' && (!own || hasRole('Admin'));
                return (
                  <div key={h.handover_id} className="rounded-xl border border-slate-900/[0.08] bg-white p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-ink">{h.division_name}</p>
                        <p className="text-xs text-ink/60">
                          {h.submitted_by_name} → {h.receiver_name}
                          {h.next_period_name ? ` (${h.next_period_name})` : ''}
                        </p>
                      </div>
                      <Badge status={h.status} />
                    </div>
                    <p className="mt-2 text-xs text-ink/60">
                      {h.items_done}/{h.items_total} butir diserahkan · diajukan {tanggalJam(h.created_at)}
                    </p>
                    <button type="button" className="mt-1 text-xs text-brand-700 hover:underline" onClick={() => setOpen(open === h.handover_id ? null : h.handover_id)}>
                      {open === h.handover_id ? 'Tutup rincian' : 'Lihat rincian'}
                    </button>
                    {open === h.handover_id && (
                      <div className="mt-2 space-y-2 border-t border-slate-900/[0.06] pt-2 text-sm">
                        <ul className="space-y-1">
                          {h.checklist.map((i, k) => (
                            <li key={k} className={i.done ? 'text-ink/85' : 'text-rose-600'}>
                              {i.done ? '✓' : '✗'} {i.label}
                            </li>
                          ))}
                        </ul>
                        {h.notes && <p className="text-xs text-ink/60">Catatan: {h.notes}</p>}
                        {h.decided_by_name && (
                          <p className="text-xs text-ink/60">
                            Diputuskan {h.decided_by_name}
                            {h.decided_at ? `, ${tanggalJam(h.decided_at)}` : ''}
                            {h.decision_note ? ` — ${h.decision_note}` : ''}
                          </p>
                        )}
                        {canDecide && (
                          <div className="space-y-2 pt-1">
                            {decideError && <Alert tone="error">{decideError}</Alert>}
                            <Textarea label="Alasan (wajib bila menolak)" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
                            <div className="flex gap-2">
                              <Button size="sm" variant="success" loading={deciding} onClick={() => decide(h, true)}>
                                Setujui
                              </Button>
                              <Button size="sm" variant="danger" loading={deciding} onClick={() => decide(h, false)}>
                                Tolak
                              </Button>
                            </div>
                          </div>
                        )}
                        {isPht && own && h.status === 'MENUNGGU' && !hasRole('Admin') && (
                          <p className="text-xs text-ink/55">Pengajuan Anda sendiri diputuskan oleh anggota PHT lain.</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              <Alert tone="info">Setelah semua divisi disetujui, PHT mengarsipkan periode di menu Periode, Divisi & Jabatan. Periode tidak bisa diarsipkan selama masih ada serah terima yang menunggu.</Alert>
            </div>
          </Card>
        }
      />
    </>
  );
}
