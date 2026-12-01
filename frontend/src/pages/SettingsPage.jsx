import React, { useEffect, useState } from 'react';
import { Database, Save, Settings as SettingsIcon, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLiveData } from '../context/LiveDataContext';
import { apiRequest } from '../services/api';

export default function SettingsPage() {
  const { user } = useAuth();
  const { showToast } = useLiveData();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest('/api/settings').then(setForm).catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          restaurant_name: form.restaurant_name,
          waiter_alert_threshold_seconds: Number(form.waiter_alert_threshold_seconds),
          cleaning_avg_seconds: Number(form.cleaning_avg_seconds),
          ai_confidence_threshold: Number(form.ai_confidence_threshold),
          auto_update_tables: Boolean(form.auto_update_tables),
          demo_mode_enabled: Boolean(form.demo_mode_enabled),
        }),
      });
      setForm(updated);
      showToast('System settings saved', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!form) {
    return <div className="p-8 text-sm text-slate-500">Loading settings...</div>;
  }

  const canEdit = ['admin', 'manager'].includes(user?.role);

  return (
    <div className="max-w-3xl space-y-6">
      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
          <SettingsIcon className="w-5 h-5 text-emerald-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900">SmartTable AI Configuration</h2>
            <p className="text-xs text-slate-500">Alert SLA thresholds, AI confidence & automation toggles</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Restaurant Name</label>
            <input
              disabled={!canEdit}
              value={form.restaurant_name}
              onChange={(e) => setForm({ ...form, restaurant_name: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Waiter Critical Alert Threshold (seconds)
            </label>
            <input
              type="number"
              min={30}
              max={1800}
              disabled={!canEdit}
              value={form.waiter_alert_threshold_seconds}
              onChange={(e) => setForm({ ...form, waiter_alert_threshold_seconds: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-50"
            />
            <p className="text-[11px] text-slate-400 mt-1">Default: 300s (5 minutes)</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Average Table Cleaning Time (seconds)
            </label>
            <input
              type="number"
              min={30}
              max={1800}
              disabled={!canEdit}
              value={form.cleaning_avg_seconds}
              onChange={(e) => setForm({ ...form, cleaning_avg_seconds: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              YOLOv11 Person Confidence Threshold
            </label>
            <input
              type="number"
              step="0.05"
              min={0.1}
              max={0.95}
              disabled={!canEdit}
              value={form.ai_confidence_threshold}
              onChange={(e) => setForm({ ...form, ai_confidence_threshold: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-50"
            />
          </div>
        </div>

        <div className="space-y-3 pt-2">
          <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <div className="text-xs font-bold text-slate-900">Automatic AI Table Status Updates</div>
              <div className="text-[11px] text-slate-500">Transition tables automatically when people sit or leave</div>
            </div>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={form.auto_update_tables}
              onChange={(e) => setForm({ ...form, auto_update_tables: e.target.checked })}
              className="w-4 h-4 accent-emerald-600"
            />
          </label>
        </div>

        {canEdit && (
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Configuration'}
          </button>
        )}
      </form>

      {/* Runtime Diagnostics */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Database className="w-4 h-4 text-sky-600" />
          System Runtime & AI Engine Diagnostics
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-slate-500">Database Backend</div>
            <div className="font-bold text-slate-900 mt-1 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              {form.active_db_backend}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-slate-500">OpenCV Video Pipeline</div>
            <div className="font-bold text-slate-900 mt-1">
              {form.opencv_available ? 'Installed & Active' : 'Unavailable'}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-slate-500">YOLOv11 (Ultralytics)</div>
            <div className="font-bold text-slate-900 mt-1">
              {form.yolo_available ? 'Installed & Ready' : 'Fallback Mode'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
