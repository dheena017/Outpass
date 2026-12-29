import { FiAlertCircle, FiCalendar, FiCheck, FiCheckCircle, FiClock, FiDownload, FiPlay, FiRefreshCw, FiX } from 'react-icons/fi';
import QRCodeDisplay from '../QRCodeDisplay';
import StatusBadge from '../StatusBadge';

function getAvailableActions(request: any) {
  const { status, departure_time } = request;
  const departure = departure_time ? new Date(departure_time) : null;
  const isBeforeDeparture = Boolean(departure && new Date() < departure);
  if (status === 'approved') {
    return [{
      status: 'active', label: 'Start Outpass', icon: FiPlay, disabled: isBeforeDeparture,
      disabledReason: departure ? `Available from ${departure.toLocaleDateString()} ${departure.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : null,
    }];
  }
  if (status === 'active') {
    return [{
      status: 'closed', label: 'Mark as Returned', icon: FiCheckCircle, disabled: isBeforeDeparture,
      disabledReason: isBeforeDeparture ? 'Cannot return before departure time' : null,
    }];
  }
  return [];
}

function OutpassLifecycleStepper({ request }: { request: any }) {
  const isRejected = request.status === 'rejected';
  const steps = [
    { key: 'submitted', title: 'Submitted', desc: 'Request created', status: 'done' },
    { key: 'approval', title: isRejected ? 'Rejected' : 'Warden Review', desc: isRejected ? request.rejection_reason || 'Declined' : request.status === 'pending' ? 'Pending decision' : 'Approved', status: isRejected ? 'rejected' : request.status === 'pending' ? 'current' : 'done' },
    { key: 'exit', title: 'Campus Departure', desc: ['active', 'closed'].includes(request.status) ? 'Checked out at gate' : request.status === 'approved' ? 'Ready for exit' : 'Awaiting approval', status: ['active', 'closed'].includes(request.status) ? 'done' : request.status === 'approved' ? 'current' : 'pending' },
    { key: 'entry', title: 'Campus Return', desc: request.status === 'closed' ? 'Returned safely' : request.status === 'active' ? 'Currently outside' : 'Pending departure', status: request.status === 'closed' ? 'done' : request.status === 'active' ? 'current' : 'pending' },
  ];
  return (
    <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/5">
      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
        <FiClock size={13} className="text-blue-500" /> Outpass Journey
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 relative">
        {steps.map((s, idx) => {
          const dotColor = s.status === 'done' ? 'bg-emerald-500 text-white' : s.status === 'current' ? 'bg-blue-600 text-white ring-4 ring-blue-500/20 animate-pulse' : s.status === 'rejected' ? 'bg-rose-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500';
          return (
            <div key={s.key} className="flex flex-col items-start gap-1">
              <div className="flex items-center gap-2 w-full">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${dotColor}`}>
                  {s.status === 'done' ? <FiCheck size={13} /> : s.status === 'rejected' ? <FiX size={13} /> : idx + 1}
                </div>
                {idx < steps.length - 1 && <div className={`hidden sm:block flex-1 h-0.5 rounded-full ${s.status === 'done' ? 'bg-emerald-500/60' : 'bg-slate-200 dark:bg-slate-800'}`} />}
              </div>
              <p className="text-xs font-bold leading-tight mt-1 text-slate-800 dark:text-slate-200">{s.title}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">{s.desc}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function OutpassRequestCard({ request, isTimeline = false, actionLoading, onStatusUpdate, onExportPDF }: any) {
  const availableActions = getAvailableActions(request);
  return (
    <div className={`premium-card glass p-6 hover:shadow-2xl hover:border-blue-500/30 transition-all duration-500 group/card ${isTimeline ? 'w-full text-left' : ''} flex flex-col gap-5`}>
      <div className="flex flex-col-reverse sm:flex-row justify-between items-start gap-4">
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-3 mb-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">{request.destination}</h2>
            <StatusBadge status={request.status} />
          </div>
          <p className="text-slate-600 dark:text-slate-300 text-sm font-medium line-clamp-2 leading-relaxed">{request.reason}</p>
        </div>
        {['pending', 'approved', 'active', 'closed'].includes(request.status) && (
          <div className="p-1 rounded-2xl bg-white dark:bg-slate-900 shadow-xl border border-gray-100 dark:border-white/5 shrink-0">
            <QRCodeDisplay value={`${window.location.protocol}//${window.location.host}/validate/${request.id}`} size={76} requestId={request.id} label="SCAN" status={request.status} />
          </div>
        )}
      </div>

      <OutpassLifecycleStepper request={request} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-4 sm:p-5 rounded-2xl bg-slate-50/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/5 text-sm text-left">
        <div className="flex flex-col gap-1.5">
          <span className="flex items-center gap-2 font-bold text-slate-500 uppercase text-[10px]"><FiCalendar size={14} className="text-blue-500" /> Departure</span>
          <span className="font-bold text-slate-900 dark:text-slate-100">{new Date(request.departure_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="flex items-center gap-2 font-bold text-slate-500 uppercase text-[10px]"><FiClock size={14} className="text-blue-500" /> Expected Return</span>
          <span className="font-bold text-slate-900 dark:text-slate-100">{new Date(request.expected_return_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
        </div>
        {request.actual_return_time && (
          <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
            <span className="flex items-center gap-2 font-bold text-emerald-600 uppercase text-[10px]"><FiCheckCircle size={14} /> Actual Return</span>
            <span className="font-bold text-emerald-600">{new Date(request.actual_return_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
          </div>
        )}
      </div>

      {request.rejection_reason && (
        <div className="bg-rose-500/10 border border-rose-500/20 p-4 rounded-2xl text-left flex items-start gap-3">
          <FiAlertCircle className="text-rose-500 mt-1 shrink-0" size={18} />
          <div>
            <p className="text-[10px] font-bold text-rose-600 uppercase tracking-widest mb-1">Rejection Reason</p>
            <p className="text-sm font-medium text-rose-800 dark:text-rose-300">{request.rejection_reason}</p>
          </div>
        </div>
      )}

      {(availableActions.length > 0 || ['approved', 'active', 'closed'].includes(request.status)) && (
        <div className="flex flex-wrap gap-3 mt-auto pt-6 border-t border-gray-100 dark:border-white/5">
          {availableActions.map((action) => {
            const Icon = action.icon;
            return (
              <button key={action.status} onClick={() => onStatusUpdate(request.id, action.status)} disabled={actionLoading === request.id || action.disabled} title={action.disabledReason || ''} className={`flex-1 flex items-center justify-center gap-2 btn-primary px-6 py-3.5 ${action.disabled ? 'opacity-50 cursor-not-allowed' : ''}`}>
                {actionLoading === request.id ? <FiRefreshCw className="animate-spin" size={18} /> : <Icon size={18} />}
                <span>{actionLoading === request.id ? 'Processing...' : action.label}</span>
              </button>
            );
          })}
          {['approved', 'active', 'closed'].includes(request.status) && (
            <button onClick={() => onExportPDF(request)} className="btn-secondary flex-1 flex items-center justify-center gap-2 px-6 py-3.5">
              <FiDownload size={18} className="text-blue-500" /><span>Download Pass</span>
            </button>
          )}
          {availableActions.some((a) => a.disabled && a.disabledReason) && (
            <div className="w-full mt-2 flex items-center gap-2 px-4 py-2 bg-amber-500/10 rounded-xl text-[11px] font-bold text-amber-600 border border-amber-500/20 uppercase">
              <FiClock size={14} /> {availableActions.find((a) => a.disabled && a.disabledReason)?.disabledReason}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
