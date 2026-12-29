import { FiCrosshair, FiEdit2, FiMapPin, FiMenu, FiNavigation, FiSearch, FiShield } from 'react-icons/fi';
import type { WardenCheckpoint } from './mapConfig';

interface ActiveOpsSidebarProps {
  sidebarOpen: boolean;
  connectionStatus: string;
  checkpoint: WardenCheckpoint | null;
  searchQuery: string;
  activeFilter: string;
  students: any[];
  selectedStudentId: any;
  onCloseSidebar: () => void;
  onReconnect: () => void;
  onCenterCheckpoint: () => void;
  onStartPinning: () => void;
  onOpenCheckpointModal: () => void;
  onSearchChange: (q: string) => void;
  onFilterChange: (f: string) => void;
  onSelectStudent: (s: any) => void;
}

export function ActiveOpsSidebar(p: ActiveOpsSidebarProps) {
  return (
    <div className={`flex-shrink-0 bg-white/85 dark:bg-[#151921]/90 backdrop-blur-3xl border-l border-gray-200 dark:border-white/10 shadow-2xl z-20 flex flex-col transition-all duration-500 ${p.sidebarOpen ? 'w-80 sm:w-96 relative translate-x-0' : 'w-0 translate-x-full overflow-hidden'}`}>
      <div className="flex items-center justify-between p-6 border-b border-gray-100 dark:border-white/5">
        <div className="flex flex-col">
          <div className="flex items-center gap-2 text-indigo-500 font-black text-[10px] uppercase tracking-[0.2em] mb-1"><FiSearch size={12} /> Intelligence</div>
          <h2 className="text-xl font-black text-gray-900 dark:text-white uppercase tracking-tight">Active Ops</h2>
        </div>
        <button onClick={p.onCloseSidebar} className="p-2 text-gray-400 hover:text-gray-900 dark:hover:text-white bg-gray-50 dark:bg-white/5 rounded-xl" title="Collapse Ops Panel">
          <FiMenu size={20} />
        </button>
      </div>

      <div className="px-6 py-4 space-y-3">
        <div className="premium-card glass p-4 bg-gray-50/50 dark:bg-white/5 border-white/20">
          <div className="flex items-center gap-3">
            <div className={`h-3 w-3 rounded-full flex-shrink-0 ${p.connectionStatus === 'connected' ? 'bg-emerald-500' : 'bg-rose-500 animate-pulse'}`} />
            <div>
              <span className="text-[10px] font-black tracking-[0.15em] uppercase text-gray-400 block">System Link</span>
              <span className="text-xs font-bold text-gray-700 dark:text-gray-200 uppercase">{p.connectionStatus === 'connected' ? 'Established • Live' : 'Link Interrupted'}</span>
            </div>
          </div>
          {p.connectionStatus !== 'connected' && (
            <button onClick={p.onReconnect} className="mt-4 w-full text-[10px] font-black tracking-widest uppercase bg-rose-500 text-white px-4 py-2.5 rounded-xl">Re-establish Link</button>
          )}
        </div>

        <div className="premium-card glass p-4 bg-gray-50/50 dark:bg-white/5 border border-cyan-500/20 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-500"><FiShield size={18} /></div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-cyan-600 block">Warden Checkpoint</span>
                <span className="text-xs font-black text-gray-900 dark:text-white truncate max-w-[160px] block">{p.checkpoint ? p.checkpoint.name : 'No Checkpoint Set'}</span>
              </div>
            </div>
            <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${p.checkpoint ? 'bg-cyan-500/10 text-cyan-600' : 'bg-amber-500/10 text-amber-500'}`}>
              {p.checkpoint ? 'PINNED' : 'UNSET'}
            </span>
          </div>

          {p.checkpoint ? (
            <div className="space-y-3">
              <div className="text-[11px] font-mono text-gray-500 bg-white/60 dark:bg-black/20 px-3 py-1.5 rounded-xl flex items-center justify-between">
                <span className="flex items-center gap-1.5"><FiMapPin size={12} className="text-cyan-500" /> {p.checkpoint.lat.toFixed(5)}°, {p.checkpoint.lng.toFixed(5)}°</span>
                <button type="button" onClick={p.onCenterCheckpoint} className="text-[10px] font-black uppercase text-cyan-600 hover:underline">Locate</button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button type="button" onClick={p.onCenterCheckpoint} className="flex items-center justify-center gap-1 text-[10px] font-black uppercase bg-cyan-500 text-white px-2 py-2 rounded-xl"><FiNavigation size={12} /> Center</button>
                <button type="button" onClick={p.onStartPinning} className="flex items-center justify-center gap-1 text-[10px] font-black uppercase bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-200 px-2 py-2 rounded-xl"><FiCrosshair size={12} /> Re-Pin</button>
                <button type="button" onClick={p.onOpenCheckpointModal} className="flex items-center justify-center gap-1 text-[10px] font-black uppercase bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-200 px-2 py-2 rounded-xl"><FiEdit2 size={12} /> Edit</button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              <p className="text-[11px] text-gray-500 dark:text-gray-400">Drop a live security post or campus gate pin anywhere on the map.</p>
              <button type="button" onClick={p.onStartPinning} className="w-full flex items-center justify-center gap-2 text-[10px] font-black tracking-widest uppercase bg-cyan-500 hover:bg-cyan-600 text-white px-4 py-2.5 rounded-xl">
                <FiMapPin size={14} /> Pin Checkpoint On Map
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="px-6 pb-4 space-y-4">
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400"><FiSearch size={16} /></div>
          <input type="text" placeholder="Filter by ID or Name..." value={p.searchQuery} onChange={(e) => p.onSearchChange(e.target.value)} className="w-full !pl-11 pr-4 py-2.5 bg-gray-50/80 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl text-xs font-bold text-gray-900 dark:text-white focus:outline-none" />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          {[{ id: 'all', label: 'All' }, { id: 'overdue', label: 'Overdue' }, { id: 'moving', label: 'Moving' }].map((f) => (
            <button key={f.id} onClick={() => p.onFilterChange(f.id)} className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest whitespace-nowrap ${p.activeFilter === f.id ? 'bg-indigo-500 text-white' : 'bg-white dark:bg-white/5 text-gray-500 border border-gray-100 dark:border-white/5'}`}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 pb-10 space-y-2 custom-scrollbar">
        {p.students.length === 0 ? (
          <div className="py-20 text-center opacity-50"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">Zero matches in sector</p></div>
        ) : (
          p.students.map((student) => {
            const isSelected = p.selectedStudentId === student.student_id;
            return (
              <button key={student.student_id} onClick={() => p.onSelectStudent(student)} className={`w-full p-4 rounded-2xl transition-all border ${isSelected ? 'bg-blue-500/10 border-blue-500/30 shadow-xl' : 'border-transparent hover:bg-gray-50 dark:hover:bg-white/5'}`}>
                <div className="flex items-center gap-4">
                  <div className="relative">
                    <div className="h-12 w-12 rounded-2xl flex items-center justify-center text-white font-black text-sm shadow-lg" style={{ backgroundColor: student.color }}>
                      {student.student_name.slice(0, 2).toUpperCase()}
                    </div>
                    {student.isOverdue && <div className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 rounded-full border-2 border-white animate-pulse" />}
                  </div>
                  <div className="flex-1 min-w-0 text-left">
                    <h4 className={`text-sm font-black uppercase truncate ${isSelected ? 'text-blue-500' : 'text-gray-900 dark:text-white'}`}>{student.student_name}</h4>
                    <div className="flex items-center gap-2 mt-0.5 text-[10px] font-bold text-gray-400 uppercase">
                      <span>{student.student_id}</span><span>•</span><span className="truncate">{student.destination}</span>
                    </div>
                    {student.latitude !== 0 && student.longitude !== 0 ? (
                      <div className="mt-1 flex items-center gap-1.5 text-[10px] font-mono text-emerald-600 font-bold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span>{student.latitude.toFixed(5)}°, {student.longitude.toFixed(5)}°</span>
                      </div>
                    ) : (
                      <div className="mt-1 text-[10px] text-slate-400 italic">Awaiting GPS broadcast</div>
                    )}
                  </div>
                </div>
                {student.battery_level !== null && (
                  <div className="mt-4 flex items-center gap-3">
                    <div className="flex-1 h-1.5 bg-gray-100 dark:bg-white/5 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${student.battery_level <= 20 ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{ width: `${student.battery_level}%` }} />
                    </div>
                    <span className={`text-[10px] font-black ${student.battery_level <= 20 ? 'text-rose-500' : 'text-gray-400'}`}>{student.battery_level}%</span>
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
