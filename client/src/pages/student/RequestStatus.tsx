import { useState, useEffect, useRef } from 'react';
import { outpassAPI, notificationAPI } from '../../api/endpoints';
import { useAuthStore } from '../../store';
import LocationTracker from '../../components/LocationTracker';
import Loading from '../../components/Loading';
import { OutpassRequestCard } from '../../components/student/OutpassRequestCard';
import { calculateRequestMetrics, exportOutpassToPDF, urlBase64ToUint8Array } from '../../utils/outpassPdf';
import { FiAlertCircle, FiBell, FiCalendar, FiCheckCircle, FiClock, FiList, FiPlay, FiPlusSquare, FiRefreshCw, FiTrendingUp, FiX } from 'react-icons/fi';
import toastService from '../../utils/toastService';
import { getErrorMessage } from '../../utils/errorMessages';

export default function RequestStatus() {
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [filterStatus, setFilterStatus] = useState('all');
  const [sortBy, setSortBy] = useState('date-desc');
  const [viewMode, setViewMode] = useState('cards');
  const [notifEnabled, setNotifEnabled] = useState(Notification.permission === 'granted');
  const { user } = useAuthStore() as any;
  const prevStatusRef = useRef<Record<number, string>>({});

  const sendNotification = (req: any) => {
    if (Notification.permission !== 'granted') return;
    const msgs: Record<string, string> = {
      approved: `Your outpass to ${req.destination} was approved!`,
      rejected: `Your outpass to ${req.destination} was rejected.`,
      expired: `Your outpass to ${req.destination} has expired.`,
    };
    new Notification('Outpass Update', { body: msgs[req.status] || `Outpass status changed to ${req.status}`, icon: '/vite.svg' });
  };

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const response = await outpassAPI.getStudentRequests();
      setRequests(response.data);
      response.data.forEach((r: any) => { prevStatusRef.current[r.id] = r.status; });
    } catch (err: any) {
      const errorMsg = getErrorMessage(err);
      setError(errorMsg);
      toastService.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRequests(); }, [user]);
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const fresh = (await outpassAPI.getStudentRequests()).data;
        fresh.forEach((req: any) => {
          const prev = prevStatusRef.current[req.id];
          if (prev && prev !== req.status) sendNotification(req);
          prevStatusRef.current[req.id] = req.status;
        });
        setRequests(fresh);
      } catch { /* silent */ }
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const requestNotificationPermission = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return toastService.error('Push notifications are not supported on this device/browser.');
    try {
      if ((await Notification.requestPermission()) !== 'granted') return toastService.warning('Notification permission denied.');
      const publicVapidKey = (await notificationAPI.getPublicKey()).data.public_key;
      if (!publicVapidKey) return setNotifEnabled(true);
      const register = await navigator.serviceWorker.ready;
      const subscription = await register.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicVapidKey) });
      await notificationAPI.subscribe(subscription);
      setNotifEnabled(true);
      toastService.success('Push notifications enabled successfully!');
    } catch {
      toastService.error('Failed to enable push notifications.');
    }
  };

  const handleStatusUpdate = async (requestId: number, newStatus: string) => {
    setActionLoading(requestId);
    try {
      await outpassAPI.updateRequestStatus(requestId, newStatus);
      setRequests((await outpassAPI.getStudentRequests()).data);
      toastService.success(newStatus === 'active' ? 'Outpass started! Safe travels!' : newStatus === 'closed' ? 'Marked as returned. Welcome back!' : `Status updated to ${newStatus}!`);
    } catch (err: any) {
      const errDetail = err.response?.data?.detail || '';
      const msg = errDetail === 'Cannot start outpass before departure time'
        ? "Your outpass hasn't started yet! Activate on or after the departure date."
        : errDetail === 'Cannot return before departure time'
          ? "You can't return before the departure date."
          : getErrorMessage(err, 'UPDATE_REQUEST');
      setError(msg);
      toastService.error(msg);
    } finally {
      setActionLoading(null);
    }
  };

  const activeRequest = requests.find((r) => r.status === 'active');
  const metrics = calculateRequestMetrics(requests);
  const filteredRequests = [...(filterStatus === 'all' ? requests : requests.filter((r) => r.status === filterStatus))].sort((a, b) =>
    sortBy === 'date-desc' ? new Date(b.departure_time).getTime() - new Date(a.departure_time).getTime()
      : sortBy === 'date-asc' ? new Date(a.departure_time).getTime() - new Date(b.departure_time).getTime()
        : a.destination.localeCompare(b.destination)
  );

  if (loading) return <Loading message="Loading your requests..." />;

  return (
    <div className="space-y-8 animate-fade-in group/main w-full">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-4">
        <div>
          <div className="flex items-center gap-2 text-blue-600 font-bold text-xs uppercase tracking-widest mb-2"><FiList size={14} /> My History</div>
          <h1 className="text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">Outpass Requests</h1>
          <p className="text-slate-600 dark:text-slate-400 font-medium mt-2">Track, manage and download your active passes</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!notifEnabled ? (
            <button onClick={requestNotificationPermission} className="btn-secondary flex items-center gap-2"><FiBell size={18} className="text-amber-500" /><span>Enable Alerts</span></button>
          ) : (
            <div className="flex items-center gap-2 px-4 py-2.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 rounded-xl font-bold text-sm"><FiBell size={18} /><span>Notifications On</span></div>
          )}
          <button onClick={fetchRequests} disabled={loading} className="btn-secondary flex items-center gap-2"><FiRefreshCw size={18} /><span>Sync</span></button>
        </div>
      </div>

      {requests.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            ['Total Requests', metrics.total, '', FiList, 'text-blue-600'],
            ['Success Rate', metrics.approvalRate, '%', FiTrendingUp, 'text-emerald-600'],
            ['Avg. Duration', metrics.averageDuration, 'h', FiClock, 'text-purple-600'],
            ['Rejected', metrics.rejected, '', FiX, 'text-rose-600'],
          ].map(([label, val, suffix, Icon, color]: any) => (
            <div key={label} className="premium-card p-6 flex justify-between items-start">
              <div>
                <p className="text-xs font-extrabold text-slate-500 uppercase tracking-widest">{label}</p>
                <span className={`text-3xl font-extrabold mt-2 block ${color}`}>{val}{suffix}</span>
              </div>
              <div className={`p-3 rounded-2xl bg-slate-100 dark:bg-white/10 ${color}`}><Icon size={24} /></div>
            </div>
          ))}
        </div>
      )}

      {activeRequest && <LocationTracker activeRequestId={activeRequest.id} />}
      {error && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-600 p-4 rounded-2xl flex items-center gap-3">
          <FiAlertCircle size={20} className="shrink-0" /><span className="font-bold text-sm">{error}</span>
          <button onClick={() => setError('')} className="ml-auto p-1 hover:bg-rose-500/20 rounded-lg"><FiX size={16} /></button>
        </div>
      )}

      {requests.length === 0 ? (
        <div className="premium-card glass p-16 text-center">
          <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">No active outpasses</h3>
          <p className="text-gray-500 mb-8 max-w-sm mx-auto">You haven&apos;t submitted any outpass requests yet.</p>
          <a href="/student/request" className="btn-primary inline-flex items-center gap-2"><FiPlusSquare size={20} /> Create New Request</a>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="premium-card glass p-2 flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="flex-1 px-4 py-3 bg-white/50 dark:bg-white/5 rounded-xl font-bold text-sm">
              <option value="all">All Request Status</option>
              <option value="pending">Pending</option><option value="approved">Approved</option><option value="active">Active</option>
              <option value="rejected">Rejected</option><option value="closed">Closed</option><option value="expired">Expired</option>
            </select>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="flex-1 px-4 py-3 bg-white/50 dark:bg-white/5 rounded-xl font-bold text-sm">
              <option value="date-desc">Newest First</option><option value="date-asc">Oldest First</option><option value="destination">Destination (A-Z)</option>
            </select>
            <div className="flex bg-gray-100 dark:bg-white/5 rounded-xl p-1 h-[46px]">
              <button onClick={() => setViewMode('cards')} className={`px-4 rounded-lg font-bold text-xs ${viewMode === 'cards' ? 'bg-white dark:bg-gray-800 text-blue-600 shadow' : 'text-gray-500'}`}>Cards</button>
              <button onClick={() => setViewMode('timeline')} className={`px-4 rounded-lg font-bold text-xs ${viewMode === 'timeline' ? 'bg-white dark:bg-gray-800 text-blue-600 shadow' : 'text-gray-500'}`}>Timeline</button>
            </div>
          </div>

          {viewMode === 'cards' ? (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 pb-12">
              {filteredRequests.map((req) => (
                <OutpassRequestCard key={req.id} request={req} actionLoading={actionLoading} onStatusUpdate={handleStatusUpdate} onExportPDF={(r: any) => exportOutpassToPDF(r, user)} />
              ))}
            </div>
          ) : (
            <div className="relative py-6 pb-16 space-y-10">
              {filteredRequests.map((req) => {
                const icon = req.status === 'active' ? <FiPlay size={18} className="text-white" /> : req.status === 'rejected' ? <FiX size={18} className="text-white" /> : req.status === 'expired' ? <FiAlertCircle size={18} className="text-white" /> : <FiCheckCircle size={18} className="text-white" />;
                const color = req.status === 'approved' ? 'bg-blue-500' : req.status === 'active' ? 'bg-indigo-600 animate-pulse' : req.status === 'closed' ? 'bg-emerald-500' : req.status === 'rejected' ? 'bg-rose-500' : req.status === 'expired' ? 'bg-amber-500' : 'bg-gray-400';
                return (
                  <div key={req.id} className="relative flex items-start gap-4 sm:gap-6">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 mt-3 ${color} shadow-lg`}>{icon}</div>
                    <div className="flex-1 min-w-0 space-y-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-3 py-1 bg-blue-50 text-blue-700 font-extrabold rounded-full flex items-center gap-1.5"><FiCalendar size={13} /> {new Date(req.departure_time).toLocaleDateString()}</span>
                        <span className="text-[11px] font-semibold text-slate-400 ml-auto">Pass #{String(req.id).padStart(5, '0')}</span>
                      </div>
                      <OutpassRequestCard request={req} isTimeline actionLoading={actionLoading} onStatusUpdate={handleStatusUpdate} onExportPDF={(r: any) => exportOutpassToPDF(r, user)} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
