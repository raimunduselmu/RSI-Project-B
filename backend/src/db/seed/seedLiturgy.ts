import { pool } from '../client.js';

// Jenis petugas liturgi awal (SCR-26). Aman dijalankan berulang.
const ROLE_TYPES = ['Lektor', 'Pemazmur', 'Organis', 'Misdinar', 'Prodiakon', 'Pemandu Lagu'];

export async function seedLiturgyRoleTypes() {
  for (const name of ROLE_TYPES) {
    await pool.request().input('n', name).query(`
      IF NOT EXISTS (SELECT 1 FROM liturgy_role_types WHERE role_name = @n)
        INSERT INTO liturgy_role_types (role_name) VALUES (@n)`);
  }
  console.log('✓ jenis petugas liturgi');
}
