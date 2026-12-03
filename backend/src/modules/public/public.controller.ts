import { asyncHandler } from '../../lib/asyncHandler.js';
import { AppError } from '../../lib/AppError.js';
import { ok } from '../../lib/response.js';

import type {
  DonorTransparencyQuery,
  StatusQuery,
} from './public.schema.js';

import * as service from './public.service.js';
import * as settings from '../settings/settings.service.js';
import { sendStoredFile } from '../../lib/storage.js';

/** GET /settings — Parameter publik (FSD-2.45) */
export const getSettings = asyncHandler(
  async (_req, res) =>
    ok(res, await settings.publicSettings()),
);

/** GET /settings/qris-image (FSD-2.43, 2.45) */
export const getQrisImage = asyncHandler(
  async (_req, res) => {
    res.set('Cache-Control', 'no-cache');
    await sendStoredFile(res, await settings.qrisImagePath());
  },
);

/** GET /events — Kegiatan terbuka (FSD-2.30) */
export const getEvents = asyncHandler(
  async (_req, _res) => {
    throw new AppError(
      'ERR-SYS-02',
      'Belum diimplementasikan (FSD-2.30)',
    );
  },
);

/**
 * GET /donor-transparency
 * Dashboard Transparansi Donatur (FSD-2.18).
 */
export const getDonorTransparency = asyncHandler(
  async (req, res) => {
    const filters =
      req.query as unknown as DonorTransparencyQuery;

    const page = filters.page;
    const perPage = filters.per_page;

    const result = await service.getDonorTransparency(
      filters,
      page,
      perPage,
    );

    const message =
      filters.donor_name && result.total === 0
        ? 'Belum ada data untuk nama tersebut'
        : 'Data transparansi donatur berhasil diperoleh';

    return ok(
      res,
      {
        summary: result.summary,
        assets: result.assets,
        financial_summary: result.financial_summary,
      },
      message,
      {
        current_page: page,
        per_page: perPage,
        total: result.total,
        last_page: Math.max(
          1,
          Math.ceil(result.total / perPage),
        ),
      },
    );
  },
);

/** GET /status — Cek status publik (FSD-2.46) */
export const getStatus = asyncHandler(
  async (req, res) => {
    const { code, phone } =
      req.query as unknown as StatusQuery;

    ok(
      res,
      await service.checkStatus(code, phone),
    );
  },
);

/** POST /status/cancel — FSD-2.46 */
export const postStatusCancel = asyncHandler(
  async (req, res) => {
    const { code, phone } = req.body as StatusQuery;

    ok(
      res,
      await service.cancelRequest(code, phone, req.ip),
    );
  },
);
