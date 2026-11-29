
// SCR-04 Manajemen Pengguna (FSD-2.3, 2.4) — Integrasi Backend
import { useCallback, useEffect, useMemo, useState } from 'react';
import { TableFormPage, TrackingCode } from '@/components/templates';
import { Alert, Badge, Card, Input, Toggle } from '@/components/ui';
import { api, ApiError } from '@/lib/api';

interface UserRow {
  user_id: string;
  full_name: string;
  username: string;
  email?: string | null;
  phone?: string | null;
  division?: string | null;
  roles: string[];
  is_active: boolean;
}

interface TemporaryPassword {
  username: string;
  password: string;
}

interface UserListResponse {
  data: UserRow[];
  meta?: {
    current_page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

interface ResetPasswordResponse {
  temporary_password: string;
}

export default function UserList() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [active, setActive] = useState(true);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [tempPassword, setTempPassword] = useState<TemporaryPassword | null>(null);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const result = await api.page<UserRow>(
        '/users?page=1&per_page=100',
      );

      setUsers(result.data ?? []);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Gagal mengambil daftar pengguna.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return users;

    return users.filter(
      (user) =>
        user.full_name.toLowerCase().includes(keyword) ||
        user.username.toLowerCase().includes(keyword) ||
        user.roles.some((role) => role.toLowerCase().includes(keyword)),
    );
  }, [users, search]);

  const handleResetPassword = async (user: UserRow) => {
    const confirmed = window.confirm(
      `Reset password untuk akun ${user.username}? Password lama tidak akan berlaku lagi.`,
    );

    if (!confirmed) return;

    try {
      setResettingId(user.user_id);
      setError('');
      setTempPassword(null);

      const result = await api.post<ResetPasswordResponse>(
        `/users/${user.user_id}/reset-password`,
      );

      if (!result?.temporary_password) {
        throw new Error('Password sementara tidak ditemukan dalam respons backend.');
      }

      setTempPassword({
        username: user.username,
        password: result.temporary_password,
      });

      await loadUsers();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Gagal mereset password.',
      );
    } finally {
      setResettingId(null);
    }
  };

  const activeCount = users.filter((user) => user.is_active).length;
  const inactiveCount = users.length - activeCount;

  return (
    <TableFormPage<UserRow>
      code="SCR-04"
      eyebrow="Administrasi"
      title="Manajemen Pengguna"
      subtitle="Kelola akun Admin, pengurus, dan Pastor."
      listTitle="Daftar Pengguna"
      listActions={
        <Input
        placeholder="Cari nama / username / role"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        />
      }
      rows={filteredUsers}
      rowKey={(user) => user.user_id}
      columns={[
        {
          header: 'Nama',
          cell: (user) => (
            <span className="font-medium text-ink">
              {user.full_name}
            </span>
          ),
        },
        {
          header: 'Username',
          cell: (user) => (
            <span className="whitespace-nowrap font-mono text-xs">
              {user.username}
            </span>
          ),
        },
        {
          header: 'Role',
          cell: (user) =>
            user.roles.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {user.roles.map((role) => (
                  <Badge
                    key={role}
                    status={role}
                    tone="blue"
                    label={role}
                  />
                ))}
              </div>
            ) : (
              '—'
            ),
        },
        {
          header: 'Status',
          cell: (user) => (
            <Badge
              status={user.is_active ? 'AKTIF' : 'NONAKTIF'}
            />
          ),
        },
        {
          header: 'Aksi',
          cell: (user) =>
            user.is_active ? (
              <button
                type="button"
                disabled={resettingId === user.user_id}
                className="whitespace-nowrap font-mono text-xs text-brand-700 hover:text-ink disabled:opacity-50"
                onClick={() => void handleResetPassword(user)}
              >
                {resettingId === user.user_id
                  ? 'Memproses...'
                  : 'Reset Password'}
              </button>
            ) : (
              <span className="text-xs text-ink/50">
                Akun nonaktif
              </span>
            ),
        },
      ]}
      afterTable={
        <>
          {loading && (
            <p className="py-4 text-sm text-ink/60">
              Memuat daftar pengguna...
            </p>
          )}

          {error && (
            <Alert tone="warning">
              {error}
            </Alert>
          )}

          {!loading && !error && filteredUsers.length === 0 && (
            <p className="py-4 text-sm text-ink/60">
              Tidak ada pengguna yang ditemukan.
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-4 text-sm text-ink/65">
            <span>Total pengguna: {users.length}</span>
            <span>Aktif: {activeCount}</span>
            <span>Nonaktif: {inactiveCount}</span>
          </div>

          {tempPassword && (
            <Card
              title={`Password Sementara — ${tempPassword.username}`}
              className="mt-4 ring-1 ring-amber-300/30"
            >
              <p className="mb-3 text-sm text-ink/65">
                Password ini berasal dari backend. Sampaikan secara
                langsung kepada pengguna yang bersangkutan.
              </p>

              <TrackingCode code={tempPassword.password} />

              <div className="mt-4">
                <Alert tone="warning">
                  Pengguna wajib mengganti password sementara ini
                  saat login berikutnya.
                </Alert>
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  className="text-sm font-medium text-ink/70 hover:text-ink"
                  onClick={() => setTempPassword(null)}
                >
                  Tutup
                </button>
              </div>
            </Card>
          )}
        </>
      }
      formTitle="Tambah Pengurus"
      submitLabel="Simpan Pengguna"
      form={
        <>
          <p className="text-sm text-ink/60">
            Form tambah pengguna belum dihubungkan ke endpoint
            pembuatan akun. Gunakan fitur reset password untuk
            pengujian akun yang sudah tersedia.
          </p>

          <Toggle
            checked={active}
            onChange={setActive}
            label="Status aktif"
          />
        </>
      }
    />
  );
}
