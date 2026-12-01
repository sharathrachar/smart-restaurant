import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Sparkles, Users } from 'lucide-react';
import { formatDuration } from '../services/api';

export const STATUS_META = {
  available: {
    label: 'Available',
    cardBg: 'bg-emerald-50/90 hover:bg-emerald-100/90',
    border: 'border-emerald-400',
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-100 text-emerald-800',
  },
  occupied: {
    label: 'Customers Seated',
    cardBg: 'bg-red-50/90 hover:bg-red-100/90',
    border: 'border-red-400',
    dot: 'bg-red-500',
    pill: 'bg-red-100 text-red-800',
  },
  needs_cleaning: {
    label: 'Needs Cleaning',
    cardBg: 'bg-orange-50/90 hover:bg-orange-100/90',
    border: 'border-orange-400',
    dot: 'bg-orange-500',
    pill: 'bg-orange-100 text-orange-800',
  },
  reserved: {
    label: 'Reserved',
    cardBg: 'bg-sky-50/90 hover:bg-sky-100/90',
    border: 'border-sky-400',
    dot: 'bg-sky-500',
    pill: 'bg-sky-100 text-sky-800',
  },
};

export default function FloorPlanCanvas({
  tables,
  selectedTableId,
  onSelectTable,
  compact = false,
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Interactive Restaurant Floor Plan</h2>
          <p className="text-xs text-slate-500">Click any table to update status, respond to guests, or mark cleaned</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
          {Object.entries(STATUS_META).map(([key, meta]) => (
            <span key={key} className="inline-flex items-center gap-1.5 text-slate-700">
              <span className={`w-2.5 h-2.5 rounded-full ${meta.dot}`} />
              {meta.label}
            </span>
          ))}
        </div>
      </div>

      <div className={`p-4 sm:p-5 bg-slate-50/70 ${compact ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4'}`}>
        {tables.map((table) => {
          const meta = STATUS_META[table.status] || STATUS_META.available;
          const isSelected = selectedTableId === table.id;
          const isOverdue = table.status === 'occupied' && table.is_waiter_overdue;

          return (
            <button
              key={table.id}
              type="button"
              onClick={() => onSelectTable && onSelectTable(table)}
              className={`text-left rounded-2xl border-2 p-4 transition-all relative ${meta.cardBg} ${meta.border} ${
                isSelected ? 'ring-4 ring-slate-900/15 scale-[1.01]' : ''
              } ${isOverdue ? 'pulse-critical' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-extrabold text-slate-900">{table.table_number}</span>
                    <span className={`w-2.5 h-2.5 rounded-full ${meta.dot}`} />
                  </div>
                  <div className="text-[11px] font-medium text-slate-500">{table.zone}</div>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/80 text-slate-700 text-xs font-semibold border border-slate-200/80">
                  <Users className="w-3 h-3" />
                  {table.status === 'occupied' ? `${table.detected_people_count || 2}/${table.capacity}` : `${table.capacity} seats`}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${meta.pill}`}>
                  {meta.label}
                </span>
                {table.detection_source && table.status === 'occupied' && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-900/10 text-slate-700 uppercase">
                    {table.detection_source === 'demo_simulated'
                      ? 'Demo Sim'
                      : table.detection_source === 'ai_yolo'
                      ? 'AI YOLO'
                      : table.detection_source}
                  </span>
                )}
              </div>

              <div className="mt-3 pt-2.5 border-t border-slate-900/10 flex items-center justify-between text-xs">
                {table.status === 'occupied' && !table.waiter_responded_at ? (
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      isOverdue ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    {isOverdue ? <AlertTriangle className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                    Wait: {formatDuration(table.waiter_waiting_seconds)}
                  </span>
                ) : table.status === 'occupied' && table.waiter_responded_at ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Waiter greeted
                  </span>
                ) : table.status === 'needs_cleaning' ? (
                  <span className="inline-flex items-center gap-1 text-orange-800 font-semibold">
                    <Sparkles className="w-3.5 h-3.5" />
                    Awaiting cleaner
                  </span>
                ) : table.status === 'reserved' ? (
                  <span className="text-sky-800 font-medium truncate">
                    {table.reserved_for || 'Reserved'}
                  </span>
                ) : (
                  <span className="text-emerald-800 font-medium">Ready to seat</span>
                )}

                {table.assigned_waiter_name && (
                  <span className="text-[11px] text-slate-600 truncate max-w-[90px]">
                    {table.assigned_waiter_name.split(' ')[0]}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
