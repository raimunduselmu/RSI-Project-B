// SCR-36 Pengumuman & Templat Notifikasi (FSD-2.38) — Template B (form di kiri)
// Data: POST /communications/announcements · GET /communications/notification-logs
import { useState, type FormEvent } from 'react';
import { TableFormPage } from '@/components/templates';
import { Alert, Badge, Input, Select, Textarea } from '@/components/ui';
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

const TARGETS = [
  { value: 'PENGURUS', label: 'Semua pengurus' },
  { value: 'SEMUA_UMAT', label: 'Semua umat' },
  { value: 'MAHASISWA', label: 'Mahasiswa' },
];

export default function AnnouncementList() {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [app, setApp] = useState(true);
  const [email, setEmail] = useState(false);
  const [target, setTarget] = useState('PENGURUS');
  const [publishAt, setPublishAt] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const { rows, error: listError, reload } = usePaged<Log>('/communications/notification-logs?per_page=50');
  const err = (k: string) => error?.details?.[k]?.[0];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const channels = [app && 'APLIKASI', email && 'EMAIL'].filter(Boolean) as string[];
    if (!channels.length) return setError(new ApiError(422, 'ERR-VAL-01', 'Pilih minimal satu kanal.'));
    setSaving(true);
    try {
      await api.post('/communications/announcements', {
        title: title.trim(),
        message: message.trim(),
        channels,
        target_group: target,
        ...(publishAt ? { publish_at: publishAt } : {}),
      });
      setSuccess(publishAt ? 'Pengumuman dijadwalkan.' : 'Pengumuman dikirim.');
      setTitle('');
      setMessage('');
      setPublishAt('');
      reload();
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
      formTitle="Buat Pengumuman"
      submitLabel="Kirim / Jadwalkan"
      onSubmit={submit}
      loading={saving}
      form={
        <>
          {success && <Alert tone="success">{success}</Alert>}
          {error && !error.details && <Alert tone="error">{error.message}</Alert>}
          <Input no={1} label="Judul" required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} error={err('title')} />
          <Textarea no={2} label="Pesan" required maxLength={1000} rows={4} value={message} onChange={(e) => setMessage(e.target.value)} error={err('message')} />
          <div className="space-y-1.5">
            <p className="field-label">Kanal <span className="text-rose-600">*</span></p>
            <div className="flex gap-5 text-sm text-ink/85">
              <label className="flex items-center gap-2"><input type="checkbox" className="check" checked={app} onChange={(e) => setApp(e.target.checked)} /> Aplikasi</label>
              <label className="flex items-center gap-2"><input type="checkbox" className="check" checked={email} onChange={(e) => setEmail(e.target.checked)} /> Email</label>
            </div>
            <p className="text-xs text-ink/55">WhatsApp tidak dikirim otomatis; gunakan tautan wa.me. Email baru terkirim setelah SMTP dikonfigurasi.</p>
            {err('channels') && <p className="text-xs text-rose-600">{err('channels')}</p>}
          </div>
          <Select no={4} label="Kelompok Penerima" required value={target} onChange={(e) => setTarget(e.target.value)} options={TARGETS} error={err('target_group')} />
          <Input no={5} label="Jadwal Kirim" type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} hint="Kosongkan untuk kirim sekarang" error={err('publish_at')} />
        </>
      }
      listTitle="Log Pengiriman"
      afterTable={listError && <Alert tone="error">{listError.message}</Alert>}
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
