import React, { useEffect, useState } from 'react';
import { BarChart3, Sparkles, TrendingUp, Users } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../services/api';

export default function AnalyticsPage() {
  const [rangeMode, setRangeMode] = useState('weekly');
  const [dayOffset, setDayOffset] = useState(0);
  const [analytics, setAnalytics] = useState(null);
  const [prediction, setPrediction] = useState(null);

  useEffect(() => {
    apiRequest(`/api/analytics?range_mode=${rangeMode}`).then(setAnalytics).catch(() => {});
  }, [rangeMode]);

  useEffect(() => {
    apiRequest(`/api/analytics/predictions?day_offset=${dayOffset}`).then(setPrediction).catch(() => {});
  }, [dayOffset]);

  const s = analytics?.summary;

  return (
    <div className="space-y-6">
      {/* Range Toggle */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-emerald-600" />
          <h2 className="text-sm font-bold text-slate-900">Restaurant Performance & AI Forecasting</h2>
        </div>
        <div className="flex items-center gap-2">
          {['weekly', 'monthly'].map((r) => (
            <button
              key={r}
              onClick={() => setRangeMode(r)}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold capitalize ${
                rangeMode === r ? 'bg-[#0F172A] text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {r} Report
            </button>
          ))}
        </div>
      </div>

      {/* Summary KPIs */}
      {s && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold">Peak Hour</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{s.peak_hour}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold">Avg Wait Time</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{s.avg_wait_minutes} min</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold">Avg Occupancy</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{s.avg_occupancy_minutes} min</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold">Waiter SLA (&lt;5m)</div>
            <div className="text-2xl font-extrabold text-emerald-600 mt-1">{s.waiter_sla_pct}%</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold">Table Utilization</div>
            <div className="text-2xl font-extrabold text-sky-600 mt-1">{s.table_utilization_pct}%</div>
          </div>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Peak Restaurant Hours & Covers</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics?.peak_hours_chart || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="hour" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="occupancy_pct" name="Occupancy %" fill="#0F172A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="covers" name="Total Guests" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-4">
            {rangeMode === 'weekly' ? '7-Day' : '30-Day'} Utilization & Wait Time Trend
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics?.trend_chart || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="utilization_pct"
                  name="Utilization %"
                  stroke="#0284C7"
                  fill="#BAE6FD"
                />
                <Area
                  type="monotone"
                  dataKey="avg_wait_min"
                  name="Avg Wait (min)"
                  stroke="#F97316"
                  fill="#FED7AA"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* AI Prediction Section */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-600" />
              AI Demand & Waiter Staffing Prediction
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{prediction?.model_notes}</p>
          </div>
          <select
            value={dayOffset}
            onChange={(e) => setDayOffset(Number(e.target.value))}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
          >
            <option value={0}>Today</option>
            <option value={1}>Tomorrow</option>
            <option value={2}>In 2 Days</option>
            <option value={5}>Upcoming Weekend (+5d)</option>
          </select>
        </div>

        {prediction && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl bg-slate-900 text-white p-4">
                <div className="text-xs text-slate-400">Forecasted Peak Hour ({prediction.day_name})</div>
                <div className="text-2xl font-bold mt-1">{prediction.peak_predicted_hour}</div>
                <div className="text-xs text-emerald-400 mt-1">{prediction.peak_predicted_occupancy_pct}% expected occupancy</div>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4">
                <div className="text-xs text-emerald-800 font-semibold">Recommended Waiters (Peak)</div>
                <div className="text-2xl font-bold text-emerald-950 mt-1">{prediction.peak_recommended_waiters} waiters</div>
                <div className="text-xs text-emerald-700 mt-1">Currently on duty: {prediction.currently_on_duty_waiters}</div>
              </div>
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4">
                <div className="text-xs text-amber-800 font-semibold">Staffing Gap Alert</div>
                <div className="text-2xl font-bold text-amber-950 mt-1">
                  {prediction.staffing_gap > 0 ? `+${prediction.staffing_gap} needed` : 'Fully Staffed'}
                </div>
                <div className="text-xs text-amber-700 mt-1">Based on 3 tables/waiter SLA ratio</div>
              </div>
            </div>

            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={prediction.hourly_forecast}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="hour" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11 }} unit="%" />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="predicted_occupancy_pct"
                    name="Predicted Occupancy %"
                    stroke="#0F172A"
                    strokeWidth={2.5}
                  />
                  <Line
                    yAxisId="right"
                    type="stepAfter"
                    dataKey="recommended_waiters"
                    name="Recommended Waiters"
                    stroke="#10B981"
                    strokeWidth={2.5}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>

      {/* Waiter Response Performance Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <Users className="w-4 h-4 text-sky-600" />
          <h3 className="text-sm font-bold text-slate-900">Waiter Response Performance</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Waiter</th>
                <th className="px-5 py-3">Tables Served</th>
                <th className="px-5 py-3">Avg Response Time</th>
                <th className="px-5 py-3">5-Min SLA Compliance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(analytics?.waiter_performance || []).map((w) => (
                <tr key={w.waiter_id} className="hover:bg-slate-50">
                  <td className="px-5 py-3.5 font-bold text-slate-900">{w.name}</td>
                  <td className="px-5 py-3.5">{w.tables_served}</td>
                  <td className="px-5 py-3.5 font-mono">{w.avg_response_sec}s</td>
                  <td className="px-5 py-3.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                      {w.sla_compliance_pct}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
