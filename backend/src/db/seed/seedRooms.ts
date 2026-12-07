import { pool } from '../client.js';

// Satu-satunya ruangan yang bisa dipinjam
const ROOMS = [['Aula Gereja Kampus 1', 120, 'Aula utama untuk misa dan kegiatan besar']] as const;

export async function seedRooms() {
  for (const [name, cap, desc] of ROOMS) {
    await pool.request().input('n', name).input('c', cap).input('d', desc).query(`
      IF NOT EXISTS (SELECT 1 FROM rooms WHERE room_name = @n) INSERT INTO rooms (room_name, capacity, description) VALUES (@n, @c, @d)`);
  }
}
