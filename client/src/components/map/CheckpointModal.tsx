import { FiNavigation, FiShield, FiX } from 'react-icons/fi';

interface CheckpointModalProps {
  name: string;
  locatingDevice: boolean;
  onNameChange: (v: string) => void;
  onUseCurrentGps: () => void;
  onClose: () => void;
  onSave: () => void;
}

export function CheckpointModal({ name, locatingDevice, onNameChange, onUseCurrentGps, onClose, onSave }: CheckpointModalProps) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-md p-4">
      <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="p-6 border-b border-gray-100 dark:border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-cyan-500/10 text-cyan-500"><FiShield size={24} /></div>
            <div>
              <h3 className="text-base font-black text-gray-900 dark:text-white uppercase tracking-tight">Warden Checkpoint Config</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">Customize security post name and zone radius</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 dark:hover:bg-white/5"><FiX size={20} /></button>
        </div>

        <div className="p-6 space-y-5">
          <div className="space-y-2">
            <label className="text-[11px] font-black uppercase tracking-wider text-gray-600 dark:text-gray-300">Checkpoint Name / Label</label>
            <input type="text" value={name} onChange={(e) => onNameChange(e.target.value)} placeholder="e.g. Main Campus Gate" className="w-full px-4 py-3 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-2xl text-sm font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/40" />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {['Main Security Gate', 'Hostel Block Gate', 'North Checkpoint', 'Campus Exit'].map((preset) => (
                <button key={preset} type="button" onClick={() => onNameChange(preset)} className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-white/5 hover:bg-cyan-500/10 hover:text-cyan-500 text-gray-600 dark:text-gray-400">{preset}</button>
              ))}
            </div>
          </div>
          <div className="pt-2 border-t border-gray-100 dark:border-white/5">
            <button type="button" onClick={onUseCurrentGps} disabled={locatingDevice} className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-gray-200 dark:border-white/10 hover:border-cyan-500 text-xs font-bold text-gray-700 dark:text-gray-200 disabled:opacity-50">
              <FiNavigation size={14} className="text-cyan-500" />
              {locatingDevice ? 'Detecting Device GPS...' : 'Use My Current GPS Position'}
            </button>
          </div>
        </div>

        <div className="p-6 bg-gray-50/50 dark:bg-white/5 border-t border-gray-100 dark:border-white/5 flex gap-3">
          <button type="button" onClick={onClose} className="flex-1 py-3 px-4 rounded-2xl text-xs font-black uppercase tracking-wider text-gray-600 dark:text-gray-400 hover:bg-gray-200/50">Cancel</button>
          <button type="button" onClick={onSave} className="flex-1 py-3 px-4 rounded-2xl text-xs font-black uppercase tracking-wider bg-cyan-500 hover:bg-cyan-600 text-white shadow-lg shadow-cyan-500/25">Save Checkpoint</button>
        </div>
      </div>
    </div>
  );
}
