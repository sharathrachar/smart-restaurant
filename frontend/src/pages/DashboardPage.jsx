import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  ClipboardList,
  Clock,
  Sparkles,
  UserCheck,
  Users,
  Utensils,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import FloorPlanCanvas from '../components/FloorPlanCanvas';
import TableActionPanel from '../components/TableActionPanel';
import { useAuth } from '../context/AuthContext';
import { useLiveData } from '../context/LiveDataContext';
import { apiRequest, formatDuration } from '../services/api';

export default function DashboardPage({ onNavigate }) {
  const { user } = useAuth();
  const { tables, activeAlerts, queue, tasks, refreshAlerts, refreshTables, refreshTasks, showToast } = useLiveData();
  const [selectedTable, setSelectedTable] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [waiterScope, setWaiterScope] = useState('mine');

  const role = user?.role || 'waiter';
  const isManagerial = role === 'admin' || role === 'manager';

  useEffect(() => {
    if (!isManagerial) return;
    apiRequest('/api/analytics?range_mode=weekly').then(setAnalytics).catch(() => {});
    apiRequest('/api/analytics/predictions?day_offset=0').then(setPrediction).catch(() => {});
  }, [isManagerial]);

  const currentSelected = selectedTable ? tables.find((t) => t.id === selectedTable.id) || null : null;

  const totalTables = tables.length;
  const availableCount = tables.filter((t) => t.status === 'available').length;
  const occupiedCount = tables.filter((t) => t.status === 'occupied').length;
  const cleaningCount = tables.filter((t) => t.status === 'needs_cleaning').length;
  const reservedCount = tables.filter((t) => t.status === 'reserved').length;

  const myTasks = tasks.filter((t) => t.assigned_to_id === user?.id && t.status !== 'completed');
  const myTables = tables.filter((t) => t.assigned_waiter_id === user?.id);

  const resolveAlert = async (alertId) => {
    try {
      await apiRequest(`/api/alerts/${alertId}/resolve`, { method: 'POST' });
      await Promise.all([refreshAlerts(), refreshTables(), refreshTasks()]);
      showToast('Alert marked resolved', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const markWaiterResponded = async (tableId, tableNumber) => {
    try {
      await apiRequest(`/api/tables/${tableId}/waiter-responded`, { method: 'POST' });
      await Promise.all([refreshAlerts(), refreshTables(), refreshTasks()]);
      showToast(`Greeted guests at ${tableNumber}`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const markTableCleaned = async (tableId, tableNumber) => {
    try {
      await apiRequest(`/api/tables/${tableId}/mark-cleaned`, { method: 'POST' });
      await Promise.all([refreshAlerts(), refreshTables(), refreshTasks()]);
      showToast(`${tableNumber} marked Cleaned → Available`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const completeTask = async (taskId) => {
    try {
      await apiRequest(`/api/staff/tasks/${taskId}/complete`, { method: 'POST' });
      await refreshTasks();
      showToast('Task completed', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // ==================== WAITER DASHBOARD ====================
  if (role === 'waiter') {
    const myOccupied = myTables.filter((t) => t.status === 'occupied');
    const awaitingGreeting = myOccupied.filter((t) => !t.waiter_responded_at);
    const overdueCount = awaitingGreeting.filter((t) => t.is_waiter_overdue).length;
    const shownTables = waiterScope === 'mine' && myTables.length > 0 ? myTables : tables;
    const waiterAlerts = activeAlerts.filter(
      (a) => a.alert_type === 'waiter_response_overdue' || a.assigned_staff_id === user?.id
    );

    const waiterKpis = [
      { label: 'My Assigned Tables', value: myTables.length, sub: `${myOccupied.length} currently seated`, icon: Utensils, accent: 'bg-sky-100 text-sky-700' },
      { label: 'Awaiting Greeting', value: awaitingGreeting.length, sub: '5-min SLA target', icon: Clock, accent: 'bg-amber-100 text-amber-700' },
      { label: 'Critical >5m Alerts', value: overdueCount, sub: 'Immediate attention', icon: AlertTriangle, accent: 'bg-red-100 text-red-700' },
      { label: 'My Pending Tasks', value: myTasks.length, sub: 'Assigned service tasks', icon: ClipboardList, accent: 'bg-emerald-100 text-emerald-700' },
    ];

    return (
      <div className="space-y-6">
        <div className="rounded-2xl bg-[#0F172A] text-white p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-400">Waiter Service Workspace</div>
            <h2 className="text-xl font-bold mt-0.5">Welcome back, {user?.name}</h2>
            <p className="text-xs text-slate-400 mt-0.5">Track your assigned tables, greet newly seated guests within 5 minutes, and complete service tasks.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setWaiterScope('mine')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${waiterScope === 'mine' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
            >
              My Tables ({myTables.length})
            </button>
            <button
              onClick={() => setWaiterScope('all')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${waiterScope === 'all' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
            >
              All Tables ({totalTables})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {waiterKpis.map((kpi) => {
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

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2">
            <FloorPlanCanvas
              tables={shownTables}
              selectedTableId={currentSelected?.id}
              onSelectTable={(t) => setSelectedTable(t)}
              compact
            />
          </div>

          <div className="space-y-5">
            {currentSelected && <TableActionPanel table={currentSelected} onClose={() => setSelectedTable(null)} />}

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-600" />
                  Tables Needing Greeting ({awaitingGreeting.length})
                </h3>
              </div>
              {awaitingGreeting.length === 0 ? (
                <p className="text-xs text-slate-500">All your seated tables have been greeted.</p>
              ) : (
                <div className="space-y-2.5">
                  {awaitingGreeting.map((t) => (
                    <div key={t.id} className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${t.is_waiter_overdue ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'}`}>
                      <div>
                        <div className="text-xs font-bold text-slate-900">{t.table_number} • {t.zone}</div>
                        <div className="text-[11px] font-mono text-slate-600">Waiting {formatDuration(t.waiter_waiting_seconds)}</div>
                      </div>
                      <button
                        onClick={() => markWaiterResponded(t.id, t.table_number)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        Greeted
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-sky-600" />
                  My Tasks ({myTasks.length})
                </h3>
                <button onClick={() => onNavigate('staff')} className="text-xs font-semibold text-sky-600">View All</button>
              </div>
              {myTasks.length === 0 ? (
                <p className="text-xs text-slate-500">No pending tasks assigned to you.</p>
              ) : (
                <div className="space-y-2">
                  {myTasks.slice(0, 4).map((task) => (
                    <div key={task.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{task.title}</div>
                        <div className="text-[11px] text-slate-500 capitalize">{task.priority} priority</div>
                      </div>
                      <button
                        onClick={() => completeTask(task.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#0F172A] text-white text-[11px] font-semibold shrink-0"
                      >
                        Done
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {waiterAlerts.length > 0 && (
              <div className="bg-white rounded-2xl border border-red-200 p-5 shadow-sm space-y-2.5">
                <h3 className="text-sm font-bold text-red-700 flex items-center gap-2">
                  <Bell className="w-4 h-4" />
                  Active Waiter Alerts ({waiterAlerts.length})
                </h3>
                {waiterAlerts.slice(0, 3).map((al) => (
                  <div key={al.id} className="text-xs bg-red-50 rounded-xl p-3 space-y-1.5">
                    <div className="font-bold text-red-900">{al.table_number} • {formatDuration(al.waiting_seconds)}</div>
                    <p className="text-red-800">{al.message}</p>
                    <button onClick={() => resolveAlert(al.id)} className="font-semibold text-emerald-700">
                      Resolve Alert →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== CLEANING STAFF DASHBOARD ====================
  if (role === 'cleaning') {
    const dirtyTables = tables.filter((t) => t.status === 'needs_cleaning');
    const cleanAlerts = activeAlerts.filter((a) => a.alert_type === 'cleaning_required');

    const cleaningKpis = [
      { label: 'Needs Cleaning', value: dirtyTables.length, sub: 'Priority sanitization', icon: Sparkles, accent: 'bg-orange-100 text-orange-700' },
      { label: 'Cleaning Alerts', value: cleanAlerts.length, sub: 'Active notifications', icon: Bell, accent: 'bg-red-100 text-red-700' },
      { label: 'My Pending Tasks', value: myTasks.length, sub: 'Assigned to you', icon: ClipboardList, accent: 'bg-sky-100 text-sky-700' },
      { label: 'Ready Tables', value: availableCount, sub: 'Clean & available', icon: CheckCircle2, accent: 'bg-emerald-100 text-emerald-700' },
    ];

    return (
      <div className="space-y-6">
        <div className="rounded-2xl bg-[#0F172A] text-white p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-orange-400">Sanitization & Reset Workspace</div>
            <h2 className="text-xl font-bold mt-0.5">Welcome back, {user?.name}</h2>
            <p className="text-xs text-slate-400 mt-0.5">Sanitize vacated tables and mark them as Cleaned so hosts can seat waiting guests.</p>
          </div>
          <button
            onClick={() => onNavigate('alerts')}
            className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-slate-950 text-xs font-bold"
          >
            View Cleaning Queue ({dirtyTables.length})
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {cleaningKpis.map((kpi) => {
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

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2">
            <FloorPlanCanvas
              tables={tables}
              selectedTableId={currentSelected?.id}
              onSelectTable={(t) => setSelectedTable(t)}
              compact
            />
          </div>

          <div className="space-y-5">
            {currentSelected && <TableActionPanel table={currentSelected} onClose={() => setSelectedTable(null)} />}

            <div className="bg-white rounded-2xl border border-orange-200 p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-orange-500" />
                Priority Tables to Clean ({dirtyTables.length})
              </h3>
              {dirtyTables.length === 0 ? (
                <p className="text-xs text-slate-500">All tables are currently clean!</p>
              ) : (
                <div className="space-y-2.5">
                  {dirtyTables.map((t) => (
                    <div key={t.id} className="p-3.5 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900">{t.table_number}</div>
                        <div className="text-xs text-orange-800">{t.zone} • {t.capacity} seats</div>
                      </div>
                      <button
                        onClick={() => markTableCleaned(t.id, t.table_number)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0"
                      >
                        Mark Cleaned
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-sky-600" />
                  My Cleaning Tasks ({myTasks.length})
                </h3>
                <button onClick={() => onNavigate('staff')} className="text-xs font-semibold text-sky-600">View All</button>
              </div>
              {myTasks.length === 0 ? (
                <p className="text-xs text-slate-500">No pending cleaning tasks assigned.</p>
              ) : (
                <div className="space-y-2">
                  {myTasks.map((task) => (
                    <div key={task.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{task.title}</div>
                        <div className="text-[11px] text-slate-500">{task.description}</div>
                      </div>
                      <button
                        onClick={() => completeTask(task.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#0F172A] text-white text-[11px] font-semibold shrink-0"
                      >
                        Done
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== ADMIN & MANAGER DASHBOARD ====================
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
