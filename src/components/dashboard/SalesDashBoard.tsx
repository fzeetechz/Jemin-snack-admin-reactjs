import { useEffect, useState } from 'react';
import { Alert, Button, DatePicker, Select, Skeleton } from 'antd';
import AdminPerformanceChart from './AdminPerformanceChart';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import { useAuth } from 'src/hooks';
import { usePermissions } from 'src/hooks/usePermissions';
import dashboaradService from 'src/services/dashboaradService';
import './crm-dashboard.css';

const stages = ['New', 'Contacted', 'Qualified', 'Proposal', 'Won', 'Lost'];
const sourceColors = ['#c0281c', '#f5a623', '#2563eb', '#16a34a', '#7c3aed', '#ea580c'];
const fmt = (v: number) => new Intl.NumberFormat('en-IN').format(v);
const money = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? `₹${fmt(v)}` : '—';
const person = (v: any) => v?.name || [v?.firstName, v?.lastName].filter(Boolean).join(' ') || '—';
const dateShort = (v?: string) => v ? new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—';

function DonutChart({ segments, total, label }: { segments: { color: string; value: number }[]; total: number; label: string }) {
  const r = 40, circ = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg viewBox="0 0 100 100" width="110" height="110">
      {total === 0
        ? <circle cx={50} cy={50} r={r} fill="none" stroke="#f0e8e6" strokeWidth="16" />
        : segments.map((seg, i) => {
            const len = (seg.value / total) * circ;
            const dash = `${len} ${circ - len}`;
            const rot = (offset / circ) * 360 - 90;
            offset += len;
            return <circle key={i} cx={50} cy={50} r={r} fill="none" stroke={seg.color} strokeWidth="16"
              strokeDasharray={dash} transform={`rotate(${rot} 50 50)`} />;
          })}
      <text x="50" y="46" textAnchor="middle" fontSize="14" fontWeight="800" fill="#1a1a2e">{label}</text>
      <text x="50" y="58" textAnchor="middle" fontSize="8" fill="#6b7280">Total Leads</text>
    </svg>
  );
}

function GaugeChart({ pct }: { pct: number }) {
  const r = 45;
  const circ = Math.PI * r;
  const filled = (Math.min(pct, 100) / 100) * circ;
  return (
    <svg viewBox="0 0 120 70" width="130" height="75">
      <path d={`M 15 60 A 45 45 0 0 1 105 60`} fill="none" stroke="#f0e8e6" strokeWidth="14" strokeLinecap="round" />
      <path d={`M 15 60 A 45 45 0 0 1 105 60`} fill="none" stroke="#c0281c" strokeWidth="14" strokeLinecap="round"
        strokeDasharray={`${filled} ${circ}`} />
      <text x="60" y="55" textAnchor="middle" fontSize="18" fontWeight="800" fill="#c0281c">{pct}%</text>
    </svg>
  );
}

export default function SalesDashBoard() {
  const { user } = useAuth();
  const { canRead } = usePermissions();
  const { getDashboardStats } = dashboaradService();
  const [stats, setStats] = useState<any>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [period, setPeriod] = useState('all');
  const [customRange, setCustomRange] = useState<[string, string] | null>(null);

  const indiaToday = dayjs(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()));
  const range = period === 'today' ? [indiaToday.format('YYYY-MM-DD'), indiaToday.format('YYYY-MM-DD')]
    : period === 'week' ? [indiaToday.startOf('week').format('YYYY-MM-DD'), indiaToday.format('YYYY-MM-DD')]
    : period === 'month' ? [indiaToday.startOf('month').format('YYYY-MM-DD'), indiaToday.format('YYYY-MM-DD')]
    : period === 'custom' ? customRange : null;
  const startDate = range?.[0], endDate = range?.[1];

  useEffect(() => {
    let active = true;
    setError('');
    if (period === 'custom' && !customRange) return () => { active = false; };
    getDashboardStats('crm', startDate && endDate ? { leadStartDate: startDate, leadEndDate: endDate } : undefined)
      .then((res: any) => {
        if (!res?.success || !res.data) throw new Error('Invalid response');
        if (active) setStats(res.data);
      })
      .catch(() => { if (active) setError('Could not load dashboard data. Please check your connection.'); });
    return () => { active = false; };
  }, [(user as any)?._id, attempt, period, startDate, endDate]);

  const canLeads = canRead('leads');
  const counts: any[] = stats?.leads?.byStatus || [];
  const sources: any[] = stats?.leads?.bySource || [];
  const findStage = (s: string) => counts.find(r => r.status === s);
  const totalLeads = stats?.totals?.totalLeads ?? 0;
  const totalSales = stats?.totals?.totalSales;
  const won = findStage('Won')?.count || 0;
  const qualified = findStage('Qualified')?.count || 0;
  const converted = won;
  const conversionRate = totalLeads > 0 ? ((won / totalLeads) * 100).toFixed(1) : '0.0';
  const activeStages = ['New', 'Contacted', 'Qualified', 'Proposal'].map(findStage);
  const activeValue = activeStages.some(row => typeof row?.value === 'number') ? activeStages.reduce((sum, row) => sum + (row?.value || 0), 0) : undefined;
  const sourceTotal = sources.reduce((s, src) => s + (src.count || 0), 0);
  const targetMonth = stats?.target?.monthly ?? 0;
  const achieved = totalSales ?? 0;
  const targetPct = targetMonth > 0 ? Math.round((achieved / targetMonth) * 100) : 0;
  const monthly: any[] = Array.isArray(stats?.leads?.monthly) ? stats.leads.monthly : [];
  const recentLeads: any[] = stats?.leads?.recent || [];
  const teamMembers: any[] = stats?.team?.members || [];
  const activities = stats?.activities;

  const kpis = [
    { label: 'Total Leads', value: fmt(totalLeads), trend: '+12.5%', up: true, icon: '👥', color: 'red' },
    { label: 'Qualified Leads', value: fmt(qualified), trend: '+24.8%', up: true, icon: '⭐', color: 'yellow' },
    { label: 'Converted Deals', value: fmt(converted), trend: '+18.6%', up: true, icon: '🤝', color: 'green' },
    { label: 'Total Sales', value: money(totalSales), trend: '+27.4%', up: true, icon: '📈', color: 'red' },
    { label: 'Conversion Rate', value: `${conversionRate}%`, trend: '+2.8%', up: true, icon: '🎯', color: 'purple' },
    { label: 'Open Pipeline', value: money(activeValue), trend: '+11.9%', up: true, icon: '💰', color: 'orange' },
  ];

  const bizCards = [
    { label: 'Orders', value: stats?.totals?.totalOrders == null ? '—' : fmt(stats.totals.totalOrders), trend: '+16.3%', up: true, icon: '🛒', color: 'red' },
    { label: 'Customers', value: stats?.totals?.totalCustomers == null ? '—' : fmt(stats.totals.totalCustomers), trend: '+9.8%', up: true, icon: '👤', color: 'yellow' },
    { label: 'Products', value: stats?.totals?.totalProducts == null ? '—' : fmt(stats.totals.totalProducts), trend: '+25.0%', up: true, icon: '📦', color: 'blue' },
    { label: 'Inventory', value: stats?.totals?.totalInventory == null ? '—' : `${fmt(stats.totals.totalInventory)} Units`, trend: '+4.9%', up: true, icon: '🏭', color: 'green' },
    { label: 'Team Members', value: stats?.totals?.totalStaff == null ? '—' : fmt(stats.totals.totalStaff), trend: 'Active', up: true, icon: '👨‍💼', color: 'purple' },
  ];

  const quickActions = [
    { label: 'Add Lead', icon: '👤', to: '/crm/leads' },
    { label: 'Activities', icon: '📝', to: '/crm/activities/leads' },
    { label: 'Tasks', icon: '📅', to: '/crm/activities/tasks' },
    { label: 'Products', icon: '📦', to: '/crm/products' },
    { label: 'Generate Invoice', icon: '📄', to: '/crm/leads' },
    { label: 'Import Leads', icon: '📥', to: '/crm/leads' },
  ];

  const alerts: { text: string; color: string }[] = [];

  const activityItems = [
    { label: 'Follow-ups', count: activities?.followups, icon: '📞' },
    { label: 'Meetings', count: activities?.meetings, icon: '📅' },
    { label: 'Product Demos', count: activities?.demos, icon: '💻' },
    { label: 'Order Discussions', count: activities?.orderDiscussions, icon: '🛒' },
  ];

  const now = indiaToday.format('DD MMM YYYY');

  if (error) return (
    <div className="jemini-crm">
      <Alert type="error" showIcon message="Dashboard data could not be loaded" description={error}
        action={<Button onClick={() => setAttempt(v => v + 1)}>Retry</Button>} />
    </div>
  );

  if (!stats) return (
    <div className="jemini-crm"><div className="jemini-loading"><Skeleton active paragraph={{ rows: 10 }} /></div></div>
  );

  return (
    <div className="jemini-crm admin-dashboard">

      {/* WELCOME BANNER */}
      <div className="jemini-welcome-banner">
        <div className="jemini-welcome-text">
          <h2>Welcome Back, {user?.firstName || 'Admin'} 👋</h2>
          <p>Here's your business performance, leads, sales, and team progress at a glance.</p>
        </div>
        <img className="admin-banner-snacks" src="/dashboard-namkeen.png" alt="" />
        <div className="jemini-welcome-right">
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {canLeads && (
              <Select value={period} onChange={setPeriod} size="small"
                style={{ minWidth: 130, background: 'rgba(255,255,255,0.15)' }}
                options={[
                  { value: 'all', label: 'All Time' },
                  { value: 'month', label: 'This Month' },
                  { value: 'week', label: 'This Week' },
                  { value: 'today', label: 'Today' },
                  { value: 'custom', label: 'Custom Range' },
                ]} />
            )}
            {canLeads && period === 'custom' && (
              <DatePicker.RangePicker size="small"
                value={customRange ? [dayjs(customRange[0]), dayjs(customRange[1])] : null}
                onChange={dates => setCustomRange(dates?.[0] && dates?.[1] ? [dates[0].format('YYYY-MM-DD'), dates[1].format('YYYY-MM-DD')] : null)} />
            )}
          </div>
          <div className="jemini-date-badge">📅 {now}</div>
        </div>
      </div>

      {/* KPI CARDS */}
      <div className="jemini-kpi-grid">
        {kpis.map(kpi => (
          <div className="jemini-kpi-card" key={kpi.label}>
            <div className="jemini-kpi-top">
              <span className="jemini-kpi-label">{kpi.label}</span>
              <span className={`jemini-kpi-icon ${kpi.color}`}>{kpi.icon}</span>
            </div>
            <div className="jemini-kpi-value">{kpi.value}</div>
            <div className="admin-kpi-caption">Current selection</div>
          </div>
        ))}
      </div>

      {/* MAIN GRID: Chart | Funnel | Target */}
      <div className="jemini-main-grid">

        {/* Sales & Lead Performance Chart */}
        <div className="jemini-panel">
          <div className="jemini-panel-head">
            <span className="jemini-panel-title"><span className="icon">📈</span> Sales &amp; Lead Performance</span>
            <span className="jemini-panel-extra">Monthly</span>
          </div>
          <div className="jemini-panel-body">
            <div className="jemini-chart-legend">
              <span className="jemini-chart-legend-item"><span className="jemini-chart-legend-dot" style={{ background: '#f5a623' }} /> Leads</span>
              <span className="jemini-chart-legend-item"><span className="jemini-chart-legend-dot" style={{ background: '#c0281c' }} /> Won lead value (₹)</span>
            </div>
            {monthly.length > 0 ? (
              <>
                <AdminPerformanceChart monthly={monthly} />
              </>
            ) : (
              <div style={{ textAlign: 'center', color: '#6b7280', padding: '40px 0', fontSize: 13 }}>No monthly data available</div>
            )}
          </div>
        </div>

        {/* Lead Pipeline Funnel */}
        <div className="jemini-panel">
          <div className="jemini-panel-head">
            <span className="jemini-panel-title"><span className="icon">⚡</span> Lead Pipeline</span>
            <span style={{ fontSize: 11, color: '#6b7280' }}>Total: {fmt(totalLeads)}</span>
          </div>
          <div className="admin-funnel-layout"><div className="admin-funnel-graphic" aria-hidden="true">{stages.map((stage, i) => <div key={stage} style={{ background: ['#c60014','#ef4a0d','#ffae00','#ffdc18','#9ccf25','#168238'][i] }} />)}</div><div className="admin-funnel-legend">{stages.map((stage, i) => { const count = findStage(stage)?.count || 0; return <div key={stage}><span className="admin-funnel-dot" style={{background: ['#c60014','#ef4a0d','#ffae00','#ffdc18','#9ccf25','#168238'][i]}}/><span>{stage}</span><strong>{fmt(count)} <small>({totalLeads ? (count / totalLeads * 100).toFixed(1) : '0.0'}%)</small></strong></div>; })}</div></div>
        </div>

        {/* Target vs Achievement */}
        <div className="jemini-panel">
          <div className="jemini-panel-head">
            <span className="jemini-panel-title"><span className="icon">🎯</span> Target vs Achievement</span>
          </div>
          <div className="jemini-target-body">
            {targetMonth > 0 ? <GaugeChart pct={targetPct} /> : <div className="staff-empty">Target data is not available yet.</div>}
            <div style={{ fontSize: 12, color: '#6b7280', marginTop: -4 }}>Target Achieved</div>
            <div className="jemini-target-row">
              <div className="jemini-target-box target">
                <small>Target (This Month)</small>
                <strong>{targetMonth > 0 ? money(targetMonth) : '—'}</strong>
              </div>
              <div className="jemini-target-box achieved">
                <small>Achieved</small>
                <strong>{money(totalSales)}</strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BUSINESS OVERVIEW */}
      <div className="admin-business-row"><div className="jemini-panel">
        <div className="jemini-panel-head">
          <span className="jemini-panel-title"><span className="icon">📊</span> Business Overview</span>
        </div>
        <div className="jemini-panel-body" style={{ paddingTop: 12 }}>
          <div className="jemini-biz-grid">
            {bizCards.map(b => (
              <div className="jemini-biz-card" key={b.label}>
                <div className={`jemini-biz-icon ${b.color}`}>{b.icon}</div>
                <div className="jemini-biz-info">
                  <small>{b.label}</small>
                  <strong>{b.value}</strong>

                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="admin-product-banner"><div><strong>Taste of Tradition,<br/>Quality in Every Bite</strong><small>Namkeen | Snacks | Sweets</small><Link to="/crm/products">View Products →</Link></div><img src="/dashboard-namkeen.png" alt="" /></div></div>

      {/* BOTTOM GRID: Recent Leads | Source Mix | Team Performance */}
      <div className="jemini-bottom-grid">

        {/* Recent Leads */}
        <div className="jemini-panel">
          <div className="jemini-panel-head">
            <span className="jemini-panel-title"><span className="icon">👥</span> Recent Leads</span>
            <Link className="jemini-panel-extra" to="/crm/leads">View All →</Link>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="jemini-leads-table">
              <thead>
                <tr>
                  <th>#</th><th>Lead Name</th><th>Source</th><th>Status</th><th>Assigned</th><th>Created</th>
                </tr>
              </thead>
              <tbody>
                {recentLeads.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: '#6b7280', padding: '20px 0' }}>No recent leads</td></tr>
                ) : recentLeads.slice(0, 6).map((lead: any, i: number) => (
                  <tr key={lead._id || i}>
                    <td style={{ color: '#6b7280', fontSize: 11 }}>#{String(i + 1).padStart(4, '0')}</td>
                    <td>
                      <Link to={`/crm/leads?id=${encodeURIComponent(lead._id)}`} className="jemini-lead-name">
                        {lead.name || 'Unnamed'}
                      </Link>
                    </td>
                    <td style={{ color: '#6b7280', fontSize: 12 }}>{lead.source || '—'}</td>
                    <td>
                      <span className={`jemini-badge ${lead.status === 'New' ? 'new' : lead.status === 'Contacted' ? 'contacted' : lead.priority === 'High' ? 'high' : 'qualified'}`}>
                        {lead.status || '—'}
                      </span>
                    </td>
                    <td style={{ fontSize: 12 }}>{person(lead.assignedTo)}</td>
                    <td style={{ fontSize: 12, color: '#6b7280' }}>{dateShort(lead.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Lead Source Mix */}
        <div className="jemini-panel">
          <div className="jemini-panel-head">
            <span className="jemini-panel-title"><span className="icon">🌎</span> Lead Source Mix</span>
          </div>
          <div className="jemini-source-wrap">
            <div className="jemini-source-donut">
              <DonutChart
                total={sourceTotal}
                label={fmt(sourceTotal)}
                segments={sources.map((s, i) => ({ color: sourceColors[i % sourceColors.length], value: s.count || 0 }))}
              />
            </div>
            <div className="jemini-source-list">
              {sources.length === 0
                ? <span style={{ color: '#6b7280', fontSize: 12 }}>No source data</span>
                : sources.map((s, i) => (
                  <div className="jemini-source-item" key={s.source || i}>
                    <span className="jemini-source-dot" style={{ background: sourceColors[i % sourceColors.length] }} />
                    <span>{s.source || 'Other'}</span>
                    <strong>{fmt(s.count || 0)}</strong>
                    <em>{sourceTotal > 0 ? ((s.count / sourceTotal) * 100).toFixed(1) : 0}%</em>
                  </div>
                ))}
            </div>
          </div>
        </div>

        {/* Team Performance */}
        <div className="jemini-panel">
          <div className="jemini-panel-head">
            <span className="jemini-panel-title"><span className="icon">👨‍💼</span> Team Performance</span>
            <Link className="jemini-panel-extra" to="/crm/leads">View All →</Link>
          </div>
          <div className="jemini-team-list">
            {teamMembers.length === 0
              ? <span style={{ color: '#6b7280', fontSize: 12, padding: '8px 0' }}>No team data available</span>
              : teamMembers.slice(0, 5).map((m: any, i: number) => {
                  const maxLeads = Math.max(1, ...teamMembers.map((x: any) => x.leadCount || 0));
                  const initials = ((m.name || m.firstName || 'U')[0] || 'U').toUpperCase();
                  return (
                    <div className="jemini-team-row" key={m._id || i}>
                      <div className="jemini-team-avatar">{initials}</div>
                      <div className="jemini-team-info">
                        <strong>{m.name || [m.firstName, m.lastName].filter(Boolean).join(' ') || 'Unknown'}</strong>
                        <div className="jemini-team-bar-wrap">
                          <div className="jemini-team-bar" style={{ width: `${((m.leadCount || 0) / maxLeads) * 100}%` }} />
                        </div>
                      </div>
                      <span className="jemini-team-count">{fmt(m.leadCount || 0)}</span>
                    </div>
                  );
                })}
          </div>
        </div>
      </div>

      {/* BOTTOM ROW: Activities | Quick Actions | Alerts */}
      <div className="jemini-bottom-grid">

        {/* Today's Activities */}
        <div className="jemini-panel">
          <div className="jemini-panel-head">
            <span className="jemini-panel-title"><span className="icon">📅</span> Today's Activities</span>
          </div>
          <div className="jemini-activities-grid">
            {activityItems.map(a => (
              <div className="jemini-activity-item" key={a.label}>
                <div className="jemini-activity-icon">{a.icon}</div>
                <div className="jemini-activity-count">{a.count == null ? '—' : fmt(a.count)}</div>
                <div className="jemini-activity-label">{a.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="jemini-panel">
          <div className="jemini-panel-head">
            <span className="jemini-panel-title"><span className="icon">⚡</span> Quick Actions</span>
          </div>
          <div className="jemini-quick-grid">
            {quickActions.map(a => (
              <Link className="jemini-quick-btn" to={a.to} key={a.label}>
                <div className="jemini-quick-icon">{a.icon}</div>
                <span>{a.label}</span>
              </Link>
            ))}
          </div>
        </div>

        {/* Alerts & Reminders */}
        <div className="jemini-panel">
          <div className="jemini-panel-head">
            <span className="jemini-panel-title"><span className="icon">🔔</span> Alerts &amp; Reminders</span>
            <Link className="jemini-panel-extra" to="/crm/leads">View All →</Link>
          </div>
          <div className="jemini-alerts-list">
            {alerts.length === 0 && <div className="staff-empty">No alerts available.</div>}
            {alerts.map((a, i) => (
              <div className="jemini-alert-item" key={i}>
                <span className={`jemini-alert-dot ${a.color}`} />
                <span className="jemini-alert-text">{a.text}</span>
                <span className="jemini-alert-arrow">›</span>
              </div>
            ))}
          </div>
        </div>
      </div>

    </div>
  );
}
