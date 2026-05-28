-- Atrica's Talking Hackathon
-- Matatu/SACCO Fleet Management System Core Database Schema

-- Enable UUID extension if supported by Postgres
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. SACCOs Table
CREATE TABLE IF NOT EXISTS saccos (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    region VARCHAR(255) NOT NULL,
    contact VARCHAR(50) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Vehicles Table
CREATE TYPE vehicle_status_type AS ENUM ('active', 'idle', 'maintenance');

CREATE TABLE IF NOT EXISTS vehicles (
    id VARCHAR(50) PRIMARY KEY,
    sacco_id VARCHAR(50) REFERENCES saccos(id) ON DELETE CASCADE,
    plate VARCHAR(20) NOT NULL UNIQUE,
    capacity INTEGER NOT NULL DEFAULT 14,
    status VARCHAR(30) NOT NULL DEFAULT 'idle',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Routes Table
CREATE TABLE IF NOT EXISTS routes (
    id VARCHAR(50) PRIMARY KEY,
    sacco_id VARCHAR(50) REFERENCES saccos(id) ON DELETE CASCADE,
    origin VARCHAR(100) NOT NULL,
    destination VARCHAR(100) NOT NULL,
    fare NUMERIC(10, 2) NOT NULL,
    duration_minutes INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Drivers Table
CREATE TABLE IF NOT EXISTS drivers (
    id VARCHAR(50) PRIMARY KEY,
    sacco_id VARCHAR(50) REFERENCES saccos(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    vehicle_id VARCHAR(50) REFERENCES vehicles(id) ON DELETE SET NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. Trips Table
CREATE TABLE IF NOT EXISTS trips (
    id VARCHAR(50) PRIMARY KEY,
    vehicle_id VARCHAR(50) REFERENCES vehicles(id) ON DELETE CASCADE,
    route_id VARCHAR(50) REFERENCES routes(id) ON DELETE CASCADE,
    departure_time TIMESTAMP WITH TIME ZONE NOT NULL,
    available_seats INTEGER NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'scheduled', -- scheduled, onboard, dispatched, completed, cancelled
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. Bookings Table
CREATE TABLE IF NOT EXISTS bookings (
    id VARCHAR(50) PRIMARY KEY,
    trip_id VARCHAR(50) REFERENCES trips(id) ON DELETE CASCADE,
    commuter_phone VARCHAR(50) NOT NULL,
    seat_number INTEGER NOT NULL,
    amount NUMERIC(10, 2) NOT NULL,
    payment_status VARCHAR(30) NOT NULL DEFAULT 'pending', -- pending, completed, failed
    booking_ref VARCHAR(20) NOT NULL UNIQUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7. Driver Assignments Table
CREATE TABLE IF NOT EXISTS driver_assignments (
    id VARCHAR(50) PRIMARY KEY,
    driver_id VARCHAR(50) REFERENCES drivers(id) ON DELETE CASCADE,
    vehicle_id VARCHAR(50) REFERENCES vehicles(id) ON DELETE CASCADE,
    assigned_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    released_at TIMESTAMP WITH TIME ZONE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 8. Payments Table
CREATE TABLE IF NOT EXISTS payments (
    id VARCHAR(50) PRIMARY KEY,
    booking_id VARCHAR(50) REFERENCES bookings(id) ON DELETE CASCADE,
    provider_ref VARCHAR(100) NOT NULL UNIQUE,
    amount NUMERIC(10, 2) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'pending',
    channel VARCHAR(50) NOT NULL, -- M-Pesa, Cash, Card
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indices for performance optimizes
CREATE INDEX IF NOT EXISTS idx_vehicles_sacco ON vehicles(sacco_id);
CREATE INDEX IF NOT EXISTS idx_routes_sacco ON routes(sacco_id);
CREATE INDEX IF NOT EXISTS idx_drivers_sacco ON drivers(sacco_id);
CREATE INDEX IF NOT EXISTS idx_trips_route ON trips(route_id);
CREATE INDEX IF NOT EXISTS idx_bookings_trip ON bookings(trip_id);
CREATE INDEX IF NOT EXISTS idx_bookings_phone ON bookings(commuter_phone);
CREATE INDEX IF NOT EXISTS idx_assignments_driver ON driver_assignments(driver_id);
CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id);

-- ==========================================
-- SEED DATA SQL STATEMENTs
-- ==========================================

-- 1. Insert Saccos
INSERT INTO saccos (id, name, region, contact) VALUES
('sacco-1', 'Super Metro Sacco', 'Nairobi-East-Central', '+254711000101'),
('sacco-2', '2NK Sacco', 'Nairobi-Central-Mount Kenya', '+254711000202')
ON CONFLICT (id) DO NOTHING;

-- 2. Insert Routes
INSERT INTO routes (id, sacco_id, origin, destination, fare, duration_minutes) VALUES
('route-1', 'sacco-1', 'Nairobi', 'Mombasa', 1500.00, 480),
('route-2', 'sacco-1', 'Nairobi', 'Kisumu', 1200.00, 420),
('route-3', 'sacco-2', 'Nairobi', 'Nyeri', 500.00, 180),
('route-4', 'sacco-2', 'Nairobi', 'Nakuru', 400.00, 150),
('route-5', 'sacco-1', 'Nairobi', 'Eldoret', 1000.00, 360)
ON CONFLICT (id) DO NOTHING;

-- 3. Insert Vehicles
INSERT INTO vehicles (id, sacco_id, plate, capacity, status) VALUES
('veh-1', 'sacco-1', 'KCD 201A', 33, 'active'),
('veh-2', 'sacco-1', 'KCE 402B', 14, 'active'),
('veh-3', 'sacco-1', 'KCB 777X', 33, 'idle'),
('veh-4', 'sacco-1', 'KCA 999Z', 14, 'maintenance'),
('veh-5', 'sacco-1', 'KCD 102M', 33, 'idle'),
('veh-6', 'sacco-2', 'KCB 301Y', 14, 'active'),
('veh-7', 'sacco-2', 'KCC 522X', 14, 'active'),
('veh-8', 'sacco-2', 'KCA 333A', 14, 'idle'),
('veh-9', 'sacco-2', 'KCD 555C', 14, 'maintenance'),
('veh-10', 'sacco-2', 'KCE 888E', 14, 'idle')
ON CONFLICT (id) DO NOTHING;

-- 4. Insert Drivers
INSERT INTO drivers (id, sacco_id, name, phone, vehicle_id, status) VALUES
('drv-1', 'sacco-1', 'John Kamau', '+254712345601', 'veh-1', 'active'),
('drv-2', 'sacco-1', 'James Mwangi', '+254712345602', 'veh-2', 'active'),
('drv-3', 'sacco-1', 'Brian Omondi', '+254712345603', NULL, 'inactive'),
('drv-4', 'sacco-1', 'David Kiprop', '+254712345604', NULL, 'active'),
('drv-5', 'sacco-2', 'Peter Njoroge', '+254712345605', 'veh-6', 'active'),
('drv-6', 'sacco-2', 'Simon Wanjohi', '+254712345606', 'veh-7', 'active'),
('drv-7', 'sacco-2', 'Charles Maina', '+254712345607', NULL, 'inactive'),
('drv-8', 'sacco-2', 'Samuel Ndung''u', '+254712345608', NULL, 'active')
ON CONFLICT (id) DO NOTHING;

-- 5. Insert Driver Assignments
INSERT INTO driver_assignments (id, driver_id, vehicle_id, notes) VALUES
('asgn-1', 'drv-1', 'veh-1', 'Morning Shift Mombasa Highway'),
('asgn-2', 'drv-2', 'veh-2', 'Nairobi-Kisumu Express Shuttle'),
('asgn-3', 'drv-5', 'veh-6', 'Daily Mt Kenya commuter route'),
('asgn-4', 'drv-6', 'veh-7', 'Nairobi-Nakuru passenger van')
ON CONFLICT (id) DO NOTHING;
