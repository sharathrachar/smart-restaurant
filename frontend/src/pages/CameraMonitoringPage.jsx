import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Cpu,
  Play,
  Square,
  Upload,
  Video,
  Webcam,
} from 'lucide-react';
import { useLiveData } from '../context/LiveDataContext';
import { apiRequest } from '../services/api';

export default function CameraMonitoringPage() {
  const { cameraState, refreshCamera, showToast } = useLiveData();
  const [capabilities, setCapabilities] = useState(null);
  const [uploads, setUploads] = useState([]);
  const [autoUpdate, setAutoUpdate] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    refreshCamera();
    apiRequest('/api/camera/capabilities').then(setCapabilities).catch(() => {});
    apiRequest('/api/camera/uploads').then(setUploads).catch(() => {});
  }, [refreshCamera]);

  const startStream = async (mode, extra = {}) => {
    setBusy(true);
    try {
      await apiRequest('/api/camera/start', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          auto_update_tables: autoUpdate,
          ...extra,
        }),
      });
      await refreshCamera();
      showToast(
        mode === 'demo'
          ? 'Demo Mode started (Simulated Data)'
          : `Started ${mode} AI camera monitoring`,
        'success'
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const stopStream = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/camera/stop', { method: 'POST' });
      await refreshCamera();
      showToast('Camera monitoring stopped', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      await apiRequest('/api/camera/upload', {
        method: 'POST',
        body: formData,
      });
      await refreshCamera();
      const list = await apiRequest('/api/camera/uploads');
      setUploads(list);
      showToast(`Uploaded ${file.name} & started OpenCV + YOLOv11 detection`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const isRunning = Boolean(cameraState?.running);
  const isSimulated = cameraState?.is_simulated ?? true;

  return (
    <div className="space-y-6">
      {/* Clear Simulated vs Actual AI Detection Banner */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          isSimulated
            ? 'bg-amber-50 border-amber-300 text-amber-900'
            : 'bg-emerald-50 border-emerald-300 text-emerald-900'
        }`}
      >
        <div className="flex items-center gap-3">
          {isSimulated ? (
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          )}
          <div>
            <div className="text-sm font-bold">
              {isSimulated
                ? 'DEMO MODE — SIMULATED OCCUPANCY DATA'
                : 'LIVE AI DETECTION — OPENCV + YOLOv11'}
            </div>
            <div className="text-xs opacity-85">
              {cameraState?.status_note ||
                'Simulated demo video lets you demonstrate automated seating & leaving without physical CCTV.'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="px-2.5 py-1 rounded-lg bg-white/80 border border-slate-200">
            OpenCV: {capabilities?.opencv_available ? 'Ready' : 'Missing'}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-white/80 border border-slate-200">
            YOLOv11: {cameraState?.yolo_loaded || capabilities?.ultralytics_available ? 'Ready' : 'Fallback'}
          </span>
        </div>
      </div>

      {/* Controls & Video Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden shadow-lg">
          <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${isRunning ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
              <span className="font-semibold text-white">{cameraState?.source_label || 'Camera Feed Idle'}</span>
            </div>
            <div className="flex items-center gap-3 font-mono">
              <span>FPS: {cameraState?.fps || 0}</span>
              <span>People: {cameraState?.detected_people_total || 0}</span>
              <span>Frames: {cameraState?.frame_count || 0}</span>
            </div>
          </div>

          <div className="aspect-video bg-slate-900 flex items-center justify-center relative">
            {cameraState?.latest_frame_jpeg_b64 ? (
              <img
                src={`data:image/jpeg;base64,${cameraState.latest_frame_jpeg_b64}`}
                alt="SmartTable AI Camera Stream"
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="text-center p-8 space-y-3">
                <Video className="w-12 h-12 text-slate-600 mx-auto" />
                <div className="text-sm font-semibold text-slate-300">No Active Video Stream</div>
                <p className="text-xs text-slate-500 max-w-sm">
                  Start Demo Mode for simulated floor detection, upload a CCTV MP4 file, or connect a live webcam.
                </p>
                <button
                  onClick={() => startStream('demo')}
                  disabled={busy}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-bold"
                >
                  <Play className="w-4 h-4" />
                  Launch Demo Mode Feed
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Source Controls */}
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Camera className="w-4 h-4 text-emerald-600" />
              Camera Input & AI Pipeline
            </h3>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-slate-900">Auto-Update Table Status</div>
                <div className="text-[11px] text-slate-500">Sync YOLOv11 / Demo detections to Floor Plan</div>
              </div>
              <input
                type="checkbox"
                checked={autoUpdate}
                onChange={(e) => setAutoUpdate(e.target.checked)}
                className="w-4 h-4 accent-emerald-600"
              />
            </label>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                disabled={busy}
                onClick={() => startStream('demo')}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold"
              >
                <Cpu className="w-4 h-4 text-emerald-400" />
                Start Demo Mode (Simulated Feed)
              </button>

              <button
                disabled={busy}
                onClick={() => startStream('webcam', { webcam_index: 0 })}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
              >
                <Webcam className="w-4 h-4" />
                Connect Live Webcam (OpenCV + YOLOv11)
              </button>

              <label className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/40 text-slate-700 text-xs font-semibold cursor-pointer transition-colors">
                <Upload className="w-4 h-4 text-emerald-600" />
                Upload CCTV Video (.mp4, .avi, .mov)
                <input type="file" accept="video/*" onChange={handleUpload} className="hidden" />
              </label>

              {isRunning && (
                <button
                  disabled={busy}
                  onClick={stopStream}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                >
                  <Square className="w-4 h-4" />
                  Stop Camera Processing
                </button>
              )}
            </div>

            {uploads.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="text-xs font-semibold text-slate-600">Previously Uploaded CCTV Videos</div>
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {uploads.map((u) => (
                    <button
                      key={u.filename}
                      onClick={() => startStream('upload', { source_uri: u.path })}
                      className="w-full text-left px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 truncate"
                    >
                      ▶ {u.filename}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Zone Detection Summary */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Table Zone Detections</h3>
            <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto">
              {(cameraState?.zone_detections || []).map((z) => (
                <div key={z.table_id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span>{z.table_number}</span>
                    <span className="text-emerald-700">{z.people_detected} ppl</span>
                  </div>
                  <div className="text-[11px] text-slate-500 capitalize mt-0.5">
                    {z.status.replace('_', ' ')} • {z.source === 'demo_simulated' ? 'Sim' : 'YOLOv11'}
                  </div>
                </div>
              ))}
              {(!cameraState?.zone_detections || cameraState.zone_detections.length === 0) && (
                <p className="col-span-2 text-xs text-slate-500">Start a stream to view per-table ROI counts.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
