
// SCR-32 Pembayaran Peminjaman (FSD-2.34) — Template D
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { FormPage } from '@/components/templates';
import { FileDrop, Input, Segmented, Select } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { api } from '@/lib/api';

function todayLocal() {
  const now = new Date();
  const offset = now.getTimezoneOffset();

  return new Date(now.getTime() - offset * 60_000)
    .toISOString()
    .slice(0, 10);
}

export default function LoanPayments() {
  const nav = useNavigate();
  const { data: loanOptions, loading: loansLoading } = useFetch<
    { loan_code: string; borrower_name: string; status: string }[]
  >('/finance/loan-options');

  const [kind, setKind] = useState<'BAYAR' | 'REFUND'>('BAYAR');
  const [loanCode, setLoanCode] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayLocal());
  const [proof, setProof] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    const numericAmount = Number(amount);

    if (!loanCode.trim()) {
      setError('Pilih kode pengajuan peminjaman.');
      return;
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Nominal harus lebih dari 0.');
      return;
    }

    if (!date) {
      setError('Tanggal transaksi wajib diisi.');
      return;
    }

    if (!proof) {
      setError('Bukti transaksi wajib dilampirkan.');
      return;
    }

    if (proof.size > 5 * 1024 * 1024) {
      setError('Ukuran bukti maksimal 5 MB.');
      return;
    }

    const form = new FormData();

    form.append(
      'transaction_type',
      kind === 'BAYAR' ? 'MASUK' : 'KELUAR',
    );
    form.append('amount', String(numericAmount));
    form.append(
      'category',
      kind === 'BAYAR'
        ? 'Pembayaran Peminjaman'
        : 'Refund Peminjaman',
    );
    form.append('transaction_date', date);
    form.append(
      'description',
      `${kind === 'BAYAR' ? 'Pembayaran' : 'Refund'} pengajuan peminjaman ${loanCode.trim()}`,
    );

    if (proof) {
      form.append('proof', proof);
    }

    setLoading(true);

    try {
      await api.post('/finance/cash-transactions', form);
      nav('/finance/cash');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan transaksi pembayaran.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <FormPage
      code="SCR-32"
      eyebrow="Keuangan"
      title="Pembayaran Peminjaman"
      subtitle="Pembayaran dilakukan di luar sistem; sistem hanya mencatat transaksi kas."
      onCancel={() => nav('/finance/cash')}
      onSubmit={handleSubmit}
      loading={loading}
    >
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <Select
        no={1}
        label="Kode Pengajuan Peminjaman"
        required
        value={loanCode}
        onChange={(e) => setLoanCode(e.target.value)}
        options={[
          {
            value: '',
            label: loansLoading
              ? 'Memuat pengajuan...'
              : (loanOptions ?? []).length
                ? 'Pilih pengajuan peminjaman'
                : 'Belum ada pengajuan peminjaman',
          },
          ...(loanOptions ?? []).map((l) => ({
            value: l.loan_code,
            label: `${l.loan_code} - ${l.borrower_name} (${l.status})`,
          })),
        ]}
      />

      <div className="space-y-1.5">
        <p className="field-label">
          Jenis Catatan <span className="text-rose-600">*</span>
        </p>

        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: 'BAYAR', label: 'Bayar' },
            { value: 'REFUND', label: 'Refund' },
          ]}
        />
        <p className="text-xs text-ink/50">
          {kind === 'BAYAR'
            ? 'Transaksi dicatat sebagai kas masuk.'
            : 'Transaksi dicatat sebagai kas keluar.'}
        </p>
      </div>

      <Input
        no={3}
        label="Nominal (Rp)"
        type="number"
        min="1"
        step="1"
        required
        inputMode="numeric"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        placeholder="Masukkan nominal"
      />

      <Input
        no={4}
        label="Tanggal"
        type="date"
        required
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />

      <div className="space-y-1.5">
        <p className="field-label">
          Bukti Transaksi <span className="text-rose-600">*</span>
        </p>
        <FileDrop
          accept=".pdf,.jpg,.jpeg,.png"
          hint={
            proof
              ? `Berkas dipilih: ${proof.name}`
              : 'PDF/JPG/PNG, maksimal 5 MB'
          }
          onFile={setProof}
        />
      </div>
    </FormPage>
  );
}
