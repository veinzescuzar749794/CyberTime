import { Router } from 'express';
import {
  createPackage,
  createStation,
  endStationSession,
  getOperationsOverview,
  listSessionHistory,
  listPackages,
  startSession,
  topUpStation,
  updatePackage,
} from '../controllers/sessionController.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth, requireRoles } from '../middleware/access.js';

const router = Router();
router.use(requireAuth, requireRoles('CASHIER', 'ADMIN'));
router.get('/floor', asyncHandler(getOperationsOverview));
router.get('/sessions', asyncHandler(listSessionHistory));
router.get('/rates', asyncHandler(listPackages));
router.post('/stations', requireRoles('ADMIN'), asyncHandler(createStation));
router.post('/rates', requireRoles('ADMIN'), asyncHandler(createPackage));
router.put('/rates/:id', requireRoles('ADMIN'), asyncHandler(updatePackage));
router.post('/stations/:stationId/sessions', asyncHandler(startSession));
router.post('/stations/:stationId/topups', asyncHandler(topUpStation));
router.post('/stations/:stationId/end', asyncHandler(endStationSession));
export default router;
