
// SCR-04 Manajemen Pengguna (FSD-2.3, 2.4) — Integrasi Backend
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { TableFormPage, TrackingCode } from '@/components/templates';
import { Alert, Badge, Card, Input } from '@/components/ui';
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

interface ResetPasswordResponse {
  temporary_password: string;
}

// Peran yang bisa diberikan (sama dengan ROLES di backend)
const ROLE_OPTIONS = ['Admin', 'Sarpras', 'PHT', 'Liturgi', 'Bendahara', 'Pastor'];
const EMPTY_FORM = { full_name: '', username: '', email: '', phone: '', division: '' };

export default function UserList() {
  const [users, setUsers] = useState<UserRow[]>([]);
  // Form tambah pengguna (POST /users). Akun baru aktif dan wajib ganti password saat login pertama.
  const [form, setForm] = useState(EMPTY_FORM);
  const [roles, setRoles] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<ApiError | null>(null);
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

  const handleActivate = async (user: UserRow) => {
    if (!window.confirm(`Aktifkan kembali akun ${user.username}? Akun bisa login lagi (pastikan sudah punya role).`)) return;
    try {
      setError('');
      await api.patch(`/users/${user.user_id}`, { is_active: true });
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengaktifkan akun.');
    }
  };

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

  const setField = (k: keyof typeof EMPTY_FORM) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const fieldErr = (k: string) => formError?.details?.[k]?.[0];

  const createUser = async (e?: FormEvent) => {
    e?.preventDefault();
    setFormError(null);
    setTempPassword(null);
    setSaving(true);
    try {
      const result = await api.post<{ user: UserRow; temporary_password: string }>('/users', {
        full_name: form.full_name.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        division: form.division.trim(),
        roles,
      });
      setTempPassword({ username: result.user?.username ?? form.username.trim(), password: result.temporary_password });
      setForm(EMPTY_FORM);
      setRoles([]);
      await loadUsers();
    } catch (err) {
      setFormError(err as ApiError);
    } finally {
      setSaving(false);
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
              <button
                type="button"
                className="text-sm font-medium text-ember-700 hover:underline"
                onClick={() => void handleActivate(user)}
              >
                Aktifkan
              </button>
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
      onSubmit={createUser}
      loading={saving}
      form={
        <>
          {formError && !formError.details && <Alert tone="error">{formError.message}</Alert>}
          <Input no={1} label="Nama Lengkap" required maxLength={100} value={form.full_name} onChange={setField('full_name')} error={fieldErr('full_name')} />
          <Input no={2} label="Username" required maxLength={50} placeholder="mis. agnes.liturgi" value={form.username} onChange={setField('username')} error={fieldErr('username')} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Email" type="email" value={form.email} onChange={setField('email')} error={fieldErr('email')} />
            {/* DISEMBUNYIKAN (fitur ditunda): Telepon */}
          </div>
          {/* DISEMBUNYIKAN (fitur ditunda): Divisi (isian manual) */}
          <div className="space-y-1.5">
            <p className="field-label">
              Role <span className="text-rose-600">*</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              {ROLE_OPTIONS.map((r) => (
                <label key={r} className="flex items-center gap-2 text-sm text-ink/80">
                  <input
                    type="checkbox"
                    className="check"
                    checked={roles.includes(r)}
                    onChange={(e) => setRoles((cur) => (e.target.checked ? [...cur, r] : cur.filter((x) => x !== r)))}
                  />
                  {r}
                </label>
              ))}
            </div>
            {fieldErr('roles') && <p className="text-xs text-rose-600">{fieldErr('roles')}</p>}
          </div>
          <p className="text-xs text-ink/55">Password sementara ditampilkan sekali setelah disimpan. Pengguna wajib menggantinya saat login pertama.</p>
        </>
      }
    />
  );
}
