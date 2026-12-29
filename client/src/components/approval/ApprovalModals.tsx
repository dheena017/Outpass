import { createPortal } from 'react-dom';
import { FiAlertCircle, FiCheck, FiSearch, FiX } from 'react-icons/fi';

export function ApproveOutpassModal({ notes, onNotesChange, onClose, onConfirm }: any) {
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto custom-scrollbar">
      <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md animate-fade-in" onClick={onClose} />
      <div className="relative w-full max-w-lg my-auto bg-white dark:bg-slate-900 rounded-3xl shadow-2xl animate-zoom-in border border-slate-200/80 dark:border-slate-800 max-h-[calc(100vh-2rem)] flex flex-col overflow-hidden z-10">
        <div className="flex items-start justify-between p-6 pb-4 border-b border-slate-100 dark:border-slate-800/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0"><FiCheck size={22} /></div>
            <div>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">Approve Outpass</h3>
              <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-0.5">Optional instructions or rules for the student</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close dialog"><FiX size={20} /></button>
        </div>
        <div className="p-6 overflow-y-auto custom-scrollbar space-y-4 flex-1">
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Warden Instructions / Notes (Optional)</label>
            <textarea value={notes} onChange={(e) => onNotesChange(e.target.value)} placeholder="e.g. Return before 9:00 PM, maintain GPS tracking..." rows={3} className="input-field resize-none text-sm pt-3" />
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {['Return before 9:00 PM', 'Maintain GPS active', 'Approved as requested', 'Parent notified'].map((chip) => (
              <button key={chip} type="button" onClick={() => onNotesChange(chip)} className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200/60 dark:border-slate-700/60">+ {chip}</button>
            ))}
          </div>
        </div>
        <div className="p-5 sm:p-6 pt-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/60 flex flex-col-reverse sm:flex-row gap-3 shrink-0">
          <button onClick={onClose} className="btn-secondary flex-1 py-3 text-sm font-bold">Cancel</button>
          <button onClick={onConfirm} className="btn-primary flex-1 py-3 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 shadow-emerald-500/25 text-sm font-bold">Confirm Approval</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function RejectOutpassModal({ isBulk, reason, notes, onReasonChange, onNotesChange, onClose, onConfirm }: any) {
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto custom-scrollbar">
      <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md animate-fade-in" onClick={onClose} />
      <div className="relative w-full max-w-lg my-auto bg-white dark:bg-slate-900 rounded-3xl shadow-2xl animate-zoom-in border border-slate-200/80 dark:border-slate-800 max-h-[calc(100vh-2rem)] flex flex-col overflow-hidden z-10">
        <div className="flex items-start justify-between p-6 pb-4 border-b border-slate-100 dark:border-slate-800/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 dark:bg-rose-900/40 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0"><FiX size={22} /></div>
            <div>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">{isBulk ? 'Bulk Rejection' : 'Reject Outpass'}</h3>
              <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-0.5">A reason is required to notify the student</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close dialog"><FiX size={20} /></button>
        </div>
        <div className="p-6 overflow-y-auto custom-scrollbar space-y-5 flex-1">
          <div className="space-y-2">
            <label className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">Official Reason (Visible to Student)</label>
            <div className="relative group">
              <FiAlertCircle className="absolute left-4 top-3.5 text-rose-400 pointer-events-none" size={17} />
              <textarea autoFocus value={reason} onChange={(e) => onReasonChange(e.target.value)} placeholder="e.g. Examination period, missing parental consent..." rows={3} className="input-field border-rose-200 dark:border-rose-900/40 focus:border-rose-500 focus:ring-rose-500/20 text-sm resize-none pt-3" style={{ paddingLeft: '2.75rem' }} />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['Exceeds curfew hours', 'Examinations in progress', 'Incomplete destination details', 'Hostel discipline policy'].map((chip) => (
              <button key={chip} type="button" onClick={() => onReasonChange(chip)} className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-300 hover:bg-rose-100 border border-rose-200/60 dark:border-rose-800/40">+ {chip}</button>
            ))}
          </div>
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">Internal Note (Warden Office Only)</label>
            <div className="relative group">
              <FiSearch className="absolute left-4 top-3.5 text-slate-400 pointer-events-none" size={17} />
              <textarea value={notes} onChange={(e) => onNotesChange(e.target.value)} placeholder="Private records for office review..." rows={2} className="input-field text-sm italic resize-none pt-3" style={{ paddingLeft: '2.75rem' }} />
            </div>
          </div>
        </div>
        <div className="p-5 sm:p-6 pt-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/60 flex flex-col-reverse sm:flex-row gap-3 shrink-0">
          <button onClick={onClose} className="btn-secondary flex-1 py-3 text-sm font-bold">Go Back</button>
          <button onClick={onConfirm} className="btn-primary flex-1 py-3 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 shadow-rose-500/25 text-white text-sm font-bold">Confirm Rejection</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
