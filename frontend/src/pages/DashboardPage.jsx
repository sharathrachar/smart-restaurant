import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Clock,
  Sparkles,
  Users,
  Utensils,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import FloorPlanCanvas from '../components/FloorPlanCanvas';
import TableActionPanel from '../components/TableActionPanel';
import { useLiveData } from '../context/LiveDataContext';
import { apiRequest, formatDuration } from '../services/api';

export default function DashboardPage({ onNavigate }) {
  const { tables, activeAlerts, queue, refreshAlerts, refreshTables, showToast } = useLiveData();
  const [selectedTable, setSelectedTable] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [prediction, setPrediction] = useState(null);

  useEffect(() => {
    apiRequest('/api/analytics?range_mode=weekly').then(setAnalytics).catch(() => {});
    apiRequest('/api/analytics/predictions?day_offset=0').then(setPrediction).catch(() => {});
  }, []);

  const currentSelected = selectedTable ? tables.find((t) => t.id === selectedTable.id) || null : null;

  const totalTables = tables.length;
  const availableCount = tables.filter((t) => t.status === 'available').length;
  const occupiedCount = tables.filter((t) => t.status === 'occupied').length;
  const cleaningCount = tables.filter((t) => t.status === 'needs_cleaning').length;
  const reservedCount = tables.filter((t) => t.status === 'reserved').length;

  const resolveAlert = async (alertId) => {
    try {
      await apiRequest(`/api/alerts/${alertId}/resolve`, { method: 'POST' });
      await Promise.all([refreshAlerts(), refreshTables()]);
      showToast('Alert marked resolved', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const kpis = [
    {
      label: 'Total Tables',
      value: totalTables,
      sub: `${reservedCount} reserved`,
      icon: Utensils,
      accent: 'bg-slate-100 text-slate-700',
    },
    {
      label: 'Available Now',
      value: availableCount,
      sub: 'Ready for seating',
      icon: CheckCircle2,
      accent: 'bg-emerald-100 text-emerald-700',
    },
    {
      label: 'Customers Seated',
      value: occupiedCount,
      sub: `${Math.round((occupiedCount / Math.max(1, totalTables)) * 100)}% live occupancy`,
      icon: Users,
      accent: 'bg-red-100 text-red-700',
    },
    {
      label: 'Needs Cleaning',
      value: cleaningCount,
      sub: 'Awaiting sanitization',
      icon: Sparkles,
      accent: 'bg-orange-100 text-orange-700',
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{kpi.label}</p>
                <p className="text-3xl font-extrabold text-slate-900 mt-1.5">{kpi.value}</p>
                <p className="text-xs text-slate-500 mt-1">{kpi.sub}</p>
              </div>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${kpi.accent}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Floor Plan + Action / Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <FloorPlanCanvas
            tables={tables}
            selectedTableId={currentSelected?.id}
            onSelectTable={(t) => setSelectedTable(t)}
            compact
          />

          {/* Peak Hours Mini Chart */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Peak Restaurant Hours (7-Day Occupancy)</h3>
                <p className="text-xs text-slate-500">Historical hourly demand distribution</p>
              </div>
              <button
                onClick={() => onNavigate('analytics')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700"
              >
                Full Analytics <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.peak_hours_chart || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} unit="%" />
                  <Tooltip />
                  <Bar dataKey="occupancy_pct" name="Occupancy %" fill="#0F172A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Right Sidebar Widgets */}
        <div className="space-y-6">
          {currentSelected && (
            <TableActionPanel table={currentSelected} onClose={() => setSelectedTable(null)} />
          )}

          {/* Active Alerts & Waiter Response Tracker */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-red-500" />
                <h3 className="text-sm font-bold text-slate-900">Live Alerts ({activeAlerts.length})</h3>
              </div>
              <button
                onClick={() => onNavigate('alerts')}
                className="text-xs font-semibold text-sky-600 hover:text-sky-700"
              >
                View All
              </button>
            </div>
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {activeAlerts.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  All waiter responses & cleaning tasks are up to date.
                </div>
              ) : (
                activeAlerts.slice(0, 5).map((al) => (
                  <div key={al.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase ${
                          al.severity === 'critical'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-orange-100 text-orange-700'
                        }`}
                      >
                        <AlertTriangle className="w-3 h-3" />
                        {al.table_number}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {formatDuration(al.waiting_seconds)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">{al.message}</p>
                    <button
                      onClick={() => resolveAlert(al.id)}
                      className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
                    >
                      Mark Resolved →
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Smart Queue Summary */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-sky-600" />
                <h3 className="text-sm font-bold text-slate-900">Waiting Queue ({queue.length})</h3>
              </div>
              <button
                onClick={() => onNavigate('queue')}
                className="text-xs font-semibold text-sky-600 hover:text-sky-700"
              >
                Manage
              </button>
            </div>
            {queue.length === 0 ? (
              <p className="text-xs text-slate-500">No parties currently waiting.</p>
            ) : (
              <div className="space-y-2">
                {queue.slice(0, 3).map((q) => (
                  <div key={q.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {q.customer_name} ({q.party_size}p)
                      </div>
                      <div className="text-slate-500">
                        Best match: <span className="font-semibold text-emerald-700">{q.recommended_table_number || 'TBD'}</span>
                      </div>
                    </div>
                    <span className="px-2 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-700">
                      {q.estimated_wait_minutes === 0 ? 'Ready' : `~${q.estimated_wait_minutes}m`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* AI Staffing Prediction Card */}
          {prediction && (
            <div className="bg-[#0F172A] text-white rounded-2xl p-5 shadow-md space-y-3">
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider">
                <Sparkles className="w-4 h-4" />
                AI Demand Forecast ({prediction.day_name})
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-800/80 p-3">
                  <div className="text-[11px] text-slate-400">Predicted Peak</div>
                  <div className="text-lg font-bold text-white">{prediction.peak_predicted_hour}</div>
                  <div className="text-[11px] text-emerald-400">{prediction.peak_predicted_occupancy_pct}% full</div>
                </div>
                <div className="rounded-xl bg-slate-800/80 p-3">
                  <div className="text-[11px] text-slate-400">Waiters Needed</div>
                  <div className="text-lg font-bold text-white">{prediction.peak_recommended_waiters} staff</div>
                  <div className="text-[11px] text-sky-400">{prediction.currently_on_duty_waiters} on duty now</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
