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
          background: linear-gradient(135deg, #e0e7ff 0%, #f1f5f9 100%);
          font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
        }
        .auth-card {
          width: 100%;
          max-width: 380px;
          background: #ffffff;
          padding: 32px 28px;
          border-radius: 16px;
          box-shadow: 0 10px 30px rgba(15, 23, 42, 0.12);
          box-sizing: border-box;
        }
        .auth-card h2 {
          margin: 0 0 4px;
          text-align: center;
          font-size: 1.6rem;
          color: #0f172a;
        }
        .auth-sub {
          margin: 0 0 20px;
          text-align: center;
          color: #64748b;
          font-size: 0.9rem;
        }
        .auth-form {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .auth-form input {
          width: 100%;
          box-sizing: border-box;
          padding: 11px 12px;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          font-size: 1rem;
          outline: none;
          transition: border-color 0.15s, box-shadow 0.15s;
        }
        .auth-form input:focus {
          border-color: #4f46e5;
          box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.15);
        }
        .auth-btn {
          padding: 11px;
          border: none;
          border-radius: 8px;
          background: #4f46e5;
          color: #ffffff;
          font-size: 1rem;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s;
        }
        .auth-btn:hover:not(:disabled) { background: #4338ca; }
        .auth-btn:disabled { opacity: 0.6; cursor: not-allowed; }
        .auth-msg {
          margin: 14px 0 0;
          padding: 10px 12px;
          border-radius: 8px;
          font-size: 0.9rem;
        }
        .auth-msg.error { background: #fee2e2; color: #b91c1c; }
        .auth-msg.ok { background: #dcfce7; color: #166534; }
        .auth-switch {
          margin: 18px 0 0;
          text-align: center;
          color: #64748b;
          font-size: 0.9rem;
        }
        .auth-link {
          background: none;
          border: none;
          padding: 0;
          color: #4f46e5;
          font-weight: 600;
          font-size: inherit;
          cursor: pointer;
        }
        .auth-link:hover { text-decoration: underline; }
      `}</style>

      <div className="auth-page">
        <div className="auth-card">
          <h2>{isSignUp ? 'Create Account' : 'Welcome Back'}</h2>
          <p className="auth-sub">
            {isSignUp ? 'Sign up to get started' : 'Log in to your account'}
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