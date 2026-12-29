import { useState, useEffect, useRef } from 'react';
import { outpassAPI } from '../../api/endpoints';
import StatusBadge from '../../components/StatusBadge';
import Loading from '../../components/Loading';
import { ApproveOutpassModal, RejectOutpassModal } from '../../components/approval/ApprovalModals';
import { FiAlertCircle, FiCalendar, FiCheck, FiCheckSquare, FiClock, FiMinusSquare, FiRefreshCw, FiSearch, FiSquare, FiX } from 'react-icons/fi';
import toastService from '../../utils/toastService';
import { getErrorMessage } from '../../utils/errorMessages';

export default function ApprovalQueue() {
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [wardenNotes, setWardenNotes] = useState('');
  const [rejectTarget, setRejectTarget] = useState<number | null>(null);
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [approveTarget, setApproveTarget] = useState<number | null>(null);
  const [approveNotes, setApproveNotes] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const intervalRef = useRef<any>(null);

  const fetchPendingRequests = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const response = await outpassAPI.getPendingRequests();
      setRequests(response.data);
      if (!silent) setSelectedIds(new Set());
      setError('');
    } catch (err: any) {
      if (!silent) {
        const errorMsg = err.response?.data?.detail || 'Failed to fetch requests';
        setError(errorMsg);
        toastService.error(errorMsg);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => { fetchPendingRequests(); }, []);
  useEffect(() => {
    if (autoRefresh) intervalRef.current = setInterval(() => fetchPendingRequests(true), 30000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [autoRefresh]);

  const handleApproveConfirm = async () => {
    if (approveTarget === null) return;
    const requestId = approveTarget;
    setApproveModalOpen(false);
    setActionLoading(requestId);
    try {
      await outpassAPI.approveRequest(requestId, approveNotes);
      setRequests((prev) => prev.filter((r) => r.id !== requestId));
      setSelectedIds((prev) => { const n = new Set(prev); n.delete(requestId); return n; });
      toastService.success('Outpass request approved!');
    } catch (err: any) {
      toastService.error(getErrorMessage(err, 'UPDATE_REQUEST'));
    } finally {
      setActionLoading(null);
      setApproveTarget(null);
      setApproveNotes('');
    }
  };

  const executeBulkAction = async (action: string, rejectionReason = '') => {
    const ids = Array.from(selectedIds);
    setBulkLoading(true);
    try {
      const res = await outpassAPI.bulkAction(ids, action, rejectionReason);
      const { success, failed } = res.data;
      setRequests((prev) => prev.filter((r) => !success.includes(r.id)));
      setSelectedIds(new Set());
      toastService.success(`${success.length} request(s) ${action}${failed.length ? `, ${failed.length} failed` : ''}`);
    } catch (err: any) {
      toastService.error(getErrorMessage(err, 'UPDATE_REQUEST'));
    } finally {
      setBulkLoading(false);
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectReason.trim()) return toastService.error('Please enter a rejection reason');
    setRejectModalOpen(false);
    if (rejectTarget !== null) {
      setActionLoading(rejectTarget);
      try {
        await outpassAPI.rejectRequest(rejectTarget, rejectReason, wardenNotes);
        setRequests((prev) => prev.filter((r) => r.id !== rejectTarget));
        setSelectedIds((prev) => { const n = new Set(prev); n.delete(rejectTarget); return n; });
        toastService.success('Request rejected');
      } catch (err: any) {
        toastService.error(getErrorMessage(err, 'UPDATE_REQUEST'));
      } finally {
        setActionLoading(null);
      }
    } else {
      await executeBulkAction('rejected', rejectReason);
    }
    setRejectReason('');
    setWardenNotes('');
  };

  const toggleSelect = (id: number) =>
    setSelectedIds((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const allSelected = requests.length > 0 && selectedIds.size === requests.length;
  const someSelected = selectedIds.size > 0 && selectedIds.size < requests.length;
  const filteredRequests = requests.filter((r) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return [r.student_name, r.student_id, r.destination, r.reason].some((v) => (v || '').toLowerCase().includes(q));
  });

  if (loading) return <Loading message="Loading pending requests..." />;

  return (
    <div className="space-y-8 animate-fade-in group/main w-full">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-500 font-bold text-xs uppercase tracking-widest mb-2"><FiCheckSquare size={14} /> Admin Panel</div>
          <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white tracking-tight">Approval Queue</h1>
          <p className="text-gray-500 dark:text-gray-400 font-medium mt-2">{requests.length} pending request{requests.length !== 1 ? 's' : ''} awaiting your review</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={() => setAutoRefresh(!autoRefresh)} className={`btn-secondary flex items-center gap-2 ${autoRefresh ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400' : ''}`}>
            <div className={`w-2 h-2 rounded-full ${autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`} />
            <span className="font-bold text-sm tracking-wide">{autoRefresh ? 'Auto Sync' : 'Paused'}</span>
          </button>
          <button onClick={() => fetchPendingRequests()} disabled={loading} className="btn-secondary flex items-center gap-2">
            <FiRefreshCw className={loading ? 'animate-spin' : ''} size={18} /><span className="font-bold text-sm tracking-wide">Refresh</span>
          </button>
        </div>
      </div>

      <div className="premium-card glass p-2 max-w-2xl border-white/20">
        <div className="relative group">
          <FiSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
          <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search by student, ID, or destination..." className="w-full pr-4 py-3 bg-white/50 dark:bg-white/5 border-transparent rounded-xl focus:outline-none font-bold text-sm text-gray-700 dark:text-gray-200" style={{ paddingLeft: '3rem' }} />
        </div>
      </div>

      {error && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-600 p-4 rounded-2xl flex items-center gap-3">
          <FiAlertCircle size={20} className="shrink-0" /><span className="font-bold text-sm">{error}</span>
          <button onClick={() => setError('')} className="ml-auto p-1 hover:bg-rose-500/20 rounded-lg"><FiX size={16} /></button>
        </div>
      )}

      {requests.length === 0 ? (
        <div className="premium-card glass p-20 text-center flex flex-col items-center justify-center">
          <div className="w-24 h-24 bg-gradient-to-br from-emerald-100 to-emerald-50 rounded-full flex items-center justify-center mb-6 border border-emerald-500/20"><FiCheck size={48} className="text-emerald-500" /></div>
          <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">All Clear!</h3>
          <p className="text-gray-500 dark:text-gray-400 font-medium max-w-sm">No new outpass requests discovered.</p>
        </div>
      ) : (
        <>
          <div className={`sticky top-2 z-30 premium-card p-3 flex flex-wrap items-center justify-between gap-4 transition-all duration-500 ${selectedIds.size > 0 ? 'glass bg-indigo-600 border-indigo-500/50 shadow-2xl scale-[1.02]' : 'bg-white/80 dark:bg-slate-900/80'}`}>
            <button onClick={() => setSelectedIds(allSelected ? new Set() : new Set(requests.map((r) => r.id)))} className={`flex items-center gap-3 px-4 py-2 rounded-xl font-bold text-sm uppercase ${selectedIds.size > 0 ? 'text-white' : 'text-gray-500 hover:bg-gray-100'}`}>
              {allSelected ? <FiCheckSquare size={22} /> : someSelected ? <FiMinusSquare size={22} /> : <FiSquare size={22} />}
              <span>{allSelected ? 'Clear' : 'Select All'}</span>
            </button>
            {selectedIds.size > 0 && (
              <div className="flex items-center gap-3">
                <span className="hidden sm:inline-block px-4 py-2 bg-white/20 text-white rounded-xl text-xs font-black">{selectedIds.size} SELECTED</span>
                <button onClick={() => executeBulkAction('approved')} disabled={bulkLoading} className="flex items-center gap-2 bg-white text-indigo-600 px-6 py-2.5 rounded-xl text-sm font-black shadow-xl disabled:opacity-50"><FiCheck size={18} /> {bulkLoading ? 'Wait...' : 'Approve'}</button>
                <button onClick={() => { setRejectTarget(null); setRejectReason(''); setWardenNotes(''); setRejectModalOpen(true); }} disabled={bulkLoading} className="flex items-center gap-2 bg-rose-500/20 hover:bg-rose-500 text-white border border-white/20 px-6 py-2.5 rounded-xl text-sm font-black disabled:opacity-50"><FiX size={18} /> {bulkLoading ? 'Wait...' : 'Reject'}</button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 pb-12">
            {filteredRequests.map((request) => {
              const isSelected = selectedIds.has(request.id);
              return (
                <div key={request.id} onClick={() => toggleSelect(request.id)} className={`premium-card glass p-6 cursor-pointer transition-all duration-500 flex flex-col gap-6 ${isSelected ? 'ring-2 ring-indigo-500/50 bg-indigo-500/5 shadow-2xl scale-[1.01]' : 'hover:shadow-xl hover:border-indigo-500/30'}`}>
                  <div className="flex items-start gap-4">
                    <div className="mt-1" onClick={(e) => { e.stopPropagation(); toggleSelect(request.id); }}>
                      {isSelected ? <FiCheckSquare size={26} className="text-indigo-600" /> : <FiSquare size={26} className="text-gray-300" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-3 mb-1.5">
                        <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight truncate">{request.destination}</h2>
                        <StatusBadge status={request.status} />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="text-xs font-black text-indigo-600 uppercase tracking-widest">{request.student_name}</span>
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase">ID: {request.student_id}</span>
                      </div>
                    </div>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 text-sm font-medium italic border-l-2 border-indigo-500/20 pl-4 py-1">&quot;{request.reason}&quot;</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="bg-slate-50/80 dark:bg-white/5 p-4 rounded-2xl border border-slate-200/80 dark:border-white/5">
                      <span className="flex items-center gap-2 font-bold text-slate-500 uppercase text-[10px] mb-2"><FiCalendar size={14} /> Departure</span>
                      <span className="font-bold text-slate-900 dark:text-slate-100 block text-sm">{new Date(request.departure_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
                    </div>
                    <div className="bg-slate-50/80 dark:bg-white/5 p-4 rounded-2xl border border-slate-200/80 dark:border-white/5">
                      <span className="flex items-center gap-2 font-bold text-slate-500 uppercase text-[10px] mb-2"><FiClock size={14} /> Return</span>
                      <span className="font-bold text-slate-900 dark:text-slate-100 block text-sm">{new Date(request.expected_return_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3 mt-auto pt-6 border-t border-gray-100 dark:border-white/5" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => { setApproveTarget(request.id); setApproveNotes(''); setApproveModalOpen(true); }} disabled={actionLoading === request.id} className="flex-1 btn-primary py-3"><FiCheck size={18} /> {actionLoading === request.id ? 'Wait...' : 'Approve'}</button>
                    <button onClick={() => { setRejectTarget(request.id); setRejectReason(''); setWardenNotes(''); setRejectModalOpen(true); }} disabled={actionLoading === request.id} className="flex-1 btn-secondary py-3 border-rose-500/30 text-rose-500 hover:bg-rose-500 hover:text-white"><FiX size={18} /> Reject</button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {approveModalOpen && <ApproveOutpassModal notes={approveNotes} onNotesChange={setApproveNotes} onClose={() => setApproveModalOpen(false)} onConfirm={handleApproveConfirm} />}
      {rejectModalOpen && <RejectOutpassModal isBulk={rejectTarget === null} reason={rejectReason} notes={wardenNotes} onReasonChange={setRejectReason} onNotesChange={setWardenNotes} onClose={() => setRejectModalOpen(false)} onConfirm={handleRejectConfirm} />}
    </div>
  );
}
