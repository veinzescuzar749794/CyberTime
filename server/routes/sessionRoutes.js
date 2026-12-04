import { Router } from 'express';
import { extendMySession, getMySession, listPackages } from '../controllers/sessionController.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth, requireRoles } from '../middleware/access.js';

const router = Router();
router.use(requireAuth, requireRoles('PATRON'));
router.get('/packages', asyncHandler(listPackages));
router.get('/me', asyncHandler(getMySession));
router.post('/me/extensions', asyncHandler(extendMySession));
export default router;
