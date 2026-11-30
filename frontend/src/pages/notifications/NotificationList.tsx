
// SCR-18 Notifikasi (FSD-2.21) — Integrasi Backend
import { useCallback, useEffect, useState } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button, Card } from '@/components/ui';
import { cn } from '@/lib/format';
import { api } from '@/lib/api';

interface AppNotification {
  notification_id: string;
  type: string;
  title: string;
  message: string;
  related_id: string | null;
  is_read: boolean;
  created_at: string;
}

export default function NotificationList() {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await api.get<AppNotification[]>('/notifications');
      setItems(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengambil data notifikasi.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const markAsRead = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/read`, {});
      setItems((current) =>
        current.map((item) =>
          item.notification_id === id
            ? { ...item, is_read: true }
            : item,
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menandai notifikasi sebagai dibaca.',
      );
    }
  };

  const markAllAsRead = async () => {
    setSaving(true);
    setError('');

    try {
      await api.post('/notifications/read-all', {});
      setItems((current) =>
        current.map((item) => ({ ...item, is_read: true })),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menandai semua notifikasi sebagai dibaca.',
      );
    } finally {
      setSaving(false);
    }
  };

  const unread = items.filter((item) => !item.is_read).length;

  const formatTime = (value: string) => {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '-';

    return date.toLocaleString('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  };

  return (
    <>
      <PageHeader
        code="SCR-18"
        eyebrow="Utama"
        title="Notifikasi"
        subtitle={`${unread} belum dibaca`}
        actions={
          <Button
            variant="secondary"
            icon="check"
            disabled={saving || unread === 0}
            onClick={markAllAsRead}
          >
            {saving ? 'Menyimpan...' : 'Tandai semua dibaca'}
          </Button>
        }
      />

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
          <button
            type="button"
            className="ml-2 font-medium underline"
            onClick={() => void loadNotifications()}
          >
            Coba lagi
          </button>
        </div>
      )}

      <Card title="Semua Notifikasi" no={1} flush>
        {loading ? (
          <div className="px-5 py-10 text-center text-sm text-ink/50">
            Memuat notifikasi...
          </div>
        ) : items.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-ink/50">
            Belum ada notifikasi.
          </div>
        ) : (
          <ul className="divide-y divide-slate-900/[0.07]">
            {items.map((notification) => (
              <li
                key={notification.notification_id}
                className={cn(
                  'flex items-start gap-4 px-5 py-4 transition',
                  !notification.is_read && 'bg-brand-400/[0.05]',
                )}
              >
                <span
                  className={cn(
                    'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                    notification.is_read
                      ? 'bg-white'
                      : 'bg-ember-400 shadow-soft',
                  )}
                />

                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      'text-sm',
                      notification.is_read
                        ? 'text-ink/80'
                        : 'font-medium text-ink',
                    )}
                  >
                    {notification.title}
                  </p>

                  <p className="mt-0.5 text-sm text-ink/60">
                    {notification.message}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="font-mono text-[11px] text-ink/50">
                    {formatTime(notification.created_at)}
                  </span>

                  {!notification.is_read && (
                    <button
                      type="button"
                      className="font-mono text-[11px] text-brand-700 hover:text-ink"
                      onClick={() =>
                        void markAsRead(notification.notification_id)
                      }
                    >
                      Tandai dibaca
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
