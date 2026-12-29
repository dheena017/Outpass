import { Circle, Marker, Polyline, Popup } from 'react-leaflet';
import { FiCrosshair, FiEdit2, FiShield, FiTrash2, FiUser } from 'react-icons/fi';
import { createCheckpointIcon, createStudentIcon, createUserDeviceIcon, type WardenCheckpoint } from './mapConfig';

const LeafletCircle = Circle as any;
const LeafletMarker = Marker as any;
const LeafletPopup = Popup as any;
const LeafletPolyline = Polyline as any;

interface MapMarkersProps {
  students: any[];
  selectedStudentId: any;
  routeHistory: Record<string, any>;
  checkpoint: WardenCheckpoint | null;
  userDeviceLocation: { lat: number; lng: number; accuracy?: number } | null;
  user: any;
  onSelectStudent: (s: any) => void;
  onFetchHistory: (reqId: any, studentId: any) => void;
  onEditCheckpoint: () => void;
  onRepinCheckpoint: () => void;
  onRemoveCheckpoint: () => void;
  onSetDeviceAsCheckpoint: () => void;
}

export function MapMarkers(p: MapMarkersProps) {
  return (
    <>
      {p.students.map((student) => {
        if (student.latitude === 0 && student.longitude === 0) return null;
        const isSelected = p.selectedStudentId === student.student_id;
        return (
          <div key={`geom-${student.student_id}`}>
            {isSelected && p.routeHistory[student.outpass_request_id]?.length > 0 && (
              <LeafletPolyline positions={p.routeHistory[student.outpass_request_id]} pathOptions={{ color: student.color, weight: 6, opacity: 0.8, dashArray: '15, 15', className: 'animated-route' }} />
            )}
            {isSelected && (
              <LeafletCircle center={[student.latitude, student.longitude]} radius={50} pathOptions={{ color: student.color, fillColor: student.color, fillOpacity: 0.15, weight: 1, dashArray: '5, 5' }} />
            )}
          </div>
        );
      })}

      {p.students.map((student) => {
        if (student.latitude === 0 && student.longitude === 0) return null;
        const isSelected = p.selectedStudentId === student.student_id;
        const icon = createStudentIcon(student.student_name, student.color, isSelected, student.battery_level, student.isOverdue);
        return (
          <LeafletMarker key={`marker-${student.student_id}`} position={[student.latitude, student.longitude]} icon={icon} eventHandlers={{ click: () => p.onSelectStudent(student) }}>
            <LeafletPopup minWidth={300} className="custom-glass-popup">
              <div className="p-2 space-y-5">
                <div className="flex items-center gap-4 border-b border-gray-100 dark:border-white/5 pb-4">
                  <div className="w-14 h-14 rounded-[20px] flex items-center justify-center text-xl font-black text-white shadow-2xl" style={{ backgroundColor: student.color }}>
                    {student.student_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-black text-lg text-gray-900 dark:text-white uppercase truncate">{student.student_name}</h3>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-[0.2em]">Sector ID: {student.student_id}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3 rounded-xl bg-gray-50/50 dark:bg-white/5">
                    <p className="text-[9px] text-gray-400 font-black uppercase mb-1">Status</p>
                    <div className={`text-[10px] font-black uppercase ${student.isOverdue ? 'text-rose-500' : 'text-emerald-500'}`}>
                      {student.isOverdue ? 'Overdue' : 'Nominal'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-gray-50/50 dark:bg-white/5">
                    <p className="text-[9px] text-gray-400 font-black uppercase mb-1">Power</p>
                    <span className={`text-[10px] font-black ${student.battery_level <= 20 ? 'text-rose-500' : 'text-gray-900 dark:text-white'}`}>{student.battery_level}%</span>
                  </div>
                </div>
                <div className="space-y-2 text-[11px] font-black">
                  <div className="flex justify-between"><span className="text-gray-400 uppercase">Target Dest</span><span className="truncate max-w-[150px]">{student.destination}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400 uppercase">Return Alpha</span><span>{new Date(student.expected_return_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div>
                </div>
                <button onClick={() => p.onFetchHistory(student.outpass_request_id, student.student_id)} className={`w-full py-3.5 rounded-2xl text-[10px] font-black tracking-[0.3em] uppercase ${isSelected && p.routeHistory[student.outpass_request_id] ? 'bg-blue-600 text-white' : 'bg-gray-900 dark:bg-white text-white dark:text-gray-900'}`}>
                  {isSelected && p.routeHistory[student.outpass_request_id] ? 'Tactical Trace Active' : 'Initiate Sector Scan'}
                </button>
              </div>
            </LeafletPopup>
          </LeafletMarker>
        );
      })}

      {p.checkpoint && (
        <LeafletMarker position={[p.checkpoint.lat, p.checkpoint.lng]} icon={createCheckpointIcon()}>
          <LeafletPopup minWidth={280} className="custom-glass-popup">
            <div className="p-3 space-y-3">
              <div className="flex items-center gap-2.5 pb-2 border-b border-gray-100 dark:border-white/10">
                <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-500"><FiShield size={20} /></div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-cyan-600">Warden Checkpoint</span>
                  <h4 className="text-sm font-black text-gray-900 dark:text-white">{p.checkpoint.name}</h4>
                </div>
              </div>
              <div className="bg-gray-50 dark:bg-white/5 p-2.5 rounded-xl text-xs font-mono flex justify-between">
                <span className="text-gray-500">Coordinates:</span>
                <span className="font-bold">{p.checkpoint.lat.toFixed(5)}°, {p.checkpoint.lng.toFixed(5)}°</span>
              </div>
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={p.onEditCheckpoint} className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-gray-100 dark:bg-white/10 text-xs font-bold"><FiEdit2 size={13} /> Edit</button>
                <button type="button" onClick={p.onRepinCheckpoint} className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-cyan-500/10 text-xs font-bold text-cyan-600"><FiCrosshair size={13} /> Re-Pin</button>
                <button type="button" onClick={p.onRemoveCheckpoint} className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500" title="Remove Checkpoint"><FiTrash2 size={14} /></button>
              </div>
            </div>
          </LeafletPopup>
        </LeafletMarker>
      )}

      {p.userDeviceLocation && (
        <>
          {p.userDeviceLocation.accuracy && (
            <LeafletCircle center={[p.userDeviceLocation.lat, p.userDeviceLocation.lng]} radius={Math.min(p.userDeviceLocation.accuracy, 200)} pathOptions={{ color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.1, weight: 1.5, dashArray: '4, 4' }} />
          )}
          <LeafletMarker position={[p.userDeviceLocation.lat, p.userDeviceLocation.lng]} icon={createUserDeviceIcon()}>
            <LeafletPopup minWidth={280} className="custom-glass-popup">
              <div className="p-3 space-y-3">
                <div className="flex items-center gap-2.5 pb-2 border-b border-gray-100 dark:border-white/10">
                  <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600"><FiUser size={20} /></div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-blue-600">Current Device Location</span>
                    <h4 className="text-sm font-black text-gray-900 dark:text-white">{p.user?.full_name || p.user?.email || 'Logged-in Warden'}</h4>
                  </div>
                </div>
                <div className="bg-gray-50 dark:bg-white/5 p-2.5 rounded-xl text-xs font-mono space-y-1">
                  <div className="flex justify-between"><span>GPS:</span><span className="font-bold">{p.userDeviceLocation.lat.toFixed(5)}°, {p.userDeviceLocation.lng.toFixed(5)}°</span></div>
                  {p.userDeviceLocation.accuracy && <div className="flex justify-between"><span>Accuracy:</span><span className="font-bold text-emerald-600">±{Math.round(p.userDeviceLocation.accuracy)}m</span></div>}
                </div>
                <button type="button" onClick={p.onSetDeviceAsCheckpoint} className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-blue-600 text-xs font-bold text-white"><FiShield size={13} /> Set as Checkpoint</button>
              </div>
            </LeafletPopup>
          </LeafletMarker>
        </>
      )}
    </>
  );
}
