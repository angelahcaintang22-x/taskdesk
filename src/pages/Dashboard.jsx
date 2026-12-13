import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';

const SEGMENTS = [
  { key: 'pending', label: 'Pending', color: '#f59e0b' },
  { key: 'in_progress', label: 'In Progress', color: '#3b82f6' },
  { key: 'done', label: 'Done', color: '#10b981' },
  { key: 'cancelled', label: 'Cancelled', color: '#9ca3af' },
];

const PRIORITIES = [
  { key: 'high', label: 'High', color: '#ef4444' },
  { key: 'medium', label: 'Medium', color: '#f59e0b' },
  { key: 'low', label: 'Low', color: '#9ca3af' },
];

const STATUS_LABEL = {
  pending: 'Pending',
  in_progress: 'In Progress',
  done: 'Done',
  cancelled: 'Cancelled',
};

export default function Dashboard() {
  const [profile, setProfile] = useState(null);
  const [counts, setCounts] = useState({});
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: p } = await supabase
        .from('profiles')
        .select('full_name, role')
        .eq('id', user.id)
        .single();
      setProfile(p);

      const { data: rows, error: sErr } = await supabase
        .from('dashboard_task_summary')
        .select('*');
      if (sErr) { setError(sErr.message); setLoading(false); return; }
      const map = {};
      rows.forEach((r) => { map[r.status] = Number(r.total_count); });
      setCounts(map);

      const { data: t, error: tErr } = await supabase
        .from('tasks')
        .select('id, title, status, priority, due_date, created_at, departments(name)')
        .order('created_at', { ascending: false });
      if (tErr) setError(tErr.message);
      else setTasks(t);
      setLoading(false);
    }
    load();
  }, []);

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const today = new Date().toISOString().slice(0, 10);
  const isOpen = (t) => t.status !== 'done' && t.status !== 'cancelled';
  const overdue = tasks.filter((t) => isOpen(t) && t.due_date && t.due_date < today).length;
  const percent = total ? Math.round(((counts.done ?? 0) / total) * 100) : 0;
  const firstName = profile?.full_name?.split(' ')[0] ?? '';
  const recent = tasks.slice(0, 6);

  let acc = 0;
  const stops = SEGMENTS.map((s) => {
    const pct = total ? ((counts[s.key] ?? 0) / total) * 100 : 0;
    const from = acc;
    acc += pct;
    return `${s.color} ${from}% ${acc}%`;
  });
  const donut = total ? `conic-gradient(${stops.join(', ')})` : '#e5e7eb';

  const priorityCount = (k) => tasks.filter((t) => t.priority === k).length;

  const kpis = [
    { label: 'Total Tasks', value: total, icon: '📋', bg: 'bg-indigo' },
    { label: 'Pending', value: counts.pending ?? 0, icon: '⏳', bg: 'bg-amber' },
    { label: 'In Progress', value: counts.in_progress ?? 0, icon: '🚀', bg: 'bg-blue' },
    { label: 'Completed', value: counts.done ?? 0, icon: '✅', bg: 'bg-green' },
    { label: 'Overdue', value: overdue, icon: '⚠️', bg: 'bg-red' },
    { label: 'Completion Rate', value: `${percent}%`, icon: '📈', bg: 'bg-purple' },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="page-title">
            {profile?.role === 'admin' ? 'Admin Dashboard' : 'Dashboard'}
          </h2>
          <p className="page-sub">Welcome back, {firstName} 👋 Here is your school office task summary.</p>
        </div>
        <Link to="/tasks" className="btn-link">+ New Task</Link>
      </div>

      {error && <p className="error-text">{error}</p>}
      {loading && <p>Loading...</p>}

      <div className="kpi-grid">
        {kpis.map((k) => (
          <div className="kpi" key={k.label}>
            <div className={`kpi-icon ${k.bg}`}>{k.icon}</div>
            <div>
              <div className="num">{k.value}</div>
              <div className="lbl">{k.label}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid-2">
        <div className="panel">
          <h3>Tasks by Status</h3>
          <div className="donut-wrap">
            <div className="donut" style={{ background: donut }}>
              <div className="donut-hole">
                <b>{total}</b>
                <span>tasks</span>
              </div>
            </div>
            <div className="legend">
              {SEGMENTS.map((s) => (
                <div className="legend-item" key={s.key}>
                  <span className="dot" style={{ background: s.color }} />
                  {s.label}: <b>{counts[s.key] ?? 0}</b>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="panel">
          <h3>Tasks by Priority</h3>
          {PRIORITIES.map((p) => {
            const n = priorityCount(p.key);
            const w = tasks.length ? (n / tasks.length) * 100 : 0;
            return (
              <div className="bar-row" key={p.key}>
                <div className="bar-label"><span>{p.label}</span><b>{n}</b></div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${w}%`, background: p.color }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h3>Recent Tasks</h3>
          <Link to="/tasks">View all →</Link>
        </div>
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table className="data">
            <thead>
              <tr>
                <th>Task</th>
                <th>Department</th>
                <th>Due Date</th>
                <th>Status</th>
                <th>Priority</th>
              </tr>
            </thead>
            <tbody>
              {recent.length === 0 && !loading && (
                <tr><td colSpan="5">No tasks yet.</td></tr>
              )}
              {recent.map((t) => {
                const late = isOpen(t) && t.due_date && t.due_date < today;
                return (
                  <tr key={t.id}>
                    <td className="t-title">{t.title}</td>
                    <td>{t.departments?.name ?? '—'}</td>
                    <td className={late ? 'due-late' : ''}>{t.due_date ?? '—'}</td>
                    <td><span className={`badge ${t.status}`}>{STATUS_LABEL[t.status]}</span></td>
                    <td><span className={`badge ${t.priority}`}>{t.priority}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}