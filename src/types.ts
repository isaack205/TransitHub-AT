/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Sacco {
  id: string;
  name: string;
  region: string;
  contact: string;
  password?: string;
}

export type VehicleStatus = 'active' | 'idle' | 'maintenance';

export interface Vehicle {
  id: string;
  saccoId: string;
  plate: string;
  capacity: number;
  status: VehicleStatus;
}

export interface Route {
  id: string;
  saccoId: string;
  origin: string;
  destination: string;
  fare: number;
  durationMinutes: number;
}

export type DriverStatus = 'active' | 'inactive' | 'on_trip';

export interface Driver {
  id: string;
  saccoId: string;
  name: string;
  phone: string;
  vehicleId: string | null;
  status: DriverStatus;
  password?: string;
}

export type TripStatus = 'scheduled' | 'onboard' | 'dispatched' | 'completed' | 'cancelled';

export interface Trip {
  id: string;
  vehicleId: string;
  routeId: string;
  departureTime: string;
  availableSeats: number;
  status: TripStatus;
}

export type PaymentStatus = 'pending' | 'completed' | 'failed';

export interface Booking {
  id: string;
  tripId: string;
  commuterPhone: string;
  seatNumber: number;
  amount: number;
  paymentStatus: PaymentStatus;
  bookingRef: string;
  createdAt: string;
}

export interface DriverAssignment {
  id: string;
  driverId: string;
  vehicleId: string;
  assignedAt: string;
  releasedAt: string | null;
  notes: string;
}

export interface Payment {
  id: string;
  bookingId: string;
  providerRef: string;
  amount: number;
  status: PaymentStatus;
  channel: string; // M-Pesa, Cash, etc.
  createdAt: string;
}

// Simulators data tracking
export interface SmsLog {
  id: string;
  to: string;
  message: string;
  timestamp: string;
  status: 'sent' | 'failed';
}

export interface CallLog {
  id: string;
  direction: 'inbound' | 'outbound';
  phoneNumber: string;
  status: string;
  durationSeconds: number;
  timestamp: string;
  recordingUrl?: string;
  actions?: string[];
}

export interface Seat {
  id: string;
  tripId: string;
  seatNumber: number;
  status: 'available' | 'reserved' | 'booked';
  heldBySession: string | null;
  heldUntil: string | null;
}

export interface DriverTimelineEvent {
  type: 'assigned' | 'deallocated';
  timestamp: string;
  vehiclePlate: string;
  reason: string;
}

export type PayoutStatus = 'Pending' | 'Success' | 'Failed';

export interface Payout {
  id: string;
  driverId: string;
  amount: number;         // Net amount paid
  grossAmount: number;    // Fare before commission
  commissionAmount: number; // SACCO commission subtracted
  channel: 'airtime' | 'mobilemoney';
  status: PayoutStatus;
  txRef: string;
  phoneNumber: string;
  createdAt: string;
  attempts: number;
  lastAttemptAt?: string;
  errorMessage?: string;
  nextRetryAt?: string; // Backoff timestamp for retry queue
}

