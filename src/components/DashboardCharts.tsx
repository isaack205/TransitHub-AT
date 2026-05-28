import React from 'react';

interface ChartProps {
  bookings: any[];
  routes: any[];
}

export function RevenueTrendChart({ bookings, routes }: ChartProps) {
  // Aggregate revenue for the last 7 days dynamically based on booking stats
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const today = new Date();
  
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(today.getDate() - (6 - i));
    return d;
  });

  const chartData = last7Days.map((date) => {
    const dateStr = date.toDateString();
    
    // Sum amount of completed bookings on this date
    const dayBookings = bookings.filter((b) => {
      const bDate = new Date(b.createdAt);
      return bDate.toDateString() === dateStr;
    });

    const revenue = dayBookings.reduce((sum, b) => sum + (b.amount || 0), 0);
    const count = dayBookings.length;

    return {
      label: days[date.getDay()],
      revenue,
      bookings: count,
    };
  });

  const maxRevenue = Math.max(...chartData.map((d) => d.revenue), 1000);
  
  // Standardize height offsets
  const height = 140;
  const width = 480;
  const padding = 25;
  
  const points = chartData.map((d, i) => {
    const x = padding + (i * (width - padding * 2)) / 6;
    const y = height - padding - (d.revenue / maxRevenue) * (height - padding * 2);
    return { x, y, ...d };
  });

  const pathD = points.length > 0 
    ? `M ${points[0].x} ${points[0].y} ` + points.slice(1).map((p) => `L ${p.x} ${p.y}`).join(' ') 
    : '';

  const areaD = points.length > 0
    ? `${pathD} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`
    : '';

  return (
    <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-5 text-left text-xs text-slate-300 relative overflow-hidden flex flex-col justify-between">
      <div>
        <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider mb-1 font-display">7-Day Sacco Revenue (KES)</h4>
        <p className="text-[10px] text-slate-400 mb-4">Calculated from dynamic ticket channels & commuter USSD bookings.</p>
      </div>

      <div className="relative w-full h-[150px] mt-2 flex items-center justify-center">
        {chartData.every(d => d.revenue === 0) ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-450 font-mono text-[11px] gap-1">
            <span>No bookings completed on today's logs yet</span>
            <span className="text-[9px] text-blue-400 font-sans">Use the USSD caller on the right to trigger checkout!</span>
          </div>
        ) : null}

        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible">
          {/* Helper Grid Lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio, index) => {
            const y = padding + ratio * (height - padding * 2);
            return (
              <line 
                key={index} 
                x1={padding} 
                y1={y} 
                x2={width - padding} 
                y2={y} 
                stroke="white" 
                strokeOpacity="0.05" 
                strokeDasharray="4 4" 
              />
            );
          })}

          {/* Glowing Area Fill */}
          {areaD && (
            <path 
              d={areaD} 
              fill="url(#gradient-chart-blue)" 
              opacity="0.15" 
            />
          )}

          {/* High-Fidelity Trend Line */}
          {pathD && (
            <path 
              d={pathD} 
              fill="none" 
              stroke="#3b82f6" 
              strokeWidth="2.5" 
              strokeLinecap="round" 
              strokeLinejoin="round" 
              className="drop-shadow-[0_2px_8px_rgba(59,130,246,0.3)]"
            />
          )}

          {/* Interactive Plot Dots */}
          {points.map((p, i) => (
            <g key={i}>
              <circle 
                cx={p.x} 
                cy={p.y} 
                r="4" 
                fill="#3b82f6" 
                stroke="#0f172a" 
                strokeWidth="1.5" 
                className="transition hover:r-6 cursor-pointer"
              />
              {p.revenue > 0 && (
                <text 
                  x={p.x} 
                  y={p.y - 10} 
                  fill="#ffffff" 
                  fontSize="8" 
                  fontFamily="monospace" 
                  textAnchor="middle" 
                  fontWeight="bold"
                >
                  {p.revenue}
                </text>
              )}
            </g>
          ))}

          {/* Labels */}
          {points.map((p, i) => (
            <text 
              key={i} 
              x={p.x} 
              y={height - 2} 
              fill="#94a3b8" 
              fontSize="9" 
              fontFamily="monospace" 
              textAnchor="middle"
            >
              {p.label}
            </text>
          ))}

          {/* Linear Gradient Definition */}
          <defs>
            <linearGradient id="gradient-chart-blue" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    </div>
  );
}

export function SaccoPayoutEstimation({ bookings, routes, saccos }: { bookings: any[], routes: any[], saccos: any[] }) {
  // Map bookings to Saccos of their matching route
  const payoutSummary = saccos.map((sacco) => {
    const saccoRoutes = routes.filter((r) => r.saccoId === sacco.id);
    const routeIds = saccoRoutes.map((r) => r.id);
    
    const saccoBookings = bookings.filter((b) => routeIds.includes(b.trip?.routeId) || (b.route && b.route.saccoId === sacco.id));
    
    const totalAmount = saccoBookings.reduce((sum, b) => sum + (b.amount || 0), 0);
    // 5% system fee deduction for the hackathon project
    const platformFee = Math.round(totalAmount * 0.05);
    const driverPayout = totalAmount - platformFee;

    return {
      saccoName: sacco.name,
      totalAmount,
      platformFee,
      driverPayout,
      count: saccoBookings.length,
    };
  });

  return (
    <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-5 text-left text-xs text-slate-300">
      <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-4">
        <div>
          <h4 className="text-xs font-bold uppercase text-slate-300 tracking-wider font-display">Sacco Revenue Split & Payout Matrix</h4>
          <p className="text-[10px] text-slate-400 mt-0.5">Automated platform splits showing direct payout distributions minus system commissions.</p>
        </div>
        <span className="text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 p-1 px-2 rounded font-bold uppercase">5% plat fee</span>
      </div>

      <div className="space-y-3">
        {payoutSummary.length === 0 ? (
          <p className="text-slate-450 italic font-mono text-center py-4">No SACCO accounts registered for payout calculations</p>
        ) : (
          payoutSummary.map((s, idx) => (
            <div key={idx} className="p-3 bg-white/[0.02] border border-white/5 rounded-xl hover:bg-white/[0.05] transition flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <span className="font-bold text-white uppercase text-[11px] font-display">{s.saccoName}</span>
                <div className="flex items-center gap-2 text-[10px] text-slate-450 font-mono">
                  <span>{s.count} trips ticketed</span>
                  <span>•</span>
                  <span>Gross: KES {s.totalAmount}</span>
                </div>
              </div>

              <div className="flex items-center gap-4 text-right">
                <div className="font-mono">
                  <span className="text-[10px] text-slate-450 block">Platform Fee:</span>
                  <span className="text-slate-300 text-[11px] font-medium">KES {s.platformFee}</span>
                </div>
                <div className="font-mono">
                  <span className="text-[10px] text-slate-400 block font-bold text-blue-400">Net Sacco Payout:</span>
                  <span className="text-white text-xs font-extra-bold bg-blue-500/20 border border-blue-500/30 p-1 px-2 rounded">
                    KES {s.driverPayout}
                  </span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
