import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';

const STATUSES = [
  { key: 'pending', label: 'Pending' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'done', label: 'Done' },
  { key: 'cancelled', label: 'Cancelled' },
];

export default function Dashboard() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [counts, setCounts] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: p, error: pErr } = await supabase
        .from('profiles')
        .select('full_name, role')
        .eq('id', user.id)
        .single();
      if (pErr) { setError(pErr.message); return; }
      setProfile(p);

      const { data: rows, error: sErr } = await supabase
        .from('dashboard_task_summary')
        .select('*');
      if (sErr) { setError(sErr.message); return; }
      const map = {};
      rows.forEach((r) => { map[r.status] = Number(r.total_count); });
      setCounts(map);
    }
    load();
  }, []);

  async function logout() {
    await supabase.auth.signOut();
    navigate('/login');
  }

  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div style={{ padding: 16, maxWidth: 900, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h2 style={{ margin: 0 }}>
            {profile?.role === 'admin' ? 'Admin Dashboard' : 'User Dashboard'}
          </h2>
          <p style={{ margin: '4px 0' }}>
            Welcome, {profile?.full_name ?? '...'} ({profile?.role ?? '...'})
          </p>
        </div>
        <button onClick={logout}>Log Out</button>
      </div>

      {error && <p style={{ color: 'crimson' }}>{error}</p>}

      <p><Link to="/tasks">Go to Tasks</Link></p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginTop: 16 }}>
        <div style={{ border: '1px solid #ddd', borderRadius: 8, padding: 16 }}>
          <div style={{ fontSize: 28, fontWeight: 700 }}>{total}</div>
          <div>Total Tasks</div>
        </div>
        {STATUSES.map((s) => (
          <div key={s.key} style={{ border: '1px solid #ddd', borderRadius: 8, padding: 16 }}>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{counts[s.key] ?? 0}</div>
            <div>{s.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}