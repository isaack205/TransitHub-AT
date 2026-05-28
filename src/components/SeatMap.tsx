import React, { useState, useEffect } from 'react';
import { Armchair, Shield, Lock, Clock, CheckCircle } from 'lucide-react';
import { Seat } from '../types';

interface SeatMapProps {
  tripId: string;
  capacity?: number;
  onSeatSelect?: (seatNumber: number) => void;
  selectedSeats?: number[];
}

export const SeatMap: React.FC<SeatMapProps> = ({
  tripId,
  capacity = 14,
  onSeatSelect,
  selectedSeats = []
}) => {
  const [seats, setSeats] = useState<Seat[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSeats = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/trips/${tripId}/seats`);
      if (res.ok) {
        const data = await res.json();
        setSeats(data);
      } else {
        setError('Failed to load real-time seat status configuration.');
      }
    } catch (err) {
      setError('Connection failure loading seat statuses.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSeats();
    // Poll seat statuses every 5 seconds to ensure real-time synchronization with active USSD sessions
    const interval = setInterval(fetchSeats, 5000);
    return () => clearInterval(interval);
  }, [tripId]);

  // Handle local hold simulation
  const handleSeatClick = async (seat: Seat) => {
    if (seat.status === 'booked') return;

    if (seat.status === 'reserved') {
      // If held by someone else, can't click
      return;
    }

    if (onSeatSelect) {
      onSeatSelect(seat.seatNumber);
    }
  };

  if (loading && seats.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-slate-400">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500 mb-2"></div>
        <p className="text-xs">Synchronizing seat layout matrix...</p>
      </div>
    );
  }

  // Layout calculations
  // 14-seater or 33-seater grid
  const isLargeBus = capacity > 14;
  const cols = isLargeBus ? 5 : 3;

  // Group seats by rows
  const seatGrid: (Seat | null)[][] = [];
  const totalSeats = seats.length || capacity;

  // Let's lay them out index-wise nicely
  // Row structure:
  // For 14-seater: cols=3. Pattern: Seat 1, Aisle, Seat 2. Row 2: Seat 3, Seat 4, Seat 5... Last row: 4 seats across.
  // For 33-seater: cols=5. Pattern: [Seat A, Seat B, Aisle, Seat C, Seat D]
  let currentRow: (Seat | null)[] = [];
  
  for (let s = 1; s <= capacity; s++) {
    const seatObj = seats.find(x => x.seatNumber === s) || {
      id: `fallback-${s}`,
      tripId,
      seatNumber: s,
      status: 'available' as const,
      heldBySession: null,
      heldUntil: null
    };

    if (isLargeBus) {
      // 33-seater layout: 2 seats left, 1 aisle, 2 seats right
      if (currentRow.length === 2 && s % 4 !== 0) {
        currentRow.push(null); // Aisle spacer
      }
      currentRow.push(seatObj);
      if (currentRow.length === 5 || s === capacity) {
        seatGrid.push(currentRow);
        currentRow = [];
      }
    } else {
      // 14-seater layout: 1 seat left, 1 aisle, 2 seats right
      if (currentRow.length === 1) {
        currentRow.push(null); // Aisle spacer
      }
      currentRow.push(seatObj);
      if (currentRow.length === 3 || s === capacity) {
        seatGrid.push(currentRow);
        currentRow = [];
      }
    }
  }

  return (
    <div className="border border-white/5 bg-slate-900/40 p-5 rounded-2xl backdrop-blur-md">
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/5">
        <div>
          <h4 className="text-sm font-medium text-slate-200">Interactive Seat Console</h4>
          <p className="text-[11px] text-slate-400">Real-time locks & commuter bookings</p>
        </div>
        <button 
          onClick={fetchSeats}
          className="px-2 py-1 text-[10px] font-mono text-emerald-400 border border-emerald-500/30 rounded-md hover:bg-emerald-500/10 transition-colors"
        >
          SYNC MATRIX
        </button>
      </div>

      {error && <div className="p-2 mb-3 bg-red-500/10 text-red-400 text-xs rounded-lg">{error}</div>}

      {/* Driver Display Indicator */}
      <div className="flex justify-between items-center mb-6 bg-slate-950/40 p-2.5 rounded-xl border border-white/5">
        <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-800 rounded-md text-[10px] text-slate-300 font-medium">
          <Shield className="h-3 w-3 text-emerald-400" /> Cockpit Entry
        </div>
        <div className="text-[10px] font-medium text-slate-400 text-right">
          Front windshield
        </div>
      </div>

      {/* Seat Diagram grid */}
      <div className="flex flex-col items-center gap-2 mb-6">
        {seatGrid.map((row, rowIdx) => (
          <div key={`row-${rowIdx}`} className="flex items-center gap-2">
            {row.map((seat, colIdx) => {
              if (seat === null) {
                // Aisle Spacer
                return <div key={`aisle-${colIdx}`} className="w-8 h-8 flex items-center justify-center font-mono text-[9px] text-slate-600">AISLE</div>;
              }

              const isSelected = selectedSeats.includes(seat.seatNumber);
              const isHeld = seat.status === 'reserved';
              const isBooked = seat.status === 'booked';
              
              let bgClass = "bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white border-white/5";
              if (isBooked) {
                bgClass = "bg-rose-500/20 text-rose-400 border-rose-500/30 cursor-not-allowed";
              } else if (isHeld) {
                bgClass = "bg-amber-500/30 text-amber-300 border-amber-400/50 animate-pulse";
              } else if (isSelected) {
                bgClass = "bg-emerald-500/40 text-emerald-200 border-emerald-400 font-bold scale-105";
              }

              // Calculate hold countdown
              let secondsLeft = 0;
              if (seat.heldUntil) {
                secondsLeft = Math.max(0, Math.round((new Date(seat.heldUntil).getTime() - Date.now()) / 1000));
              }

              return (
                <button
                  key={`seat-${seat.seatNumber}`}
                  onClick={() => handleSeatClick(seat)}
                  disabled={isBooked}
                  className={`relative w-10 h-10 flex flex-col items-center justify-center rounded-lg border text-xs transition-all ${bgClass}`}
                  title={`Seat ${seat.seatNumber} - ${seat.status}`}
                >
                  <Armchair className="h-4 w-4 mb-0.5" />
                  <span className="text-[9px] font-mono leading-none">{seat.seatNumber}</span>
                  {isHeld && secondsLeft > 0 && (
                    <div className="absolute -top-1 -right-1 bg-amber-500 text-slate-950 font-bold font-mono text-[7px] px-1 rounded-full scale-90 flex items-center gap-0.5 shadow-md">
                      <Clock className="h-1.5 w-1.5 animate-spin" /> {Math.floor(secondsLeft / 60)}:{(secondsLeft % 60).toString().padStart(2, '0')}
                    </div>
                  )}
                  {isBooked && (
                    <div className="absolute -top-1 -right-1 bg-rose-500 text-white p-0.5 rounded-full scale-75">
                      <Lock className="h-2 w-2" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Grid Legends */}
      <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400 bg-slate-950/20 p-3 rounded-xl border border-white/5">
        <div className="flex items-center gap-1.5 justify-center">
          <span className="w-2.5 h-2.5 rounded-sm bg-slate-800 border border-white/5 inline-block"></span>
          <span>Available</span>
        </div>
        <div className="flex items-center gap-1.5 justify-center text-amber-300">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/20 border border-amber-400/50 inline-block"></span>
          <span>Reserved (5m Hold)</span>
        </div>
        <div className="flex items-center gap-1.5 justify-center text-rose-400">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500/25 border border-rose-500/30 inline-block"></span>
          <span>Fully Booked</span>
        </div>
      </div>
    </div>
  );
};
