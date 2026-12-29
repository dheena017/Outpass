import { createPortal } from 'react-dom';
import { FiCalendar, FiDownload, FiList, FiX } from 'react-icons/fi';

interface ExportModalProps {
  filters: { status: string; start_date: string; end_date: string };
  onChange: (next: { status: string; start_date: string; end_date: string }) => void;
  onClose: () => void;
  onSubmit: (e: any) => void;
}

export function AnalyticsExportModal({ filters, onChange, onClose, onSubmit }: ExportModalProps) {
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto custom-scrollbar">
      <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md animate-fade-in" onClick={onClose} />
      <div className="relative w-full max-w-lg my-auto bg-white dark:bg-slate-900 rounded-3xl shadow-2xl animate-zoom-in border border-slate-200/80 dark:border-slate-800 max-h-[calc(100vh-2rem)] flex flex-col overflow-hidden z-10">
        <div className="flex items-start justify-between p-6 pb-4 border-b border-slate-100 dark:border-slate-800/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <FiDownload size={22} />
            </div>
            <div>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">Export Metrics</h3>
              <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-0.5">Generate a filtered CSV intelligence report</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" aria-label="Close dialog">
            <FiX size={20} />
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-6 overflow-y-auto custom-scrollbar space-y-5 flex-1">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">Status Classification</label>
              <div className="relative group">
                <FiList className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors pointer-events-none" size={18} />
                <select className="input-field py-3 text-sm font-medium" value={filters.status} onChange={(e) => onChange({ ...filters, status: e.target.value })} style={{ paddingLeft: '2.75rem' }}>
                  <option value="">All Scopes</option>
                  <option value="pending">Pending Review</option>
                  <option value="approved">Verified Approvals</option>
                  <option value="rejected">Denied Requests</option>
                  <option value="active">Active Deployments</option>
                  <option value="closed">Successfully Closed</option>
                  <option value="expired">Late Expired</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">Start Date</label>
                <div className="relative group">
                  <FiCalendar className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={17} />
                  <input type="date" className="input-field py-3 pr-4 [color-scheme:light] dark:[color-scheme:dark] text-sm font-medium" value={filters.start_date} onChange={(e) => onChange({ ...filters, start_date: e.target.value })} style={{ paddingLeft: '2.75rem' }} />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">End Date</label>
                <div className="relative group">
                  <FiCalendar className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={17} />
                  <input type="date" className="input-field py-3 pr-4 [color-scheme:light] dark:[color-scheme:dark] text-sm font-medium" value={filters.end_date} onChange={(e) => onChange({ ...filters, end_date: e.target.value })} min={filters.start_date} style={{ paddingLeft: '2.75rem' }} />
                </div>
              </div>
            </div>
          </div>
          <div className="p-5 sm:p-6 pt-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/60 flex flex-col-reverse sm:flex-row gap-3 shrink-0">
            <button type="button" onClick={onClose} className="btn-secondary flex-1 py-3 text-sm font-bold">Cancel</button>
            <button type="submit" className="btn-primary flex-1 py-3 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 shadow-emerald-500/25 text-sm font-bold">Download CSV</button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
