import React, { useEffect, useState } from 'react';
import { Clock, Plus, Sparkles, Trash2, UserCheck, Users } from 'lucide-react';
import { useLiveData } from '../context/LiveDataContext';
import { apiRequest } from '../services/api';

export default function QueuePage() {
  const { queue, tables, refreshQueue, refreshTables, showToast } = useLiveData();
  const [predictions, setPredictions] = useState([]);
  const [form, setForm] = useState({ customer_name: '', party_size: 2, phone: '', preferences: '' });
  const [busy, setBusy] = useState(false);

  const loadPredictions = () => {
    apiRequest('/api/queue/availability-predictions').then(setPredictions).catch(() => {});
  };

  useEffect(() => {
    loadPredictions();
  }, [tables]);

  const handleAdd = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/queue', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      await refreshQueue();
      setForm({ customer_name: '', party_size: 2, phone: '', preferences: '' });
      showToast('Added customer group to smart queue', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSeat = async (entry) => {
    setBusy(true);
    try {
      const res = await apiRequest(`/api/queue/${entry.id}/seat`, { method: 'POST' });
      await Promise.all([refreshQueue(), refreshTables()]);
      loadPredictions();
      showToast(`Seated ${entry.customer_name} at ${res.seated_table}`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (id) => {
    try {
      await apiRequest(`/api/queue/${id}`, { method: 'DELETE' });
      await refreshQueue();
      showToast('Removed party from queue', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const availableIds = new Set(tables.filter((t) => t.status === 'available').map((t) => t.id));

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <div className="xl:col-span-2 space-y-6">
        {/* Add to Queue Form */}
        <form onSubmit={handleAdd} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-600" />
            Add Customer Group to Waiting Queue
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              required
              placeholder="Guest / Group Name"
              value={form.customer_name}
              onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
              className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              type="number"
              min={1}
              max={20}
              required
              value={form.party_size}
              onChange={(e) => setForm({ ...form, party_size: Number(e.target.value) })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              placeholder="Party size"
            />
            <select
              value={form.preferences}
              onChange={(e) => setForm({ ...form, preferences: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="">Any Zone</option>
              <option value="Window View">Window View</option>
              <option value="Main Dining">Main Dining</option>
              <option value="Patio">Patio</option>
              <option value="VIP Lounge">VIP Lounge</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              placeholder="Phone (optional)"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full sm:w-64 px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
            >
              Add & Recommend Table
            </button>
          </div>
        </form>

        {/* Active Waiting Queue */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-600" />
              Active Waiting List ({queue.length})
            </h3>
            <span className="text-xs text-slate-500">Auto-matched to optimal table capacity & wait time</span>
          </div>

          <div className="divide-y divide-slate-100">
            {queue.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">Queue is empty.</div>
            ) : (
              queue.map((entry, idx) => {
                const canSeatNow = entry.recommended_table_id && availableIds.has(entry.recommended_table_id);
                return (
                  <div key={entry.id} className="p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span className="font-bold text-slate-900">{entry.customer_name}</span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                          <Users className="w-3 h-3" />
                          {entry.party_size} guests
                        </span>
                        {entry.preferences && (
                          <span className="text-xs text-slate-500">• Prefers {entry.preferences}</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600 pl-8">
                        Recommended:{' '}
                        <span className="font-bold text-emerald-700">
                          {entry.recommended_table_number || 'Computing...'}
                        </span>
                        {entry.recommendation_reason ? ` — ${entry.recommendation_reason}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span
                        className={`px-3 py-1 rounded-xl text-xs font-bold ${
                          entry.estimated_wait_minutes === 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {entry.estimated_wait_minutes === 0
                          ? 'Ready Now'
                          : `Est. ${entry.estimated_wait_minutes} min`}
                      </span>
                      <button
                        disabled={!canSeatNow || busy}
                        onClick={() => handleSeat(entry)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold transition-colors"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Seat Party
                      </button>
                      <button
                        onClick={() => handleCancel(entry.id)}
                        title="Remove from queue"
                        className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Table Availability Forecast */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4 h-fit">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-600" />
          Next Table Availability Forecast
        </h3>
        <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
          {predictions.map((p) => (
            <div key={p.table_id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-900">
                  {p.table_number} <span className="font-normal text-slate-500">({p.capacity}p • {p.zone})</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{p.reason}</div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                  p.estimated_free_minutes === 0
                    ? 'bg-emerald-100 text-emerald-700'
                    : p.estimated_free_minutes <= 10
                    ? 'bg-orange-100 text-orange-700'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {p.estimated_free_minutes === 0 ? 'Free' : `~${p.estimated_free_minutes}m`}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
