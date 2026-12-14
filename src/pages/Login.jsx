import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export default function Login() {
  const navigate = useNavigate();
  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    if (isSignUp) {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      setMessage(error ? error.message : 'Account created! Check your email to confirm, then log in.');
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setMessage(error.message);
      } else {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .single();
        navigate(profile?.role === 'admin' ? '/admin' : '/dashboard');
      }
    }
    setLoading(false);
  }

  const isError = message && !message.startsWith('Account created');

  return (
    <>
      <style>{`
        .auth-page {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
          background: linear-gradient(135deg, #eef3ee 0%, #faf7f2 55%, #f6ebe6 100%);
          font-family: 'Inter', 'Segoe UI', system-ui, sans-serif;
        }
        .auth-card {
          width: 100%;
          max-width: 400px;
          background: #fffdf9;
          padding: 38px 32px;
          border-radius: 24px;
          border: 1px solid #e8e2d8;
          box-shadow: 0 18px 44px rgba(47, 62, 70, 0.10);
          box-sizing: border-box;
        }
        .auth-logo {
          width: 52px;
          height: 52px;
          margin: 0 auto 14px;
          border-radius: 16px;
          background: linear-gradient(135deg, #6b8f71, #a3bda7);
          display: grid;
          place-items: center;
          font-size: 26px;
        }
        .auth-card h2 {
          margin: 0 0 4px;
          text-align: center;
          font-family: 'Playfair Display', Georgia, serif;
          font-size: 1.9rem;
          font-weight: 600;
          color: #2f3e46;
        }
        .auth-sub {
          margin: 0 0 24px;
          text-align: center;
          color: #7a8a85;
          font-size: 0.92rem;
        }
        .auth-form {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .auth-form input {
          width: 100%;
          box-sizing: border-box;
          font-size: 0.95rem;
        }
        .auth-btn {
          margin-top: 4px;
          padding: 12px;
          width: 100%;
        }
        .auth-msg {
          margin: 16px 0 0;
          padding: 10px 14px;
          border-radius: 12px;
          font-size: 0.9rem;
        }
        .auth-msg.error { background: #f6e1e0; color: #8f3f3e; }
        .auth-msg.ok { background: #dfeee1; color: #3d6345; }
        .auth-switch {
          margin: 20px 0 0;
          text-align: center;
          color: #7a8a85;
          font-size: 0.9rem;
        }
        .auth-link {
          background: none;
          border: none;
          box-shadow: none;
          padding: 0;
          color: #587a5e;
          font-weight: 600;
          font-size: inherit;
          cursor: pointer;
        }
        .auth-link:hover { background: none; box-shadow: none; text-decoration: underline; }
      `}</style>

      <div className="auth-page">
        <div className="auth-card">
          <div className="auth-logo">✓</div>
          <h2>{isSignUp ? 'Create Account' : 'Welcome Back'}</h2>
          <p className="auth-sub">
            {isSignUp ? 'Sign up to get started with TaskDesk' : 'Log in to your TaskDesk account'}
          </p>

          <form onSubmit={handleSubmit} className="auth-form">
            {isSignUp && (
              <input
                placeholder="Full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            )}
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
            <button type="submit" disabled={loading} className="auth-btn">
              {loading ? 'Please wait...' : isSignUp ? 'Sign Up' : 'Log In'}
            </button>
          </form>

          {message && (
            <p className={`auth-msg ${isError ? 'error' : 'ok'}`}>{message}</p>
          )}

          <p className="auth-switch">
            {isSignUp ? 'Already have an account?' : 'No account yet?'}{' '}
            <button
              type="button"
              className="auth-link"
              onClick={() => setIsSignUp(!isSignUp)}
            >
              {isSignUp ? 'Log In' : 'Sign Up'}
            </button>
          </p>
        </div>
      </div>
    </>
  );
}