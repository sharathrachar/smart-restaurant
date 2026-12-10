import React, { useState } from 'react';
import { CheckCircle2, ClipboardList, Plus, UserPlus, Users, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLiveData } from '../context/LiveDataContext';
import { apiRequest } from '../services/api';

export default function StaffPage() {
  const { user } = useAuth();
  const { staff, tasks, tables, refreshStaff, refreshTasks, showToast } = useLiveData();
  const isManagerial = ['admin', 'manager'].includes(user?.role);
  const [taskScope, setTaskScope] = useState(isManagerial ? 'all' : 'mine');
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);

  const [newStaff, setNewStaff] = useState({ name: '', email: '', password: '', role: 'waiter' });
  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    task_type: 'serve_table',
    table_id: '',
    assigned_to_id: '',
    priority: 'medium',
  });

  const visibleTasks = tasks.filter((t) => (taskScope === 'mine' ? t.assigned_to_id === user?.id : true));
  const pendingCount = visibleTasks.filter((t) => t.status !== 'completed').length;
  const completedCount = visibleTasks.filter((t) => t.status === 'completed').length;

  const completeTask = async (id) => {
    try {
      await apiRequest(`/api/staff/tasks/${id}/complete`, { method: 'POST' });
      await refreshTasks();
      showToast('Task marked completed', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/api/staff', { method: 'POST', body: JSON.stringify(newStaff) });
      await refreshStaff();
      setShowStaffModal(false);
      setNewStaff({ name: '', email: '', password: '', role: 'waiter' });
      showToast('Staff account created', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/api/staff/tasks', {
        method: 'POST',
        body: JSON.stringify({
          ...newTask,
          table_id: newTask.table_id ? Number(newTask.table_id) : null,
          assigned_to_id: newTask.assigned_to_id ? Number(newTask.assigned_to_id) : null,
        }),
      });
      await refreshTasks();
      setShowTaskModal(false);
      setNewTask({ title: '', description: '', task_type: 'serve_table', table_id: '', assigned_to_id: '', priority: 'medium' });
      showToast('Task assigned to staff', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const toggleShift = async (member) => {
    const nextShift = member.shift_status === 'on_duty' ? 'off_duty' : 'on_duty';
    try {
      await apiRequest(`/api/staff/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ shift_status: nextShift }),
      });
      await refreshStaff();
      showToast(`${member.name} is now ${nextShift.replace('_', ' ')}`, 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Task Board */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ClipboardList className="w-5 h-5 text-emerald-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Staff Task Board</h3>
                <p className="text-xs text-slate-500">
                  {pendingCount} pending • {completedCount} completed
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setTaskScope('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                  taskScope === 'all' ? 'bg-[#0F172A] text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                All Tasks
              </button>
              <button
                onClick={() => setTaskScope('mine')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                  taskScope === 'mine' ? 'bg-[#0F172A] text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                My Tasks
              </button>
              {isManagerial && (
                <button
                  onClick={() => setShowTaskModal(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Assign Task
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
            {visibleTasks.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No tasks in this view.</div>
            ) : (
              visibleTasks.map((t) => (
                <div key={t.id} className="p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          t.priority === 'critical'
                            ? 'bg-red-100 text-red-700'
                            : t.priority === 'high'
                            ? 'bg-orange-100 text-orange-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {t.priority}
                      </span>
                      <span className={`font-semibold text-sm ${t.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                        {t.title}
                      </span>
                      {t.table_number && (
                        <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 text-[11px] font-semibold">
                          {t.table_number}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {t.description || t.task_type.replace('_', ' ')} • Assigned to:{' '}
                      <span className="font-medium text-slate-700">{t.assigned_to_name || 'Unassigned'}</span>
                    </p>
                  </div>

                  {t.status !== 'completed' ? (
                    <button
                      onClick={() => completeTask(t.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Complete
                    </button>
                  ) : (
                    <span className="text-xs font-semibold text-emerald-600">Completed</span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Staff Roster */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden h-fit">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-sky-600" />
              <h3 className="text-sm font-bold text-slate-900">Team Roster ({staff.length})</h3>
            </div>
            {['admin', 'manager'].includes(user?.role) && (
              <button
                onClick={() => setShowStaffModal(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F172A] text-white text-xs font-semibold"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100">
            {staff.map((m) => (
              <div key={m.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">{m.name}</div>
                  <div className="text-xs text-slate-500 capitalize">
                    {m.role} • {m.email}
                  </div>
                </div>
                <button
                  disabled={!['admin', 'manager'].includes(user?.role)}
                  onClick={() => toggleShift(m)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize shrink-0 ${
                    m.shift_status === 'on_duty'
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {m.shift_status.replace('_', ' ')}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Add Staff Modal */}
      {showStaffModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateStaff} className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Add Staff Member</h3>
              <button type="button" onClick={() => setShowStaffModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <input
              required
              placeholder="Full Name"
              value={newStaff.name}
              onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              required
              type="email"
              placeholder="Email"
              value={newStaff.email}
              onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              required
              type="password"
              minLength={4}
              placeholder="Password (min 4 chars)"
              value={newStaff.password}
              onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <select
              value={newStaff.role}
              onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="waiter">Waiter</option>
              <option value="cleaning">Cleaning Staff</option>
              <option value="manager">Manager</option>
              <option value="admin">Admin</option>
            </select>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold">
              Create Staff Account
            </button>
          </form>
        </div>
      )}

      {/* Assign Task Modal */}
      {showTaskModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateTask} className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Assign New Task</h3>
              <button type="button" onClick={() => setShowTaskModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <input
              required
              placeholder="Task title"
              value={newTask.title}
              onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <textarea
              placeholder="Description..."
              value={newTask.description}
              onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={newTask.assigned_to_id}
                onChange={(e) => setNewTask({ ...newTask, assigned_to_id: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">Assign Staff...</option>
                {staff.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                ))}
              </select>
              <select
                value={newTask.table_id}
                onChange={(e) => setNewTask({ ...newTask, table_id: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">Table (optional)</option>
                {tables.map((tbl) => (
                  <option key={tbl.id} value={tbl.id}>{tbl.table_number}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0F172A] text-white text-sm font-semibold">
              Assign Task
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
