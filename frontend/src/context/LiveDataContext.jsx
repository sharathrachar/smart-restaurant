import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest, buildWsUrl } from '../services/api';
import { useAuth } from './AuthContext';

const LiveDataContext = createContext(null);

export function LiveDataProvider({ children }) {
  const { user } = useAuth();
  const [tables, setTables] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [queue, setQueue] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [staff, setStaff] = useState([]);
  const [cameraState, setCameraState] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [toast, setToast] = useState(null);
  const wsRef = useRef(null);

  const showToast = useCallback((message, tone = 'info') => {
    setToast({ message, tone, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 3800 ? null : prev));
    }, 4000);
  }, []);

  const refreshTables = useCallback(async () => {
    if (!user) return;
    const data = await apiRequest('/api/tables');
    setTables(data);
  }, [user]);

  const refreshAlerts = useCallback(async () => {
    if (!user) return;
    const data = await apiRequest('/api/alerts');
    setAlerts(data);
  }, [user]);

  const refreshQueue = useCallback(async () => {
    if (!user) return;
    const data = await apiRequest('/api/queue?status=waiting');
    setQueue(data);
  }, [user]);

  const refreshTasks = useCallback(async () => {
    if (!user) return;
    const data = await apiRequest('/api/staff/tasks');
    setTasks(data);
  }, [user]);

  const refreshStaff = useCallback(async () => {
    if (!user) return;
    const data = await apiRequest('/api/staff');
    setStaff(data);
  }, [user]);

  const refreshCamera = useCallback(async () => {
    if (!user) return;
    const data = await apiRequest('/api/camera/status');
    setCameraState(data);
  }, [user]);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    await Promise.allSettled([
      refreshTables(),
      refreshAlerts(),
      refreshQueue(),
      refreshTasks(),
      refreshStaff(),
      refreshCamera(),
    ]);
  }, [user, refreshTables, refreshAlerts, refreshQueue, refreshTasks, refreshStaff, refreshCamera]);

  useEffect(() => {
    if (!user) {
      setTables([]);
      setAlerts([]);
      setQueue([]);
      setTasks([]);
      setStaff([]);
      setCameraState(null);
      return;
    }
    refreshAll();
  }, [user, refreshAll]);

  useEffect(() => {
    if (!user) return;

    let active = true;
    let reconnectTimer = null;
    let pingTimer = null;

    const connect = () => {
      if (!active) return;
      const ws = new WebSocket(buildWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        if (!active) return;
        setWsConnected(true);
        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send('ping');
          }
        }, 20000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'tables_snapshot' && msg.payload?.tables) {
            setTables(msg.payload.tables);
          } else if (msg.type === 'alerts_updated') {
            refreshAlerts();
          } else if (msg.type === 'queue_updated') {
            refreshQueue();
          } else if (msg.type === 'tasks_updated') {
            refreshTasks();
          } else if (msg.type === 'camera_frame' && msg.payload) {
            setCameraState((prev) => ({
              ...(prev || {}),
              running: true,
              ...msg.payload,
            }));
          }
        } catch {
          // ignore malformed heartbeat
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setWsConnected(false);
        if (pingTimer) clearInterval(pingTimer);
        reconnectTimer = setTimeout(connect, 2500);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      active = false;
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, [user, refreshAlerts, refreshQueue, refreshTasks]);

  // 1-second local tick for crisp waiter response timers on occupied tables
  useEffect(() => {
    if (!user) return;
    const t = setInterval(() => {
      setTables((prev) =>
        prev.map((tbl) => {
          if (tbl.status === 'occupied' && tbl.occupied_since && !tbl.waiter_responded_at) {
            const nextSec = (tbl.waiter_waiting_seconds || 0) + 1;
            return {
              ...tbl,
              waiter_waiting_seconds: nextSec,
              is_waiter_overdue: nextSec >= 300,
            };
          }
          return tbl;
        })
      );
    }, 1000);
    return () => clearInterval(t);
  }, [user]);

  const activeAlerts = alerts.filter((a) => a.status === 'active');

  return (
    <LiveDataContext.Provider
      value={{
        tables,
        alerts,
        activeAlerts,
        queue,
        tasks,
        staff,
        cameraState,
        wsConnected,
        toast,
        showToast,
        refreshTables,
        refreshAlerts,
        refreshQueue,
        refreshTasks,
        refreshStaff,
        refreshCamera,
        refreshAll,
      }}
    >
      {children}
    </LiveDataContext.Provider>
  );
}

export function useLiveData() {
  return useContext(LiveDataContext);
}
