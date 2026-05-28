import React, { useState, useEffect } from 'react';
import { Calendar, UserCheck, UserMinus, ShieldAlert, CheckCircle, Clock } from 'lucide-react';
import { DriverTimelineEvent } from '../types';

interface DriverTimelineProps {
  driverId: string;
}

export const DriverTimeline: React.FC<DriverTimelineProps> = ({ driverId }) => {
  const [timeline, setTimeline] = useState<DriverTimelineEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTimeline = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/drivers/${driverId}/timeline`);
      if (res.ok) {
        const data = await res.json();
        setTimeline(data);
      } else {
        setError('Could not fetch historical pairing logs for this driver.');
      }
    } catch (e) {
      setError('Network communication error fetching driver history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (driverId) {
      fetchTimeline();
    }
  }, [driverId]);

  if (loading && timeline.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-6 text-slate-400">
        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-emerald-500 mb-2"></div>
        <p className="text-[11px]">Loading historical timeline threads...</p>
      </div>
    );
  }

  if (timeline.length === 0) {
    return (
      <div className="text-center p-8 bg-slate-950/20 rounded-2xl border border-white/5 text-slate-400">
        <Clock className="mx-auto h-6 w-6 text-slate-600 mb-2" />
        <p className="text-xs font-semibold text-slate-300">No Historical Records</p>
        <p className="text-[10px] text-slate-500 mt-1">This driver does not have any recorded vehicle allocation/release events today.</p>
      </div>
    );
  }

  return (
    <div className="border border-white/5 bg-slate-900/45 p-5 rounded-2xl backdrop-blur-md">
      <div className="flex items-center justify-between mb-5 pb-3 border-b border-white/5">
        <div>
          <h4 className="text-sm font-medium text-slate-200">Assignment Audit Chronology</h4>
          <p className="text-[11px] text-slate-400">Historical pairing & deallocation tracking</p>
        </div>
        <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded font-mono font-bold uppercase tracking-wide">
          Latest 10 Events
        </span>
      </div>

      {error && <div className="p-2 mb-3 bg-red-500/10 text-red-500 text-xs rounded-lg">{error}</div>}

      <div className="relative pl-6 border-l border-white/10 space-y-6">
        {timeline.map((event, idx) => {
          const isAssigned = event.type === 'assigned';
          const eventTime = new Date(event.timestamp).toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
          });

          return (
            <div key={`timeline-evt-${idx}`} className="relative group">
              {/* Chronology Dot Indicator */}
              <div 
                className={`absolute -left-[31px] top-1.5 w-4 h-4 rounded-full border-2 bg-slate-900 flex items-center justify-center transition-transform group-hover:scale-110 shadow-md ${
                  isAssigned 
                    ? 'border-emerald-500 text-emerald-400' 
                    : 'border-rose-500 text-rose-400'
                }`}
              >
                {isAssigned ? (
                  <UserCheck className="h-2 w-2" />
                ) : (
                  <UserMinus className="h-2 w-2" />
                )}
              </div>

              {/* Event payload card */}
              <div className="bg-slate-950/30 hover:bg-slate-950/50 p-3.5 rounded-xl border border-white/5 hover:border-white/10 transition-all">
                <div className="flex items-center justify-between mb-1.5">
                  <span 
                    className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                      isAssigned 
                        ? 'bg-emerald-500/10 text-emerald-400' 
                        : 'bg-rose-500/10 text-rose-400'
                    }`}
                  >
                    {isAssigned ? 'Vehicle Paired' : 'Vehicle Deallocated'}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 flex items-center gap-1">
                    <Calendar className="h-3 w-3" /> {eventTime}
                  </span>
                </div>

                <div className="text-xs font-semibold text-slate-300">
                  Vehicle: <span className="font-mono text-emerald-400 font-bold">{event.vehiclePlate}</span>
                </div>

                <p className="text-[11px] text-slate-400 mt-2 bg-slate-950/20 p-2 rounded border border-white/5 italic">
                  &ldquo;{event.reason}&rdquo;
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
