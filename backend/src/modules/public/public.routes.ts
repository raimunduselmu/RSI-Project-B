import { Router } from 'express';

import { statusLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';

import * as c from './public.controller.js';

import {
  donorTransparencyQuery,
  statusQuery,
} from './public.schema.js';

export const publicRoutes = Router();

// Route statis ditulis sebelum route berparameter.

// FSD-2.45
publicRoutes.get('/settings', c.getSettings);

// FSD-2.43, FSD-2.45
publicRoutes.get('/settings/qris-image', c.getQrisImage);

// FSD-2.30
publicRoutes.get('/events', c.getEvents);

// FSD-2.18 — Transparansi Donatur
// Public endpoint: tidak memerlukan autentikasi.
publicRoutes.get(
  '/donor-transparency',
  validate(donorTransparencyQuery, 'query'),
  c.getDonorTransparency,
);

// FSD-2.46
publicRoutes.get(
  '/status',
  statusLimiter,
  validate(statusQuery, 'query'),
  c.getStatus,
);

// FSD-2.46
publicRoutes.post(
  '/status/cancel',
  statusLimiter,
  validate(statusQuery),
  c.postStatusCancel,
);