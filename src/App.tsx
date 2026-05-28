/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Bus,
  MapPin,
  Users,
  Ticket,
  CreditCard,
  Send,
  Smartphone,
  MessageSquare,
  PhoneCall,
  RefreshCw,
  Plus,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  Clock,
  UserCheck,
  Compass,
  Building2,
  Phone,
  Settings,
  HelpCircle
} from 'lucide-react';

import { RevenueTrendChart, SaccoPayoutEstimation } from './components/DashboardCharts';
import { SeatMap } from './components/SeatMap';
import { DriverTimeline } from './components/DriverTimeline';
import { AnalyticsView } from './components/AnalyticsView';

// Type definitions matching backend schema
interface Sacco {
  id: string;
  name: string;
  region: string;
  contact: string;
}

interface Vehicle {
  id: string;
  saccoId: string;
  plate: string;
  capacity: number;
  status: 'active' | 'idle' | 'maintenance';
}

interface Route {
  id: string;
  saccoId: string;
  origin: string;
  destination: string;
  fare: number;
  durationMinutes: number;
}

interface Driver {
  id: string;
  saccoId: string;
  name: string;
  phone: string;
  vehicleId: string | null;
  status: 'active' | 'inactive' | 'on_trip';
}

interface Trip {
  id: string;
  vehicleId: string;
  routeId: string;
  departureTime: string;
  availableSeats: number;
  status: 'scheduled' | 'onboard' | 'dispatched' | 'completed' | 'cancelled';
  route?: Route;
  vehicle?: Vehicle;
  driver?: Driver;
}

interface Booking {
  id: string;
  tripId: string;
  commuterPhone: string;
  seatNumber: number;
  amount: number;
  paymentStatus: 'pending' | 'completed' | 'failed';
  bookingRef: string;
  createdAt: string;
  route?: Route;
  vehicle?: Vehicle;
  saccoName?: string;
}

interface SmsLog {
  id: string;
  to: string;
  message: string;
  timestamp: string;
  status: 'sent' | 'failed';
}

interface CallLog {
  id: string;
  direction: 'inbound' | 'outbound';
  phoneNumber: string;
  status: string;
  durationSeconds: number;
  timestamp: string;
  actions?: string[];
}

export default function App() {
  // Operational State
  const [saccos, setSaccos] = useState<Sacco[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [smsLogs, setSmsLogs] = useState<SmsLog[]>([]);
  const [callLogs, setCallLogs] = useState<CallLog[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  
  // Bulks / Custom payout overlays
  const [bulkPayoutChannel, setBulkPayoutChannel] = useState<'airtime' | 'mobilemoney'>('mobilemoney');
  const [isBulkPayoutConfirmOpen, setIsBulkPayoutConfirmOpen] = useState(false);
  const [selectedDriverForPayout, setSelectedDriverForPayout] = useState<any | null>(null);
  const [singlePayoutChannel, setSinglePayoutChannel] = useState<'airtime' | 'mobilemoney'>('mobilemoney');
  const [triggerAlertDriver, setTriggerAlertDriver] = useState<any | null>(null);
  const [triggerAlertMsg, setTriggerAlertMsg] = useState('CRITICAL ADVISORY: Fleet schedule has been changed. Contact dispatch.');

  // Dashboard Metrics state
  const [stats, setStats] = useState({
    saccosCount: 0,
    vehicles: { total: 0, active: 0, idle: 0, maintenance: 0 },
    routesCount: 0,
    drivers: { total: 0, active: 0, inactive: 0, onTrip: 0 },
    trips: { total: 0, scheduled: 0, dispatched: 0, completed: 0 },
    bookingsCount: 0,
    totalEarnings: 0
  });

  // UI Control Panel Tabs matching the exact user request
  const [currentUser, setCurrentUser] = useState<{ id: string; name: string; type: 'commuter' | 'driver' | 'sacco' | 'admin'; detail: any } | null>(() => {
    try {
      const stored = localStorage.getItem('matatu_session_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authRole, setAuthRole] = useState<'driver' | 'sacco' | 'admin' | null>(null);
  
  // Auth Form Fields
  const [authPhone, setAuthPhone] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authSaccoId, setAuthSaccoId] = useState('');
  const [authRegion, setAuthRegion] = useState('');
  const [authContact, setAuthContact] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');

  const [driverPayoutLoading, setDriverPayoutLoading] = useState(false);
  const [driverPayoutSuccess, setDriverPayoutSuccess] = useState('');
  const [driverPayoutError, setDriverPayoutError] = useState('');

  const handleDriverSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    if (!authName || !authPhone || !authPassword || !authSaccoId) {
      setAuthError('Please fill in all driver signup details.');
      return;
    }
    try {
      const res = await fetch('/api/auth/driver/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: authName, phone: authPhone, password: authPassword, saccoId: authSaccoId })
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Registration failed.');
      } else {
        setAuthSuccess(`Success! Driver registered. Please login now.`);
        setAuthMode('login');
        setAuthPhone(authPhone);
      }
    } catch (err: any) {
      setAuthError('Network error registering driver: ' + err.message);
    }
  };

  const handleDriverLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!authPhone || !authPassword) {
      setAuthError('Please enter your phone number and password.');
      return;
    }
    try {
      const res = await fetch('/api/auth/driver/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: authPhone, password: authPassword })
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Login failed.');
      } else {
        const user = { id: data.driver.id, name: data.driver.name, type: 'driver' as const, detail: data.driver };
        setCurrentUser(user);
        localStorage.setItem('matatu_session_user', JSON.stringify(user));
        setAuthPassword('');
        setAuthError('');
      }
    } catch (err: any) {
      setAuthError('Network error during login: ' + err.message);
    }
  };

  const handleSaccoSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    if (!authName || !authRegion || !authContact || !authPassword) {
      setAuthError('Please fill in all SACCO signup details.');
      return;
    }
    try {
      const res = await fetch('/api/auth/sacco/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: authName, region: authRegion, contact: authContact, password: authPassword })
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Registration failed.');
      } else {
        setAuthSuccess(`Success! SACCO registered successfully. Please login to continue.`);
        setAuthMode('login');
        setAuthContact(authContact);
      }
    } catch (err: any) {
      setAuthError('Network error registering SACCO: ' + err.message);
    }
  };

  const handleSaccoLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!authContact || !authPassword) {
      setAuthError('Please enter contact number and password.');
      return;
    }
    try {
      const res = await fetch('/api/auth/sacco/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact: authContact, password: authPassword })
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Login failed.');
      } else {
        const user = { id: data.sacco.id, name: data.sacco.name, type: 'sacco' as const, detail: data.sacco };
        setCurrentUser(user);
        localStorage.setItem('matatu_session_user', JSON.stringify(user));
        setAuthPassword('');
        setAuthError('');
      }
    } catch (err: any) {
      setAuthError('Network error during login: ' + err.message);
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('matatu_session_user');
    setActiveTab('overview');
  };

  const handleRequestDriverPayout = async (driverId: string, amount: number, channel: 'airtime' | 'mobilemoney') => {
    if (amount <= 0) {
      setDriverPayoutError('Payout balance cannot be zero.');
      return;
    }
    setDriverPayoutLoading(true);
    setDriverPayoutError('');
    setDriverPayoutSuccess('');
    try {
      const res = await fetch('/api/payouts/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driverId, amount, channel })
      });
      const data = await res.json();
      if (!res.ok) {
        setDriverPayoutError(data.error || 'Payout request failed.');
      } else {
        setDriverPayoutSuccess(`Payout of KES ${amount} requested successfully via ${channel === 'airtime' ? 'Airtime Transfer' : 'Mobile Money'}!`);
        await fetchData();
      }
    } catch (err: any) {
      setDriverPayoutError('Payout network error: ' + err.message);
    } finally {
      setDriverPayoutLoading(false);
    }
  };

  const [activeTab, setActiveTab] = useState<'overview' | 'saccos' | 'fleet' | 'trips' | 'bookings' | 'analytics' | 'payouts'>('overview');
  const [selectedDriverIdForTimeline, setSelectedDriverIdForTimeline] = useState<string | null>(null);
  const [selectedTripIdForSeatMap, setSelectedTripIdForSeatMap] = useState<string | null>(null);
  const [isPhoneSimulatorOpen, setIsPhoneSimulatorOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isActionPending, setIsActionPending] = useState(false);

  // Modal / Inline Edit States
  const [selectedDriverForPairing, setSelectedDriverForPairing] = useState<Driver | null>(null);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [editingVehiclePlate, setEditingVehiclePlate] = useState('');
  const [editingVehicleStatus, setEditingVehicleStatus] = useState<'active' | 'idle' | 'maintenance'>('idle');

  // Forms states
  const [newSacco, setNewSacco] = useState({ name: '', region: '', contact: '' });
  const [newVehicle, setNewVehicle] = useState({ saccoId: '', plate: '', capacity: 14, status: 'idle' as Vehicle['status'] });
  const [newRoute, setNewRoute] = useState({ saccoId: '', origin: '', destination: '', fare: 1000, durationMinutes: 180 });
  const [newDriver, setNewDriver] = useState({ saccoId: '', name: '', phone: '' });
  const [newTrip, setNewTrip] = useState({ vehicleId: '', routeId: '', departureTime: '' });
  const [newAssignment, setNewAssignment] = useState({ driverId: '', vehicleId: '', notes: '', effectiveTime: '' });

  // USSD Phone Simulator States
  const [ussdPhoneNumber, setUssdPhoneNumber] = useState('+254722500600');
  const [ussdShortcode, setUssdShortcode] = useState('*384*22#');
  const [isUssdActive, setIsUssdActive] = useState(false);
  const [ussdScreenText, setUssdScreenText] = useState('');
  const [ussdInputValue, setUssdInputValue] = useState('');
  const [cumulativeText, setCumulativeText] = useState('');
  const [ussdTelemetryLogs, setUssdTelemetryLogs] = useState<string[]>([]);

  // Manual SMS Sim Utility States
  const [manualSmsDestination, setManualSmsDestination] = useState('+254712345601');
  const [manualSmsMessage, setManualSmsMessage] = useState('FLEET ADVISORY: Road detour near Mtito Andei. Expect 20 min delays.');
  const [smsResult, setSmsResult] = useState<any>(null);

  // Voice simulator trigger states
  const [voiceTestDestination, setVoiceTestDestination] = useState('+254712345601');
  const [isCallSimulating, setIsCallSimulating] = useState(false);

  // Load stats and primary fleet data
  const fetchData = async () => {
    const safeFetch = async (url: string, fallback: any) => {
      try {
        const resp = await fetch(url);
        if (resp.ok) {
          return await resp.json();
        } else {
          console.warn(`Non-200 response from ${url}: status ${resp.status}`);
        }
      } catch (err) {
        console.warn(`Network error fetching ${url}:`, err);
      }
      return fallback;
    };

    const saccoQuery = currentUser?.type === 'sacco' && currentUser?.id ? `?saccoId=${currentUser.id}` : '';

    try {
      const statsVal = await safeFetch(`/api/dashboard/stats${saccoQuery}`, stats);
      setStats(statsVal);

      const [
        saccosVal,
        vehiclesVal,
        routesVal,
        driversVal,
        tripsVal,
        bookingsVal,
        smsVal,
        callsVal,
        assignmentsVal,
        payoutsVal
      ] = await Promise.all([
        safeFetch(`/api/saccos${saccoQuery}`, []),
        safeFetch(`/api/vehicles${saccoQuery}`, []),
        safeFetch(`/api/routes${saccoQuery}`, []),
        safeFetch(`/api/drivers${saccoQuery}`, []),
        safeFetch(`/api/trips${saccoQuery}`, []),
        safeFetch(`/api/bookings${saccoQuery}`, []),
        safeFetch(`/api/logs/sms${saccoQuery}`, []),
        safeFetch(`/api/logs/calls${saccoQuery}`, []),
        safeFetch(`/api/assignments${saccoQuery}`, []),
        safeFetch(`/api/payouts${saccoQuery}`, [])
      ]);

      setSaccos(saccosVal);
      setVehicles(vehiclesVal);
      setRoutes(routesVal);
      setDrivers(driversVal);
      setTrips(tripsVal);
      setBookings(bookingsVal);
      setSmsLogs(smsVal);
      setCallLogs(callsVal);
      setAssignments(assignmentsVal);
      setPayouts(payoutsVal);

      setIsLoading(false);
    } catch (error) {
      console.error('Failure fetching operational state payload globally:', error);
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // Auto pool logs and stats every 3 seconds to reflect live simulator state changes
    const interval = setInterval(fetchData, 3000);
    return () => clearInterval(interval);
  }, []);

  // --- ACTIONS HANDLERs ---

  const handleSendPayout = async (driverId: string, amount: number, channel: 'airtime' | 'mobilemoney') => {
    setIsActionPending(true);
    try {
      const resp = await fetch('/api/payouts/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ driverId, amount, channel })
      });
      const data = await resp.json();
      if (!resp.ok) {
        alert(data.error || 'Payout could not completed successfully');
      } else {
        await fetchData();
        setSelectedDriverForPayout(null);
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message);
    } finally {
      setIsActionPending(false);
    }
  };

  const handlePayAllSummary = async (channel: 'airtime' | 'mobilemoney') => {
    setIsActionPending(true);
    try {
      const unpaidDrivers = drivers.map(d => {
        const completedTrips = trips.filter(t => t.status === 'completed' && (t.driver?.id === d.id || (d.vehicleId && t.vehicleId === d.vehicleId)));
        let gross = 0;
        completedTrips.forEach(t => {
          const tripBookings = bookings.filter(b => b.tripId === t.id && b.paymentStatus === 'completed');
          gross += tripBookings.reduce((sum, b) => sum + b.amount, 0);
        });
        const net = gross * 0.8;
  
        const driverPayouts = payouts.filter(p => p.driverId === d.id);
        const isPaid = driverPayouts.some(p => p.status === 'Success');
        const isPending = driverPayouts.some(p => p.status === 'Pending');
        return { driver: d, net, isPaid, isPending };
      }).filter(item => item.net > 0 && !item.isPaid && !item.isPending);

      if (unpaidDrivers.length === 0) {
        alert('There are no eligible unpaid drivers to payout at this moment.');
        setIsActionPending(false);
        setIsBulkPayoutConfirmOpen(false);
        return;
      }

      let succeeded = 0;
      let failed = 0;

      for (const item of unpaidDrivers) {
        try {
          const resp = await fetch('/api/payouts/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ driverId: item.driver.id, amount: item.net, channel })
          });
          if (resp.ok) {
            succeeded++;
          } else {
            failed++;
          }
        } catch (err) {
          failed++;
        }
      }

      alert(`Pay All processed successfully. Succeeded: ${succeeded}, Failed: ${failed}`);
      await fetchData();
      setIsBulkPayoutConfirmOpen(false);
    } catch (err: any) {
      console.error(err);
      alert(err.message);
    } finally {
      setIsActionPending(false);
    }
  };

  const handleTriggerOutboundAlert = async (driverId: string, customText: string) => {
    setIsActionPending(true);
    try {
      const resp = await fetch('/api/alerts/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driverId, customText })
      });
      const data = await resp.json();
      if (resp.ok) {
        alert(`Emergency Voice Alarm dispatched successfully! Session: ${data.sessionId}`);
        setTriggerAlertDriver(null);
        await fetchData();
      } else {
        alert(data.error || 'Failed to dispatch phone alert');
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message);
    } finally {
      setIsActionPending(false);
    }
  };

  const handleSyncPayoutStatuses = async () => {
    setIsActionPending(true);
    try {
      const resp = await fetch('/api/payouts/pending-status-sync');
      if (resp.ok) {
        const updatedPayouts = await resp.json();
        setPayouts(updatedPayouts);
      }
    } catch (err) {
      console.error('Error syncing payouts:', err);
    } finally {
      setIsActionPending(false);
    }
  };

  const handleCreateSacco = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSacco.name || !newSacco.contact) return alert('Name and Contact contact information is required');
    setIsActionPending(true);
    try {
      await fetch('/api/saccos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSacco)
      });
      setNewSacco({ name: '', region: '', contact: '' });
      await fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsActionPending(false);
    }
  };

  const handleCreateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVehicle.plate || !newVehicle.saccoId) return alert('Plate number and SACCO pairing is required');
    setIsActionPending(true);
    try {
      await fetch('/api/vehicles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newVehicle)
      });
      setNewVehicle({ saccoId: '', plate: '', capacity: 14, status: 'idle' });
      await fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsActionPending(false);
    }
  };

  const handleCreateRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoute.saccoId || !newRoute.origin || !newRoute.destination) return alert('All route parameters require definitions');
    setIsActionPending(true);
    try {
      await fetch('/api/routes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newRoute)
      });
      setNewRoute({ saccoId: '', origin: '', destination: '', fare: 1000, durationMinutes: 180 });
      await fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsActionPending(false);
    }
  };

  const handleCreateDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDriver.name || !newDriver.phone || !newDriver.saccoId) return alert('Driver profiles require name, phone and SACCO pairing');
    setIsActionPending(true);
    try {
      await fetch('/api/drivers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newDriver, vehicleId: null, status: 'active' })
      });
      setNewDriver({ saccoId: '', name: '', phone: '' });
      await fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsActionPending(false);
    }
  };

  const handleCreateTripSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTrip.vehicleId || !newTrip.routeId || !newTrip.departureTime) return alert('Vehicle, Route, and Departure timestamp details are required.');
    setIsActionPending(true);
    try {
      await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTrip)
      });
      setNewTrip({ vehicleId: '', routeId: '', departureTime: '' });
      await fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsActionPending(false);
    }
  };

  const handleUpdateVehicleStatus = async (vehicleId: string, status: Vehicle['status']) => {
    setIsActionPending(true);
    try {
      const resp = await fetch(`/api/vehicles/${vehicleId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      if (resp.ok) {
        setEditingVehicleId(null);
        await fetchData();
      }
    } catch (err) {
      console.error('Update vehicle status error:', err);
    } finally {
      setIsActionPending(false);
    }
  };

  const handlePairDriver = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const driverId = newAssignment.driverId;
    const vehicleId = newAssignment.vehicleId;
    
    if (!driverId || !vehicleId) return alert('Choose an available Driver and idle Vehicle.');
    setIsActionPending(true);
    try {
      const notes = newAssignment.notes || 'Standard Route Duty Assignment';
      
      const resp = await fetch(`/api/drivers/${driverId}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleId,
          effectiveDateTime: newAssignment.effectiveTime || new Date().toISOString(),
          notes
        })
      });
      if (!resp.ok) {
        const errData = await resp.json();
        alert(errData.error || 'Pairing task error');
      } else {
        setNewAssignment({ driverId: '', vehicleId: '', notes: '', effectiveTime: '' });
        setIsAssignModalOpen(false);
        setSelectedDriverForPairing(null);
        await fetchData();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsActionPending(false);
    }
  };

  const handleDeallocateDriver = async (driverId: string) => {
    const reason = prompt('Enter vehicle release and deallocation reason:');
    if (reason === null) return;
    setIsActionPending(true);
    try {
      const resp = await fetch(`/api/drivers/${driverId}/deallocate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason,
          reportByTime: new Date(Date.now() + 60 * 60 * 1000).toLocaleString()
        })
      });
      if (resp.ok) {
        await fetchData();
      } else {
        const err = await resp.json();
        alert(err.error || 'Deallocation error');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsActionPending(false);
    }
  };

  const handleDispatchTrip = async (tripId: string) => {
    if (!confirm('This locks passenger manifests and dispatches automated SMS alerts to the assigned driver and travelers. Dispatch now?')) return;
    setIsActionPending(true);
    try {
      const resp = await fetch(`/api/trips/${tripId}/dispatch`, { method: 'POST' });
      const data = await resp.json();
      console.log('Dispatch result:', data);
      await fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsActionPending(false);
    }
  };

  const handleTriggerManualSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualSmsDestination || !manualSmsMessage) return;
    setIsActionPending(true);
    try {
      const resp = await fetch('/api/sim/sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: manualSmsDestination,
          message: manualSmsMessage,
          from: 'AT_GATEWAY'
        })
      });
      const data = await resp.json();
      setSmsResult(data?.[0] || data);
      await fetchData();
      setTimeout(() => setSmsResult(null), 10000);
    } catch (err) {
      console.error('Manual SMS error:', err);
    } finally {
      setIsActionPending(false);
    }
  };

  const handleTriggerSimulateCall = async () => {
    if (!voiceTestDestination) return;
    setIsCallSimulating(true);
    try {
      await fetch('/api/sim/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: voiceTestDestination })
      });
      await fetchData();
      setTimeout(() => {
        setIsCallSimulating(false);
      }, 5000);
    } catch (err) {
      console.error(err);
      setIsCallSimulating(false);
    }
  };

  const handleResetDatabase = async () => {
    if (!confirm('Re-seed all SACCOs, vehicles, and live bookings back to initial parameters?')) return;
    try {
      await fetch('/api/sim/reset', { method: 'POST' });
      await fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  // --- USSD PHONE SIMULATION LOOPS ---

  const handleDialUssd = async () => {
    if (ussdShortcode !== '*384*22#') {
      alert('Simulated SACCO channel binds solely to *384*22# in this hackathon pipeline config.');
      return;
    }
    setIsUssdActive(true);
    setUssdScreenText('Initializing interactive session card...');
    setCumulativeText('');
    setUssdTelemetryLogs([`[USSD AT GATEWAY REQUEST ID ${Math.floor(Math.random()*10000)}] dial code: ${ussdShortcode} starting session...`]);

    try {
      const response = await fetch('/api/ussd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: `ussd_session_${Date.now()}`,
          serviceCode: ussdShortcode,
          phoneNumber: ussdPhoneNumber,
          text: '' // Seed empty on dials
        })
      });
      const dataText = await response.text();
      setUssdScreenText(dataText);
      setUssdTelemetryLogs(prev => [...prev, `[SERVER GATEWAY XML REQ] response stream: "${dataText}"`]);
    } catch (err: any) {
      setUssdScreenText('END Service error connecting to USSD gateway: ' + err.message);
    }
  };

  const handleSendUssdInput = async () => {
    if (!ussdInputValue.trim()) return;
    const currentInput = ussdInputValue.trim();
    const nextCumulative = cumulativeText === '' ? currentInput : `${cumulativeText}*${currentInput}`;
    
    setUssdTelemetryLogs(prev => [...prev, `[SUBMIT VALUE: "${currentInput}"] Cumulative stream: "${nextCumulative}"`]);
    setUssdScreenText('Processing server payload...');
    setCumulativeText(nextCumulative);
    setUssdInputValue('');

    try {
      const response = await fetch('/api/ussd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: `ussd_session_active`,
          serviceCode: ussdShortcode,
          phoneNumber: ussdPhoneNumber,
          text: nextCumulative
        })
      });
      const dataText = await response.text();
      setUssdScreenText(dataText);
      setUssdTelemetryLogs(prev => [...prev, `[SERVER GATEWAY XML REQ] response stream: "${dataText}"`]);
      await fetchData(); // Fetch latest stats as USSD action might trigger tickets creation!
    } catch (err: any) {
      setUssdScreenText('END Service pipeline failure: ' + err.message);
    }
  };

  const handleEndUssdSession = () => {
    setIsUssdActive(false);
    setUssdScreenText('');
    setCumulativeText('');
    setUssdInputValue('');
    setUssdTelemetryLogs(prev => [...prev, '[SESSION DISCONNECTED] closed by consumer.']);
  };

  // Extract clean text from USSD Gateway format (CON / END prefix mapping)
  const isCon = ussdScreenText.startsWith('CON ');
  const isEnd = ussdScreenText.startsWith('END ');
  const cleanScreenText = ussdScreenText
    .replace(/^CON\s*/, '')
    .replace(/^END\s*/, '');

  // --- DRIVERS PAYOUT CALCULATIONS ---
  const computedDriversSettlement = drivers.map(d => {
    const dTrips = trips.filter(t => t.status === 'completed' && (t.driver?.id === d.id || (d.vehicleId && t.vehicleId === d.vehicleId)));
    
    let grossValue = 0;
    dTrips.forEach(t => {
      const tripBookings = bookings.filter(b => b.tripId === t.id && b.paymentStatus === 'completed');
      grossValue += tripBookings.reduce((sum, b) => sum + b.amount, 0);
    });

    const commissionValue = grossValue * 0.20;
    const netValue = grossValue * 0.80;

    const driverPayouts = payouts.filter(p => p.driverId === d.id);
    const isPaid = driverPayouts.some(p => p.status === 'Success');
    const isPending = driverPayouts.some(p => p.status === 'Pending');
    const latestPayout = driverPayouts.length > 0 ? driverPayouts[driverPayouts.length - 1] : null;

    return {
      driver: d,
      tripsCompleted: dTrips.length,
      gross: grossValue,
      commission: commissionValue,
      net: netValue,
      isPaid,
      isPending,
      latestPayout
    };
  });

  // --- LOGIN & SIGNUP PORTAL HUB ---
  const renderPortalHub = () => {
    return (
      <main className="flex-1 max-w-lg w-full mx-auto px-6 py-12 flex flex-col justify-center items-center gap-8 z-10">
        <div className="text-center space-y-2">
          <span className="p-3 bg-amber-50 text-amber-600 rounded-2xl border border-amber-200 shadow-md inline-flex mx-auto mb-2">
            <Bus className="h-6 w-6" />
          </span>
          <h2 className="text-3xl font-extrabold font-display text-slate-900 tracking-tight">
            Transit Hub Dispatch & Payouts
          </h2>
          <p className="text-sm text-slate-500 max-w-md">
            The premium regional transit ledger for vehicle assignments, commuter bookings, and payout settlements.
          </p>
        </div>

        {authRole === null ? (
          <div className="w-full space-y-4">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest text-center mb-1">Select Your Platform Role</p>
            
            <button
              onClick={() => {
                const guest = { id: 'commuter', name: 'Commuter Traveler', type: 'commuter' as const, detail: null };
                setCurrentUser(guest);
                localStorage.setItem('matatu_session_user', JSON.stringify(guest));
              }}
              className="w-full text-left bg-white border border-slate-200 hover:border-blue-550 hover:border-blue-500/60 p-5 rounded-2xl transition duration-150 cursor-pointer group shadow-sm hover:shadow-md hover:-translate-y-0.5"
            >
              <div className="flex items-start gap-4">
                <div className="p-3 bg-blue-50 text-blue-600 rounded-xl border border-blue-100 group-hover:bg-blue-100 group-hover:text-blue-700">
                  <Ticket className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">Commuter Booking Hub</span>
                    <span className="text-[10px] bg-blue-50 text-blue-600 font-mono font-medium px-2 py-0.5 rounded-full border border-blue-100">Guest Mode</span>
                  </div>
                  <p className="text-xs text-slate-500">View live route timetables, map seats dynamically, and book tickets instantly.</p>
                </div>
              </div>
            </button>

            <button
              onClick={() => {
                setAuthRole('sacco');
                setAuthMode('login');
                setAuthError('');
                setAuthSuccess('');
              }}
              className="w-full text-left bg-white border border-slate-200 hover:border-amber-500/60 p-5 rounded-2xl transition duration-150 cursor-pointer group shadow-sm hover:shadow-md hover:-translate-y-0.5"
            >
              <div className="flex items-start gap-4">
                <div className="p-3 bg-amber-50 text-amber-600 rounded-xl border border-amber-100 group-hover:bg-amber-100 group-hover:text-amber-700">
                  <Building2 className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">SACCO Admin Console</span>
                    <span className="text-[10px] bg-amber-50 text-amber-600 font-mono font-medium px-2 py-0.5 rounded-full border border-amber-100 font-bold">Manage Fleet</span>
                  </div>
                  <p className="text-xs text-slate-500">Register SACCO, manage assigned vehicles, dispatch route trips, and pay drivers.</p>
                </div>
              </div>
            </button>

            <button
              onClick={() => {
                setAuthRole('driver');
                setAuthMode('login');
                setAuthError('');
                setAuthSuccess('');
              }}
              className="w-full text-left bg-white border border-slate-200 hover:border-emerald-500/60 p-5 rounded-2xl transition duration-150 cursor-pointer group shadow-sm hover:shadow-md hover:-translate-y-0.5"
            >
              <div className="flex items-start gap-4">
                <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-100 group-hover:bg-emerald-100 group-hover:text-emerald-700">
                  <Users className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">Driver Shift Portal</span>
                    <span className="text-[10px] bg-emerald-50 text-emerald-600 font-mono font-medium px-2 py-0.5 rounded-full border border-emerald-100 font-bold">Shift Logins</span>
                  </div>
                  <p className="text-xs text-slate-500">Select which SACCO to join, toggle active shift status, view passenger lists, and withdraw payouts.</p>
                </div>
              </div>
            </button>

            <button
              onClick={() => {
                const adminUser = { id: 'admin', name: 'Fleet Controller', type: 'admin' as const, detail: null };
                setCurrentUser(adminUser);
                localStorage.setItem('matatu_session_user', JSON.stringify(adminUser));
              }}
              className="w-full text-center bg-slate-100 border border-slate-200 hover:bg-slate-200/60 p-3 rounded-xl transition duration-150 cursor-pointer text-xs font-semibold text-slate-600"
            >
              Bypass and Access All-SACCO Admin Panel & Systems
            </button>
          </div>
        ) : (
          <div className="w-full bg-white border border-slate-200 rounded-3xl p-6 shadow-xl relative overflow-hidden text-slate-900">
            <div className="flex items-center justify-between mb-5 border-b border-slate-100 pb-3">
              <button
                onClick={() => setAuthRole(null)}
                className="text-xs text-slate-500 hover:text-slate-900 transition duration-150 flex items-center gap-1 cursor-pointer font-medium"
              >
                &larr; Back to Roles
              </button>
              <span className="text-xs font-bold uppercase tracking-wider text-amber-600 font-mono">
                {authRole === 'driver' ? 'Driver Account' : 'SACCO Profile'}
              </span>
            </div>

            <h3 className="text-xl font-bold text-slate-900 mb-4 font-display">
              {authMode === 'login' ? 'Welcome Back!' : 'Create New Account'}
            </h3>

            {authError && (
              <div className="mb-4 p-3.5 bg-rose-50 text-rose-700 border border-rose-200 text-xs rounded-xl flex items-center gap-2 font-medium">
                <AlertTriangle className="h-4 w-4 text-rose-600 flex-shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {authSuccess && (
              <div className="mb-4 p-3.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs rounded-xl flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 flex-shrink-0" />
                <span>{authSuccess}</span>
              </div>
            )}

            {authRole === 'driver' ? (
              authMode === 'login' ? (
                <form onSubmit={handleDriverLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-500 font-semibold font-mono">Driver Phone Number</label>
                    <input
                      type="text"
                      placeholder="e.g. +254712345601"
                      value={authPhone}
                      onChange={(e) => setAuthPhone(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:ring-amber-550 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500/20"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-500 font-semibold font-mono">Password/PIN</label>
                    <input
                      type="password"
                      placeholder="••••••"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:ring-amber-550 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500/20"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 bg-amber-500 hover:bg-amber-600 active:bg-amber-700 rounded-xl text-white font-bold text-sm tracking-wide shadow-md shadow-amber-500/10 cursor-pointer mt-2 transition duration-150"
                  >
                    Authenticate Driver Shift
                  </button>
                </form>
              ) : (
                <form onSubmit={handleDriverSignup} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-500 font-semibold font-mono">Your Full Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Samuel Ndung'u"
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:ring-amber-550 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-500 font-semibold font-mono">Phone Number (Payout target)</label>
                    <input
                      type="text"
                      placeholder="e.g. +254712345608"
                      value={authPhone}
                      onChange={(e) => setAuthPhone(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:ring-amber-550 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-500 font-semibold font-mono">Password PIN</label>
                    <input
                      type="password"
                      placeholder="Set access password"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:ring-amber-550 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-500 font-semibold font-mono">Select SACCO Affiliation</label>
                    <select
                      value={authSaccoId}
                      onChange={(e) => setAuthSaccoId(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:ring-amber-550 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                    >
                      <option value="" className="bg-white text-slate-900">-- Choose SACCO association --</option>
                      {saccos.map((s) => (
                        <option key={s.id} value={s.id} className="bg-white text-slate-900">{s.name} ({s.region})</option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 active:bg-emerald-700 rounded-xl text-white font-bold text-sm tracking-wide shadow-md shadow-emerald-500/10 cursor-pointer mt-2 transition duration-150"
                  >
                    Register Driver Profile
                  </button>
                </form>
              )
            ) : (
              authMode === 'login' ? (
                <form onSubmit={handleSaccoLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-500 font-semibold font-mono">SACCO Contact Phone</label>
                    <input
                      type="text"
                      placeholder="e.g. +254711000101"
                      value={authContact}
                      onChange={(e) => setAuthContact(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:ring-amber-550 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-500 font-semibold font-mono">Password</label>
                    <input
                      type="password"
                      placeholder="••••••"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:ring-amber-550 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 bg-amber-500 hover:bg-amber-600 active:bg-amber-700 rounded-xl text-white font-bold text-sm tracking-wide shadow-md shadow-amber-500/10 cursor-pointer mt-2 transition duration-150"
                  >
                    Authenticate SACCO Staff
                  </button>
                </form>
              ) : (
                <form onSubmit={handleSaccoSignup} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-500 font-semibold font-mono">SACCO Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Super Metro Sacco"
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:ring-amber-550 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-500 font-semibold font-mono">Headquarters Region</label>
                    <input
                      type="text"
                      placeholder="e.g. Nairobi-Central"
                      value={authRegion}
                      onChange={(e) => setAuthRegion(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:ring-amber-550 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-500 font-semibold font-mono">Primary Contact Phone</label>
                    <input
                      type="text"
                      placeholder="e.g. +2547XXXXXXXX"
                      value={authContact}
                      onChange={(e) => setAuthContact(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:ring-amber-550 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-500 font-semibold font-mono">Manager Password</label>
                    <input
                      type="password"
                      placeholder="Set access password"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-amber-500 focus:ring-amber-550 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 active:bg-emerald-700 rounded-xl text-white font-bold text-sm tracking-wide shadow-md shadow-emerald-500/10 cursor-pointer mt-2 transition duration-150"
                  >
                    Register SACCO Profile
                  </button>
                </form>
              )
            )}

            <div className="mt-6 pt-4 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}
                className="text-xs text-amber-600 hover:text-amber-700 transition duration-150 underline cursor-pointer font-semibold"
              >
                {authMode === 'login' ? "Don't have a profile? Register profile now" : "Already have a profile? Login here"}
              </button>
            </div>
          </div>
        )}
      </main>
    );
  };

  // --- DRIVER PERSONAL DASHBOARD ---
  const renderDriverPortal = () => {
    const dId = currentUser?.id;
    const dbDriver = drivers.find(drv => drv.id === dId);
    
    const settlement = computedDriversSettlement.find(cs => cs.driver.id === dId) || {
      driver: dbDriver,
      tripsCompleted: 0,
      gross: 0,
      commission: 0,
      net: 0,
      isPaid: false,
      isPending: false,
      latestPayout: null
    };

    const dTrips = trips.filter(t => t.vehicleId && t.vehicleId === dbDriver?.vehicleId);
    const assignedVehicle = vehicles.find(v => v.id === dbDriver?.vehicleId);

    return (
      <div className="space-y-6">
        {/* Welcome Block */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950/25 border border-white/10 rounded-3xl p-6 relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-xl">
          <div className="space-y-1">
            <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full px-2.5 py-0.5 font-bold uppercase tracking-wider block w-fit font-mono">Active Shift Duty</span>
            <h3 className="text-2xl font-bold text-white font-display mt-1">Jambo, {currentUser?.name}!</h3>
            <p className="text-xs text-slate-400">Manage route schedules, check commuter bookings, and claim immediate B2C payout disbursements.</p>
          </div>

          <div className="flex items-center gap-4">
            <div className="space-y-0.5 text-right font-mono">
              <span className="text-[10px] text-slate-455 block uppercase font-bold">Shift Status</span>
              <span className={`text-xs font-black ${dbDriver?.status === 'active' || dbDriver?.status === 'on_trip' ? 'text-emerald-400' : 'text-slate-400'}`}>
                {dbDriver?.status === 'on_trip' ? 'On Live Trip 🚘' : dbDriver?.status === 'active' ? 'On Shift (Idle) ⏰' : 'Off Shift 💤'}
              </span>
            </div>
            
            <button
              onClick={async () => {
                const newStatus = dbDriver?.status === 'inactive' ? 'active' : 'inactive';
                try {
                  await fetch(`/api/assignments`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ 
                      driverId: dbDriver?.id, 
                      vehicleId: dbDriver?.vehicleId, 
                      notes: `Status toggle to ${newStatus}` 
                    })
                  });
                  await fetchData();
                } catch {}
              }}
              className="px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/15 rounded-xl text-xs font-bold text-white transition duration-150 cursor-pointer"
            >
              Toggle Shift Status
            </button>
          </div>
        </div>

        {/* DRIVER STATS CARD GROUP */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-950/60 border border-white/10 p-5 rounded-2xl">
            <span className="text-[10px] font-bold text-slate-455 uppercase tracking-widest block mb-1 font-mono">Trips Completed</span>
            <span className="text-3xl font-black text-white">{settlement.tripsCompleted}</span>
            <span className="text-[10px] text-slate-500 block mt-1">MataTu routing confirmed</span>
          </div>
          <div className="bg-slate-950/60 border border-white/10 p-5 rounded-2xl">
            <span className="text-[10px] font-bold text-slate-455 uppercase tracking-widest block mb-1 font-mono">Gross Bookings</span>
            <span className="text-3xl font-black text-amber-500">KES {settlement.gross}</span>
            <span className="text-[10px] text-slate-500 block mt-1">Total revenue collected</span>
          </div>
          <div className="bg-slate-950/60 border border-white/10 p-5 rounded-2xl">
            <span className="text-[10px] font-bold text-slate-455 uppercase tracking-widest block mb-1 font-mono">Commission Subtracted</span>
            <span className="text-3xl font-black text-rose-450">KES {settlement.commission}</span>
            <span className="text-[10px] text-rose-500 block mt-1">Sacco service charge (20%)</span>
          </div>
          <div className="bg-gradient-to-br from-slate-950 to-emerald-950/20 border border-emerald-500/20 p-5 rounded-2xl shadow-xl shadow-emerald-500/5">
            <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest block mb-1 font-mono">Claimable Balance (80%)</span>
            <span className="text-3xl font-black text-emerald-400 font-display">KES {settlement.net}</span>
            <span className="text-[10px] text-emerald-500/60 block mt-1">Claimable instantly via B2C</span>
          </div>
        </div>

        {/* ASSIGNED VEHICLE & WALLET/PAYOUT DISBURSEMENT */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-slate-950/50 border border-white/10 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h4 className="text-sm font-extrabold text-white tracking-wide flex items-center gap-1.5 uppercase font-mono">
                <Bus className="h-4 w-4 text-amber-500" />
                Shift Configured Vehicle
              </h4>
              <span className="text-[10px] text-slate-455 font-mono">System Pairing</span>
            </div>

            {assignedVehicle ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 text-xs">Licence Plate Number:</span>
                  <span className="text-sm font-extrabold text-white bg-slate-900 border border-white/15 rounded-lg px-2.5 py-1 font-mono">{assignedVehicle.plate}</span>
                </div>
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-slate-400">Van/Bus Size:</span>
                  <span className="text-slate-200">{assignedVehicle.capacity} seater vehicle</span>
                </div>
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-slate-400">Service Status:</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold capitalize ${
                    assignedVehicle.status === 'active' ? 'bg-emerald-500/10 text-emerald-400' :
                    assignedVehicle.status === 'maintenance' ? 'bg-amber-500/10 text-amber-400' : 'bg-slate-500/10 text-slate-400'
                  }`}>
                    {assignedVehicle.status}
                  </span>
                </div>
              </div>
            ) : (
              <div className="text-center py-7 space-y-2">
                <AlertTriangle className="h-8 w-8 text-amber-500/60 mx-auto" />
                <p className="text-xs text-slate-455 max-w-xs mx-auto font-sans">Currently no active vehicle linked with your driver card number. Pairings are managed by Sacco staff.</p>
              </div>
            )}
          </div>

          <div className="bg-slate-950/50 border border-white/10 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h4 className="text-sm font-extrabold text-white tracking-wide flex items-center gap-1.5 uppercase font-mono">
                <CreditCard className="h-4 w-4 text-emerald-400" />
                Liquid Cashout Terminal
              </h4>
              <span className="text-[9px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 px-1.5 py-0.5 rounded font-mono font-bold">Transfer Service</span>
            </div>

            <p className="text-xs text-slate-400 font-sans">
              Enter withdrawal target option. Withdrawals are dispatched immediately to your select channel.
            </p>

            {driverPayoutSuccess && (
              <div className="p-3 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs rounded-xl flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                <span>{driverPayoutSuccess}</span>
              </div>
            )}

            {driverPayoutError && (
              <div className="p-3 bg-rose-500/10 text-rose-450 border border-rose-500/10 text-xs rounded-xl flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" />
                <span>{driverPayoutError}</span>
              </div>
            )}

            <div className="space-y-3 pt-2">
              <div className="flex gap-2">
                <button
                  onClick={() => setSinglePayoutChannel('mobilemoney')}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl border transition duration-150 cursor-pointer ${
                    singlePayoutChannel === 'mobilemoney'
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-bold'
                      : 'bg-white/5 text-slate-455 border-white/10'
                  }`}
                >
                  📥 B2C Mobile Money
                </button>
                <button
                  onClick={() => setSinglePayoutChannel('airtime')}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl border transition duration-150 cursor-pointer ${
                    singlePayoutChannel === 'airtime'
                      ? 'bg-amber-500/10 text-amber-500 border-amber-500/30 font-bold'
                      : 'bg-white/5 text-slate-455 border-white/10'
                  }`}
                >
                  📲 Airtime Disbursement
                </button>
              </div>

              <button
                disabled={driverPayoutLoading || settlement.net <= 0}
                onClick={() => handleRequestDriverPayout(dId!, settlement.net, singlePayoutChannel)}
                className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-500 disabled:from-slate-800 disabled:to-slate-800 text-black disabled:text-slate-500 font-extrabold text-sm rounded-xl tracking-wide shadow-md transition duration-150 cursor-pointer flex items-center justify-center gap-1.5"
              >
                {driverPayoutLoading ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Executing B2C API Transfer...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Withdraw KES {settlement.net} Instantly
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* TRIP SCHEDULES FOR MY VEHICLE */}
        <div className="bg-slate-950/50 border border-white/10 rounded-2xl p-6">
          <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-4 font-mono flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-blue-400" />
            My Commuter Trips Roster
          </h4>

          {dTrips.length === 0 ? (
            <p className="text-xs text-slate-455 font-mono py-4 text-center">No scheduled routing trips paired with your current vehicle plate.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs font-mono">
                <thead>
                  <tr className="border-b border-white/10 text-slate-455 uppercase tracking-widest text-[9px]">
                    <th className="py-2.5">Trip ID</th>
                    <th className="py-2.5">Route Direction</th>
                    <th className="py-2.5">Scheduled Departure</th>
                    <th className="py-2.5">Occupancy</th>
                    <th className="py-2.5">Trip Status</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {dTrips.map(t => {
                    const route = routes.find(r => r.id === t.routeId);
                    const tBookings = bookings.filter(b => b.tripId === t.id && b.paymentStatus === 'completed');
                    return (
                      <tr key={t.id} className="hover:bg-white/5 transition duration-100">
                        <td className="py-3 text-slate-200">{t.id}</td>
                        <td className="py-3 font-semibold text-white">{route ? `${route.origin} &arr; ${route.destination}` : 'Unknown Route'}</td>
                        <td className="py-3 text-slate-400">{new Date(t.departureTime).toLocaleString()}</td>
                        <td className="py-3 text-slate-350">{tBookings.length} booking slots / {assignedVehicle?.capacity}</td>
                        <td className="py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                            t.status === 'completed' ? 'bg-emerald-500/10 text-emerald-400' :
                            t.status === 'dispatched' ? 'bg-slate-800 text-emerald-400 border border-emerald-500/25 animate-pulse' :
                            t.status === 'scheduled' ? 'bg-blue-500/10 text-blue-400' : 'bg-rose-500/10 text-rose-450'
                          }`}>
                            {t.status}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          {t.status === 'scheduled' && (
                            <button
                              onClick={async () => {
                                try {
                                  await fetch(`/api/trips/${t.id}/dispatch`, { method: 'POST' });
                                  await fetchData();
                                } catch {}
                              }}
                              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-black font-extrabold rounded cursor-pointer"
                            >
                              Dispatch Departure
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* CAREER TIMELINE EVENTS */}
        <div className="bg-slate-950/50 border border-white/10 rounded-2xl p-6">
          <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-4 font-mono flex items-center gap-1.5">
            <UserCheck className="h-4 w-4 text-emerald-400" />
            My Career & Assignment Events Logs
          </h4>

          <DriverTimeline driverId={dId!} />
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-200 flex flex-col font-sans selection:bg-white/20 selection:text-white antialiased relative overflow-hidden">
      {/* Background Mesh Gradients */}
      <div className="absolute top-[-20%] left-[-15%] w-[600px] h-[600px] bg-blue-600/15 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-[-20%] right-[-15%] w-[500px] h-[500px] bg-orange-500/10 rounded-full blur-[100px] pointer-events-none"></div>

      {/* --- HEADER --- */}
      <header className="bg-white/5 backdrop-blur-xl border-b border-white/10 px-6 py-4 sticky top-0 z-40 shadow-lg" id="app-header-dynamic">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="p-2 bg-gradient-to-br from-amber-500 to-orange-600 text-black rounded-lg shadow-lg shadow-amber-500/15">
                <Bus className="h-5 w-5" />
              </span>
              <h1 className="text-xl font-bold font-display text-white tracking-tight bg-gradient-to-r from-white to-slate-450 bg-clip-text text-transparent">
                Transit Hub
              </h1>
            </div>
            {currentUser ? (
              <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-slate-300">
                <span>Logged in as:</span>
                <span className="px-2 py-0.5 bg-white/10 text-white rounded-md font-extrabold uppercase font-mono tracking-wide">
                  {currentUser.name}
                </span>
                <span className="px-2 py-0.5 bg-amber-500/15 text-amber-500 border border-amber-500/30 rounded-md font-mono text-[10px] font-black uppercase">
                  {currentUser.type} Account
                </span>
                {currentUser.type === 'driver' && (
                  <span className="text-emerald-450 font-semibold font-mono text-[11px]">
                    ({saccos.find(s => s.id === currentUser.detail?.saccoId)?.name || 'Affiliated SACCO'})
                  </span>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400 mt-1 font-sans">
                Dynamic SACCO routing dispatch, fleet assignments, payments ledgers, and centralized transit management.
              </p>
            )}
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
            <div className="text-xs font-mono text-slate-350 bg-white/5 px-3 py-1.5 rounded-lg border border-white/10 flex items-center gap-1.5 backdrop-blur-sm">
              <Clock className="h-3 w-3" />
              <span>UTC: 2026-05-28 12:44</span>
            </div>
            {currentUser && (
              <button
                id="signout-header-btn"
                onClick={handleLogout}
                className="px-3.5 py-1.5 text-xs text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-lg font-bold transition duration-150 flex items-center gap-1 shadow-sm cursor-pointer"
              >
                Sign Out
              </button>
            )}
          </div>
        </div>
      </header>

      {/* --- CORE SPLIT-PANEL --- */}
      {!currentUser ? (
        renderPortalHub()
      ) : currentUser.type === 'driver' ? (
        <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 z-10 animate-fade-in" id="driver-portal-layout">
          <section className="lg:col-span-12 flex flex-col gap-6">
            {renderDriverPortal()}
          </section>
        </main>
      ) : (
        <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 z-10 animate-fade-in">
        
        {/* --- LEFT HAND SIDE: FLEET OPERATOR CONSOLE (Dynamic Width) --- */}
        <section className="lg:col-span-12 flex flex-col gap-6">
          
          {/* LIVE METRIC CARDS */}
          {isLoading ? (
            <div className="bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 p-8 text-center animate-pulse">
              <RefreshCw className="h-6 w-6 animate-spin mx-auto text-slate-450 mb-2" />
              <p className="text-sm text-slate-400 font-mono">Loading telemetry aggregates...</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white/5 border border-white/10 backdrop-blur-md p-5 rounded-2xl flex flex-col justify-between" id="metric-revenue">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider font-display">Revenue (Live)</span>
                  <span className="p-1 px-2 text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-md">M-Pesa</span>
                </div>
                <div className="mt-3">
                  <span className="text-2xl font-bold font-mono tracking-tight text-white">KES {stats.totalEarnings}</span>
                  <div className="flex items-center gap-1 text-[10px] text-slate-450 mt-1.5">
                    <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    <span className="text-slate-400">Instant checkout sync</span>
                  </div>
                </div>
              </div>

              <div className="bg-white/5 border border-white/10 backdrop-blur-md p-5 rounded-2xl flex flex-col justify-between" id="metric-vehicles">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider font-display">Fleet Status</span>
                  <span className="text-xs font-semibold text-slate-300">{stats.vehicles.total} Buses</span>
                </div>
                <div className="mt-3">
                  <span className="text-2xl font-bold font-mono text-white">{stats.vehicles.active} Active</span>
                  <div className="flex items-center gap-1.5 mt-2">
                    <span className="text-[9px] bg-sky-500/10 text-sky-400 px-1.5 py-0.5 rounded border border-sky-500/20 font-mono">{stats.vehicles.idle} Idle</span>
                    <span className="text-[9px] bg-amber-500/10 text-amber-400 px-1.5 py-0.5 rounded border border-amber-500/20 font-mono">{stats.vehicles.maintenance} Repair</span>
                  </div>
                </div>
              </div>

              <div className="bg-white/5 border border-white/10 backdrop-blur-md p-5 rounded-2xl flex flex-col justify-between" id="metric-trips">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider font-display">Active Trips</span>
                  <span className="p-1 px-1.5 text-[9px] bg-blue-500/20 text-blue-300 border border-blue-500/30 rounded font-mono">Live</span>
                </div>
                <div className="mt-3">
                  <span className="text-2xl font-bold font-mono text-white">{stats.trips.scheduled + stats.trips.dispatched} Trips</span>
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-2">
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                    <span>{stats.trips.dispatched} dispatched routes</span>
                  </div>
                </div>
              </div>

              <div className="bg-white/5 border border-white/10 backdrop-blur-md p-5 rounded-2xl flex flex-col justify-between" id="metric-drivers">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider font-display">Duty Drivers</span>
                  <span className="text-xs font-semibold text-slate-300">{stats.drivers.total} Reg</span>
                </div>
                <div className="mt-3">
                  <span className="text-2xl font-bold font-mono text-white">{stats.drivers.active + stats.drivers.onTrip} Assigned</span>
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-2">
                    <span className="text-emerald-400 font-semibold">{stats.drivers.onTrip} on highway</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* DASHBOARD NAVIGATION TABS */}
          <div className="bg-white/5 border border-white/15 rounded-2xl backdrop-blur-md shadow-lg overflow-hidden">
            <div className="flex border-b border-white/10 bg-white/5 p-2 gap-1.5 overflow-x-auto">
              {(['overview', 'saccos', 'fleet', 'trips', 'bookings', 'payouts', 'analytics'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-4 py-2 text-xs font-medium font-display rounded-lg transition duration-150 capitalize cursor-pointer whitespace-nowrap ${
                    activeTab === tab
                      ? 'bg-white/10 text-white shadow-sm border border-white/10 font-bold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                  id={`tab-${tab}`}
                >
                  {tab === 'fleet' ? 'Fleet & Pairings' : tab === 'saccos' ? 'SACCO profiles & routes' : tab === 'analytics' ? 'SACCO Insights & Analytics' : tab === 'payouts' ? 'Driver Payouts' : tab}
                </button>
              ))}
            </div>

            <div className="p-6">
              {/* --- TAB 1: OVERVIEW & GENERAL WORKFLOWS --- */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <div className="bg-gradient-to-br from-blue-500/10 to-purple-500/10 border border-white/5 p-4 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 backdrop-blur-sm">
                    <div className="space-y-1 text-left">
                      <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                        <Compass className="h-4 w-4 text-blue-300" />
                        Transit Hub Management Console
                      </h3>
                      <p className="text-xs text-slate-400">
                        Oversee regional route coordinates, active duty fleet pairings, and manage automated driver manifest announcements.
                      </p>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Live Fleet Schedules</h3>
                    <div className="overflow-x-auto border border-white/10 rounded-xl bg-white/5">
                      <table className="min-w-full divide-y divide-white/10 text-left text-xs text-slate-300">
                        <thead className="bg-white/5 text-slate-300 uppercase tracking-wider font-semibold font-display">
                          <tr>
                            <th className="p-3">Route Coordinates</th>
                            <th className="p-3">Matched Bus</th>
                            <th className="p-3">Departure Time</th>
                            <th className="p-3">Capacity / Rem Seats</th>
                            <th className="p-3">Carrier / Sacco</th>
                            <th className="p-3">Dispatch Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 font-medium">
                          {trips.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="p-4 text-center text-slate-400 font-mono">No active vehicle schedules found</td>
                            </tr>
                          ) : (
                            trips.map((t) => (
                              <tr key={t.id} className="hover:bg-white/5 transition">
                                <td className="p-3 text-white">
                                  {t.route ? `${t.route.origin} → ${t.route.destination}` : 'Unknown Route'}
                                </td>
                                <td className="p-3 font-mono text-slate-300">
                                  {t.vehicle ? t.vehicle.plate : 'TBD'}
                                </td>
                                <td className="p-3">
                                  {new Date(t.departureTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </td>
                                <td className="p-3 font-mono">
                                  {t.vehicle ? `${t.vehicle.capacity} Seats / ` : ''}
                                  <span className={`font-bold ${t.availableSeats > 0 ? 'text-emerald-400' : 'text-rose-450'}`}>
                                    {t.availableSeats} Left
                                  </span>
                                </td>
                                <td className="p-3 text-slate-400">
                                  {t.route ? saccos.find(s => s.id === t.route?.saccoId)?.name : 'Unknown Sacco'}
                                </td>
                                <td className="p-3">
                                  <span className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[10px] font-bold uppercase font-mono border ${
                                    t.status === 'dispatched'
                                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20'
                                      : 'bg-amber-500/15 text-amber-400 border-amber-500/20'
                                  }`}>
                                    <span className={`h-1.5 w-1.5 rounded-full ${t.status === 'dispatched' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                                    {t.status}
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* --- TAB 2: SACCO MANAGEMENT AND NEW TRAVEL ROUTES --- */}
              {activeTab === 'saccos' && (
                <div className="space-y-6">
                  {/* SACCO CARDS LIST */}
                  <div>
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Registered Bus Saccos</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {saccos.map((s) => (
                        <div key={s.id} className="p-4 rounded-xl border border-white/10 flex flex-col justify-between bg-white/5 relative overflow-hidden backdrop-blur-sm shadow-sm hover:border-white/20 transition text-left">
                          <div className="absolute right-0 top-0 bg-white/10 p-2 px-3 border-b border-l border-white/10 font-mono text-[9px] text-slate-350 uppercase font-bold">
                            Registered SACCO
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <Building2 className="h-4 w-4 text-blue-400" />
                              <h4 className="font-bold text-white font-display text-sm">{s.name}</h4>
                            </div>
                            <p className="text-xs text-slate-300 mt-1">Region: {s.region}</p>
                            <p className="text-xs font-mono text-slate-400 mt-2 flex items-center gap-1">
                              <Phone className="h-3.5 w-3.5 text-blue-300" /> Helpline: {s.contact}
                            </p>
                          </div>
                          <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-[11px] text-slate-400">
                            <span>Buses: {vehicles.filter(v => v.saccoId === s.id).length}</span>
                            <span>Routes linked: {routes.filter(r => r.saccoId === s.id).length}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* DOUBLE COLUMN LAYOUT FOR CREATIONS */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* ADD SACCO PROFILE */}
                    <div className="p-5 border border-white/10 rounded-xl bg-white/5 backdrop-blur-md text-left">
                      <h4 className="text-xs font-bold uppercase text-slate-300 tracking-wider mb-3">Add SACCO Sacco Profile</h4>
                      <form onSubmit={handleCreateSacco} className="space-y-3.5 text-xs">
                        <div>
                          <label className="block text-slate-400 font-medium mb-1.5">SACCO Name</label>
                          <input
                            type="text"
                            placeholder="e.g. Neo Kisumu Travelers Sacco"
                            value={newSacco.name}
                            onChange={(e) => setNewSacco({ ...newSacco, name: e.target.value })}
                            className="w-full p-2.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-slate-400 font-medium mb-1.5">Region Hub</label>
                            <input
                              type="text"
                              placeholder="e.g. Rift Valley"
                              value={newSacco.region}
                              onChange={(e) => setNewSacco({ ...newSacco, region: e.target.value })}
                              className="w-full p-2.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-400 font-medium mb-1.5">Helpline Contact</label>
                            <input
                              type="text"
                              placeholder="e.g. +254711999999"
                              value={newSacco.contact}
                              onChange={(e) => setNewSacco({ ...newSacco, contact: e.target.value })}
                              className="w-full p-2.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                        </div>
                        <button
                          type="submit"
                          disabled={isActionPending}
                          className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold tracking-wide flex items-center justify-center gap-1.5 shadow-lg shadow-blue-500/20 active:translate-y-px transition"
                        >
                          <Plus className="h-4 w-4" /> Save SACCO
                        </button>
                      </form>
                    </div>

                    {/* ADD NEW ROUTE COORDINATES */}
                    <div className="p-5 border border-white/10 rounded-xl bg-white/5 backdrop-blur-md text-left">
                      <h4 className="text-xs font-bold uppercase text-slate-300 tracking-wider mb-3">Link Travel Route to Sacco</h4>
                      <form onSubmit={handleCreateRoute} className="space-y-3 text-xs">
                        <div>
                          <label className="block text-slate-400 font-medium mb-1.5">Responsible Sacco Partner</label>
                          <select
                            value={newRoute.saccoId}
                            onChange={(e) => setNewRoute({ ...newRoute, saccoId: e.target.value })}
                            className="w-full p-2.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          >
                            <option value="" className="bg-slate-900 text-white">-- Choose Sacco --</option>
                            {saccos.map(s => (
                              <option key={s.id} value={s.id} className="bg-slate-900 text-white">{s.name}</option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-slate-400 font-medium mb-1.5">Origin City</label>
                            <input
                              type="text"
                              placeholder="e.g. Nairobi"
                              value={newRoute.origin}
                              onChange={(e) => setNewRoute({ ...newRoute, origin: e.target.value })}
                              className="w-full p-2.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-400 font-medium mb-1.5">Destination Hub</label>
                            <input
                              type="text"
                              placeholder="e.g. Kisumu"
                              value={newRoute.destination}
                              onChange={(e) => setNewRoute({ ...newRoute, destination: e.target.value })}
                              className="w-full p-2.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-slate-400 font-medium mb-1.5">M-Pesa Ticket Fare (KES)</label>
                            <input
                              type="number"
                              value={newRoute.fare}
                              onChange={(e) => setNewRoute({ ...newRoute, fare: parseInt(e.target.value, 10) || 0 })}
                              className="w-full p-2.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-400 font-medium mb-1.5">Duration (minutes)</label>
                            <input
                              type="number"
                              value={newRoute.durationMinutes}
                              onChange={(e) => setNewRoute({ ...newRoute, durationMinutes: parseInt(e.target.value, 10) || 0 })}
                              className="w-full p-2.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                        </div>
                        <button
                          type="submit"
                          disabled={isActionPending}
                          className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold tracking-wide flex items-center justify-center gap-1.5 shadow-lg shadow-blue-500/20 active:translate-y-px transition"
                        >
                          <Plus className="h-4 w-4" /> Save Route Route
                        </button>
                      </form>
                    </div>
                  </div>
                </div>
              )}

              {/* --- TAB 3: FLEET REGISTRATION AND DUTY PAIRINGS --- */}
              {activeTab === 'fleet' && (
                <div className="space-y-6">
                  {/* DRIVER PAIRING FORM OVERVIEW */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                       {/* REGISTER VEHICLE FORM */}
                    <div className="p-4 border border-white/10 rounded-xl bg-white/5 md:col-span-1 text-left text-xs text-slate-300">
                      <h4 className="text-xs font-bold uppercase text-slate-300 tracking-wider mb-2.5">Add Fleet Vehicle</h4>
                      <form onSubmit={handleCreateVehicle} className="space-y-2.5">
                        <div>
                          <label className="block text-slate-400 font-medium mb-1">Plate Number</label>
                          <input
                            type="text"
                            placeholder="e.g. KCD 492X"
                            value={newVehicle.plate}
                            onChange={(e) => setNewVehicle({ ...newVehicle, plate: e.target.value })}
                            className="w-full p-2 bg-slate-900 border border-white/10 text-white rounded-lg font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 font-medium mb-1">SACCO owner</label>
                          <select
                            value={newVehicle.saccoId}
                            onChange={(e) => setNewVehicle({ ...newVehicle, saccoId: e.target.value })}
                            className="w-full p-2 bg-slate-900 border border-white/10 text-white rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          >
                            <option value="" className="bg-slate-900 text-white">-- Choose SACCO --</option>
                            {saccos.map(s => (
                              <option key={s.id} value={s.id} className="bg-slate-900 text-white">{s.name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-slate-400 font-medium mb-1">Capacity (Seats)</label>
                          <select
                            value={newVehicle.capacity}
                            onChange={(e) => setNewVehicle({ ...newVehicle, capacity: parseInt(e.target.value, 10) })}
                            className="w-full p-2 bg-slate-900 border border-white/10 text-white rounded-lg font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          >
                            <option value={14} className="bg-slate-900 text-white">14 (Hiace Matatu)</option>
                            <option value={33} className="bg-slate-900 text-white">33 (Express Shuttle)</option>
                            <option value={10} className="bg-slate-900 text-white">10 (VIP Executive)</option>
                          </select>
                        </div>
                        <button
                          type="submit"
                          disabled={isActionPending}
                          className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold flex items-center justify-center gap-1 shadow-lg shadow-blue-500/20 active:translate-y-px transition"
                        >
                          <Plus className="h-4.5 w-4.5" /> Save Vehicle
                        </button>
                      </form>
                    </div>

                    {/* REGISTER DRIVER PROFILE FORM */}
                    <div className="p-4 border border-white/10 rounded-xl bg-white/5 md:col-span-1 text-left text-xs text-slate-300">
                      <h4 className="text-xs font-bold uppercase text-slate-300 tracking-wider mb-2.5 font-display">Add Driver Profile</h4>
                      <form onSubmit={handleCreateDriver} className="space-y-2.5">
                        <div>
                          <label className="block text-slate-400 font-medium mb-1">Full Name</label>
                          <input
                            type="text"
                            placeholder="e.g. Kelvin Otieno"
                            value={newDriver.name}
                            onChange={(e) => setNewDriver({ ...newDriver, name: e.target.value })}
                            className="w-full p-2 bg-slate-900 border border-white/10 text-white rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 font-medium mb-1">Phone Number (E.164)</label>
                          <input
                            type="text"
                            placeholder="e.g. +254712345678"
                            value={newDriver.phone}
                            onChange={(e) => setNewDriver({ ...newDriver, phone: e.target.value })}
                            className="w-full p-2 bg-slate-900 border border-white/10 text-white rounded-lg font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 font-medium mb-1">SACCO Partner</label>
                          <select
                            value={newDriver.saccoId}
                            onChange={(e) => setNewDriver({ ...newDriver, saccoId: e.target.value })}
                            className="w-full p-2 bg-slate-900 border border-white/10 text-white rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          >
                            <option value="" className="bg-slate-900 text-white">-- Choose SACCO --</option>
                            {saccos.map(s => (
                              <option key={s.id} value={s.id} className="bg-slate-900 text-white">{s.name}</option>
                            ))}
                          </select>
                        </div>
                        <button
                          type="submit"
                          disabled={isActionPending}
                          className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold flex items-center justify-center gap-1 shadow-lg shadow-blue-500/20 active:translate-y-px transition"
                        >
                          <Plus className="h-4.5 w-4.5" /> Save Driver
                        </button>
                      </form>
                    </div>

                    {/* ASSIGN / PAIR DRIVER TO VEHICLE */}
                    <div className="p-4 border border-blue-500/30 rounded-xl bg-blue-600/10 text-slate-200 md:col-span-1 text-left text-xs flex flex-col justify-between backdrop-blur-md">
                      <div>
                        <h4 className="text-xs font-bold uppercase text-blue-300 tracking-wider mb-2 font-display">Assign Driver to Bus</h4>
                        <p className="text-[10px] text-slate-400 mb-2">
                          Once paired, an automated dispatch notification SMS will alert the driver of their duty vehicle checkout details.
                        </p>
                        <form onSubmit={handlePairDriver} className="space-y-2">
                          <div>
                            <select
                              value={newAssignment.driverId}
                              onChange={(e) => setNewAssignment({ ...newAssignment, driverId: e.target.value })}
                              className="w-full p-2 bg-slate-950 border border-white/10 text-white rounded text-xs focus:outline-none focus:border-blue-500"
                            >
                              <option value="" className="bg-slate-950 text-white">-- Select Driver --</option>
                              {drivers.filter(d => !d.vehicleId).map(d => (
                                <option key={d.id} value={d.id} className="bg-slate-950 text-white">{d.name} ({saccos.find(s=>s.id === d.saccoId)?.name.split(' ')[0]})</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <select
                              value={newAssignment.vehicleId}
                              onChange={(e) => setNewAssignment({ ...newAssignment, vehicleId: e.target.value })}
                              className="w-full p-2 bg-slate-950 border border-white/10 text-white rounded text-xs focus:outline-none focus:border-blue-500"
                            >
                              <option value="" className="bg-slate-950 text-white">-- Select Vehicle --</option>
                              {vehicles.filter(v => v.status === 'idle').map(v => (
                                <option key={v.id} value={v.id} className="bg-slate-950 text-white">{v.plate} ({v.capacity} Seats)</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <input
                              type="text"
                              placeholder="Assignment Notes (optional)"
                              value={newAssignment.notes}
                              onChange={(e) => setNewAssignment({ ...newAssignment, notes: e.target.value })}
                              className="w-full p-2 bg-slate-950 border border-white/10 text-white rounded text-xs focus:outline-none focus:border-blue-500"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={isActionPending}
                            className="w-full py-2 bg-white hover:bg-slate-100 text-slate-950 rounded font-black transition duration-150 flex items-center justify-center gap-1 cursor-pointer shadow-md shadow-white/5 active:translate-y-px"
                          >
                            <UserCheck className="h-4 w-4" /> Finalize pairing
                          </button>
                        </form>
                      </div>
                    </div>
                  </div>

                  {/* ACTIVE PAIRINGS LIST */}
                  <div>
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Live Vehicle Assignments & Driver States</h3>
                    <div className="overflow-x-auto border border-white/10 rounded-xl bg-white/5">
                      <table className="min-w-full divide-y divide-white/10 text-left text-xs text-slate-300">
                        <thead className="bg-white/5 text-slate-300 uppercase tracking-wider font-semibold font-display">
                          <tr>
                            <th className="p-3">Matched Bus Plate</th>
                            <th className="p-3">Assigned Driver</th>
                            <th className="p-3">Operator Mobile</th>
                            <th className="p-3">SACCO Group</th>
                            <th className="p-3">Driver Status</th>
                            <th className="p-3 text-right">Duty Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 font-medium">
                          {drivers.map((drv) => {
                            const pairedVeh = vehicles.find(v => v.id === drv.vehicleId);
                            return (
                              <tr key={drv.id} className="hover:bg-white/5 transition">
                                <td className="p-3 font-mono">
                                  {pairedVeh ? (
                                    <span className="p-1.5 bg-blue-500 text-white font-bold rounded text-[11px] font-mono shadow-md shadow-blue-500/20">
                                      {pairedVeh.plate}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 italic">No vehicle paired</span>
                                  )}
                                </td>
                                <td className="p-3 font-bold text-white">{drv.name}</td>
                                <td className="p-3 font-mono text-slate-400">{drv.phone}</td>
                                <td className="p-3 text-slate-400 font-display">
                                  {saccos.find(s => s.id === drv.saccoId)?.name || 'Generic'}
                                </td>
                                <td className="p-3">
                                  <span className={`inline-flex px-2 py-1 rounded text-[10px] font-bold border uppercase ${
                                    drv.status === 'on_trip'
                                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20'
                                      : drv.status === 'active'
                                      ? 'bg-sky-500/15 text-sky-400 border-sky-500/20'
                                      : 'bg-white/5 text-slate-400 border-white/10'
                                  }`}>
                                    {drv.status === 'on_trip' ? 'On Highway' : drv.status === 'active' ? 'Idle / Ready' : 'Off-duty'}
                                  </span>
                                </td>
                                <td className="p-3 text-right">
                                  <div className="flex items-center gap-2 justify-end">
                                    <button
                                      onClick={() => setSelectedDriverIdForTimeline(drv.id)}
                                      className="p-1 px-2 border border-blue-500/20 hover:bg-blue-500/10 text-blue-300 rounded text-[10px] font-medium cursor-pointer transition"
                                    >
                                      Audit Timeline (Live)
                                    </button>
                                    {drv.vehicleId ? (
                                      <button
                                        onClick={() => handleDeallocateDriver(drv.id)}
                                        className="p-1 px-2.5 bg-rose-500/10 border border-rose-500/20 hover:bg-rose-500/20 text-rose-450 rounded text-[10px] font-bold cursor-pointer transition duration-150"
                                      >
                                        Checkout Bus
                                      </button>
                                    ) : (
                                      <span className="text-slate-500 text-[10px] font-mono px-2">Standby</span>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* DRIVER AUDIT TIMELINE EVENT INTEGRATION */}
                  {selectedDriverIdForTimeline && (
                    <div className="mt-4">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Currently Auditing Timeline: {drivers.find(d => d.id === selectedDriverIdForTimeline)?.name || 'Driver'}</span>
                        <button 
                          onClick={() => setSelectedDriverIdForTimeline(null)}
                          className="text-[10px] text-rose-450 hover:text-rose-350 font-bold uppercase font-mono"
                        >
                          [Close Auditor ×]
                        </button>
                      </div>
                      <DriverTimeline driverId={selectedDriverIdForTimeline} />
                    </div>
                  )}
                </div>
              )}

              {/* --- TAB 4: ACTIVE TRIP OPERATIONS AND EXPRESS DISPATCH --- */}
              {activeTab === 'trips' && (
                <div className="space-y-6">
                  {/* CREATE NEW DEPARTURE TRIP */}
                  <div className="p-4 border border-white/10 rounded-xl bg-white/5 backdrop-blur-md">
                    <h4 className="text-xs font-bold uppercase text-slate-300 tracking-wider mb-2.5">Schedule Custom Route Departure</h4>
                    <form onSubmit={handleCreateTripSchedule} className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs text-left items-end">
                      <div>
                        <label className="block text-slate-400 font-medium mb-1.5">Fleet Vehicle</label>
                        <select
                          value={newTrip.vehicleId}
                          onChange={(e) => setNewTrip({ ...newTrip, vehicleId: e.target.value })}
                          className="w-full p-2.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-blue-500"
                        >
                          <option value="" className="bg-slate-900 text-white">-- Select Active Plate --</option>
                          {vehicles.filter(v => v.status === 'active').map(v => (
                            <option key={v.id} value={v.id} className="bg-slate-900 text-white">
                              {v.plate} - Capacity {v.capacity}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-400 font-medium mb-1.5">Route</label>
                        <select
                          value={newTrip.routeId}
                          onChange={(e) => setNewTrip({ ...newTrip, routeId: e.target.value })}
                          className="w-full p-2.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-blue-500"
                        >
                          <option value="" className="bg-slate-900 text-white">-- Choose Route Profile --</option>
                          {routes.map(r => (
                            <option key={r.id} value={r.id} className="bg-slate-900 text-white">
                              {r.origin} to {r.destination} (KES {r.fare})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-400 font-medium mb-1.5">Departure Time</label>
                        <input
                          type="datetime-local"
                          value={newTrip.departureTime}
                          onChange={(e) => setNewTrip({ ...newTrip, departureTime: e.target.value })}
                          className="w-full p-2.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <button
                          type="submit"
                          disabled={isActionPending}
                          className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold tracking-wide flex items-center justify-center gap-1.5 shadow-lg shadow-blue-500/20 active:translate-y-px transition"
                        >
                          <Plus className="h-4 w-4" /> Save Schedule
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* ACTIVE OPERATIONAL DISPATCH MANIFESTS */}
                  <div>
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Core Trip Board & Dispatch Manifest Controllers</h3>
                    <div className="grid grid-cols-1 gap-4">
                      {trips.map((trip) => {
                        const filledSeats = trip.vehicle ? (trip.vehicle.capacity - trip.availableSeats) : 0;
                        const seatFillPercent = trip.vehicle ? Math.round((filledSeats / trip.vehicle.capacity) * 100) : 0;
                        
                        return (
                          <div key={trip.id} className="p-5 border border-white/10 rounded-xl bg-white/5 flex flex-col gap-4 shadow-md relative backdrop-blur-sm text-left">
                            {trip.status === 'dispatched' && (
                              <span className="absolute top-0 right-0 p-1.5 px-3 uppercase text-[10px] bg-emerald-500/10 text-emerald-400 font-bold font-mono border-b border-l border-white/10 rounded-tr-xl flex items-center gap-1.5">
                                <span className="h-2 w-2 bg-emerald-500 rounded-full animate-pulse" />
                                On active highway dispatch
                              </span>
                            )}
                            
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                              <div className="space-y-2 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="p-1 px-1.5 bg-white/10 border border-white/10 text-white font-bold font-mono text-xs shadow-sm rounded">
                                    {trip.vehicle ? trip.vehicle.plate : 'PLATE TBD'}
                                  </span>
                                  <span className="text-slate-400 font-sans font-medium text-xs">→</span>
                                  <span className="text-white font-bold font-display text-sm">
                                    {trip.route ? `${trip.route.origin} to ${trip.route.destination}` : 'Unknown Route'}
                                  </span>
                                </div>

                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs text-slate-400">
                                  <div className="flex items-center gap-1 font-mono">
                                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                                    <span>{new Date(trip.departureTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} Today</span>
                                  </div>
                                  <div>
                                    <span>Driver: <strong className="text-slate-200">{trip.driver ? trip.driver.name : 'Not paired'}</strong></span>
                                  </div>
                                  <div className="space-y-1">
                                    <div className="flex justify-between text-[11px] font-medium text-slate-400">
                                      <span>Manifest: {filledSeats} boarded</span>
                                      <span>{seatFillPercent}% filled</span>
                                    </div>
                                    <div className="w-full bg-slate-950 rounded-full h-1.5 overflow-hidden border border-white/5">
                                      <div className="bg-blue-500 h-1.5 rounded-full shadow-lg shadow-blue-500/50" style={{ width: `${seatFillPercent}%` }} />
                                    </div>
                                  </div>
                                  <div>
                                    <span>Sacco Partner: <strong className="text-slate-200">{trip.route ? saccos.find(s=>s.id === trip.route?.saccoId)?.name.split(' ')[0] : 'None'}</strong></span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-3 self-end md:self-center">
                                <button
                                  onClick={() => setSelectedTripIdForSeatMap(selectedTripIdForSeatMap === trip.id ? null : trip.id)}
                                  className={`p-1.5 px-3 text-[11px] font-semibold rounded-lg transition-all cursor-pointer ${
                                    selectedTripIdForSeatMap === trip.id
                                      ? 'bg-blue-500 text-white shadow-md'
                                      : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/5'
                                  }`}
                                >
                                  {selectedTripIdForSeatMap === trip.id ? 'Hide Seat Map' : 'View Seat Map'}
                                </button>
                                {trip.status === 'scheduled' ? (
                                  <button
                                    onClick={() => handleDispatchTrip(trip.id)}
                                    className="p-1.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-lg transition duration-150 flex items-center gap-1 shadow-sm cursor-pointer"
                                  >
                                    <Send className="h-3.5 w-3.5" /> Dispatch Route
                                  </button>
                                ) : (
                                  <span className="text-[11px] bg-emerald-500/15 text-emerald-400 font-mono font-bold px-3 py-1.5 rounded-lg border border-emerald-500/20 uppercase shadow-sm">
                                    Dispatched ✓
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* DYNAMIC SEAT ASSIGNMENT MAP CONTAINER */}
                            {selectedTripIdForSeatMap === trip.id && (
                              <div className="mt-2 pt-4 border-t border-white/5">
                                <SeatMap 
                                  tripId={trip.id} 
                                  capacity={trip.vehicle?.capacity || 14} 
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* --- TAB 5: PASSENGER BOOKING TICKET LEDGER --- */}
              {activeTab === 'bookings' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Historical Ticket Transactions Ledger</h3>
                    <div className="text-[11px] text-slate-400">
                      Auto synchronizes with the USSD phone simulator dial actions.
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-white/10 rounded-xl bg-white/5">
                    <table className="min-w-full divide-y divide-white/10 text-left text-xs text-slate-300">
                      <thead className="bg-white/5 text-slate-300 uppercase tracking-wider font-semibold font-display">
                        <tr>
                          <th className="p-3">Reference</th>
                          <th className="p-3">Commuter Number</th>
                          <th className="p-3">Matched Bus Plate</th>
                          <th className="p-3">Travel Coordinates</th>
                          <th className="p-3">Seat No</th>
                          <th className="p-3">Transaction Fare</th>
                          <th className="p-3">Payment Status</th>
                          <th className="p-3">Created</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 font-medium">
                        {bookings.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="p-4 text-center text-slate-400 font-mono">No live tickets issued on today's channels</td>
                          </tr>
                        ) : (
                          bookings.slice().reverse().map((b) => (
                            <tr key={b.id} className="hover:bg-white/5 transition font-medium">
                              <td className="p-3 font-mono font-bold text-white">
                                {b.bookingRef}
                              </td>
                              <td className="p-3 font-mono text-slate-350">{b.commuterPhone}</td>
                              <td className="p-3 font-mono">
                                {b.vehicle ? b.vehicle.plate : 'TBD'}
                              </td>
                              <td className="p-3 text-slate-300">
                                {b.route ? `${b.route.origin} → ${b.route.destination}` : 'Unscheduled'}
                              </td>
                              <td className="p-3 font-mono font-bold text-center text-slate-300">#{b.seatNumber}</td>
                              <td className="p-3 font-mono font-extrabold text-white uppercase">KES {b.amount}</td>
                              <td className="p-3">
                                <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 uppercase">
                                  Paid OK
                                </span>
                              </td>
                              <td className="p-3 text-slate-400 font-mono text-[10px]">
                                {new Date(b.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* --- TAB: DRIVER PAYOUT CHANNELS & SETTLEMENT CONTROL --- */}
              {activeTab === 'payouts' && (
                <div className="space-y-6" id="driver-settlement-dashboard">
                  {/* Dashboard metrics cards */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="bg-slate-900/60 border border-white/5 rounded-2xl p-4 text-left">
                      <span className="text-xs font-semibold text-slate-400 block uppercase tracking-wide">Total Unpaid Settlement</span>
                      <span className="text-2xl font-black font-mono text-amber-400 mt-1 block">
                        KES {computedDriversSettlement
                          .filter(item => item.net > 0 && !item.isPaid && !item.isPending)
                          .reduce((sum, item) => sum + item.net, 0)
                          .toLocaleString()}
                      </span>
                      <span className="text-[10px] text-slate-500 mt-1 block">Accrued net driver earnings</span>
                    </div>
                    <div className="bg-slate-900/60 border border-white/5 rounded-2xl p-4 text-left">
                      <span className="text-xs font-semibold text-emerald-400 block uppercase tracking-wide">Paid Vol (Success)</span>
                      <span className="text-2xl font-black font-mono text-emerald-400 mt-1 block">
                        KES {payouts.filter(p => p.status === 'Success').reduce((sum, p) => sum + p.amount, 0).toLocaleString()}
                      </span>
                      <span className="text-[10px] text-slate-500 mt-1 block">Settled via dynamic gateway B2C channel</span>
                    </div>
                    <div className="bg-slate-900/60 border border-white/5 rounded-2xl p-4 text-left">
                      <span className="text-xs font-semibold text-purple-400 block uppercase tracking-wide">Pending Queue</span>
                      <span className="text-2xl font-black font-mono text-purple-400 mt-1 block">
                        KES {payouts.filter(p => p.status === 'Pending').reduce((sum, p) => sum + p.amount, 0).toLocaleString()}
                      </span>
                      <span className="text-[10px] text-slate-500 mt-1 block">Currently on-transit or waiting API callback</span>
                    </div>
                    <div className="bg-slate-900/60 border border-white/5 rounded-2xl p-4 text-left">
                      <span className="text-xs font-semibold text-slate-400 block uppercase tracking-wide">Status Synchronization</span>
                      <button 
                        onClick={handleSyncPayoutStatuses}
                        disabled={isActionPending}
                        className="mt-2.5 w-full flex items-center justify-center gap-1.5 py-1.5 px-3 bg-white/10 hover:bg-white/15 border border-white/10 rounded-xl text-xs font-bold text-white transition duration-155 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className={`h-3 w-3 ${isActionPending ? 'animate-spin' : ''}`} />
                        Sync Status Tracker
                      </button>
                    </div>
                  </div>

                  {/* Main settle-all header and trigger */}
                  <div className="bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-purple-500/5 border border-white/10 p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1 text-left">
                      <h4 className="text-sm font-extrabold text-white flex items-center gap-2">
                        <Users className="h-4 w-4 text-amber-400" />
                        Weekly SACCO Driver Settlement Cycle
                      </h4>
                      <p className="text-xs text-slate-300">
                        Sum completed rides, apply 20% SACCO commission, and payout instantly using either Airtime API or B2C Payments.
                      </p>
                    </div>
                    <div className="flex gap-2.5 items-center">
                      <div className="flex bg-slate-950/40 rounded-xl p-1 border border-white/5 items-center">
                        <button
                          onClick={() => setBulkPayoutChannel('airtime')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${bulkPayoutChannel === 'airtime' ? 'bg-amber-400 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'}`}
                        >
                          Airtime
                        </button>
                        <button
                          onClick={() => setBulkPayoutChannel('mobilemoney')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${bulkPayoutChannel === 'mobilemoney' ? 'bg-amber-400 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'}`}
                        >
                          Mobile Money
                        </button>
                      </div>
                      <button
                        onClick={() => setIsBulkPayoutConfirmOpen(true)}
                        disabled={
                          computedDriversSettlement
                            .filter(item => item.net > 0 && !item.isPaid && !item.isPending)
                            .reduce((sum, item) => sum + item.net, 0) === 0 || isActionPending
                        }
                        className="py-2.5 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-black text-xs rounded-xl shadow-lg flex items-center gap-1.5 transition duration-150 cursor-pointer uppercase"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Pay All Bulk
                      </button>
                    </div>
                  </div>

                  {/* Drivers Settlement Table */}
                  <div className="bg-slate-950/20 border border-white/10 rounded-2xl overflow-hidden">
                    <div className="p-4 border-b border-white/5 flex items-center justify-between bg-white/5">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Active Fleet Driver Settlement Ledger</h4>
                      <div className="text-[10px] text-slate-500 font-mono">Commission Default: 20%</div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-white/5 bg-slate-900/35 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                            <th className="p-3">Driver Profile</th>
                            <th className="p-3">Trips Completed</th>
                            <th className="p-3">Gross Fare</th>
                            <th className="p-3">Sacco Commission (20%)</th>
                            <th className="p-3">Net Due Amount</th>
                            <th className="p-3">Settlement Status</th>
                            <th className="p-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 text-xs text-slate-100">
                          {computedDriversSettlement.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="p-6 text-center text-slate-500 font-mono">No active registered drivers found.</td>
                            </tr>
                          ) : (
                            computedDriversSettlement.map(item => (
                              <tr key={item.driver.id} className="hover:bg-white/5 transition duration-100">
                                <td className="p-3">
                                  <div className="flex flex-col text-left">
                                    <span className="font-extrabold text-white text-sm">{item.driver.name}</span>
                                    <span className="text-[11px] text-slate-450 font-mono flex items-center gap-1.5 mt-0.5">
                                      {item.driver.phone} • Vehicle ID: {item.driver.vehicleId || 'Unassigned'}
                                    </span>
                                  </div>
                                </td>
                                <td className="p-3 font-mono font-bold text-slate-350">{item.tripsCompleted} Completed</td>
                                <td className="p-3 font-mono font-bold text-slate-350">KES {item.gross.toLocaleString()}</td>
                                <td className="p-3 font-mono text-red-400">KES {item.commission.toLocaleString()}</td>
                                <td className="p-3 font-mono font-extrabold text-amber-400">KES {item.net.toLocaleString()}</td>
                                <td className="p-3">
                                  {item.isPaid ? (
                                    <span className="px-2.5 py-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] uppercase font-mono font-bold rounded-lg flex items-center gap-1.5 w-max">
                                      <CheckCircle2 className="h-3 w-3" />
                                      Settled OK
                                    </span>
                                  ) : item.isPending ? (
                                    <span className="px-2.5 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[10px] uppercase font-mono font-bold rounded-lg flex items-center gap-1.5 w-max animate-pulse">
                                      <Clock className="h-3 w-3" />
                                      Pending Sync
                                    </span>
                                  ) : item.latestPayout && item.latestPayout.status === 'Failed' ? (
                                    <div className="space-y-1">
                                      <span className="px-2 py-0.5 bg-red-500/10 text-red-500 border border-red-500/25 text-[9px] uppercase font-mono font-bold rounded flex items-center gap-1 w-max">
                                        <AlertTriangle className="h-2.5 w-2.5" />
                                        Failed (Attempt {item.latestPayout.attempts}/3)
                                      </span>
                                      {item.latestPayout.errorMessage && (
                                        <p className="text-[9px] text-red-400/80 max-w-[180px] break-words font-mono font-normal">
                                          {item.latestPayout.errorMessage}
                                        </p>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="px-2.5 py-1 bg-slate-500/10 text-slate-400 border border-slate-500/20 text-[10px] uppercase font-mono font-bold rounded-lg flex items-center gap-1.5 w-max">
                                      Unpaid
                                    </span>
                                  )}
                                </td>
                                <td className="p-3 text-right">
                                  <div className="flex gap-2 justify-end">
                                    <button
                                      disabled={item.net === 0 || item.isPaid || item.isPending}
                                      onClick={() => {
                                        setSelectedDriverForPayout(item);
                                        setSinglePayoutChannel('mobilemoney');
                                      }}
                                      className="py-1.5 px-3 bg-white/10 hover:bg-white/15 disabled:opacity-35 border border-white/15 rounded-lg text-xs font-bold text-white transition duration-155 cursor-pointer"
                                    >
                                      Pay Earnings
                                    </button>
                                    <button
                                      onClick={() => {
                                        setTriggerAlertDriver(item.driver);
                                        setTriggerAlertMsg(`Alert for driver ${item.driver.name}: Your fleet dispatch schedule has changed. Please contact the fleet supervisor immediately.`);
                                      }}
                                      title="Dispatch premium IVR call alert to driver"
                                      className="p-1.5 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 border border-rose-500/20 rounded-lg transition duration-150 cursor-pointer flex items-center justify-center"
                                    >
                                      <PhoneCall className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Payout History Ledger with TX refs */}
                  <div className="bg-slate-950/20 border border-white/10 rounded-2xl overflow-hidden">
                    <div className="p-4 border-b border-white/5 bg-white/5 flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Centralized Transaction Log & API Audit Trail</h4>
                      <span className="text-[10px] text-slate-500 font-mono">{payouts.length} payout attempts</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse font-mono">
                        <thead>
                          <tr className="border-b border-white/5 bg-slate-900/35 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                            <th className="p-3">Ref ID / Tx ID</th>
                            <th className="p-3">Driver Profile</th>
                            <th className="p-3">Destination phone</th>
                            <th className="p-3">Channel</th>
                            <th className="p-3">Dispatched Net</th>
                            <th className="p-3">Status</th>
                            <th className="p-3">Created At</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 text-xs text-slate-150">
                          {payouts.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="p-6 text-center text-slate-500 font-mono">No financial payouts ledger entries recorded yet.</td>
                            </tr>
                          ) : (
                            [...payouts].reverse().map((p: any) => {
                              const matchDriver = drivers.find(d => d.id === p.driverId);
                              return (
                                <tr key={p.id} className="hover:bg-white/5 transition duration-100">
                                  <td className="p-3 font-bold text-white max-w-[150px] truncate" title={p.txRef}>
                                    {p.id.substring(0, 10)}... ({p.txRef})
                                  </td>
                                  <td className="p-3 text-slate-350">
                                    {matchDriver ? matchDriver.name : 'Unknown Driver'}
                                  </td>
                                  <td className="p-3 text-slate-400">{p.phoneNumber}</td>
                                  <td className="p-3 uppercase">
                                    <span className="inline-flex items-center gap-1">
                                      {p.channel === 'airtime' ? (
                                        <Smartphone className="h-3 w-3 text-amber-400" />
                                      ) : (
                                        <CreditCard className="h-3 w-3 text-emerald-400" />
                                      )}
                                      {p.channel}
                                    </span>
                                  </td>
                                  <td className="p-3 font-extrabold text-white">KES {p.amount.toLocaleString()}</td>
                                  <td className="p-3">
                                    {p.status === 'Success' ? (
                                      <span className="text-emerald-400 font-bold uppercase text-[10px] flex items-center gap-1">
                                        ● Success
                                      </span>
                                    ) : p.status === 'Pending' ? (
                                      <span className="text-amber-400 font-bold uppercase text-[10px] flex items-center gap-1 animate-pulse">
                                        ● Pending
                                      </span>
                                    ) : (
                                      <span className="text-red-500 font-bold uppercase text-[10px] flex items-center gap-1" title={p.errorMessage}>
                                        ● Failed
                                      </span>
                                    )}
                                  </td>
                                  <td className="p-3 text-slate-400 text-[10px]">
                                    {new Date(p.createdAt).toLocaleString()}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Single Payout Modal */}
                  {selectedDriverForPayout && (
                    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
                      <div className="bg-slate-900 border border-white/10 w-full max-w-sm p-5 rounded-3xl space-y-4 text-left shadow-2xl">
                        <h3 className="text-base font-extrabold text-white">Confirm Driver Settlement</h3>
                        <div className="text-slate-300 text-xs space-y-2 leading-relaxed bg-slate-950/50 p-4 rounded-xl">
                          <p>You are authorizing instant disbursement to driver:</p>
                          <p className="font-extrabold text-white text-sm">{selectedDriverForPayout.driver.name}</p>
                          <p className="font-mono text-[11px] text-slate-400 font-bold">Phone: {selectedDriverForPayout.driver.phone}</p>
                          <p className="font-mono text-[11px] text-amber-400 font-black">Net Earnings: KES {selectedDriverForPayout.net.toLocaleString()}</p>
                          <p className="text-[10px] text-slate-500 leading-tight">Accrued from {selectedDriverForPayout.tripsCompleted} completed routes (with 20% commission deducted).</p>
                        </div>
                        
                        <div className="space-y-2">
                          <label className="text-[11px] font-bold text-slate-400 uppercase block">Settlement Channel</label>
                          <select
                            value={singlePayoutChannel}
                            onChange={(e: any) => setSinglePayoutChannel(e.target.value)}
                            className="w-full bg-slate-950 border border-white/10 p-2.5 text-xs text-white rounded-xl focus:border-amber-400 focus:outline-none"
                          >
                            <option value="mobilemoney">B2C Mobile Money Payout (Real Money)</option>
                            <option value="airtime">Airtime API Payout (Rebate/Reward)</option>
                          </select>
                        </div>

                        <div className="flex gap-3 pt-2">
                          <button
                            onClick={() => setSelectedDriverForPayout(null)}
                            className="flex-1 py-2 px-4 bg-white/5 hover:bg-white/10 text-white font-bold text-xs rounded-xl border border-white/10 transition duration-150 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => handleSendPayout(selectedDriverForPayout.driver.id, selectedDriverForPayout.net, singlePayoutChannel)}
                            disabled={isActionPending}
                            className="flex-1 py-2 px-4 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl shadow-lg transition duration-150 disabled:opacity-50 cursor-pointer"
                          >
                            Disburse Funds
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Bulk Payout Modal */}
                  {isBulkPayoutConfirmOpen && (
                    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
                      <div className="bg-slate-900 border border-white/10 w-full max-w-sm p-5 rounded-3xl space-y-4 text-left shadow-2xl">
                        <h3 className="text-base font-extrabold text-white">Confirm Bulk Driver Payouts</h3>
                        <div className="text-slate-300 text-xs space-y-2 leading-relaxed bg-slate-950/50 p-4 rounded-xl">
                          <p>You are authorizing automated bulk settlements for the entire unpaid driver queue:</p>
                          <p className="font-bold text-white text-sm">
                            Total Settlement: KES {computedDriversSettlement
                              .filter(item => item.net > 0 && !item.isPaid && !item.isPending)
                              .reduce((sum, item) => sum + item.net, 0)
                              .toLocaleString()}
                          </p>
                          <p className="font-mono text-[11px] font-bold text-amber-400">
                            Volume: {computedDriversSettlement.filter(item => item.net > 0 && !item.isPaid && !item.isPending).length} Drivers
                          </p>
                          <p className="text-[10px] text-slate-500 leading-tight">This will spin background API fibers to query the transit network provider API for each transaction synchronously.</p>
                        </div>

                        <div className="space-y-2">
                          <label className="text-[11px] font-bold text-slate-400 uppercase block">Settlement Channel</label>
                          <select
                            value={bulkPayoutChannel}
                            onChange={(e: any) => setBulkPayoutChannel(e.target.value)}
                            className="w-full bg-slate-950 border border-white/10 p-2.5 text-xs text-white rounded-xl focus:border-amber-400 focus:outline-none"
                          >
                            <option value="mobilemoney">Bulk B2C Mobile Money Payout</option>
                            <option value="airtime">Bulk Airtime API Payout</option>
                          </select>
                        </div>

                        <div className="flex gap-3 pt-2">
                          <button
                            onClick={() => setIsBulkPayoutConfirmOpen(false)}
                            className="flex-1 py-2 px-4 bg-white/5 hover:bg-white/10 text-white font-bold text-xs rounded-xl border border-white/10 transition duration-155 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => handlePayAllSummary(bulkPayoutChannel)}
                            disabled={isActionPending}
                            className="flex-1 py-2 px-4 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl shadow-lg transition duration-155 disabled:opacity-50 cursor-pointer"
                          >
                            Execute Payments
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Outbound Urgent Alert Modal */}
                  {triggerAlertDriver && (
                    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
                      <div className="bg-slate-900 border border-white/10 w-full max-w-sm p-5 rounded-3xl space-y-4 text-left shadow-2xl">
                        <h3 className="text-base font-extrabold text-white text-rose-400 flex items-center gap-1.5 animate-pulse">
                          <PhoneCall className="h-4 w-4" />
                          Emergency Voice Alarm
                        </h3>
                        <div className="text-slate-300 text-xs space-y-2 bg-slate-950/50 p-4 rounded-xl font-mono">
                          <p>Recipient: <strong className="text-white">{triggerAlertDriver.name}</strong></p>
                          <p>Phone: <span className="text-slate-400">{triggerAlertDriver.phone}</span></p>
                        </div>

                        <div className="space-y-1.5 text-left">
                          <label className="text-[11px] font-bold text-slate-400 uppercase">Text to Speech Prompt</label>
                          <textarea
                            rows={3}
                            value={triggerAlertMsg}
                            onChange={(e) => setTriggerAlertMsg(e.target.value)}
                            className="w-full bg-slate-950 border border-white/10 p-2.5 text-xs text-white rounded-xl focus:border-rose-400 focus:outline-none leading-relaxed"
                            placeholder="Message to speak automatically..."
                          />
                        </div>

                        <div className="flex gap-3 pt-2">
                          <button
                            onClick={() => setTriggerAlertDriver(null)}
                            className="flex-1 py-2 px-4 bg-white/5 hover:bg-white/10 text-white font-bold text-xs rounded-xl border border-white/10 transition duration-155 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => handleTriggerOutboundAlert(triggerAlertDriver.id, triggerAlertMsg)}
                            disabled={isActionPending}
                            className="flex-1 py-2 px-4 bg-rose-500 hover:bg-rose-400 text-white font-extrabold text-xs rounded-xl shadow-lg transition duration-155 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1"
                          >
                            <PhoneCall className="h-3.5 w-3.5 animate-bounce" />
                            Place Call Alert
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* --- TAB 6: SACCO OPERATIONAL & FINANCIAL ANALYTICS --- */}
              {activeTab === 'analytics' && (
                <div className="space-y-4" id="analytics-tab-container">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Global SACCO Operational Metrics & Audited Revenue Charts</h3>
                    <div className="text-[11px] text-slate-500 font-mono">
                      Real-time interactive intelligence
                    </div>
                  </div>
                  <AnalyticsView />
                </div>
              )}
            </div>
          </div>
        </section>

      </main>
      )}

      {/* --- FOOTER --- */}
      <footer className="bg-slate-950/40 border-t border-white/10 py-6 px-6 mt-12 text-center text-xs text-slate-400 backdrop-blur-md">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 font-mono select-none">
          <span>Transit Hub Fleet Management Ledger © 2026</span>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1 shadow-md px-2 py-1 bg-white/5 border border-white/10 rounded text-[10px] text-slate-300">
              System Active
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
