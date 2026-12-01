import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  LogOut,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, formatDuration } from '../services/api';
import { useLiveData } from '../context/LiveDataContext';
import { STATUS_META } from './FloorPlanCanvas';

export default function TableActionPanel({ table, onClose }) {
  const { staff, refreshTables, refreshAlerts, refreshQueue, refreshTasks, showToast } = useLiveData();
  const [busy, setBusy] = useState(false);
  const [partySize, setPartySize] = useState(table?.capacity ? Math.min(2, table.capacity) : 2);
  const [reservedFor, setReservedFor] = useState('');

  if (!table) return null;
  const meta = STATUS_META[table.status] || STATUS_META.available;
  const waiters = staff.filter((s) => s.role === 'waiter');

  const runAction = async (fn, successMsg) => {
    setBusy(true);
    try {
      await fn();
      await Promise.all([refreshTables(), refreshAlerts(), refreshQueue(), refreshTasks()]);
      if (successMsg) showToast(successMsg, 'success');
    } catch (err) {
      showToast(err.message || 'Action failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-5 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-lg font-extrabold text-slate-900">{table.table_number}</h3>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.pill}`}>
              {meta.label}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {table.zone} • Capacity {table.capacity} seats • Source: {table.detection_source}
          </p>
        </div>
        {onClose && (
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {table.status === 'occupied' && (
        <div
          className={`rounded-xl p-3.5 border text-xs space-y-1.5 ${
            table.is_waiter_overdue
              ? 'bg-red-50 border-red-200 text-red-800'
              : table.waiter_responded_at
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          <div className="flex items-center justify-between font-semibold">
            <span className="inline-flex items-center gap-1.5">
              {table.waiter_responded_at ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : table.is_waiter_overdue ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <Clock className="w-4 h-4" />
              )}
              {table.waiter_responded_at
                ? 'Waiter has greeted this table'
                : table.is_waiter_overdue
                ? 'CRITICAL: Waiter response > 5 minutes!'
                : 'Waiting for waiter check-in'}
            </span>
            {!table.waiter_responded_at && (
              <span className="font-mono font-bold">{formatDuration(table.waiter_waiting_seconds)}</span>
            )}
          </div>
          <div>Detected guests: {table.detected_people_count || 0}</div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {table.status === 'available' || table.status === 'reserved' ? (
          <>
            <div className="sm:col-span-2 flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600 shrink-0">Party Size:</label>
              <input
                type="number"
                min={1}
                max={table.capacity}
                value={partySize}
                onChange={(e) => setPartySize(Number(e.target.value) || 2)}
                className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-200 text-sm"
              />
              <button
                disabled={busy}
                onClick={() =>
                  runAction(
                    () =>
                      apiRequest(`/api/tables/${table.id}/status`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: 'occupied', party_size: partySize, detection_source: 'manual' }),
                      }),
                    `${table.table_number} marked as Occupied`
                  )
                }
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Users className="w-3.5 h-3.5" />
                Seat Customers
              </button>
            </div>
            {table.status === 'available' && (
              <div className="sm:col-span-2 flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Guest name for reservation..."
                  value={reservedFor}
                  onChange={(e) => setReservedFor(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                />
                <button
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () =>
                        apiRequest(`/api/tables/${table.id}/status`, {
                          method: 'PATCH',
                          body: JSON.stringify({
                            status: 'reserved',
                            reserved_for: reservedFor || 'Walk-in Reservation',
                          }),
                        }),
                      `${table.table_number} reserved`
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  Reserve
                </button>
              </div>
            )}
          </>
        ) : null}

        {table.status === 'occupied' && (
          <>
            {!table.waiter_responded_at && (
              <button
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => apiRequest(`/api/tables/${table.id}/waiter-responded`, { method: 'POST' }),
                    `Waiter response logged for ${table.table_number}`
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                <UserCheck className="w-4 h-4" />
                Mark Waiter Responded
              </button>
            )}
            <button
              disabled={busy}
              onClick={() =>
                runAction(
                  () =>
                    apiRequest(`/api/tables/${table.id}/status`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status: 'needs_cleaning', detection_source: 'manual' }),
                    }),
                  `${table.table_number} marked Needs Cleaning`
                )
              }
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold disabled:opacity-50"
            >
              <LogOut className="w-4 h-4" />
              Guests Left (Needs Cleaning)
            </button>
            {!table.is_waiter_overdue && !table.waiter_responded_at && (
              <button
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => apiRequest(`/api/alerts/simulate-overdue/${table.id}`, { method: 'POST' }),
                    `Simulated 5+ min critical alert on ${table.table_number}`
                  )
                }
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Demo: Fast-Forward 6m Waiter Overdue Alert
              </button>
            )}
          </>
        )}

        {table.status === 'needs_cleaning' && (
          <button
            disabled={busy}
            onClick={() =>
              runAction(
                () => apiRequest(`/api/tables/${table.id}/mark-cleaned`, { method: 'POST' }),
                `${table.table_number} cleaned & now Available!`
              )
            }
            className="sm:col-span-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            Mark Table as Cleaned → Make Available
          </button>
        )}

        {table.status === 'reserved' && (
          <button
            disabled={busy}
            onClick={() =>
              runAction(
                () =>
                  apiRequest(`/api/tables/${table.id}/status`, {
                    method: 'PATCH',
                    body: JSON.stringify({ status: 'available' }),
                  }),
                `Reservation released on ${table.table_number}`
              )
            }
            className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            Release Reservation
          </button>
        )}
      </div>

      {waiters.length > 0 && (
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <label className="text-xs font-medium text-slate-600">Assigned Waiter:</label>
          <select
            value={table.assigned_waiter_id || ''}
            disabled={busy}
            onChange={(e) =>
              runAction(
                () =>
                  apiRequest(`/api/tables/${table.id}/assign-waiter`, {
                    method: 'PATCH',
                    body: JSON.stringify({ waiter_id: e.target.value ? Number(e.target.value) : null }),
                  }),
                `Updated waiter assignment for ${table.table_number}`
              )
            }
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
          >
            <option value="">Unassigned</option>
            {waiters.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
