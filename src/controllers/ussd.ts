/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Request, Response } from 'express';
import { db } from '../models';
import { bookingService } from '../services/booking';
import { transitNetworkService } from '../services/transitNetwork';

interface RedisSession {
  step: 'WELCOME' | 'WELCOME_SACCO' | 'SELECT_SACCO_OPTION' | 'SELECT_ROUTE' | 'SELECT_TRIP' | 'ENTER_SEATS' | 'CONFIRM_PAYMENT' | 'CANCEL_BOOKING';
  saccoId?: string;
  routeId?: string;
  tripId?: string;
  seatsCount?: number;
  amount?: number;
  saccosList?: string[];
  routesList?: string[]; // IDs of routes listed
  tripsList?: string[];  // IDs of trips listed
  cancelList?: string[]; // Booking IDs of bookings listed for cancellation
  heldSeats?: number[];  // seat numbers held for this session
}

// Redis session state simulator (persisted in local DB session store in-memory)
const redis = {
  get: async (key: string): Promise<RedisSession | null> => {
    const sess = db.ussdSessions[key];
    if (!sess) return null;
    return {
      step: sess.step as any,
      routeId: sess.routeId,
      tripId: sess.tripId,
      seatsCount: sess.seatNumber, // maps seatNumber to seatsCount
      amount: sess.amount,
      routesList: (sess as any).routesList,
      tripsList: (sess as any).tripsList,
      cancelList: (sess as any).cancelList,
      heldSeats: (sess as any).heldSeats || []
    };
  },
  set: async (key: string, value: RedisSession): Promise<void> => {
    db.ussdSessions[key] = {
      sessionId: key,
      phoneNumber: '',
      step: value.step,
      routeId: value.routeId || '',
      tripId: value.tripId || '',
      seatNumber: value.seatsCount || 1,
      amount: value.amount || 0,
      routesList: (value as any).routesList,
      tripsList: (value as any).tripsList,
      cancelList: (value as any).cancelList,
      heldSeats: value.heldSeats || []
    } as any;
  },
  del: async (key: string): Promise<void> => {
    delete db.ussdSessions[key];
  }
};

export class UssdController {
  /**
   * Main Africa's Talking USSD Handler
   * POST /api/ussd
   * Handles multi-hop USSD dialogue correctly with CON/END prefixes.
   */
  async handleRequest(req: Request, res: Response): Promise<void> {
    const { sessionId, serviceCode, phoneNumber, text = '' } = req.body;
    console.log(`[USSD] Session: ${sessionId} | Phone: ${phoneNumber} | Text: "${text}"`);

    let response = '';
    const parts = text.split('*').map((item: string) => item.trim());
    const lastInput = parts[parts.length - 1];

    try {
      // Fetch session state from simulated Redis
      let session = await redis.get(sessionId);

      // Welcome Screen / Session Init - Sacco Selection
      if (text === '' || !session) {
        const saccos = db.getSaccos();
        if (saccos.length === 0) {
          response = 'END Sorry, we are setting up our Transit Hub, please check back shortly.';
          res.set('Content-Type', 'text/plain');
          res.status(200).send(response);
          return;
        }

        session = { step: 'WELCOME_SACCO' };
        session.saccosList = saccos.map(s => s.id);
        await redis.set(sessionId, session);

        response = 'CON Jambo! Select Transit Sacco:\n';
        saccos.forEach((s, idx) => {
          response += `${idx + 1}) ${s.name}\n`;
        });
      } 
      else if (session.step === 'WELCOME_SACCO') {
        const sacIdx = parseInt(lastInput, 10) - 1;
        const saccosList = session.saccosList || [];
        const sacId = saccosList[sacIdx];

        if (!sacId) {
          response = 'CON Invalid choice. Select Transit Sacco:\n';
          const saccos = db.getSaccos();
          saccos.forEach((s, idx) => {
            response += `${idx + 1}) ${s.name}\n`;
          });
        } else {
          const sac = db.getSacco(sacId);
          response = `CON ${sac ? sac.name : 'Sacco'} Main Menu:\n`;
          response += '1. Book Bus Ticket\n';
          response += '2. Bus Routes & Fares\n';
          response += '3. View Available Buses\n';
          response += '4. My Tickets\n';
          response += '5. Cancel Ticket';

          session.step = 'SELECT_SACCO_OPTION';
          session.saccoId = sacId;
          await redis.set(sessionId, session);
        }
      }
      else if (session.step === 'SELECT_SACCO_OPTION') {
        const sacId = session.saccoId || '';
        const sac = db.getSacco(sacId);

        if (lastInput === '1') {
          // Book Bus Ticket -> List routes of this SACCO
          const routes = db.getRoutes().filter(r => r.saccoId === sacId);
          if (routes.length === 0) {
            response = `END Sorry, ${sac ? sac.name : 'this Sacco'} has no active routes at the moment.`;
            await redis.del(sessionId);
          } else {
            response = `CON Choose travel route:\n`;
            routes.forEach((r, idx) => {
              response += `${idx + 1}. ${r.origin}-${r.destination} (KES ${r.fare})\n`;
            });

            session.step = 'SELECT_ROUTE';
            session.routesList = routes.map(r => r.id);
            await redis.set(sessionId, session);
          }
        } 
        else if (lastInput === '2') {
          // View Routes & Fares
          const routes = db.getRoutes().filter(r => r.saccoId === sacId);
          if (routes.length === 0) {
            response = `END ${sac ? sac.name : 'This Sacco'} has no configured routes at the moment.`;
          } else {
            response = `END ${sac ? sac.name : 'Sacco'} Routes & Fares:\n`;
            routes.forEach((r) => {
              response += `- ${r.origin} to ${r.destination}: KES ${r.fare}\n`;
            });
          }
          await redis.del(sessionId);
        }
        else if (lastInput === '3') {
          // View Active Fleet
          const vehicles = db.getVehicles().filter(v => v.saccoId === sacId);
          if (vehicles.length === 0) {
            response = `END ${sac ? sac.name : 'This Sacco'} has no buses in service today.`;
          } else {
            response = `END ${sac ? sac.name : 'Sacco'} Active Fleet:\n`;
            vehicles.slice(0, 5).forEach((v) => {
              response += `- Bus: ${v.plate} | Status: ${v.status.toUpperCase()}\n`;
            });
            if (vehicles.length > 5) response += `and ${vehicles.length - 5} more buses...`;
          }
          await redis.del(sessionId);
        }
        else if (lastInput === '4') {
          // Check Bookings
          const bookings = db.getBookings().filter(b => b.commuterPhone === phoneNumber);
          const sacBookings = bookings.filter(b => {
            const trip = db.getTrip(b.tripId);
            const route = trip ? db.getRoute(trip.routeId) : null;
            return route && route.saccoId === sacId;
          });

          if (sacBookings.length === 0) {
            response = `END You do not have active travel tickets with ${sac ? sac.name : 'this Sacco'}.`;
          } else {
            response = `END Your Active ${sac ? sac.name : 'Sacco'} Tickets:\n`;
            sacBookings.forEach((b, idx) => {
              const trip = db.getTrip(b.tripId);
              const route = trip ? db.getRoute(trip.routeId) : null;
              const routeName = route ? `${route.origin}→${route.destination}` : 'Trip';
              response += `${idx + 1}. Ref: ${b.bookingRef} | ${routeName} | Seat: ${b.seatNumber}\n`;
            });
          }
          await redis.del(sessionId);
        } 
        else if (lastInput === '5') {
          // Cancel Ticket list
          const bookings = db.getBookings().filter(b => b.commuterPhone === phoneNumber);
          const sacBookings = bookings.filter(b => {
            const trip = db.getTrip(b.tripId);
            const route = trip ? db.getRoute(trip.routeId) : null;
            return route && route.saccoId === sacId;
          });

          if (sacBookings.length === 0) {
            response = `END You do not have cancelable tickets with ${sac ? sac.name : 'this Sacco'} today.`;
            await redis.del(sessionId);
          } else {
            response = 'CON Select ticket to CANCEL:\n';
            sacBookings.forEach((b, idx) => {
              const trip = db.getTrip(b.tripId);
              const route = trip ? db.getRoute(trip.routeId) : null;
              const dest = route ? `${route.origin}→${route.destination}` : 'Trip';
              response += `${idx + 1}. ${b.bookingRef} (${dest})\n`;
            });
            
            session.step = 'CANCEL_BOOKING';
            session.cancelList = sacBookings.map(b => b.id);
            await redis.set(sessionId, session);
          }
        } 
        else {
          response = `CON Invalid selection. Reply with menu option:\n1. Book Bus Ticket\n2. Bus Routes & Fares\n3. View Available Buses\n4. My Tickets\n5. Cancel Ticket`;
        }
      } 
      else if (session.step === 'SELECT_ROUTE') {
        const routeIdx = parseInt(lastInput, 10) - 1;
        const routesList = session.routesList || [];
        const routeId = routesList[routeIdx];

        if (!routeId) {
          response = 'CON Invalid selection. Choose travel route:\n';
          const routes = db.getRoutes().filter(r => r.saccoId === session.saccoId);
          routes.forEach((r, idx) => {
            response += `${idx + 1}. ${r.origin}-${r.destination} (KES ${r.fare})\n`;
          });
        } else {
          // Find departures for this selected route
          const allTrips = db.getTrips().filter(t => t.routeId === routeId && t.status === 'scheduled');
          const trips = allTrips.slice(0, 3);

          if (trips.length === 0) {
            response = 'END Sorry, we have no available trips on this route today.';
            await redis.del(sessionId);
          } else {
            response = 'CON Select Departure Trip:\n';
            trips.forEach((t, idx) => {
              const depTime = new Date(t.departureTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
              const vehicle = db.getVehicle(t.vehicleId);
              response += `${idx + 1}. Dep: ${depTime} | S: ${t.availableSeats} left | Vehicle: ${vehicle ? vehicle.plate : 'TBD'}\n`;
            });

            session.step = 'SELECT_TRIP';
            session.routeId = routeId;
            session.tripsList = trips.map(t => t.id);
            await redis.set(sessionId, session);
          }
        }
      } 
      else if (session.step === 'SELECT_TRIP') {
        const tripIdx = parseInt(lastInput, 10) - 1;
        const tripsList = session.tripsList || [];
        const tripId = tripsList[tripIdx];

        if (!tripId) {
          response = 'CON Invalid trip choice. Select Departure Trip:\n';
          const trips = db.getTrips().filter(t => t.routeId === session.routeId && t.status === 'scheduled').slice(0, 3);
          trips.forEach((t, idx) => {
            const depTime = new Date(t.departureTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
            response += `${idx + 1}. Dep: ${depTime} | Seats: ${t.availableSeats}\n`;
          });
        } else {
          response = 'CON Enter seats to book (1-4):';
          session.step = 'ENTER_SEATS';
          session.tripId = tripId;
          await redis.set(sessionId, session);
        }
      } 
      else if (session.step === 'ENTER_SEATS') {
        const seatsCount = parseInt(lastInput, 10);
        if (isNaN(seatsCount) || seatsCount < 1 || seatsCount > 4) {
          response = 'CON Invalid amount. Enter seats to book (1-4):';
        } else {
          const trip = db.getTrip(session.tripId || '');
          if (!trip) {
            response = 'END Reservation session timed out. Please retry.';
            await redis.del(sessionId);
          } else {
            const allSeats = db.getSeatsForTrip(trip.id);
            const availableSeats = allSeats.filter(s => s.status === 'available');

            if (availableSeats.length < seatsCount) {
              response = `END Sorry, only ${availableSeats.length} seat(s) left. Try fewer seats or next departure.`;
              await redis.del(sessionId);
            } else {
              // Atomically hold seats
              const heldSeatNumbers: number[] = [];
              for (let i = 0; i < seatsCount; i++) {
                const targetSeat = availableSeats[i];
                const heldOk = db.holdSeat(trip.id, targetSeat.seatNumber, sessionId);
                if (heldOk) {
                  heldSeatNumbers.push(targetSeat.seatNumber);
                }
              }

              if (heldSeatNumbers.length < seatsCount) {
                heldSeatNumbers.forEach(num => db.releaseSeatHold(trip.id, num, sessionId));
                response = 'END Seats were just reserved by another commuter. Please dial again.';
                await redis.del(sessionId);
              } else {
                const route = db.getRoute(trip.routeId);
                const fare = route ? route.fare : 0;
                const totalCost = fare * seatsCount;

                response = `CON Confirm Booking\n`;
                response += `Route: ${route ? `${route.origin}→${route.destination}` : 'Travel'}\n`;
                response += `Seat(s): ${heldSeatNumbers.join(', ')}\n`;
                response += `Total: KES ${totalCost}\n\n`;
                response += `Reply 1 to Confirm Booking:`;

                session.step = 'CONFIRM_PAYMENT';
                session.seatsCount = seatsCount;
                session.amount = totalCost;
                session.heldSeats = heldSeatNumbers;
                await redis.set(sessionId, session);
              }
            }
          }
        }
      } 
      else if (session.step === 'CONFIRM_PAYMENT') {
        if (lastInput === '1') {
          const trip = db.getTrip(session.tripId || '');
          const route = trip ? db.getRoute(trip.routeId) : null;
          const heldSeats = session.heldSeats || [];

          if (!trip || !route || heldSeats.length === 0) {
            response = 'END Transaction expired. Please dial again.';
          } else {
            const currentSeats = db.getSeatsForTrip(trip.id);
            const stillHeld = heldSeats.every(num => {
              const seat = currentSeats.find(s => s.seatNumber === num);
              return seat && seat.status === 'reserved' && seat.heldBySession === sessionId;
            });

            if (!stillHeld) {
              response = 'END Seat reservation hold has expired. Please retry.';
            } else {
              // Confirm booking
              const bookingRef = `MTB${Math.floor(100 + Math.random() * 900)}${String.fromCharCode(65 + Math.floor(Math.random() * 26))}`;
              
              const createdBookings = [];
              for (const seatNum of heldSeats) {
                db.confirmSeatBooking(trip.id, seatNum);

                const booking = db.createBooking({
                  tripId: trip.id,
                  commuterPhone: phoneNumber,
                  seatNumber: seatNum,
                  amount: Math.round((session.amount || 0) / heldSeats.length),
                  paymentStatus: 'completed'
                });

                booking.bookingRef = bookingRef;
                createdBookings.push(booking);
              }

              trip.availableSeats -= heldSeats.length;

              const pRef = `MP${Math.floor(1000 + Math.random() * 9000).toString()}OK`;
              db.createPayment({
                bookingId: createdBookings[0].id,
                providerRef: pRef,
                amount: session.amount || 0,
                status: 'completed',
                channel: 'M-Pesa'
              });

              const dateStr = new Date(trip.departureTime).toLocaleDateString('ne-KE', { timeZone: 'Africa/Nairobi' });

              const bookingConfirmMsg = `MataTu Booking Confirmed!
Ref: ${bookingRef}
Route: ${route.origin} → ${route.destination}
Date: ${dateStr} | Seat: ${heldSeats.join(', ')}
Amount: KES ${session.amount || 0}
Show this SMS at boarding. Safe travels!`;

              const paymentReceiptMsg = `MataTu Payment Received
KES ${session.amount || 0} on ${dateStr}
Booking: ${bookingRef}
Thank you!`;

              await transitNetworkService.sendSms(phoneNumber, bookingConfirmMsg);
              await transitNetworkService.sendSms(phoneNumber, paymentReceiptMsg);

              response = `END Ticket Confirmed!\n`;
              response += `Ref: ${bookingRef}\n`;
              response += `Total: KES ${session.amount}\n`;
              response += `Seat(s): ${heldSeats.join(', ')}\n`;
              response += 'SMS ticket and M-Pesa receipt dispatched! Salama.';
            }
          }
        } else {
          const tripId = session.tripId || '';
          const heldSeats = session.heldSeats || [];
          heldSeats.forEach(num => db.releaseSeatHold(tripId, num, sessionId));
          response = 'END Ticket booking cancelled successfully.';
        }
        await redis.del(sessionId);
      } 
      else if (session.step === 'CANCEL_BOOKING') {
        const cancelIdx = parseInt(lastInput, 10) - 1;
        const cancelList = session.cancelList || [];
        const bookingId = cancelList[cancelIdx];

        const booking = db.getBookings().find(b => b.id === bookingId);
        if (!booking) {
          response = 'END Error: Ticket could not be mapped for refund.';
        } else {
          const trip = db.getTrip(booking.tripId);
          if (trip) {
            trip.availableSeats += 1;
            const seat = db.seats.find(s => s.tripId === trip.id && s.seatNumber === booking.seatNumber);
            if (seat) {
              seat.status = 'available';
              seat.heldBySession = null;
              seat.heldUntil = null;
            }
          }
          db.bookings = db.bookings.filter(b => b.id !== bookingId);
          db.payments = db.payments.filter(p => p.bookingId !== bookingId);

          response = `END Booking Ref:${booking.bookingRef} cancelled successfully. M-Pesa refund processed instantly.`;
        }
        await redis.del(sessionId);
      } 
      else {
        response = 'END Session completed. Thank you.';
        await redis.del(sessionId);
      }

    } catch (error: any) {
      console.error('[USSD Controller Error]:', error);
      response = `END technical difficulty: ${error?.message || 'unexpected error'}`;
      await redis.del(sessionId);
    }

    res.set('Content-Type', 'text/plain');
    res.status(200).send(response);
  }
}

export const ussdController = new UssdController();
export default ussdController;
