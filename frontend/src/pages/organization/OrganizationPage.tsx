
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '@/lib/api';

// SCR-23 Periode, Divisi & Jabatan (FSD-2.25)

interface Period {
  period_id: number;
  period_name: string;
  start_date: string;
  end_date: string;
  status: 'AKTIF' | 'ARSIP';
  division_count: number;
  active_officer_count: number;
}

interface OfficerAssignment {
  officer_id: string;
  member_id: string;
  full_name: string;
  username: string | null;
  position_id: number;
  position_name: string;
  is_leader: boolean;
  division_id: number;
  division_name: string;
  period_id: number;
  period_name: string;
  role_name: string | null;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
}

interface Position {
  position_id: number;
  division_id: number;
  position_name: string;
  is_leader: boolean;
  is_active?: boolean;
  role_name: string | null;
  role_inherited?: boolean;
  officers: OfficerAssignment[];
}

interface Division {
  division_id: number;
  division_name: string;
  description: string | null;
  is_active?: boolean;
  role_name: string | null;
  positions: Position[];
}

interface DivisionResponse {
  period: Period | null;
  divisions: Division[];
}

interface LoginAccount {
  user_id: string;
  full_name: string;
  username: string;
}

interface Member {
  member_id: string;
  full_name: string;
  member_category: string;
  nim_nip: string | null;
  status: string;
}

const ROLES = ['Sarpras', 'PHT', 'Liturgi', 'Bendahara'];

// Jabatan disederhanakan jadi dua pilihan per divisi. Pengurus Harian: Ketua / Wakil Ketua; divisi lain: Kepala Divisi / Staff.
const isPht = (d: { role_name: string | null; division_name?: string }) => d.role_name === 'PHT' || /^(pht|pengurus harian)/i.test((d.division_name ?? '').trim());
const leaderLabel = (d: { role_name: string | null; division_name?: string }) => (isPht(d) ? 'Ketua' : 'Kepala Divisi');
const staffLabel = (d: { role_name: string | null; division_name?: string }) => (isPht(d) ? 'Wakil Ketua' : 'Staff');
const positionNameFor = (d: { role_name: string | null; division_name: string }, leader: boolean) =>
  isPht(d) ? (leader ? 'Ketua' : 'Wakil Ketua') : `${leader ? 'Kepala Divisi' : 'Staff'} ${d.division_name}`;

const today = () => new Date().toLocaleDateString('en-CA');

const inputClass =
  'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800 outline-none focus:border-ember-500 focus:ring-2 focus:ring-ember-100';

const buttonClass =
  'rounded-lg bg-ember-500 px-4 py-2 text-sm font-medium text-white hover:bg-ember-600 disabled:cursor-not-allowed disabled:opacity-50';

const secondaryButtonClass =
  'rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50';

function dateValue(value: string) {
  return value?.slice(0, 10) ?? '';
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Terjadi kesalahan.';
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-base font-semibold text-stone-800">{title}</h2>
      {children}
    </section>
  );
}

export default function OrganizationPage() {
  const [periods, setPeriods] = useState<Period[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState('');
  const [structure, setStructure] = useState<DivisionResponse>({
    period: null,
    divisions: [],
  });
  const [officers, setOfficers] = useState<OfficerAssignment[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  /** akun login yang bisa ditautkan ke pengurus (dibuat dulu di Manajemen Pengguna) */
  const [accounts, setAccounts] = useState<LoginAccount[]>([]);
  const [selectedAccounts, setSelectedAccounts] = useState<Record<number, string>>({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [periodName, setPeriodName] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  /** mode membuat periode baru (setelah periode lama diarsipkan) */
  const [creating, setCreating] = useState(false);
  /** pengurus yang sedang diubah keterangan masa jabatannya */
  const [editingOfficer, setEditingOfficer] = useState<{ id: string; end: string; account: string } | null>(null);

  // DISEMBUNYIKAN: nama & deskripsi divisi diketik manual (kini nama divisi = pilihan dropdown)
  const [divisionRole, setDivisionRole] = useState('');

  const [positionKinds, setPositionKinds] = useState<Record<number, 'LEADER' | 'STAFF'>>({});

  const [selectedMembers, setSelectedMembers] = useState<Record<number, string>>({});

  // Umat yang sudah menjabat aktif tidak boleh ditempatkan lagi di jabatan lain
  const busyMemberIds = new Set(
    structure.divisions.flatMap((d) =>
      d.positions.flatMap((p) => p.officers.filter((o) => o.is_active !== false).map((o) => o.member_id)),
    ),
  );
  const availableMembers = members.filter((m) => !busyMemberIds.has(m.member_id));

  const [copyFromPeriod, setCopyFromPeriod] = useState('');

  const selectedPeriod = periods.find(
    (period) => String(period.period_id) === selectedPeriodId,
  );

  const isEditable = selectedPeriod?.status === 'AKTIF';

  const loadPeriods = useCallback(async () => {
    const result = await api.get<Period[]>('/periods');
    setPeriods(result);

    setSelectedPeriodId((current) => {
      if (current && result.some((p) => String(p.period_id) === current)) {
        return current;
      }

      const active = result.find((p) => p.status === 'AKTIF');
      return String(active?.period_id ?? result[0]?.period_id ?? '');
    });

    return result;
  }, []);

  const loadMembers = useCallback(async () => {
    const result = await api.page<Member>(
      '/members?status=AKTIF&page=1&per_page=100',
    );

    setMembers(result.data);
  }, []);

  const loadAccounts = useCallback(async () => {
    try {
      const result = await api.page<LoginAccount>('/users?is_active=true&page=1&per_page=100');
      setAccounts(result.data);
    } catch {
      setAccounts([]); // hanya Admin yang boleh melihat daftar pengguna
    }
  }, []);

  const loadStructure = useCallback(async (periodId: string) => {
    if (!periodId) {
      setStructure({ period: null, divisions: [] });
      setOfficers([]);
      return;
    }

    const [divisionResult, officerResult] = await Promise.all([
      api.get<DivisionResponse>(`/divisions?period_id=${periodId}&include_inactive=1`),
      api.get<OfficerAssignment[]>(
        `/officers?period_id=${periodId}&active=1`,
      ),
    ]);

    setStructure(divisionResult);
    setOfficers(officerResult);
  }, []);

  const refresh = useCallback(async () => {
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const result = await loadPeriods();

      const active = result.find((p) => p.status === 'AKTIF');
      const current = result.find(
        (p) => String(p.period_id) === selectedPeriodId,
      );
      const target = current ?? active ?? result[0];

      if (target) {
        const id = String(target.period_id);
        setSelectedPeriodId(id);
        await loadStructure(id);
      } else {
        setStructure({ period: null, divisions: [] });
        setOfficers([]);
      }

      await loadMembers();
      await loadAccounts();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [loadPeriods, loadMembers, loadAccounts, loadStructure, selectedPeriodId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!selectedPeriodId) return;

    let cancelled = false;

    const load = async () => {
      try {
        const [divisionResult, officerResult] = await Promise.all([
          api.get<DivisionResponse>(`/divisions?period_id=${selectedPeriodId}&include_inactive=1`),
          api.get<OfficerAssignment[]>(
            `/officers?period_id=${selectedPeriodId}&active=1`,
          ),
        ]);

        if (!cancelled) {
          setStructure(divisionResult);
          setOfficers(officerResult);
        }
      } catch (err) {
        if (!cancelled) setError(errorMessage(err));
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [selectedPeriodId]);

  async function runAction(action: () => Promise<unknown>, message: string) {
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await action();
      setSuccess(message);
      await loadPeriods();

      if (selectedPeriodId) {
        await loadStructure(selectedPeriodId);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!periodName.trim() || !periodStart || !periodEnd) {
      setError('Lengkapi seluruh data periode.');
      return;
    }

    await runAction(async () => {
      if (!creating && selectedPeriod && selectedPeriod.status === 'AKTIF') {
        await api.patch(`/periods/${selectedPeriod.period_id}`, {
          period_name: periodName.trim(),
          start_date: periodStart,
          end_date: periodEnd,
        });
      } else {
        const made = await api.post<{ period_id: number }>('/periods', {
          period_name: periodName.trim(),
          start_date: periodStart,
          end_date: periodEnd,
        });
        setCreating(false);
        if (made?.period_id) setSelectedPeriodId(String(made.period_id));
      }
    }, 'Data periode berhasil disimpan.');
  }

  function selectPeriod(id: string) {
    setSelectedPeriodId(id);

    const period = periods.find((p) => String(p.period_id) === id);

    if (period) {
      setPeriodName(period.period_name);
      setPeriodStart(dateValue(period.start_date));
      setPeriodEnd(dateValue(period.end_date));
    }
  }

  useEffect(() => {
    if (creating) {
      setPeriodName('');
      setPeriodStart('');
      setPeriodEnd('');
    } else if (selectedPeriod) {
      setPeriodName(selectedPeriod.period_name);
      setPeriodStart(dateValue(selectedPeriod.start_date));
      setPeriodEnd(dateValue(selectedPeriod.end_date));
    } else {
      setPeriodName('');
      setPeriodStart('');
      setPeriodEnd('');
    }
  }, [selectedPeriodId, periods, selectedPeriod, creating]);

  async function archivePeriod() {
    if (!selectedPeriod) return;

    const confirmation = window.prompt(
      `Pengarsipan tidak dapat dibatalkan.\nKetik nama periode "${selectedPeriod.period_name}" untuk melanjutkan:`,
    );

    if (confirmation === null) return;

    await runAction(async () => {
      await api.post(`/periods/${selectedPeriod.period_id}/archive`, {
        confirm_name: confirmation,
      });
    }, 'Periode berhasil diarsipkan.');
  }

  async function copyStructureAction() {
    if (!selectedPeriod || !copyFromPeriod) {
      setError('Pilih periode sumber terlebih dahulu.');
      return;
    }

    await runAction(async () => {
      await api.post(
        `/periods/${selectedPeriod.period_id}/copy-structure`,
        { from_period_id: Number(copyFromPeriod) },
      );
    }, 'Struktur berhasil disalin.');
  }

  async function createDivision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!divisionRole) {
      setError('Pilih divisi terlebih dahulu.');
      return;
    }

    await runAction(async () => {
      await api.post('/divisions', {
        period_id: Number(selectedPeriodId),
        division_name: divisionRole,
        description: null,
        role_name: divisionRole || null,
      });

      setDivisionRole('');
    }, 'Divisi berhasil ditambahkan.');
  }

  async function updateDivision(division: Division) {
    const name = window.prompt('Nama divisi:', division.division_name);
    if (name === null || !name.trim()) return;

    const description = window.prompt(
      'Deskripsi divisi:',
      division.description ?? '',
    );
    if (description === null) return;

    await runAction(async () => {
      await api.patch(`/divisions/${division.division_id}`, {
        division_name: name.trim(),
        description: description || null,
      });
    }, 'Divisi berhasil diperbarui.');
  }

  /** Soft delete divisi: ditolak server bila masih ada pengurus aktif */
  async function toggleDivision(division: Division) {
    const active = division.is_active !== false;
    if (active && !window.confirm(`Nonaktifkan divisi ${division.division_name}? Data tetap tersimpan dan bisa diaktifkan lagi.`)) return;
    await runAction(async () => {
      await api.post(`/divisions/${division.division_id}/${active ? 'deactivate' : 'activate'}`, {});
    }, active ? 'Divisi dinonaktifkan.' : 'Divisi diaktifkan kembali.');
  }

  async function renamePosition(position: Position) {
    const name = window.prompt('Nama jabatan:', position.position_name);
    if (name === null || !name.trim()) return;
    await runAction(async () => {
      await api.patch(`/positions/${position.position_id}`, { position_name: name.trim() });
    }, 'Jabatan berhasil diperbarui.');
  }

  async function togglePosition(position: Position) {
    const active = position.is_active !== false;
    if (active && !window.confirm(`Nonaktifkan jabatan ${position.position_name}? Data tetap tersimpan dan bisa diaktifkan lagi.`)) return;
    await runAction(async () => {
      await api.post(`/positions/${position.position_id}/${active ? 'deactivate' : 'activate'}`, {});
    }, active ? 'Jabatan dinonaktifkan.' : 'Jabatan diaktifkan kembali.');
  }

  async function createPosition(
    event: FormEvent<HTMLFormElement>,
    division: Division,
    kind: 'LEADER' | 'STAFF',
  ) {
    event.preventDefault();

    const leader = kind === 'LEADER';

    await runAction(async () => {
      // nama jabatan disusun otomatis; role mengikuti role divisi
      await api.post(`/divisions/${division.division_id}/positions`, {
        position_name: positionNameFor(division, leader),
        is_leader: leader,
        role_name: null,
      });

      setPositionKinds((old) => {
        const next = { ...old };
        delete next[division.division_id];
        return next;
      });
    }, 'Jabatan berhasil ditambahkan.');
  }

  async function assignOfficer(
    event: FormEvent<HTMLFormElement>,
    positionId: number,
  ) {
    event.preventDefault();

    const memberId = selectedMembers[positionId];

    if (!memberId) {
      setError('Pilih umat terlebih dahulu.');
      return;
    }

    // Tanggal mulai harus di dalam periode: pakai hari ini bila masuk rentang, jika tidak pakai awal periode
    const t = today();
    const pStart = selectedPeriod ? dateValue(selectedPeriod.start_date) : t;
    const pEnd = selectedPeriod ? dateValue(selectedPeriod.end_date) : t;
    const startDate = t >= pStart && t <= pEnd ? t : pStart;

    await runAction(async () => {
      await api.post('/officers', {
        member_id: memberId,
        position_id: positionId,
        ...(selectedAccounts[positionId] ? { user_id: selectedAccounts[positionId] } : {}),
        start_date: startDate,
      });

      setSelectedMembers((old) => ({ ...old, [positionId]: '' }));
      setSelectedAccounts((old) => ({ ...old, [positionId]: '' }));
    }, 'Pengurus berhasil ditetapkan.');
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- fitur disembunyikan (ditunda)
  async function endOfficer(officer: OfficerAssignment) {
    if (!window.confirm(
      `Akhiri jabatan ${officer.full_name} sebagai ${officer.position_name}?`,
    )) return;

    await runAction(async () => {
      await api.patch(`/officers/${officer.officer_id}`, {
        end_date: today(),
      });
    }, 'Masa jabatan berhasil diakhiri.');
  }

  async function saveOfficerEnd(officer: OfficerAssignment) {
    if (!editingOfficer) return;
    const end = editingOfficer.end;
    if (end && end < today() && !window.confirm(
      `Tandai ${officer.full_name} sudah selesai menjabat sebagai ${officer.position_name} (terakhir ${end})? Role dari jabatan ini akan dicabut.`,
    )) return;

    await runAction(async () => {
      await api.patch(`/officers/${officer.officer_id}`, {
        end_date: end || null,
        ...(editingOfficer.account ? { user_id: editingOfficer.account } : {}),
      });
      setEditingOfficer(null);
    }, end ? 'Keterangan masa jabatan disimpan.' : 'Tanggal selesai dikosongkan.');
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- fitur disembunyikan (ditunda)
  async function cancelOfficer(officer: OfficerAssignment) {
    if (!window.confirm(
      `Batalkan penetapan ${officer.full_name} sebagai ${officer.position_name}? Gunakan ini jika salah memilih orang; jabatan akan kosong kembali dan Anda bisa memilih orang yang benar.`,
    )) return;

    await runAction(async () => {
      await api.patch(`/officers/${officer.officer_id}`, { cancel: true });
    }, 'Penetapan dibatalkan. Silakan pilih pengurus yang benar.');
  }

  if (loading) {
    return (
      <div className="p-6 text-sm text-stone-500">
        Memuat data periode dan kepengurusan...
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-ember-700">
            Kepengurusan
          </p>
          <h1 className="mt-1 text-2xl font-bold text-stone-900">
            Periode, Divisi & Jabatan
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Kelola periode organisasi dan penetapan pengurus.
          </p>
        </div>

        <button
          type="button"
          className={secondaryButtonClass}
          onClick={() => void refresh()}
          disabled={saving}
        >
          Muat ulang
        </button>
      </header>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {success}
        </div>
      )}

      <Section title="Periode Organisasi">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-stone-700">
              Pilih periode
            </label>
            <select
              className={inputClass}
              value={selectedPeriodId}
              onChange={(event) => selectPeriod(event.target.value)}
            >
              <option value="">Pilih periode</option>
              {periods.map((period) => (
                <option key={period.period_id} value={period.period_id}>
                  {period.period_name} — {period.status}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <span className={`rounded-full px-3 py-2 text-xs font-semibold ${
              isEditable
                ? 'bg-green-100 text-green-700'
                : 'bg-stone-100 text-stone-600'
            }`}>
              {selectedPeriod?.status ?? 'Belum ada periode'}
            </span>
          </div>
        </div>

        <form onSubmit={submitPeriod} className="mt-5 space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-stone-700">
                Nama periode
              </label>
              <input
                className={inputClass}
                value={periodName}
                onChange={(event) => setPeriodName(event.target.value)}
                placeholder="2026/2027"
                pattern="[0-9]{4}/[0-9]{4}"
                required
                disabled={!creating && !!selectedPeriod && !isEditable}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-stone-700">
                Tanggal mulai
              </label>
              <input
                type="date"
                className={inputClass}
                value={periodStart}
                onChange={(event) => setPeriodStart(event.target.value)}
                required
                disabled={!creating && !!selectedPeriod && !isEditable}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-stone-700">
                Tanggal selesai
              </label>
              <input
                type="date"
                className={inputClass}
                value={periodEnd}
                onChange={(event) => setPeriodEnd(event.target.value)}
                min={periodStart || undefined}
                required
                disabled={!creating && !!selectedPeriod && !isEditable}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className={buttonClass}
              disabled={saving || (!creating && !!selectedPeriod && !isEditable)}
            >
              {selectedPeriod && !creating ? 'Simpan perubahan periode' : 'Buat periode'}
            </button>

            {!creating && !periods.some((p) => p.status === 'AKTIF') && (
              <button type="button" className={secondaryButtonClass} onClick={() => setCreating(true)} disabled={saving}>
                + Periode baru
              </button>
            )}

            {creating && (
              <button type="button" className={secondaryButtonClass} onClick={() => setCreating(false)} disabled={saving}>
                Batal
              </button>
            )}

            {isEditable && !creating && (
              <button
                type="button"
                className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
                onClick={() => void archivePeriod()}
                disabled={saving}
              >
                Arsipkan periode
              </button>
            )}
          </div>
        </form>

        {selectedPeriod && (
          <div className="mt-5 border-t border-stone-100 pt-4">
            <h3 className="mb-2 text-sm font-semibold text-stone-700">
              Salin struktur dari periode lain
            </h3>
            <div className="flex flex-wrap gap-2">
              <select
                className={`${inputClass} max-w-sm`}
                value={copyFromPeriod}
                onChange={(event) => setCopyFromPeriod(event.target.value)}
                disabled={!isEditable}
              >
                <option value="">Pilih periode sumber</option>
                {periods
                  .filter((p) => p.period_id !== selectedPeriod.period_id)
                  .map((period) => (
                    <option key={period.period_id} value={period.period_id}>
                      {period.period_name}
                    </option>
                  ))}
              </select>

              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => void copyStructureAction()}
                disabled={saving || !isEditable || !copyFromPeriod}
              >
                Salin struktur
              </button>
            </div>
          </div>
        )}
      </Section>

      {selectedPeriod && (
        <>
          <Section title="Tambah Divisi">
            <form onSubmit={createDivision} className="grid gap-3 md:grid-cols-2">
              {/* DISEMBUNYIKAN: input nama & deskripsi divisi manual (nama divisi dipilih dari dropdown) */}

              <select
                className={inputClass}
                value={divisionRole}
                onChange={(event) => setDivisionRole(event.target.value)}
                required
                disabled={!isEditable}
                aria-label="Pilih divisi"
              >
                <option value="">Pilih divisi</option>
                {ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>

              <button className={buttonClass} disabled={saving || !isEditable}>
                Tambah divisi
              </button>
            </form>
          </Section>

          <Section title={`Struktur Kepengurusan ${selectedPeriod.period_name}`}>
            {structure.divisions.length === 0 ? (
              <p className="text-sm text-stone-500">
                Belum ada divisi pada periode ini.
              </p>
            ) : (
              <div className="space-y-5">
                {structure.divisions.map((division) => (
                  <div
                    key={division.division_id}
                    className="rounded-lg border border-stone-200 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-stone-800">
                          {division.division_name}
                          {division.is_active === false && (
                            <span className="ml-2 rounded bg-stone-200 px-2 py-1 text-xs font-normal text-stone-600">Nonaktif</span>
                          )}
                        </h3>
                        <p className="text-xs text-stone-500">
                          {division.description || 'Tidak ada deskripsi'}
                        </p>
                      </div>

                      {isEditable && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className={secondaryButtonClass}
                            onClick={() => void updateDivision(division)}
                            disabled={saving}
                          >
                            Ubah divisi
                          </button>
                          <button
                            type="button"
                            className={secondaryButtonClass}
                            onClick={() => void toggleDivision(division)}
                            disabled={saving}
                          >
                            {division.is_active === false ? 'Aktifkan' : 'Nonaktifkan'}
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 space-y-3">
                      {division.positions.map((position) => {
                        // penetapan yang dibatalkan (end_date < start_date) tidak ditampilkan
                        const assigned = (position.officers ?? []).filter((o) => !o.end_date || o.end_date >= o.start_date);

                        return (
                          <div
                            key={position.position_id}
                            className="rounded-lg bg-stone-50 p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-sm font-semibold text-stone-800">
                                  {isPht(division) ? (position.is_leader ? 'Ketua' : 'Wakil Ketua') : position.position_name}
                                  {position.is_leader && (
                                    <span className="ml-2 rounded bg-amber-100 px-2 py-1 text-xs text-amber-800">
                                      {leaderLabel(division)}
                                    </span>
                                  )}
                                  {position.is_active === false && (
                                    <span className="ml-2 rounded bg-stone-200 px-2 py-1 text-xs font-normal text-stone-600">Nonaktif</span>
                                  )}
                                </p>
                              </div>
                              {isEditable && (
                                <div className="flex gap-3">
                                  <button type="button" className="text-xs font-medium text-ember-700 hover:underline" onClick={() => void renamePosition(position)} disabled={saving}>
                                    Ubah nama
                                  </button>
                                  <button type="button" className="text-xs font-medium text-ember-700 hover:underline" onClick={() => void togglePosition(position)} disabled={saving}>
                                    {position.is_active === false ? 'Aktifkan' : 'Nonaktifkan'}
                                  </button>
                                </div>
                              )}
                            </div>

                            {assigned.length > 0 ? (
                              <div className="mt-2 space-y-2">
                                {assigned.map((officer) => (
                                  <div
                                    key={officer.officer_id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-stone-200 bg-white p-2"
                                  >
                                    <div>
                                      <p className="text-sm font-medium text-stone-800">
                                        {officer.full_name}
                                      </p>
                                      <p className="text-xs text-stone-500">
                                        Mulai: {dateValue(officer.start_date)}
                                        {officer.end_date
                                          ? ` · Selesai: ${dateValue(officer.end_date)}`
                                          : ' · Aktif'}
                                        {` · Akun: ${officer.username ?? 'belum tertaut'}`}
                                      </p>
                                    </div>

                                    {isEditable && editingOfficer?.id !== officer.officer_id && (
                                      <button
                                        type="button"
                                        className="text-xs font-medium text-ember-700 hover:underline"
                                        onClick={() => setEditingOfficer({ id: officer.officer_id, end: officer.end_date ? dateValue(officer.end_date) : '', account: '' })}
                                        disabled={saving}
                                      >
                                        Edit keterangan
                                      </button>
                                    )}
                                    {isEditable && editingOfficer?.id === officer.officer_id && (
                                      <div className="flex w-full flex-wrap items-end gap-2 border-t border-stone-100 pt-2">
                                        <div>
                                          <label className="mb-1 block text-xs font-medium text-stone-700">Terakhir menjabat (isi bila sudah keluar)</label>
                                          <input
                                            type="date"
                                            className={inputClass}
                                            value={editingOfficer.end}
                                            min={dateValue(officer.start_date)}
                                            onChange={(event) => setEditingOfficer({ ...editingOfficer, end: event.target.value })}
                                          />
                                        </div>
                                        {!officer.username && accounts.length > 0 && (
                                          <div>
                                            <label className="mb-1 block text-xs font-medium text-stone-700">Akun login (belum tertaut)</label>
                                            <select
                                              className={inputClass}
                                              value={editingOfficer.account}
                                              onChange={(event) => setEditingOfficer({ ...editingOfficer, account: event.target.value })}
                                            >
                                              <option value="">Pilih akun login</option>
                                              {accounts.map((a) => (
                                                <option key={a.user_id} value={a.user_id}>{a.full_name} ({a.username})</option>
                                              ))}
                                            </select>
                                          </div>
                                        )}
                                        <button type="button" className={buttonClass} disabled={saving} onClick={() => void saveOfficerEnd(officer)}>
                                          Simpan
                                        </button>
                                        <button type="button" className={secondaryButtonClass} disabled={saving} onClick={() => setEditingOfficer(null)}>
                                          Batal
                                        </button>
                                        <p className="w-full text-xs text-stone-500">
                                          Jabatan dianggap selesai setelah tanggal ini. Isi tanggal kemarin atau sebelumnya agar jabatan langsung kosong dan akses role dicabut; kosongkan untuk tetap menjabat.
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="mt-2 text-xs text-stone-500">
                                Belum ada pengurus.
                              </p>
                            )}

                            {isEditable && (
                              <form
                                onSubmit={(event) =>
                                  void assignOfficer(event, position.position_id)
                                }
                                className="mt-3 flex flex-wrap gap-2"
                              >
                                <select
                                  className={`${inputClass} min-w-0 flex-1`}
                                  value={selectedMembers[position.position_id] ?? ''}
                                  onChange={(event) =>
                                    setSelectedMembers((old) => ({
                                      ...old,
                                      [position.position_id]: event.target.value,
                                    }))
                                  }
                                  required
                                >
                                  <option value="">Pilih umat aktif (belum menjabat)</option>
                                  {availableMembers.map((member) => (
                                    <option
                                      key={member.member_id}
                                      value={member.member_id}
                                    >
                                      {member.full_name}
                                      {member.nim_nip ? ` (${member.nim_nip})` : ''}
                                    </option>
                                  ))}
                                </select>

                                {accounts.length > 0 && (
                                  <select
                                    className={`${inputClass} min-w-0 flex-1`}
                                    value={selectedAccounts[position.position_id] ?? ''}
                                    onChange={(event) =>
                                      setSelectedAccounts((old) => ({
                                        ...old,
                                        [position.position_id]: event.target.value,
                                      }))
                                    }
                                    aria-label="Akun login"
                                  >
                                    <option value="">Akun login (buat dulu di Manajemen Pengguna)</option>
                                    {accounts.map((a) => (
                                      <option key={a.user_id} value={a.user_id}>
                                        {a.full_name} ({a.username})
                                      </option>
                                    ))}
                                  </select>
                                )}

                                <button
                                  className={buttonClass}
                                  disabled={saving || availableMembers.length === 0}
                                >
                                  Tetapkan pengurus
                                </button>
                              </form>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {isEditable && (() => {
                      const leaderTaken = division.positions.some((p) => p.is_leader);
                      const staffTaken = division.positions.some((p) => !p.is_leader);
                      if (leaderTaken && staffTaken) return null;
                      const kind = positionKinds[division.division_id] ?? (leaderTaken ? 'STAFF' : 'LEADER');
                      return (
                        <form
                          onSubmit={(event) => void createPosition(event, division, kind)}
                          className="mt-4 flex flex-wrap items-center gap-2 border-t border-stone-200 pt-4"
                        >
                          <select
                            className={`${inputClass} w-auto min-w-[180px]`}
                            value={kind}
                            onChange={(event) =>
                              setPositionKinds((old) => ({
                                ...old,
                                [division.division_id]: event.target.value as 'LEADER' | 'STAFF',
                              }))
                            }
                          >
                            <option value="LEADER" disabled={leaderTaken}>{leaderLabel(division)}</option>
                            <option value="STAFF" disabled={staffTaken}>{staffLabel(division)}</option>
                          </select>

                          <button className={secondaryButtonClass} disabled={saving}>
                            Tambah jabatan
                          </button>
                        </form>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title="Daftar Pengurus Aktif">
            {officers.length === 0 ? (
              <p className="text-sm text-stone-500">
                Belum ada pengurus aktif pada periode ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[650px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-xs uppercase text-stone-500">
                      <th className="px-3 py-3">Nama</th>
                      <th className="px-3 py-3">Divisi</th>
                      <th className="px-3 py-3">Jabatan</th>
                      <th className="px-3 py-3">Role sistem</th>
                      <th className="px-3 py-3">Mulai</th>
                    </tr>
                  </thead>
                  <tbody>
                    {officers.map((officer) => (
                      <tr
                        key={officer.officer_id}
                        className="border-b border-stone-100"
                      >
                        <td className="px-3 py-3 font-medium text-stone-800">
                          {officer.full_name}
                        </td>
                        <td className="px-3 py-3">{officer.division_name}</td>
                        <td className="px-3 py-3">{isPht({ role_name: officer.role_name === 'PHT' ? 'PHT' : null, division_name: officer.division_name }) ? (officer.is_leader ? 'Ketua' : 'Wakil Ketua') : officer.position_name}</td>
                        <td className="px-3 py-3">
                          {officer.role_name || '-'}
                        </td>
                        <td className="px-3 py-3">
                          {dateValue(officer.start_date)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </>
      )}
    </div>
  );
}

