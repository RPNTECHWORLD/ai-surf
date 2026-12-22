import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import UserProfileMenu from './UserProfileMenu';

const API = import.meta.env.VITE_API_URL || '';

const Sidebar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [school, setSchool] = useState({ name: '', owner: '' });
  const [stats, setStats] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const resolveSchoolName = (val) => {
      if (!val) return '';
      if (typeof val === 'string') return val;
      if (typeof val === 'object') {
        if (typeof val.name === 'string') return val.name;
        if (typeof val.name === 'object' && val.name?.name) return String(val.name.name);
        if (typeof val.school_name === 'string') return val.school_name;
      }
      return '';
    };

    const updateHeaderInfo = () => {

      const savedUserStr = sessionStorage.getItem('user') || localStorage.getItem('user');
      let parsedUser = null;
      if (savedUserStr) {
        try {
          parsedUser = JSON.parse(savedUserStr);
          if (parsedUser && typeof parsedUser.school === 'object' && parsedUser.school?.name) {
            parsedUser.school_details = parsedUser.school;
            parsedUser.school = resolveSchoolName(parsedUser.school);
            sessionStorage.setItem('user', JSON.stringify(parsedUser));
            localStorage.setItem('user', JSON.stringify(parsedUser));
          }
          setUser(parsedUser);

          // Sanitization: If student/athlete user accidentally has is_head_coach=true, force reset to false immediately
          if (parsedUser && (parsedUser.role === 'athlete' || parsedUser.role === 'student' || parsedUser.role === 'user')) {
            if (parsedUser.is_head_coach) {
              parsedUser.is_head_coach = false;
              sessionStorage.setItem('user', JSON.stringify(parsedUser));
              localStorage.setItem('user', JSON.stringify(parsedUser));
            }
          }

          // Real-time server sync for coach name & Head Coach status (strictly for coaches)
          if (parsedUser && (parsedUser.role === 'coach' || parsedUser.role === 'head_coach')) {
            const instId = parsedUser.instructor_id || parsedUser.id;
            const uSch = parsedUser.school || parsedUser.school_name || '';
            const coachUrl = instId
              ? `${API}/api/instructors/${instId}`
              : (uSch ? `${API}/api/instructors?school=${encodeURIComponent(uSch)}` : '');
            if (coachUrl) {
              fetch(coachUrl)
                .then(r => r.json())
                .then(instData => {
                  let actualCoach = instData;
                  if (Array.isArray(instData)) {
                    actualCoach = instData.find(i => 
                      (instId && String(i.id) === String(instId)) ||
                      (parsedUser.email && i.email && i.email.toLowerCase().trim() === parsedUser.email.toLowerCase().trim())
                    );
                  }
                  if (actualCoach) {
                    let userNeedsUpdate = false;
                    const updated = { ...parsedUser };

                  if (actualCoach.name && parsedUser.name !== actualCoach.name) {
                    updated.name = actualCoach.name;
                    updated.instructor_name = actualCoach.name;
                    userNeedsUpdate = true;
                  }

                  if (typeof actualCoach.is_head_coach === 'boolean') {
                    const serverIsHeadCoach = Boolean(actualCoach.is_head_coach);
                    if (Boolean(parsedUser.is_head_coach) !== serverIsHeadCoach) {
                      updated.is_head_coach = serverIsHeadCoach;
                      if (!serverIsHeadCoach && updated.role === 'head_coach') {
                        updated.role = 'coach';
                      }
                      userNeedsUpdate = true;
                    }
                  }

                  if (userNeedsUpdate) {
                    sessionStorage.setItem('user', JSON.stringify(updated));
                    localStorage.setItem('user', JSON.stringify(updated));
                    setUser(updated);
                    window.dispatchEvent(new Event('user_updated'));
                  }
                }
              })
              .catch(() => {});
            }
          }
        } catch (e) {}
      }

      const savedSchoolStr = sessionStorage.getItem('activeSchool') || localStorage.getItem('activeSchool');
      let parsedSchool = null;
      if (savedSchoolStr) {
        try {
          parsedSchool = JSON.parse(savedSchoolStr);
          if (parsedSchool && typeof parsedSchool.name === 'object') {
            parsedSchool.name = resolveSchoolName(parsedSchool.name);
            sessionStorage.setItem('activeSchool', JSON.stringify(parsedSchool));
          }
        } catch (e) {}
      }

      // Determine dynamic display name for top right header (School Name)
      const userSch = resolveSchoolName(parsedUser?.school_name) || resolveSchoolName(parsedUser?.school);
      const activeSch = resolveSchoolName(parsedSchool?.name);

      let displayName = '';
      if (parsedUser?.role === 'athlete' || parsedUser?.role === 'student' || parsedUser?.role === 'user') {
        displayName = userSch || '';
      } else if (parsedUser?.role === 'coach' && !parsedUser?.is_head_coach) {
        const cName = parsedUser.name || parsedUser.instructor_name;
        displayName = userSch || activeSch || (cName ? `Coach: ${cName}` : 'Individual Surf Coach');
      } else {
        displayName = activeSch || userSch || '';
      }

      const newName = resolveSchoolName(displayName) || (parsedUser?.role === 'admin' || parsedUser?.is_head_coach ? 'School Admin' : '');
      const newOwner = typeof parsedUser?.name === 'string' ? parsedUser.name : (typeof parsedSchool?.owner === 'string' ? parsedSchool.owner : '');

      setSchool(prev => {
        if (prev?.name === newName && prev?.owner === newOwner) return prev;
        return { name: newName, owner: newOwner };
      });
    };

    updateHeaderInfo();
    window.addEventListener('storage', updateHeaderInfo);
    window.addEventListener('user_updated', updateHeaderInfo);
    window.addEventListener('focus', updateHeaderInfo);

    // Fetch quick stats once on mount (scoped to active school for non-superadmin, skipped for students)
    try {
      const uRaw = sessionStorage.getItem('user') || localStorage.getItem('user');
      const uObj = uRaw ? JSON.parse(uRaw) : {};
      const uRole = (uObj?.role || '').toLowerCase().trim();
      const isStu = ['athlete', 'student', 'user'].includes(uRole);
      const isSuper = uRole === 'superadmin';
      const schRaw = sessionStorage.getItem('activeSchool') || localStorage.getItem('activeSchool');
      let schName = '';
      if (schRaw) {
        try {
          const p = JSON.parse(schRaw);
          schName = typeof p === 'string' ? p : (p?.name || '');
        } catch (_) { schName = schRaw; }
      }
      if (!schName) schName = uObj?.school || uObj?.school_name || '';
      const cleanSch = (schName || '').trim();
      if (!isStu && (isSuper || (cleanSch && !['school admin', 'super admin'].includes(cleanSch.toLowerCase())))) {
        const statsUrl = isSuper
          ? `${API}/api/dashboard/stats`
          : `${API}/api/dashboard/stats?school=${encodeURIComponent(cleanSch)}`;
        fetch(statsUrl)
          .then(r => r.json())
          .then(data => setStats(data))
          .catch(() => {
            setStats({ active_instructors: 0, active_students: 0, sessions_this_month: 0, upcoming_sessions: 0 });
          });
      }
    } catch (_) {}

    return () => {
      window.removeEventListener('storage', updateHeaderInfo);
      window.removeEventListener('user_updated', updateHeaderInfo);
      window.removeEventListener('focus', updateHeaderInfo);
    };
  }, []);

  const getInitials = (name) => {
    if (!name) return 'SA';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const handleLogout = () => {
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('user');
    sessionStorage.removeItem('activeSchool');
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('activeSchool');
    navigate('/auth');
  };

  const getNavItems = () => {
    const role = user?.role || 'admin';
    const isStudent = role === 'athlete' || role === 'student' || role === 'user';
    const isCoach = role === 'coach' || role === 'instructor';
    const isHeadCoach = !isStudent && (role === 'coach' || role === 'head_coach') && Boolean(user?.is_head_coach || role === 'head_coach');
    const rawSchool = user?.school || user?.school_name || '';
    const userSchoolStr = (typeof rawSchool === 'string' ? rawSchool : (rawSchool?.name || '')).trim().toLowerCase();
    const isSchoolCoach = isCoach && !isHeadCoach && Boolean(
      userSchoolStr &&
      !userSchoolStr.includes('individual') &&
      !userSchoolStr.includes('freelance') &&
      !userSchoolStr.includes('independent')
    );
    const items = [];

    if (role === 'admin' || role === 'guest_admin' || isHeadCoach) {
      items.push({ label: 'Dashboard', path: '/dashboard' });
    }

    if (role === 'athlete') {
      const athleteId = user?.student_code || user?.student_id || 'me';
      items.push({ label: 'My Profile', path: `/students/${athleteId}` });
    } else if (isHeadCoach) {
      items.push(
        { label: 'Instructors', path: '/instructors' },
        { label: 'Students', path: '/students' }
      );
    } else if (role === 'coach') {
      const coachId = user?.instructor_code || user?.instructor_id || user?.id || user?._id || 1;
      items.push({ label: 'My Profile', path: `/instructors/${coachId}` });
      items.push({ label: 'My Students', path: '/students' });
    } else {
      items.push(
        { label: 'Instructors', path: '/instructors' },
        { label: 'Students', path: '/students' }
      );
    }

    const sessionsLabel = (role === 'athlete' || role === 'student' || (role === 'coach' && !isHeadCoach) || role === 'user') ? 'My Sessions' : 'Sessions';

    items.push({ label: sessionsLabel, path: '/sessions' });
    if (isStudent) {
      items.push({ label: 'My Achievements', path: '/achievements' });
    } else {
      items.push({ label: 'Analytics', path: '/analytics' });
    }
    items.push(
      { label: 'Mock Heat', subtitle: 'BETA VERSION', path: '/competitions' },
      { label: 'Athlete Intel', subtitle: 'BETA VERSION', path: '/athlete-intelligence' }
    );

    if (isStudent) {
      items.push({ label: 'Purchases', subtitle: 'BETA VERSION', path: '/finance' });
    }

    if (!isStudent && !isSchoolCoach) {
      items.push({ label: 'Finance', subtitle: 'BETA VERSION', path: '/finance' });
      items.push({ label: 'Our Services', path: '/services' });
    }

    return items;
  };

  const navItems = getNavItems();
  const isDashboard = location.pathname === '/dashboard';

  const handleNavClick = (item) => {
    if (item.path === '/services') {
      window.dispatchEvent(new CustomEvent('athnex_reset_services'));
      navigate('/services', { state: { resetTab: Date.now() } });
    } else {
      navigate(item.path);
    }
  };

  return (
    <>
      {/* Top Header Navigation */}
      <header className="db-top-header">
        <div className="db-header-left">
          <div className="db-logo" onClick={() => navigate('/dashboard')}>
            <img
              src="/athnexlive-logo.png"
              alt="athnexlive"
              style={{ height: '50px', width: 'auto', objectFit: 'contain', filter: 'brightness(0) invert(1)' }}
            />
          </div>
        </div>

        {/* Desktop Navigation Links */}
        <nav className="db-header-nav">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path || (item.path !== '/dashboard' && location.pathname.startsWith(item.path));
            return (
              <button
                key={item.label}
                className={`db-header-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => handleNavClick(item)}
              >
                <span style={{ display: 'inline-block', position: 'relative' }}>
                  {item.label}
                  {item.subtitle && (
                    <span className="db-nav-subtitle">
                      {item.subtitle}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Right Info Section */}
        <div className="db-header-right">
          {/* User Profile & Settings Menu (replaces raw logout button) */}
          <UserProfileMenu
            user={user}
            school={school}
            onLogout={handleLogout}
          />

          {/* Mobile Menu Icon Toggle */}
          <button className="db-mobile-toggle" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
            )}
          </button>
        </div>
      </header>

      {/* Mobile Menu Dropdown Navigation */}
      {mobileMenuOpen && (
        <div className="db-mobile-menu">
          <div style={{ padding: '10px 14px', borderBottom: '1px solid #F1F5F9', marginBottom: '6px' }}>
            {school?.name && (
              <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0F172A' }}>
                {typeof school?.name === 'string' ? school.name : (school?.name?.name || '')}
              </div>
            )}
            <div style={{ fontSize: '11.5px', color: '#64748B', fontWeight: 600, textTransform: 'capitalize', marginTop: '2px' }}>
              {user?.name || 'User'} • {user ? (user.role === 'admin' ? 'School Admin' : (user.role === 'athlete' || user.role === 'student' ? 'Student' : (user.role === 'guest_admin' ? (user.guest_role === 'view_admin' ? 'View Admin 👁️' : 'Main Admin ⚡') : ((user.is_head_coach || user.role === 'head_coach') ? 'Head Coach 👑' : (user.role === 'coach' ? 'Coach' : user.role))))) : 'Student'}
            </div>
          </div>
          {navItems.map((item) => {
            const isActive = location.pathname === item.path || (item.path !== '/dashboard' && location.pathname.startsWith(item.path));
            return (
              <button
                key={item.label}
                className={`db-mobile-menu-item ${isActive ? 'active' : ''}`}
                onClick={() => {
                  handleNavClick(item);
                  setMobileMenuOpen(false);
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <span>{item.label}</span>
                  {item.subtitle && (
                    <span
                      style={{
                        fontSize: '9px',
                        fontWeight: 800,
                        letterSpacing: '0.6px',
                        padding: '2px 7px',
                        borderRadius: '4px',
                        background: isActive ? 'rgba(0, 209, 178, 0.15)' : 'rgba(100, 116, 139, 0.15)',
                        color: isActive ? '#00D1B2' : '#94A3B8',
                        textTransform: 'uppercase'
                      }}
                    >
                      {item.subtitle}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
          <button className="db-mobile-menu-item logout" onClick={handleLogout}>
            Log Out
          </button>
        </div>
      )}

    </>
  );
};

export default Sidebar;
// updated: 1793352296.6783102
