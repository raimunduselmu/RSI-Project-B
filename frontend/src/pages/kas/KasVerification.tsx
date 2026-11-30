
// SCR-41 Verifikasi Iuran Kas (FSD-2.44) — Integrasi Backend
import { useCallback, useEffect, useState } from 'react';
import { api, BASE, type Paginated } from '@/lib/api';
import { DecisionBox, PanelSection, ProcessPage } from '@/components/templates';
import { Badge } from '@/components/ui';

interface Payment {
  payment_id: string;
  payment_code: string;
  user_id: string;
  full_name: string;
  username: string;
  period_name: string;
  method: 'QRIS' | 'CASH';
  total_amount: number;
  note: string | null;
  status: 'MENUNGGU_VERIFIKASI' | 'DISETUJUI' | 'DITOLAK';
  reject_reason: string | null;
  created_at: string;
  verified_by_name: string | null;
  verified_at: string | null;
  month_count: number;
  months: string[];
  month_labels: string[];
  verifier_role: string;
  can_verify: boolean;
  proof_url: string;
}

interface PaymentDetail extends Payment {
  items: {
    due_month: string;
    label: string;
    amount: number;
    due_status: string;
  }[];
  approvals: {
    decision: string;
    note: string | null;
    decided_at: string;
    approver_name: string;
  }[];
}

const STATUS_OPTIONS = [
  { value: '', label: 'Semua Status' },
  { value: 'MENUNGGU_VERIFIKASI', label: 'Menunggu Verifikasi' },
  { value: 'DISETUJUI', label: 'Disetujui' },
  { value: 'DITOLAK', label: 'Ditolak' },
];

function formatRupiah(value: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string | null) {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
}

export default function KasVerification() {
  const [rows, setRows] = useState<Payment[]>([]);
  const [selected, setSelected] = useState<Payment | null>(null);
  const [detail, setDetail] = useState<PaymentDetail | null>(null);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const query = new URLSearchParams({
        page: '1',
        per_page: '100',
      });

      if (status) query.set('status', status);

      const result = await api.page<Payment>(
        `/kas/payments?${query.toString()}`,
      ) as Paginated<Payment>;

      setRows(result.data);
      setSelected((current) => {
        if (current) {
          return result.data.find(
            (payment) => payment.payment_id === current.payment_id,
          ) ?? result.data[0] ?? null;
        }
        return result.data[0] ?? null;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat pengajuan iuran.',
      );
      setRows([]);
      setSelected(null);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  useEffect(() => {
    if (!selected) {
      setDetail(null);
      return;
    }

    let active = true;

    async function loadDetail() {
      setDetailLoading(true);

      try {
        const result = await api.get<PaymentDetail>(
          `/kas/payments/${encodeURIComponent(selected!.payment_id)}`,
        );

        if (active) setDetail(result);
      } catch (err) {
        if (active) {
          setDetail(null);
          setError(
            err instanceof Error ? err.message : 'Gagal memuat detail pengajuan.',
          );
        }
      } finally {
        if (active) setDetailLoading(false);
      }
    }

    void loadDetail();

    return () => {
      active = false;
    };
  }, [selected]);

  async function decide(approve: boolean, reason?: string) {
    if (!selected || processing) return;

    setProcessing(true);
    setError('');
    setMessage('');

    try {
      if (approve) {
        await api.post(
          `/kas/payments/${encodeURIComponent(selected.payment_id)}/approve`,
        );

        setMessage(
          'Pengajuan berhasil disetujui. Iuran menjadi lunas dan Kas Masuk tercatat otomatis.',
        );
      } else {
        await api.post(
          `/kas/payments/${encodeURIComponent(selected.payment_id)}/reject`,
          { reject_reason: reason?.trim() ?? '' },
        );

        setMessage('Pengajuan berhasil ditolak.');
      }

      await loadPayments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memproses verifikasi.',
      );
    } finally {
      setProcessing(false);
    }
  }

  const current: PaymentDetail | null =
    detail?.payment_id === selected?.payment_id ? detail : null;

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      <ProcessPage<Payment>
        code="SCR-41"
        eyebrow="Keuangan"
        title="Verifikasi Iuran Kas"
        actions={
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        }
        listTitle={`Daftar Pengajuan (${rows.length})`}
        rows={rows}
        rowKey={(payment) => payment.payment_id}
        selected={selected}
        onSelect={(payment) => {
          setSelected(payment);
          setMessage('');
        }}
        emptyPanel="Pilih salah satu pengajuan untuk melihat detail."
        columns={[
          {
            header: 'Kode',
            cell: (payment) => (
              <span className="whitespace-nowrap font-mono text-xs text-brand-700">
                {payment.payment_code}
              </span>
            ),
          },
          {
            header: 'Pengurus',
            cell: (payment) => payment.full_name,
          },
          {
            header: 'Bulan',
            cell: (payment) => (
              <span className="whitespace-nowrap">
                {payment.month_labels?.join(', ') ||
                  payment.months?.join(', ') ||
                  '-'}
              </span>
            ),
          },
          {
            header: 'Total',
            cell: (payment) => (
              <span className="whitespace-nowrap">
                {formatRupiah(payment.total_amount)}
              </span>
            ),
          },
          {
            header: 'Metode',
            cell: (payment) => payment.method,
          },
          {
            header: 'Status',
            cell: (payment) => <Badge status={payment.status} />,
          },
        ]}
        panel={(payment) => (
          <>
            <PanelSection>
              <p className="font-mono text-base text-ink">
                {payment.payment_code}
              </p>
              <p className="mt-1 text-sm text-ink/65">
                {payment.full_name} · {payment.month_count} bulan ·{' '}
                {payment.method}
              </p>
              <p className="mt-1 text-xs text-ink/50">
                Diajukan {formatDate(payment.created_at)}
              </p>
            </PanelSection>

            <PanelSection title="Rincian Pembayaran">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-ink/60">Periode</span>
                  <span className="text-right">{payment.period_name}</span>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-ink/60">Metode</span>
                  <span>{payment.method}</span>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-ink/60">Total</span>
                  <strong>{formatRupiah(payment.total_amount)}</strong>
                </div>

                {payment.note && (
                  <div>
                    <p className="text-ink/60">Catatan</p>
                    <p>{payment.note}</p>
                  </div>
                )}
              </div>

              {current && (
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">
                    Bulan yang Dibayar
                  </p>

                  {current.items.map((item) => (
                    <div
                      key={item.due_month}
                      className="flex justify-between gap-3 text-sm"
                    >
                      <span>{item.label}</span>
                      <span>{formatRupiah(item.amount)}</span>
                    </div>
                  ))}
                </div>
              )}

              {detailLoading && (
                <p className="mt-3 text-xs text-ink/50">
                  Memuat rincian bulan...
                </p>
              )}
            </PanelSection>

            <PanelSection title="Bukti Pembayaran">
              <a
                href={`${BASE}/kas/payments/${encodeURIComponent(payment.payment_id)}/proof`}
                target="_blank"
                rel="noreferrer"
                className="mb-3 inline-flex text-sm font-medium text-brand-700 underline"
              >
                Buka bukti pembayaran
              </a>

              <iframe
                title={`Bukti pembayaran ${payment.payment_code}`}
                src={`${BASE}/kas/payments/${encodeURIComponent(payment.payment_id)}/proof`}
                className="h-64 w-full rounded-xl border border-slate-200 bg-white"
              />
            </PanelSection>

            {payment.status === 'DITOLAK' && payment.reject_reason && (
              <PanelSection title="Alasan Penolakan">
                <p className="text-sm text-red-700">
                  {payment.reject_reason}
                </p>
              </PanelSection>
            )}

            {payment.verified_by_name && (
              <PanelSection title="Informasi Verifikasi">
                <p className="text-sm">
                  Diverifikasi oleh {payment.verified_by_name}
                </p>
                <p className="mt-1 text-xs text-ink/60">
                  {formatDate(payment.verified_at)}
                </p>
              </PanelSection>
            )}

            {payment.status === 'MENUNGGU_VERIFIKASI' && (
              <PanelSection>
                {detailLoading ? (
                  <p className="text-sm text-ink/50">
                    Memuat detail pengajuan...
                  </p>
                ) : payment.can_verify ? (
                  <>
                    <DecisionBox
                      onApprove={() => void decide(true)}
                      onReject={(reason) => void decide(false, reason)}
                    />

                    {processing && (
                      <p className="mt-3 text-xs text-ink/50">
                        Sedang memproses keputusan...
                      </p>
                    )}
                  </>
                ) : (
                  <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                    Anda tidak memiliki kewenangan untuk memverifikasi
                    pengajuan ini. Pengajuan milik Bendahara harus diverifikasi
                    oleh PHT.
                  </p>
                )}
              </PanelSection>
            )}
          </>
        )}
      />

      {loading && (
        <p className="text-center text-sm text-ink/50">
          Memuat daftar pengajuan...
        </p>
      )}
    </div>
  );
}
