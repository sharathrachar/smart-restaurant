import React, { useState } from 'react';
import { ArrowRight, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@smarttable.ai', pass: 'admin123', color: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  { label: 'Manager', email: 'manager@smarttable.ai', pass: 'manager123', color: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  { label: 'Waiter', email: 'waiter@smarttable.ai', pass: 'waiter123', color: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  { label: 'Cleaning Staff', email: 'cleaning@smarttable.ai', pass: 'clean123', color: 'bg-orange-500/15 text-orange-300 border-orange-500/30' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('admin@smarttable.ai');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (acc) => {
    setEmail(acc.email);
    setPassword(acc.pass);
    setError('');
    setLoading(true);
    try {
      await login(acc.email, acc.pass);
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090F1E] flex flex-col lg:flex-row">
      {/* Left branding panel */}
      <div className="lg:w-1/2 p-8 sm:p-12 lg:p-16 flex flex-col justify-between text-white relative overflow-hidden">
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-sky-500/10 blur-3xl pointer-events-none" />

        <div className="relative flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-400 to-sky-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <Sparkles className="w-6 h-6 text-slate-950" />
          </div>
          <div>
            <div className="text-xl font-bold tracking-tight">SmartTable AI</div>
            <div className="text-xs text-slate-400">Intelligent Hospitality OS</div>
          </div>
        </div>

        <div className="relative my-10 space-y-6 max-w-lg">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            YOLOv11 Computer Vision + Real-Time WebSockets
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Turn CCTV feeds into live table turnover & zero-wait dining.
          </h1>
          <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
            Monitor occupancy automatically, alert waiters before the 5-minute SLA, coordinate table sanitization, and predict peak staffing hours with AI.
          </p>

          <div className="grid grid-cols-3 gap-4 pt-2">
            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
              <div className="text-2xl font-bold text-emerald-400">98%</div>
              <div className="text-xs text-slate-400 mt-1">Table Visibility</div>
            </div>
            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
              <div className="text-2xl font-bold text-sky-400">&lt;5m</div>
              <div className="text-xs text-slate-400 mt-1">Waiter Alert SLA</div>
            </div>
            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
              <div className="text-2xl font-bold text-amber-400">+22%</div>
              <div className="text-xs text-slate-400 mt-1">Faster Turnover</div>
            </div>
          </div>
        </div>

        <div className="relative text-xs text-slate-500">
          SmartTable AI • Production Restaurant Operations Platform
        </div>
      </div>

      {/* Right login card */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-12 bg-slate-50">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200 p-7 sm:p-9 space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Sign in to SmartTable AI</h2>
            <p className="text-sm text-slate-500 mt-1">Access your restaurant floor, alerts, and AI cameras</p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  placeholder="name@smarttable.ai"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <span>{loading ? 'Signing in...' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
              One-Click Demo Role Access
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.label}
                  type="button"
                  disabled={loading}
                  onClick={() => quickLogin(acc)}
                  className="px-3 py-2 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-left transition-all"
                >
                  <div className="text-xs font-bold text-slate-800">{acc.label}</div>
                  <div className="text-[11px] text-slate-500 truncate">{acc.email}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
