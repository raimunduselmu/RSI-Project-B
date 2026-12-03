import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { enforcePasswordChange } from '../../middleware/mustChangePassword.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import * as c from './workflows.controller.js';
import { idParam, listApprovalQuery } from './workflows.schema.js';

export const workflowsRoutes = Router();
const authed = [requireAuth, enforcePasswordChange];

// Route statis ditulis sebelum route berparameter (/:id)
workflowsRoutes.get('/', ...authed, requireRole('Admin', 'PHT'), c.list); // FSD-2.39
workflowsRoutes.get('/approval-logs', ...authed, requireRole('Admin', 'PHT'), validate(listApprovalQuery, 'query'), c.listApprovalLogs); // FSD-2.39
workflowsRoutes.get('/:id', ...authed, requireRole('Admin', 'PHT'), validate(idParam, 'params'), c.getById); // FSD-2.39
