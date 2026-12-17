import dayjs from 'dayjs';

type Month = { month: string; created: number; wonValue: number };

const axisValue = (value: number) => {
  if (value >= 10000000) return `${(value / 10000000).toFixed(1).replace(/\.0$/, '')}Cr`;
  if (value >= 100000) return `${(value / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(value));
};

const niceMax = (value: number) => {
  if (value <= 0) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(value)));
  const unit = value / power;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power;
};

export default function AdminPerformanceChart({ monthly }: { monthly: Month[] }) {
  const rows = monthly.slice(-6);
  const left = 42, right = 555, top = 12, bottom = 155, height = bottom - top;
  const leadMax = niceMax(Math.max(...rows.map(row => row.created || 0), 0));
  const valueMax = niceMax(Math.max(...rows.map(row => row.wonValue || 0), 0));
  const step = (right - left) / rows.length;
  const points = rows.map((row, i) => ({ x: left + step * (i + 0.5), y: bottom - (Math.max(0, row.created || 0) / leadMax) * height }));
  return <svg className="performance-svg" viewBox="0 0 600 190" role="img" aria-label="Monthly new leads and value of won leads">
    {[0, 1, 2, 3, 4].map(i => { const y = bottom - height * i / 4; return <g key={i}><line x1={left} y1={y} x2={right} y2={y} stroke="#ded9d4" strokeWidth="1"/><text x={left - 8} y={y + 4} textAnchor="end" className="performance-axis">{axisValue(leadMax * i / 4)}</text><text x={right + 7} y={y + 4} className="performance-axis">₹{axisValue(valueMax * i / 4)}</text></g>; })}
    {rows.map((row, i) => { const barHeight = Math.max(0, row.wonValue || 0) / valueMax * height; return <g key={row.month}><rect x={points[i].x - 10} y={bottom - barHeight} width="20" height={barHeight} fill="url(#performance-bar)" rx="2"/><text x={points[i].x} y="174" textAnchor="middle" className="performance-axis">{dayjs(row.month + '-01').format('MMM YY')}</text><rect x={left + step * i} y={top} width={step} height={height} fill="transparent"><title>{`${dayjs(row.month + '-01').format('MMM YYYY')}: ${row.created || 0} leads; won lead value ₹${new Intl.NumberFormat('en-IN').format(row.wonValue || 0)}`}</title></rect></g>; })}
    <polyline points={points.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#efa800" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" pointerEvents="none"/>
    {points.map((point, i) => <circle key={rows[i].month} cx={point.x} cy={point.y} r="4.5" fill="#ffd624" stroke="#ec9b00" strokeWidth="1.5" pointerEvents="none"/>)}
    <defs><linearGradient id="performance-bar" x1="0" x2="1" y1="0" y2="0"><stop stopColor="#ac0012"/><stop offset="1" stopColor="#f01828"/></linearGradient></defs>
  </svg>;
}
