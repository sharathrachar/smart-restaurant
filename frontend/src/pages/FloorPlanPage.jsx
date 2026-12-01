import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import FloorPlanCanvas from '../components/FloorPlanCanvas';
import TableActionPanel from '../components/TableActionPanel';
import { useAuth } from '../context/AuthContext';
import { useLiveData } from '../context/LiveDataContext';
import { apiRequest } from '../services/api';

export default function FloorPlanPage() {
  const { user } = useAuth();
  const { tables, refreshTables, showToast } = useLiveData();
  const [selectedTable, setSelectedTable] = useState(null);
  const [zoneFilter, setZoneFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTable, setNewTable] = useState({ table_number: '', zone: 'Main Dining', capacity: 4 });

  const zones = ['All', ...Array.from(new Set(tables.map((t) => t.zone)))];
  const filtered = tables.filter((t) => {
    const zOk = zoneFilter === 'All' || t.zone === zoneFilter;
    const sOk = statusFilter === 'All' || t.status === statusFilter;
    return zOk && sOk;
  });

  const currentSelected = selectedTable ? tables.find((t) => t.id === selectedTable.id) || null : null;

  const handleAddTable = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/api/tables', {
        method: 'POST',
        body: JSON.stringify(newTable),
      });
      await refreshTables();
      setShowAddModal(false);
      setNewTable({ table_number: '', zone: 'Main Dining', capacity: 4 });
      showToast('New table added to floor plan', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Filters Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {zones.map((z) => (
            <button
              key={z}
              onClick={() => setZoneFilter(z)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                zoneFilter === z
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {z}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium bg-white"
          >
            <option value="All">All Statuses</option>
            <option value="available">Available (Green)</option>
            <option value="occupied">Customers Seated (Red)</option>
            <option value="needs_cleaning">Needs Cleaning (Orange)</option>
            <option value="reserved">Reserved (Blue)</option>
          </select>

          {['admin', 'manager'].includes(user?.role) && (
            <button
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              Add Table
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className={currentSelected ? 'xl:col-span-2' : 'xl:col-span-3'}>
          <FloorPlanCanvas
            tables={filtered}
            selectedTableId={currentSelected?.id}
            onSelectTable={(t) => setSelectedTable(t)}
          />
        </div>

        {currentSelected && (
          <div>
            <TableActionPanel table={currentSelected} onClose={() => setSelectedTable(null)} />
          </div>
        )}
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form onSubmit={handleAddTable} className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Add Restaurant Table</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Table Number</label>
              <input
                required
                placeholder="e.g. T-13"
                value={newTable.table_number}
                onChange={(e) => setNewTable({ ...newTable, table_number: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Zone</label>
              <select
                value={newTable.zone}
                onChange={(e) => setNewTable({ ...newTable, zone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="Main Dining">Main Dining</option>
                <option value="Window View">Window View</option>
                <option value="Patio">Patio</option>
                <option value="VIP Lounge">VIP Lounge</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Capacity (Seats)</label>
              <input
                type="number"
                min={1}
                max={20}
                value={newTable.capacity}
                onChange={(e) => setNewTable({ ...newTable, capacity: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              Create Table
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
