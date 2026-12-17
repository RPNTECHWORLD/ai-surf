import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';

const API = import.meta.env.VITE_API_URL || '';

export default function CoachPortal() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const codeRef = params.get('code') || params.get('id');
  const token = params.get('token');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [coachInfo, setCoachInfo] = useState(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!codeRef && !token) {
      navigate('/auth', { replace: true });
      return;
    }

    const fetchRef = codeRef || '1';
    fetch(`${API}/api/coach-portal/${encodeURIComponent(fetchRef)}`)
      .then((r) => {
        if (!r.ok) throw new Error('Coach profile not found');
        return r.json();
      })
      .then((data) => {
        setCoachInfo(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || 'Could not load coach portal link.');
        setLoading(false);
      });
  }, [codeRef, token, navigate]);

  const handleUnlock = async (e) => {
    e.preventDefault();
    setFormErr('');
    if (!password) {
      setFormErr('Please enter your password.');
      return;
    }
    if (!coachInfo?.has_password) {
      if (password.length < 6) {
        setFormErr('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setFormErr('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const targetRef = coachInfo?.unique_code || coachInfo?.id || codeRef;
      const res = await fetch(`${API}/api/coach-portal/${encodeURIComponent(targetRef)}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || 'Incorrect password');
      }

      if (data.token) {
        sessionStorage.setItem('token', data.token);
        localStorage.setItem('token', data.token);
      }
      if (data.user) {
        sessionStorage.setItem('user', JSON.stringify(data.user));
        localStorage.setItem('user', JSON.stringify(data.user));
      }
      if (coachInfo?.school) {
        const schoolPayload = {
          name: coachInfo.school,
          owner: coachInfo.name,
          email: coachInfo.email || '',
          city: '',
          location: '',
        };
        sessionStorage.setItem('activeSchool', JSON.stringify(schoolPayload));
        localStorage.setItem('activeSchool', JSON.stringify(schoolPayload));
      }
      if (data.is_head_coach) {
        navigate('/dashboard', { replace: true });
      } else {
        navigate(`/instructors/${data.unique_code || data.id}`, { replace: true });
      }
    } catch (err) {
      setFormErr(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={styles.center}>
        <div style={styles.spinner} />
        <p style={{ marginTop: 16, color: '#0D9488', fontFamily: 'Outfit, sans-serif', fontSize: '18px', fontWeight: '700' }}>
          Loading Coach Portal...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={styles.center}>
        <div style={styles.errorCard}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>🏄‍♂️</div>
          <h2 style={styles.errTitle}>Link Unavailable</h2>
          <p style={styles.errSub}>{error}</p>
          <button style={styles.btnPrimary} onClick={() => navigate('/auth')}>Go to Login</button>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.center}>
      <form onSubmit={handleUnlock} style={{ ...styles.errorCard, textAlign: 'left', width: '100%', maxWidth: '420px' }}>
        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
          <div style={{ width: '56px', height: '56px', margin: '0 auto 12px', borderRadius: '14px', background: '#F0FDFA', border: '1px solid #99F6E4', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '26px' }}>
            🔒
          </div>
          <h2 style={{ ...styles.errTitle, marginBottom: '6px', color: '#0F172A' }}>{coachInfo?.name || 'Coach Portal'}</h2>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', justifyContent: 'center' }}>
            {coachInfo?.school && (
              <span style={{ fontSize: '13px', fontWeight: 600, color: '#475569' }}>{coachInfo.school}</span>
            )}
            {coachInfo?.unique_code && (
              <span style={{ padding: '3px 9px', borderRadius: '999px', background: '#F0FDFA', color: '#0F766E', border: '1px solid #99F6E4', fontSize: '11.5px', fontWeight: 800, letterSpacing: '0.4px' }}>
                {coachInfo.unique_code}
              </span>
            )}
          </div>
        </div>

        <p style={{ fontSize: '13.5px', color: '#475569', marginBottom: '16px', lineHeight: 1.5, textAlign: 'center' }}>
          {coachInfo?.has_password
            ? 'Enter your password to unlock and open your coach profile.'
            : 'Set a password (minimum 6 characters) to activate and open your coach profile.'}
        </p>

        {formErr && (
          <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', padding: '10px 12px', borderRadius: '10px', fontSize: '13px', fontWeight: 600, marginBottom: '14px' }}>
            {formErr}
          </div>
        )}

        <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
          {coachInfo?.has_password ? 'Password' : 'Create Password'}
        </label>
        <div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
          <input
            type={showPwd ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            autoFocus
            style={{ flex: 1, padding: '11px 13px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: '14px', outline: 'none' }}
          />
          <button
            type="button"
            onClick={() => setShowPwd((s) => !s)}
            style={{ padding: '0 13px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#F8FAFC', color: '#334155', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
          >
            {showPwd ? 'Hide' : 'Show'}
          </button>
        </div>

        {!coachInfo?.has_password && (
          <>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
              Confirm Password
            </label>
            <input
              type={showPwd ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              style={{ width: '100%', boxSizing: 'border-box', padding: '11px 13px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: '14px', marginBottom: '16px', outline: 'none' }}
            />
          </>
        )}

        <button type="submit" disabled={submitting} style={{ ...styles.btnPrimary, width: '100%', opacity: submitting ? 0.7 : 1 }}>
          {submitting ? 'Verifying...' : (coachInfo?.has_password ? 'Unlock Coach Profile →' : 'Set Password & Enter →')}
        </button>
      </form>
    </div>
  );
}

const styles = {
  center: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    background: '#F8FAFC',
    padding: '24px',
    fontFamily: 'Inter, sans-serif'
  },
  spinner: {
    width: '44px',
    height: '44px',
    border: '4px solid #CCFBF1',
    borderTopColor: '#0F766E',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite'
  },
  errorCard: {
    background: '#FFFFFF',
    border: '1px solid #E2E8F0',
    borderRadius: '18px',
    padding: '32px',
    textAlign: 'center',
    maxWidth: '440px',
    color: '#0F172A',
    boxShadow: '0 12px 32px rgba(15, 23, 42, 0.08)'
  },
  errTitle: {
    fontSize: '22px',
    fontWeight: '800',
    marginBottom: '8px',
    color: '#0F172A',
    fontFamily: 'Outfit, sans-serif'
  },
  errSub: {
    fontSize: '14px',
    color: '#64748B',
    marginBottom: '24px',
    lineHeight: '1.5'
  },
  btnPrimary: {
    padding: '12px 24px',
    background: '#0F766E',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: '10px',
    fontWeight: '700',
    fontSize: '14px',
    cursor: 'pointer'
  }
};
