// SCR-13 Kehilangan & Kerusakan (FSD-2.15) — Template B (form di kiri)
// Data: GET /incidents · POST /incidents · PATCH /incidents/:id · GET /incidents/responsible-suggestion
//       GET /assets (pilihan aset di form)
import { useEffect, useState, type FormEvent } from 'react';
import { TableFormPage } from '@/components/templates';
import { Alert, Badge, Button, Card, Input, Segmented, Select, Textarea } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { usePaged } from '@/hooks/usePaged';
import { api, ApiError } from '@/lib/api';
import { tanggal } from '@/lib/format';

// ── Langkah 1: bentuk data MENGIKUTI respons backend (lihat SELECT di incidents.service.ts) ──
interface Incident {
  incident_id: string;
  asset_code: string;
  asset_name: string;
  incident_type: 'HILANG' | 'RUSAK';
  occurred_date: string; // YYYY-MM-DD
  description: string;
  responsible_name: string | null;
  status: 'DILAPORKAN' | 'DIPROSES' | 'SELESAI';
  follow_up: string | null;
}

interface AssetOption {
  asset_id: string;
  asset_code: string;
  asset_name: string;
}

const today = () => new Date().toISOString().slice(0, 10);

export default function IncidentList() {
  const { hasRole } = useAuth();
  const isSarpras = hasRole('Sarpras');

  // ── Langkah 2: ambil data dari backend (pengganti const DUMMY) ──
  const { rows, error: listError, reload } = usePaged<Incident>('/incidents?per_page=50');
  const { rows: assets } = usePaged<AssetOption>('/assets?per_page=100');

  // State isi form
  const [assetId, setAssetId] = useState('');
  const [kind, setKind] = useState<'HILANG' | 'RUSAK'>('HILANG');
  const [date, setDate] = useState(today());
  const [description, setDescription] = useState('');
  const [responsible, setResponsible] = useState('');
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const err = (k: string) => error?.details?.[k]?.[0]; // pesan error per field dari backend

  // BR-36: saat aset dipilih, minta saran penanggung jawab ke backend
  useEffect(() => {
    setSuggestion(null);
    if (!assetId) return;
    api
      .get<{ responsible_name: string | null }>(`/incidents/responsible-suggestion?asset_id=${assetId}`)
      .then((r) => setSuggestion(r.responsible_name))
      .catch(() => setSuggestion(null));
  }, [assetId]);

  // ── Langkah 3: kirim form ke backend ──
  const submit = async (_e: FormEvent) => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await api.post('/incidents', {
        asset_id: assetId,
        incident_type: kind,
        occurred_date: date,
        description,
        responsible_name: responsible, // kosong → backend memakai saran (BR-36)
      });
      setSuccess('Laporan tersimpan. Sarpras sudah diberi tahu.');
      setAssetId('');
      setDescription('');
      setResponsible('');
      reload(); // tabel langsung ter-update
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setSaving(false);
    }
  };

  // Tindak lanjut (khusus Sarpras): klik baris → ubah statu
  const [picked, setPicked] = useState<Incident | null>(null);
  const [newStatus, setNewStatus] = useState<'DIPROSES' | 'SELESAI'>('DIPROSES');
  const [followUp, setFollowUp] = useState('');
  const [updError, setUpdError] = useState<ApiError | null>(null);

  const pick = (i: Incident) => {
    setPicked(i);
    setNewStatus(i.status === 'DILAPORKAN' ? 'DIPROSES' : 'SELESAI');
    setFollowUp(i.follow_up ?? '');
    setUpdError(null);
  };

  const update = async () => {
    if (!picked) return;
    setUpdError(null);
    try {
      await api.patch(`/incidents/${picked.incident_id}`, { status: newStatus, follow_up: followUp });
      setPicked(null);
      reload();
    } catch (e) {
      setUpdError(e as ApiError);
    }
  };

  return (
    <TableFormPage<Incident>
      code="SCR-13"
      eyebrow="Sarana Prasarana"
      title="Kehilangan & Kerusakan"
      formSide="left"
      formTitle="Lapor Kejadian"
      submitLabel="Kirim Laporan"
      onSubmit={submit}
      loading={saving}
      form={
        <>
          {success && <Alert tone="success">{success}</Alert>}
          {error && !error.details && <Alert tone="error">{error.message}</Alert>}
          <Select
            no={1}
            label="Aset"
            required
            value={assetId}
            onChange={(e) => setAssetId(e.target.value)}
            error={err('asset_id')}
            options={[
              { value: '', label: '— Pilih aset —' },
              ...assets.map((a) => ({ value: a.asset_id, label: `${a.asset_code} — ${a.asset_name}` })),
            ]}
          />
          <div className="space-y-1.5">
            <p className="field-label">Jenis Kejadian <span className="text-rose-600">*</span></p>
            <Segmented value={kind} onChange={setKind} options={[{ value: 'HILANG', label: 'Hilang' }, { value: 'RUSAK', label: 'Rusak' }]} />
          </div>
          <Input no={3} label="Tanggal Kejadian" type="date" required max={today()} value={date} onChange={(e) => setDate(e.target.value)} error={err('occurred_date')} />
          <Textarea no={4} label="Deskripsi" required minLength={5} value={description} onChange={(e) => setDescription(e.target.value)} error={err('description')} />
          <Input
            no={5}
            label="Penanggung Jawab"
            value={responsible}
            onChange={(e) => setResponsible(e.target.value)}
            placeholder={suggestion ?? ''}
            hint={suggestion ? `Kosongkan untuk memakai peminjam terakhir: ${suggestion}` : 'Opsional'}
            error={err('responsible_name')}
          />
        </>
      }
      listTitle="Riwayat Kejadian"
      rows={rows}
      rowKey={(i) => i.incident_id}
      onRowClick={isSarpras ? pick : undefined}
      isActive={(i) => i.incident_id === picked?.incident_id}
      afterTable={listError && <Alert tone="error">{listError.message}</Alert>}
      afterForm={
        isSarpras && picked && (
          <Card title={`Tindak Lanjut — ${picked.asset_code}`}>
            <div className="space-y-4">
              {updError && <Alert tone="error">{updError.message}</Alert>}
              <Select
                label="Status"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as 'DIPROSES' | 'SELESAI')}
                options={['DIPROSES', 'SELESAI']}
              />
              <Textarea label="Catatan tindak lanjut" rows={2} value={followUp} onChange={(e) => setFollowUp(e.target.value)} />
              <div className="flex gap-2">
                <Button type="button" onClick={update}>Simpan Status</Button>
                <Button type="button" variant="ghost" onClick={() => setPicked(null)}>Batal</Button>
              </div>
            </div>
          </Card>
        )
      }
      columns={[
        { header: 'Aset', cell: (i) => <span className="font-medium text-ink">{i.asset_code} — {i.asset_name}</span> },
        { header: 'Jenis', cell: (i) => <Badge status={i.incident_type} /> },
        { header: 'Tanggal', cell: (i) => <span className="whitespace-nowrap font-mono text-[12.5px]">{tanggal(i.occurred_date)}</span> },
        { header: 'Penanggung Jawab', cell: (i) => i.responsible_name ?? '—' },
        { header: 'Status', cell: (i) => <Badge status={i.status} /> },
      ]}
    />
  );
}
