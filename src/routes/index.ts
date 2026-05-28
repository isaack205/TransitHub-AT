/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import { apiController } from '../controllers/api';
import { ussdController } from '../controllers/ussd';
import { validateBookingPayload, validateDriverAssignment } from '../middleware/validation';
import { authMiddleware } from '../middleware/auth';

const router = Router();

// --- Public Authentication & Select Helper Routes ---
router.get('/auth/saccos', (req, res) => apiController.getSaccos(req, res));
router.post('/auth/driver/signup', (req, res) => apiController.driverSignup(req, res));
router.post('/auth/driver/login', (req, res) => apiController.driverLogin(req, res));
router.post('/auth/sacco/signup', (req, res) => apiController.saccoSignup(req, res));
router.post('/auth/sacco/login', (req, res) => apiController.saccoLogin(req, res));

// --- Public Webhooks (Bypass Auth for Africa's Talking Integrations) ---
// USSD Gateway callback routing
router.post('/ussd', (req, res, next) => {
  ussdController.handleRequest(req, res).catch(next);
});

// SMS callbacks (Delivery report tracking or inbound messages setup)
router.post('/sms-callback', (req, res) => {
  console.log('[SMS Webhook Callback Payload]:', req.body);
  res.status(200).json({ status: 'received' });
});

// Voice Gateway callback routing (Say, Play, GetDigits, Record, Dial etc.)
router.post('/voice-callback', (req, res) => {
  apiController.handleVoiceInboundCallback(req, res);
});
router.post('/voice/callback', (req, res) => {
  apiController.handleVoiceInboundCallback(req, res);
});
router.post('/api/voice/booking-selection', (req, res) => {
  apiController.handleVoiceBookingSelection(req, res);
});
router.post('/voice/booking-selection', (req, res) => {
  apiController.handleVoiceBookingSelection(req, res);
});

// Apply global custom auth to control panels
router.use(authMiddleware);

// --- REST API Operational Endpoints ---

// Live metrics & Stats
router.get('/dashboard/stats', (req, res) => apiController.getStats(req, res));

// SACCOs
router.get('/saccos', (req, res) => apiController.getSaccos(req, res));
router.post('/saccos', (req, res) => apiController.createSacco(req, res));

// Vehicles
router.get('/vehicles', (req, res) => apiController.getVehicles(req, res));
router.post('/vehicles', (req, res) => apiController.createVehicle(req, res));
router.put('/vehicles/:id', (req, res) => apiController.updateVehicle(req, res));

// Routes
router.get('/routes', (req, res) => apiController.getRoutes(req, res));
router.post('/routes', (req, res) => apiController.createRoute(req, res));

// Drivers
router.get('/drivers', (req, res) => apiController.getDrivers(req, res));
router.post('/drivers', (req, res) => apiController.createDriver(req, res));
router.post('/drivers/:id/assign', (req, res, next) => apiController.assignDriverNew(req, res).catch(next));
router.post('/drivers/:id/deallocate', (req, res, next) => apiController.deallocateDriver(req, res).catch(next));
router.get('/drivers/:id/timeline', (req, res) => apiController.getDriverTimeline(req, res));

// Trips (Schedules)
router.get('/trips', (req, res) => apiController.getTrips(req, res));
router.post('/trips', (req, res) => apiController.createTrip(req, res));
router.post('/trips/:id/dispatch', (req, res, next) => {
  apiController.dispatchTrip(req, res).catch(next);
});
router.get('/trips/:id/seats', (req, res) => apiController.getTripSeats(req, res));

// Analytics aggregations
router.get('/analytics/revenue', (req, res) => apiController.getAnalyticsRevenue(req, res));

// Driver Assignments (Vehicles pairing logs)
router.get('/assignments', (req, res) => apiController.getAssignments(req, res));
router.post('/assignments', validateDriverAssignment, (req, res, next) => {
  apiController.assignDriver(req, res).catch(next);
});
router.post('/assignments/:id/release', (req, res, next) => {
  apiController.releaseAssignment(req, res).catch(next);
});

// Bookings (Ticket operations)
router.get('/bookings', (req, res) => apiController.getBookings(req, res));
router.post('/bookings', validateBookingPayload, (req, res, next) => {
  apiController.createBooking(req, res).catch(next);
});

// Payments Log
router.get('/payments', (req, res) => apiController.getPayments(req, res));

// Driver Payouts API
router.get('/payouts', (req, res) => apiController.getPayouts(req, res));
router.post('/payouts/send', (req, res, next) => apiController.sendPayout(req, res).catch(next));
router.get('/payouts/pending-status-sync', (req, res, next) => apiController.syncPendingPayouts(req, res).catch(next));

// Critical Voice Alerts
router.post('/alerts/call', (req, res, next) => apiController.triggerOutboundAlert(req, res).catch(next));

// --- Simulator Panels Feeds & Direct Triggers ---
router.get('/logs/sms', (req, res) => apiController.getSmsLogs(req, res));
router.get('/logs/calls', (req, res) => apiController.getCallLogs(req, res));
router.post('/sim/sms', (req, res) => apiController.sendManualSms(req, res));
router.post('/sim/call', (req, res) => apiController.triggerVoiceCall(req, res));
router.post('/sim/reset', (req, res) => apiController.resetDatabase(req, res));

export default router;
