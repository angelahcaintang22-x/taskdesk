import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Navbar from '../components/Navbar';
import '../dashboard.css';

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
  const done = counts.done ?? 0;
  const percent = total ? Math.round((done / total) * 100) : 0;

  const today = new Date().toISOString().slice(0, 10);
  const open = tasks.filter((t) => t.status !== 'done' && t.status !== 'cancelled');
  const overdue = open.filter((t) => t.due_date && t.due_date < today).length;
  const highPriority = open.filter((t) => t.priority === 'high').length;
  const recent = tasks.slice(0, 5);
  const firstName = profile?.full_name?.split(' ')[0] ?? '';

  return (
    <>
      <Navbar />
      <div className="page">
        <h2 className="page-title">
          {profile?.role === 'admin' ? 'Admin Dashboard' : 'Dashboard'}
        </h2>
        <p className="page-sub">Welcome back, {firstName} 👋 Here is your school office task summary.</p>

        {error && <p className="error-text">{error}</p>}
        {loading && <p>Loading...</p>}

        <div className="kpi-grid">
          <div className="kpi"><div className="num">{total}</div><div className="lbl">Total Tasks</div></div>
          <div className="kpi pending"><div className="num">{counts.pending ?? 0}</div><div className="lbl">Pending</div></div>
          <div className="kpi progress"><div className="num">{counts.in_progress ?? 0}</div><div className="lbl">In Progress</div></div>
          <div className="kpi done"><div className="num">{done}</div><div className="lbl">Done</div></div>
          <div className="kpi overdue"><div className="num">{overdue}</div><div className="lbl">Overdue</div></div>
          <div className="kpi high"><div className="num">{highPriority}</div><div className="lbl">High Priority (open)</div></div>
        </div>

        <div className="panel">
          <h3>Completion Rate: {percent}%</h3>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${percent}%` }} />
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <h3>Recent Tasks</h3>
            <Link to="/tasks">View all →</Link>
          </div>
          {recent.length === 0 && !loading && <p>No tasks yet.</p>}
          {recent.map((t) => (
            <div className="task-row" key={t.id}>
              <div>
                <div className="task-title">{t.title}</div>
                <div className="task-meta">
                  {t.departments?.name ?? 'No department'}
                  {t.due_date ? ` • Due ${t.due_date}` : ''}
                </div>
              </div>
              <div className="badges">
                <span className={`badge ${t.status}`}>{STATUS_LABEL[t.status]}</span>
                <span className={`badge ${t.priority}`}>{t.priority}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}