import React, { useState, useEffect } from 'react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, Legend
} from 'recharts';
import { 
  TrendingUp, Download, Calendar, Filter, Award, Map, RefreshCw, AlertTriangle
} from 'lucide-react';
import { Sacco } from '../types';

interface AnalyticsViewProps {
  saccos: Sacco[];
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ saccos }) => {
  const [period, setPeriod] = useState<'day' | 'week' | 'month'>('week');
  const [selectedSacco, setSelectedSacco] = useState<string>('');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      const url = `/api/analytics/revenue?period=${period}&saccoId=${selectedSacco}`;
      const res = await fetch(url);
      if (res.ok) {
        const payload = await res.json();
        setData(payload);
      } else {
        setError('Error compiling analytical aggregates.');
      }
    } catch (e) {
      setError('Network communication failure compiling aggregates.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, [period, selectedSacco]);

  // Dynamic CSV Export
  const exportCSV = () => {
    if (!data) return;

    let csvContent = "data:text/csv;charset=utf-8,";
    
    // Header
    csvContent += "=== REVENUE OVER TIME ===\n";
    csvContent += "Date,Amount (KES)\n";
    data.revenueOverTime.forEach((row: any) => {
      csvContent += `${row.date},${row.amount}\n`;
    });

    csvContent += "\n=== REVENUE BY ROUTE ===\n";
    csvContent += "Route,Revenue (KES)\n";
    data.revenuePerRoute.forEach((row: any) => {
      csvContent += `"${row.routeName}",${row.revenue}\n`;
    });

    csvContent += "\n=== VEHICLE OCCUPANCY INDEX ===\n";
    csvContent += "Vehicle Plate,Occupancy Rate (%)\n";
    data.occupancyRate.forEach((row: any) => {
      csvContent += `${row.plate},${row.occupancy}%\n`;
    });

    csvContent += "\n=== DRIVER PERFORMANCE LEADERBOARD ===\n";
    csvContent += "Driver,Completed Trips,On-Time Rate (%),Estimated Earnings (KES)\n";
    data.driverPerformance.forEach((row: any) => {
      csvContent += `"${row.name}",${row.trips},${row.onTimeRate}%,${row.earnings}\n`;
    });

    csvContent += "\n=== PEAK DEPARTURE UTILIZATION ===\n";
    csvContent += "Hour Bucket,Bookings count\n";
    data.peakHours.forEach((row: any) => {
      csvContent += `${row.hour},${row.bookings}\n`;
    });

    // Handle character escaping for proper encoding
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    const saccoName = selectedSacco ? saccos.find(s => s.id === selectedSacco)?.name.replace(/\s+/g, '_') : 'National';
    link.setAttribute("download", `MataTu_SACCO_Analytics_${saccoName}_${period}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center p-20 text-slate-300">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-400 mb-4"></div>
        <p className="text-sm font-semibold">Aggregating real-time telemetry metrics...</p>
        <p className="text-xs text-slate-500 mt-1">Recalculating revenue routes and driver performance indexes...</p>
      </div>
    );
  }

  // Visual Palette
  const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

  return (
    <div className="space-y-6">
      {/* Filters Toolbar */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-slate-900/40 p-4 border border-white/5 rounded-2xl backdrop-blur-md">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-emerald-400" />
          <div>
            <h3 className="text-sm font-medium text-slate-200">SACCO Performance Dashboard</h3>
            <p className="text-[11px] text-slate-400 font-mono">Dynamic Aggregates Audit</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Sacco Select filtering */}
          <div className="relative">
            <select
              value={selectedSacco}
              onChange={(e) => setSelectedSacco(e.target.value)}
              className="bg-slate-950 text-xs text-slate-300 border border-white/10 rounded-xl px-3 py-1.5 outline-none hover:border-white/20 transition-all appearance-none pr-8 cursor-pointer font-medium"
            >
              <option value="">🗺️ National Aggregates (All Saccos)</option>
              {saccos.map((s) => (
                <option key={s.id} value={s.id}>🚀 {s.name}</option>
              ))}
            </select>
            <Filter className="absolute right-2.5 top-2.5 h-3.5 w-3.5 text-slate-500 pointer-events-none" />
          </div>

          {/* Time segment selection */}
          <div className="flex items-center bg-slate-950 p-1 border border-white/10 rounded-xl">
            {(['day', 'week', 'month'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1 text-xs rounded-lg transition-all capitalize font-medium ${
                  period === p
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          {/* CSV Export Button */}
          <button
            onClick={exportCSV}
            disabled={!data}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-slate-950 transition-colors rounded-xl text-xs font-bold leading-none select-none shadow-md shadow-emerald-500/10"
          >
            <Download className="h-3.5 w-3.5" /> CSV EXPORT
          </button>
        </div>
      </div>

      {error && <div className="p-3 bg-red-500/15 border border-red-500/20 text-red-400 text-xs rounded-xl">{error}</div>}

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* 1. REVENUE TIMELINE HISTOGRAM - AreaChart */}
          <div className="lg:col-span-8 bg-slate-900/30 border border-white/5 p-5 rounded-2xl flex flex-col justify-between">
            <div className="mb-4">
              <span className="text-[10px] uppercase font-bold tracking-widest text-emerald-400 font-mono">Financial Velocity</span>
              <h4 className="text-sm font-medium text-slate-200">Revenue Performance Over Time</h4>
            </div>
            <div className="h-64 w-full font-mono text-xs">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.revenueOverTime}>
                  <defs>
                    <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.25}/>
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={10} tickFormatter={(val) => `KES ${val}`} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#ffffff15', borderRadius: '12px' }}
                    labelStyle={{ color: '#fff', fontWeight: 'bold' }}
                    itemStyle={{ color: '#10b981' }}
                  />
                  <Area type="monotone" dataKey="amount" stroke="#10b981" fillOpacity={1} fill="url(#colorRevenue)" strokeWidth={2} name="Revenue (KES)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 2. REVENUE PIE BY ROUTE - PieChart */}
          <div className="lg:col-span-4 bg-slate-900/30 border border-white/5 p-5 rounded-2xl flex flex-col justify-between">
            <div>
              <span className="text-[10px] uppercase font-bold tracking-widest text-blue-400 font-mono">Route Efficiency</span>
              <h4 className="text-sm font-medium text-slate-200">Revenue Contribution per Route</h4>
            </div>
            <div className="h-56 w-full flex items-center justify-center">
              <ResponsiveContainer width="100%" height={100}>
                <PieChart>
                  <Pie
                    data={data.revenuePerRoute}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={65}
                    paddingAngle={3}
                    dataKey="revenue"
                    nameKey="routeName"
                  >
                    {data.revenuePerRoute.map((entry: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#ffffff15', borderRadius: '12px' }}
                    itemStyle={{ color: '#fff' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5 mt-2 max-h-24 overflow-y-auto font-mono text-[9px] text-slate-300">
              {data.revenuePerRoute.map((row: any, idx: number) => (
                <div key={`legend-${idx}`} className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: COLORS[idx % COLORS.length] }}></span>
                    <span className="truncate max-w-[120px]">{row.routeName}</span>
                  </div>
                  <span className="font-bold text-slate-400">KES {row.revenue}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 3. PEAK DEPARTURE BUSY TIMES - BarChart */}
          <div className="lg:col-span-6 bg-slate-900/30 border border-white/5 p-5 rounded-2xl">
            <div className="mb-4">
              <span className="text-[10px] uppercase font-bold tracking-widest text-amber-400 font-mono">Peak Utilization Hours</span>
              <h4 className="text-sm font-medium text-slate-200">Commuter Demand Heatmap Bucket</h4>
            </div>
            <div className="h-56 w-full font-mono text-xs">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.peakHours}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" />
                  <XAxis dataKey="hour" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={10} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#ffffff15', borderRadius: '12px' }}
                    itemStyle={{ color: '#f59e0b' }}
                  />
                  <Bar dataKey="bookings" fill="#f59e0b" radius={[4, 4, 0, 0]} name="Ticket Purchases" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 4. DRIVER PERFORMANCE TABLE & EARNINGS - BarChart */}
          <div className="lg:col-span-6 bg-slate-900/30 border border-white/5 p-5 rounded-2xl flex flex-col justify-between">
            <div className="mb-4">
              <span className="text-[10px] uppercase font-bold tracking-widest text-violet-400 font-mono">Operations Audit</span>
              <h4 className="text-sm font-medium text-slate-200">Driver Performance Leaderboard</h4>
            </div>
            <div className="h-56 overflow-y-auto space-y-2">
              {data.driverPerformance.map((driver: any, idx: number) => (
                <div key={`perf-${idx}`} className="bg-slate-950/40 p-3 rounded-xl border border-white/5 hover:border-white/15 transition-all flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-slate-800 border border-white/10 flex items-center justify-center font-bold text-xs text-indigo-400">
                      #{idx + 1}
                    </div>
                    <div>
                      <h5 className="text-xs font-bold text-slate-200">{driver.name}</h5>
                      <span className="text-[9px] font-mono text-slate-500 font-bold uppercase tracking-wider">On-time: {driver.onTimeRate}%</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold font-mono text-emerald-400">KES {driver.earnings}</div>
                    <div className="text-[9px] font-mono text-slate-500 font-bold uppercase tracking-wider">{driver.trips} Trips Completed</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 5. CANCELLATION RATIO BY ROUTE & VEHICLE OCCUPANCY INDEX */}
          <div className="lg:col-span-12 grid grid-cols-1 md:grid-cols-2 gap-6">
            
            <div className="bg-slate-900/30 border border-white/5 p-5 rounded-2xl">
              <div className="mb-4">
                <span className="text-[10px] uppercase font-bold tracking-widest text-rose-400 font-mono">Disruption Index</span>
                <h4 className="text-sm font-medium text-slate-200">Cancellation Rate Map per Route</h4>
              </div>
              <div className="space-y-3 font-mono text-xs">
                {data.cancellationRates.map((row: any, idx: number) => (
                  <div key={`cancel-${idx}`} className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-300">
                      <span>{row.routeName}</span>
                      <span className="font-bold text-rose-400">{row.cancellationRate}%</span>
                    </div>
                    <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-white/5">
                      <div 
                        className="bg-gradient-to-r from-rose-500/40 to-rose-500 h-full rounded-full transition-all duration-500"
                        style={{ width: `${row.cancellationRate}%` }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-slate-900/30 border border-white/5 p-5 rounded-2xl">
              <div className="mb-4">
                <span className="text-[10px] uppercase font-bold tracking-widest text-teal-400 font-mono">Capacity Optimization</span>
                <h4 className="text-sm font-medium text-slate-200">Average Vehicle Seat Occupancy Rate</h4>
              </div>
              <div className="space-y-3 font-mono text-xs">
                {data.occupancyRate.map((row: any, idx: number) => (
                  <div key={`occupancy-${idx}`} className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span className="text-slate-200 font-bold">{row.plate}</span>
                      <span className="font-bold text-emerald-400">{row.occupancy}%</span>
                    </div>
                    <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-white/5">
                      <div 
                        className="bg-gradient-to-r from-emerald-500/45 to-emerald-500 h-full rounded-full transition-all duration-500"
                        style={{ width: `${row.occupancy}%` }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>

        </div>
      )}
    </div>
  );
};
