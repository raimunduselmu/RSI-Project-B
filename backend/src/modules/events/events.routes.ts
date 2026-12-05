import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { enforcePasswordChange } from '../../middleware/mustChangePassword.js';
import { requireRole } from '../../middleware/requireRole.js';
import { eventRegisterLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { documentUpload } from '../documents/documents.upload.js';
import * as c from './events.controller.js';
import {
  attendanceSchema,
  createEventSchema,
  idParam,
  listEventQuery,
  listRegistrationQuery,
  regParam,
  registerSchema,
  reportSchema,
  reviewReportSchema,
  updateEventSchema,
} from './events.schema.js';

export const eventsRoutes = Router();
const authed = [requireAuth, enforcePasswordChange];
const manage = [...authed, requireRole('PHT')]; // Admin selalu lolos
const id = validate(idParam, 'params');

// Route statis ditulis sebelum route berparameter (/:id)
eventsRoutes.get('/public', c.publicList); // FSD-2.30 publik: kegiatan terbuka
eventsRoutes.get('/public/:id', id, c.publicGet); // FSD-2.30 publik

eventsRoutes.get('/', ...authed, validate(listEventQuery, 'query'), c.list); // FSD-2.29 / 2.20
eventsRoutes.post('/', ...manage, validate(createEventSchema), c.create); // FSD-2.29
eventsRoutes.get('/:id', ...authed, id, c.getById); // FSD-2.29
eventsRoutes.patch('/:id', ...manage, id, validate(updateEventSchema), c.updateById); // FSD-2.29

eventsRoutes.post('/:id/registrations', eventRegisterLimiter, id, validate(registerSchema), c.postByIdRegistrations); // FSD-2.30 publik
eventsRoutes.get('/:id/registrations', ...manage, id, validate(listRegistrationQuery, 'query'), c.getByIdRegistrations); // FSD-2.30
eventsRoutes.get('/:id/registrations/export', ...manage, id, c.getRegistrationsExport); // FSD-2.30
eventsRoutes.patch('/:id/registrations/:regId', ...manage, validate(regParam, 'params'), validate(attendanceSchema), c.patchAttendance); // FSD-2.30 presensi

eventsRoutes.get('/:id/report', ...manage, id, c.getByIdReport); // FSD-2.31
eventsRoutes.post('/:id/report', ...manage, id, documentUpload, validate(reportSchema), c.postReport); // FSD-2.31 (multipart, lampiran opsional)
eventsRoutes.post('/:id/report/review', ...manage, id, validate(reviewReportSchema), c.postReportReview); // FSD-2.31
eventsRoutes.get('/:id/report/attachment', ...manage, id, c.getReportAttachment); // FSD-2.31
