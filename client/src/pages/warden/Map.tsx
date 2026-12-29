import { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer } from 'react-leaflet';
import { FiCrosshair, FiMapPin, FiMenu } from 'react-icons/fi';
import { outpassAPI, locationAPI } from '../../api/endpoints';
import { useAuthStore, useThemeStore } from '../../store';
import toastService from '../../utils/toastService';
import { getErrorMessage } from '../../utils/errorMessages';
import { ActiveOpsSidebar } from '../../components/map/ActiveOpsSidebar';
import { CheckpointModal } from '../../components/map/CheckpointModal';
import { CustomMapControls, FlyToStudent, LiveAutoCentering, MapClickHandler, MapResizeHandler } from '../../components/map/MapHelpers';
import { getInitialCenter, getStudentColor, MAP_STYLES, type WardenCheckpoint } from '../../components/map/mapConfig';
import { MapMarkers } from '../../components/map/MapMarkers';
import 'leaflet/dist/leaflet.css';

export { MAP_STYLES, type WardenCheckpoint };

const LeafletMapContainer = MapContainer as any;
const LeafletTileLayer = TileLayer as any;

export default function Map() {
  const [activeStudents, setActiveStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [center, setCenter] = useState<[number, number]>(getInitialCenter);
  const [routeHistory, setRouteHistory] = useState<Record<string, any>>({});
  const [selectedStudentId, setSelectedStudentId] = useState<any>(null);
  const [flyTarget, setFlyTarget] = useState<[number, number] | null>(null);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const { user } = useAuthStore() as any;
  const { dark } = useThemeStore() as any;
  const [mapStyle, setMapStyle] = useState<string>(() => (dark ? 'dark' : 'streets'));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [checkpoint, setCheckpoint] = useState<WardenCheckpoint | null>(() => {
    try { const raw = localStorage.getItem('warden_checkpoint'); return raw ? JSON.parse(raw) : null; } catch { return null; }
  });
  const [isPinningCheckpoint, setIsPinningCheckpoint] = useState(false);
  const [isCheckpointModalOpen, setIsCheckpointModalOpen] = useState(false);
  const [tempCheckpointName, setTempCheckpointName] = useState('Main Security Gate');
  const [locatingDevice, setLocatingDevice] = useState(false);
  const [userDeviceLocation, setUserDeviceLocation] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [isLocatingUser, setIsLocatingUser] = useState(false);

  const mapWrapperRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const heartbeatRef = useRef<any>(null);
  const reconnectRef = useRef<any>(null);
  const reconnectCountRef = useRef(0);
  const isUnmounting = useRef(false);

  const persistCheckpoint = (cp: WardenCheckpoint | null) => {
    setCheckpoint(cp);
    try { if (cp) localStorage.setItem('warden_checkpoint', JSON.stringify(cp)); else localStorage.removeItem('warden_checkpoint'); } catch {}
  };

  useEffect(() => { setMapStyle(dark ? 'dark' : 'streets'); }, [dark]);
  useEffect(() => { if (checkpoint) setTempCheckpointName(checkpoint.name || 'Main Security Gate'); }, [isCheckpointModalOpen, checkpoint]);

  useEffect(() => {
    const onFs = () => {
      setIsFullscreen(!!document.fullscreenElement);
      setTimeout(() => window.dispatchEvent(new Event('resize')), 150);
    };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    return () => { document.removeEventListener('fullscreenchange', onFs); document.removeEventListener('webkitfullscreenchange', onFs); };
  }, []);

  const fetchLocationHistory = async (requestId: any, studentId: any) => {
    try {
      const locations = (await locationAPI.getLocations(requestId)).data;
      if (locations.length > 0) {
        const route = locations.sort((a: any, b: any) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()).map((loc: any) => [loc.latitude, loc.longitude]);
        setRouteHistory((prev) => ({ ...prev, [requestId]: route }));
      }
      setSelectedStudentId(studentId);
    } catch (err) {
      console.error('Failed to fetch location history:', err);
    }
  };

  const fetchActiveStudents = async (isBackground = false) => {
    try {
      const data = (await outpassAPI.getActiveStudents()).data;
      setActiveStudents(data);
      const valid = data.find((s: any) => s.latitude !== 0 && s.longitude !== 0);
      if (valid) setCenter([valid.latitude, valid.longitude]);
    } catch (err: any) {
      if (!isBackground) toastService.error(getErrorMessage(err));
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  const connectWebSocket = () => {
    if (!user) return;
    const token = localStorage.getItem('token');
    if (!token) return;
    setConnectionStatus('connecting');
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const isLocalhost = window.location.hostname === 'localhost';
    const wsUrl = `${wsProtocol}//${isLocalhost ? 'localhost:8001' : window.location.host}${isLocalhost ? '' : '/api'}/ws/location/${token}`;
    try {
      wsRef.current = new WebSocket(wsUrl);
      wsRef.current.onopen = () => {
        setConnectionStatus('connected');
        reconnectCountRef.current = 0;
        if (heartbeatRef.current) clearInterval(heartbeatRef.current);
        heartbeatRef.current = setInterval(() => { if (wsRef.current?.readyState === WebSocket.OPEN) wsRef.current.send(JSON.stringify({ type: 'ping' })); }, 30000);
      };
      wsRef.current.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'location_update') {
            const { data } = message;
            setActiveStudents((prev) => {
              const idx = prev.findIndex((s) => s.student_id === data.student_id);
              if (idx >= 0) {
                const updated = [...prev];
                updated[idx] = { ...updated[idx], ...data };
                return updated;
              }
              return [...prev, data];
            });
          } else if (message.type === 'active_students') {
            setActiveStudents(message.data);
          } else if (message.type === 'status_update' && ['closed', 'rejected', 'expired'].includes(message.status)) {
            setActiveStudents((prev) => prev.filter((s) => s.student_id !== message.student_id));
          }
        } catch (err) { console.error('Error parsing WebSocket message:', err); }
      };
      wsRef.current.onerror = () => setConnectionStatus('disconnected');
      wsRef.current.onclose = () => {
        if (heartbeatRef.current) clearInterval(heartbeatRef.current);
        if (!isUnmounting.current && reconnectCountRef.current < 5) {
          reconnectCountRef.current += 1;
          setConnectionStatus('reconnecting');
          reconnectRef.current = setTimeout(connectWebSocket, 1000 * Math.pow(2, Math.min(reconnectCountRef.current, 4)));
        } else {
          setConnectionStatus('disconnected');
        }
      };
    } catch (err) { console.error('Failed to connect WebSocket:', err); }
  };

  useEffect(() => {
    isUnmounting.current = false;
    fetchActiveStudents();
    connectWebSocket();
    const id = setInterval(() => fetchActiveStudents(true), 4000);
    return () => {
      isUnmounting.current = true;
      clearInterval(id);
      wsRef.current?.close();
      if (heartbeatRef.current) clearInterval(heartbeatRef.current);
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
    };
  }, [user]);

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) (mapWrapperRef.current || document.documentElement).requestFullscreen?.();
    else document.exitFullscreen?.();
  };

  const handleResetView = (mapInstance: any) => {
    if (!navigator.geolocation) {
      toastService.error('Geolocation is not supported by your browser');
      return mapInstance.flyTo(checkpoint ? [checkpoint.lat, checkpoint.lng] : center, 16, { animate: true });
    }
    if (userDeviceLocation) mapInstance.flyTo([userDeviceLocation.lat, userDeviceLocation.lng], 17, { animate: true });
    setIsLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocatingUser(false);
        setUserDeviceLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy });
        mapInstance.flyTo([pos.coords.latitude, pos.coords.longitude], 17, { animate: true });
        toastService.success(`Live device location active: ${pos.coords.latitude.toFixed(5)}°, ${pos.coords.longitude.toFixed(5)}°`);
      },
      (err) => { setIsLocatingUser(false); toastService.error(`Could not locate device: ${err.message}`); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleUseCurrentGpsForCheckpoint = () => {
    if (!navigator.geolocation) return toastService.error('Geolocation is not supported');
    setLocatingDevice(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingDevice(false);
        persistCheckpoint({ lat: pos.coords.latitude, lng: pos.coords.longitude, name: tempCheckpointName.trim() || 'Main Security Gate', radius: 150 });
        setIsCheckpointModalOpen(false);
        setFlyTarget([pos.coords.latitude, pos.coords.longitude]);
        toastService.success('Checkpoint set to device location');
      },
      (err) => { setLocatingDevice(false); toastService.error(err.message); },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const now = new Date();
  const studentsWithColor = activeStudents
    .map((s, i) => ({ ...s, color: getStudentColor(i), isOverdue: s.expected_return_time && new Date(s.expected_return_time) < now }))
    .filter((s) => {
      const q = searchQuery.toLowerCase();
      if (!s.student_name.toLowerCase().includes(q) && !s.student_id.toLowerCase().includes(q)) return false;
      if (activeFilter === 'overdue') return s.isOverdue;
      if (activeFilter === 'moving') return s.latitude !== 0 && s.longitude !== 0;
      return true;
    });

  if (loading) return <div className="w-full h-screen flex items-center justify-center bg-gray-100"><p className="text-gray-600">Loading map...</p></div>;

  return (
    <div ref={mapWrapperRef} className="flex flex-row w-full h-full overflow-hidden bg-slate-900 relative">
      <div className="flex-1 relative z-10 w-full h-full min-w-0">
        {!sidebarOpen && (
          <button onClick={() => setSidebarOpen(true)} className="absolute top-6 right-6 z-[1000] p-3.5 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl shadow-2xl text-blue-600 rounded-2xl flex items-center gap-2">
            <FiMenu size={22} /><span className="text-xs font-black uppercase hidden sm:inline">Active Ops</span>
          </button>
        )}

        <div className="absolute top-6 left-6 z-[1000] flex flex-col gap-2.5 max-w-[calc(100vw-5rem)] pointer-events-auto">
          <div className="p-1.5 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/20 flex items-center gap-1 overflow-x-auto">
            {Object.entries(MAP_STYLES).map(([key, style]) => (
              <button key={key} onClick={() => setMapStyle(key)} className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 ${mapStyle === key ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'}`} title={style.description}>
                <span>{style.icon}</span><span>{style.name}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-2 bg-white/90 dark:bg-slate-900/90 rounded-2xl shadow-xl text-xs font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-emerald-600 font-extrabold">ACTIVE RADAR</span> • <span>{studentsWithColor.length} Active Students</span>
            </div>
            {checkpoint ? (
              <button type="button" onClick={() => setFlyTarget([checkpoint.lat, checkpoint.lng])} className="inline-flex items-center gap-2 px-3.5 py-2 bg-white/90 dark:bg-slate-900/90 rounded-2xl shadow-xl border border-cyan-500/30 text-xs font-bold">
                <span className="text-cyan-600 font-extrabold">CHECKPOINT</span> • <span className="truncate max-w-[130px]">{checkpoint.name}</span>
              </button>
            ) : (
              <button type="button" onClick={() => { setIsPinningCheckpoint(true); toastService.info('Click anywhere on the map to place checkpoint'); }} className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white/90 dark:bg-slate-900/90 rounded-2xl shadow-xl border border-dashed border-cyan-500/40 text-xs font-extrabold text-cyan-600">
                <FiMapPin size={13} /> + Pin Checkpoint
              </button>
            )}
          </div>
        </div>

        {isPinningCheckpoint && (
          <div className="absolute top-6 left-1/2 -translate-x-1/2 z-[1100] flex items-center gap-3 bg-cyan-600 text-white px-5 py-2.5 rounded-2xl shadow-2xl">
            <FiCrosshair className="animate-spin" size={18} />
            <span className="text-xs font-black uppercase">Click anywhere on map to drop checkpoint</span>
            <button type="button" onClick={() => setIsPinningCheckpoint(false)} className="ml-2 px-2.5 py-1 bg-white/20 rounded-lg text-[10px] font-black uppercase">Cancel</button>
          </div>
        )}

        <LeafletMapContainer center={center} zoom={15} style={{ height: '100%', width: '100%' }} className={`relative z-10 ${isPinningCheckpoint ? '!cursor-crosshair' : ''}`} zoomControl={false}>
          <MapClickHandler isPinning={isPinningCheckpoint} onPin={(lat, lng) => { persistCheckpoint({ lat, lng, name: checkpoint?.name || 'Main Security Gate', radius: checkpoint?.radius || 150 }); setIsPinningCheckpoint(false); toastService.success(`Checkpoint pinned at ${lat.toFixed(4)}°, ${lng.toFixed(4)}°`); }} />
          <LiveAutoCentering students={studentsWithColor} />
          {flyTarget && <FlyToStudent target={flyTarget} />}
          <MapResizeHandler sidebarOpen={sidebarOpen} isFullscreen={isFullscreen} />
          <CustomMapControls onResetView={handleResetView} onToggleFullscreen={handleToggleFullscreen} isFullscreen={isFullscreen} hasCheckpoint={!!checkpoint} checkpointName={checkpoint?.name} onCenterCheckpoint={() => checkpoint && setFlyTarget([checkpoint.lat, checkpoint.lng])} isLocatingUser={isLocatingUser} hasUserLocation={!!userDeviceLocation} />
          <LeafletTileLayer key={`base-${mapStyle}`} url={(MAP_STYLES[mapStyle] ?? MAP_STYLES.standard)!.url} attribution={(MAP_STYLES[mapStyle] ?? MAP_STYLES.standard)!.attribution} maxZoom={19} />
          {MAP_STYLES[mapStyle]?.overlayUrl && <LeafletTileLayer key={`overlay-${mapStyle}`} url={MAP_STYLES[mapStyle]!.overlayUrl!} attribution="&copy; Esri World Boundaries and Places" maxZoom={19} />}
          <MapMarkers
            students={studentsWithColor} selectedStudentId={selectedStudentId} routeHistory={routeHistory}
            checkpoint={checkpoint} userDeviceLocation={userDeviceLocation} user={user}
            onSelectStudent={(s) => { setSelectedStudentId(s.student_id); if (s.latitude !== 0 && s.longitude !== 0) setFlyTarget([s.latitude, s.longitude]); if (s.outpass_request_id) fetchLocationHistory(s.outpass_request_id, s.student_id); }}
            onFetchHistory={fetchLocationHistory}
            onEditCheckpoint={() => setIsCheckpointModalOpen(true)}
            onRepinCheckpoint={() => { setIsPinningCheckpoint(true); toastService.info('Click anywhere on the map to relocate checkpoint'); }}
            onRemoveCheckpoint={() => { persistCheckpoint(null); toastService.info('Warden checkpoint removed'); }}
            onSetDeviceAsCheckpoint={() => { if (userDeviceLocation) { persistCheckpoint({ lat: userDeviceLocation.lat, lng: userDeviceLocation.lng, name: `${user?.first_name || user?.name || 'Warden'} Station`, radius: 100 }); toastService.success('Checkpoint set to your current device location'); } }}
          />
        </LeafletMapContainer>
      </div>

      <ActiveOpsSidebar
        sidebarOpen={sidebarOpen} connectionStatus={connectionStatus} checkpoint={checkpoint}
        searchQuery={searchQuery} activeFilter={activeFilter} students={studentsWithColor} selectedStudentId={selectedStudentId}
        onCloseSidebar={() => setSidebarOpen(false)} onReconnect={() => { reconnectCountRef.current = 0; connectWebSocket(); }}
        onCenterCheckpoint={() => checkpoint && setFlyTarget([checkpoint.lat, checkpoint.lng])}
        onStartPinning={() => { setIsPinningCheckpoint(true); toastService.info('Click anywhere on the map to place checkpoint'); }}
        onOpenCheckpointModal={() => setIsCheckpointModalOpen(true)}
        onSearchChange={setSearchQuery} onFilterChange={setActiveFilter}
        onSelectStudent={(s) => { setSelectedStudentId(s.student_id); if (s.latitude !== 0 && s.longitude !== 0) setFlyTarget([s.latitude, s.longitude]); if (s.outpass_request_id) fetchLocationHistory(s.outpass_request_id, s.student_id); }}
      />

      {isCheckpointModalOpen && (
        <CheckpointModal
          name={tempCheckpointName} locatingDevice={locatingDevice} onNameChange={setTempCheckpointName}
          onUseCurrentGps={handleUseCurrentGpsForCheckpoint} onClose={() => setIsCheckpointModalOpen(false)}
          onSave={() => { persistCheckpoint({ lat: checkpoint?.lat ?? center[0], lng: checkpoint?.lng ?? center[1], name: tempCheckpointName.trim() || 'Main Security Gate', radius: checkpoint?.radius ?? 150 }); setIsCheckpointModalOpen(false); toastService.success('Checkpoint settings saved'); }}
        />
      )}
    </div>
  );
}
