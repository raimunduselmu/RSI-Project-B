
// SCR-42 Pengaturan Sistem (FSD-2.45)
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button, Card, Input, Textarea } from '@/components/ui';
import { api } from '@/lib/api';

interface Setting {
  key: string;
  value: string | null;
  value_type: 'TEXT' | 'NUMBER' | 'IMAGE' | 'PHONE' | 'TEMPLATE';
  is_public: boolean;
  description: string | null;
  updated_at: string;
  updated_by_name: string | null;
  editable: boolean;
  preview?: {
    wa_link?: string | null;
    sample_text?: string;
  } | null;
}

const LABELS: Record<string, string> = {
  KAS_MONTHLY_RATE: 'Tarif Kas Bulanan (Rp)',
  FACILITY_RATE: 'Tarif Fasilitas Peminjaman (Rp)',
  LOAN_LATE_TOLERANCE_MINUTES: 'Toleransi Keterlambatan Pengembalian (menit)',
  WA_ADMIN: 'Nomor WhatsApp Admin',
  WA_BENDAHARA: 'Nomor WhatsApp Bendahara',
  WA_SARPRAS: 'Nomor WhatsApp Sarpras',
  WA_TEMPLATE_KAS_CASH: 'Templat Pesan WhatsApp Pembayaran Kas',
  WA_TEMPLATE_SARPRAS_LOAN: 'Templat Pesan WhatsApp Tanya Peminjaman (ke Sarpras)',
};

export default function SettingsPage() {
  
  const [settings, setSettings] = useState<Setting[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [qrisFile, setQrisFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [preview, setPreview] = useState<Setting['preview']>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const data = await api.get<Setting[]>('/settings');
      setSettings(data);
      setValues(
        Object.fromEntries(
          data.map((item) => [item.key, item.value ?? '']),
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengaturan');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateValue = (key: string, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setSuccess('');
  };

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    setPreview(null);

    try {
      let savedCount = 0;

      for (const setting of settings) {
        if (!setting.editable) continue;

        if (setting.value_type === 'IMAGE') {
          if (!qrisFile) continue;

          const formData = new FormData();
          formData.append('file', qrisFile);

          const result = await api.patch<Setting>(
            `/settings/${setting.key}`,
            formData,
          );

          setPreview(result.preview ?? null);
          savedCount++;
          continue;
        }

        const nextValue = values[setting.key] ?? '';
        if (nextValue === (setting.value ?? '')) continue;

        const result = await api.patch<Setting>(
          `/settings/${setting.key}`,
          { value: nextValue },
        );

        setPreview(result.preview ?? null);
        savedCount++;
      }

      await loadSettings();
      setQrisFile(null);
      setSuccess(
        savedCount > 0
          ? `${savedCount} pengaturan berhasil disimpan.`
          : 'Tidak ada perubahan pengaturan.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan');
    } finally {
      setSaving(false);
    }
  };

  const qris = settings.find((item) => item.key === 'QRIS_IMAGE');
  const monthlyRate = settings.find((item) => item.key === 'KAS_MONTHLY_RATE');
  const facilityRate = settings.find((item) => item.key === 'FACILITY_RATE');
  const phones = settings.filter((item) => item.value_type === 'PHONE');
  const templates = settings.filter((item) => item.value_type === 'TEMPLATE');

  return (
    <>
      <PageHeader
        code="SCR-42"
        eyebrow="Administrasi"
        title="Pengaturan Sistem"
        subtitle="Kelola tarif, gambar QRIS, kontak, dan templat WhatsApp."
      />

      {loading ? (
        <Card>
          <p className="text-sm text-ink/60">Memuat pengaturan sistem...</p>
        </Card>
      ) : error && settings.length === 0 ? (
        <Card>
          <p className="text-sm text-rose-600">{error}</p>
          <Button type="button" variant="secondary" onClick={() => void loadSettings()}>
            Coba Lagi
          </Button>
        </Card>
      ) : (
        <form onSubmit={saveSettings}>
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <Card title="Pembayaran">
              <div className="space-y-5">
                {qris && (
                  <div className="space-y-2">
                    <p className="field-label">Gambar QRIS KMK</p>

                    {qris.value ? (
                      <img
                        src={qris.value}
                        alt="QRIS pembayaran KMK"
                        className="h-48 w-48 rounded-xl border border-slate-200 bg-white object-contain p-2"
                      />
                    ) : (
                      <p className="text-sm text-ink/50">
                        Gambar QRIS belum diatur.
                      </p>
                    )}

                    {qris.editable && (
                      <div>
                        <Input
                          type="file"
                          accept="image/png,image/jpeg"
                          label="Unggah gambar QRIS"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (!file) return;

                            if (!['image/jpeg', 'image/png'].includes(file.type)) {
                              setError('File QRIS harus JPG atau PNG.');
                              event.target.value = '';
                              return;
                            }

                            if (file.size > 5 * 1024 * 1024) {
                              setError('Ukuran gambar maksimal 5 MB.');
                              event.target.value = '';
                              return;
                            }

                            setError('');
                            setQrisFile(file);
                          }}
                        />
                        {qrisFile && (
                          <p className="mt-1 text-xs text-ink/60">
                            File dipilih: {qrisFile.name}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  {monthlyRate && (
                    <Input
                      label={LABELS.KAS_MONTHLY_RATE}
                      type="text"
                      inputMode="numeric"
                      value={values.KAS_MONTHLY_RATE ?? ''}
                      disabled={!monthlyRate.editable}
                      onChange={(event) =>
                        updateValue('KAS_MONTHLY_RATE', event.target.value)
                      }
                    />
                  )}

                  {facilityRate && (
                    <Input
                      label={LABELS.FACILITY_RATE}
                      type="text"
                      inputMode="numeric"
                      value={values.FACILITY_RATE ?? ''}
                      disabled={!facilityRate.editable}
                      onChange={(event) =>
                        updateValue('FACILITY_RATE', event.target.value)
                      }
                    />
                  )}
                </div>
              </div>
            </Card>

            <Card title="Kontak WhatsApp">
              <div className="space-y-4">
                {phones.map((setting) => (
                  <Input
                    key={setting.key}
                    label={LABELS[setting.key] ?? setting.key}
                    type="tel"
                    value={values[setting.key] ?? ''}
                    disabled={!setting.editable}
                    onChange={(event) =>
                      updateValue(setting.key, event.target.value)
                    }
                  />
                ))}

                {phones.length === 0 && (
                  <p className="text-sm text-ink/50">
                    Tidak ada parameter kontak yang tersedia.
                  </p>
                )}
              </div>
            </Card>

            <div className="xl:col-span-2">
              <Card title="Templat WhatsApp">
                <div className="space-y-4">
                  {templates.map((setting) => (
                    <Textarea
                      key={setting.key}
                      label={LABELS[setting.key] ?? setting.key}
                      rows={4}
                      maxLength={1000}
                      value={values[setting.key] ?? ''}
                      disabled={!setting.editable}
                      hint="Placeholder: {nama}, {bulan}, {kode}, {total}, {tanggal}. Tulis \n untuk baris baru."
                      onChange={(event) =>
                        updateValue(setting.key, event.target.value)
                      }
                    />
                  ))}

                  {templates.length === 0 && (
                    <p className="text-sm text-ink/50">
                      Tidak ada templat WhatsApp yang tersedia.
                    </p>
                  )}
                </div>
              </Card>
            </div>
          </div>

          {error && (
            <p className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
              {error}
            </p>
          )}

          {success && (
            <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
              {success}
            </p>
          )}

          {preview?.sample_text && (
            <Card title="Pratinjau Templat" >
              <p className="whitespace-pre-wrap text-sm text-ink/70">
                {preview.sample_text}
              </p>
              {preview.wa_link && (
                <a
                  href={preview.wa_link}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-block text-sm font-medium text-brand-700 underline"
                >
                  Uji tautan WhatsApp
                </a>
              )}
            </Card>
          )}

          <div className="mt-6 flex justify-end">
            <Button type="submit" variant="brand" disabled={saving}>
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
