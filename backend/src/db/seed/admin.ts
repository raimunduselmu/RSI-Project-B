import { env } from '../../config/env.js';
import { hashPassword } from '../../lib/password.js';
import { pool } from '../client.js';

/** Login menolak password < 8 karakter (auth.schema loginSchema), jadi password seed harus >= 8 */
function checkLength(name: string, value: string) {
  if (value.length < 8) console.warn(`⚠ ${name} kurang dari 8 karakter — akun ini tidak akan bisa login. Ubah di .env.`);
}

/** Buat akun bila belum ada. Wajib ganti password saat login pertama. Mengembalikan true bila baru dibuat. */
async function createAccount(username: string, fullName: string, password: string, roles: string[]) {
  const exists = await pool.request().input('u', username).query('SELECT user_id FROM users WHERE username = @u');
  if (exists.recordset.length) return false;
  const hash = await hashPassword(password);
  await pool.request()
    .input('u', username)
    .input('n', fullName)
    .input('h', hash)
    .input('r', JSON.stringify(roles))
    .query(`
      DECLARE @id UNIQUEIDENTIFIER = NEWID();
      INSERT INTO users (user_id, full_name, username, password_hash, must_change_password)
      VALUES (@id, @n, @u, @h, 1);
      INSERT INTO user_roles (user_id, role_id)
      SELECT @id, role_id FROM roles WHERE role_name IN (SELECT value FROM OPENJSON(@r));`);
  return true;
}

/**
 * Akun awal:
 * - SEED_ADMIN_USERNAME      → role Admin saja
 * - SEED_SUPERADMIN_USERNAME → role SuperAdmin + Admin (SuperAdmin selalu juga Admin)
 * Akun lain dibuat lewat aplikasi.
 */
export async function seedAdmin() {
  checkLength('SEED_ADMIN_PASSWORD', env.SEED_ADMIN_PASSWORD);
  checkLength('SEED_SUPERADMIN_PASSWORD', env.SEED_SUPERADMIN_PASSWORD ?? env.SEED_ADMIN_PASSWORD);

  const adminNew = await createAccount(env.SEED_ADMIN_USERNAME, 'Administrator', env.SEED_ADMIN_PASSWORD, ['Admin']);
  console.log(adminNew ? `✓ admin (${env.SEED_ADMIN_USERNAME})` : '• admin sudah ada');

  const superNew = await createAccount(
    env.SEED_SUPERADMIN_USERNAME,
    'Super Administrator',
    env.SEED_SUPERADMIN_PASSWORD ?? env.SEED_ADMIN_PASSWORD,
    ['SuperAdmin', 'Admin'],
  );
  console.log(superNew ? `✓ superadmin (${env.SEED_SUPERADMIN_USERNAME})` : '• superadmin sudah ada');

  await alignSuperAdmin();
}

/**
 * Pastikan akun SEED_SUPERADMIN_USERNAME memegang SuperAdmin + Admin, lalu cabut SuperAdmin
 * dari akun SEED_ADMIN_USERNAME (sisa seeder versi lama) — soft delete lewat revoked_at.
 * Pencabutan hanya terjadi bila akun superadmin aktif, sehingga selalu ada minimal 1 SuperAdmin.
 */
async function alignSuperAdmin() {
  const r = await pool.request()
    .input('su', env.SEED_SUPERADMIN_USERNAME)
    .input('ad', env.SEED_ADMIN_USERNAME)
    .query(`
      DECLARE @sid UNIQUEIDENTIFIER = (SELECT user_id FROM users WHERE username = @su AND is_active = 1);
      DECLARE @granted INT = 0, @revoked INT = 0;
      IF @sid IS NOT NULL
      BEGIN
        INSERT INTO user_roles (user_id, role_id)
        SELECT @sid, r.role_id FROM roles r
        WHERE r.role_name IN (N'SuperAdmin', N'Admin')
          AND NOT EXISTS (SELECT 1 FROM user_roles x WHERE x.user_id = @sid AND x.role_id = r.role_id AND x.revoked_at IS NULL);
        SET @granted = @@ROWCOUNT;

        IF @su <> @ad
        BEGIN
          UPDATE ur SET revoked_at = SYSUTCDATETIME()
          FROM user_roles ur
          JOIN users u ON u.user_id = ur.user_id AND u.username = @ad
          JOIN roles r ON r.role_id = ur.role_id AND r.role_name = N'SuperAdmin'
          WHERE ur.revoked_at IS NULL;
          SET @revoked = @@ROWCOUNT;
        END

        -- sesi lama tidak berlaku agar peran baru langsung terbaca
        IF @granted > 0 OR @revoked > 0
          UPDATE users SET token_version = token_version + 1 WHERE user_id = @sid OR username = @ad;
      END
      SELECT @granted AS granted, @revoked AS revoked;`);
  const { granted, revoked } = r.recordset[0] ?? { granted: 0, revoked: 0 };
  if (granted) console.log(`✓ peran SuperAdmin + Admin untuk ${env.SEED_SUPERADMIN_USERNAME}`);
  if (revoked) console.log(`✓ SuperAdmin dicabut dari ${env.SEED_ADMIN_USERNAME} (kini Admin biasa)`);
}
