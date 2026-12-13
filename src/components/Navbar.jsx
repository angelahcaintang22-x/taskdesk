import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import '../dashboard.css';

export default function Navbar() {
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

  return (
    <nav className="navbar">
      <div className="nav-brand">📋 TaskDesk</div>
      <div className="nav-links">
        <NavLink to="/dashboard" className={({ isActive }) => (isActive ? 'active' : '')}>
          Dashboard
        </NavLink>
        <NavLink to="/tasks" className={({ isActive }) => (isActive ? 'active' : '')}>
          Tasks
        </NavLink>
      </div>
      <div className="nav-user">
        <span className="nav-name">{profile?.full_name ?? ''}</span>
        {profile && <span className={`badge role-${profile.role}`}>{profile.role}</span>}
        <button className="btn-logout" onClick={logout}>Log Out</button>
      </div>
    </nav>
  );
}