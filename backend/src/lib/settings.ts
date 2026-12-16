import { query } from './sql.js';

/** Baca satu parameter dari system_settings (AC-14: tidak boleh hardcode). */
export async function getSetting(key: string): Promise<string | null> {
  const rows = await query<{ setting_value: string }>('SELECT setting_value FROM system_settings WHERE setting_key = @key', { key });
  return rows[0]?.setting_value ?? null;
}

/** Templat pesan WhatsApp (wa.me) yang bisa diatur di Pengaturan. Tulis \n untuk baris baru. */
export const WA_TEMPLATE_DEFAULTS: Record<string, { value: string; desc: string }> = {
  WA_TEMPLATE_SARPRAS_LOAN: { value: 'Halo Sarpras KMK UNS, saya {nama} ingin menanyakan pengajuan {kode}.', desc: 'Templat wa.me tanya status peminjaman ke Sarpras' },
};

/** Templat dari system_settings; bila barisnya belum ada, pakai bawaan (dan dibuat agar muncul di Pengaturan). */
export async function getTemplate(key: string): Promise<string> {
  const found = await getSetting(key);
  if (found) return found;
  const d = WA_TEMPLATE_DEFAULTS[key];
  await ensureTemplates();
  return d?.value ?? '';
}

/** Parameter angka bawaan yang harus ada di Pengaturan (dibuat bila belum ada, tanpa menimpa yang sudah diubah). */
export const NUMBER_DEFAULTS: Record<string, { value: string; desc: string }> = {
  LOAN_LATE_TOLERANCE_MINUTES: { value: '120', desc: 'Toleransi keterlambatan pengembalian peminjaman (menit)' },
};

/** Pastikan baris templat bawaan ada di system_settings (tanpa menimpa yang sudah diubah). */
export async function ensureTemplates() {
  // templat penugasan liturgi dibatalkan: buang baris yang sempat terbuat
  await query(`DELETE FROM system_settings WHERE setting_key = N'WA_TEMPLATE_LITURGI_TUGAS'`).catch(() => undefined);
  for (const [k, d] of Object.entries(WA_TEMPLATE_DEFAULTS)) {
    await query(
      `IF NOT EXISTS (SELECT 1 FROM system_settings WHERE setting_key = @k)
         INSERT INTO system_settings (setting_key, setting_value, value_type, is_public, description) VALUES (@k, @v, N'TEMPLATE', 0, @d)`,
      { k, v: d.value, d: d.desc },
    ).catch(() => undefined);
  }
  for (const [k, d] of Object.entries(NUMBER_DEFAULTS)) {
    await query(
      `IF NOT EXISTS (SELECT 1 FROM system_settings WHERE setting_key = @k)
         INSERT INTO system_settings (setting_key, setting_value, value_type, is_public, description) VALUES (@k, @v, N'NUMBER', 0, @d)`,
      { k, v: d.value, d: d.desc },
    ).catch(() => undefined);
  }
}
