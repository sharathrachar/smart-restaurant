import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useLiveData } from '../context/LiveDataContext';
import { apiRequest, formatDuration } from '../services/api';

export default function AlertsPage() {
  const { alerts, tables, refreshAlerts, refreshTables, refreshTasks, showToast } = useLiveData();
  const [filter, setFilter] = useState('active');
  const [busyId, setBusyId] = useState(null);

  const visibleAlerts = alerts.filter((a) => (filter === 'all' ? true : a.status === filter));
  const occupiedTables = tables.filter((t) => t.status === 'occupied' && !t.waiter_responded_at);
  const cleaningTables = tables.filter((t) => t.status === 'needs_cleaning');

  const resolveAlert = async (id) => {
    setBusyId(id);
    try {
      await apiRequest(`/api/alerts/${id}/resolve`, { method: 'POST' });
      await Promise.all([refreshAlerts(), refreshTables(), refreshTasks()]);
      showToast('Alert resolved & waiter response logged', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const markCleaned = async (tableId, tableNumber) => {
    setBusyId(`clean-${tableId}`);
    try {
      await apiRequest(`/api/tables/${tableId}/mark-cleaned`, { method: 'POST' });
      await Promise.all([refreshAlerts(), refreshTables(), refreshTasks()]);
      showToast(`${tableNumber} marked Cleaned → Available`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const simulateOverdue = async () => {
    const candidate = tables.find((t) => t.status === 'occupied') || tables[0];
    if (!candidate) return;
    try {
      const res = await apiRequest(`/api/alerts/simulate-overdue/${candidate.id}`, { method: 'POST' });
      await Promise.all([refreshAlerts(), refreshTables()]);
      showToast(res.message, 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {['active', 'resolved', 'all'].map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize ${
                filter === tab ? 'bg-[#0F172A] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab} ({tab === 'all' ? alerts.length : alerts.filter((a) => a.status === tab).length})
            </button>
          ))}
        </div>
        <button
          onClick={simulateOverdue}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-semibold"
        >
          <Zap className="w-3.5 h-3.5" />
          Demo: Trigger 5-Min Critical Waiter Alert
        </button>
      </div>

      {/* Live Waiter Timers + Cleaning Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              Waiter Response Tracker (5-Min SLA)
            </h3>
            <span className="text-xs text-slate-500">{occupiedTables.length} awaiting greeting</span>
          </div>
          {occupiedTables.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">All seated tables have been greeted by a waiter.</p>
          ) : (
            <div className="space-y-2.5">
              {occupiedTables.map((t) => (
                <div
                  key={t.id}
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                    t.is_waiter_overdue ? 'bg-red-50 border-red-300' : 'bg-amber-50/70 border-amber-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{t.table_number}</span>
                      {t.is_waiter_overdue && (
                        <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold uppercase">
                          Critical &gt; 5m
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      Waiting: <span className="font-mono font-bold">{formatDuration(t.waiter_waiting_seconds)}</span>
                      {t.assigned_waiter_name ? ` • Waiter: ${t.assigned_waiter_name}` : ''}
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      await apiRequest(`/api/tables/${t.id}/waiter-responded`, { method: 'POST' });
                      await Promise.all([refreshAlerts(), refreshTables()]);
                      showToast(`Waiter responded at ${t.table_number}`, 'success');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0"
                  >
                    Mark Responded
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-orange-500" />
              Table Cleaning Management
            </h3>
            <span className="text-xs text-slate-500">{cleaningTables.length} need cleaning</span>
          </div>
          {cleaningTables.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No tables currently awaiting cleaning.</p>
          ) : (
            <div className="space-y-2.5">
              {cleaningTables.map((t) => (
                <div
                  key={t.id}
                  className="p-3.5 rounded-xl border border-orange-200 bg-orange-50/70 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-sm text-slate-900">{t.table_number} • {t.zone}</div>
                    <div className="text-xs text-orange-800 mt-0.5">
                      Status: Needs Cleaning (cannot seat until marked cleaned)
                    </div>
                  </div>
                  <button
                    disabled={busyId === `clean-${t.id}`}
                    onClick={() => markCleaned(t.id, t.table_number)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0"
                  >
                    Mark Cleaned
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Alert Feed */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <Bell className="w-4 h-4 text-slate-700" />
          <h3 className="text-sm font-bold text-slate-900">Alerts & Notifications Log</h3>
        </div>
        <div className="divide-y divide-slate-100">
          {visibleAlerts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No alerts matching this filter.</div>
          ) : (
            visibleAlerts.map((al) => (
              <div key={al.id} className="p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      al.status === 'resolved'
                        ? 'bg-emerald-100 text-emerald-700'
                        : al.severity === 'critical'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-orange-100 text-orange-700'
                    }`}
                  >
                    {al.status === 'resolved' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{al.table_number}</span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          al.severity === 'critical'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-orange-100 text-orange-700'
                        }`}
                      >
                        {al.alert_type.replace(/_/g, ' ')}
                      </span>
                      <span className="text-xs font-mono text-slate-500">
                        Duration: {formatDuration(al.waiting_seconds)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{al.message}</p>
                  </div>
                </div>

                {al.status === 'active' ? (
                  <button
                    disabled={busyId === al.id}
                    onClick={() => resolveAlert(al.id)}
                    className="px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    Mark Resolved
                  </button>
                ) : (
                  <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                    Resolved
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
