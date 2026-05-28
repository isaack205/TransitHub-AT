/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { db } from '../models';
import { transitNetworkService } from './transitNetwork';
import { DriverAssignment } from '../types';

export class DriverService {
  /**
   * Assigns a driver to a vehicle and alerts them immediately via Africa's Talking SMS.
   */
  async assignDriverToVehicle(payload: {
    driverId: string;
    vehicleId: string;
    notes: string;
  }): Promise<DriverAssignment> {
    const { driverId, vehicleId, notes } = payload;

    const driver = db.getDriver(driverId);
    if (!driver) {
      throw new Error(`Driver profile '${driverId}' not found.`);
    }

    const vehicle = db.getVehicle(vehicleId);
    if (!vehicle) {
      throw new Error(`Vehicle profile '${vehicleId}' not found.`);
    }

    const sacco = db.getSacco(driver.saccoId);
    const saccoName = sacco ? sacco.name : 'your SACCO';

    // Log assignment inside mock database states
    const assignment = db.createAssignment({
      driverId,
      vehicleId,
      notes
    });

    // Find associated route representing their deployment
    const route = db.getRoutes().find(r => r.saccoId === driver.saccoId) || db.getRoutes()[0];
    const origin = route ? route.origin : 'Nairobi';
    const destination = route ? route.destination : 'Mombasa';
    const model = vehicle.capacity === 33 ? '33-seater Bus' : '14-seater Shuttle';
    const datetimeStr = new Date().toLocaleString();
    const saccoPhone = sacco ? sacco.contact : '+254711000101';

    // SMS 2: VEHICLE ASSIGNED
    const driverMessage = `MataTu Alert: You have been assigned
Vehicle: ${vehicle.plate} (${model})
Route: ${origin}→${destination}
Effective: ${datetimeStr}
Contact SACCO: ${saccoPhone}`;
    
    transitNetworkService.sendSms(driver.phone, driverMessage).catch(err => {
      console.error(`[Assign Driver SMS Alert Error]`, err);
    });

    return assignment;
  }

  /**
   * Releases a driver from their current assignment.
   */
  async releaseDriverAssignment(assignmentId: string, closingNotes: string): Promise<any> {
    const assignment = db.releaseAssignment(assignmentId, closingNotes);
    if (!assignment) {
      throw new Error(`Active assignment record '${assignmentId}' not found.`);
    }

    const driver = db.getDriver(assignment.driverId);
    if (driver) {
      const vehicle = db.getVehicle(assignment.vehicleId);
      const plate = vehicle ? vehicle.plate : 'TBD';
      const returnTime = new Date(Date.now() + 3600 * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      // SMS 3: VEHICLE DEALLOCATED
      const message = `MataTu: Vehicle ${plate} has been 
reallocated. Report to SACCO office 
by ${returnTime}. Ref: ${assignment.id}`;
      
      transitNetworkService.sendSms(driver.phone, message).catch(err => {
        console.error(`[Driver Release SMS Alert Error]`, err);
      });
    }

    return assignment;
  }

  /**
   * Dispatches a trip. Sends dispatch instructions to the assigned driver and notifies
   * all booked commuters that their ride is on the way.
   */
  async dispatchTrip(tripId: string): Promise<any> {
    const trip = db.getTrip(tripId);
    if (!trip) {
      throw new Error(`Trip '${tripId}' check has failed.`);
    }

    // Update status to 'dispatched'
    db.updateTripStatus(tripId, 'dispatched');

    const vehicle = db.getVehicle(trip.vehicleId);
    if (!vehicle) return { status: 'Dispatched without vehicle' };

    const route = db.getRoute(trip.routeId);
    if (!route) return { status: 'Dispatched without route' };

    // 1. Notify the assigned Driver
    const driver = db.getDrivers().find(d => d.vehicleId === trip.vehicleId);
    const bookingsForTrip = db.getBookings().filter(b => b.tripId === tripId);

    if (driver) {
      const driverMsg = `TRIP DISPATCH: Hello ${driver.name}, your trip on ${vehicle.plate} from ${route.origin} to ${route.destination} is dispatched! Passengers Boarded: ${bookingsForTrip.length}. Safe travels!`;
      transitNetworkService.sendSms(driver.phone, driverMsg).catch(err => {
        console.error(`[Trip Dispatch Driver SMS Error]`, err);
      });
    }

    // 2. Notify all booked Commuters that the ride is departing
    bookingsForTrip.forEach(booking => {
      const commuterMsg = `DEPARTURE NOTICE: Your ${vehicle.plate} bus departing ${route.origin} to ${route.destination} has officially dispatched. Track status online. Seat: ${booking.seatNumber}. Thank you for riding with us!`;
      transitNetworkService.sendSms(booking.commuterPhone, commuterMsg).catch(err => {
        console.error(`[Commuter Dispatch Notification SMS Error]`, err);
      });
    });

    return {
      tripId,
      status: 'dispatched',
      vehiclePlate: vehicle.plate,
      driverName: driver ? driver.name : 'Unknown Driver',
      passengersNotified: bookingsForTrip.length
    };
  }
}

export const driverService = new DriverService();
export default driverService;
