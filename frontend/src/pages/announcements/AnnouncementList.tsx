// SCR-36 Pengumuman & Templat Notifikasi (FSD-2.38) — Template B (form di kiri)
// Data: POST /communications/announcements · GET /communications/notification-logs
import { useState, type FormEvent } from 'react';
import { TableFormPage } from '@/components/templates';
import { Alert, Badge, Button, Card, Input, Select, Table, Textarea } from '@/components/ui';
import { usePaged } from '@/hooks/usePaged';
import { api, ApiError } from '@/lib/api';
import { tanggalJam } from '@/lib/format';

// Bentuk data MENGIKUTI respons backend (listNotificationLogs di communications.service.ts)
interface Log {
  log_id: string;
  announcement_title: string | null;
  recipient: string;
  channel: string;
  status: string; // PENDING | SENT | FAILED
  attempts: number;
  last_error: string | null;
  sent_at: string | null;
  created_at: string;
}

interface Managed {
  announcement_id: string;
  title: string;
  message: string;
  target_group: string;
  publish_at: string;
  status: string; // TERJADWAL | DIPROSES | TERBIT | GAGAL | DIBATALKAN
}

/** UTC dari server → nilai input datetime-local (WIB) */
const toWibLocal = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3600 * 1000).toISOString().slice(0, 16);

const TARGETS = [
  { value: 'PENGURUS', label: 'Semua pengurus' },
  { value: 'SEMUA_UMAT', label: 'Semua umat' },
  { value: 'MAHASISWA', label: 'Mahasiswa' },
];

export default function AnnouncementList() {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [target, setTarget] = useState('PENGURUS');
  const [publishAt, setPublishAt] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const { rows, error: listError, reload } = usePaged<Log>('/communications/notification-logs?per_page=50');
  const { rows: managed, reload: reloadManaged } = usePaged<Managed>('/communications/announcements/manage?per_page=20');
  const err = (k: string) => error?.details?.[k]?.[0];

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setMessage('');
    setTarget('PENGURUS');
    setPublishAt('');
    setError(null);
  };

  const startEdit = (a: Managed) => {
    setEditingId(a.announcement_id);
    setTitle(a.title);
    setMessage(a.message);
    setTarget(a.target_group);
    setPublishAt(toWibLocal(a.publish_at));
    setError(null);
    setSuccess(null);
  };

  const cancelAnnouncement = async (a: Managed) => {
    if (!window.confirm(`Batalkan pengumuman "${a.title}"? Pengumuman tidak akan dikirim.`)) return;
    setError(null);
    setSuccess(null);
    try {
      await api.post(`/communications/announcements/${a.announcement_id}/cancel`, {});
      setSuccess('Pengumuman dibatalkan.');
      if (editingId === a.announcement_id) resetForm();
      reloadManaged();
    } catch (e2) {
      setError(e2 as ApiError);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const channels = ['APLIKASI']; // kanal email dinonaktifkan; pengumuman tampil di aplikasi
    setSaving(true);
    try {
      if (editingId) {
        await api.patch(`/communications/announcements/${editingId}`, {
          title: title.trim(),
          message: message.trim(),
          target_group: 'PENGURUS', // selalu semua pengurus
          ...(publishAt ? { publish_at: publishAt } : {}),
        });
        setSuccess('Pengumuman diperbarui.');
        resetForm();
        reloadManaged();
        return;
      }
      await api.post('/communications/announcements', {
        title: title.trim(),
        message: message.trim(),
        channels,
        target_group: 'PENGURUS', // selalu semua pengurus
        ...(publishAt ? { publish_at: publishAt } : {}),
      });
      setSuccess(publishAt ? 'Pengumuman dijadwalkan.' : 'Pengumuman dikirim.');
      setTitle('');
      setMessage('');
      setPublishAt('');
      reload();
      reloadManaged();
    } catch (e2) {
      setError(e2 as ApiError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <TableFormPage<Log>
      code="SCR-36"
      eyebrow="Komunikasi"
      title="Pengumuman & Templat Notifikasi"
      formSide="left"
      formTitle={editingId ? 'Ubah Pengumuman Terjadwal' : 'Buat Pengumuman'}
      submitLabel={editingId ? 'Simpan Perubahan' : 'Kirim / Jadwalkan'}
      onSubmit={submit}
      loading={saving}
      form={
        <>
          {success && <Alert tone="success">{success}</Alert>}
          {error && !error.details && <Alert tone="error">{error.message}</Alert>}
          <Input no={1} label="Judul" required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} error={err('title')} />
          <Textarea no={2} label="Pesan" required maxLength={1000} rows={4} value={message} onChange={(e) => setMessage(e.target.value)} error={err('message')} />
          <p className="text-xs text-ink/55">Pengumuman tampil di aplikasi (notifikasi dan halaman pengumuman). WhatsApp tidak dikirim otomatis; gunakan tautan wa.me.</p>
          {/* DISEMBUNYIKAN (fitur ditunda): Kelompok Penerima — pengumuman otomatis dikirim ke semua pengurus (PENGURUS)
          <Select no={3} label="Kelompok Penerima" required value={target} onChange={(e) => setTarget(e.target.value)} options={TARGETS} error={err('target_group')} /> */}
          <Input no={4} label="Jadwal Kirim" type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} hint="Kosongkan untuk kirim sekarang" error={err('publish_at')} />
          {editingId && (
            <Button type="button" variant="secondary" onClick={resetForm}>
              Batal Ubah
            </Button>
          )}
        </>
      }
      listTitle="Log Pengiriman"
      afterTable={
        <>
          {listError && <Alert tone="error">{listError.message}</Alert>}
          <Card title="Kelola Pengumuman">
            <p className="mb-3 text-xs text-ink/55">Pengumuman berstatus TERJADWAL masih bisa diubah atau dibatalkan. Yang sudah terbit tidak bisa diubah.</p>
            <Table
              rows={managed}
              rowKey={(a) => a.announcement_id}
              columns={[
                { header: 'Judul', cell: (a) => a.title },
                { header: 'Jadwal', cell: (a) => <span className="whitespace-nowrap font-mono text-[12.5px]">{tanggalJam(a.publish_at)}</span> },
                { header: 'Status', cell: (a) => <Badge status={a.status} /> },
                {
                  header: 'Aksi',
                  cell: (a) =>
                    a.status === 'TERJADWAL' ? (
                      <span className="flex gap-2">
                        <Button type="button" variant="secondary" onClick={() => startEdit(a)}>Ubah</Button>
                        <Button type="button" variant="secondary" onClick={() => cancelAnnouncement(a)}>Batalkan</Button>
                      </span>
                    ) : null,
                },
              ]}
            />
          </Card>
        </>
      }
      rows={rows}
      rowKey={(l) => l.log_id}
      columns={[
        { header: 'Pengumuman', cell: (l) => l.announcement_title ?? '—' },
        { header: 'Penerima', cell: (l) => l.recipient },
        { header: 'Kanal', cell: (l) => <span className="font-mono text-[12px]">{l.channel}</span> },
        { header: 'Waktu', cell: (l) => <span className="whitespace-nowrap font-mono text-[12.5px]">{tanggalJam(l.sent_at ?? l.created_at)}</span> },
        { header: 'Status', cell: (l) => <Badge status={l.status} /> },
        { header: 'Percobaan', cell: (l) => `${l.attempts}/3`, align: 'center' },
      ]}
    />
  );
}
