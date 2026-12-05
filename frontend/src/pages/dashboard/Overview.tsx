
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button, Card, StatCard } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api, BASE } from '@/lib/api';

interface DashboardSummary {
  notifications?: {
    unread: number;
  };
  my_kas?: {
    belum_lunas: number;
    menunggu_verifikasi: number;
    lunas: number;
  };
  sarpras?: {
    peminjaman: {
      menunggu_persetujuan: number;
      sedang_dipinjam: number;
      jadwal_hari_ini: number;
    };
    aset: {
      total: number;
      tersedia: number;
      dipinjam: number;
      pemeliharaan: number;
    };
    pemeliharaan: {
      jatuh_tempo_7_hari: number;
      terlambat: number;
    };
    insiden_terbuka: number;
    pemakaian_internal_berlangsung: number;
    pemeriksaan_fisik_terbuka: boolean;
  };
  keuangan?: {
    period: string;
    total_masuk: number;
    total_keluar: number;
    saldo: number;
    iuran_menunggu_verifikasi: number;
    pengeluaran_menunggu_persetujuan: number;
  };
  admin?: {
    pengguna_aktif: number;
    pengguna_nonaktif: number;
    akun_terkunci: number;
    email_gagal: number;
  };
}

const formatRupiah = (value: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

/** Versi ringkas untuk kartu sempit: Rp 474,3 jt */
const rupiahRingkas = (value: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(Number(value) || 0);

export default function Overview() {
  const { hasRole } = useAuth();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await api.get<DashboardSummary>('/dashboard');
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const showSarpras = hasRole('Sarpras', 'PHT');
  const showFinance = hasRole('PHT', 'Bendahara');
  const showAdmin = hasRole('Admin');

  return (
    <>
      <PageHeader
        code="SCR-39"
        eyebrow="Utama"
        title="Dashboard Lintas Modul"
        subtitle="Ringkasan informasi sesuai hak akses pengguna."
        actions={
          <div className="flex flex-wrap gap-2">
            {/* FSD-2.41: ekspor ringkasan, khusus PHT (Admin ikut lolos) */}
            {hasRole('PHT') && (
              <>
                <Button variant="secondary" icon="download" onClick={() => window.open(`${BASE}/dashboard/export?format=PDF`, '_blank')}>
                  Ekspor PDF
                </Button>
                <Button variant="secondary" icon="download" onClick={() => window.location.assign(`${BASE}/dashboard/export?format=XLSX`)}>
                  Ekspor Excel
                </Button>
              </>
            )}
            <Button
              variant="secondary"
              onClick={() => void loadDashboard()}
              disabled={loading}
            >
              {loading ? 'Memuat...' : 'Muat Ulang'}
            </Button>
          </div>
        }
      />

      {loading && (
        <div className="glass rounded-xl p-6 text-center text-sm text-ink/60">
          Memuat ringkasan dashboard...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p className="font-bold">Gagal memuat dashboard</p>
          <p className="mt-1">{error}</p>
          <Button
            className="mt-3"
            variant="secondary"
            onClick={() => void loadDashboard()}
          >
            Coba Lagi
          </Button>
        </div>
      )}

      {!loading && !error && data && (
        <>
          <div className="grid gap-6 xl:grid-cols-3">
            {showSarpras && data.sarpras && (
              <Group title="Aset">
                <StatCard label="Total Aset" value={data.sarpras.aset.total} />
                <StatCard label="Tersedia" value={data.sarpras.aset.tersedia} tone="green" />
                <StatCard label="Dipinjam" value={data.sarpras.aset.dipinjam} tone="brand" />
                <StatCard label="Pemeliharaan" value={data.sarpras.aset.pemeliharaan} tone="ember" />
              </Group>
            )}

            {showSarpras && data.sarpras && (
              <Group title="Peminjaman & Operasional">
                <StatCard
                  label="Menunggu Persetujuan"
                  value={data.sarpras.peminjaman.menunggu_persetujuan}
                  tone="amber"
                />
                <StatCard
                  label="Sedang Dipinjam"
                  value={data.sarpras.peminjaman.sedang_dipinjam}
                  tone="brand"
                />
                <StatCard
                  label="Jadwal Hari Ini"
                  value={data.sarpras.peminjaman.jadwal_hari_ini}
                />
                <StatCard
                  label="Insiden Terbuka"
                  value={data.sarpras.insiden_terbuka}
                  tone="ember"
                />
              </Group>
            )}

            {showFinance && data.keuangan && (
              <Group
                title="Keuangan"
               
                note={`Periode aktif: ${data.keuangan.period}`}
              >
                <StatCard
                  label="Saldo Kas"
                  value={rupiahRingkas(data.keuangan.saldo)}
                  sub={formatRupiah(data.keuangan.saldo)}
                  tone={data.keuangan.saldo < 0 ? 'ember' : 'green'}
                />
                <StatCard
                  label="Total Pemasukan"
                  value={rupiahRingkas(data.keuangan.total_masuk)}
                  sub={formatRupiah(data.keuangan.total_masuk)}
                  tone="brand"
                />
                <StatCard
                  label="Total Pengeluaran"
                  value={rupiahRingkas(data.keuangan.total_keluar)}
                  sub={formatRupiah(data.keuangan.total_keluar)}
                  tone="ember"
                />
                <StatCard
                  label="Iuran Menunggu Verifikasi"
                  value={data.keuangan.iuran_menunggu_verifikasi}
                  tone="amber"
                />
              </Group>
            )}

            {showAdmin && data.admin && (
              <Group title="Administrasi Pengguna">
                <StatCard label="Pengguna Aktif" value={data.admin.pengguna_aktif} tone="green" />
                <StatCard label="Pengguna Nonaktif" value={data.admin.pengguna_nonaktif} />
                <StatCard label="Akun Terkunci" value={data.admin.akun_terkunci} tone="ember" />
                <StatCard label="Email Gagal" value={data.admin.email_gagal} tone="amber" />
              </Group>
            )}
          </div>

          {showSarpras && data.sarpras && (
            <Card title="Pemeliharaan & Operasional" className="mt-6">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <StatCard
                  label="Jatuh Tempo 7 Hari"
                  value={data.sarpras.pemeliharaan.jatuh_tempo_7_hari}
                  tone="amber"
                />
                <StatCard
                  label="Pemeliharaan Terlambat"
                  value={data.sarpras.pemeliharaan.terlambat}
                  tone="ember"
                />
                <StatCard
                  label="Pemakaian Berlangsung"
                  value={data.sarpras.pemakaian_internal_berlangsung}
                  tone="brand"
                />
                <StatCard
                  label="Pemeriksaan Fisik"
                  value={data.sarpras.pemeriksaan_fisik_terbuka ? 'Terbuka' : 'Tidak ada'}
                  tone={data.sarpras.pemeriksaan_fisik_terbuka ? 'amber' : 'green'}
                />
              </div>
            </Card>
          )}

          {data.my_kas && (
            <Card title="Iuran Kas Saya" className="mt-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <StatCard label="Belum Lunas" value={data.my_kas.belum_lunas} tone="ember" />
                <StatCard
                  label="Menunggu Verifikasi"
                  value={data.my_kas.menunggu_verifikasi}
                  tone="amber"
                />
                <StatCard label="Lunas" value={data.my_kas.lunas} tone="green" />
              </div>
            </Card>
          )}

          <Card title="Notifikasi" className="mt-6">
            <p className="text-sm text-ink/65">
              Notifikasi belum dibaca:{' '}
              <strong className="text-ink">
                {data.notifications?.unread ?? 0}
              </strong>
            </p>
          </Card>

          {showFinance && data.keuangan && (
            <Card title="Persetujuan Keuangan" className="mt-6">
              <p className="text-sm text-ink/65">
                Pengeluaran menunggu persetujuan:{' '}
                <strong className="text-ink">
                  {data.keuangan.pengeluaran_menunggu_persetujuan}
                </strong>
              </p>
            </Card>
          )}
        </>
      )}
    </>
  );
}

function Group({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="glass p-5">
      <h2 className="flex items-center gap-2">
        {title}
      </h2>
      {note && <p className="mt-1 text-xs text-ink/55">{note}</p>}
      <div className="mt-4 grid grid-cols-2 gap-3 [&_.font-display]:text-2xl">
        {children}
      </div>
    </section>
  );
}
