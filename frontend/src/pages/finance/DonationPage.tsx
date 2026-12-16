// SCR-30 Persembahan & Donasi (FSD-2.32) — Template B (form di kiri)
// Data: GET/POST /donations · GET /donations/donors · POST /donations/:id/corrections (jurnal koreksi) · GET /asset-categories
import { useState, type FormEvent } from 'react';
import { TableFormPage } from '@/components/templates';
import { Alert, Badge, Button, Card, Input, Segmented, Select, Textarea } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { usePaged, qs } from '@/hooks/usePaged';
import { api, ApiError } from '@/lib/api';
import { rupiah, tanggal, tanggalJam } from '@/lib/format';

type Kind = 'PERSEMBAHAN' | 'UANG' | 'BARANG';

// Bentuk data MENGIKUTI respons backend (donations.service.ts)
interface Rec {
  donation_id: string;
  donation_type: Kind;
  donor_name: string;
  amount: number | null;
  item_name: string | null;
  quantity: number | null;
  received_date: string;
  note: string | null;
  asset_codes: string | null;
  has_correction: number;
}
interface Correction {
  correction_id: string;
  reason: string;
  old_values: string | null;
  new_values: string | null;
  corrected_by_name: string;
  created_at: string;
}
interface Donor {
  donor_id: number;
  donor_name: string;
}
interface DonorFull extends Donor {
  phone: string | null;
  email: string | null;
  consent_public: boolean;
  is_active: boolean;
}

/** Edit & nonaktifkan donatur (soft delete: riwayat donasi tetap utuh). Hanya Bendahara/Admin yang berhasil menyimpan. */
function DonorManager({ onChanged }: { onChanged: () => void }) {
  const list = usePaged<DonorFull>(`/donations/donors${qs({ include_inactive: '1', per_page: 100 })}`);
  const [edit, setEdit] = useState<DonorFull | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const pick = (d: DonorFull) => {
    setEdit(d);
    setName(d.donor_name);
    setPhone(d.phone ?? '');
    setEmail(d.email ?? '');
    setConsent(!!d.consent_public);
    setError(null);
    setNotice(null);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    setBusy(true);
    setError(null);
    try {
      await api.patch(`/donations/donors/${edit.donor_id}`, { donor_name: name.trim(), phone: phone.trim(), email: email.trim(), consent_public: consent });
      setNotice('Data donatur diperbarui.');
      setEdit(null);
      list.reload();
      onChanged();
    } catch (e2) {
      setError(e2 as ApiError);
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (d: DonorFull) => {
    if (d.is_active && !window.confirm(`Nonaktifkan donatur "${d.donor_name}"? Riwayat donasinya tetap tersimpan.`)) return;
    setError(null);
    setNotice(null);
    try {
      await api.post(`/donations/donors/${d.donor_id}/${d.is_active ? 'deactivate' : 'activate'}`, {});
      setNotice(d.is_active ? 'Donatur dinonaktifkan.' : 'Donatur diaktifkan kembali.');
      list.reload();
      onChanged();
    } catch (e2) {
      setError(e2 as ApiError);
    }
  };

  return (
    <Card title="Kelola Donatur">
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error.message}</Alert>}
      {edit && (
        <form className="mb-4 space-y-3 rounded-xl border border-slate-900/[0.08] p-4" onSubmit={save}>
          <p className="font-medium text-ink">Ubah donatur</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Nama" required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} />
            <Input label="Telepon" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <label className="flex items-center gap-2 text-sm text-ink/70">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Izinkan nama tampil di transparansi publik
            </label>
          </div>
          <div className="flex gap-2">
            <Button type="submit" loading={busy}>Simpan</Button>
            <Button type="button" variant="ghost" onClick={() => setEdit(null)}>Batal</Button>
          </div>
        </form>
      )}
      {list.rows.length === 0 ? (
        <p className="text-sm text-ink/55">Belum ada donatur.</p>
      ) : (
        <ul className="divide-y divide-slate-900/[0.06] text-sm">
          {list.rows.map((d) => (
            <li key={d.donor_id} className="flex items-center justify-between gap-3 py-2">
              <span>
                <span className="font-medium text-ink">{d.donor_name}</span>
                {!d.is_active && <span className="ml-2"><Badge status="NONAKTIF" /></span>}
                <span className="block text-xs text-ink/55">{[d.phone, d.email].filter(Boolean).join(' · ') || '—'}</span>
              </span>
              <span className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => pick(d)}>Ubah</Button>
                <Button size="sm" variant="secondary" onClick={() => toggle(d)}>{d.is_active ? 'Nonaktifkan' : 'Aktifkan'}</Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

interface Category {
  category_id: number;
  category_name: string;
}

const today = () => new Date().toISOString().slice(0, 10);
const digits = (v: string) => v.replace(/\D/g, '');
const errText = (e: ApiError) => [e.message, ...Object.values(e.details ?? {}).flat()].join(' — ');

export default function DonationPage() {
  // Filter + halaman
  const [q, setQ] = useState('');
  const [fType, setFType] = useState('');
  const [page, setPage] = useState(1);
  // Form
  const [kind, setKind] = useState<Kind>('UANG');
  const [donorSel, setDonorSel] = useState(''); // '' = anonim, 'NEW' = donatur baru, selain itu donor_id
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [amount, setAmount] = useState('');
  const [itemName, setItemName] = useState('');
  const [catId, setCatId] = useState('');
  const [qty, setQty] = useState('1');
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  // Koreksi
  const [corr, setCorr] = useState<Rec | null>(null);
  const [cReason, setCReason] = useState('');
  const [cAmount, setCAmount] = useState('');
  const [cNote, setCNote] = useState('');
  const [cError, setCError] = useState<ApiError | null>(null);
  const [cBusy, setCBusy] = useState(false);
  // Riwayat koreksi (dibuka dari lencana DIKOREKSI)
  const [journal, setJournal] = useState<Rec | null>(null);
  const journalData = useFetch<Correction[]>(journal ? `/donations/${journal.donation_id}/corrections` : null);

  const { rows, meta, error: listError, reload } = usePaged<Rec>(`/donations${qs({ q, donation_type: fType, page, per_page: 15 })}`);
  const donors = usePaged<Donor>(`/donations/donors${qs({ per_page: 100 })}`);
  const { data: categories } = useFetch<Category[]>('/asset-categories');
  const err = (k: string) => error?.details?.[k]?.[0];
  const cat = catId || String(categories?.[0]?.category_id ?? '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const body: Record<string, unknown> = { donation_type: kind, received_date: date, ...(note.trim() ? { note: note.trim() } : {}) };
    if (kind === 'BARANG') {
      body.item_name = itemName.trim();
      body.item_category_id = Number(cat);
      body.quantity = Number(qty);
    } else {
      body.amount = Number(amount);
    }
    if (kind !== 'PERSEMBAHAN') {
      if (donorSel === 'NEW') {
        body.new_donor = {
          donor_name: newName.trim(),
          ...(newPhone.trim() ? { phone: newPhone.trim() } : {}),
          ...(newEmail.trim() ? { email: newEmail.trim() } : {}),
          consent_public: consent,
        };
      } else if (donorSel) {
        body.donor_id = Number(donorSel);
      }
    }
    setSaving(true);
    try {
      const r = await api.post<{ asset_code?: string | null }>('/donations', body);
      setSuccess(kind === 'BARANG' && r?.asset_code ? `Donasi barang dicatat. Aset baru dibuat, kode awal ${r.asset_code}.` : 'Penerimaan dicatat.');
      setAmount('');
      setItemName('');
      setQty('1');
      setNote('');
      setNewName('');
      setNewPhone('');
      setNewEmail('');
      setConsent(false);
      setDonorSel('');
      reload();
      donors.reload();
    } catch (e2) {
      setError(e2 as ApiError);
    } finally {
      setSaving(false);
    }
  };

  const submitCorrection = async (e: FormEvent) => {
    e.preventDefault();
    if (!corr) return;
    setCError(null);
    setCBusy(true);
    try {
      await api.post(`/donations/${corr.donation_id}/corrections`, {
        reason: cReason.trim(),
        corrected_data: { ...(cAmount ? { amount: Number(cAmount) } : {}), ...(cNote.trim() ? { note: cNote.trim() } : {}) },
      });
      setCorr(null);
      setCReason('');
      setCAmount('');
      setCNote('');
      setSuccess('Jurnal koreksi dicatat. Catatan awal tidak diubah.');
      reload();
    } catch (e2) {
      setCError(e2 as ApiError);
    } finally {
      setCBusy(false);
    }
  };

  return (
    <TableFormPage<Rec>
      code="SCR-30"
      eyebrow="Keuangan"
      title="Persembahan & Donasi"
      formSide="left"
      formTitle="Catat Penerimaan"
      submitLabel="Simpan"
      onSubmit={submit}
      loading={saving}
      form={
        <>
          {success && <Alert tone="success">{success}</Alert>}
          {error && !error.details && <Alert tone="error">{error.message}</Alert>}
          <div className="space-y-1.5">
            <p className="field-label">
              Jenis Penerimaan <span className="text-rose-600">*</span>
            </p>
            <Segmented value={kind} onChange={setKind} options={[{ value: 'PERSEMBAHAN', label: 'Persembahan' }, { value: 'UANG', label: 'Uang' }, { value: 'BARANG', label: 'Barang' }]} />
          </div>
          {kind !== 'PERSEMBAHAN' && (
            <Select
             
              label="Donatur"
              required={kind === 'BARANG'}
              value={donorSel}
              onChange={(e) => setDonorSel(e.target.value)}
              error={err('donor_id')}
              options={[
                { value: '', label: kind === 'BARANG' ? 'Pilih donatur…' : 'Tanpa donatur (anonim)' },
                ...donors.rows.map((d) => ({ value: String(d.donor_id), label: d.donor_name })),
                { value: 'NEW', label: '+ Donatur baru' },
              ]}
            />
          )}
          {kind !== 'PERSEMBAHAN' && donorSel === 'NEW' && (
            <div className="space-y-3 rounded-xl border border-slate-900/[0.08] p-3">
              <Input label="Nama Donatur" required maxLength={150} value={newName} onChange={(e) => setNewName(e.target.value)} error={err('new_donor')} />
              <div className="grid grid-cols-2 gap-3">
                <Input label="Telepon" inputMode="tel" placeholder="08xxxxxxxxxx" maxLength={20} value={newPhone} onChange={(e) => setNewPhone(e.target.value.replace(/[^\d+\s-]/g, ''))} />
                <Input label="Email" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
              </div>
              <label className="flex items-start gap-3 text-sm text-ink/85">
                <input type="checkbox" className="check mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                Donatur setuju namanya tampil di halaman Transparansi
              </label>
            </div>
          )}
          {kind !== 'BARANG' && <Input label="Nominal (Rp)" required inputMode="numeric" placeholder="0" value={amount} onChange={(e) => setAmount(digits(e.target.value))} error={err('amount')} />}
          {kind === 'BARANG' && (
            <>
              <div className="grid grid-cols-[1.4fr_1fr] gap-3">
                <Input label="Nama Barang" required maxLength={150} value={itemName} onChange={(e) => setItemName(e.target.value)} error={err('item_name')} />
                <Select label="Kategori" required value={cat} onChange={(e) => setCatId(e.target.value)} error={err('item_category_id')} options={(categories ?? []).map((c) => ({ value: String(c.category_id), label: c.category_name }))} />
              </div>
              <Input label="Jumlah Barang" type="number" min={1} max={500} required value={qty} onChange={(e) => setQty(e.target.value)} error={err('quantity')} />
            </>
          )}
          <Input label="Tanggal Terima" type="date" required max={today()} value={date} onChange={(e) => setDate(e.target.value)} error={err('received_date')} />
          <Textarea label="Catatan" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          {kind === 'BARANG' && <Alert tone="info">Donasi barang otomatis membentuk catatan aset baru. Sarpras dinotifikasi untuk melengkapi lokasi dan kondisi.</Alert>}
        </>
      }
      filters={
        <>
          <input className="field sm:col-span-2" placeholder="Cari donatur / barang" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          <Select value={fType} onChange={(e) => { setFType(e.target.value); setPage(1); }} options={[{ value: '', label: 'Semua jenis' }, 'PERSEMBAHAN', 'UANG', 'BARANG']} />
        </>
      }
      listTitle={meta ? `Penerimaan (${meta.total})` : 'Penerimaan'}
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
      rowKey={(r) => r.donation_id}
      columns={[
        { header: 'Tanggal', cell: (r) => <span className="whitespace-nowrap font-mono text-[12.5px]">{tanggal(r.received_date)}</span> },
        { header: 'Jenis', cell: (r) => <Badge status={r.donation_type} /> },
        { header: 'Donatur', cell: (r) => r.donor_name },
        {
          header: 'Keterangan',
          cell: (r) => (
            <span>
              {r.donation_type === 'BARANG' ? (
                // kode aset disembunyikan agar tabel ringkas; muncul saat kursor di nama barang
                <span title={r.asset_codes ? `Kode aset: ${r.asset_codes}` : undefined} className={r.asset_codes ? 'cursor-help border-b border-dotted border-ink/40' : undefined}>
                  {`${r.item_name ?? '—'} ×${r.quantity ?? 1}`}
                </span>
              ) : (
                (r.note ?? '—')
              )}
              {r.has_correction ? (
                <button type="button" title="Lihat riwayat koreksi" className="ml-2 align-middle" onClick={() => setJournal(r)}>
                  <Badge status="DIKOREKSI" tone="amber" />
                </button>
              ) : null}
            </span>
          ),
        },
        { header: 'Nilai', cell: (r) => <span className="whitespace-nowrap">{r.amount != null ? rupiah(r.amount) : '—'}</span>, align: 'right' },
        {
          header: '',
          align: 'right',
          cell: (r) => (
            <button className="whitespace-nowrap font-mono text-xs text-ink/70 hover:text-ink" onClick={() => { setCorr(r); setCError(null); }}>
              Koreksi
            </button>
          ),
        },
      ]}
      afterTable={
        <>
          {listError && <Alert tone="error">{listError.status === 403 ? 'Anda tidak berwenang melihat data donasi (hanya Bendahara, PHT, Admin).' : listError.message}</Alert>}
          {journal && (
            <Card
              title={`Riwayat koreksi: ${journal.donation_type === 'BARANG' ? (journal.item_name ?? 'barang') : journal.donor_name} (${tanggal(journal.received_date)})`}
              actions={
                <Button size="sm" variant="ghost" onClick={() => setJournal(null)}>
                  Tutup
                </Button>
              }
            >
              {journalData.loading ? (
                <p className="text-sm text-ink/55">Memuat…</p>
              ) : (journalData.data ?? []).length === 0 ? (
                <p className="text-sm text-ink/55">Belum ada koreksi.</p>
              ) : (
                <ul className="space-y-3 text-sm">
                  {(journalData.data ?? []).map((c) => (
                    <li key={c.correction_id} className="rounded-xl border border-slate-900/[0.08] bg-white p-3">
                      <p className="text-ink">{c.reason}</p>
                      <p className="mt-1 font-mono text-[11px] text-ink/50">
                        {c.corrected_by_name} · {tanggalJam(c.created_at)}
                      </p>
                      {(c.old_values || c.new_values) && (
                        <p className="mt-1 text-xs text-ink/60">
                          {c.old_values ?? '—'} → {c.new_values ?? '—'}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          <DonorManager onChanged={donors.reload} />
          {corr && (
            <Card title={`Koreksi: ${corr.donation_type === 'BARANG' ? (corr.item_name ?? 'barang') : corr.donor_name} (${tanggal(corr.received_date)})`}>
              <form className="space-y-3" onSubmit={submitCorrection}>
                <p className="text-sm text-ink/60">Koreksi dicatat sebagai jurnal baru. Catatan awal tidak ditimpa atau dihapus.</p>
                {cError && <Alert tone="error">{errText(cError)}</Alert>}
                <Textarea label="Alasan Koreksi" required rows={2} maxLength={255} value={cReason} onChange={(e) => setCReason(e.target.value)} />
                <div className="grid gap-3 sm:grid-cols-2">
                  {corr.donation_type !== 'BARANG' && <Input label="Nominal baru (Rp)" inputMode="numeric" value={cAmount} onChange={(e) => setCAmount(digits(e.target.value))} />}
                  <Input label="Catatan baru" maxLength={1000} value={cNote} onChange={(e) => setCNote(e.target.value)} />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" loading={cBusy}>
                    Simpan Koreksi
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setCorr(null)}>
                    Batal
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </>
      }
    />
  );
}
