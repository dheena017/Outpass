import PropTypes from 'prop-types';

export function BarChart({ data, labelKey, valueKey, color = '#3b82f6', height = 120 }: any) {
  if (!data || data.length === 0) return <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">No data</p>;
  const max = Math.max(...data.map((d: any) => d[valueKey]), 1);
  return (
    <div className="flex items-end gap-1 w-full" style={{ height }}>
      {data.map((d: any, i: number) => (
        <div key={i} className="flex flex-col items-center flex-1 gap-1">
          <span className="text-xs text-slate-700 dark:text-slate-300 font-bold">{d[valueKey] > 0 ? d[valueKey] : ''}</span>
          <div
            className="w-full rounded-t-sm transition-all duration-500"
            style={{
              height: `${Math.max((d[valueKey] / max) * (height - 24), d[valueKey] > 0 ? 4 : 1)}px`,
              backgroundColor: d[valueKey] > 0 ? color : '#e5e7eb',
            }}
            title={`${d[labelKey]}: ${d[valueKey]}`}
          />
          <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold truncate w-full text-center" style={{ fontSize: '9px' }}>
            {d[labelKey]}
          </span>
        </div>
      ))}
    </div>
  );
}

BarChart.propTypes = {
  data: PropTypes.array.isRequired,
  labelKey: PropTypes.string.isRequired,
  valueKey: PropTypes.string.isRequired,
  color: PropTypes.string,
  height: PropTypes.number,
};

export function PeakHoursChart({ data }: { data: any[] }) {
  const windowData = data.slice(6, 23);
  const chartData = windowData.map((d: any) => {
    const h = d.hour % 12 || 12;
    return { label: `${h}${d.hour < 12 ? 'a' : 'p'}`, count: d.count };
  });
  return <BarChart data={chartData} labelKey="label" valueKey="count" color="#8b5cf6" height={110} />;
}

export function StatCard({ label, value, icon: Icon, color, sub }: any) {
  return (
    <div className="premium-card glass p-6 transition-all duration-500 hover:shadow-2xl hover:border-indigo-500/30 group/stat">
      <div className="flex justify-between items-start">
        <div className="space-y-2">
          <p className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-[0.2em]">{label}</p>
          <p className="text-4xl font-black transition-all group-hover/stat:scale-110 origin-left" style={{ color }}>{value}</p>
          {sub && <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest leading-tight">{sub}</p>}
        </div>
        <div className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg transition-transform group-hover/stat:rotate-12" style={{ backgroundColor: `${color}15`, color }}>
          <Icon size={24} />
        </div>
      </div>
      <div className="absolute bottom-0 left-0 h-1 bg-current opacity-20 transition-all group-hover/stat:opacity-40" style={{ color, width: '40%' }} />
    </div>
  );
}

export const DEST_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];
