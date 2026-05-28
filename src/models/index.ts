/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import {
  Sacco,
  Vehicle,
  Route,
  Driver,
  Trip,
  Booking,
  DriverAssignment,
  Payment,
  SmsLog,
  CallLog,
  DriverStatus,
  Payout
} from '../types';

const DB_FILE = path.join(process.cwd(), 'db.json');

// Let's seed initial data
const initialSaccos: Sacco[] = [
  { id: 'sacco-1', name: 'Super Metro Sacco', region: 'Nairobi-East-Central', contact: '+254711000101' },
  { id: 'sacco-2', name: '2NK Sacco', region: 'Nairobi-Central-Mount Kenya', contact: '+254711000202' }
];

const initialRoutes: Route[] = [
  { id: 'route-1', saccoId: 'sacco-1', origin: 'Nairobi', destination: 'Mombasa', fare: 1500, durationMinutes: 480 },
  { id: 'route-2', saccoId: 'sacco-1', origin: 'Nairobi', destination: 'Kisumu', fare: 1200, durationMinutes: 420 },
  { id: 'route-3', saccoId: 'sacco-2', origin: 'Nairobi', destination: 'Nyeri', fare: 500, durationMinutes: 180 },
  { id: 'route-4', saccoId: 'sacco-2', origin: 'Nairobi', destination: 'Nakuru', fare: 400, durationMinutes: 150 },
  { id: 'route-5', saccoId: 'sacco-1', origin: 'Nairobi', destination: 'Eldoret', fare: 1000, durationMinutes: 360 }
];

const initialVehicles: Vehicle[] = [
  // Super Metro Vehicles
  { id: 'veh-1', saccoId: 'sacco-1', plate: 'KCD 201A', capacity: 33, status: 'active' },
  { id: 'veh-2', saccoId: 'sacco-1', plate: 'KCE 402B', capacity: 14, status: 'active' },
  { id: 'veh-3', saccoId: 'sacco-1', plate: 'KCB 777X', capacity: 33, status: 'idle' },
  { id: 'veh-4', saccoId: 'sacco-1', plate: 'KCA 999Z', capacity: 14, status: 'maintenance' },
  { id: 'veh-5', saccoId: 'sacco-1', plate: 'KCD 102M', capacity: 33, status: 'idle' },
  // 2NK Vehicles
  { id: 'veh-6', saccoId: 'sacco-2', plate: 'KCB 301Y', capacity: 14, status: 'active' },
  { id: 'veh-7', saccoId: 'sacco-2', plate: 'KCC 522X', capacity: 14, status: 'active' },
  { id: 'veh-8', saccoId: 'sacco-2', plate: 'KCA 333A', capacity: 14, status: 'idle' },
  { id: 'veh-9', saccoId: 'sacco-2', plate: 'KCD 555C', capacity: 14, status: 'maintenance' },
  { id: 'veh-10', saccoId: 'sacco-2', plate: 'KCE 888E', capacity: 14, status: 'idle' }
];

const initialDrivers: Driver[] = [
  // Super Metro Drivers
  { id: 'drv-1', saccoId: 'sacco-1', name: 'John Kamau', phone: '+254712345601', vehicleId: 'veh-1', status: 'active' },
  { id: 'drv-2', saccoId: 'sacco-1', name: 'James Mwangi', phone: '+254712345602', vehicleId: 'veh-2', status: 'active' },
  { id: 'drv-3', saccoId: 'sacco-1', name: 'Brian Omondi', phone: '+254712345603', vehicleId: null, status: 'inactive' },
  { id: 'drv-4', saccoId: 'sacco-1', name: 'David Kiprop', phone: '+254712345604', vehicleId: null, status: 'active' },
  // 2NK Drivers
  { id: 'drv-5', saccoId: 'sacco-2', name: 'Peter Njoroge', phone: '+254712345605', vehicleId: 'veh-6', status: 'active' },
  { id: 'drv-6', saccoId: 'sacco-2', name: 'Simon Wanjohi', phone: '+254712345606', vehicleId: 'veh-7', status: 'active' },
  { id: 'drv-7', saccoId: 'sacco-2', name: 'Charles Maina', phone: '+254712345607', vehicleId: null, status: 'inactive' },
  { id: 'drv-8', saccoId: 'sacco-2', name: 'Samuel Ndung\'u', phone: '+254712345608', vehicleId: null, status: 'active' }
];

// Seed active trips that users can instantly book
const initialTrips: Trip[] = [
  { id: 'trip-1', vehicleId: 'veh-1', routeId: 'route-1', departureTime: '2026-05-28T14:30:00Z', availableSeats: 30, status: 'scheduled' },
  { id: 'trip-2', vehicleId: 'veh-2', routeId: 'route-2', departureTime: '2026-05-28T16:00:00Z', availableSeats: 12, status: 'scheduled' },
  { id: 'trip-3', vehicleId: 'veh-6', routeId: 'route-3', departureTime: '2026-05-28T12:00:00Z', availableSeats: 14, status: 'scheduled' },
  { id: 'trip-4', vehicleId: 'veh-7', routeId: 'route-4', departureTime: '2026-05-28T15:00:00Z', availableSeats: 8, status: 'scheduled' },
  { id: 'trip-comp-1', vehicleId: 'veh-1', routeId: 'route-1', departureTime: '2026-05-27T08:00:00Z', availableSeats: 0, status: 'completed' },
  { id: 'trip-comp-2', vehicleId: 'veh-6', routeId: 'route-3', departureTime: '2026-05-27T10:00:00Z', availableSeats: 0, status: 'completed' }
];

const initialBookings: Booking[] = [
  {
    id: 'b-1',
    tripId: 'trip-1',
    commuterPhone: '+254722111222',
    seatNumber: 1,
    amount: 1500,
    paymentStatus: 'completed',
    bookingRef: 'ATB782X',
    createdAt: '2026-05-28T08:30:00Z'
  },
  {
    id: 'b-2',
    tripId: 'trip-1',
    commuterPhone: '+254722111222',
    seatNumber: 2,
    amount: 1500,
    paymentStatus: 'completed',
    bookingRef: 'ATB782Y',
    createdAt: '2026-05-28T08:30:00Z'
  },
  {
    id: 'b-3',
    tripId: 'trip-4',
    commuterPhone: '+254700999888',
    seatNumber: 1,
    amount: 400,
    paymentStatus: 'completed',
    bookingRef: 'ATB122Z',
    createdAt: '2026-05-28T09:15:00Z'
  },
  {
    id: 'b-comp-1',
    tripId: 'trip-comp-1',
    commuterPhone: '+254711222333',
    seatNumber: 1,
    amount: 1500,
    paymentStatus: 'completed',
    bookingRef: 'ATBCOMP1',
    createdAt: '2026-05-27T07:45:00Z'
  },
  {
    id: 'b-comp-2',
    tripId: 'trip-comp-1',
    commuterPhone: '+254722333444',
    seatNumber: 2,
    amount: 1500,
    paymentStatus: 'completed',
    bookingRef: 'ATBCOMP2',
    createdAt: '2026-05-27T07:50:00Z'
  },
  {
    id: 'b-comp-3',
    tripId: 'trip-comp-2',
    commuterPhone: '+254733444555',
    seatNumber: 1,
    amount: 500,
    paymentStatus: 'completed',
    bookingRef: 'ATBCOMP3',
    createdAt: '2026-05-27T09:45:00Z'
  }
];

const initialPayments: Payment[] = [
  { id: 'pay-1', bookingId: 'b-1', providerRef: 'QER98AD823', amount: 1500, status: 'completed', channel: 'M-Pesa', createdAt: '2026-05-28T08:31:00Z' },
  { id: 'pay-2', bookingId: 'b-2', providerRef: 'QER98AD824', amount: 1500, status: 'completed', channel: 'M-Pesa', createdAt: '2026-05-28T08:31:00Z' },
  { id: 'pay-3', bookingId: 'b-3', providerRef: 'MKP3321AA0', amount: 400, status: 'completed', channel: 'M-Pesa', createdAt: '2026-05-28T09:16:00Z' },
  { id: 'pay-comp-1', bookingId: 'b-comp-1', providerRef: 'QER98AD890', amount: 1500, status: 'completed', channel: 'M-Pesa', createdAt: '2026-05-27T07:46:00Z' },
  { id: 'pay-comp-2', bookingId: 'b-comp-2', providerRef: 'QER98AD891', amount: 1500, status: 'completed', channel: 'M-Pesa', createdAt: '2026-05-27T07:51:00Z' },
  { id: 'pay-comp-3', bookingId: 'b-comp-3', providerRef: 'QER98AD892', amount: 500, status: 'completed', channel: 'M-Pesa', createdAt: '2026-05-27T09:46:00Z' }
];

const initialAssignments: DriverAssignment[] = [
  { id: 'asgn-1', driverId: 'drv-1', vehicleId: 'veh-1', assignedAt: '2026-05-28T06:00:00Z', releasedAt: null, notes: 'Morning Shift Mombasa Highway' },
  { id: 'asgn-2', driverId: 'drv-2', vehicleId: 'veh-2', assignedAt: '2026-05-28T06:30:00Z', releasedAt: null, notes: 'Nairobi-Kisumu Express Shuttle' },
  { id: 'asgn-3', driverId: 'drv-5', vehicleId: 'veh-6', assignedAt: '2026-05-28T07:00:00Z', releasedAt: null, notes: 'Daily Mt Kenya commuter route' },
  { id: 'asgn-4', driverId: 'drv-6', vehicleId: 'veh-7', assignedAt: '2026-05-28T07:00:00Z', releasedAt: null, notes: 'Nairobi-Nakuru passenger van' }
];

// Let's create a robust self-synchronizing database engine
class Database {
  saccos: Sacco[] = [...initialSaccos];
  vehicles: Vehicle[] = [...initialVehicles];
  routes: Route[] = [...initialRoutes];
  drivers: Driver[] = [...initialDrivers];
  trips: Trip[] = [...initialTrips];
  bookings: Booking[] = [...initialBookings];
  assignments: DriverAssignment[] = [...initialAssignments];
  payments: Payment[] = [...initialPayments];
  payouts: Payout[] = [];
  seats: {
    id: string;
    tripId: string;
    seatNumber: number;
    status: 'available' | 'reserved' | 'booked';
    heldBySession: string | null;
    heldUntil: string | null;
  }[] = [];

  // Simulator Logs (Visible on the Web Dashboard)
  smsLogs: SmsLog[] = [
    { id: 'sms-1', to: '+254712345601', message: 'Hi John Kamau, you have been assigned to Super Metro Vehicle KCD 201A for the 06:00 Nairobi-Mombasa trip. Secure journey.', timestamp: '2026-05-28T06:01:00Z', status: 'sent' },
    { id: 'sms-2', to: '+254722111222', message: 'Ref: ATB782X Confirmed. You booked Seat 1 on Super Metro KCD 201A departing Nairobi to Mombasa at 14:30. Fare KES 1500 paid. Welcome!', timestamp: '2026-05-28T08:31:30Z', status: 'sent' }
  ];
  callLogs: CallLog[] = [];

  // USSD session tracker
  ussdSessions: Record<string, {
    sessionId: string;
    phoneNumber: string;
    step: string;
    routeId?: string;
    tripId?: string;
    seatNumber?: number;
    amount?: number;
  }> = {};

  // SMS status callback simulated log
  smsStatusCallbacks: any[] = [];
  undeliverablePhones: Set<string> = new Set();

  private lastSavedHash: string = '';

  constructor() {
    this.load();
    this.startAutoSave();
  }

  load() {
    try {
      if (fs.existsSync(DB_FILE)) {
        const fileContent = fs.readFileSync(DB_FILE, 'utf8');
        const data = JSON.parse(fileContent);
        if (data.saccos) this.saccos = data.saccos;
        if (data.vehicles) this.vehicles = data.vehicles;
        if (data.routes) this.routes = data.routes;
        if (data.drivers) this.drivers = data.drivers;
        if (data.trips) this.trips = data.trips;
        if (data.bookings) this.bookings = data.bookings;
        if (data.assignments) this.assignments = data.assignments;
        if (data.payments) this.payments = data.payments;
        if (data.payouts) this.payouts = data.payouts;
        if (data.seats) this.seats = data.seats;
        if (data.smsLogs) this.smsLogs = data.smsLogs;
        if (data.callLogs) this.callLogs = data.callLogs;
        if (data.ussdSessions) this.ussdSessions = data.ussdSessions;
        if (data.undeliverablePhones) this.undeliverablePhones = new Set(data.undeliverablePhones);
        this.lastSavedHash = JSON.stringify(data);
        console.log('[Database] Loaded state from db.json');
      } else {
        this.save();
      }
    } catch (e) {
      console.error('[Database] Failed to load db.json, using defaults:', e);
    }
  }

  save() {
    try {
      const data = {
        saccos: this.saccos,
        vehicles: this.vehicles,
        routes: this.routes,
        drivers: this.drivers,
        trips: this.trips,
        bookings: this.bookings,
        assignments: this.assignments,
        payments: this.payments,
        payouts: this.payouts,
        seats: this.seats,
        smsLogs: this.smsLogs,
        callLogs: this.callLogs,
        ussdSessions: this.ussdSessions,
        undeliverablePhones: Array.from(this.undeliverablePhones)
      };
      const serialized = JSON.stringify(data);
      this.lastSavedHash = serialized;
      fs.writeFileSync(DB_FILE, serialized, 'utf8');
      console.log('[Database] Synchronized state successfully to db.json');
    } catch (e) {
      console.error('[Database] Failed to save db.json:', e);
    }
  }

  startAutoSave() {
    const interval = setInterval(() => {
      this.checkAndSave();
    }, 1000);
    if (interval.unref) {
      interval.unref();
    }
  }

  checkAndSave() {
    try {
      const data = {
        saccos: this.saccos,
        vehicles: this.vehicles,
        routes: this.routes,
        drivers: this.drivers,
        trips: this.trips,
        bookings: this.bookings,
        assignments: this.assignments,
        payments: this.payments,
        payouts: this.payouts,
        seats: this.seats,
        smsLogs: this.smsLogs,
        callLogs: this.callLogs,
        ussdSessions: this.ussdSessions,
        undeliverablePhones: Array.from(this.undeliverablePhones)
      };
      const currentSerialized = JSON.stringify(data);
      if (currentSerialized !== this.lastSavedHash) {
        this.lastSavedHash = currentSerialized;
        fs.writeFileSync(DB_FILE, currentSerialized, 'utf8');
        console.log('[Database] Auto-saved changed state to db.json');
      }
    } catch (e) {
      console.error('[Database] Failed to auto-save:', e);
    }
  }

  markPhoneUndeliverable(to: string) {
    this.undeliverablePhones.add(to);
    const driver = this.drivers.find(d => d.phone === to);
    if (driver) {
      (driver as any).undeliverable = true;
    }
  }

  isPhoneUndeliverable(to: string): boolean {
    return this.undeliverablePhones.has(to);
  }

  // Helper methodologies
  generateId(prefix: string): string {
    return `${prefix}-${Math.random().toString(36).substring(2, 9)}`;
  }

  // --- SACCOs ---
  getSaccos() { return this.saccos; }
  getSacco(id: string) { return this.saccos.find(s => s.id === id); }
  createSacco(s: Omit<Sacco, 'id'>) {
    const sacco = { ...s, id: this.generateId('sacco') };
    this.saccos.push(sacco);
    return sacco;
  }

  // --- VEHICLEs ---
  getVehicles() { return this.vehicles; }
  getVehicle(id: string) { return this.vehicles.find(v => v.id === id); }
  createVehicle(v: Omit<Vehicle, 'id'>) {
    const vehicle = { ...v, id: this.generateId('veh') };
    this.vehicles.push(vehicle);
    return vehicle;
  }
  updateVehicleStatus(id: string, status: 'active' | 'idle' | 'maintenance') {
    const veh = this.getVehicle(id);
    if (veh) {
      veh.status = status;
    }
    return veh;
  }

  // --- ROUTEs ---
  getRoutes() { return this.routes; }
  getRoute(id: string) { return this.routes.find(r => r.id === id); }
  createRoute(r: Omit<Route, 'id'>) {
    const route = { ...r, id: this.generateId('route') };
    this.routes.push(route);
    return route;
  }

  // --- DRIVERs ---
  getDrivers() { return this.drivers; }
  getDriver(id: string) { return this.drivers.find(d => d.id === id); }
  createDriver(d: Omit<Driver, 'id'>) {
    const driver = { ...d, id: this.generateId('drv') };
    this.drivers.push(driver);
    return driver;
  }
  updateDriverStatus(id: string, status: DriverStatus) {
    const d = this.getDriver(id);
    if (d) {
      d.status = status;
    }
    return d;
  }

  // --- TRIPs ---
  getTrips() { return this.trips; }
  getTrip(id: string) { return this.trips.find(t => t.id === id); }
  createTrip(t: Omit<Trip, 'id' | 'availableSeats'>) {
    const vehicle = this.getVehicle(t.vehicleId);
    const capacity = vehicle ? vehicle.capacity : 14;
    const trip = { ...t, id: this.generateId('trip'), availableSeats: capacity };
    this.trips.push(trip);
    return trip;
  }
  updateTripStatus(id: string, status: Trip['status']) {
    const trip = this.getTrip(id);
    if (trip) {
      trip.status = status;
      // Also update vehicle and assigned driver status
      if (status === 'dispatched' || status === 'onboard') {
        this.updateVehicleStatus(trip.vehicleId, 'active');
        const driver = this.drivers.find(d => d.vehicleId === trip.vehicleId);
        if (driver) driver.status = 'on_trip';
      } else if (status === 'completed') {
        this.updateVehicleStatus(trip.vehicleId, 'idle');
        const driver = this.drivers.find(d => d.vehicleId === trip.vehicleId);
        if (driver) driver.status = 'active';
      }
    }
    return trip;
  }

  // --- BOOKINGs ---
  getBookings() { return this.bookings; }
  getBooking(id: string) { return this.bookings.find(b => b.id === id); }
  createBooking(b: Omit<Booking, 'id' | 'createdAt' | 'bookingRef'>) {
    const trip = this.getTrip(b.tripId);
    if (!trip || trip.availableSeats <= 0) {
      throw new Error('Trip is fully booked or invalid');
    }
    
    const count = this.bookings.filter(bk => bk.tripId === b.tripId).length;
    const ref = `ATB${Math.floor(100 + Math.random() * 900)}${String.fromCharCode(65 + Math.floor(Math.random() * 26))}`;
    
    const booking: Booking = {
      ...b,
      id: this.generateId('b'),
      bookingRef: ref,
      createdAt: new Date().toISOString()
    };
    
    this.bookings.push(booking);
    trip.availableSeats -= 1;
    return booking;
  }

  // --- DRIVER ASSIGNMENTs ---
  getAssignments() { return this.assignments; }
  createAssignment(a: Omit<DriverAssignment, 'id' | 'assignedAt' | 'releasedAt'>) {
    // Release existing assignments for this driver or vehicle if active
    this.assignments.forEach(asg => {
      if ((asg.driverId === a.driverId || asg.vehicleId === a.vehicleId) && !asg.releasedAt) {
        asg.releasedAt = new Date().toISOString();
      }
    });

    const driver = this.getDriver(a.driverId);
    if (driver) {
      driver.vehicleId = a.vehicleId;
      driver.status = 'active';
    }

    const vehicle = this.getVehicle(a.vehicleId);
    if (vehicle) {
      vehicle.status = 'active';
    }

    const assignment: DriverAssignment = {
      ...a,
      id: this.generateId('asgn'),
      assignedAt: new Date().toISOString(),
      releasedAt: null
    };

    this.assignments.push(assignment);
    return assignment;
  }

  releaseAssignment(id: string, notes?: string) {
    const asg = this.assignments.find(a => a.id === id);
    if (asg) {
      asg.releasedAt = new Date().toISOString();
      if (notes) asg.notes += ` [Release: ${notes}]`;

      const driver = this.getDriver(asg.driverId);
      if (driver && driver.vehicleId === asg.vehicleId) {
        driver.vehicleId = null;
        driver.status = 'inactive';
      }

      const vehicle = this.getVehicle(asg.vehicleId);
      if (vehicle && vehicle.status === 'active') {
        vehicle.status = 'idle';
      }
    }
    return asg;
  }

  // --- PAYMENTs ---
  getPayments() { return this.payments; }
  createPayment(p: Omit<Payment, 'id' | 'createdAt'>) {
    const payment: Payment = {
      ...p,
      id: this.generateId('pay'),
      createdAt: new Date().toISOString()
    };
    this.payments.push(payment);

    // Update payment status on associated booking
    const booking = this.getBooking(p.bookingId);
    if (booking) {
      booking.paymentStatus = p.status;
    }
    return payment;
  }

  // --- PAYOUTs ---
  getPayouts() { return this.payouts; }
  createPayout(p: Omit<Payout, 'id' | 'createdAt'>) {
    const payout: Payout = {
      ...p,
      id: this.generateId('payout'),
      createdAt: new Date().toISOString()
    };
    this.payouts.push(payout);
    return payout;
  }
  updatePayout(id: string, updates: Partial<Payout>) {
    const payout = this.payouts.find(py => py.id === id);
    if (payout) {
      Object.assign(payout, updates);
    }
    return payout;
  }

  // --- LOGGING ---
  addSmsLog(to: string, message: string, status: 'sent' | 'failed' = 'sent') {
    const log: SmsLog = {
      id: this.generateId('sms'),
      to,
      message,
      timestamp: new Date().toISOString(),
      status
    };
    this.smsLogs.unshift(log); // newest first
    return log;
  }

  getSmsLogs() { return this.smsLogs; }

  addCallLog(log: Omit<CallLog, 'id' | 'timestamp'>) {
    const fullLog: CallLog = {
      ...log,
      id: this.generateId('call'),
      timestamp: new Date().toISOString()
    };
    this.callLogs.unshift(fullLog);
    return fullLog;
  }

  getCallLogs() { return this.callLogs; }

  // --- SEAT MANAGEMENT ENGINE ---
  getSeatsForTrip(tripId: string) {
    // Prune expired seat holds first
    const now = Date.now();
    this.seats.forEach(seat => {
      if (
        seat.tripId === tripId &&
        seat.status === 'reserved' &&
        seat.heldUntil &&
        new Date(seat.heldUntil).getTime() < now
      ) {
        seat.status = 'available';
        seat.heldBySession = null;
        seat.heldUntil = null;
      }
    });

    const trip = this.getTrip(tripId);
    if (!trip) return [];

    const vehicle = this.getVehicle(trip.vehicleId);
    const capacity = vehicle ? vehicle.capacity : 14;

    let tripSeats = this.seats.filter(s => s.tripId === tripId);
    if (tripSeats.length === 0) {
      // Dynamically initialize seats for this trip
      for (let i = 1; i <= capacity; i++) {
        const seat = {
          id: this.generateId('seat'),
          tripId,
          seatNumber: i,
          status: 'available' as const,
          heldBySession: null,
          heldUntil: null
        };
        this.seats.push(seat);
      }
      tripSeats = this.seats.filter(s => s.tripId === tripId);
    }

    // Always synchronize with confirmed bookings
    const bookingsForTrip = this.bookings.filter(b => b.tripId === tripId);
    bookingsForTrip.forEach(b => {
      const seat = tripSeats.find(s => s.seatNumber === b.seatNumber);
      if (seat) {
        seat.status = 'booked';
        seat.heldBySession = null;
        seat.heldUntil = null;
      }
    });

    return tripSeats;
  }

  holdSeat(tripId: string, seatNumber: number, sessionId: string): boolean {
    // Clear expired first
    this.getSeatsForTrip(tripId);

    const seat = this.seats.find(s => s.tripId === tripId && s.seatNumber === seatNumber);
    if (!seat) return false;

    if (seat.status === 'available') {
      seat.status = 'reserved';
      seat.heldBySession = sessionId;
      seat.heldUntil = new Date(Date.now() + 300 * 1000).toISOString(); // 5 minutes hold
      return true;
    }

    // Refresh if already held by same session
    if (seat.heldBySession === sessionId && seat.status === 'reserved') {
      seat.heldUntil = new Date(Date.now() + 300 * 1000).toISOString();
      return true;
    }

    return false;
  }

  releaseSeatHold(tripId: string, seatNumber: number, sessionId: string) {
    const seat = this.seats.find(
      s => s.tripId === tripId && s.seatNumber === seatNumber && s.heldBySession === sessionId
    );
    if (seat && seat.status === 'reserved') {
      seat.status = 'available';
      seat.heldBySession = null;
      seat.heldUntil = null;
    }
  }

  confirmSeatBooking(tripId: string, seatNumber: number) {
    const seat = this.seats.find(s => s.tripId === tripId && s.seatNumber === seatNumber);
    if (seat) {
      seat.status = 'booked';
      seat.heldBySession = null;
      seat.heldUntil = null;
    }
  }

  // --- DRIVER OPERATIONAL TIMELINE CONSTRUCTOR ---
  getDriverTimeline(driverId: string) {
    const events: {
      type: 'assigned' | 'deallocated';
      timestamp: string;
      vehiclePlate: string;
      reason: string;
    }[] = [];

    const driverAssignments = this.assignments.filter(a => a.driverId === driverId);
    for (const asg of driverAssignments) {
      const veh = this.getVehicle(asg.vehicleId);
      const plate = veh ? veh.plate : 'MataTu Heavy';
      
      // Assignment event
      events.push({
        type: 'assigned',
        timestamp: asg.assignedAt,
        vehiclePlate: plate,
        reason: asg.notes || 'Routine pairing'
      });

      // Deallocation event if already released
      if (asg.releasedAt) {
        let reason = 'Replaced directly';
        if (asg.notes && asg.notes.includes('[Release:')) {
          reason = asg.notes.split('[Release:')[1].replace(']', '').trim();
        }
        events.push({
          type: 'deallocated',
          timestamp: asg.releasedAt,
          vehiclePlate: plate,
          reason
        });
      }
    }

    // Sort newest first & limit to 10
    return events
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 10);
  }

  // Clear helper for resetting model in session if needed
  reset() {
    this.saccos = [...initialSaccos];
    this.vehicles = [...initialVehicles];
    this.routes = [...initialRoutes];
    this.drivers = [...initialDrivers];
    this.trips = [...initialTrips];
    this.bookings = [...initialBookings];
    this.assignments = [...initialAssignments];
    this.payments = [...initialPayments];
    this.smsLogs = [];
    this.callLogs = [];
    this.ussdSessions = {};
    this.undeliverablePhones = new Set();
    this.seats = [];
  }
}

export const db = new Database();
export default db;
