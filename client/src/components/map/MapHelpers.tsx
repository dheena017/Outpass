import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { useMap, useMapEvents } from 'react-leaflet';
import { FiCompass, FiMaximize2, FiMinimize2, FiMinus, FiPlus, FiShield } from 'react-icons/fi';

export function CustomMapControls({
  onResetView,
  onToggleFullscreen,
  isFullscreen,
  onCenterCheckpoint,
  hasCheckpoint,
  checkpointName,
  isLocatingUser,
  hasUserLocation,
}: any) {
  const map = useMap();
  return (
    <div className="absolute bottom-8 left-6 z-[1000] flex flex-col gap-2 pointer-events-auto">
      <div className="flex flex-col bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/20 dark:border-white/10 overflow-hidden">
        <button type="button" onClick={() => map.zoomIn()} className="p-3 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 border-b border-slate-100 dark:border-white/5" title="Zoom In">
          <FiPlus size={18} />
        </button>
        <button type="button" onClick={() => map.zoomOut()} className="p-3 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10" title="Zoom Out">
          <FiMinus size={18} />
        </button>
      </div>

      <button type="button" onClick={() => onResetView(map)} className="p-3 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/20 dark:border-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center relative" title={isLocatingUser ? 'Detecting location...' : 'My Current Location'}>
        <FiCompass size={18} className={isLocatingUser ? 'animate-spin text-blue-600' : hasUserLocation ? 'text-blue-600' : ''} />
        {hasUserLocation && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-500" />}
      </button>

      {hasCheckpoint && onCenterCheckpoint && (
        <button type="button" onClick={onCenterCheckpoint} className="p-3 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-2xl shadow-2xl border border-cyan-500/30 text-cyan-600 flex items-center justify-center" title={`Center on ${checkpointName || 'Checkpoint'}`}>
          <FiShield size={18} />
        </button>
      )}

      <button type="button" onClick={onToggleFullscreen} className="p-3 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/20 dark:border-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center" title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}>
        {isFullscreen ? <FiMinimize2 size={18} className="text-blue-600" /> : <FiMaximize2 size={18} />}
      </button>
    </div>
  );
}

export function MapResizeHandler({ sidebarOpen, isFullscreen }: { sidebarOpen: boolean; isFullscreen?: boolean }) {
  const map = useMap();
  useEffect(() => {
    const timers = [60, 250, 550].map((ms) => setTimeout(() => map.invalidateSize(), ms));
    return () => timers.forEach(clearTimeout);
  }, [sidebarOpen, isFullscreen, map]);
  return null;
}

export function LiveAutoCentering({ students }: { students: any[] }) {
  const map = useMap();
  const doneRef = useRef(false);
  useEffect(() => {
    if (doneRef.current) return;
    const valid = students.filter((s: any) => s.latitude !== 0 && s.longitude !== 0).map((s: any) => [s.latitude, s.longitude] as [number, number]);
    if (valid.length === 1) {
      map.flyTo(valid[0], 16, { animate: true, duration: 1.2 });
      doneRef.current = true;
    } else if (valid.length > 1) {
      map.fitBounds(L.latLngBounds(valid), { padding: [60, 60], maxZoom: 16, animate: true, duration: 1.2 });
      doneRef.current = true;
    }
  }, [students, map]);
  return null;
}

export function FlyToStudent({ target }: { target: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo(target, 18, { duration: 1.2 });
  }, [target, map]);
  return null;
}

export function MapClickHandler({ isPinning, onPin }: { isPinning: boolean; onPin: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e: { latlng: { lat: number; lng: number } }) {
      if (isPinning) onPin(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}
