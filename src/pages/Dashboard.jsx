import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from 'recharts';
import {
  ClipboardList, Clock, Loader, CheckCircle, AlertTriangle, TrendingUp, Plus,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

const SEGMENTS = [
  { key: 'pending', label: 'Pending', color: '#d4a85f' },
  { key: 'in_progress', label: 'In Progress', color: '#7fa3bf' },
  { key: 'done', label: 'Done', color: '#6b8f71' },
  { key: 'cancelled', label: 'Cancelled', color: '#b8b2a6' },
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
  const openTasks = tasks.filter(isOpen).length;
  const overdue = tasks.filter((t) => isOpen(t) && t.due_date && t.due_date < today).length;
  const percent = total ? Math.round(((counts.done ?? 0) / total) * 100) : 0;
  const firstName = profile?.full_name?.split(' ')[0] ?? '';
  const recent = tasks.slice(0, 6);

  const dateText = new Date().toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });

  const statusData = SEGMENTS.map((s) => ({
    name: s.label, value: counts[s.key] ?? 0, color: s.color,
  }));

  const deptMap = {};
  tasks.forEach((t) => {
    const name = t.departments?.name ?? 'No department';
    deptMap[name] = (deptMap[name] ?? 0) + 1;
  });
  const deptData = Object.entries(deptMap).map(([name, value]) => ({ name, value }));

  const kpis = [
    { label: 'Total Tasks', value: total, Icon: ClipboardList, color: '#587a5e', bg: '#e4eee5' },
    { label: 'Pending', value: counts.pending ?? 0, Icon: Clock, color: '#b98a3e', bg: '#f6ead7' },
    { label: 'In Progress', value: counts.in_progress ?? 0, Icon: Loader, color: '#4f7a99', bg: '#e1ebf3' },
    { label: 'Completed', value: counts.done ?? 0, Icon: CheckCircle, color: '#4f7a56', bg: '#dfeee1' },
    { label: 'Overdue', value: overdue, Icon: AlertTriangle, color: '#b5605f', bg: '#f6e1e0' },
    { label: 'Completion Rate', value: `${percent}%`, Icon: TrendingUp, color: '#8a6d9b', bg: '#ece8f3' },
  ];

  return (
    <>
      <div className="banner">
        <div>
          <h2>Good day, {firstName}!</h2>
          <p>{dateText} • You have {openTasks} open task(s) and {overdue} overdue.</p>
        </div>
        <Link to="/tasks" className="banner-btn"><Plus size={16} /> New Task</Link>
      </div>

      {error && <p className="error-text">{error}</p>}
      {loading && <p>Loading...</p>}

      <div className="kpi-grid">
        {kpis.map(({ label, value, Icon, color, bg }) => (
          <div className="kpi" key={label}>
            <div className="kpi-icon" style={{ background: bg }}>
              <Icon size={22} color={color} />
            </div>
            <div>
              <div className="num">{value}</div>
              <div className="lbl">{label}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid-2">
        <div className="panel">
          <h3>Tasks by Status</h3>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={65}
                  outerRadius={95}
                  paddingAngle={2}
                  stroke="none"
                >
                  {statusData.map((d) => <Cell key={d.name} fill={d.color} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="chart-center">
              <b>{total}</b>
              <span>tasks</span>
            </div>
          </div>
          <div className="legend-row">
            {statusData.map((d) => (
              <div className="legend-item" key={d.name}>
                <span className="dot" style={{ background: d.color }} />
                {d.name}: <b>{d.value}</b>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <h3>Tasks by Department</h3>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ece8e1" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={70} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="value" name="Tasks" fill="#6b8f71" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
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
                <tr><td colSpan="5" className="empty">No tasks yet.</td></tr>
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