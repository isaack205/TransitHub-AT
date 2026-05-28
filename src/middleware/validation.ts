/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Request, Response, NextFunction } from 'express';

/**
 * Validator middleware enforcing payload standards for the Transit Hub system.
 */
export function validateBookingPayload(req: Request, res: Response, next: NextFunction): void {
  const { tripId, commuterPhone, amount } = req.body;

  if (!tripId || !commuterPhone) {
    res.status(400).json({ error: 'Validation Error: Missing tripId or commuterPhone' });
    return;
  }

  // Validate E.164 Phone format
  const phoneRegex = /^\+?[1-9]\d{1,14}$/;
  if (!phoneRegex.test(commuterPhone)) {
    res.status(400).json({ error: 'Validation Error: Commuter phone must match standard E.164 phone number format (e.g., +254712345678)' });
    return;
  }

  if (amount !== undefined && isNaN(amount)) {
    res.status(400).json({ error: 'Validation Error: Fare amount must be numeric' });
    return;
  }

  next();
}

export function validateDriverAssignment(req: Request, res: Response, next: NextFunction): void {
  const { driverId, vehicleId } = req.body;

  if (!driverId || !vehicleId) {
    res.status(400).json({ error: 'Validation Error: Both driverId and vehicleId are required for pairing' });
    return;
  }

  next();
}
