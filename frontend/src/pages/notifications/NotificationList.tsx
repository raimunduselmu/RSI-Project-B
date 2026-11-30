// SCR-18 Notifikasi (FSD-2.21) — Template A (daftar)
// Data: GET /notifications (meta.unread) · PATCH /notifications/:id/read · POST /notifications/read-all
import { PageHeader } from '@/components/shared/PageHeader';
import { Alert, Button, Card } from '@/components/ui';
import { usePaged } from '@/hooks/usePaged';
import { api } from '@/lib/api';
import { cn, tanggalJam } from '@/lib/format';

// Langkah 1: bentuk data mengikuti backend (SELECT di notifications.service.ts)
interface Notification {
  notification_id: string;
  type: string;
  title: string;
  message: string;
  related_id: string | null;
  is_read: boolean;
  created_at: string;
}

export default function NotificationList() {
  // Langkah 2: ambil data dari backend (pengganti const INIT)
  const { rows, meta, loading, error, reload } = usePaged<Notification>('/notifications?per_page=50');
  // backend mengirim jumlah belum dibaca di meta.unread
  const unread = (meta as { unread?: number } | null)?.unread ?? rows.filter((n) => !n.is_read).length;

  // Langkah 3: aksi dikirim ke backend, lalu muat ulang daftar
  const markRead = async (id: string) => {
    await api.patch(`/notifications/${id}/read`);
    reload();
  };
  const markAll = async () => {
    await api.post('/notifications/read-all');
    reload();
  };

  return (
    <>
      <PageHeader
        code="SCR-18"
        eyebrow="Utama"
        title="Notifikasi"
        subtitle={`${unread} belum dibaca`}
        actions={
          <Button variant="secondary" icon="check" onClick={markAll} disabled={unread === 0}>
            Tandai semua dibaca
          </Button>
        }
      />
      {error && <Alert tone="error">{error.message}</Alert>}
      <Card title="Semua Notifikasi" no={1} flush>
        {!loading && rows.length === 0 && <p className="px-5 py-8 text-center text-sm text-ink/50">Belum ada notifikasi.</p>}
        <ul className="divide-y divide-slate-900/[0.07]">
          {rows.map((n) => (
            <li key={n.notification_id} className={cn('flex items-start gap-4 px-5 py-4 transition', !n.is_read && 'bg-brand-400/[0.05]')}>
              <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.is_read ? 'bg-white' : 'bg-ember-400 shadow-soft')} />
              <div className="min-w-0 flex-1">
                <p className={cn('text-sm', n.is_read ? 'text-ink/80' : 'font-medium text-ink')}>{n.title}</p>
                <p className="mt-0.5 text-sm text-ink/60">{n.message}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="font-mono text-[11px] text-ink/50">{tanggalJam(n.created_at)}</span>
                {!n.is_read && (
                  <button className="font-mono text-[11px] text-brand-700 hover:text-ink" onClick={() => markRead(n.notification_id)}>
                    Tandai dibaca
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
