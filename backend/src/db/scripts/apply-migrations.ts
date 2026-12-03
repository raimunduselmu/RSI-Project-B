// Cadangan untuk `drizzle-kit migrate`: jalankan file drizzle/*/migration.sql langsung lewat pool aplikasi.
// Dipakai untuk database cloud baru (kosong). Kalau tabel sudah ada, script berhenti tanpa mengubah apa pun.
import fs from 'node:fs';
import path from 'node:path';
import { pool, poolReady } from '../client.js';

await poolReady;
const db = (await pool.request().query('SELECT DB_NAME() AS n')).recordset[0].n;
const count = (await pool.request().query('SELECT COUNT(*) AS n FROM sys.tables')).recordset[0].n;
console.log(`Database: ${db} — jumlah tabel sekarang: ${count}`);

// --from=<folder>: jalankan hanya migrasi mulai folder itu (untuk database cloud yang sudah berisi).
// --dry-run: tampilkan rencana tanpa mengubah apa pun.
const fromArg = process.argv.find((a) => a.startsWith('--from='))?.slice('--from='.length);
const dryRun = process.argv.includes('--dry-run');

if (count > 0 && !fromArg && !process.argv.includes('--force')) {
  console.log('Tabel sudah ada, migrasi dilewati. (Pakai --force kalau yakin ingin menjalankan ulang.)');
  await pool.close();
  process.exit(0);
}

const dir = path.resolve(process.cwd(), 'drizzle');
const folders = fs.readdirSync(dir)
  .filter((f) => fs.existsSync(path.join(dir, f, 'migration.sql')))
  .filter((f) => !fromArg || f >= fromArg)
  .sort();
if (fromArg && folders.length === 0) {
  console.error(`Tidak ada folder migrasi mulai "${fromArg}".`);
  await pool.close();
  process.exit(1);
}
for (const f of folders) {
  const parts = fs.readFileSync(path.join(dir, f, 'migration.sql'), 'utf8')
    .split('--> statement-breakpoint').map((s) => s.trim()).filter(Boolean);
  if (fromArg) {
    // Lewati migrasi yang tabelnya sudah ada semua; hentikan kalau baru sebagian (perlu dicek manual).
    const tables = parts.map((s) => /^CREATE TABLE \[(\w+)\]/.exec(s)?.[1]).filter((t): t is string => !!t);
    const existing: string[] = [];
    for (const t of tables) {
      const r = await pool.request().input('t', t).query('SELECT COUNT(*) AS n FROM sys.tables WHERE name = @t');
      if (r.recordset[0].n > 0) existing.push(t);
    }
    if (tables.length > 0 && existing.length === tables.length) {
      console.log(`- ${f}: semua tabel sudah ada, dilewati.`);
      continue;
    }
    if (existing.length > 0) {
      console.error(`✗ ${f}: sebagian tabel sudah ada (${existing.join(', ')}). Berhenti, cek manual.`);
      await pool.close();
      process.exit(1);
    }
  }
  if (dryRun) {
    console.log(`(dry-run) ${f}: akan menjalankan ${parts.length} statement.`);
    continue;
  }
  const tx = pool.transaction();
  await tx.begin();
  try {
    for (const stmt of parts) await tx.request().batch(stmt);
    await tx.commit();
  } catch (e) {
    await tx.rollback();
    console.error(`✗ ${f} gagal, perubahan folder ini dibatalkan:`, (e as Error).message);
    await pool.close();
    process.exit(1);
  }
  console.log(`✓ ${f} (${parts.length} statement)`);
}
const after = (await pool.request().query('SELECT COUNT(*) AS n FROM sys.tables')).recordset[0].n;
console.log(`Selesai. Jumlah tabel: ${after}`);
await pool.close();
process.exit(0);
