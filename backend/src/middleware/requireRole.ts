import type { RequestHandler } from 'express';
import type { RoleName } from '../config/constants.js';
import { AppError } from '../lib/AppError.js';

/**
 * Izinkan bila pengguna memiliki salah satu role. Admin dan SuperAdmin selalu lolos.
 * Rute khusus SuperAdmin (mis. ekspor audit log) memakai requireSuperAdmin.
 * Pakai setelah requireAuth.
 */
export const requireRole =
  (...allowed: RoleName[]): RequestHandler =>
  (req, _res, next) => {
    const roles = req.user?.roles ?? [];
    if (roles.includes('SuperAdmin') || roles.includes('Admin') || roles.some((r) => allowed.includes(r))) return next();
    next(new AppError('ERR-AUTH-03'));
  };

/** Hanya SuperAdmin (Admin biasa TIDAK lolos). Pakai setelah requireAuth. */
export const requireSuperAdmin: RequestHandler = (req, _res, next) => {
  if (req.user?.roles.includes('SuperAdmin')) return next();
  next(new AppError('ERR-AUTH-03', 'Hanya SuperAdmin yang berwenang untuk tindakan ini'));
};
