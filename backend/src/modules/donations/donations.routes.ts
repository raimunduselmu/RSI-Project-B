// FSD-2.32 — RBAC dan endpoint Persembahan & Donasi
// TSD 3.2: /donors dan /donations

import { Router } from 'express';

import { requireAuth } from '../../middleware/auth.js';
import { enforcePasswordChange } from '../../middleware/mustChangePassword.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';

import * as c from './donations.controller.js';

import {
  createDonationCorrectionSchema,
  createDonationSchema,
  createDonorSchema,
  donationIdParam,
  listDonationsQuery,
  listDonorsQuery,
} from './donations.schema.js';

export const donationsRoutes = Router();

const authed = [
  requireAuth,
  enforcePasswordChange,
];

// Admin otomatis lolos dari requireRole sesuai implementasi middleware.
const viewers = [
  ...authed,
  requireRole('Bendahara', 'PHT'),
];

const editors = [
  ...authed,
  requireRole('Bendahara'),
];

// FSD-2.32: daftar donatur.
donationsRoutes.get(
  '/donors',
  ...viewers,
  validate(listDonorsQuery, 'query'),
  c.listDonors,
);

// FSD-2.32 AF-2: tambah donatur.
donationsRoutes.post(
  '/donors',
  ...editors,
  validate(createDonorSchema, 'body'),
  c.createDonor,
);

// FSD-2.32: daftar persembahan dan donasi.
donationsRoutes.get(
  '/',
  ...viewers,
  validate(listDonationsQuery, 'query'),
  c.listDonations,
);

// FSD-2.32: catat persembahan dan donasi.
donationsRoutes.post(
  '/',
  ...editors,
  validate(createDonationSchema, 'body'),
  c.createDonation,
);

// FSD-2.32 AF-1: lihat jurnal koreksi.
donationsRoutes.get(
  '/:id/corrections',
  ...viewers,
  validate(donationIdParam, 'params'),
  c.listDonationCorrections,
);

// FSD-2.32 AF-1: tambah jurnal koreksi.
donationsRoutes.post(
  '/:id/corrections',
  ...editors,
  validate(donationIdParam, 'params'),
  validate(createDonationCorrectionSchema, 'body'),
  c.createDonationCorrection,
);