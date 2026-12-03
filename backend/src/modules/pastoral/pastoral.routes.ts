import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { enforcePasswordChange } from '../../middleware/mustChangePassword.js';
import { requireRole } from '../../middleware/requireRole.js';
import { publicFormLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import * as c from './pastoral.controller.js';
import {
  createCareSchema,
  createIntentionSchema,
  idParam,
  listCareQuery,
  listIntentionQuery,
  requestCareSchema,
  updateCareSchema,
  updateIntentionSchema,
} from './pastoral.schema.js';

export const pastoralRoutes = Router();
const authed = [requireAuth, enforcePasswordChange];
const id = validate(idParam, 'params');

// Route statis ditulis sebelum route berparameter (/:id)
pastoralRoutes.get('/mass-intentions/schedules', c.getIntentionSchedules); // FSD-2.36 publik: jadwal misa TERBIT
pastoralRoutes.get('/mass-intentions', ...authed, requireRole('Pastor', 'Liturgi'), validate(listIntentionQuery, 'query'), c.getMassIntentions); // FSD-2.36
pastoralRoutes.post('/mass-intentions', publicFormLimiter, validate(createIntentionSchema), c.postMassIntentions); // FSD-2.36 publik
pastoralRoutes.patch('/mass-intentions/:id', ...authed, requireRole('Pastor'), id, validate(updateIntentionSchema), c.updateMassIntentionsById); // FSD-2.36

pastoralRoutes.get('/pastoral-cares', ...authed, requireRole('Pastor'), validate(listCareQuery, 'query'), c.getPastoralCares); // FSD-2.37
pastoralRoutes.post('/pastoral-cares/requests', publicFormLimiter, validate(requestCareSchema), c.postPastoralCaresRequests); // FSD-2.37 publik
pastoralRoutes.post('/pastoral-cares', ...authed, requireRole('Pastor'), validate(createCareSchema), c.postPastoralCares); // FSD-2.37
pastoralRoutes.patch('/pastoral-cares/:id', ...authed, requireRole('Pastor'), id, validate(updateCareSchema), c.updatePastoralCaresById); // FSD-2.37
