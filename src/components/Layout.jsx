import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, ListChecks, LogOut, ClipboardList } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function Layout() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from('profiles')
        .select('full_name, role')
        .eq('id', user.id)
        .single();
      setProfile(data);
    }
    load();
  }, []);

  async function logout() {
    await supabase.auth.signOut();
    navigate('/login');
  }

  const initial = profile?.full_name?.[0]?.toUpperCase() ?? '?';
  const linkClass = ({ isActive }) => (isActive ? 'side-link active' : 'side-link');

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-logo"><ClipboardList size={20} color="#fff" /></div>
          TaskDesk
        </div>

        <nav className="side-nav">
          <div className="side-label">Menu</div>
          <NavLink to="/dashboard" className={linkClass}>
            <LayoutDashboard size={18} /> Dashboard
          </NavLink>
          <NavLink to="/tasks" className={linkClass}>
            <ListChecks size={18} /> Tasks
          </NavLink>
        </nav>

        <div className="side-user">
          <div className="user-row">
            <div className="avatar">{initial}</div>
            <div className="user-info">
              <div className="user-name">{profile?.full_name ?? '...'}</div>
              {profile && <span className={`badge role-${profile.role}`}>{profile.role}</span>}
            </div>
          </div>
          <button className="btn-logout" onClick={logout}>
            <LogOut size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />
            Log Out
          </button>
        </div>
      </aside>

      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}