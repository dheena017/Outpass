import { useState, useEffect } from 'react';
import apiClient from '../../api/client';
import Loading from '../../components/Loading';
import { BarChart, DEST_COLORS, PeakHoursChart, StatCard } from '../../components/analytics/AnalyticsCharts';
import { AnalyticsExportModal } from '../../components/analytics/AnalyticsExportModal';
import { FiAlertCircle, FiCheckCircle, FiClock, FiDownload, FiMap, FiRefreshCw, FiTrendingUp, FiUsers, FiXCircle } from 'react-icons/fi';

export default function Analytics() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFilters, setExportFilters] = useState({ status: '', start_date: '', end_date: '' });

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/analytics/warden');
      setData(res.data);
      setLastUpdated(new Date());
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  if (loading) return <Loading message="Synthesizing intelligence data…" />;
  if (error) {
    return (
      <div className="p-8">
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-600 p-4 rounded-2xl flex items-center gap-3 shadow-lg">
          <FiAlertCircle size={20} /><span className="font-bold">{error}</span>
        </div>
      </div>
    );
  }

  const { summary, top_destinations, requests_by_day, peak_hours } = data;
  const maxDest = top_destinations.length > 0 ? top_destinations[0].count : 1;

  const handleExport = async (e: any) => {
    e.preventDefault();
    try {
      const params = new URLSearchParams();
      if (exportFilters.status) params.append('status_filter', exportFilters.status);
      if (exportFilters.start_date) params.append('start_date', exportFilters.start_date);
      if (exportFilters.end_date) params.append('end_date', exportFilters.end_date);
      const queryString = params.toString() ? `?${params.toString()}` : '';
      const res = await apiClient.get(`/outpasses/export-csv${queryString}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `outpass_report${queryString ? '_filtered' : ''}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      setShowExportModal(false);
    } catch { /* silent */ }
  };

  return (
    <div className="space-y-8 animate-fade-in group/main w-full">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-4">
        <div>
          <div className="flex items-center gap-2 text-blue-500 font-bold text-xs uppercase tracking-widest mb-2">
            <FiTrendingUp size={14} /> Intelligence Bureau
          </div>
          <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white tracking-tight">System Analytics</h1>
          <div className="flex items-center gap-3 mt-2">
            <div className="flex h-3 w-3 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
            </div>
            <p className="text-sm font-bold text-gray-400 uppercase tracking-widest text-[10px]">
              {lastUpdated && `Last Synchronized: ${lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={fetchAnalytics} disabled={loading} className="btn-secondary flex items-center gap-2">
            <FiRefreshCw className={loading ? 'animate-spin' : 'hover:rotate-180 transition-transform duration-500'} size={18} />
            <span className="font-bold text-sm tracking-wide">Sync Metrics</span>
          </button>
          <button onClick={() => setShowExportModal(true)} className="btn-primary py-3 px-6 bg-gradient-to-r from-emerald-500 to-green-600 shadow-emerald-500/20">
            <FiDownload size={18} /><span className="font-bold text-sm tracking-wide">Generate CSV</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard label="Total Requests" value={summary.total} icon={FiUsers} color="#3b82f6" />
        <StatCard label="Approval Rate" value={`${summary.approval_rate}%`} icon={FiTrendingUp} color="#10b981" sub={`${summary.approved} verified approvals`} />
        <StatCard label="Avg Duration" value={`${summary.avg_duration_hours}h`} icon={FiClock} color="#f59e0b" sub="Avg journey time outside" />
        <StatCard label="Active Missions" value={summary.active} icon={FiUsers} color="#8b5cf6" sub={`${summary.pending} pending screening`} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <StatCard label="Approved" value={summary.approved} icon={FiCheckCircle} color="#10b981" />
        <StatCard label="Rejected" value={summary.rejected} icon={FiXCircle} color="#ef4444" />
        <StatCard label="Overdue / Expired" value={summary.expired} icon={FiAlertCircle} color="#f97316" sub="Potential cleanup required" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="premium-card glass p-8 group/chart overflow-hidden">
          <div className="flex items-center justify-between mb-8 relative z-10">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500"><FiTrendingUp size={20} /></div>
              Request Volume
            </h2>
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Last 14 Days</span>
          </div>
          <BarChart data={requests_by_day} labelKey="day" valueKey="count" color="#3b82f6" height={180} />
        </div>
        <div className="premium-card glass p-8 group/chart overflow-hidden">
          <div className="flex items-center justify-between mb-8 relative z-10">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-500"><FiClock size={20} /></div>
              Peak Activity
            </h2>
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Departure Hours</span>
          </div>
          <PeakHoursChart data={peak_hours} />
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-400/50 mt-8 text-center border-t border-gray-100 dark:border-white/5 pt-4">Operational Window 06:00 — 22:00</p>
        </div>
      </div>

      <div className="premium-card glass p-8 sm:p-10 group/dest overflow-hidden pb-12">
        <div className="flex items-center justify-between mb-10 relative z-10 border-b border-gray-100 dark:border-white/5 pb-6">
          <h2 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tight flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-500 shadow-lg"><FiTrendingUp size={24} /></div>
            Travel Destinations
          </h2>
          <span className="px-4 py-2 bg-gray-50 dark:bg-white/5 rounded-xl text-[10px] font-black text-gray-400 uppercase tracking-widest">Heatmap Data</span>
        </div>
        {top_destinations.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 bg-gray-50/30 dark:bg-white/5 rounded-3xl border-2 border-dashed border-gray-100 dark:border-white/10">
            <FiMap className="text-gray-300 mb-4" size={48} />
            <p className="text-gray-500 dark:text-gray-400 text-sm font-bold uppercase tracking-widest">No Intelligence Data Recorded</p>
          </div>
        ) : (
          <div className="space-y-8 relative z-10 max-w-4xl mx-auto">
            {top_destinations.map((d: any, i: number) => (
              <div key={i} className="group/bar">
                <div className="flex justify-between items-end mb-2 px-1">
                  <span className="text-sm font-black text-gray-700 dark:text-gray-200 uppercase tracking-wider">{d.name}</span>
                  <span className="text-xs font-black text-gray-400 uppercase tracking-[0.2em]">{d.count} HITS</span>
                </div>
                <div className="h-4 w-full bg-gray-100 dark:bg-white/5 rounded-full overflow-hidden border border-gray-200/50 dark:border-white/5 shadow-inner">
                  <div className="h-full rounded-full transition-all duration-1000 ease-out shadow-lg" style={{ width: `${maxDest > 0 ? (d.count / maxDest) * 100 : 0}%`, backgroundColor: DEST_COLORS[i % DEST_COLORS.length] }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showExportModal && <AnalyticsExportModal filters={exportFilters} onChange={setExportFilters} onClose={() => setShowExportModal(false)} onSubmit={handleExport} />}
    </div>
  );
}
