/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { db } from '../models';
import { transitNetworkService } from './transitNetwork';
import { Booking, Payment } from '../types';

export class BookingService {
  /**
   * Main booking engine. Reserves a seat for a route/trip, registers the pending/completed payment,
   * updates trip available seats, and triggers an automated ticket confirmation SMS.
   */
  async createTicketBooking(payload: {
    tripId: string;
    commuterPhone: string;
    amount: number;
    channel: string;
  }): Promise<{ booking: Booking; payment: Payment }> {
    const { tripId, commuterPhone, amount, channel } = payload;

    const trip = db.getTrip(tripId);
    if (!trip) {
      throw new Error(`Trip schedule '${tripId}' not found.`);
    }

    const route = db.getRoute(trip.routeId);
    if (!route) {
      throw new Error(`Route profile associated with trip not found.`);
    }

    const vehicle = db.getVehicle(trip.vehicleId);
    if (!vehicle) {
      throw new Error(`Vehicle associated with trip not found.`);
    }

    const sacco = db.getSacco(route.saccoId);
    if (!sacco) {
      throw new Error(`SACCO profile not found.`);
    }

    if (trip.availableSeats <= 0) {
      throw new Error('This trip schedule is already fully booked.');
    }

    // Determine seat number based on remaining capacity
    const totalCapacity = vehicle.capacity;
    const occupiedSeatsCount = db.getBookings().filter(b => b.tripId === tripId).length;
    const seatNumber = occupiedSeatsCount + 1;

    if (seatNumber > totalCapacity) {
      throw new Error('No more seats available in this vehicle.');
    }

    // Initialize Booking
    const booking = db.createBooking({
      tripId,
      commuterPhone,
      seatNumber,
      amount,
      paymentStatus: 'completed' // Assuming instant confirmation for simulator
    });

    // Create Payment Log
    const refPrefix = channel === 'M-Pesa' ? 'MP' : 'TX';
    const providerRef = `${refPrefix}${Math.floor(1000 + Math.random() * 9000).toString()}${String.fromCharCode(65 + Math.floor(Math.random() * 26))}${String.fromCharCode(65 + Math.floor(Math.random() * 26))}`;
    
    const payment = db.createPayment({
      bookingId: booking.id,
      providerRef,
      amount,
      status: 'completed',
      channel
    });

    // Send Ticket SMS Confirmation and Payment Receipt as defined by requirements
    const dateStr = new Date(trip.departureTime).toLocaleDateString();

    // SMS 1
    const bookingConfirmMsg = `MataTu Booking Confirmed!
Ref: ${booking.bookingRef}
Route: ${route.origin} → ${route.destination}  
Date: ${dateStr} | Seat(s): ${booking.seatNumber}
Amount: KES ${amount}
Show this SMS at boarding. Safe travels!`;

    // SMS 4
    const paymentReceiptMsg = `MataTu Payment Received
KES ${amount} on ${dateStr}
Booking: ${booking.bookingRef}
Thank you!`;
    
    // Fire SMS (Asynchronous in background)
    transitNetworkService.sendSms(commuterPhone, bookingConfirmMsg).catch(err => {
      console.error(`[Booking Confirmation SMS Error]`, err);
    });

    transitNetworkService.sendSms(commuterPhone, paymentReceiptMsg).catch(err => {
      console.error(`[Payment Receipt SMS Error]`, err);
    });

    return { booking, payment };
  }

  /**
   * Fetches active trips matching a given route coordinate origin & destination.
   */
  getTripsByRoute(origin: string, destination: string) {
    const routes = db.getRoutes().filter(
      r => r.origin.toLowerCase() === origin.toLowerCase() && 
           r.destination.toLowerCase() === destination.toLowerCase()
    );
    
    if (routes.length === 0) return [];
    
    const routeIds = routes.map(r => r.id);
    return db.getTrips().filter(t => routeIds.includes(t.routeId) && t.status === 'scheduled');
  }
}

export const bookingService = new BookingService();
export default bookingService;
