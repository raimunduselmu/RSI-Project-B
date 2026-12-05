
// SCR-40 Pembayaran Iuran Kas (FSD-2.43) — Integrasi Backend

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Split } from '@/components/templates';
import {
  Badge,
  Button,
  Card,
  FileDrop,
  Segmented,
  StatCard,
} from '@/components/ui';
import { api, BASE } from '@/lib/api';
import { rupiah } from '@/lib/format';

type DueStatus = 'BELUM_LUNAS' | 'MENUNGGU_VERIFIKASI' | 'LUNAS';

interface KasDue {
  due_id: string;
  due_month: string;
  amount: number;
  status: DueStatus;
  payment_id: string | null;
  payment_code: string | null;
  method: 'QRIS' | 'CASH' | null;
  payment_status: string | null;
  reject_reason: string | null;
  verified_at: string | null;
  label: string;
  is_arrears: boolean;
}

interface KasDuesResponse {
  period: {
    period_id: string;
    period_name: string;
  } | null;
  is_active_officer: boolean;
  rate_per_month: number | null;
  methods: {
    QRIS: {
      available: boolean;
      qris_image_url: string | null;
    };
    CASH: {
      available: boolean;
      wa_bendahara: string | null;
      wa_template: string;
      wa_link: string | null;
    };
  };
  summary: {
    belum_lunas: number;
    menunggu_verifikasi: number;
    lunas: number;
    tunggakan_bulan: number;
    tunggakan_total: number;
  };
  dues: KasDue[];
}

export default function KasMine() {
  const [data, setData] = useState<KasDuesResponse | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [method, setMethod] = useState<'QRIS' | 'CASH'>('QRIS');
  const [proof, setProof] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadData = async () => {
    try {
      setLoading(true);
      setError('');

      const result = await api.get<KasDuesResponse>('/kas/dues/me');
      setData(result);
      setSelectedIds([]);
      setProof(null);

      if (!result.methods.QRIS.available && result.methods.CASH.available) {
        setMethod('CASH');
      } else {
        setMethod('QRIS');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat data iuran kas.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const unpaidDues = useMemo(
    () => data?.dues.filter((due) => due.status === 'BELUM_LUNAS') ?? [],
    [data],
  );

  const selectedDues = unpaidDues.filter((due) =>
    selectedIds.includes(due.due_id),
  );

  const total = selectedDues.reduce((sum, due) => sum + due.amount, 0);

  const toggleDue = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  };

  const submitPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!selectedIds.length) {
      setError('Pilih minimal satu bulan yang belum lunas.');
      return;
    }

    if (!proof) {
      setError('Unggah bukti pembayaran terlebih dahulu.');
      return;
    }

    if (!data) return;

    try {
      setSubmitting(true);

      const formData = new FormData();
      formData.append('due_ids', JSON.stringify(selectedIds));
      formData.append('method', method);
      formData.append('note', note);
      formData.append('proof', proof);

      await api.post('/kas/payments', formData);

      setSuccess('Pengajuan pembayaran berhasil dikirim.');
      setSelectedIds([]);
      setProof(null);
      setNote('');

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim pengajuan pembayaran.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const cashWaLink = useMemo(() => {
    const cash = data?.methods.CASH;
    if (!cash?.wa_bendahara) return cash?.wa_link ?? null;

    const phone = cash.wa_bendahara.replace(/\D/g, '');
    const months = selectedDues.map((due) => due.label).join(', ');
    const message = cash.wa_template
      .replace(/\{nama\}/g, 'Saya')
      .replace(/\{bulan\}/g, months || '(bulan yang dipilih)');

    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  }, [data, selectedDues]);

  const availableMethods = [
    ...(data?.methods.QRIS.available
      ? [{ value: 'QRIS' as const, label: 'QRIS' }]
      : []),
    ...(data?.methods.CASH.available
      ? [{ value: 'CASH' as const, label: 'Cash' }]
      : []),
  ];

  return (
    <>
      <PageHeader
        code="SCR-40"
        eyebrow="Keuangan"
        title="Pembayaran Iuran Kas"
        subtitle="Pembayaran iuran kas pengurus aktif berdasarkan periode yang berlaku."
      />

      {loading ? (
        <Card>
          <p className="text-sm text-ink/60">
            Memuat data pembayaran iuran...
          </p>
        </Card>
      ) : error && !data ? (
        <Card>
          <p className="mb-3 text-sm text-rose-600">{error}</p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void loadData()}
          >
            Coba Lagi
          </Button>
        </Card>
      ) : !data ? null : (
        <Split
          sideFirst
          sideWidth={320}
          side={
            <div className="space-y-4">
              <Card title="Status Pembayaran" no={1}>
                <div className="mb-4 space-y-1">
                  <p className="text-xs text-ink/55">Periode aktif</p>
                  <p className="font-medium text-ink">
                    {data.period?.period_name ?? 'Tidak ada periode aktif'}
                  </p>
                </div>

                <div className="space-y-3">
                  {data.dues.map((due) => (
                    <div
                      key={due.due_id}
                      className="flex items-start justify-between gap-2 text-sm"
                    >
                      <div>
                        <p className="text-ink/90">{due.label}</p>
                        {due.reject_reason && (
                          <p className="mt-1 text-xs text-rose-600">
                            {due.reject_reason}
                          </p>
                        )}
                      </div>
                      <Badge status={due.status} />
                    </div>
                  ))}
                </div>

                {!data.dues.length && (
                  <p className="text-sm text-ink/55">
                    Belum ada tagihan iuran pada periode ini.
                  </p>
                )}
              </Card>

              <Card title="Ringkasan Iuran">
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-ink/60">Belum lunas</span>
                    <strong>{data.summary.belum_lunas} bulan</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink/60">Menunggu verifikasi</span>
                    <strong>{data.summary.menunggu_verifikasi} bulan</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink/60">Lunas</span>
                    <strong>{data.summary.lunas} bulan</strong>
                  </div>
                  <div className="border-t border-slate-900/[0.08] pt-3">
                    <p className="text-xs text-ink/55">Total tunggakan</p>
                    <p className="mt-1 font-semibold text-ink">
                      {rupiah(data.summary.tunggakan_total)}
                    </p>
                  </div>
                </div>
              </Card>
            </div>
          }
          main={
            <Card title="Bayar Iuran">
              {!data.is_active_officer && (
                <div className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                  Akun ini tidak terdaftar sebagai pengurus aktif pada periode
                  yang berlaku.
                </div>
              )}

              {error && (
                <div className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
                  {error}
                </div>
              )}

              {success && (
                <div className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
                  {success}
                </div>
              )}

              <form className="space-y-5" onSubmit={submitPayment}>
                <div className="space-y-2">
                  <p className="field-label">
                    Pilih Bulan <span className="text-rose-600">*</span>
                  </p>

                  {unpaidDues.length ? (
                    <div className="flex flex-wrap gap-2">
                      {unpaidDues.map((due) => (
                        <button
                          key={due.due_id}
                          type="button"
                          onClick={() => toggleDue(due.due_id)}
                          className={`rounded-full border px-4 py-1.5 text-sm transition ${
                            selectedIds.includes(due.due_id)
                              ? 'border-brand-300/60 bg-brand-400/20 text-ink'
                              : 'border-slate-900/[0.08] text-ink/70 hover:text-ink'
                          }`}
                        >
                          {selectedIds.includes(due.due_id) ? '✓ ' : ''}
                          {due.label}
                          {due.is_arrears ? ' · Tunggakan' : ''}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-ink/55">
                      Tidak ada tagihan yang perlu dibayar saat ini.
                    </p>
                  )}

                  <p className="text-xs text-ink/55">
                    Hanya tagihan berstatus BELUM_LUNAS yang dapat dipilih.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <StatCard
                    no={3}
                    label="Tarif per Bulan"
                    value={rupiah(data.rate_per_month ?? 0)}
                  />
                  <StatCard
                    no={4}
                    label="Total Bayar"
                    value={rupiah(total)}
                    sub={`${selectedDues.length} bulan dipilih`}
                    tone="brand"
                  />
                </div>

                <div className="space-y-2">
                  <p className="field-label">
                    Metode Pembayaran <span className="text-rose-600">*</span>
                  </p>

                  {availableMethods.length > 0 ? (
                    <Segmented
                      value={method}
                      onChange={setMethod}
                      options={availableMethods}
                    />
                  ) : (
                    <p className="text-sm text-rose-600">
                      Metode pembayaran belum dikonfigurasi oleh administrator.
                    </p>
                  )}
                </div>

                {method === 'QRIS' ? (
                  <div className="rounded-xl border border-slate-900/[0.08] bg-white p-4">
                    {data.methods.QRIS.qris_image_url ? (
                      <div className="flex flex-wrap items-center gap-5">
                        <img
                          src={
                            // URL dari backend sudah lengkap (/api/v1/...), jangan diberi awalan BASE lagi
                            data.methods.QRIS.qris_image_url.startsWith('http') || data.methods.QRIS.qris_image_url.startsWith('/api/')
                              ? data.methods.QRIS.qris_image_url
                              : `${BASE.replace(/\/$/, '')}${data.methods.QRIS.qris_image_url.startsWith('/') ? '' : '/'}${data.methods.QRIS.qris_image_url}`
                          }
                          alt="QRIS pembayaran iuran kas"
                          className="h-36 w-36 rounded-lg border object-contain"
                        />
                        <div>
                          <p className="font-medium text-ink">
                            QRIS Pembayaran Iuran
                          </p>
                          <p className="mt-1 text-sm text-ink/65">
                            Scan QRIS dan bayar sebesar {rupiah(total)}.
                            Setelah itu unggah bukti transfer.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-rose-600">
                        Gambar QRIS belum tersedia. Silakan hubungi administrator.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-900/[0.08] bg-white p-4">
                    <p className="mb-3 text-sm text-ink/80">
                      Hubungi Bendahara untuk membuat janji pembayaran tunai.
                    </p>
                    {cashWaLink ? (
                      <a
                        href={cashWaLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
                      >
                        Hubungi Bendahara via WhatsApp
                      </a>
                    ) : (
                      <p className="text-sm text-rose-600">
                        Nomor WhatsApp Bendahara belum dikonfigurasi.
                      </p>
                    )}
                    <p className="mt-2 text-xs text-ink/55">
                      Unggah foto bukti pembayaran setelah membayar tunai.
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="field-label">
                    Bukti Pembayaran <span className="text-rose-600">*</span>
                  </p>
                  <FileDrop
                    hint={
                      proof
                        ? `File dipilih: ${proof.name}`
                        : 'Bukti pembayaran — PDF/JPG/PNG, maks 5 MB'
                    }
                    accept=".pdf,.jpg,.jpeg,.png"
                    onFile={setProof}
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="kas-note" className="field-label">
                    Catatan
                  </label>
                  <textarea
                    id="kas-note"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="Catatan opsional"
                    maxLength={255}
                    rows={2}
                    className="w-full rounded-lg border border-slate-900/[0.12] bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-400"
                  />
                </div>

                <Button
                  type="submit"
                  variant="brand"
                  disabled={
                    submitting ||
                    !data.is_active_officer ||
                    !selectedIds.length ||
                    !proof ||
                    !data.methods[method].available
                  }
                >
                  {submitting ? 'Mengirim...' : 'Kirim Pengajuan'}
                </Button>
              </form>
            </Card>
          }
        />
      )}
    </>
  );
}
