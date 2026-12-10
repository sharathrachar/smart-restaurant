import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Camera,
  Clock,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Settings,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLiveData } from '../context/LiveDataContext';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Main Dashboard', icon: LayoutDashboard, roles: ['admin', 'manager', 'waiter', 'cleaning'] },
  { id: 'floor-plan', label: 'Live Floor Plan', icon: Map, roles: ['admin', 'manager', 'waiter', 'cleaning'] },
  { id: 'camera', label: 'AI Camera Monitoring', icon: Camera, roles: ['admin', 'manager'] },
  { id: 'alerts', label: 'Alerts & Notifications', icon: Bell, badgeKey: 'alerts', roles: ['admin', 'manager', 'waiter', 'cleaning'] },
  { id: 'queue', label: 'Queue Management', icon: Clock, badgeKey: 'queue', roles: ['admin', 'manager', 'waiter'] },
  { id: 'staff', label: 'Staff & Tasks', icon: Users, roles: ['admin', 'manager', 'waiter', 'cleaning'] },
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3, roles: ['admin', 'manager'] },
  { id: 'settings', label: 'Settings', icon: Settings, roles: ['admin', 'manager'] },
];

const ROLE_META = {
  admin: { label: 'Admin', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  manager: { label: 'Manager', badge: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  waiter: { label: 'Waiter', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  cleaning: { label: 'Cleaning Staff', badge: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
};

export default function Layout({ currentPage, onNavigate, children }) {
  const { user, logout } = useAuth();
  const { activeAlerts, queue, wsConnected, toast, tables } = useLiveData();
  const [mobileOpen, setMobileOpen] = useState(false);

  const criticalCount = activeAlerts.filter((a) => a.severity === 'critical').length;
  const occupiedCount = tables.filter((t) => t.status === 'occupied').length;
  const availableCount = tables.filter((t) => t.status === 'available').length;
  const roleKey = user?.role || 'waiter';
  const roleInfo = ROLE_META[roleKey] || ROLE_META.waiter;
  const visibleNavItems = NAV_ITEMS.filter((item) => item.roles.includes(roleKey));

  const getNavLabel = (item) => {
    if (item.id === 'dashboard') {
      if (roleKey === 'waiter') return 'Waiter Dashboard';
      if (roleKey === 'cleaning') return 'Cleaning Dashboard';
    }
    if (item.id === 'staff') {
      return ['admin', 'manager'].includes(roleKey) ? 'Staff Management' : 'My Tasks';
    }
    return item.label;
  };

  const getBadge = (key) => {
    if (key === 'alerts' && activeAlerts.length > 0) {
      return (
        <span
          className={`ml-auto px-2 py-0.5 text-xs font-semibold rounded-full ${
            criticalCount > 0 ? 'bg-red-500 text-white' : 'bg-orange-500 text-white'
          }`}
        >
          {activeAlerts.length}
        </span>
      );
    }
    if (key === 'queue' && queue.length > 0) {
      return (
        <span className="ml-auto px-2 py-0.5 text-xs font-semibold rounded-full bg-sky-500/20 text-sky-300">
          {queue.length}
        </span>
      );
    }
    return null;
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0F172A] text-slate-200 w-64 select-none">
      <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-800">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-sky-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
          <Sparkles className="w-5 h-5 text-slate-950" />
        </div>
        <div>
          <div className="font-bold text-white tracking-tight text-base leading-tight">SmartTable AI</div>
          <div className="text-[11px] text-slate-400 font-medium">Restaurant Intelligence</div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const active = currentPage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                active
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
              <span className="truncate">{getNavLabel(item)}</span>
              {getBadge(item.badgeKey)}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 space-y-3">
        <div className="rounded-xl bg-slate-800/70 p-3 flex items-center justify-between text-xs">
          <span className="text-slate-400">Live Sync</span>
          <span className={`inline-flex items-center gap-1.5 font-medium ${wsConnected ? 'text-emerald-400' : 'text-amber-400'}`}>
            {wsConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {wsConnected ? 'WebSocket Live' : 'Reconnecting'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0 space-y-1">
            <div className="text-sm font-semibold text-white truncate">{user?.name}</div>
            <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${roleInfo.badge}`}>
              {roleInfo.label}
            </span>
          </div>
          <button
            onClick={logout}
            title="Sign out"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  const currentNav = NAV_ITEMS.find((n) => n.id === currentPage);

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 shadow-xl">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 h-full">
            <SidebarContent />
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-3 p-1.5 rounded-lg bg-slate-800 text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                {currentNav ? getNavLabel(currentNav) : 'SmartTable AI'}
              </h1>
              <p className="text-xs text-slate-500 hidden sm:block">
                Real-time occupancy intelligence, waiter SLA tracking & demand forecasting
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="hidden md:flex items-center gap-3 px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-medium text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                {availableCount} Free
              </span>
              <span className="text-slate-300">|</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-red-500" />
                {occupiedCount} Seated
              </span>
            </div>

            <button
              onClick={() => onNavigate('alerts')}
              className={`relative inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                criticalCount > 0
                  ? 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>{activeAlerts.length} Alerts</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Toast notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-xl border text-sm font-medium flex items-center gap-2.5 transition-all ${
            toast.tone === 'error'
              ? 'bg-red-600 text-white border-red-500'
              : toast.tone === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
