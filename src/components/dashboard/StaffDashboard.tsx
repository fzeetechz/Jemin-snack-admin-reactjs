import { useEffect, useState } from 'react';
import { Alert, Button, DatePicker, Skeleton } from 'antd';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import { useAuth } from 'src/hooks';
import { usePermissions } from 'src/hooks/usePermissions';
import dashboaradService from 'src/services/dashboaradService';
import './crm-dashboard.css';

const stages = ['New', 'Contacted', 'Qualified', 'Proposal', 'Won', 'Lost'];
const colors = ['#fff3b3', '#ffdf60', '#ffec91', '#ffe6bd', '#d5f1db', '#fbdcde'];
const number = (n: number) => new Intl.NumberFormat('en-IN').format(n || 0);

export default function StaffDashboard() {
  const { user } = useAuth();
  const { canRead } = usePermissions();
  const [stats, setStats] = useState<any>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [range, setRange] = useState<[string, string] | null>(null);
  useEffect(() => {
    let current = true;
    setStats(null); setError(false);
    dashboaradService().getDashboardStats('crm', range ? { leadStartDate: range[0], leadEndDate: range[1] } : undefined)
      .then((res: any) => { if (!res?.success || !res.data) throw new Error(); if (current) setStats(res.data); })
      .catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [(user as any)?._id, range?.[0], range?.[1], retry]);
  if (error) return <Alert type="error" showIcon message="Dashboard data could not be loaded" action={<Button onClick={() => setRetry(x => x + 1)}>Retry</Button>} />;
  if (!stats) return <div className="jemini-crm"><Skeleton active paragraph={{ rows: 10 }} /></div>;
  const total = stats.totals?.totalLeads || 0;
  const counts = stats.leads?.byStatus || [];
  const recent = stats.leads?.recent || [];
  const tasks = stats.tasks?.recentTasks || [];
  const monthly = stats.leads?.monthly || [];
  const max = Math.max(1, ...monthly.map((item: any) => item.created || 0));
  const cards = [
    { label: 'My Leads', value: total, icon: '👥', note: 'Accessible leads' },
    { label: 'Added Today', value: stats.leads?.today || 0, icon: '📅', note: 'Within selected period' },
    { label: 'Open Leads', value: stats.leads?.open || 0, icon: '🎯', note: 'Active in pipeline' },
    { label: 'High Priority', value: stats.leads?.highPriority || 0, icon: '🔥', note: 'High and urgent leads' },
  ];
  return <div className="jemini-crm staff-dashboard">
    <div className="jemini-welcome-banner"><div className="jemini-welcome-text"><h2>Welcome, {user?.firstName || 'Staff'} 👋</h2><p>Here's your work summary, leads and follow-ups.</p></div><div className="jemini-welcome-right">{canRead('leads') && <DatePicker.RangePicker allowClear onChange={dates => setRange(dates?.[0] && dates?.[1] ? [dates[0].format('YYYY-MM-DD'), dates[1].format('YYYY-MM-DD')] : null)} />}</div></div>
    <div className="staff-kpis">{cards.map(card => <div className="staff-kpi" key={card.label}><span className="staff-kpi-icon">{card.icon}</span><div><span>{card.label}</span><strong>{number(card.value)}</strong><small>{card.note}</small></div></div>)}</div>
    {canRead('leads') && <div className="staff-row"><section className="jemini-panel"><div className="jemini-panel-head"><span className="jemini-panel-title">📊 My Lead Pipeline</span><span>Total: {number(total)} leads</span></div><div className="staff-pipeline">{stages.map((stage, i) => { const count = counts.find((item: any) => item.status === stage)?.count || 0; return <div key={stage} style={{ background: colors[i] }}><b>{stage}</b><strong>{number(count)}</strong><small>{total ? (count / total * 100).toFixed(1) : '0.0'}%</small></div>; })}</div></section><section className="jemini-panel"><div className="jemini-panel-head"><span className="jemini-panel-title">🎯 My Target Progress</span></div><div className="staff-empty">Target data is not available yet.</div></section></div>}
    <div className="staff-row"><section className="jemini-panel"><div className="jemini-panel-head"><span className="jemini-panel-title">📈 My Lead Performance</span><span>Monthly</span></div><div className="staff-chart">{monthly.map((m: any) => <div key={m.month} className="staff-chart-column"><span>{number(m.created)}</span><div style={{ height: `${Math.max(2, (m.created || 0) / max * 100)}%` }} /><small>{dayjs(m.month + '-01').format('MMM YY')}</small></div>)}</div></section><section className="jemini-panel"><div className="jemini-panel-head"><span className="jemini-panel-title">📋 Upcoming Tasks</span>{canRead('tasks') && <Link to="/crm/activities/tasks">View all →</Link>}</div>{tasks.length ? <div className="staff-tasks">{tasks.map((task: any) => <Link key={task._id} to={`/crm/activities/tasks/${task._id}`}><span>{task.subject || 'Task'}</span><small>{task.dueDate ? dayjs(task.dueDate).format('DD MMM, hh:mm A') : 'No due date'}</small></Link>)}</div> : <div className="staff-empty">No pending tasks.</div>}</section></div>
    <div className="staff-row"><section className="jemini-panel"><div className="jemini-panel-head"><span className="jemini-panel-title">👥 My Leads</span>{canRead('leads') && <Link to="/crm/leads">View all →</Link>}</div><div className="staff-table-wrap"><table className="jemini-leads-table"><thead><tr><th>Lead Name</th><th>Source</th><th>Status</th><th>Priority</th><th>Created</th></tr></thead><tbody>{recent.length ? recent.map((lead: any) => <tr key={lead._id}><td><Link to={`/crm/leads?id=${encodeURIComponent(lead._id)}`}>{lead.name || 'Unnamed'}</Link></td><td>{lead.source || '—'}</td><td>{lead.status || '—'}</td><td>{lead.priority || '—'}</td><td>{lead.createdAt ? dayjs(lead.createdAt).format('DD MMM YYYY') : '—'}</td></tr>) : <tr><td colSpan={5}>No leads available.</td></tr>}</tbody></table></div></section><section className="jemini-panel"><div className="jemini-panel-head"><span className="jemini-panel-title">⚡ Quick Actions</span></div><div className="staff-actions">{canRead('leads') && <Link to="/crm/leads">👤<span>Leads</span></Link>}{canRead('tasks') && <Link to="/crm/activities/tasks">📅<span>Tasks</span></Link>}{canRead('calls') && <Link to="/crm/calls">📞<span>Calls</span></Link>}{canRead('products') && <Link to="/crm/products">📦<span>Products</span></Link>}</div></section></div>
  </div>;
}
