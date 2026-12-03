import { pool } from '../client.js';

// Kategori dokumen awal (SCR-38). Aman dijalankan berulang.
const CATEGORIES = ['SK', 'Surat', 'Proposal', 'Notulen', 'Legal', 'Laporan', 'Lainnya'];

export async function seedDocumentCategories() {
  for (const name of CATEGORIES) {
    await pool.request().input('n', name).query(`
      IF NOT EXISTS (SELECT 1 FROM document_categories WHERE category_name = @n)
        INSERT INTO document_categories (category_name) VALUES (@n)`);
  }
  console.log('✓ kategori dokumen');
}
