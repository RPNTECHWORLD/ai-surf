import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import NewSession from './NewSession';
import CoachProfileModal from '../components/CoachProfileModal';
import DateRangeFilterBar from '../components/DateRangeFilterBar';

const API = import.meta.env.VITE_API_URL || '';

// Helper functions for user avatars
function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) {
    return parts[0].length >= 2 ? parts[0].slice(0, 2).toUpperCase() : parts[0].toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getAvatarColor(name) {
  const gradients = [
    'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)', // Blue
    'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)', // Teal
    'linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)', // Purple
    'linear-gradient(135deg, #D97706 0%, #B45309 100%)', // Amber
    'linear-gradient(135deg, #E11D48 0%, #BE123C 100%)', // Rose
    'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)', // Indigo
  ];
  if (!name) return gradients[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash << 5) - hash + name.charCodeAt(i);
  return gradients[Math.abs(hash) % gradients.length];
}

const BADGE_LEVELS = [
  { rank: 1, badge: 'WHITE', label: 'Beginner', color: '#475569', bg: '#F8FAFC', border: '#CBD5E1', dot: '#94A3B8', icon: '⚪' },
  { rank: 2, badge: 'YELLOW', label: 'Advance Beginner', color: '#B45309', bg: '#FEF3C7', border: '#F59E0B', dot: '#F59E0B', icon: '🟡' },
  { rank: 3, badge: 'GREEN', label: 'Intermediate', color: '#047857', bg: '#D1FAE5', border: '#10B981', dot: '#10B981', icon: '🟢' },
  { rank: 4, badge: 'BLUE', label: 'Advance Intermediate', color: '#1D4ED8', bg: '#DBEAFE', border: '#3B82F6', dot: '#3B82F6', icon: '🔵' },
  { rank: 5, badge: 'RED', label: 'Pro', color: '#BE123C', bg: '#FFE4E6', border: '#F43F5E', dot: '#F43F5E', icon: '🔴' },
];

const normalizeBadgeLevel = (lvl) => {
  const s = String(lvl || '').trim().toLowerCase();
  if (!s) return 'Beginner';
  // 1. Advance Intermediate
  if ((s.includes('adv') && s.includes('int')) || s.includes('blue')) return 'Advance Intermediate';
  // 2. Advance Beginner
  if ((s.includes('adv') && s.includes('beg')) || s.includes('yellow')) return 'Advance Beginner';
  // 3. Pro / Master / Elite / Red
  if (s.includes('pro') || s.includes('master') || s.includes('elite') || s.includes('red')) return 'Pro';
  // 4. Intermediate / Green
  if (s.includes('int') || s.includes('green')) return 'Intermediate';
  // 5. Standalone Advance / Advanced
  if (s === 'advance' || s === 'advanced' || s.startsWith('adv')) return 'Advance Intermediate';
  // 6. Beginner / Novice / White
  if (s.includes('beg') || s.includes('novice') || s.includes('white')) return 'Beginner';
  return 'Beginner';
};

// Renders user-uploaded image if present; otherwise renders initials fallback
const UserAvatar = ({ src, name, size = 32, className = '', style = {} }) => {
  const [imgError, setImgError] = useState(false);

  const hasRealUserImage = src &&
    typeof src === 'string' &&
    src.trim().length > 0 &&
    !src.includes('unsplash.com') &&
    !src.includes('1500648767791');

  if (hasRealUserImage && !imgError) {
    return (
      <img
        src={src}
        alt={name || 'Avatar'}
        className={className}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: '50%',
          objectFit: 'cover',
          flexShrink: 0,
          ...style
        }}
        onError={() => setImgError(true)}
      />
    );
  }

  return (
    <div
      className={className}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '50%',
        background: getAvatarColor(name),
        color: '#FFFFFF',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        fontSize: `${Math.max(10, Math.floor(size * 0.4))}px`,
        letterSpacing: '0.5px',
        flexShrink: 0,
        userSelect: 'none',
        ...style
      }}
      title={name || ''}
    >
      {getInitials(name)}
    </div>
  );
};


const conditionColor = (c) => {
  if (c === 'Hard') return '#F43F5E';
  if (c === 'Easy') return '#0D9488';
  return '#F59E0B';
};

const normalizeToYYYYMMDD = (dVal) => {
  if (!dVal) return '';
  const str = String(dVal).trim();

  // Check YYYY-MM-DD prefix
  const yyyymmdd = str.match(/^(\d{4})[-/](\d{2})[-/](\d{2})/);
  if (yyyymmdd) {
    return `${yyyymmdd[1]}-${yyyymmdd[2]}-${yyyymmdd[3]}`;
  }

  // Check DD-MM-YYYY or DD/MM/YYYY
  const ddmmyyyy = str.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (ddmmyyyy) {
    return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
  }

  // Parse via new Date() and extract LOCAL year, month, day to avoid UTC offset shift
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return str;
};

const getTodayYYYYMMDD = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatCalendarLongDate = (isoStr) => {
  if (!isoStr) return '';
  const parts = String(isoStr).split('-');
  if (parts.length === 3) {
    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
  }
  return isoStr;
};

const parseTimeStrToMinutes = (t) => {
  if (!t) return null;
  const match = String(t).match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  const ampm = match[3] ? match[3].toUpperCase() : null;
  if (ampm === 'PM' && hours < 12) hours += 12;
  if (ampm === 'AM' && hours === 12) hours = 0;
  return hours * 60 + mins;
};

const formatSessionStatus = (s, dateStr, timeStr, durationMins) => {
  let rawStatus = s;
  let rawDate = dateStr;
  let rawTime = timeStr;
  let rawDuration = durationMins;

  if (typeof s === 'object' && s !== null) {
    rawStatus = s.status;
    rawDate = s.date || dateStr;
    rawTime = s.time || timeStr;
    rawDuration = s.duration_mins !== undefined ? s.duration_mins : durationMins;
  }

  const str = String(rawStatus || '').trim();
  const lower = str.toLowerCase();

  // Explicitly completed stays Completed
  if (lower === 'completed') return 'Completed';
  // Explicitly cancelled stays Cancelled
  if (lower === 'cancelled') return 'Cancelled';
  // Explicitly pending for review
  if (lower === 'pending for review' || lower === 'pending review' || lower === 'pending_review') {
    return 'Pending for Review';
  }

  // Check if session scheduled date & time has ended
  if (rawDate) {
    const sessionISO = normalizeToYYYYMMDD(rawDate);
    const todayISO = getTodayYYYYMMDD();
    if (sessionISO) {
      if (sessionISO < todayISO) {
        // Scheduled date has already passed -> Session time finished, auto Pending for Review!
        return 'Pending for Review';
      } else if (sessionISO > todayISO) {
        // Future date -> Upcoming!
        return 'Upcoming';
      } else {
        // Session date is TODAY! Check time vs current clock:
        if (rawTime) {
          const timeParts = String(rawTime).split(/\s*(?:[-–—]|to)\s*/i);
          const startMins = parseTimeStrToMinutes(timeParts[0]);

          if (startMins !== null) {
            let endMins = null;
            if (timeParts.length >= 2) {
              endMins = parseTimeStrToMinutes(timeParts[1]);
            }
            if (endMins === null || endMins <= startMins) {
              const dur = Number(rawDuration) || 60;
              endMins = startMins + dur;
            }

            const now = new Date();
            const nowMins = now.getHours() * 60 + now.getMinutes();

            if (nowMins < startMins) {
              // Session start time is in future today -> Upcoming
              return 'Upcoming';
            } else if (nowMins >= endMins) {
              // Scheduled session time is finished -> Automatically Pending for Review!
              return 'Pending for Review';
            } else {
              // Right now in the middle of active session!
              return 'In Progress';
            }
          }
        }

        // Today with no parseable time
        if (lower === 'in progress' || lower === 'in_progress') return 'In Progress';
        return 'In Progress';
      }
    }
  }

  if (lower === 'in progress' || lower === 'pending' || lower === 'in_progress') return 'In Progress';
  return 'Upcoming';
};

const statusColor = (s, dateStr, timeStr, durationMins) => {
  const norm = formatSessionStatus(s, dateStr, timeStr, durationMins);
  if (norm === 'Upcoming') return '#0284C7';
  if (norm === 'Completed') return '#0D9488';
  if (norm === 'Pending for Review' || norm === 'Pending Review') return '#D97706';
  if (norm === 'IN PROGRESS' || norm === 'In Progress') return '#00D1B2';
  return '#00D1B2';
};

const statusBg = (s, dateStr, timeStr, durationMins) => {
  const norm = formatSessionStatus(s, dateStr, timeStr, durationMins);
  if (norm === 'Upcoming') return 'rgba(2, 132, 199, 0.12)';
  if (norm === 'Completed') return 'rgba(13, 148, 136, 0.12)';
  if (norm === 'Pending for Review' || norm === 'Pending Review') return 'rgba(217, 119, 6, 0.12)';
  if (norm === 'IN PROGRESS' || norm === 'In Progress') return 'rgba(0, 209, 178, 0.15)';
  return 'rgba(0, 209, 178, 0.15)';
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const parseTimeToMinutes = (timeStr) => {
  if (!timeStr) return 0;
  const match = String(timeStr).match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
  if (!match) return 0;
  let hours = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  const ampm = match[3] ? match[3].toUpperCase() : null;
  if (ampm === 'PM' && hours < 12) hours += 12;
  if (ampm === 'AM' && hours === 12) hours = 0;
  return hours * 60 + mins;
};
const timeStringToMinutes = parseTimeToMinutes;

const resolveStudentAndGuestDisplay = (sess, allStudentsList = [], guestOccurrenceIndex = 0, alreadyUsedGuestNames = []) => {
  if (!sess) return { displayName: 'Student', isGuest: false, parentName: null, level: 'Beginner' };

  // 1. Match parent student in student directory
  const matchSt = (allStudentsList || []).find(st => {
    if (sess.student_id != null && (String(st.id) === String(sess.student_id) || st.id === parseInt(sess.student_id, 10))) return true;
    const stName = (st.name || '').trim().toLowerCase();
    const sName = (sess.student || sess.student_name || '').trim().toLowerCase();
    return Boolean(stName && sName && stName === sName);
  });

  // 2. Parse guest list for this parent student
  let parsedGuests = [];
  if (matchSt) {
    if (Array.isArray(matchSt.guests_details)) {
      parsedGuests = matchSt.guests_details;
    } else if (typeof matchSt.guests_details === 'string') {
      try { parsedGuests = JSON.parse(matchSt.guests_details); } catch (e) { }
    }
  }

  // 3. Detect if this session row is a guest — ONLY from session data, never from occurrenceIndex
  const isGuest = Boolean(sess.is_guest || (sess.guest_name && sess.guest_name.trim()));

  let displayName, parentName = null, level, guestId = null, phone = sess.phone || '', whatsapp = sess.whatsapp_number || '';

  if (isGuest) {
    let gName = (sess.guest_name && sess.guest_name.trim()) ? sess.guest_name.trim() : null;
    const parentStr = matchSt?.name || sess.student || sess.student_name || 'Student';

    // If guest_name is missing, generic "Guest", or same as parent name, look up from guests_details
    if (!gName || gName.toLowerCase() === parentStr.toLowerCase() || gName.toLowerCase() === 'guest' || gName.toLowerCase().startsWith('guest #') || gName.toLowerCase().startsWith('guest ')) {
      const usedSet = new Set((alreadyUsedGuestNames || []).map(n => String(n || '').trim().toLowerCase()).filter(Boolean));
      const unusedGuest = parsedGuests.find(pg => pg?.name && !usedSet.has(pg.name.trim().toLowerCase()));
      if (parsedGuests.length > 0 && guestOccurrenceIndex < parsedGuests.length && parsedGuests[guestOccurrenceIndex]?.name && !usedSet.has(parsedGuests[guestOccurrenceIndex].name.trim().toLowerCase())) {
        gName = parsedGuests[guestOccurrenceIndex].name;
      } else if (unusedGuest?.name) {
        gName = unusedGuest.name;
      } else if (parsedGuests[0]?.name) {
        gName = parsedGuests[0].name;
      }
    }

    displayName = gName || sess.guest_name || 'Guest';
    parentName = (parentStr && parentStr.toLowerCase() !== displayName.toLowerCase()) ? parentStr : null;

    // Guest level and contact from guests_details if available
    const matchedGuestObj = parsedGuests.find(g => (g.name || '').trim().toLowerCase() === displayName.toLowerCase()) || parsedGuests[guestOccurrenceIndex];
    level = matchedGuestObj?.level || sess.level || 'Beginner';
    if (matchedGuestObj?.whatsapp_number || matchedGuestObj?.phone) {
      phone = String(matchedGuestObj.whatsapp_number || matchedGuestObj.phone).trim();
      whatsapp = String(matchedGuestObj.whatsapp_number || matchedGuestObj.phone).trim();
    } else if (matchSt?.whatsapp_number || matchSt?.phone) {
      phone = String(matchSt.whatsapp_number || matchSt.phone).trim();
      whatsapp = String(matchSt.whatsapp_number || matchSt.phone).trim();
    }
    guestId = `G-${matchSt?.id || sess.student_id || '0'}-${guestOccurrenceIndex + 1}`;
  } else {
    // Regular student — use student profile level, never fall back to group type
    displayName = matchSt?.name || sess.student || sess.student_name || 'Student';
    level = sess.level || matchSt?.level || 'Beginner';
    phone = matchSt?.whatsapp_number || matchSt?.phone || sess.phone || '';
    whatsapp = matchSt?.whatsapp_number || matchSt?.phone || sess.whatsapp_number || '';
  }

  return { displayName, isGuest, parentName, level, guestId, phone, whatsapp };
};

const Sessions = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  // User Context for Role-Based Data Isolation
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = sessionStorage.getItem('user') || localStorage.getItem('user');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  // Keep currentUser synchronized on any cross-tab or in-page storage update
  useEffect(() => {
    const syncUser = () => {
      try {
        const saved = sessionStorage.getItem('user') || localStorage.getItem('user');
        if (saved) setCurrentUser(JSON.parse(saved));
      } catch (e) { }
    };
    window.addEventListener('storage', syncUser);
    window.addEventListener('user_updated', syncUser);
    return () => {
      window.removeEventListener('storage', syncUser);
      window.removeEventListener('user_updated', syncUser);
    };
  }, []);

  const [allInstructorsList, setAllInstructorsList] = useState([]);
  const [allStudentsList, setAllStudentsList] = useState([]);

  const userRole = (currentUser?.role || '').toLowerCase().trim();
  const isStudent = userRole === 'athlete' || userRole === 'student' || userRole === 'user';
  const isHeadCoach = Boolean(currentUser?.is_head_coach || userRole === 'head_coach');
  const isCoach = (userRole === 'coach' || userRole === 'instructor') && !isHeadCoach;

  // Automatically resolve the full student profile from allStudentsList
  const loggedInStudent = useMemo(() => {
    if (!isStudent) return null;
    const userEmail = (currentUser?.email || '').toLowerCase().trim();
    const userName = (currentUser?.name || currentUser?.student_name || currentUser?.username || '').toLowerCase().trim();

    if (allStudentsList && allStudentsList.length > 0) {
      const candidates = allStudentsList.filter(st => {
        if (currentUser?.student_id && (st.id === parseInt(currentUser.student_id) || String(st.id) === String(currentUser.student_id))) return true;
        if (currentUser?.id && (st.user_id === parseInt(currentUser.id) || String(st.user_id) === String(currentUser.id))) return true;
        if (userEmail && (st.email || '').toLowerCase().trim() === userEmail) return true;
        if (userName && (st.name || '').toLowerCase().trim() === userName) {
          if (!st.email || !userEmail || st.email.toLowerCase().trim() === userEmail) {
            return true;
          }
        }
        return false;
      });

      if (candidates.length > 0) {
        const match = candidates.find(c => currentUser?.student_id && String(c.id) === String(currentUser.student_id))
          || candidates.find(c => currentUser?.id && c.user_id && String(c.user_id) === String(currentUser.id))
          || candidates.find(c => c.session_count && c.session_count > 0)
          || candidates.find(c => Array.isArray(c.sessions) && c.sessions.length > 0)
          || candidates[0];
        if (match) return match;
      }
    }

    try {
      const savedAccs = JSON.parse(localStorage.getItem('savedAccounts') || '[]');
      // Only match saved accounts by email — never by name alone
      const accMatch = savedAccs.find(a =>
        userEmail && (a.email || '').toLowerCase().trim() === userEmail
      );
      if (accMatch) return accMatch;
    } catch (e) { }

    return null;
  }, [isStudent, allStudentsList, currentUser]);

  const studentCandidateNames = useMemo(() => {
    const names = new Set();
    if (currentUser?.name) names.add(currentUser.name.toLowerCase().trim());
    if (currentUser?.student_name) names.add(currentUser.student_name.toLowerCase().trim());
    if (currentUser?.username) names.add(currentUser.username.toLowerCase().trim());
    if (currentUser?.email) {
      const prefix = currentUser.email.split('@')[0].toLowerCase().trim();
      if (prefix) names.add(prefix);
    }
    if (loggedInStudent?.name) names.add(loggedInStudent.name.toLowerCase().trim());
    return Array.from(names).filter(Boolean);
  }, [currentUser, loggedInStudent]);

  const studentCandidateIds = useMemo(() => {
    const ids = new Set();
    if (currentUser?.student_id) ids.add(String(currentUser.student_id));
    if (loggedInStudent?.id) ids.add(String(loggedInStudent.id));
    const userEmail = (currentUser?.email || '').toLowerCase().trim();
    if (userEmail && allStudentsList && allStudentsList.length > 0) {
      allStudentsList.forEach(st => {
        if ((st.email || '').toLowerCase().trim() === userEmail && st.id) {
          ids.add(String(st.id));
        }
      });
    }
    return Array.from(ids).filter(Boolean);
  }, [currentUser, loggedInStudent, allStudentsList]);

  const currentStudentName = loggedInStudent?.name || currentUser?.name || currentUser?.student_name || currentUser?.username || 'Student';
  const currentCoachName = currentUser?.name || '';
  const currentCoachInstructorId = currentUser?.instructor_id || null;

  const activeSchoolName = (() => {
    try {
      const savedSchool = sessionStorage.getItem('activeSchool') || localStorage.getItem('activeSchool');
      if (savedSchool) {
        try {
          const parsed = JSON.parse(savedSchool);
          if (parsed && typeof parsed === 'object') {
            if (parsed.name) return typeof parsed.name === 'string' ? parsed.name : (parsed.name?.name || null);
          } else if (typeof parsed === 'string') {
            return parsed;
          }
        } catch (e) {
          return savedSchool;
        }
      }
      const savedUser = sessionStorage.getItem('user') || localStorage.getItem('user');
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        if (parsed.school) {
          return typeof parsed.school === 'string' ? parsed.school : (parsed.school?.name || null);
        }
        if (parsed.school_name) {
          return typeof parsed.school_name === 'string' ? parsed.school_name : (parsed.school_name?.name || null);
        }
      }
    } catch (e) { }
    return loggedInStudent?.school || null;
  })();

  const resolveSchoolStr = (val) => {
    if (!val) return '';
    if (typeof val === 'string') return val;
    if (typeof val === 'object') {
      if (typeof val.name === 'string') return val.name;
      if (typeof val.school_name === 'string') return val.school_name;
    }
    return String(val || '');
  };

  const isViewAdmin = currentUser?.role === 'guest_admin' && (currentUser?.guest_role === 'view_admin' || currentUser?.is_view_admin);
  const schoolLower = (activeSchoolName || '').toLowerCase().trim();
  // isHeadCoach defined above
  const isSuperAdmin = !isCoach && !isStudent && (currentUser?.role === 'superadmin' || schoolLower === 'super admin');
  const isAdminOrSuperAdmin = !isViewAdmin && (isSuperAdmin || isHeadCoach || (!isCoach && !isStudent && (
    currentUser?.role === 'admin' ||
    currentUser?.role === 'guest_admin' ||
    currentUser?.role === 'school_admin' ||
    currentUser?.role === 'schooladmin' ||
    schoolLower === 'school admin'
  )));

  const loggedInCoach = useMemo(() => {
    if (!allInstructorsList || allInstructorsList.length === 0) return null;
    const userEmail = (currentUser?.email || '').toLowerCase().trim();
    if (currentCoachInstructorId) {
      const byId = allInstructorsList.find(i => (
        String(i.id) === String(currentCoachInstructorId) ||
        parseInt(i.id) === parseInt(currentCoachInstructorId)
      ));
      if (byId) return byId;
    }
    if (currentUser?.id) {
      const byUserId = allInstructorsList.find(i => i.user_id && (
        String(i.user_id) === String(currentUser.id) ||
        parseInt(i.user_id) === parseInt(currentUser.id)
      ));
      if (byUserId) return byUserId;
    }
    if (userEmail) {
      const byEmail = allInstructorsList.find(i => (i.email || '').toLowerCase().trim() === userEmail);
      if (byEmail) return byEmail;
    }
    const cleanCoachName = (currentCoachName || '').toLowerCase().trim();
    if (cleanCoachName && !['coach', 'instructor', 'staff', 'admin', 'user'].includes(cleanCoachName)) {
      return allInstructorsList.find(i => i.name && i.name.toLowerCase().trim() === cleanCoachName);
    }
    return null;
  }, [allInstructorsList, currentCoachInstructorId, currentCoachName, currentUser]);

  const coachCandidateIds = useMemo(() => {
    const ids = new Set();
    // ONLY genuine instructor IDs (from instructors table), NEVER users.id!
    if (currentUser?.instructor_id) ids.add(String(currentUser.instructor_id));
    if (loggedInCoach?.id) ids.add(String(loggedInCoach.id));
    return ids;
  }, [currentUser, loggedInCoach]);

  const coachCandidateNames = useMemo(() => {
    const names = new Set();
    const generic = new Set(['coach', 'instructor', 'staff', 'admin', 'user']);
    if (currentUser?.name && !generic.has(currentUser.name.toLowerCase().trim())) {
      names.add(currentUser.name.toLowerCase().trim());
    }
    if (currentUser?.username && !generic.has(currentUser.username.toLowerCase().trim())) {
      names.add(currentUser.username.toLowerCase().trim());
    }
    if (loggedInCoach?.name && !generic.has(loggedInCoach.name.toLowerCase().trim())) {
      names.add(loggedInCoach.name.toLowerCase().trim());
    }
    return names;
  }, [currentUser, loggedInCoach]);

  // Coach's assigned school (strictly from instructor profile or currentUser, NOT from activeSchool switcher!)
  const coachSchool = resolveSchoolStr(
    loggedInCoach?.school ||
    currentUser?.school ||
    currentUser?.school_name
  ).trim();
  const coachAffiliatedSchool = coachSchool;
  const coachSchoolLower = coachSchool.toLowerCase();

  // If coach belongs to a real school (not individual and not freelance), they are assigned to a school!
  const isSchoolCoach = isCoach && !isHeadCoach && Boolean(
    coachSchool &&
    !coachSchoolLower.includes('individual') &&
    !coachSchoolLower.includes('freelance') &&
    !coachSchoolLower.includes('independent')
  );

  // A coach is freelance ONLY if they do NOT belong to any school
  const isCoachFreelance = isCoach && !isSchoolCoach;

  // Individual surfer: independent athlete (not in a school)
  const userSchoolStr = resolveSchoolStr(currentUser?.school || currentUser?.school_name).trim();
  const isIndividualSurfer = !isCoach && !isStudent && (
    userSchoolStr.toLowerCase().includes('individual') ||
    userSchoolStr.toLowerCase().includes('freelance') ||
    currentUser?.is_individual === true
  );

  // Only School Admins, Super Admins, and Freelance Coaches can Schedule, Configure & Delete sessions.
  // School Coaches, Students & View Admins can NEVER schedule/configure/delete sessions — view only!
  const canManageSessions = !isViewAdmin && !isStudent && (!isSchoolCoach || isHeadCoach) && Boolean(isAdminOrSuperAdmin || isCoachFreelance || isIndividualSurfer || isHeadCoach);

  // Filter States: Default to Today's date for coaches/admins, but 'all' for students so all personal sessions are visible
  const [dateFilter, setDateFilter] = useState(() => isStudent ? '' : getTodayYYYYMMDD());
  const [dateRange, setDateRange] = useState(() => isStudent ? ({
    startDate: '',
    endDate: '',
    preset: 'all'
  }) : ({
    startDate: getTodayYYYYMMDD(),
    endDate: getTodayYYYYMMDD(),
    preset: 'today'
  }));

  // Ensure student accounts always default to all sessions
  useEffect(() => {
    if (isStudent && dateRange.preset === 'today') {
      setDateRange({ startDate: '', endDate: '', preset: 'all' });
      setDateFilter('');
    }
  }, [isStudent]);
  const [slotFilter, setSlotFilter] = useState('All');
  const [instructorFilter, setInstructorFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Live clock tick to automatically transition expired sessions to 'Pending for Review' every 30s
  const [clockTick, setClockTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setClockTick(t => t + 1), 30000);
    return () => clearInterval(timer);
  }, []);

  // Schedule Session Popup Modal State
  const [showScheduleModal, setShowScheduleModal] = useState(() => {
    const isNewAction = searchParams.get('action') === 'new_session' || searchParams.get('action') === 'schedule' || searchParams.get('new_session') === 'true';
    return Boolean(canManageSessions && isNewAction);
  });
  const [scheduleModalInitialDate, setScheduleModalInitialDate] = useState(null);

  // Edit Session Wizard State (uses the same NewSession modal)
  const [editSessionData, setEditSessionData] = useState(null); // null | hubSession object

  useEffect(() => {
    const isNewSessionAction = searchParams.get('action') === 'new_session' || searchParams.get('action') === 'schedule' || searchParams.get('new_session') === 'true';
    if (isNewSessionAction) {
      if (canManageSessions) {
        setShowScheduleModal(true);
      } else {
        // Clear unauthorized query parameters from URL
        const newParams = new URLSearchParams(searchParams);
        newParams.delete('action');
        newParams.delete('new_session');
        setSearchParams(newParams, { replace: true });
      }
    }
  }, [searchParams, canManageSessions]);

  // Multi-Selection State for Bulk Actions
  const [selectedSessionIds, setSelectedSessionIds] = useState([]);

  // Collapsible Group Rows State
  const [expandedGroups, setExpandedGroups] = useState({});

  const toggleGroupExpand = (key) => {
    setExpandedGroups(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  // Group Video Modal State
  const [showGroupVideoModal, setShowGroupVideoModal] = useState(false);
  const [selectedGroupForVideo, setSelectedGroupForVideo] = useState(null);
  const [groupVideoInput, setGroupVideoInput] = useState('');
  const [selectedGroupFile, setSelectedGroupFile] = useState(null);
  const [isSavingGroupVideo, setIsSavingGroupVideo] = useState(false);
  const [groupVideoUploadProgress, setGroupVideoUploadProgress] = useState(0);
  // In-App Confirmation Modal & Toast Notification State (Replaces native browser confirm/alert)
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Delete',
    cancelText: 'Cancel',
    isDanger: true,
    onConfirm: null
  });

  const [toast, setToast] = useState(null); // { message: string, type: 'success' | 'error' | 'info' }

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast(null);
    }, 3800);
    return () => clearTimeout(timer);
  }, [toast]);

  // Real-time synchronization with Session Configuration changes via API / custom events
  const [configuredSlotsFromApi, setConfiguredSlotsFromApi] = useState([]);
  const [slotsConfigVersion, setSlotsConfigVersion] = useState(0);
  const [activeOperatingMonths, setActiveOperatingMonths] = useState(() => {
    try {
      const saved = localStorage.getItem('athnex_active_months');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  });

  useEffect(() => {
    const handleSync = (e) => {
      if (e?.detail && Array.isArray(e.detail)) {
        setConfiguredSlotsFromApi(e.detail);
      }
      setSlotsConfigVersion(v => v + 1);
    };
    const handleMonthsSync = (e) => {
      if (e?.detail && Array.isArray(e.detail)) {
        setActiveOperatingMonths(e.detail);
      }
    };
    window.addEventListener('session_slots_updated', handleSync);
    window.addEventListener('active_months_updated', handleMonthsSync);
    return () => {
      window.removeEventListener('session_slots_updated', handleSync);
      window.removeEventListener('active_months_updated', handleMonthsSync);
    };
  }, []);

  // Live fetch session slots from central PostgreSQL Database on mount (only once)
  useEffect(() => {
    let isCancelled = false;
    try {
      const rawUser = sessionStorage.getItem('user') || localStorage.getItem('user');
      const user = rawUser ? JSON.parse(rawUser) : null;
      const schoolId = user?.school_id || null;
      const rawSchool = user?.school || user?.school_name || '';
      const schoolName = typeof rawSchool === 'object' ? (rawSchool?.name || rawSchool?.school_name || '') : String(rawSchool);

      const queryParams = new URLSearchParams();
      if (schoolId) queryParams.set('school_id', schoolId);
      if (schoolName) queryParams.set('school_name', schoolName);

      fetch(`${API}/api/session-slots?${queryParams.toString()}`)
        .then(res => res.json())
        .then(data => {
          if (isCancelled) return;
          if (data && data.status === 'success') {
            if (Array.isArray(data.slots) && data.slots.length > 0) {
              setConfiguredSlotsFromApi(data.slots);
            }
            if (data.settings && Array.isArray(data.settings.activeMonths) && data.settings.activeMonths.length > 0) {
              setActiveOperatingMonths(data.settings.activeMonths);
              try {
                localStorage.setItem('athnex_active_months', JSON.stringify(data.settings.activeMonths));
              } catch (e) {}
            }
            setSlotsConfigVersion(v => v + 1);
          }
        })
        .catch(() => { });
    } catch (e) { }

    return () => { isCancelled = true; };
  }, []);

  // Coach Profile & Review Modal State
  const [selectedCoachForModal, setSelectedCoachForModal] = useState(null); // { id, name }
  const [multiCoachModalData, setMultiCoachModalData] = useState(null); // { names: [], instId, extra }

  const handleOpenCoachModal = (instName, instId, e) => {
    if (e) e.stopPropagation();
    if (!instName || instName === '—') return;
    setSelectedCoachForModal({
      id: instId || null,
      name: instName
    });
  };

  const renderCoachBadge = (instName, instId, extra = null) => {
    if (!instName || instName === '—' || instName.trim() === '') {
      return <span style={{ color: '#94A3B8', fontSize: '13px', fontStyle: 'italic' }}>—</span>;
    }
    const names = (typeof instName === 'string' ? instName : '')
      .split(/[,&]+|\band\b/i)
      .map(n => n.trim())
      .filter(Boolean);

    if (names.length > 1) {
      return (
        <div
          className="ses-multi-coach-wrapper"
          style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
          tabIndex={0}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMultiCoachModalData({
                names,
                instId,
                extra
              });
            }}
            title={`Assigned Coaches (${names.length}):\n• ${names.join('\n• ')}\n(Click to view profiles & reviews)`}
            style={{
              background: 'linear-gradient(135deg, #F0FDFA 0%, #E6FFFA 100%)',
              border: '1.5px solid #5EEAD4',
              borderRadius: '20px',
              padding: '3px 8px 3px 5px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              cursor: 'pointer',
              transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
              boxShadow: '0 1px 4px rgba(13, 148, 136, 0.12)',
              outline: 'none',
              maxWidth: '160px',
              boxSizing: 'border-box'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-1px)';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(13, 148, 136, 0.25)';
              e.currentTarget.style.borderColor = '#0D9488';
              e.currentTarget.style.background = '#CCFBF1';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'none';
              e.currentTarget.style.boxShadow = '0 1px 4px rgba(13, 148, 136, 0.12)';
              e.currentTarget.style.borderColor = '#5EEAD4';
              e.currentTarget.style.background = 'linear-gradient(135deg, #F0FDFA 0%, #E6FFFA 100%)';
            }}
          >
            {/* Stacked Overlapping Dual/Multi Avatars */}
            <div style={{ display: 'flex', alignItems: 'center', marginRight: '2px', flexShrink: 0 }}>
              {names.slice(0, 2).map((name, idx) => {
                const initial = name.charAt(0).toUpperCase();
                const bgGradients = [
                  'linear-gradient(135deg, #0D9488 0%, #0284C7 100%)',
                  'linear-gradient(135deg, #7C3AED 0%, #2563EB 100%)',
                  'linear-gradient(135deg, #D97706 0%, #EA580C 100%)',
                ];
                return (
                  <div
                    key={idx}
                    style={{
                      width: '20px',
                      height: '20px',
                      borderRadius: '50%',
                      background: bgGradients[idx % bgGradients.length],
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '10px',
                      fontWeight: 800,
                      flexShrink: 0,
                      marginLeft: idx > 0 ? '-7px' : '0px',
                      border: '1.5px solid #FFFFFF',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.18)',
                      zIndex: names.length - idx
                    }}
                    title={name}
                  >
                    {initial}
                  </div>
                );
              })}
            </div>

            {/* Primary Coach Name (compact, truncated so it never touches next column) */}
            <span style={{
              color: '#0F766E',
              fontWeight: 700,
              fontSize: '12.5px',
              letterSpacing: '-0.2px',
              maxWidth: '82px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}>
              {names[0]}
            </span>

            {/* +1 Badge */}
            <span style={{
              fontSize: '10.5px',
              background: 'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)',
              color: '#FFFFFF',
              padding: '1px 6px',
              borderRadius: '10px',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              letterSpacing: '0.2px',
              boxShadow: '0 1px 3px rgba(13, 148, 136, 0.28)',
              flexShrink: 0
            }}>
              +{names.length - 1}
            </span>
          </button>

          {/* Floating Hover/Touch Tooltip showing both/all coaches */}
          <div className="ses-multi-coach-tooltip">
            <div className="ses-mct-title">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#2DD4BF" strokeWidth="2.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
              <span>{names.length} Assigned Coaches</span>
            </div>
            <div className="ses-mct-list">
              {names.map((n, i) => (
                <div key={i} className="ses-mct-item">
                  <span className="ses-mct-num">{i + 1}.</span>
                  <span className="ses-mct-name">{n}</span>
                </div>
              ))}
            </div>
            <div className="ses-mct-sub">Click/Tap to view profiles & reviews</div>
          </div>
        </div>
      );
    }
    const initial = instName.charAt(0).toUpperCase();
    return (
      <button
        type="button"
        onClick={(e) => handleOpenCoachModal(instName, instId, e)}
        title={`Click to view coach ${instName}'s profile & submit a review`}
        style={{
          background: 'linear-gradient(135deg, #F0FDFA 0%, #E6FFFA 100%)',
          border: '1px solid #99F6E4',
          borderRadius: '20px',
          padding: '3px 9px 3px 5px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          cursor: 'pointer',
          transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
          boxShadow: '0 1px 3px rgba(13, 148, 136, 0.08)',
          outline: 'none',
          maxWidth: '165px',
          boxSizing: 'border-box'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'translateY(-1px)';
          e.currentTarget.style.boxShadow = '0 4px 12px rgba(13, 148, 136, 0.22)';
          e.currentTarget.style.borderColor = '#0D9488';
          e.currentTarget.style.background = '#CCFBF1';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'none';
          e.currentTarget.style.boxShadow = '0 1px 3px rgba(13, 148, 136, 0.08)';
          e.currentTarget.style.borderColor = '#99F6E4';
          e.currentTarget.style.background = 'linear-gradient(135deg, #F0FDFA 0%, #E6FFFA 100%)';
        }}
      >
        <div style={{
          width: '20px',
          height: '20px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #0D9488 0%, #0284C7 100%)',
          color: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '10.5px',
          fontWeight: 800,
          flexShrink: 0,
          boxShadow: '0 2px 4px rgba(13, 148, 136, 0.25)'
        }}>
          {initial}
        </div>
        <span style={{
          color: '#0F766E',
          fontWeight: 700,
          fontSize: '12.5px',
          letterSpacing: '-0.2px',
          maxWidth: '82px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap'
        }}>
          {instName}
        </span>
        <span style={{
          fontSize: '10px',
          background: '#0D9488',
          color: '#FFFFFF',
          padding: '1px 6px',
          borderRadius: '10px',
          fontWeight: 800,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '2px',
          letterSpacing: '0.2px',
          flexShrink: 0
        }}>
          ★ Coach
        </span>
      </button>
    );
  };

  const handleGroupFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedGroupFile(file);
    const blobUrl = URL.createObjectURL(file);
    setGroupVideoInput(blobUrl);
  };

  const uploadVideoWithProgress = (file, onProgress) => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API}/api/upload-video`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) {
          const pct = Math.min(99, Math.round((e.loaded / e.total) * 100));
          if (onProgress) onProgress(pct);
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const data = JSON.parse(xhr.responseText);
            if (onProgress) onProgress(100);
            resolve(data);
          } catch (err) {
            reject(err);
          }
        } else {
          reject(new Error(`Server error (${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error('Network error during upload'));
      const formData = new FormData();
      formData.append('file', file);
      xhr.send(formData);
    });
  };

  const handleSaveGroupVideo = async () => {
    if (isViewAdmin) {
      showToast('Video upload is restricted for View Admin', 'warning');
      return;
    }
    if (!selectedGroupForVideo) return;
    setIsSavingGroupVideo(true);
    setGroupVideoUploadProgress(1);

    try {
      let targetVideoUrl = groupVideoInput ? groupVideoInput.trim() : '';

      // If a local file was chosen, upload it to server with progress tracking!
      if (selectedGroupFile) {
        const uploadData = await uploadVideoWithProgress(selectedGroupFile, (pct) => {
          setGroupVideoUploadProgress(Math.max(1, pct));
        });
        targetVideoUrl = uploadData.video_url || uploadData.url;

        if (!targetVideoUrl || targetVideoUrl.startsWith('blob:')) {
          throw new Error('Server did not return a valid permanent video URL.');
        }
      }

      if (!targetVideoUrl || targetVideoUrl.startsWith('blob:')) {
        throw new Error('Cannot save temporary blob URL. Please select a valid video file to upload.');
      }

      const sessionIds = selectedGroupForVideo.sessions.map(s => s.id);

      // Update all sessions in group via API
      await Promise.all(
        sessionIds.map(id =>
          fetch(`${API}/api/sessions/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ video_url: targetVideoUrl })
          }).catch(err => console.error('Failed updating session video', id, err))
        )
      );

      // Update local state for all sessions in this group
      setSessions(prev =>
        prev.map(s => {
          if (sessionIds.includes(s.id)) {
            return { ...s, video_url: targetVideoUrl };
          }
          return s;
        })
      );

      setShowGroupVideoModal(false);
      setSelectedGroupForVideo(null);
      setSelectedGroupFile(null);
      setGroupVideoInput('');
      showToast('✓ Video uploaded and attached successfully!', 'success');
    } catch (err) {
      console.error('Error saving group video:', err);
      showToast('Error uploading video: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setIsSavingGroupVideo(false);
      setGroupVideoUploadProgress(0);
    }
  };

  // Helper to parse multiple video URLs from session
  const parseSessionVideos = (videoUrlData, fallbackUrl = '') => {
    if (!videoUrlData && !fallbackUrl) return [];
    const raw = videoUrlData || fallbackUrl;
    if (Array.isArray(raw)) {
      return raw.map((v, i) => typeof v === 'string' ? { id: `vid-${i + 1}`, url: v, title: `Wave Clip ${i + 1}` } : { id: v.id || `vid-${i + 1}`, url: v.url, title: v.title || `Wave Clip ${i + 1}` });
    }
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            return parsed.map((v, i) => typeof v === 'string' ? { id: `vid-${i + 1}`, url: v, title: `Wave Clip ${i + 1}` } : { id: v.id || `vid-${i + 1}`, url: v.url, title: v.title || `Wave Clip ${i + 1}` });
          }
        } catch (e) { }
      }
      if (trimmed.includes('|||')) {
        return trimmed.split('|||').filter(Boolean).map((u, i) => ({ id: `vid-${i + 1}`, url: u.trim(), title: `Wave Clip ${i + 1}` }));
      }
      if (trimmed) {
        return [{ id: 'vid-1', url: trimmed, title: 'Wave Clip 1' }];
      }
    }
    return [];
  };

  // Helper to parse multiple image URLs from session
  const parseSessionImages = (imageUrlData, fallbackUrl = '') => {
    if (!imageUrlData && !fallbackUrl) return [];
    const raw = imageUrlData || fallbackUrl;
    if (Array.isArray(raw)) {
      return raw.map((v, i) => typeof v === 'string' ? { id: `img-${i + 1}`, url: v, title: `Photo ${i + 1}` } : { id: v.id || `img-${i + 1}`, url: v.url, title: v.title || `Photo ${i + 1}` });
    }
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            return parsed.map((v, i) => typeof v === 'string' ? { id: `img-${i + 1}`, url: v, title: `Photo ${i + 1}` } : { id: v.id || `img-${i + 1}`, url: v.url, title: v.title || `Photo ${i + 1}` });
          }
        } catch (e) { }
      }
      if (trimmed.includes('|||')) {
        return trimmed.split('|||').filter(Boolean).map((u, i) => ({ id: `img-${i + 1}`, url: u.trim(), title: `Photo ${i + 1}` }));
      }
      if (trimmed) {
        return [{ id: 'img-1', url: trimmed, title: 'Photo 1' }];
      }
    }
    return [];
  };

  // Helper to parse structured coach feedback from session notes string
  const parseCoachNotes = (raw) => {
    if (!raw || typeof raw !== 'string') {
      return { waveCount: '', score: '', whatDidWell: '', whatDidWellScore: '', whatToImprove: '', whatToImproveScore: '' };
    }

    let waveCount = '';
    const waveMatch = raw.match(/Wave Count:\s*(\d+)/i);
    if (waveMatch) waveCount = waveMatch[1];

    let score = '';
    const scoreMatch = raw.match(/(?:Coach (?:Rating|Score)|Technique Score|Score):\s*(\d+)/i) || raw.match(/\[\s*(\d+)\s*(?:out of|\/)\s*100\s*\]/i);
    if (scoreMatch) {
      const parsedSc = parseInt(scoreMatch[1], 10);
      if (!isNaN(parsedSc)) {
        score = String(parsedSc > 10 ? Math.min(10, Math.max(1, Math.round(parsedSc / 10))) : Math.min(10, Math.max(1, parsedSc)));
      }
    }

    let whatDidWell = '';
    let whatDidWellScore = '';
    const wellBlockMatch = raw.match(/What You did Well:\s*\n?([\s\S]*?)(?=(?:What to Improve:|$))/i);
    if (wellBlockMatch) {
      const block = wellBlockMatch[1];
      const wellSm = block.match(/(?:\[|\()\s*(\d+(?:\.\d+)?)\s*(?:out of|\/)\s*10\s*(?:\]|\))/i);
      if (wellSm) whatDidWellScore = wellSm[1];
      whatDidWell = block
        .replace(/\[\s*\d+(?:\.\d+)?\s*(?:out of|\/)\s*10\s*\]\.?/gi, '')
        .replace(/\(\s*\d+(?:\.\d+)?\s*(?:out of|\/)\s*10\s*\)\.?/gi, '')
        .replace(/^-\s*/gm, '')
        .trim();
    }

    let whatToImprove = '';
    let whatToImproveScore = '';
    const impBlockMatch = raw.match(/What to Improve:\s*\n?([\s\S]*?)$/i);
    if (impBlockMatch) {
      const block = impBlockMatch[1];
      const impSm = block.match(/(?:\[|\()\s*(\d+(?:\.\d+)?)\s*(?:out of|\/)\s*10\s*(?:\]|\))/i);
      if (impSm) whatToImproveScore = impSm[1];
      whatToImprove = block
        .replace(/\[\s*\d+(?:\.\d+)?\s*(?:out of|\/)\s*10\s*\]\.?/gi, '')
        .replace(/\(\s*\d+(?:\.\d+)?\s*(?:out of|\/)\s*10\s*\)\.?/gi, '')
        .replace(/^-\s*/gm, '')
        .trim();
    }

    // Derive score dynamically from points in notes if not explicit
    if (!score) {
      const pts = [];
      if (whatDidWellScore !== '') pts.push(parseFloat(whatDidWellScore));
      if (whatToImproveScore !== '') pts.push(parseFloat(whatToImproveScore));
      if (pts.length > 0) {
        const avg = pts.reduce((a, b) => a + b, 0) / pts.length;
        score = String(Math.min(10, Math.max(1, Math.round(avg))));
      } else {
        const any10 = [...raw.matchAll(/(?:\[|\()?\s*(\d+(?:\.\d+)?)\s*(?:out of|\/)\s*10\s*(?:\]|\))?/gi)];
        if (any10.length > 0) {
          const rawPts = any10.map(m => parseFloat(m[1])).filter(v => !isNaN(v) && v >= 0 && v <= 10);
          if (rawPts.length > 0) {
            score = String(Math.min(10, Math.max(1, Math.round(rawPts.reduce((a, b) => a + b, 0) / rawPts.length))));
          }
        }
      }
    }

    return { waveCount, score, whatDidWell, whatDidWellScore, whatToImprove, whatToImproveScore };
  };

  const formatCoachNotes = (wc, score, well, imp) => {
    const parts = [];
    if (wc !== '' && wc !== null && wc !== undefined) {
      parts.push(`Wave Count: ${wc}`);
    }
    if (score !== '' && score !== null && score !== undefined) {
      parts.push(`Coach Rating: ${score}/10`);
    }
    if (well) {
      parts.push(`What You did Well:\n - ${well}`);
    }
    if (imp) {
      parts.push(`What to Improve:\n - ${imp}`);
    }
    return parts.join('\n\n');
  };

  // Detailed Session & Group Media Hub State
  const [selectedHubSession, setSelectedHubSession] = useState(null);
  const [hubActiveTab, setHubActiveTab] = useState('overview'); // 'overview' | 'video' | 'photos' | 'notes'
  const [hubVideos, setHubVideos] = useState([]); // Array of { id, url, title, uploadedAt }
  const [hubActiveVideoId, setHubActiveVideoId] = useState(null);
  const [hubNewVideoUrl, setHubNewVideoUrl] = useState('');
  const [hubImages, setHubImages] = useState([]); // Array of { id, url, title, uploadedAt }
  const [hubActiveImageId, setHubActiveImageId] = useState(null);
  const [hubImageUrl, setHubImageUrl] = useState('');
  const [hubNotes, setHubNotes] = useState('');
  const [hubWaveCount, setHubWaveCount] = useState('');
  const [hubScore, setHubScore] = useState('');
  const [hubWhatDidWell, setHubWhatDidWell] = useState('');
  const [hubWhatDidWellScore, setHubWhatDidWellScore] = useState('');
  const [hubWhatToImprove, setHubWhatToImprove] = useState('');
  const [hubWhatToImproveScore, setHubWhatToImproveScore] = useState('');
  const [hubSelectedStudentId, setHubSelectedStudentId] = useState(null);
  const [hubStudentNotesMap, setHubStudentNotesMap] = useState({});
  const [hubStudentLevelMap, setHubStudentLevelMap] = useState({});
  const [hubStatus, setHubStatus] = useState('Upcoming');
  const [hubIsUploadingVideo, setHubIsUploadingVideo] = useState(false);
  const [hubVideoUploadProgress, setHubVideoUploadProgress] = useState(0);
  const [hubVideoUploadStatus, setHubVideoUploadStatus] = useState('');
  const [hubIsUploadingImage, setHubIsUploadingImage] = useState(false);
  const [hubIsSaving, setHubIsSaving] = useState(false);
  const [hubSaveSuccess, setHubSaveSuccess] = useState(false);
  const [hubHasChanges, setHubHasChanges] = useState(false);
  const [hubZoomImage, setHubZoomImage] = useState(null);
  // Track which session IDs have been saved (persists across open/close within same page session)
  const [savedSessionIds, setSavedSessionIds] = useState(new Set());
  const hubVideoFileRef = useRef(null);
  const hubImageFileRef = useRef(null);

  const openSessionHub = (data, initialTab = 'overview') => {
    setSelectedHubSession(data);
    setHubActiveTab(initialTab);
    const videoSource = data.isGroup
      ? (data.video_urls || data.video_url || (data.sessions && data.sessions.find(s => s.video_url)?.video_url) || '')
      : (data.video_urls || data.video_url || '');
    const parsedVideos = parseSessionVideos(videoSource);
    setHubVideos(parsedVideos);
    setHubActiveVideoId(parsedVideos.length > 0 ? parsedVideos[0].id : null);
    setHubNewVideoUrl('');

    const imageSource = data.isGroup
      ? (data.image_urls || data.image_url || (data.sessions && data.sessions.find(s => s.image_url)?.image_url) || '')
      : (data.image_urls || data.image_url || '');
    const parsedImages = parseSessionImages(imageSource);
    setHubImages(parsedImages);
    setHubActiveImageId(parsedImages.length > 0 ? parsedImages[0].id : null);
    setHubImageUrl(parsedImages[0]?.url || data.image_url || '');

    const initialNotes = data.notes || '';
    setHubNotes(initialNotes);

    const sessionList = (data.sessions && data.sessions.length > 0) ? data.sessions : [data];
    const notesMap = {};
    const levelMap = {};
    sessionList.forEach(s => {
      const p = parseCoachNotes(s.notes || '');
      notesMap[s.id] = {
        waveCount: p.waveCount || '',
        score: p.score || (s.score ? String(s.score) : ''),
        whatDidWell: p.whatDidWell || '',
        whatDidWellScore: p.whatDidWellScore || '',
        whatToImprove: p.whatToImprove || '',
        whatToImproveScore: p.whatToImproveScore || ''
      };
      const prevGuestOcc = sessionList.slice(0, sessionList.indexOf(s)).filter(ps =>
        Boolean(ps.is_guest || (ps.guest_name && ps.guest_name.trim())) &&
        ((s.student_id != null && ps.student_id != null && String(ps.student_id) === String(s.student_id)) ||
          ((ps.student || '').trim().toLowerCase() === (s.student || '').trim().toLowerCase()))
      ).length;
      const resInfo = resolveStudentAndGuestDisplay(s, allStudentsList, prevGuestOcc);
      levelMap[s.id] = resInfo.level || 'Beginner';
    });
    setHubStudentNotesMap(notesMap);
    setHubStudentLevelMap(levelMap);

    let initialStudentId = sessionList[0]?.id || data.id;
    if (isStudent) {
      const effUser = currentUser || (() => {
        try { return JSON.parse(sessionStorage.getItem('user') || localStorage.getItem('user') || '{}'); } catch (e) { return {}; }
      })();
      const effId = effUser.student_id || effUser.id;
      const effName = (effUser.name || effUser.student_name || '').toLowerCase().trim();
      const matched = sessionList.find(s =>
        (effId && (s.student_id === effId || s.id === effId)) ||
        (effName && s.student && s.student.toLowerCase().trim() === effName)
      );
      if (matched) initialStudentId = matched.id;
    }
    setHubSelectedStudentId(initialStudentId);

    const activeObj = notesMap[initialStudentId] || parseCoachNotes(initialNotes);
    setHubWaveCount(activeObj.waveCount || '');
    setHubScore(activeObj.score || '');
    setHubWhatDidWell(activeObj.whatDidWell || '');
    setHubWhatDidWellScore(activeObj.whatDidWellScore || '');
    setHubWhatToImprove(activeObj.whatToImprove || '');
    setHubWhatToImproveScore(activeObj.whatToImproveScore || '');

    const resolvedStatus = (data.status || '').toLowerCase().trim() === 'completed'
      ? 'Completed'
      : formatSessionStatus(data);
    setHubStatus(resolvedStatus);
    setHubHasChanges(false);
    // If this session was already saved in this session, show saved state; else clear
    const sessionKey = data.id || (data.sessions && data.sessions.map(s => s.id).join('-'));
    const alreadySaved = savedSessionIds.has(sessionKey);
    setHubSaveSuccess(alreadySaved);
  };

  // Deep-link to a specific session and tab from URL query params (e.g. ?openSession=123&tab=notes)
  const lastOpenedSessionParamRef = useRef(null);

  const closeSessionHub = () => {
    setSelectedHubSession(null);
    setHubZoomImage(null);
    lastOpenedSessionParamRef.current = null;
    if (searchParams.get('openSession') || searchParams.get('sessionId') || searchParams.get('tab')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('openSession');
      nextParams.delete('sessionId');
      nextParams.delete('tab');
      setSearchParams(nextParams, { replace: true });
    }
  };

  useEffect(() => {
    const targetSessionId = searchParams.get('sessionId') || searchParams.get('openSession');
    const targetTab = searchParams.get('tab') || 'notes';
    if (targetSessionId && sessions.length > 0) {
      const paramKey = `${targetSessionId}-${targetTab}`;
      if (lastOpenedSessionParamRef.current !== paramKey) {
        const found = sessions.find(s => String(s.id) === String(targetSessionId));
        if (found) {
          lastOpenedSessionParamRef.current = paramKey;
          openSessionHub(found, targetTab);
        }
      }
    }
  }, [searchParams, sessions]);

  const handleHubVideoUpload = async (files) => {
    if (isViewAdmin) {
      showToast('Video upload is restricted for View Admin', 'warning');
      return;
    }
    if (!files || files.length === 0) return;
    const fileList = Array.from(files);
    setHubIsUploadingVideo(true);
    setHubVideoUploadProgress(1);
    setHubVideoUploadStatus('Preparing upload...');

    try {
      const newUploadedVideos = [];
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        const fileSizeMb = (file.size / (1024 * 1024)).toFixed(1);
        let uploadedUrl = '';

        try {
          const data = await uploadVideoWithProgress(file, (pct) => {
            const overallPct = fileList.length === 1
              ? pct
              : Math.round(((i + (pct / 100)) / fileList.length) * 100);
            setHubVideoUploadProgress(Math.max(1, overallPct));
            if (fileList.length > 1) {
              setHubVideoUploadStatus(`Uploading file ${i + 1} of ${fileList.length} (${pct}% • ${fileSizeMb} MB)...`);
            } else {
              setHubVideoUploadStatus(`Uploading ${file.name} (${pct}% of ${fileSizeMb} MB)...`);
            }
          });
          uploadedUrl = data.video_url || data.url || '';
        } catch (e) {
          console.error('Upload network error:', e);
          showToast(`Network error uploading ${file.name}.`, 'error');
          continue;
        }

        if (!uploadedUrl || uploadedUrl.startsWith('blob:')) {
          showToast(`Server did not return a valid URL for ${file.name}.`, 'error');
          continue;
        }

        const clipNum = hubVideos.length + i + 1;
        newUploadedVideos.push({
          id: `vid-${Date.now()}-${i}-${Math.random().toString(36).substr(2, 4)}`,
          url: uploadedUrl,
          title: file.name ? file.name.replace(/\.[^/.]+$/, "") : `Wave Clip ${clipNum}`,
          uploadedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        });
      }

      const combined = [...hubVideos, ...newUploadedVideos];
      setHubVideos(combined);
      if (!hubActiveVideoId && combined.length > 0) {
        setHubActiveVideoId(combined[0].id);
      }

      // AUTO-SAVE to backend and session state immediately upon upload!
      const validVideos = combined.filter(v => v.url && !v.url.startsWith('blob:'));
      const serializedVideoUrl = validVideos.length === 1
        ? validVideos[0].url
        : (validVideos.length > 1 ? JSON.stringify(validVideos) : '');
      const primaryVideoUrl = validVideos[0]?.url || '';

      if (selectedHubSession) {
        const sessionList = (selectedHubSession.isGroup && selectedHubSession.sessions)
          ? selectedHubSession.sessions
          : [selectedHubSession];

        await Promise.all(
          sessionList.map(s =>
            fetch(`${API}/api/sessions/${s.id}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ video_url: serializedVideoUrl || primaryVideoUrl }),
            }).catch(err => console.error('Failed auto-saving session video', s.id, err))
          )
        );

        // Update local sessions state
        const targetSessionIds = sessionList.map(s => s.id);
        setSessions(prev =>
          prev.map(s => {
            if (targetSessionIds.includes(s.id)) {
              return {
                ...s,
                video_url: serializedVideoUrl || primaryVideoUrl,
                video_urls: combined,
              };
            }
            return s;
          })
        );

        // Update selectedHubSession
        setSelectedHubSession(prev => {
          if (!prev) return prev;
          const updatedSessions = prev.sessions
            ? prev.sessions.map(s => ({ ...s, video_url: serializedVideoUrl || primaryVideoUrl }))
            : prev.sessions;
          return {
            ...prev,
            sessions: updatedSessions,
            video_url: serializedVideoUrl || primaryVideoUrl,
            video_urls: combined,
          };
        });
      }

      setHubHasChanges(false);
      setHubSaveSuccess(true);
      showToast('✓ Video uploaded and auto-saved successfully!', 'success');
    } catch (err) {
      console.error('Video upload error:', err);
    } finally {
      setHubIsUploadingVideo(false);
      setHubVideoUploadProgress(0);
      setHubVideoUploadStatus('');
      if (hubVideoFileRef.current) hubVideoFileRef.current.value = '';
    }
  };

  const handleDeleteHubVideo = (vidId) => {
    if (isViewAdmin) {
      showToast('Deleting videos is restricted for View Admin', 'warning');
      return;
    }
    const remaining = hubVideos.filter(v => v.id !== vidId);
    setHubVideos(remaining);
    if (hubActiveVideoId === vidId) {
      setHubActiveVideoId(remaining.length > 0 ? remaining[0].id : null);
    }
    setHubHasChanges(true);
    setHubSaveSuccess(false);
  };

  const handleHubImageUpload = async (files) => {
    if (isViewAdmin) {
      showToast('Photo upload is restricted for View Admin', 'warning');
      return;
    }
    if (!files || files.length === 0) return;
    const fileList = Array.from(files);
    setHubIsUploadingImage(true);
    try {
      const newUploadedImages = [];
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        const formData = new FormData();
        formData.append('file', file);
        let uploadedUrl = '';
        try {
          const res = await fetch(`${API}/api/upload-image`, {
            method: 'POST',
            body: formData,
          });
          if (res.ok) {
            const data = await res.json();
            uploadedUrl = data.image_url || data.url || URL.createObjectURL(file);
          } else {
            uploadedUrl = URL.createObjectURL(file);
          }
        } catch (e) {
          uploadedUrl = URL.createObjectURL(file);
        }

        const photoNum = hubImages.length + i + 1;
        newUploadedImages.push({
          id: `img-${Date.now()}-${i}-${Math.random().toString(36).substr(2, 4)}`,
          url: uploadedUrl,
          title: file.name ? file.name.replace(/\.[^/.]+$/, "") : `Photo ${photoNum}`,
          uploadedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        });
      }

      const combined = [...hubImages, ...newUploadedImages];
      setHubImages(combined);
      if (!hubActiveImageId && combined.length > 0) {
        setHubActiveImageId(combined[0].id);
      }
      setHubImageUrl(combined[0]?.url || '');
      setHubHasChanges(true);
      setHubSaveSuccess(false);
    } catch (err) {
      console.error('Image upload error:', err);
    } finally {
      setHubIsUploadingImage(false);
      if (hubImageFileRef.current) hubImageFileRef.current.value = '';
    }
  };

  const handleDeleteHubImage = (imgId) => {
    if (isViewAdmin) {
      showToast('Deleting photos is restricted for View Admin', 'warning');
      return;
    }
    const remaining = hubImages.filter(img => img.id !== imgId);
    setHubImages(remaining);
    if (hubActiveImageId === imgId) {
      setHubActiveImageId(remaining.length > 0 ? remaining[0].id : null);
    }
    setHubImageUrl(remaining.length > 0 ? remaining[0].url : '');
    setHubHasChanges(true);
    setHubSaveSuccess(false);
  };

  const handleHubStatusChange = async (newVal) => {
    if (isViewAdmin) {
      showToast('Status changes are restricted for View Admin (Read-Only Mode)', 'warning');
      return;
    }
    if (!selectedHubSession) return;
    const isGroupSession = Boolean(selectedHubSession.isGroup);
    const sessionIds = (isGroupSession && selectedHubSession.sessions)
      ? selectedHubSession.sessions.map(s => s.id)
      : [selectedHubSession.id];

    const targetStatus = newVal === 'Completed' ? 'Completed' : 'Upcoming';
    setHubStatus(newVal);

    try {
      await Promise.all(
        sessionIds.map(id =>
          fetch(`${API}/api/sessions/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: targetStatus })
          })
        )
      );

      // Update parent sessions list
      setSessions(prev =>
        prev.map(s => {
          if (sessionIds.includes(s.id)) {
            return { ...s, status: targetStatus };
          }
          return s;
        })
      );

      // Update selectedHubSession
      setSelectedHubSession(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          status: targetStatus,
          sessions: prev.sessions ? prev.sessions.map(s => ({ ...s, status: targetStatus })) : prev.sessions
        };
      });

      if (newVal === 'Completed') {
        showToast('✓ Session marked as Completed!', 'success');
      } else {
        showToast('Session status reverted to automatic mode.', 'info');
      }
    } catch (err) {
      console.error('Error saving session status:', err);
      showToast('Failed to update status: ' + err.message, 'error');
    }
  };

  const handleSelectHubStudent = (newStudentId) => {
    // 1. Persist current student's form inputs to map (only if not view admin)
    const currId = hubSelectedStudentId;
    let nextMap = { ...hubStudentNotesMap };
    if (currId && !isViewAdmin) {
      nextMap[currId] = {
        waveCount: hubWaveCount,
        score: hubScore,
        whatDidWell: hubWhatDidWell,
        whatDidWellScore: hubWhatDidWellScore,
        whatToImprove: hubWhatToImprove,
        whatToImproveScore: hubWhatToImproveScore
      };
      setHubStudentNotesMap(nextMap);
    }

    // 2. Switch to new student
    setHubSelectedStudentId(newStudentId);
    const targetObj = nextMap[newStudentId] || {
      waveCount: '',
      score: '',
      whatDidWell: '',
      whatDidWellScore: '',
      whatToImprove: '',
      whatToImproveScore: ''
    };
    setHubWaveCount(targetObj.waveCount || '');
    setHubScore(targetObj.score || '');
    setHubWhatDidWell(targetObj.whatDidWell || '');
    setHubWhatDidWellScore(targetObj.whatDidWellScore || '');
    setHubWhatToImprove(targetObj.whatToImprove || '');
    setHubWhatToImproveScore(targetObj.whatToImproveScore || '');

    const formatted = formatCoachNotes(
      targetObj.waveCount,
      targetObj.score,
      targetObj.whatDidWell,
      targetObj.whatToImprove
    );
    setHubNotes(formatted);
  };

  const handleUpdateNotesField = (updates) => {
    if (isViewAdmin) return;
    const nextWc = updates.waveCount !== undefined ? updates.waveCount : hubWaveCount;
    const nextScore = updates.score !== undefined ? updates.score : hubScore;
    const nextWell = updates.whatDidWell !== undefined ? updates.whatDidWell : hubWhatDidWell;
    const nextWellScore = updates.whatDidWellScore !== undefined ? updates.whatDidWellScore : hubWhatDidWellScore;
    const nextImp = updates.whatToImprove !== undefined ? updates.whatToImprove : hubWhatToImprove;
    const nextImpScore = updates.whatToImproveScore !== undefined ? updates.whatToImproveScore : hubWhatToImproveScore;

    if (updates.waveCount !== undefined) setHubWaveCount(updates.waveCount);
    if (updates.score !== undefined) setHubScore(updates.score);
    if (updates.whatDidWell !== undefined) setHubWhatDidWell(updates.whatDidWell);
    if (updates.whatDidWellScore !== undefined) setHubWhatDidWellScore(updates.whatDidWellScore);
    if (updates.whatToImprove !== undefined) setHubWhatToImprove(updates.whatToImprove);
    if (updates.whatToImproveScore !== undefined) setHubWhatToImproveScore(updates.whatToImproveScore);

    const formatted = formatCoachNotes(nextWc, nextScore, nextWell, nextImp);
    setHubNotes(formatted);

    // Keep map in sync for current student
    if (hubSelectedStudentId) {
      setHubStudentNotesMap(prev => ({
        ...prev,
        [hubSelectedStudentId]: {
          waveCount: nextWc,
          score: nextScore,
          whatDidWell: nextWell,
          whatDidWellScore: nextWellScore,
          whatToImprove: nextImp,
          whatToImproveScore: nextImpScore
        }
      }));
    }

    setHubHasChanges(true);
    setHubSaveSuccess(false);
  };

  const getActiveStudentLevel = (sessionId) => {
    return hubStudentLevelMap[sessionId] || 'Beginner';
  };

  const handleSetStudentLevel = (sessionId, newLevel) => {
    if (isViewAdmin) return;
    setHubStudentLevelMap(prev => ({
      ...prev,
      [sessionId]: newLevel
    }));
    setHubHasChanges(true);
    setHubSaveSuccess(false);
  };

  const handleUpgradeStudentLevel = (sessionId) => {
    if (isViewAdmin) return;
    const currentLvl = getActiveStudentLevel(sessionId);
    const norm = normalizeBadgeLevel(currentLvl);
    const currentIdx = BADGE_LEVELS.findIndex(b => b.label.toLowerCase() === norm.toLowerCase());
    if (currentIdx !== -1 && currentIdx < BADGE_LEVELS.length - 1) {
      const nextLevel = BADGE_LEVELS[currentIdx + 1].label;
      handleSetStudentLevel(sessionId, nextLevel);
    } else if (currentIdx === -1) {
      handleSetStudentLevel(sessionId, 'Advance Beginner');
    }
  };

  const handleDowngradeStudentLevel = (sessionId) => {
    if (isViewAdmin) return;
    const currentLvl = getActiveStudentLevel(sessionId);
    const norm = normalizeBadgeLevel(currentLvl);
    const currentIdx = BADGE_LEVELS.findIndex(b => b.label.toLowerCase() === norm.toLowerCase());
    if (currentIdx > 0) {
      const prevLevel = BADGE_LEVELS[currentIdx - 1].label;
      handleSetStudentLevel(sessionId, prevLevel);
    }
  };

  const handleSaveHubChanges = async () => {
    if (isViewAdmin) {
      showToast('Saving changes is restricted for View Admin (Read-Only Mode)', 'warning');
      return;
    }
    if (!selectedHubSession) return;
    setHubIsSaving(true);
    try {
      const isGroupSession = Boolean(selectedHubSession.isGroup);
      const sessionList = (isGroupSession && selectedHubSession.sessions)
        ? selectedHubSession.sessions
        : [selectedHubSession];

      const validVideos = hubVideos.filter(v => v.url && !v.url.startsWith('blob:'));
      const serializedVideoUrl = validVideos.length === 1
        ? validVideos[0].url
        : (validVideos.length > 1 ? JSON.stringify(validVideos) : '');
      const primaryVideoUrl = validVideos[0]?.url || '';

      const validImages = hubImages.filter(img => img.url && !img.url.startsWith('blob:'));
      const serializedImageUrl = validImages.length === 1
        ? validImages[0].url
        : (validImages.length > 1 ? JSON.stringify(validImages.map(img => img.url)) : ((hubImageUrl && !hubImageUrl.startsWith('blob:')) ? hubImageUrl : ''));
      const primaryImageUrl = validImages[0]?.url || ((hubImageUrl && !hubImageUrl.startsWith('blob:')) ? hubImageUrl : '');

      // Ensure current active student's notes are saved into latest map
      const currentMap = {
        ...hubStudentNotesMap,
        ...(hubSelectedStudentId ? {
          [hubSelectedStudentId]: {
            waveCount: hubWaveCount,
            score: hubScore,
            whatDidWell: hubWhatDidWell,
            whatDidWellScore: hubWhatDidWellScore,
            whatToImprove: hubWhatToImprove,
            whatToImproveScore: hubWhatToImproveScore
          }
        } : {})
      };

      // Check if all athletes in this session/group have been evaluated -> auto-complete status on save
      const allEvaluated = sessionList.length > 0 && sessionList.every(s => {
        const obj = currentMap[s.id];
        return Boolean(obj && (obj.score || obj.waveCount || obj.whatDidWell || obj.whatToImprove));
      });
      const effectiveStatus = allEvaluated ? 'Completed' : hubStatus;
      if (allEvaluated && hubStatus !== 'Completed') {
        setHubStatus('Completed');
      }

      await Promise.all(
        sessionList.map(async s => {
          const sObj = currentMap[s.id];
          const sNotesFormatted = sObj
            ? formatCoachNotes(
              sObj.waveCount,
              sObj.score,
              sObj.whatDidWell,
              sObj.whatToImprove
            )
            : (s.notes || '');

          const newLevel = hubStudentLevelMap[s.id] || s.level || s.type || 'Beginner';

          const payload = {
            status: effectiveStatus,
            notes: sNotesFormatted,
            video_url: serializedVideoUrl || primaryVideoUrl,
            image_url: serializedImageUrl || primaryImageUrl,
            level: newLevel,
            type: newLevel,
          };

          const sessionReq = fetch(`${API}/api/sessions/${s.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).catch(err => console.error('Failed updating session', s.id, err));

          const isGuestSess = Boolean(s.is_guest || (s.guest_name && s.guest_name.trim()));
          const studentReq = (!isGuestSess && s.student_id) ? fetch(`${API}/api/students/${s.student_id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ level: newLevel }),
          }).catch(err => console.error('Failed updating student level', s.student_id, err)) : Promise.resolve();

          return Promise.all([sessionReq, studentReq]);
        })
      );

      // Update local sessions state
      setSessions(prev =>
        prev.map(s => {
          const sObj = currentMap[s.id];
          const newLevel = hubStudentLevelMap[s.id];
          if (sObj || newLevel) {
            const sNotesFormatted = sObj
              ? formatCoachNotes(
                sObj.waveCount,
                sObj.score,
                sObj.whatDidWell,
                sObj.whatToImprove
              )
              : s.notes;
            return {
              ...s,
              status: effectiveStatus,
              notes: sNotesFormatted,
              video_url: serializedVideoUrl || primaryVideoUrl,
              video_urls: hubVideos,
              image_url: serializedImageUrl || primaryImageUrl,
              image_urls: hubImages,
              level: newLevel || s.level,
              type: newLevel || s.type,
            };
          }
          return s;
        })
      );

      // Update allStudentsList state (skip guests so parent student's level is never overwritten)
      setAllStudentsList(prev =>
        prev.map(st => {
          const matchedSession = sessionList.find(s => !s.is_guest && !(s.guest_name && s.guest_name.trim()) && s.student_id === st.id);
          if (matchedSession && hubStudentLevelMap[matchedSession.id]) {
            return { ...st, level: hubStudentLevelMap[matchedSession.id] };
          }
          return st;
        })
      );

      // Update selectedHubSession
      setSelectedHubSession(prev => {
        if (!prev) return prev;
        const updatedSessions = prev.sessions
          ? prev.sessions.map(s => {
            const sObj = currentMap[s.id];
            const newLevel = hubStudentLevelMap[s.id];
            const sNotesFormatted = sObj
              ? formatCoachNotes(
                sObj.waveCount,
                sObj.score,
                sObj.whatDidWell,
                sObj.whatToImprove
              )
              : s.notes;
            return {
              ...s,
              notes: sNotesFormatted,
              status: effectiveStatus,
              level: newLevel || s.level,
              type: newLevel || s.type,
            };
          })
          : prev.sessions;

        return {
          ...prev,
          status: hubStatus,
          sessions: updatedSessions,
          level: hubStudentLevelMap[prev.id] || prev.level,
          type: hubStudentLevelMap[prev.id] || prev.type,
          video_url: serializedVideoUrl || primaryVideoUrl,
          video_urls: hubVideos,
          image_url: serializedImageUrl || primaryImageUrl,
          image_urls: hubImages,
        };
      });

      setHubSaveSuccess(true);
      setHubHasChanges(false);
      // Remember this session as saved so reopening it still shows saved state
      const sessionKey = selectedHubSession.id || (selectedHubSession.sessions && selectedHubSession.sessions.map(s => s.id).join('-'));
      setSavedSessionIds(prev => new Set([...prev, sessionKey]));
      setTimeout(() => setHubSaveSuccess(false), 4000);
    } catch (err) {
      console.error('Error saving session updates:', err);
    } finally {
      setHubIsSaving(false);
    }
  };

  // Delete Handlers with In-App Confirmation
  const handleDeleteSingleSession = (sessionId, studentName) => {
    setConfirmModal({
      isOpen: true,
      title: 'Delete Session',
      message: `Are you sure you want to delete the session for ${studentName || 'this student'}?`,
      confirmText: 'Delete Session',
      cancelText: 'Cancel',
      isDanger: true,
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch(`${API}/api/sessions/${sessionId}`, { method: 'DELETE' });
          if (!res.ok) throw new Error('Failed to delete session');
          setSessions(prev => prev.filter(s => s.id !== sessionId));
          showToast('Session deleted successfully', 'success');
        } catch (err) {
          console.error('Delete session error:', err);
          showToast('Failed to delete session: ' + err.message, 'error');
        }
      }
    });
  };

  const handleDeleteGroupSessions = (groupObj) => {
    const count = groupObj.sessions?.length || 0;
    setConfirmModal({
      isOpen: true,
      title: `Delete ${groupObj.groupName || 'Group'}`,
      message: `Are you sure you want to delete all ${count} sessions in "${groupObj.groupName}" on ${groupObj.date}?`,
      confirmText: 'Delete All Sessions',
      cancelText: 'Cancel',
      isDanger: true,
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        try {
          await Promise.all(
            groupObj.sessions.map(s => fetch(`${API}/api/sessions/${s.id}`, { method: 'DELETE' }))
          );
          const sessionIdsToDelete = new Set(groupObj.sessions.map(s => s.id));
          setSessions(prev => prev.filter(s => !sessionIdsToDelete.has(s.id)));
          showToast(`Deleted all sessions in ${groupObj.groupName}`, 'success');
        } catch (err) {
          console.error('Delete group sessions error:', err);
          showToast('Failed to delete group sessions: ' + err.message, 'error');
        }
      }
    });
  };

  // Open Edit Session — launches the full Schedule Session wizard pre-filled with existing data
  const handleOpenEditSession = (hubSession) => {
    setSelectedHubSession(null);
    setEditSessionData(hubSession);
  };

  // Calendar Modal State
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [currentDate, setCurrentDate] = useState(() => new Date()); // Default to current active month
  const [selectedCalendarDate, setSelectedCalendarDate] = useState('');
  const [selectedSessionDetail, setSelectedSessionDetail] = useState(null);
  const [selectedDayDetailsModal, setSelectedDayDetailsModal] = useState(null);
  const [dayModalStudentSearch, setDayModalStudentSearch] = useState('');
  const [dayModalSlotFilter, setDayModalSlotFilter] = useState('All');
  const [dayAttendanceMap, setDayAttendanceMap] = useState({});
  const [attendanceLoadingIds, setAttendanceLoadingIds] = useState({});

  // Initialize attendance map for the selected day directly from sessions
  useEffect(() => {
    if (!selectedDayDetailsModal) {
      setDayAttendanceMap({});
      setDayModalStudentSearch('');
      setDayModalSlotFilter('All');
      return;
    }
    const map = {};
    sessions.forEach(s => {
      if (normalizeToYYYYMMDD(s.date) === selectedDayDetailsModal) {
        if (s.id && s.attendance) {
          map[s.id] = s.attendance;
        }
      }
    });
    setDayAttendanceMap(map);
  }, [selectedDayDetailsModal, sessions]);

  const handleToggleAttendance = async (sess, targetStatus) => {
    if (isViewAdmin) {
      showToast('Attendance modification is not allowed for View Admin', 'warning');
      return;
    }
    const sessionId = sess.id;
    if (!sessionId) {
      showToast('Session ID not found', 'error');
      return;
    }
    const currentStatus = dayAttendanceMap[sessionId] !== undefined
      ? dayAttendanceMap[sessionId]
      : (sess.attendance || '');
    const isAlreadySame = currentStatus === targetStatus;
    const newStatus = isAlreadySame ? '' : targetStatus;

    // Optimistically update attendance for this specific session only
    setAttendanceLoadingIds(prev => ({ ...prev, [sessionId]: true }));
    setDayAttendanceMap(prev => ({ ...prev, [sessionId]: newStatus }));
    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, attendance: newStatus } : s));

    try {
      const res = await fetch(`${API}/api/sessions/${sessionId}/attendance`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attendance: newStatus })
      });
      if (res.ok) {
        if (newStatus) {
          showToast(`✓ ${sess.student} marked as ${newStatus}`, 'success');
        } else {
          showToast(`Attendance cleared for ${sess.student}`, 'info');
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        showToast(errData.detail || 'Failed to update attendance', 'error');
        // Revert on failure
        setDayAttendanceMap(prev => ({ ...prev, [sessionId]: currentStatus }));
        setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, attendance: currentStatus } : s));
      }
    } catch (err) {
      console.error(err);
      showToast('Network error while marking attendance', 'error');
      setDayAttendanceMap(prev => ({ ...prev, [sessionId]: currentStatus }));
      setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, attendance: currentStatus } : s));
    } finally {
      setAttendanceLoadingIds(prev => ({ ...prev, [sessionId]: false }));
    }
  };

  const handleMarkGroupAllPresent = async (sessionsInGroup) => {
    if (isViewAdmin) {
      showToast('Attendance modification is not allowed for View Admin', 'warning');
      return;
    }
    if (!sessionsInGroup || sessionsInGroup.length === 0) {
      showToast('No sessions found in group', 'info');
      return;
    }

    const items = sessionsInGroup.filter(s => s.id).map(s => ({
      session_id: s.id,
      attendance: 'Present'
    }));

    if (items.length === 0) return;

    // Optimistically mark all sessions in this group
    setDayAttendanceMap(prev => {
      const updated = { ...prev };
      items.forEach(it => {
        updated[it.session_id] = 'Present';
      });
      return updated;
    });
    setSessions(prev => prev.map(s => {
      const match = items.find(it => it.session_id === s.id);
      return match ? { ...s, attendance: 'Present' } : s;
    }));

    try {
      const res = await fetch(`${API}/api/sessions/bulk-attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items })
      });
      if (res.ok) {
        showToast(`✓ All ${items.length} students marked Present!`, 'success');
      } else {
        showToast('Failed to mark group attendance', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Error marking group attendance', 'error');
    }
  };

  // Helper to resolve student/guest contact phone number from session or allStudentsList
  const resolveStudentPhone = (sess) => {
    if (!sess) return '';
    if (sess.phone) return String(sess.phone).trim();
    if (sess.whatsapp_number) return String(sess.whatsapp_number).trim();

    if (Array.isArray(allStudentsList) && allStudentsList.length > 0) {
      let matched = sess.student_id ? allStudentsList.find(s => s.id === sess.student_id) : null;
      if (!matched && sess.student) {
        const sClean = sess.student.trim().toLowerCase();
        matched = allStudentsList.find(s => (s.name || '').trim().toLowerCase() === sClean);
      }

      if (matched) {
        if (sess.is_guest || sess.guest_name) {
          const gTarget = (sess.guest_name || sess.student || '').trim().toLowerCase();
          try {
            const rawG = matched.guests_details;
            const gList = Array.isArray(rawG) ? rawG : (typeof rawG === 'string' ? JSON.parse(rawG) : []);
            if (Array.isArray(gList)) {
              const foundG = gList.find(g => (g.name || '').trim().toLowerCase() === gTarget);
              if (foundG && (foundG.whatsapp_number || foundG.phone)) {
                return String(foundG.whatsapp_number || foundG.phone).trim();
              }
            }
          } catch (e) { }
        }
        if (matched.whatsapp_number || matched.phone) {
          return String(matched.whatsapp_number || matched.phone).trim();
        }
      }

      if (sess.student) {
        const sTarget = sess.student.trim().toLowerCase();
        for (const st of allStudentsList) {
          try {
            const rawG = st.guests_details;
            const gList = Array.isArray(rawG) ? rawG : (typeof rawG === 'string' ? JSON.parse(rawG) : []);
            if (Array.isArray(gList)) {
              const foundG = gList.find(g => (g.name || '').trim().toLowerCase() === sTarget);
              if (foundG) {
                if (foundG.whatsapp_number || foundG.phone) return String(foundG.whatsapp_number || foundG.phone).trim();
                if (st.whatsapp_number || st.phone) return String(st.whatsapp_number || st.phone).trim();
              }
            }
          } catch (e) { }
        }
      }
    }
    return '';
  };

  // Lock background body scroll whenever any modal popup is open
  useEffect(() => {
    const isAnyModalOpen = Boolean(
      selectedHubSession ||
      showCalendarModal ||
      selectedDayDetailsModal ||
      showGroupVideoModal ||
      hubZoomImage ||
      selectedSessionDetail ||
      showScheduleModal ||
      selectedCoachForModal ||
      confirmModal?.isOpen
    );

    if (isAnyModalOpen) {
      const originalOverflow = document.body.style.overflow;
      const originalPaddingRight = document.body.style.paddingRight;
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      const isMac = typeof navigator !== 'undefined' && (/Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent));
      if (scrollbarWidth > 0 && !isMac) {
        document.body.style.paddingRight = `${scrollbarWidth}px`;
      }
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
        document.body.style.paddingRight = originalPaddingRight;
      };
    }
  }, [
    selectedHubSession,
    showCalendarModal,
    selectedDayDetailsModal,
    showGroupVideoModal,
    hubZoomImage,
    selectedSessionDetail,
    showScheduleModal,
    selectedCoachForModal,
    confirmModal?.isOpen
  ]);

  const effectiveSchool = (isCoach && isCoachFreelance)
    ? 'Individual / Freelance Coach'
    : (activeSchoolName && schoolLower !== 'school admin' && schoolLower !== 'super admin')
      ? activeSchoolName
      : '';
  const effectiveSchoolLower = effectiveSchool.toLowerCase().trim();

  const fetchSessions = async () => {
    setLoading(true);
    try {
      if (isStudent) {
        let sid = currentUser?.student_id || loggedInStudent?.id || null;
        if (!sid && currentUser?.email) {
          try {
            const meRes = await fetch(`${API}/api/students/me?email=${encodeURIComponent(currentUser.email.trim().toLowerCase())}`);
            if (meRes.ok) {
              const meData = await meRes.json();
              if (meData?.id) sid = meData.id;
            }
          } catch (_) { }
        }
        if (!sid) {
          setSessions([]);
          return;
        }
        const r = await fetch(`${API}/api/sessions?student_id=${encodeURIComponent(sid)}`);
        const data = await r.json();
        setSessions(Array.isArray(data) ? data : []);
        return;
      }

      const targetSchool = (isCoach && isCoachFreelance)
        ? 'Individual / Freelance Coach'
        : (effectiveSchool && !isSuperAdmin ? effectiveSchool : '');

      const coachInstId = isCoach ? (currentCoachInstructorId || currentUser?.id || null) : null;

      if (!isSuperAdmin && !targetSchool && !coachInstId) {
        setSessions([]);
        return;
      }

      const sessQuery = new URLSearchParams();
      if (isSuperAdmin) {
        sessQuery.set('school', targetSchool || 'all');
      } else {
        if (targetSchool) sessQuery.set('school', targetSchool);
        if (coachInstId) sessQuery.set('instructor_id', String(coachInstId));
      }
      const url = `${API}/api/sessions?${sessQuery.toString()}`;

      const r = await fetch(url);
      const data = await r.json();
      const list = Array.isArray(data) ? data : [];
      if (!isSuperAdmin && effectiveSchool) {
        const normTarget = effectiveSchool.toLowerCase().trim();
        setSessions(list.filter(s => {
          const stSchool = (s.student_school || s.school || '').toLowerCase().trim();
          const instSchool = (s.instructor_school || '').toLowerCase().trim();
          return !stSchool || stSchool === normTarget || instSchool === normTarget;
        }));
      } else {
        setSessions(list);
      }
    } catch (err) {
      console.error('Error fetching sessions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
    const instUrl = (effectiveSchool && !isSuperAdmin)
      ? `${API}/api/instructors?school=${encodeURIComponent(effectiveSchool)}`
      : (isSuperAdmin ? `${API}/api/instructors` : `${API}/api/instructors?school=${encodeURIComponent(effectiveSchool || 'none')}`);
    fetch(instUrl)
      .then(r => r.json())
      .then(data => { if (Array.isArray(data)) setAllInstructorsList(data); })
      .catch(() => { });

    // Strict isolation: students only fetch their own record; non-superadmin never queries school=all
    let stUrl = `${API}/api/students?school=none`;
    if (isStudent) {
      if (currentUser?.email) {
        stUrl = `${API}/api/students?email=${encodeURIComponent(currentUser.email.trim().toLowerCase())}`;
      } else if (currentUser?.student_id) {
        stUrl = `${API}/api/students/${encodeURIComponent(currentUser.student_id)}`;
      }
    } else if (isSuperAdmin) {
      stUrl = `${API}/api/students?school=all`;
    } else if (effectiveSchool) {
      stUrl = `${API}/api/students?school=${encodeURIComponent(effectiveSchool)}`;
    }
    fetch(stUrl)
      .then(r => r.json())
      .then(data => {
        const list = Array.isArray(data) ? data : (data && data.id ? [data] : []);
        if (!isSuperAdmin && !isStudent && effectiveSchool) {
          const normTarget = effectiveSchool.toLowerCase().trim();
          setAllStudentsList(list.filter(s => (s.school || '').toLowerCase().trim() === normTarget));
        } else {
          setAllStudentsList(list);
        }
      })
      .catch(() => { });
  }, [activeSchoolName, isSuperAdmin, isCoachFreelance, isStudent]);

  // Role-Scoped Base Sessions List
  const roleScopedSessions = useMemo(() => {
    // Coach Role: Strictly show sessions where THIS coach is the assigned instructor
    if (isCoach && !isHeadCoach) {
      return sessions.filter(s => {
        const sSchool = (s.school || '').toLowerCase().trim();

        if (isCoachFreelance) {
          if (sSchool && sSchool !== 'individual / freelance coach') return false;
        } else if (coachAffiliatedSchool) {
          if (sSchool && sSchool !== coachAffiliatedSchool.toLowerCase() && sSchool !== effectiveSchoolLower) {
            return false;
          }
          if (sSchool === 'individual / freelance coach') return false;
        }

        const sInstId = s.instructor_id != null && s.instructor_id !== '' ? String(s.instructor_id) : '';
        const sInstIds = Array.isArray(s.instructor_ids)
          ? s.instructor_ids.map(String)
          : (typeof s.instructor_ids === 'string' && s.instructor_ids.trim().startsWith('[')
              ? (() => { try { return JSON.parse(s.instructor_ids).map(String); } catch (e) { return []; } })()
              : []);

        // 1. Strict ID Match against coachCandidateIds
        if (sInstId || sInstIds.length > 0) {
          if (coachCandidateIds && coachCandidateIds.size > 0) {
            if (sInstId && coachCandidateIds.has(sInstId)) return true;
            if (sInstIds.some(id => coachCandidateIds.has(id))) return true;
          }
          // If this session has instructor IDs but none matched, also check if coach's name is explicitly listed in notes or instructor field
          if (coachCandidateNames && coachCandidateNames.size > 0) {
            const sInst = (s.instructor || s.instructor_name || '').toLowerCase().trim();
            if (sInst) {
              const splitNames = sInst.split(/[,&]+|\band\b/i).map(n => n.trim()).filter(Boolean);
              if (splitNames.some(n => coachCandidateNames.has(n))) return true;
            }
            const sNotes = (s.notes || '').toLowerCase();
            if (sNotes.includes('coaches:')) {
              for (const cName of coachCandidateNames) {
                if (cName && sNotes.includes(cName)) return true;
              }
            }
          }
          return false;
        }

        // 2. Fallback: match by coach's verified name(s)
        if (coachCandidateNames && coachCandidateNames.size > 0) {
          const sInst = (s.instructor || s.instructor_name || '').toLowerCase().trim();
          if (sInst) {
            const splitNames = sInst.split(/[,&]+|\band\b/i).map(n => n.trim()).filter(Boolean);
            if (splitNames.some(n => coachCandidateNames.has(n))) return true;
          }
          const sNotes = (s.notes || '').toLowerCase();
          if (sNotes.includes('coaches:')) {
            for (const cName of coachCandidateNames) {
              if (cName && sNotes.includes(cName)) return true;
            }
          }
        }

        return false;
      });
    }

    // Student Role: Strictly isolate to ONLY sessions belonging to this specific student
    if (isStudent) {
      const myNames = studentCandidateNames;
      const validStudentIds = new Set(studentCandidateIds);
      const studentSchool = (loggedInStudent?.school || currentUser?.school_name || currentUser?.school || '').toLowerCase().trim();
      const isGenericSchool = (sch) => !sch || ['surf academy', 'no school selected', 'your selected surf school', 'athnex', 'athnex live', 'all'].includes(sch);

      return sessions.filter(s => {
        const sid = s.student_id ? String(s.student_id) : '';
        const sSchool = (s.school || '').toLowerCase().trim();

        // 1. Direct ID match (must belong to verified student ID)
        if (sid && validStudentIds.has(sid)) {
          return true;
        }

        // If session is already assigned to another student ID, do NOT match
        if (sid && !validStudentIds.has(sid)) {
          return false;
        }

        // School isolation: if both have explicit schools and they don't match, reject unassigned session!
        if (studentSchool && sSchool && !isGenericSchool(studentSchool) && !isGenericSchool(sSchool)) {
          if (studentSchool !== sSchool && !studentSchool.includes(sSchool) && !sSchool.includes(studentSchool)) {
            return false;
          }
        }

        // 2. Unassigned session with exact name match
        const sStudent = (s.student || '').toLowerCase().trim();
        const sStudentName = (s.student_name || '').toLowerCase().trim();
        const sGuest = (s.guest_name || '').toLowerCase().trim();

        const nameMatch = myNames.some(n => {
          if (!n || n.length < 2) return false;
          return sStudent === n || sStudentName === n || sGuest === n;
        });

        return nameMatch;
      });
    }

    // Admin / School: Filter by active school
    if (!isSuperAdmin && (!isCoach || isHeadCoach) && effectiveSchoolLower) {
      return sessions.filter(s => {
        const sSchool = (s.school || '').toLowerCase().trim();
        if (sSchool === 'individual / freelance coach') return false;
        return sSchool === effectiveSchoolLower;
      });
    }

    return sessions;
  }, [sessions, currentUser, isStudent, isCoach, isHeadCoach, currentStudentName, currentCoachName, currentCoachInstructorId, effectiveSchoolLower, isSuperAdmin, studentCandidateNames, studentCandidateIds, coachAffiliatedSchool, isCoachFreelance, coachCandidateIds, coachCandidateNames]);

  // Extract unique instructors and students for dropdowns
  const availableInstructors = useMemo(() => {
    const names = new Set();
    const pendingCoachIdentifiers = (() => {
      const ids = new Set();
      const emails = new Set();
      const coachNames = new Set();
      try {
        const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
        reqs.forEach(r => {
          if ((r.role || '').toLowerCase() === 'coach' || (r.role || '').toLowerCase() === 'instructor') {
            if (r.status !== 'approved' && r.status !== 'rejected') {
              if (r.email) emails.add(r.email.toLowerCase().trim());
              if (r.student_email) emails.add(r.student_email.toLowerCase().trim());
              if (r.name) coachNames.add(r.name.toLowerCase().trim());
              if (r.student_name) coachNames.add(r.student_name.toLowerCase().trim());
              if (r.id) ids.add(String(r.id));
            }
          }
        });
        const savedAccs = JSON.parse(localStorage.getItem('savedAccounts') || '[]');
        savedAccs.forEach(u => {
          if (((u.role || '').toLowerCase() === 'coach' || (u.role || '').toLowerCase() === 'instructor') && (u.approval_status || '').toLowerCase() === 'pending') {
            if (u.email) emails.add(u.email.toLowerCase().trim());
            if (u.name) coachNames.add(u.name.toLowerCase().trim());
            if (u.id) ids.add(String(u.id));
          }
        });
      } catch (e) {}
      return { ids, emails, coachNames };
    })();

    const isPending = (inst) => {
      if ((inst.approval_status || '').toLowerCase() === 'pending') return true;
      if (inst.is_active === false && (inst.approval_status || '').toLowerCase() !== 'rejected') return true;
      const iId = inst.id ? String(inst.id) : '';
      const iUserId = inst.user_id ? String(inst.user_id) : '';
      const iEmail = (inst.email || '').toLowerCase().trim();
      const iName = (inst.name || '').toLowerCase().trim();
      if (iId && pendingCoachIdentifiers.ids.has(iId)) return true;
      if (iUserId && pendingCoachIdentifiers.ids.has(iUserId)) return true;
      if (iEmail && pendingCoachIdentifiers.emails.has(iEmail)) return true;
      if (iName && pendingCoachIdentifiers.coachNames.has(iName)) return true;
      return false;
    };

    roleScopedSessions.forEach(s => {
      if (s.instructor) {
        s.instructor.split(/[,&]+|\band\b/i).forEach(n => {
          const trimmed = n.trim();
          if (trimmed && !pendingCoachIdentifiers.coachNames.has(trimmed.toLowerCase())) {
            names.add(trimmed);
          }
        });
      }
    });
    allInstructorsList.forEach(i => {
      if (i.name && !isPending(i)) {
        names.add(i.name.trim());
      }
    });
    return Array.from(names).sort();
  }, [roleScopedSessions, allInstructorsList]);

  const availableStudents = useMemo(() => {
    const names = new Set(roleScopedSessions.map(s => s.student).filter(Boolean));
    allStudentsList.forEach(st => { if (st.name) names.add(st.name); });
    return Array.from(names);
  }, [roleScopedSessions, allStudentsList]);

  // Extract unique slots / times that are available and active strictly for the selected date (or today)
  const availableSlots = useMemo(() => {
    // 1. Determine effective date and day of week
    const effectiveDateStr = dateFilter || getTodayYYYYMMDD();

    let dayOfWeek = '';
    try {
      const iso = normalizeToYYYYMMDD(effectiveDateStr);
      if (iso) {
        const [y, m, d] = iso.split('-').map(Number);
        dayOfWeek = new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short' });
      }
    } catch (e) { }

    // 2. Filter sessions strictly for the effective target date (default Today)
    const targetSessions = roleScopedSessions.filter(s => {
      const sessionDateISO = normalizeToYYYYMMDD(s.date);
      const filterISO = normalizeToYYYYMMDD(effectiveDateStr);
      return sessionDateISO === filterISO || String(s.date || '').toLowerCase().includes(effectiveDateStr.toLowerCase());
    });

    // 3. Collect times that actually have sessions on this date / view
    const sessionTimesOnDate = new Set();
    targetSessions.forEach(s => {
      if (s.time) {
        const cleanT = s.time.includes(' - ') ? s.time.split(' - ')[0].trim() : s.time;
        if (cleanT) sessionTimesOnDate.add(cleanT);
      }
    });

    // 4. Collect configured slots from API state that are explicitly active for this day of week
    const configuredActiveTimes = new Set();
    if (Array.isArray(configuredSlotsFromApi)) {
      configuredSlotsFromApi.forEach(s => {
        // Must be active (not disabled)
        if (s.active === false) return;

        // If day of week is known, must be active on this day of week
        if (dayOfWeek && Array.isArray(s.days) && s.days.length > 0) {
          if (!s.days.includes(dayOfWeek)) return;
        }

        const t = s.time || s.startTime;
        if (t) {
          const cleanT = t.includes(' - ') ? t.split(' - ')[0].trim() : t;
          configuredActiveTimes.add(cleanT);
        }
      });
    }

    // 5. Build final set of available active slots for that day:
    const combinedSet = new Set();

    sessionTimesOnDate.forEach(t => combinedSet.add(t));

    // If date is filtered, include configured active slots for that day of week (if they match or if day has 0 sessions)
    if (dateFilter) {
      configuredActiveTimes.forEach(t => {
        if (sessionTimesOnDate.has(t) || sessionTimesOnDate.size === 0) {
          combinedSet.add(t);
        }
      });
    }

    // Fallback if empty
    if (combinedSet.size === 0) {
      if (configuredActiveTimes.size > 0) {
        configuredActiveTimes.forEach(t => combinedSet.add(t));
      } else {
        ['08:30 AM', '10:30 AM', '11:30 AM', '01:00 PM', '04:00 PM'].forEach(t => combinedSet.add(t));
      }
    }

    // Sort slots chronologically
    return Array.from(combinedSet).sort((a, b) => parseTimeToMinutes(a) - parseTimeToMinutes(b));
  }, [roleScopedSessions, dateFilter, slotsConfigVersion]);

  // Auto-reset slotFilter to 'All' if the selected slot is not in the active date's available slots
  useEffect(() => {
    if (slotFilter !== 'All' && availableSlots.length > 0) {
      const isStillAvailable = availableSlots.some(s =>
        s === slotFilter || s.includes(slotFilter) || slotFilter.includes(s)
      );
      if (!isStillAvailable) {
        setSlotFilter('All');
      }
    }
  }, [availableSlots, slotFilter]);

  // Filtered sessions
  const filteredSessions = useMemo(() => {
    const getGroupFilterKey = (sess) => {
      const grp = (sess.group_name || '').trim().toLowerCase();
      if (!grp || grp === 'slot confirmed') return null;
      const dateISO = normalizeToYYYYMMDD(sess.date) || String(sess.date || '').trim().toLowerCase();
      const timePart = (sess.time || '').trim();
      const startTimeKey = (timePart.split('-')[0] || timePart).trim().toLowerCase().replace(/^0/, '');
      return `${dateISO}__${startTimeKey}__${grp}`;
    };

    // Never split a group's students across status filters: if ANY student in a group matches
    // the active statusFilter, keep ALL students of that group together so counts never drop.
    const matchingGroupKeys = new Set();
    if (statusFilter !== 'All') {
      roleScopedSessions.forEach(s => {
        if (formatSessionStatus(s) === statusFilter) {
          const gk = getGroupFilterKey(s);
          if (gk) matchingGroupKeys.add(gk);
        }
      });
    }

    return roleScopedSessions.filter(s => {
      // Date filter / Date Range filter
      const sessionDateISO = normalizeToYYYYMMDD(s.date);
      if (dateRange && (dateRange.startDate || dateRange.endDate)) {
        if (dateRange.startDate && dateRange.endDate && dateRange.startDate === dateRange.endDate) {
          if (sessionDateISO !== dateRange.startDate && !String(s.date || '').toLowerCase().includes(dateRange.startDate.toLowerCase())) {
            return false;
          }
        } else {
          if (dateRange.startDate && sessionDateISO < dateRange.startDate) return false;
          if (dateRange.endDate && sessionDateISO > dateRange.endDate) return false;
        }
      } else if (dateFilter) {
        const activeDateFilter = dateFilter;
        const filterISO = normalizeToYYYYMMDD(activeDateFilter);
        if (sessionDateISO !== filterISO && !String(s.date || '').toLowerCase().includes(activeDateFilter.toLowerCase())) {
          return false;
        }
      }

      // Slot (Time) filter
      if (slotFilter !== 'All') {
        const sTimeLower = (s.time || '').toLowerCase();
        const fTimeLower = slotFilter.toLowerCase();
        if (!sTimeLower.includes(fTimeLower) && sTimeLower !== fTimeLower) {
          return false;
        }
      }

      // Instructor filter
      if (instructorFilter !== 'All') {
        const iFilterLower = instructorFilter.toLowerCase().trim();
        const sInstLower = (s.instructor || s.instructor_name || '').toLowerCase().trim();
        const matches = sInstLower === iFilterLower || sInstLower.includes(iFilterLower) || iFilterLower.includes(sInstLower) || String(s.instructor_id) === String(instructorFilter);
        if (!matches) return false;
      }

      // Status filter (group-aware: keep all students of a matching group together)
      if (statusFilter !== 'All') {
        const normStatus = formatSessionStatus(s);
        if (normStatus !== statusFilter) {
          const gk = getGroupFilterKey(s);
          if (!gk || !matchingGroupKeys.has(gk)) {
            return false;
          }
        }
      }

      // Search Query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          (s.student || '').toLowerCase().includes(q) ||
          (s.instructor || '').toLowerCase().includes(q) ||
          (s.location || '').toLowerCase().includes(q) ||
          (s.notes || '').toLowerCase().includes(q) ||
          (s.date || '').toLowerCase().includes(q) ||
          (s.time || '').toLowerCase().includes(q) ||
          (s.group_name || '').toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [roleScopedSessions, dateRange, dateFilter, slotFilter, instructorFilter, statusFilter, searchQuery, clockTick]);

  // Helper function to group sessions by explicit group_name OR by Date + Time + Instructor
  const buildSessionGrouping = (sessionList) => {
    const buckets = new Map();

    (sessionList || []).forEach(session => {
      let explicitGrp = (session.group_name && session.group_name.trim() !== '') ? session.group_name.trim() : null;

      // Extract explicit group name (e.g. "Group A", "Group B") from notes if group_name is missing
      if (!explicitGrp && session.notes) {
        const notesStr = session.notes.trim();
        const groupMatch = notesStr.match(/\b(Group\s+[A-Za-z0-9]+)\b/i);
        if (groupMatch) {
          explicitGrp = groupMatch[1].trim();
        } else if (notesStr.includes(' - Automated')) {
          explicitGrp = notesStr.split(' - Automated')[0].trim();
        } else if (notesStr.includes(' - Coaches:')) {
          const prefix = notesStr.split(' - Coaches:')[0].trim();
          explicitGrp = prefix.replace(/\s*\([^)]*\)/g, '').trim() || prefix;
        }
      }

      // Sync multi-coach string from notes if present
      if (session.notes && session.notes.includes('Coaches:')) {
        try {
          const m = session.notes.match(/Coaches:\s*([^-\n]+)/i);
          if (m && m[1]) {
            const rawCoaches = m[1].trim();
            if (rawCoaches && rawCoaches !== 'Staff' && rawCoaches.includes(',')) {
              session.instructor = rawCoaches;
            }
          }
        } catch (e) { }
      }

      let key;
      let groupTitle;
      let isExplicit = false;

      const datePart = (session.date || '').trim();
      const timePart = (session.time || '').trim();
      const startTimeKey = (timePart.split('-')[0] || timePart).trim().toLowerCase().replace(/^0/, '');
      const instPart = (session.instructor || '').trim();
      const isSlotConfirmed = explicitGrp === 'Slot Confirmed' || (session.notes && session.notes.includes('Slot Confirmed'));

      if (explicitGrp && !isSlotConfirmed) {
        key = `EXPLICIT__${explicitGrp.toLowerCase()}__${datePart}__${startTimeKey}`;
        groupTitle = explicitGrp;
        isExplicit = true;
      } else if (isSlotConfirmed) {
        key = `SLOT_CONFIRMED__${datePart}__${startTimeKey}`;
        groupTitle = `${timePart || 'Session'} Slot Pool`;
        isExplicit = false;
      } else {
        key = `AUTO__${datePart}__${startTimeKey}__${instPart}`;
        groupTitle = `${timePart || 'Session'} Group`;
        isExplicit = false;
      }

      if (!buckets.has(key)) {
        buckets.set(key, {
          key,
          groupName: groupTitle,
          isExplicit,
          isSlotConfirmed,
          date: session.date,
          time: session.time,
          duration_mins: session.duration_mins,
          instructor: isSlotConfirmed ? 'Assigned at Beach' : session.instructor,
          location: session.location,
          condition: session.condition,
          type: session.type,
          status: formatSessionStatus(session),
          sessions: []
        });
      }
      const bkt = buckets.get(key);
      if (session.time && session.time.includes('-') && (!bkt.time || !bkt.time.includes('-'))) {
        bkt.time = session.time;
        if (isSlotConfirmed) bkt.groupName = `${session.time} Slot Pool`;
      }
      bkt.sessions.push(session);
    });

    const groups = [];
    const ungrouped = [];

    buckets.forEach(bucket => {
      // Deduplicate duplicate student/guest rows in the same group so counts match displayed students
      bucket.rawSessions = [...bucket.sessions];
      const isGenericGuestName = (g) => {
        const low = (g || '').trim().toLowerCase();
        return !low || low === 'guest' || /^guest\s*#?\d*$/.test(low) || low === 'accompanying guest';
      };
      // Prefer rows with explicit real guest names over generic/empty guest rows
      const orderedBucketSessions = [...bucket.sessions].sort((a, b) => {
        const aG = Boolean(a.is_guest || (a.guest_name && a.guest_name.trim()));
        const bG = Boolean(b.is_guest || (b.guest_name && b.guest_name.trim()));
        if (aG && bG) {
          return (isGenericGuestName(a.guest_name) ? 1 : 0) - (isGenericGuestName(b.guest_name) ? 1 : 0);
        }
        return 0;
      });
      const seenStudentIds = new Set();
      const seenGuestKeys = new Set();
      const keptBucketRows = [];
      orderedBucketSessions.forEach(s => {
        const isGuestRow = Boolean(s.is_guest || (s.guest_name && s.guest_name.trim()));
        if (isGuestRow) {
          const prevG = keptBucketRows.filter(prevS =>
            Boolean(prevS.is_guest || (prevS.guest_name && prevS.guest_name.trim())) &&
            ((s.student_id != null && prevS.student_id != null && String(prevS.student_id) === String(s.student_id)) ||
              ((prevS.student || '').trim().toLowerCase() === (s.student || '').trim().toLowerCase()))
          );
          const resolved = resolveStudentAndGuestDisplay(s, allStudentsList, prevG.length, prevG.map(p => (p.guest_name || '').trim()).filter(Boolean));
          const rawG = (s.guest_name || '').trim().toLowerCase();
          const dispG = (resolved?.displayName || rawG || '').trim().toLowerCase();
          const gKeyDisp = dispG ? `guest_${s.student_id || '0'}_${dispG}` : '';
          const gKeyRaw = rawG && !isGenericGuestName(rawG) ? `guest_${s.student_id || '0'}_${rawG}` : '';
          if ((gKeyDisp && seenGuestKeys.has(gKeyDisp)) || (gKeyRaw && seenGuestKeys.has(gKeyRaw))) return;
          if (gKeyDisp) seenGuestKeys.add(gKeyDisp);
          if (gKeyRaw) seenGuestKeys.add(gKeyRaw);
          keptBucketRows.push(s);
          return;
        }
        if (s.student_id != null) {
          const idKey = String(s.student_id);
          if (seenStudentIds.has(idKey)) return;
          seenStudentIds.add(idKey);
          keptBucketRows.push(s);
          return;
        }
        const nameKey = (s.student || '').trim().toLowerCase();
        if (nameKey) {
          if (seenStudentIds.has(`name_${nameKey}`)) return;
          seenStudentIds.add(`name_${nameKey}`);
        }
        keptBucketRows.push(s);
      });
      bucket.sessions = keptBucketRows;
      // Sort students inside each group alphabetically by student name
      bucket.sessions.sort((s1, s2) => (s1.student || '').localeCompare(s2.student || ''));
      // Combine all coaches from sessions and notes in bucket
      const allCoachNames = [];
      const allCoachIds = [];
      bucket.sessions.forEach(s => {
        // 1. Extract from s.notes (e.g. "Group A (03:30 AM) - Coaches: Vishal, Dhanya")
        if (s.notes && s.notes.includes('Coaches:')) {
          try {
            const m = s.notes.match(/Coaches:\s*([^-\n]+)/i);
            if (m && m[1]) {
              const rawStr = m[1].trim();
              if (rawStr && rawStr !== 'Staff') {
                rawStr.split(/[,&]+|\band\b/i).forEach(name => {
                  const trimmed = name.trim();
                  if (trimmed && !allCoachNames.includes(trimmed)) allCoachNames.push(trimmed);
                });
              }
            }
          } catch (e) { }
        }
        // 2. Extract from s.instructor
        if (s.instructor) {
          s.instructor.split(/[,&]+|\band\b/i).forEach(name => {
            const trimmed = name.trim();
            if (trimmed && !allCoachNames.includes(trimmed)) allCoachNames.push(trimmed);
          });
        }
        // 3. Extract instructor IDs
        if (Array.isArray(s.instructor_ids)) {
          s.instructor_ids.forEach(id => {
            const num = Number(id);
            if (!isNaN(num) && num > 0 && !allCoachIds.includes(num)) allCoachIds.push(num);
          });
        } else if (s.instructor_id) {
          const num = Number(s.instructor_id);
          if (!isNaN(num) && num > 0 && !allCoachIds.includes(num)) allCoachIds.push(num);
        }
      });
      if (allCoachNames.length > 0) {
        bucket.instructor = allCoachNames.join(', ');
      }
      bucket.instructor_ids = allCoachIds;

      // Propagate combined coach data to each individual session in this bucket
      bucket.sessions.forEach(sess => {
        if (bucket.instructor) {
          sess.instructor = bucket.instructor;
        }
        if (bucket.instructor_ids && bucket.instructor_ids.length > 0) {
          sess.instructor_ids = bucket.instructor_ids;
        }
        if (!sess.group_name && bucket.groupName) {
          sess.group_name = bucket.groupName;
        }
      });

      // If a group has multiple sessions/participants, always display as a collapsible group row
      if (bucket.sessions.length > 1) {
        groups.push(bucket);
      } else {
        ungrouped.push(...bucket.sessions);
      }
    });

    // Sort groups: Date DESC -> Time Slot ASC -> Group Name ASC (e.g. Group A before Group B)
    // For students or upcoming filter, sort chronological ASC so earliest next session appears first
    const isUpcomingSort = isStudent || statusFilter === 'Upcoming';
    groups.sort((a, b) => {
      const dateA = normalizeToYYYYMMDD(a.date) || a.date || '';
      const dateB = normalizeToYYYYMMDD(b.date) || b.date || '';
      if (dateA !== dateB) {
        return isUpcomingSort ? dateA.localeCompare(dateB) : dateB.localeCompare(dateA);
      }

      const timeA = parseTimeToMinutes(a.time);
      const timeB = parseTimeToMinutes(b.time);
      if (timeA !== timeB) {
        return timeA - timeB; // Earlier time slot first (e.g. 08:30 AM before 10:30 AM)
      }

      // Natural alphabetical order: "Group A" before "Group B", "Group 1" before "Group 2"
      const nameA = a.groupName || '';
      const nameB = b.groupName || '';
      return nameA.localeCompare(nameB, undefined, { numeric: true, sensitivity: 'base' });
    });

    ungrouped.sort((a, b) => {
      const dateA = normalizeToYYYYMMDD(a.date) || a.date || '';
      const dateB = normalizeToYYYYMMDD(b.date) || b.date || '';
      if (dateA !== dateB) return isUpcomingSort ? dateA.localeCompare(dateB) : dateB.localeCompare(dateA);
      const timeA = parseTimeToMinutes(a.time);
      const timeB = parseTimeToMinutes(b.time);
      if (timeA !== timeB) return timeA - timeB;
      return (a.student || '').localeCompare(b.student || '');
    });

    return { groups, ungrouped };
  };

  // Group filtered sessions into parent Group objects and ungrouped sessions
  // When searching by student/coach/etc., preserve the full group roster so the group doesn't shrink to only the matched student
  const groupedData = useMemo(() => {
    const filteredGrouped = buildSessionGrouping(filteredSessions);
    if (!searchQuery.trim()) return filteredGrouped;
    const fullGrouped = buildSessionGrouping(roleScopedSessions);
    const fullGroupMap = new Map(fullGrouped.groups.map(g => [g.key, g]));
    return {
      groups: filteredGrouped.groups.map(g => fullGroupMap.get(g.key) || g),
      ungrouped: filteredGrouped.ungrouped
    };
  }, [filteredSessions, roleScopedSessions, searchQuery]);

  // Extract unique group names (group_name field OR parsed from notes for legacy sessions)
  const availableGroups = useMemo(() => {
    const names = new Set();
    roleScopedSessions.forEach(s => {
      if (s.group_name && s.group_name.trim()) {
        names.add(s.group_name.trim());
      } else if (s.notes) {
        const groupMatch = s.notes.match(/\b(Group\s+[A-Za-z0-9]+)\b/i);
        if (groupMatch) {
          names.add(groupMatch[1].trim());
        } else if (s.notes.includes(' - Automated')) {
          const parsed = s.notes.split(' - Automated')[0].trim();
          if (parsed) names.add(parsed);
        }
      }
    });
    return Array.from(names).sort();
  }, [roleScopedSessions]);

  const todayISO = getTodayYYYYMMDD();
  const hasActiveFilters = isStudent
    ? Boolean(dateFilter || (dateRange && dateRange.preset !== 'all') || slotFilter !== 'All' || statusFilter !== 'All' || searchQuery.trim() !== '')
    : (
      Boolean(dateFilter && dateFilter !== todayISO) ||
      Boolean(dateRange && (dateRange.preset !== 'today' || dateRange.startDate !== todayISO || dateRange.endDate !== todayISO)) ||
      slotFilter !== 'All' ||
      instructorFilter !== 'All' ||
      statusFilter !== 'All' ||
      searchQuery.trim() !== ''
    );

  const resetFilters = () => {
    if (isStudent) {
      setDateRange({ startDate: '', endDate: '', preset: 'all' });
      setDateFilter('');
    } else {
      const today = getTodayYYYYMMDD();
      setDateFilter(today);
      setDateRange({
        startDate: today,
        endDate: today,
        preset: 'today'
      });
    }
    setSlotFilter('All');
    setInstructorFilter('All');
    setStatusFilter('All');
    setSearchQuery('');
  };

  // Helper to count unique group sessions (1 group on a date = 1 session, + ungrouped sessions)
  const getGroupSessionCount = (sessionList) => {
    const { groups, ungrouped } = buildSessionGrouping(sessionList);
    return groups.length + ungrouped.length;
  };

  // Derived stats (1 group = 1 session)
  const totalSessions = getGroupSessionCount(roleScopedSessions);
  const filteredSessionsCount = getGroupSessionCount(filteredSessions);

  // Session count per time slot for tab badges
  const slotSessionCounts = useMemo(() => {
    const activeDate = dateFilter || getTodayYYYYMMDD();
    const map = {};
    availableSlots.forEach(slotTime => {
      const fTimeLower = slotTime.toLowerCase();
      const matchingSessions = roleScopedSessions.filter(s => {
        const sessionDateISO = normalizeToYYYYMMDD(s.date);
        const filterISO = normalizeToYYYYMMDD(activeDate);
        if (sessionDateISO !== filterISO && !String(s.date || '').toLowerCase().includes(activeDate.toLowerCase())) {
          return false;
        }
        const sTimeLower = (s.time || '').toLowerCase();
        return sTimeLower.includes(fTimeLower) || fTimeLower.includes(sTimeLower);
      });
      map[slotTime] = getGroupSessionCount(matchingSessions);
    });
    return map;
  }, [availableSlots, roleScopedSessions, dateFilter]);

  const allSlotsCount = useMemo(() => {
    const activeDate = dateFilter || getTodayYYYYMMDD();
    const dateFiltered = roleScopedSessions.filter(s => {
      const sessionDateISO = normalizeToYYYYMMDD(s.date);
      const filterISO = normalizeToYYYYMMDD(activeDate);
      return sessionDateISO === filterISO || String(s.date || '').toLowerCase().includes(activeDate.toLowerCase());
    });
    return getGroupSessionCount(dateFiltered);
  }, [dateFilter, roleScopedSessions]);

  // Multi-Selection Helper Functions (Properly placed after filteredSessions)
  const allFilteredSessionIds = useMemo(() => {
    return filteredSessions.map(s => s.id);
  }, [filteredSessions]);

  const isAllSelected = allFilteredSessionIds.length > 0 && allFilteredSessionIds.every(id => selectedSessionIds.includes(id));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedSessionIds([]);
    } else {
      setSelectedSessionIds(allFilteredSessionIds);
    }
  };

  const toggleSelectGroup = (groupObj, e) => {
    e?.stopPropagation();
    const groupIds = groupObj.sessions.map(s => s.id);
    const allInGroupSelected = groupIds.length > 0 && groupIds.every(id => selectedSessionIds.includes(id));
    if (allInGroupSelected) {
      setSelectedSessionIds(prev => prev.filter(id => !groupIds.includes(id)));
    } else {
      setSelectedSessionIds(prev => Array.from(new Set([...prev, ...groupIds])));
    }
  };

  const toggleSelectSession = (sessionId, e) => {
    e?.stopPropagation();
    setSelectedSessionIds(prev =>
      prev.includes(sessionId)
        ? prev.filter(id => id !== sessionId)
        : [...prev, sessionId]
    );
  };

  // Calculate accurate user-facing session count & details from selected IDs (1 group row = 1 session)
  const selectedSessionInfo = useMemo(() => {
    if (selectedSessionIds.length === 0) {
      return { rowCount: 0, studentSessionCount: 0, description: '', isSingleGroup: false, singleGroupName: '' };
    }
    const selSet = new Set(selectedSessionIds);
    // Identify groups from current groupedData where sessions are selected
    const selectedGroups = (groupedData?.groups || []).filter(g =>
      g.sessions && g.sessions.some(s => selSet.has(s.id))
    );
    // Identify ungrouped individual sessions that are selected
    const selectedUngrouped = (groupedData?.ungrouped || []).filter(s =>
      selSet.has(s.id)
    );

    const rowCount = selectedGroups.length + selectedUngrouped.length;
    const studentSessionCount = selectedSessionIds.length;
    const isSingleGroup = selectedGroups.length === 1 && selectedUngrouped.length === 0;
    const singleGroupName = isSingleGroup ? (selectedGroups[0]?.groupName || 'Group') : '';

    return {
      rowCount: rowCount || 1,
      studentSessionCount,
      isSingleGroup,
      singleGroupName
    };
  }, [selectedSessionIds, groupedData]);

  const selectedSessionCount = selectedSessionInfo.rowCount;

  const handleBulkDelete = () => {
    if (selectedSessionIds.length === 0) return;
    const sessionCount = selectedSessionInfo.rowCount || 1;
    const studentCount = selectedSessionInfo.studentSessionCount;
    const isSingle = selectedSessionInfo.isSingleGroup;
    const groupName = selectedSessionInfo.singleGroupName || 'Group';

    setConfirmModal({
      isOpen: true,
      title: isSingle ? `Delete ${groupName}` : 'Delete Selected Sessions',
      message: isSingle
        ? `Are you sure you want to delete ${groupName} (${studentCount} student session${studentCount > 1 ? 's' : ''})?`
        : `Are you sure you want to delete ${sessionCount === 1 ? '1 selected session' : `${sessionCount} selected sessions`} (${studentCount} student records)?`,
      confirmText: isSingle ? `Delete ${groupName}` : `Delete (${sessionCount})`,
      cancelText: 'Cancel',
      isDanger: true,
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        try {
          await Promise.all(
            selectedSessionIds.map(id => fetch(`${API}/api/sessions/${id}`, { method: 'DELETE' }))
          );
          const toDelete = new Set(selectedSessionIds);
          setSessions(prev => prev.filter(s => !toDelete.has(s.id)));
          setSelectedSessionIds([]);
          showToast(
            isSingle
              ? `Deleted ${groupName} (${studentCount} student session${studentCount > 1 ? 's' : ''})`
              : (sessionCount === 1 ? '1 session deleted successfully' : `${sessionCount} sessions deleted successfully`),
            'success'
          );
        } catch (err) {
          console.error('Bulk delete error:', err);
          showToast('Failed to delete selected sessions: ' + err.message, 'error');
        }
      }
    });
  };

  const handleBulkStatusChange = async (newStatus) => {
    if (selectedSessionIds.length === 0) return;
    const sessionCount = selectedSessionCount || 1;
    try {
      await Promise.all(
        selectedSessionIds.map(id =>
          fetch(`${API}/api/sessions/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus })
          })
        )
      );
      const targetIds = new Set(selectedSessionIds);
      setSessions(prev =>
        prev.map(s => (targetIds.has(s.id) ? { ...s, status: newStatus } : s))
      );
      showToast(
        sessionCount === 1
          ? `Updated 1 session to ${newStatus}`
          : `Updated ${sessionCount} sessions to ${newStatus}`,
        'success'
      );
      setSelectedSessionIds([]);
    } catch (err) {
      console.error('Bulk status update error:', err);
      showToast('Failed updating session statuses: ' + err.message, 'error');
    }
  };

  const avgDuration = roleScopedSessions.length > 0
    ? Math.round(roleScopedSessions.reduce((sum, s) => sum + (s.duration_mins || 60), 0) / roleScopedSessions.length)
    : 0;

  // Status Metrics (Upcoming / In Progress / Pending for Review / Completed)
  const upcomingSessionsList = roleScopedSessions.filter(s => formatSessionStatus(s) === 'Upcoming');
  const upcomingCount = getGroupSessionCount(upcomingSessionsList);
  const upcomingDays = new Set(upcomingSessionsList.map(s => s.date).filter(Boolean)).size;

  const inProgressSessionsList = roleScopedSessions.filter(s => {
    const norm = formatSessionStatus(s);
    return norm === 'In Progress' || norm === 'IN PROGRESS';
  });
  const inProgressCount = getGroupSessionCount(inProgressSessionsList);
  const inProgressDays = new Set(inProgressSessionsList.map(s => s.date).filter(Boolean)).size;

  const pendingReviewSessionsList = roleScopedSessions.filter(s => {
    const norm = formatSessionStatus(s);
    return norm === 'Pending for Review' || norm === 'Pending Review';
  });
  const pendingReviewCount = getGroupSessionCount(pendingReviewSessionsList);
  const pendingReviewDays = new Set(pendingReviewSessionsList.map(s => s.date).filter(Boolean)).size;

  const bookedSessionsList = roleScopedSessions;
  const bookedCount = getGroupSessionCount(bookedSessionsList);
  const bookedDays = new Set(bookedSessionsList.map(s => s.date).filter(Boolean)).size;

  const completedSessionsList = roleScopedSessions.filter(s => formatSessionStatus(s) === 'Completed');
  const completedCount = getGroupSessionCount(completedSessionsList);
  const completedDays = new Set(completedSessionsList.map(s => s.date).filter(Boolean)).size;

  // Student Metrics in Sessions (Counts both main students and accompanying guests)
  const getSessionStudentKey = (s) => {
    if (!s) return null;
    const isGuest = Boolean(s.is_guest || (s.guest_name && s.guest_name.trim()));
    if (isGuest) {
      const gName = (s.guest_name || s.student || s.student_name || '').trim().toLowerCase();
      const parentId = s.student_id ? String(s.student_id) : '';
      return gName ? `guest_${parentId}_${gName}` : (parentId ? `guest_${parentId}` : null);
    }
    if (s.student_id) {
      return `student_${s.student_id}`;
    }
    const sName = (s.student || s.student_name || '').trim().toLowerCase();
    return sName ? `student_${sName}` : null;
  };

  const collectUniqueStudentKeys = (sessionList) => {
    const set = new Set();
    (sessionList || []).forEach(s => {
      if (Array.isArray(s.sessions) && s.sessions.length > 0) {
        s.sessions.forEach(sub => {
          const k = getSessionStudentKey(sub);
          if (k) set.add(k);
        });
      } else {
        const k = getSessionStudentKey(s);
        if (k) set.add(k);
      }
    });
    return set;
  };

  const allUniqueStudentKeys = useMemo(() => {
    return collectUniqueStudentKeys(roleScopedSessions);
  }, [roleScopedSessions]);
  const totalStudentsCount = allUniqueStudentKeys.size;

  const upcomingStudentKeys = useMemo(() => {
    return collectUniqueStudentKeys(upcomingSessionsList);
  }, [upcomingSessionsList]);
  const upcomingStudentsCount = upcomingStudentKeys.size;

  const inProgressStudentKeys = useMemo(() => {
    return collectUniqueStudentKeys(inProgressSessionsList);
  }, [inProgressSessionsList]);
  const inProgressStudentsCount = inProgressStudentKeys.size;

  const pendingReviewStudentKeys = useMemo(() => {
    return collectUniqueStudentKeys(pendingReviewSessionsList);
  }, [pendingReviewSessionsList]);
  const pendingReviewStudentsCount = pendingReviewStudentKeys.size;

  const completedStudentKeys = useMemo(() => {
    return collectUniqueStudentKeys(completedSessionsList);
  }, [completedSessionsList]);
  const completedStudentsCount = completedStudentKeys.size;

  // Calendar calculations
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const firstDayIndex = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  // Calendar-Scoped Sessions: isolates to coach's sessions for coach, or filters by instructorFilter for admin
  const calendarScopedSessions = useMemo(() => {
    if (!roleScopedSessions || roleScopedSessions.length === 0) return [];
    if (isCoach && !isHeadCoach) {
      // For coaches, roleScopedSessions is already strictly limited to their own assigned groups
      return roleScopedSessions;
    }
    // For admin / staff / head coach: filter by selected instructorFilter if set
    if (instructorFilter && instructorFilter !== 'All') {
      const iFilterLower = instructorFilter.toLowerCase().trim();
      return roleScopedSessions.filter(s => {
        const sInstLower = (s.instructor || s.instructor_name || '').toLowerCase().trim();
        const sInstId = s.instructor_id != null && s.instructor_id !== '' ? String(s.instructor_id) : '';
        const sInstIds = Array.isArray(s.instructor_ids)
          ? s.instructor_ids.map(String)
          : (typeof s.instructor_ids === 'string' && s.instructor_ids.trim().startsWith('[')
              ? (() => { try { return JSON.parse(s.instructor_ids).map(String); } catch (e) { return []; } })()
              : []);
        const sNotes = (s.notes || '').toLowerCase();

        return (
          sInstLower === iFilterLower ||
          sInstLower.includes(iFilterLower) ||
          iFilterLower.includes(sInstLower) ||
          sInstId === String(instructorFilter) ||
          sInstIds.includes(String(instructorFilter)) ||
          (sNotes.includes('coaches:') && sNotes.includes(iFilterLower))
        );
      });
    }
    return roleScopedSessions;
  }, [roleScopedSessions, isCoach, isHeadCoach, instructorFilter]);

  // Group sessions by ISO date string e.g. "2026-09-15"
  const sessionsByISO = useMemo(() => {
    const map = {};
    calendarScopedSessions.forEach(s => {
      const iso = normalizeToYYYYMMDD(s.date);
      if (iso) {
        if (!map[iso]) map[iso] = [];
        map[iso].push(s);
      }
    });
    return map;
  }, [calendarScopedSessions]);

  // List of distinct dates that have assigned sessions
  const assignedDatesList = useMemo(() => {
    const map = new Map();
    calendarScopedSessions.forEach(s => {
      const iso = normalizeToYYYYMMDD(s.date);
      if (iso) {
        if (!map.has(iso)) {
          map.set(iso, {
            iso,
            displayDate: s.date,
            sessions: []
          });
        }
        map.get(iso).sessions.push(s);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.iso.localeCompare(b.iso));
  }, [calendarScopedSessions]);

  // Selected date's sessions (matching by ISO or raw date string)
  const activeDaySessions = useMemo(() => {
    if (!selectedCalendarDate) return [];
    const targetISO = normalizeToYYYYMMDD(selectedCalendarDate);
    return calendarScopedSessions.filter(s => {
      const sISO = normalizeToYYYYMMDD(s.date);
      return sISO === targetISO || s.date === selectedCalendarDate;
    });
  }, [calendarScopedSessions, selectedCalendarDate]);

  // Group breakdown for active day roster drawer
  const activeDayGroups = useMemo(() => {
    const { groups, ungrouped } = buildSessionGrouping(activeDaySessions);
    return {
      groupedList: groups,
      ungroupedList: ungrouped
    };
  }, [activeDaySessions]);

  return (
    <div className="ses-page">
      <Sidebar />
      <main className="ses-main">
        {/* Header */}
        <header className="ses-header">
          <div className="ses-header-info">
            <div className="ses-title-wrap" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h1 className="ses-title">{isStudent || (isCoach && !isHeadCoach) ? 'My Sessions' : 'Surf Sessions'}</h1>
              <span className="ses-live-pill">
                <span className="ses-pulsing-dot"></span> LIVE SCHEDULE
              </span>
            </div>
            <p className="ses-subtitle" style={{ margin: '4px 0 0', color: '#64748B', fontSize: '13.5px', lineHeight: 1.4, textAlign: 'left' }}>
              {isStudent
                ? 'Your personalized surf coaching, training logs & scheduled slots'
                : ((isCoach && !isHeadCoach)
                  ? 'Your assigned coaching roster, student trainees & scheduled slots'
                  : (activeSchoolName ? `${activeSchoolName} Ground Operations & Coaching Management Platform` : 'Ground Operations & Coaching Management Platform'))}
            </p>
          </div>
          <div className="ses-actions">
            <button
              className="ses-btn-secondary"
              onClick={() => {
                const todayIso = getTodayYYYYMMDD();
                const futureOrToday = assignedDatesList.find(d => d.iso >= todayIso);
                const targetIso = futureOrToday ? futureOrToday.iso : (assignedDatesList.length > 0 ? assignedDatesList[assignedDatesList.length - 1].iso : todayIso);
                if (targetIso) {
                  const parts = targetIso.split('-');
                  if (parts.length === 3) {
                    setCurrentDate(new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)));
                    setSelectedCalendarDate(targetIso);
                  }
                } else {
                  setCurrentDate(new Date());
                  setSelectedCalendarDate(todayIso);
                }
                setShowCalendarModal(true);
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0D9488" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
              </svg>
              Interactive Calendar & Schedule
            </button>
            {canManageSessions && (
              <>
                <button
                  className="ses-btn-primary"
                  onClick={() => {
                    const activeFilterDate = (dateRange?.startDate) || (dateFilter && dateFilter !== 'All' ? dateFilter : null);
                    setScheduleModalInitialDate(activeFilterDate || null);
                    setShowScheduleModal(true);
                  }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="12" y1="5" x2="12" y2="19"></line>
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                  </svg>
                  Schedule Session
                </button>
                <button className="ses-btn-primary" onClick={() => navigate('/sessions/configure')}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                    <line x1="16" y1="2" x2="16" y2="6"></line>
                    <line x1="8" y1="2" x2="8" y2="6"></line>
                    <line x1="3" y1="10" x2="21" y2="10"></line>
                  </svg>
                  Configure Sessions
                </button>
              </>
            )}
          </div>
        </header>

        {/* Search & Filter Bar */}
        <div className="ses-filters-container">
          <div className="ses-filters-top">
            {/* Search Input */}
            <div className="ses-search-box">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input
                type="text"
                placeholder="Search student, coach, spot, or notes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="ses-search-input"
              />
              {searchQuery && (
                <button className="ses-clear-btn" onClick={() => setSearchQuery('')}>×</button>
              )}
            </div>

            {/* Quick Date Range Filter Bar with Presets & From-To Range Picker */}
            <div className="ses-select-wrap ses-date-quick-wrap" style={{ minWidth: 'auto', maxWidth: '100%', boxSizing: 'border-box' }}>
              <label className="ses-select-label">Date Filter</label>
              <DateRangeFilterBar
                startDate={dateRange.startDate}
                endDate={dateRange.endDate}
                preset={dateRange.preset}
                onChange={({ startDate, endDate, preset }) => {
                  setDateRange({ startDate, endDate, preset });
                  setDateFilter(startDate === endDate ? startDate : (startDate || ''));
                }}
              />
            </div>

            {/* Instructor Filter (Hidden for Coach & Student roles) */}
            {(!isCoach || isHeadCoach) && !isStudent && (
              <div className="ses-select-wrap">
                <label className="ses-select-label">Instructor</label>
                <select
                  className="ses-select"
                  value={instructorFilter}
                  onChange={(e) => setInstructorFilter(e.target.value)}
                  style={{
                    fontWeight: instructorFilter !== 'All' ? 700 : 500,
                    color: instructorFilter !== 'All' ? '#0D9488' : '#0F172A',
                    borderColor: instructorFilter !== 'All' ? '#0D9488' : '#E2E8F0',
                    background: instructorFilter !== 'All' ? '#E6F9F5' : '#F8FAFC'
                  }}
                >
                  <option value="All">All Instructors</option>
                  {availableInstructors.map(name => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Status Filter */}
            <div className="ses-select-wrap">
              <label className="ses-select-label">Status</label>
              <select
                className="ses-select"
                value={statusFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setStatusFilter(val);
                  if (val === 'Pending for Review') {
                    setDateRange({ startDate: '', endDate: '', preset: 'all' });
                    setDateFilter('');
                    setSlotFilter('All');
                  }
                }}
                style={{
                  fontWeight: statusFilter !== 'All' ? 700 : 500,
                  color: statusFilter !== 'All' ? '#0284C7' : '#0F172A',
                  borderColor: statusFilter !== 'All' ? '#0284C7' : '#E2E8F0',
                  background: statusFilter !== 'All' ? '#F0F9FF' : '#F8FAFC'
                }}
              >
                <option value="All">All Statuses</option>
                <option value="Upcoming">Upcoming</option>
                <option value="In Progress">In Progress</option>
                <option value="Pending for Review">Pending for Review</option>
                <option value="Completed">Completed</option>
              </select>
            </div>

            {/* Reset Filters Button */}
            {hasActiveFilters && (
              <button className="ses-reset-btn" onClick={resetFilters} title="Reset all filters">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
                Reset
              </button>
            )}
          </div>

          {/* Horizontal Slot Tabs Bar (Hidden for Students) */}
          {!isStudent && (
            <div className="ses-slot-tabs-bar">
              <div className="ses-slot-tabs-label">
                <span className="ses-slot-tabs-icon">⏰</span>
                <span>Select Time Slot:</span>
              </div>

              <div className="ses-slot-tabs-scroll">
                {/* All Slots Tab */}
                {(() => {
                  const isSelected = slotFilter === 'All';
                  return (
                    <button
                      type="button"
                      key="All"
                      onClick={() => setSlotFilter('All')}
                      className={`ses-slot-tab-btn ${isSelected ? 'active' : ''}`}
                      title="Show all sessions across all slots"
                    >
                      <span className="ses-slot-tab-num">★</span>
                      <span>All Slots</span>
                      <span className="ses-slot-tab-badge">{allSlotsCount}</span>
                    </button>
                  );
                })()}

                {/* Dynamic Slot Tabs */}
                {availableSlots.map((slotTime, index) => {
                  const isSelected = slotFilter === slotTime || (slotFilter !== 'All' && (slotTime.includes(slotFilter) || slotFilter.includes(slotTime)));
                  const count = slotSessionCounts[slotTime] ?? 0;

                  return (
                    <button
                      type="button"
                      key={slotTime}
                      onClick={() => setSlotFilter(isSelected && slotFilter === slotTime ? 'All' : slotTime)}
                      className={`ses-slot-tab-btn ${isSelected ? 'active' : ''}`}
                      title={`Filter by ${slotTime} (${count} session${count === 1 ? '' : 's'})`}
                    >
                      <span className="ses-slot-tab-num">{index + 1}</span>
                      <span>{slotTime}</span>
                      <span className="ses-slot-tab-badge">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="ses-filter-summary" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span>
                Showing <strong>{filteredSessionsCount}</strong> of <strong>{totalSessions}</strong> sessions
              </span>
              {hasActiveFilters && (
                <span className="ses-filter-active-pill">
                  Active Filter Applied
                </span>
              )}
            </div>

            {/* Select All / Deselect All Button */}
            {canManageSessions && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  className="ses-btn-select-all"
                  onClick={toggleSelectAll}
                  title={isAllSelected ? "Deselect All filtered sessions" : "Select All filtered sessions"}
                >
                  {isAllSelected ? (
                    <>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                      <span>Deselect All</span>
                    </>
                  ) : (
                    <>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                      <span>Select All</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Floating Bulk Action Bar (When 1 or more sessions selected) */}
        {selectedSessionIds.length > 0 && (
          <div className="ses-bulk-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span className="ses-bulk-count-badge">
                ✓ {selectedSessionInfo.isSingleGroup
                  ? `1 Group Selected (${selectedSessionInfo.singleGroupName} • ${selectedSessionInfo.studentSessionCount} Students)`
                  : `${selectedSessionInfo.rowCount} ${selectedSessionInfo.rowCount === 1 ? 'Session' : 'Sessions'} Selected (${selectedSessionInfo.studentSessionCount} Students)`}
              </span>
              <button
                type="button"
                className="ses-bulk-btn-clear"
                onClick={() => setSelectedSessionIds([])}
              >
                Clear Selection
              </button>
            </div>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="ses-bulk-btn-complete"
                onClick={() => handleBulkStatusChange('Completed')}
                title="Mark all selected sessions as Completed"
              >
                ✓ Mark Completed
              </button>
              <button
                type="button"
                className="ses-bulk-btn-delete"
                onClick={handleBulkDelete}
                title="Permanently delete selected sessions"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                </svg>
                Delete Selected ({selectedSessionInfo.isSingleGroup ? selectedSessionInfo.singleGroupName : selectedSessionInfo.rowCount})
              </button>
            </div>
          </div>
      )}

        {/* Metric Cards Row - Placed Between Filters & Table */}
        <div className={`ses-metrics-row ${isStudent ? 'student-view' : ''}`}>
          <div
            className={`ses-status-metric-card upcoming-card ${statusFilter === 'Upcoming' ? 'active-filter' : ''}`}
            onClick={() => setStatusFilter(prev => prev === 'Upcoming' ? 'All' : 'Upcoming')}
            style={{ cursor: 'pointer' }}
            title="Click to filter by Upcoming sessions"
          >
            <div className="ses-smc-label">UPCOMING SESSIONS</div>
            <div className="ses-smc-value">{loading ? '…' : upcomingCount}</div>
          </div>

          <div
            className={`ses-status-metric-card inprogress-card ${statusFilter === 'In Progress' ? 'active-filter' : ''}`}
            onClick={() => setStatusFilter(prev => prev === 'In Progress' ? 'All' : 'In Progress')}
            style={{ cursor: 'pointer' }}
            title="Click to filter by In Progress sessions"
          >
            <div className="ses-smc-label">IN PROGRESS SESSIONS</div>
            <div className="ses-smc-value">{loading ? '…' : inProgressCount}</div>
          </div>

          <div
            className={`ses-status-metric-card pending-review-card ${statusFilter === 'Pending for Review' ? 'active-filter' : ''}`}
            onClick={() => {
              if (statusFilter === 'Pending for Review') {
                setStatusFilter('All');
                const today = getTodayYYYYMMDD();
                setDateFilter(today);
                setDateRange({ startDate: today, endDate: today, preset: 'today' });
              } else {
                setStatusFilter('Pending for Review');
                setDateRange({ startDate: '', endDate: '', preset: 'all' });
                setDateFilter('');
                setSlotFilter('All');
              }
            }}
            style={{ cursor: 'pointer' }}
            title="Click to filter by Pending for Review sessions (Automatically switches date filter to All)"
          >
            <div className="ses-smc-label">PENDING FOR REVIEW</div>
            <div className="ses-smc-value">{loading ? '…' : pendingReviewCount}</div>
          </div>

          <div
            className={`ses-status-metric-card completed-card ${statusFilter === 'Completed' ? 'active-filter' : ''}`}
            onClick={() => setStatusFilter(prev => prev === 'Completed' ? 'All' : 'Completed')}
            style={{ cursor: 'pointer' }}
            title="Click to filter by Completed sessions"
          >
            <div className="ses-smc-label">SESSIONS COMPLETED</div>
            <div className="ses-smc-value">{loading ? '…' : completedCount}</div>
          </div>

          {!isStudent && (
            <div
              className={`ses-status-metric-card students-card ${statusFilter === 'All' ? '' : ''}`}
              onClick={() => setStatusFilter('All')}
              style={{ cursor: 'pointer' }}
              title="Click to show all students & sessions"
            >
              <div className="ses-smc-label">NUMBER OF STUDENTS</div>
              <div className="ses-smc-value">{loading ? '…' : totalStudentsCount}</div>
            </div>
          )}
        </div>

        {/* Full-Width Sessions Table */}
        <div className="ses-table-container">
          {loading ? (
            <div className="ses-loading">
              <div className="ses-spinner" />
              <span style={{ color: '#64748B', fontSize: '14px', fontWeight: 500 }}>Loading sessions...</span>
            </div>
          ) : filteredSessions.length === 0 ? (
            <div className="ses-empty-state-card">
              <div style={{ fontSize: '38px', marginBottom: '10px' }}>🏄‍♂️</div>
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#0F172A', marginBottom: '6px' }}>
                No sessions match your filter criteria
              </div>
              <p style={{ margin: '0 auto 16px', fontSize: '13.5px', color: '#64748B', maxWidth: '380px', lineHeight: '1.5' }}>
                {isStudent
                  ? 'No sessions found for your account.'
                  : !canManageSessions
                    ? 'No sessions currently scheduled. Sessions can only be scheduled by school administrators.'
                    : 'Try clearing filters or schedule a new session for this time slot.'}
              </p>
              {hasActiveFilters ? (
                <button className="ses-btn-secondary" style={{ margin: '0 auto' }} onClick={resetFilters}>
                  Clear Filters
                </button>
              ) : canManageSessions ? (
                <button
                  className="ses-btn-primary"
                  style={{ margin: '0 auto' }}
                  onClick={() => {
                    setScheduleModalInitialDate(null);
                    setShowScheduleModal(true);
                  }}
                >
                  + Schedule First Session
                </button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="ses-mobile-scroll-indicator">
                <span>👉 Swipe horizontally on the table to view students & actions</span>
              </div>
              <table className="ses-table">
                <thead>
                  <tr>
                    {canManageSessions && (
                      <th style={{ width: '42px', minWidth: '42px', textAlign: 'center', padding: '14px 6px 14px 14px' }}>
                        <input
                          type="checkbox"
                          className="ses-checkbox-custom"
                          checked={isAllSelected}
                          onChange={toggleSelectAll}
                          title={isAllSelected ? "Deselect All" : "Select All"}
                        />
                      </th>
                    )}
                    <th style={{ width: '20%', minWidth: '190px' }}>DATE & TIME</th>
                    <th style={{ width: '20%', minWidth: '180px' }}>SESSION / STUDENT</th>
                    <th style={{ width: '18%', minWidth: '175px' }}>INSTRUCTOR</th>
                    <th style={{ width: '16%', minWidth: '155px' }}>STATUS</th>
                    <th style={{ width: '26%', minWidth: '280px', textAlign: 'right', paddingRight: '20px' }}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {/* 1. PARENT GROUP ROWS (Collapsible) */}
                  {groupedData.groups.map((groupObj) => {
                    const isExpanded = Boolean(expandedGroups[groupObj.key]);
                    const studentNames = Array.from(new Set(
                      groupObj.sessions.map((s, idx) => {
                        let guestOcc = 0;
                        for (let j = 0; j < idx; j++) {
                          if (groupObj.sessions[j].is_guest || (groupObj.sessions[j].guest_name && groupObj.sessions[j].guest_name.trim())) {
                            guestOcc++;
                          }
                        }
                        const resInfo = resolveStudentAndGuestDisplay(s, allStudentsList, guestOcc);
                        return resInfo?.displayName || (s.guest_name && s.guest_name.trim()) || s.student;
                      }).filter(Boolean)
                    ));
                    const groupIds = groupObj.sessions.map(s => s.id);
                    const allInGroupSelected = groupIds.length > 0 && groupIds.every(id => selectedSessionIds.includes(id));

                    // Check if any session in this group already has a video attached
                    const groupVideoUrl = groupObj.sessions.find(s => s.video_url && s.video_url.trim() !== '')?.video_url || '';
                    const hasGroupMedia = Boolean(groupVideoUrl);

                    return (
                      <React.Fragment key={groupObj.key}>
                        {/* Parent Group Header Row */}
                        <tr
                          className="ses-table-row ses-group-header-row"
                          style={{
                            backgroundColor: isExpanded ? '#F0FDFA' : '#F8FAFC',
                            borderLeft: '4px solid #0D9488',
                            borderBottom: isExpanded ? '1px solid #CCFBF1' : '1px solid #E2E8F0',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                          onClick={() => openSessionHub({
                            isGroup: true,
                            key: groupObj.key,
                            groupName: groupObj.groupName,
                            date: groupObj.date,
                            time: groupObj.time,
                            duration_mins: groupObj.duration_mins,
                            location: groupObj.location,
                            condition: groupObj.condition,
                            type: groupObj.type,
                            status: groupObj.status,
                            instructor: groupObj.instructor,
                            instructor_id: groupObj.sessions[0]?.instructor_id,
                            instructor_ids: groupObj.instructor_ids || (groupObj.sessions || []).flatMap(s => s.instructor_ids || [s.instructor_id]),
                            sessions: groupObj.sessions,
                            video_url: groupVideoUrl,
                            image_url: groupObj.sessions.find(s => s.image_url)?.image_url || '',
                            notes: groupObj.sessions[0]?.notes || '',
                          })}
                          title="Click to view Group Roster, upload Videos & Photos"
                        >
                          {canManageSessions && (
                            <td style={{ textAlign: 'center', width: '42px', padding: '14px 6px 14px 14px' }} onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                className="ses-checkbox-custom"
                                checked={allInGroupSelected}
                                onChange={(e) => toggleSelectGroup(groupObj, e)}
                                title={`Select all ${groupObj.sessions.length} students in ${groupObj.groupName}`}
                              />
                            </td>
                          )}
                          <td>
                            <div className="ses-td-primary" style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, whiteSpace: 'nowrap' }}>
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0D9488" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                              {groupObj.date || '—'}
                            </div>
                            <div className="ses-td-secondary" style={{ whiteSpace: 'nowrap' }}>{groupObj.time || '—'} · {groupObj.duration_mins || 60} mins</div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                background: '#CCFBF1',
                                color: '#0F766E',
                                border: '1px solid #99F6E4',
                                borderRadius: '6px',
                                padding: '3px 8px',
                                fontSize: '12.5px',
                                fontWeight: 700,
                                whiteSpace: 'nowrap'
                              }}>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                                  <circle cx="9" cy="7" r="4" />
                                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                                </svg>
                                {groupObj.groupName}
                              </span>
                              <span style={{ fontSize: '12px', color: '#64748B', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                ({groupObj.sessions.length} Students)
                              </span>
                            </div>
                          </td>
                          <td>
                            {renderCoachBadge(groupObj.instructor, groupObj.sessions[0]?.instructor_id)}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <span
                              className="ses-status-pill"
                              style={{
                                backgroundColor: groupObj.isSlotConfirmed ? '#CCFBF1' : statusBg(groupObj),
                                color: groupObj.isSlotConfirmed ? '#0F766E' : statusColor(groupObj),
                                border: groupObj.isSlotConfirmed ? '1px solid #99F6E4' : undefined,
                                fontWeight: 700,
                                whiteSpace: 'nowrap'
                              }}
                            >
                              <span className="ses-status-dot" style={{ backgroundColor: groupObj.isSlotConfirmed ? '#0D9488' : statusColor(groupObj) }}></span>
                              {groupObj.isSlotConfirmed ? 'SLOT CONFIRMED' : formatSessionStatus(groupObj)}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right', paddingRight: '20px' }}>
                            <div className="ses-actions-row" style={{ justifyContent: 'flex-end', gap: '6px', flexWrap: 'nowrap' }}>
                              {/* Analysis Button for Group (When Video is Attached) */}
                              {hasGroupMedia && (
                                <button
                                  className="ses-btn-view-analysis ses-btn-analysis-active"
                                  title="View AI Video Analysis for this session group"
                                  style={{
                                    padding: '5px 9px',
                                    fontWeight: 600,
                                    fontSize: '11.5px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    background: '#0284C7',
                                    color: '#FFFFFF',
                                    border: 'none',
                                    borderRadius: '6px',
                                    whiteSpace: 'nowrap',
                                    cursor: 'pointer'
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const allGroupVideos = Array.from(new Set(groupObj.sessions.map(s => s.video_url).filter(Boolean)));
                                    const videoParamVal = allGroupVideos.length > 1 ? JSON.stringify(allGroupVideos) : (groupVideoUrl || '');
                                    navigate(`/analysis?student=${encodeURIComponent(groupObj.groupName || studentNames[0] || 'Group')}&date=${encodeURIComponent(groupObj.date || '')}&video=${encodeURIComponent(videoParamVal)}&athletes=${encodeURIComponent(JSON.stringify(studentNames))}`);
                                  }}
                                >
                                  <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                                    <polygon points="5 3 19 12 5 21 5 3"></polygon>
                                  </svg>
                                  Analysis
                                </button>
                              )}

                              {/* View Session & Media Hub Button */}
                              <button
                                className="ses-btn-view-analysis"
                                title="Open Full Details, Roster, Video & Photo Upload Hub"
                                style={{
                                  padding: '5px 9px',
                                  fontWeight: 600,
                                  fontSize: '11.5px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  background: '#0D9488',
                                  color: '#FFFFFF',
                                  border: 'none',
                                  borderRadius: '6px',
                                  whiteSpace: 'nowrap',
                                  cursor: 'pointer'
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openSessionHub({
                                    isGroup: true,
                                    key: groupObj.key,
                                    groupName: groupObj.groupName,
                                    date: groupObj.date,
                                    time: groupObj.time,
                                    duration_mins: groupObj.duration_mins,
                                    location: groupObj.location,
                                    condition: groupObj.condition,
                                    type: groupObj.type,
                                    status: groupObj.status,
                                    instructor: groupObj.instructor,
                                    instructor_id: groupObj.sessions[0]?.instructor_id,
                                    instructor_ids: groupObj.instructor_ids || (groupObj.sessions || []).flatMap(s => s.instructor_ids || [s.instructor_id]),
                                    sessions: groupObj.sessions,
                                    video_url: groupVideoUrl,
                                    image_url: groupObj.sessions.find(s => s.image_url)?.image_url || '',
                                    notes: groupObj.sessions[0]?.notes || '',
                                  });
                                }}
                              >
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                  <circle cx="11" cy="11" r="8"></circle>
                                  <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                                </svg>
                                Details & Media
                              </button>

                              {/* Toggle Expand Athletes */}
                              <button
                                className="ses-btn-view-analysis"
                                style={{
                                  background: isExpanded ? '#0F766E' : '#FFFFFF',
                                  color: isExpanded ? '#FFFFFF' : '#0F766E',
                                  border: '1px solid #0D948860',
                                  padding: '5px 9px',
                                  borderRadius: '6px',
                                  fontSize: '11.5px',
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  cursor: 'pointer',
                                  whiteSpace: 'nowrap'
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleGroupExpand(groupObj.key);
                                }}
                              >
                                <span>{isExpanded ? 'Hide' : `Students (${groupObj.sessions.length})`}</span>
                                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease' }}>
                                  <polyline points="6 9 12 15 18 9"></polyline>
                                </svg>
                              </button>

                              {/* Delete Entire Group */}
                              {canManageSessions && (
                                <button
                                  type="button"
                                  className="ses-btn-delete-session"
                                  title="Delete entire session group"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteGroupSessions(groupObj);
                                  }}
                                >
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="3 6 5 6 21 6"></polyline>
                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                    <line x1="10" y1="11" x2="10" y2="17"></line>
                                    <line x1="14" y1="11" x2="14" y2="17"></line>
                                  </svg>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>

                        {/* Child Athlete Rows when Expanded */}
                        {isExpanded && groupObj.sessions.map((session, sIdx) => {
                          const studentClips = parseSessionVideos(session.video_urls || session.video_url || '');
                          const hasStudentVideo = Boolean(session.video_url && session.video_url.trim() !== '');
                          const clipCount = studentClips.length;

                          return (
                            <tr
                              key={session.id}
                              className="ses-table-row ses-child-row"
                              style={{
                                backgroundColor: '#FFFFFF',
                                borderLeft: '4px solid #0D9488',
                                borderBottom: (sIdx === groupObj.sessions.length - 1) ? '2px solid #CBD5E1' : '1px solid #F1F5F9',
                                cursor: 'pointer'
                              }}
                              onClick={() => openSessionHub({
                                isGroup: false,
                                id: session.id,
                                groupName: groupObj.groupName,
                                date: session.date,
                                time: session.time,
                                duration_mins: session.duration_mins,
                                location: session.location,
                                condition: session.condition,
                                type: session.type,
                                status: session.status,
                                student: session.student,
                                student_id: session.student_id,
                                instructor: session.instructor,
                                instructor_id: session.instructor_id,
                                instructor_ids: session.instructor_ids || (session.instructor_id ? [session.instructor_id] : []),
                                sessions: [session],
                                video_url: session.video_url || '',
                                video_urls: session.video_urls || session.video_url || '',
                                image_url: session.image_url || '',
                                notes: session.notes || '',
                              }, 'video')}
                              title={`Click to view & upload personal video for ${session.student}`}
                            >
                              {canManageSessions && (
                                <td style={{ textAlign: 'center', width: '42px', padding: '14px 6px 14px 14px' }} onClick={(e) => e.stopPropagation()}>
                                  <input
                                    type="checkbox"
                                    className="ses-checkbox-custom"
                                    checked={selectedSessionIds.includes(session.id)}
                                    onChange={(e) => toggleSelectSession(session.id, e)}
                                    title={`Select ${session.student}`}
                                  />
                                </td>
                              )}
                              <td style={{ paddingLeft: '18px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748B', fontSize: '12px', whiteSpace: 'nowrap' }}>
                                  <span style={{ color: '#0D9488', fontWeight: 800, fontSize: '14px' }}>└─</span>
                                  <span>{session.date}</span>
                                </div>
                                <div className="ses-td-secondary" style={{ paddingLeft: '18px', whiteSpace: 'nowrap' }}>{session.time} · {session.duration_mins || 60} mins</div>
                              </td>
                              <td>
                                {(() => {
                                  const { displayName, isGuest, parentName } = resolveStudentAndGuestDisplay(session, allStudentsList, 0);

                                  return (
                                    <div className="ses-td-primary" style={{ fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0D9488" strokeWidth="2.5"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                                      <span>{displayName}</span>
                                      {isGuest && (
                                        <span style={{
                                          fontSize: '11px',
                                          background: '#FEF3C7',
                                          color: '#92400E',
                                          border: '1px solid #FDE68A',
                                          borderRadius: '4px',
                                          padding: '1px 5px',
                                          fontWeight: 700,
                                          letterSpacing: '0.02em',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '2px'
                                        }}>
                                          👥 Guest {parentName ? `(${parentName})` : ''}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}
                              </td>
                              <td>
                                {renderCoachBadge(session.instructor, session.instructor_id)}
                              </td>
                              <td>
                                <span
                                  className="ses-status-pill"
                                  style={{
                                    backgroundColor: statusBg(session),
                                    color: statusColor(session),
                                    whiteSpace: 'nowrap'
                                  }}
                                >
                                  <span className="ses-status-dot" style={{ backgroundColor: statusColor(session) }}></span>
                                  {formatSessionStatus(session)}
                                </span>
                              </td>
                              <td style={{ textAlign: 'right', paddingRight: '20px' }}>
                                <div className="ses-actions-row" style={{ justifyContent: 'flex-end', gap: '6px' }}>
                                  {/* Individual Student Video Button */}
                                  {hasStudentVideo ? (
                                    <button
                                      type="button"
                                      className="ses-btn-student-video has-video"
                                      title={`Personal video attached for ${session.student} (${clipCount} clip${clipCount > 1 ? 's' : ''}). Click to manage.`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openSessionHub({
                                          isGroup: false,
                                          id: session.id,
                                          groupName: groupObj.groupName,
                                          date: session.date,
                                          time: session.time,
                                          duration_mins: session.duration_mins,
                                          location: session.location,
                                          condition: session.condition,
                                          type: session.type,
                                          status: session.status,
                                          student: session.student,
                                          student_id: session.student_id,
                                          instructor: session.instructor,
                                          instructor_id: session.instructor_id,
                                          sessions: [session],
                                          video_url: session.video_url || '',
                                          video_urls: session.video_urls || session.video_url || '',
                                          image_url: session.image_url || '',
                                          notes: session.notes || '',
                                        }, 'video');
                                      }}
                                    >
                                      <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                                        <polygon points="5 3 19 12 5 21 5 3"></polygon>
                                      </svg>
                                      <span>Video ({clipCount})</span>
                                    </button>
                                  ) : (
                                    !isViewAdmin && (
                                      <button
                                        type="button"
                                        className="ses-btn-student-video no-video"
                                        title={`Upload personal video for ${session.student} (Private to this student)`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openSessionHub({
                                            isGroup: false,
                                            id: session.id,
                                            groupName: groupObj.groupName,
                                            date: session.date,
                                            time: session.time,
                                            duration_mins: session.duration_mins,
                                            location: session.location,
                                            condition: session.condition,
                                            type: session.type,
                                            status: session.status,
                                            student: session.student,
                                            student_id: session.student_id,
                                            instructor: session.instructor,
                                            instructor_id: session.instructor_id,
                                            sessions: [session],
                                            video_url: session.video_url || '',
                                            video_urls: session.video_urls || session.video_url || '',
                                            image_url: session.image_url || '',
                                            notes: session.notes || '',
                                          }, 'video');
                                        }}
                                      >
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                          <path d="M12 5v14M5 12h14" />
                                        </svg>
                                        <span>+ Video</span>
                                      </button>
                                    )
                                  )}

                                  {/* Individual Analysis Button */}
                                  <button
                                    className={`ses-btn-view-analysis ${hasStudentVideo ? 'ses-btn-analysis-active' : 'ses-btn-analysis-muted'}`}
                                    style={{ padding: '5px 10px', fontSize: '11.5px', whiteSpace: 'nowrap' }}
                                    title={hasStudentVideo ? `Open Video Analysis for ${session.student}` : "No personal footage uploaded yet"}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const videoParam = hasStudentVideo ? `&video=${encodeURIComponent(session.video_url)}` : '';
                                      navigate(`/analysis?student=${encodeURIComponent(session.student || '')}&date=${encodeURIComponent(session.date || '')}${videoParam}&athletes=${encodeURIComponent(JSON.stringify([session.student]))}`);
                                    }}
                                  >
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: hasStudentVideo ? 1 : 0.6 }}>
                                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                      <circle cx="12" cy="12" r="3"></circle>
                                    </svg>
                                    Analysis
                                  </button>
                                  {canManageSessions && (
                                    <button
                                      type="button"
                                      className="ses-btn-delete-session"
                                      title="Delete this session"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteSingleSession(session.id, session.student);
                                      }}
                                    >
                                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                        <polyline points="3 6 5 6 21 6"></polyline>
                                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                        <line x1="10" y1="11" x2="10" y2="17"></line>
                                        <line x1="14" y1="11" x2="14" y2="17"></line>
                                      </svg>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}

                  {/* 2. UNGROUPED SESSIONS */}
                  {groupedData.ungrouped.map((session, i) => {
                    const hasMedia = Boolean(session.video_url && session.video_url.trim() !== '');

                    return (
                      <tr
                        key={session.id}
                        className="ses-table-row"
                        style={{
                          borderBottom: i === groupedData.ungrouped.length - 1 ? 'none' : '1px solid #F1F5F9',
                          cursor: 'pointer'
                        }}
                        onClick={() => openSessionHub({
                          isGroup: false,
                          id: session.id,
                          groupName: session.group_name || '',
                          date: session.date,
                          time: session.time,
                          duration_mins: session.duration_mins,
                          location: session.location,
                          condition: session.condition,
                          type: session.type,
                          status: session.status,
                          student: session.student,
                          student_id: session.student_id,
                          instructor: session.instructor,
                          instructor_id: session.instructor_id,
                          instructor_ids: session.instructor_ids || (session.instructor_id ? [session.instructor_id] : []),
                          sessions: [session],
                          video_url: session.video_url || '',
                          image_url: session.image_url || '',
                          notes: session.notes || '',
                        })}
                        title="Click to view details, upload video & photo"
                      >
                        {canManageSessions && (
                          <td style={{ textAlign: 'center', width: '42px', padding: '14px 6px 14px 14px' }} onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              className="ses-checkbox-custom"
                              checked={selectedSessionIds.includes(session.id)}
                              onChange={(e) => toggleSelectSession(session.id, e)}
                              title={`Select ${session.student}`}
                            />
                          </td>
                        )}
                        <td>
                          <div className="ses-td-primary" style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                            {session.date}
                          </div>
                          <div className="ses-td-secondary" style={{ whiteSpace: 'nowrap' }}>{session.time} · {session.duration_mins || 60} mins</div>
                        </td>
                        <td>
                          <div className="ses-td-primary" style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {session.group_name && (
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                background: '#CCFBF1',
                                color: '#0F766E',
                                border: '1px solid #99F6E4',
                                borderRadius: '6px',
                                padding: '2px 7px',
                                fontSize: '12px',
                                fontWeight: 700,
                                flexShrink: 0
                              }}>
                                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                                  <circle cx="9" cy="7" r="4" />
                                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                                </svg>
                                {session.group_name}
                              </span>
                            )}
                            {(() => {
                              const { displayName, isGuest, parentName } = resolveStudentAndGuestDisplay(session, allStudentsList, 0);

                              return (
                                <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0D9488" strokeWidth="2.5"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                                  <span>{displayName}</span>
                                  {isGuest && (
                                    <span style={{
                                      fontSize: '11px',
                                      background: '#FEF3C7',
                                      color: '#92400E',
                                      border: '1px solid #FDE68A',
                                      borderRadius: '4px',
                                      padding: '1px 5px',
                                      fontWeight: 700,
                                      letterSpacing: '0.02em',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '2px'
                                    }}>
                                      👥 Guest {parentName ? `(${parentName})` : ''}
                                    </span>
                                  )}
                                </span>
                              );
                            })()}
                          </div>
                        </td>
                        <td>
                          {renderCoachBadge(session.instructor, session.instructor_id)}
                        </td>
                        <td>
                          <span
                            className="ses-status-pill"
                            style={{
                              backgroundColor: statusBg(session),
                              color: statusColor(session),
                              whiteSpace: 'nowrap'
                            }}
                          >
                            <span className="ses-status-dot" style={{ backgroundColor: statusColor(session) }}></span>
                            {formatSessionStatus(session)}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', paddingRight: '20px' }}>
                          <div className="ses-actions-row" style={{ justifyContent: 'flex-end', gap: '6px' }}>
                            {hasMedia ? (
                              <button
                                type="button"
                                className="ses-btn-student-video has-video"
                                title={`Personal footage attached for ${session.student}. Click to view or manage.`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openSessionHub({
                                    isGroup: false,
                                    id: session.id,
                                    groupName: session.group_name || '',
                                    date: session.date,
                                    time: session.time,
                                    duration_mins: session.duration_mins,
                                    location: session.location,
                                    condition: session.condition,
                                    type: session.type,
                                    status: session.status,
                                    student: session.student,
                                    student_id: session.student_id,
                                    instructor: session.instructor,
                                    instructor_id: session.instructor_id,
                                    sessions: [session],
                                    video_url: session.video_url || '',
                                    video_urls: session.video_urls || session.video_url || '',
                                    image_url: session.image_url || '',
                                    notes: session.notes || '',
                                  }, 'video');
                                }}
                              >
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                                  <polygon points="5 3 19 12 5 21 5 3"></polygon>
                                </svg>
                                <span>Video</span>
                              </button>
                            ) : (
                              !isViewAdmin && (
                                <button
                                  type="button"
                                  className="ses-btn-student-video no-video"
                                  title={`Upload personal video for ${session.student}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openSessionHub({
                                      isGroup: false,
                                      id: session.id,
                                      groupName: session.group_name || '',
                                      date: session.date,
                                      time: session.time,
                                      duration_mins: session.duration_mins,
                                      location: session.location,
                                      condition: session.condition,
                                      type: session.type,
                                      status: session.status,
                                      student: session.student,
                                      student_id: session.student_id,
                                      instructor: session.instructor,
                                      instructor_id: session.instructor_id,
                                      sessions: [session],
                                      video_url: session.video_url || '',
                                      video_urls: session.video_urls || session.video_url || '',
                                      image_url: session.image_url || '',
                                      notes: session.notes || '',
                                    }, 'video');
                                  }}
                                >
                                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                    <path d="M12 5v14M5 12h14" />
                                  </svg>
                                  <span>+ Video</span>
                                </button>
                              )
                            )}
                            <button
                              className={`ses-btn-view-analysis ${hasMedia ? 'ses-btn-analysis-active' : 'ses-btn-analysis-muted'}`}
                              style={{ padding: '5px 10px', fontSize: '11.5px', whiteSpace: 'nowrap' }}
                              title={hasMedia ? "View Video Analysis (Footage Attached)" : "No footage uploaded yet"}
                              onClick={(e) => {
                                e.stopPropagation();
                                const videoParam = hasMedia ? `&video=${encodeURIComponent(session.video_url)}` : '';
                                navigate(`/analysis?student=${encodeURIComponent(session.student || '')}&date=${encodeURIComponent(session.date || '')}${videoParam}&athletes=${encodeURIComponent(JSON.stringify([session.student]))}`);
                              }}
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: hasMedia ? 1 : 0.6 }}>
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                <circle cx="12" cy="12" r="3"></circle>
                              </svg>
                              Analysis
                            </button>
                            {canManageSessions && (
                              <button
                                type="button"
                                className="ses-btn-delete-session"
                                title="Delete this session"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteSingleSession(session.id, session.student);
                                }}
                              >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="3 6 5 6 21 6"></polyline>
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                  <line x1="10" y1="11" x2="10" y2="17"></line>
                                  <line x1="14" y1="11" x2="14" y2="17"></line>
                                </svg>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}
        </div>

        {/* ─── COMPREHENSIVE SESSION & GROUP MEDIA HUB MODAL ─── */}
        {selectedHubSession && (
          <div className="ses-modal-overlay" onClick={closeSessionHub}>
            <div
              className="ses-modal-box ses-hub-modal"
              style={{
                maxWidth: '1080px',
                width: '96%',
                height: 'min(720px, 92vh)',
                minHeight: 'min(600px, 85vh)',
                maxHeight: '92vh',
                padding: '0',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                borderRadius: '16px',
                border: '1px solid #E2E8F0',
                boxShadow: '0 20px 50px rgba(15, 23, 42, 0.2)'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Top Header - Clean, Light & Minimal */}
              <div
                className="ses-hub-header"
                style={{
                  padding: '16px 24px',
                  background: '#FFFFFF',
                  borderBottom: '1px solid #E2E8F0',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <div className="ses-hub-header-left">
                  <div className="ses-hub-title-row" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, fontFamily: 'Outfit, sans-serif', color: '#0F172A' }}>
                      {selectedHubSession.isGroup
                        ? selectedHubSession.groupName
                        : (selectedHubSession.student ? `${selectedHubSession.student}'s Session` : 'Session Details')}
                    </h2>
                    {selectedHubSession.isGroup ? (
                      <span style={{ fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                        ({selectedHubSession.sessions ? selectedHubSession.sessions.length : 1} Students)
                      </span>
                    ) : (
                      <span style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        color: '#0D9488',
                        background: '#CCFBF1',
                        border: '1px solid #99F6E4',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}>
                        🔒 Private to {selectedHubSession.student || 'Athlete'}
                      </span>
                    )}
                  </div>
                  <div className="ses-hub-meta-row" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', fontSize: '12px', color: '#64748B', flexWrap: 'wrap' }}>
                    <span>{selectedHubSession.date}</span>
                    <span className="ses-hub-meta-dot">•</span>
                    <span>{selectedHubSession.time}</span>
                    <span className="ses-hub-meta-dot">•</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      {selectedHubSession.instructor?.includes(',') ? 'Coaches:' : 'Coach:'}{' '}
                      {selectedHubSession.instructor?.includes(',')
                        ? renderCoachBadge(selectedHubSession.instructor, selectedHubSession.instructor_id)
                        : <strong style={{ color: '#0F172A' }}>{selectedHubSession.instructor || 'Unassigned'}</strong>}
                    </span>
                    {selectedHubSession.location && (
                      <>
                        <span className="ses-hub-meta-dot">•</span>
                        <span>{selectedHubSession.location}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="ses-hub-header-right" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {isStudent || isViewAdmin ? (
                    <span
                      style={{
                        background: statusBg(hubStatus),
                        color: statusColor(hubStatus),
                        border: `1.5px solid ${statusColor(hubStatus)}60`,
                        borderRadius: '8px',
                        padding: '5px 12px',
                        fontSize: '12px',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        cursor: 'default'
                      }}
                      title="Session Status (Read-Only Mode)"
                    >
                      <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: statusColor(hubStatus) }}></span>
                      {hubStatus}
                    </span>
                  ) : (() => {
                    const autoStatus = formatSessionStatus(selectedHubSession);
                    const isCompleted = hubStatus === 'Completed' || (selectedHubSession?.status || '').toLowerCase().trim() === 'completed';

                    return (
                      <select
                        value={isCompleted ? 'Completed' : (autoStatus !== 'Completed' ? autoStatus : 'Pending for Review')}
                        onChange={(e) => handleHubStatusChange(e.target.value)}
                        style={{
                          background: statusBg(isCompleted ? 'Completed' : autoStatus),
                          color: statusColor(isCompleted ? 'Completed' : autoStatus),
                          border: `1.5px solid ${statusColor(isCompleted ? 'Completed' : autoStatus)}60`,
                          borderRadius: '8px',
                          padding: '5px 12px',
                          fontSize: '12.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          outline: 'none',
                          boxShadow: '0 2px 6px rgba(0,0,0,0.06)'
                        }}
                      >
                        {isCompleted ? (
                          <>
                            <option value="Completed">Completed</option>
                            <option value={autoStatus !== 'Completed' ? autoStatus : 'Pending for Review'}>
                              {autoStatus !== 'Completed' ? autoStatus : 'Pending for Review'}
                            </option>
                          </>
                        ) : (
                          <>
                            <option value={autoStatus !== 'Completed' ? autoStatus : 'Pending for Review'}>
                              {autoStatus !== 'Completed' ? autoStatus : 'Pending for Review'}
                            </option>
                            <option value="Completed">Completed</option>
                          </>
                        )}
                      </select>
                    );
                  })()}

                  <button
                    className="ses-modal-close"
                    onClick={closeSessionHub}
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Navigation Tabs - Simple & Clean */}
              <div
                className="ses-hub-tabs"
                style={{
                  display: 'flex',
                  gap: '6px',
                  background: '#F8FAFC',
                  padding: '8px 20px',
                  borderBottom: '1px solid #E2E8F0'
                }}
              >
                <button
                  className={`ses-modal-tab ${hubActiveTab === 'overview' ? 'active' : ''}`}
                  onClick={() => setHubActiveTab('overview')}
                >
                  {selectedHubSession.isGroup ? `Students (${selectedHubSession.sessions ? selectedHubSession.sessions.length : 1})` : 'Athlete Profile'}
                </button>

                <button
                  className={`ses-modal-tab ${hubActiveTab === 'video' ? 'active' : ''}`}
                  onClick={() => setHubActiveTab('video')}
                >
                  Video Footage {hubVideos.length > 0 ? `(${hubVideos.length}) ✓` : ''}
                </button>

                <button
                  className={`ses-modal-tab ${hubActiveTab === 'photos' ? 'active' : ''}`}
                  onClick={() => setHubActiveTab('photos')}
                >
                  Photos {hubImages.length > 0 ? `(${hubImages.length}) ✓` : (hubImageUrl ? '✓' : '')}
                </button>

                <button
                  className={`ses-modal-tab ${hubActiveTab === 'notes' ? 'active' : ''}`}
                  onClick={() => setHubActiveTab('notes')}
                >
                  Notes
                </button>
              </div>

              {/* Scrollable Tab Content */}
              <div className="ses-hub-body" style={{ padding: '20px 24px', overflowY: 'auto', flex: 1, minHeight: 0 }}>
                {/* ─── TAB 1: ATHLETES ROSTER ─── */}
                {hubActiveTab === 'overview' && (
                  <div>
                    <div className="ses-hub-table-wrap" style={{ border: '1px solid #E2E8F0', borderRadius: '12px', overflowX: 'auto', background: '#FFFFFF', WebkitOverflowScrolling: 'touch' }}>
                      <table className="ses-hub-students-table" style={{ width: '100%', minWidth: '660px', borderCollapse: 'collapse', textAlign: 'left', margin: 0 }}>
                        <thead>
                          <tr>
                            <th style={{ width: '40px', padding: '12px 14px', fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>#</th>
                            <th style={{ padding: '12px 14px', fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>Student Name</th>
                            <th style={{ width: '110px', padding: '12px 14px', fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>Level</th>
                            <th style={{ width: '120px', padding: '12px 14px', fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>Status</th>
                            <th style={{ width: '220px', textAlign: 'right', padding: '12px 20px', fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', whiteSpace: 'nowrap' }}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(() => {
                            // Deduplicate: remove duplicate non-guest entries for the same student_id
                            // (happens when a student is added again to an already-published session)
                            const sessionList = selectedHubSession.sessions || [selectedHubSession];
                            const isGenericGuestName = (g) => {
                              const low = (g || '').trim().toLowerCase();
                              return !low || low === 'guest' || /^guest\s*#?\d*$/.test(low) || low === 'accompanying guest';
                            };
                            const orderedSessionList = [...sessionList].sort((a, b) => {
                              const aG = Boolean(a.is_guest || (a.guest_name && a.guest_name.trim()));
                              const bG = Boolean(b.is_guest || (b.guest_name && b.guest_name.trim()));
                              if (aG && bG) {
                                return (isGenericGuestName(a.guest_name) ? 1 : 0) - (isGenericGuestName(b.guest_name) ? 1 : 0);
                              }
                              return 0;
                            });
                            const seenStudentIds = new Set();
                            const seenGuestKeys = new Set();
                            let guestCounter = 0;
                            const dedupedList = [];
                            orderedSessionList.forEach(s => {
                              const isGuestRow = Boolean(s.is_guest || (s.guest_name && s.guest_name.trim()));
                              if (isGuestRow) {
                                const prevG = dedupedList.filter(prevS =>
                                  Boolean(prevS.is_guest || (prevS.guest_name && prevS.guest_name.trim())) &&
                                  ((s.student_id != null && prevS.student_id != null && String(prevS.student_id) === String(s.student_id)) ||
                                    ((prevS.student || '').trim().toLowerCase() === (s.student || '').trim().toLowerCase()))
                                );
                                const resolved = resolveStudentAndGuestDisplay(s, allStudentsList, prevG.length, prevG.map(p => (p.guest_name || '').trim()).filter(Boolean));
                                const rawG = (s.guest_name || '').trim().toLowerCase();
                                const dispG = (resolved?.displayName || rawG || '').trim().toLowerCase();
                                const gKeyDisp = dispG ? `guest_${s.student_id || '0'}_${dispG}` : '';
                                const gKeyRaw = rawG && !isGenericGuestName(rawG) ? `guest_${s.student_id || '0'}_${rawG}` : '';
                                if ((gKeyDisp && seenGuestKeys.has(gKeyDisp)) || (gKeyRaw && seenGuestKeys.has(gKeyRaw))) return;
                                if (gKeyDisp) seenGuestKeys.add(gKeyDisp);
                                if (gKeyRaw) seenGuestKeys.add(gKeyRaw);
                                dedupedList.push(s);
                                return;
                              }
                              if (!s.student_id) {
                                const nameKey = (s.student || '').trim().toLowerCase();
                                if (nameKey) {
                                  if (seenStudentIds.has(`name_${nameKey}`)) return;
                                  seenStudentIds.add(`name_${nameKey}`);
                                }
                                dedupedList.push(s);
                                return;
                              }
                              const key = String(s.student_id);
                              if (seenStudentIds.has(key)) return; // duplicate — skip
                              seenStudentIds.add(key);
                              dedupedList.push(s);
                            });
                            return dedupedList.map((s, idx) => {
                              const isGuestRow = Boolean(s.is_guest || (s.guest_name && s.guest_name.trim()));
                              if (isGuestRow) guestCounter++;
                              const thisGuestNum = isGuestRow ? guestCounter : 0;
                              const prevGuestRows = dedupedList
                                .slice(0, idx)
                                .filter(prevS =>
                                  Boolean(prevS.is_guest || (prevS.guest_name && prevS.guest_name.trim())) &&
                                  ((s.student_id != null && prevS.student_id != null && String(prevS.student_id) === String(s.student_id)) ||
                                    ((prevS.student || '').trim().toLowerCase() === (s.student || '').trim().toLowerCase()))
                                );
                              const prevGuestOcc = prevGuestRows.length;
                              const prevUsedGuestNames = prevGuestRows
                                .map(prevS => (prevS.guest_name || '').trim())
                                .filter(Boolean);

                              const { displayName, isGuest, parentName, level: studentSurfingLevel, guestId: thisGuestId, phone: guestPhone } = resolveStudentAndGuestDisplay(s, allStudentsList, prevGuestOcc, prevUsedGuestNames);

                              return (
                                <tr key={s.id || idx} className="ses-table-row ses-hub-student-row" style={{ borderBottom: '1px solid #F1F5F9' }}>
                                  <td className="ses-hub-td-idx" style={{ fontWeight: 600, color: '#94A3B8', padding: '12px 14px' }}>{idx + 1}</td>
                                  <td className="ses-hub-td-name" style={{ padding: '12px 14px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                      <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: isGuest ? '#0D9488' : '#0284C7', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '12px', flexShrink: 0 }}>
                                        {(displayName || 'A').charAt(0).toUpperCase()}
                                      </div>
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                        <div style={{ fontWeight: 700, color: '#0F172A', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                          <span>{displayName}</span>
                                          {isGuest && (
                                            <span style={{
                                              fontSize: '11px',
                                              background: '#FEF3C7',
                                              color: '#92400E',
                                              border: '1px solid #FDE68A',
                                              borderRadius: '4px',
                                              padding: '1px 6px',
                                              fontWeight: 800,
                                              letterSpacing: '0.02em',
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '3px'
                                            }}>
                                              👥 Guest #{thisGuestNum}
                                            </span>
                                          )}
                                        </div>
                                        {isGuest && parentName && (
                                          <span style={{ fontSize: '11.5px', color: '#64748B', fontWeight: 500 }}>
                                            Guest of <strong style={{ color: '#334155' }}>{parentName}</strong>
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </td>
                                  <td className="ses-hub-td-level" style={{ padding: '12px 14px' }}>
                                    <span className="ses-badge-type" style={{ padding: '3px 8px', fontSize: '11px', borderRadius: '6px' }}>
                                      {studentSurfingLevel}
                                    </span>
                                  </td>
                                  <td className="ses-hub-td-status" style={{ padding: '12px 14px' }}>
                                    {(() => {
                                      const rowStatus = formatSessionStatus(s, s.date || selectedHubSession?.date, s.time || selectedHubSession?.time, s.duration_mins || selectedHubSession?.duration_mins);
                                      return (
                                        <span className="ses-status-pill" style={{ backgroundColor: statusBg(rowStatus), color: statusColor(rowStatus), fontSize: '11px', padding: '3px 8px' }}>
                                          {rowStatus}
                                        </span>
                                      );
                                    })()}
                                  </td>
                                  <td className="ses-hub-td-actions" style={{ padding: '12px 20px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                    <div className="ses-hub-actions-row" style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px', flexWrap: 'nowrap' }}>
                                      {guestPhone ? (
                                        <a
                                          href={`tel:${guestPhone.replace(/[^\d+]/g, '')}`}
                                          onClick={(e) => e.stopPropagation()}
                                          title={`Call ${displayName}: ${guestPhone}`}
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            padding: '4px 10px',
                                            borderRadius: '6px',
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            textDecoration: 'none',
                                            border: '1px solid #0284C7',
                                            background: '#F0F9FF',
                                            color: '#0284C7',
                                            flexShrink: 0,
                                            whiteSpace: 'nowrap'
                                          }}
                                        >
                                          📞 Call
                                        </a>
                                      ) : null}
                                      {selectedHubSession.isGroup && (
                                        s.video_url ? (
                                          <button
                                            type="button"
                                            className="ses-btn-student-video has-video"
                                            style={{ padding: '4px 10px', fontSize: '11px', flexShrink: 0, whiteSpace: 'nowrap' }}
                                            title={`Manage individual footage for ${s.student}`}
                                            onClick={() => {
                                              openSessionHub({
                                                isGroup: false,
                                                id: s.id,
                                                groupName: selectedHubSession.groupName,
                                                date: s.date || selectedHubSession.date,
                                                time: s.time || selectedHubSession.time,
                                                duration_mins: s.duration_mins || selectedHubSession.duration_mins,
                                                location: s.location || selectedHubSession.location,
                                                condition: s.condition || selectedHubSession.condition,
                                                type: s.type || selectedHubSession.type,
                                                status: s.status || selectedHubSession.status,
                                                student: s.student,
                                                student_id: s.student_id,
                                                instructor: s.instructor || selectedHubSession.instructor,
                                                instructor_id: s.instructor_id || selectedHubSession.instructor_id,
                                                sessions: [s],
                                                video_url: s.video_url || '',
                                                image_url: s.image_url || '',
                                                notes: s.notes || '',
                                              }, 'video');
                                            }}
                                          >
                                            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                                            Video Attached
                                          </button>
                                        ) : (
                                          !isViewAdmin && (
                                            <button
                                              type="button"
                                              className="ses-btn-student-video no-video"
                                              style={{ padding: '4px 10px', fontSize: '11px', flexShrink: 0, whiteSpace: 'nowrap' }}
                                              title={`Upload private video specifically for ${s.student}`}
                                              onClick={() => {
                                                openSessionHub({
                                                  isGroup: false,
                                                  id: s.id,
                                                  groupName: selectedHubSession.groupName,
                                                  date: s.date || selectedHubSession.date,
                                                  time: s.time || selectedHubSession.time,
                                                  duration_mins: s.duration_mins || selectedHubSession.duration_mins,
                                                  location: s.location || selectedHubSession.location,
                                                  condition: s.condition || selectedHubSession.condition,
                                                  type: s.type || selectedHubSession.type,
                                                  status: s.status || selectedHubSession.status,
                                                  student: s.student,
                                                  student_id: s.student_id,
                                                  instructor: s.instructor || selectedHubSession.instructor,
                                                  instructor_id: s.instructor_id || selectedHubSession.instructor_id,
                                                  sessions: [s],
                                                  video_url: s.video_url || '',
                                                  image_url: s.image_url || '',
                                                  notes: s.notes || '',
                                                }, 'video');
                                              }}
                                            >
                                              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></svg>
                                              + Video
                                            </button>
                                          )
                                        )
                                      )}
                                      <button
                                        className="ses-btn-view-analysis ses-btn-analysis-active"
                                        style={{ padding: '5px 14px', fontSize: '11.5px', borderRadius: '6px', flexShrink: 0, whiteSpace: 'nowrap' }}
                                        title="Open Video Analysis for this student"
                                        onClick={() => {
                                          const effVid = s.video_url || hubVideos[0]?.url || '';
                                          const vParam = effVid ? `&video=${encodeURIComponent(effVid)}` : '';
                                          navigate(`/analysis?student=${encodeURIComponent(s.student || '')}&date=${encodeURIComponent(s.date || selectedHubSession.date || '')}${vParam}&athletes=${encodeURIComponent(JSON.stringify([s.student]))}`);
                                        }}
                                      >
                                        Analysis
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            });
                          })()}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* ─── TAB 2: VIDEO & AI ANALYSIS (Multi-Video Footage Hub) ─── */}
                {hubActiveTab === 'video' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <input
                      ref={hubVideoFileRef}
                      type="file"
                      accept="video/*"
                      multiple
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          handleHubVideoUpload(e.target.files);
                        }
                      }}
                    />

                    {/* Header Controls: Upload Buttons & Count */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', background: '#F8FAFC', padding: '12px 16px', borderRadius: '12px', border: '1px solid #E2E8F0' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '15px', fontWeight: 700, color: '#0F172A' }}>
                          🎥 {selectedHubSession.isGroup ? 'Group Session Video Clips' : `${selectedHubSession.student || 'Athlete'}'s Video Footage`}
                        </span>
                        <span style={{ fontSize: '12px', fontWeight: 700, background: '#CCFBF1', color: '#0F766E', padding: '2px 8px', borderRadius: '12px', border: '1px solid #99F6E4' }}>
                          {hubVideos.length} {hubVideos.length === 1 ? 'Video' : 'Videos'} Attached
                        </span>
                      </div>
                    </div>

                    {/* Privacy notice banner */}
                    {!selectedHubSession.isGroup ? (
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        background: '#F0FDFA',
                        border: '1.5px solid #99F6E4',
                        padding: '10px 14px',
                        borderRadius: '10px',
                        color: '#0F766E',
                        fontSize: '12.5px'
                      }}>
                        <span style={{ fontSize: '18px' }}>🔒</span>
                        <div>
                          <strong>Private Video for {selectedHubSession.student}:</strong> This video is saved exclusively to <strong>{selectedHubSession.student}</strong>'s session record. It will only appear on this student's profile under Video Analysis and will NOT be shared with other students in the group.
                        </div>
                      </div>
                    ) : (
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        background: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                        padding: '10px 14px',
                        borderRadius: '10px',
                        color: '#475569',
                        fontSize: '12.5px'
                      }}>
                        <span style={{ fontSize: '18px' }}>👥</span>
                        <div>
                          <strong>Group Training Footage:</strong> Videos uploaded here apply to all students in <strong>{selectedHubSession.groupName}</strong>. To upload private footage for an individual athlete only, expand the group in the table and click <em>"+ Video"</em> on their row.
                        </div>
                      </div>
                    )}

                    {/* If Videos Exist: Video Clips Strip / List */}
                    {hubVideos.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                            Select Clip to Play or Analyze:
                          </span>
                          <span style={{ fontSize: '11.5px', color: '#64748B' }}>
                            Click any clip to switch player
                          </span>
                        </div>

                        {/* Horizontal Scrollable Clips Row */}
                        <div style={{ display: 'flex', gap: '10px', overflowX: 'auto', paddingBottom: '6px' }}>
                          {hubVideos.map((vid, idx) => {
                            const isCurrent = vid.id === hubActiveVideoId || (!hubActiveVideoId && idx === 0);
                            return (
                              <div
                                key={vid.id || idx}
                                onClick={() => setHubActiveVideoId(vid.id)}
                                style={{
                                  minWidth: '180px',
                                  maxWidth: '220px',
                                  padding: '10px 12px',
                                  borderRadius: '10px',
                                  border: isCurrent ? '2px solid #0D9488' : '1.5px solid #E2E8F0',
                                  background: isCurrent ? '#F0FDFA' : '#FFFFFF',
                                  boxShadow: isCurrent ? '0 0 0 3px rgba(13, 148, 136, 0.15)' : 'none',
                                  cursor: 'pointer',
                                  transition: 'all 0.15s ease',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '8px',
                                  flexShrink: 0
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <span style={{ fontSize: '11px', fontWeight: 700, color: isCurrent ? '#0D9488' : '#64748B', background: isCurrent ? '#CCFBF1' : '#F1F5F9', padding: '1px 6px', borderRadius: '4px' }}>
                                    Clip {idx + 1}
                                  </span>
                                  {!isViewAdmin && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteHubVideo(vid.id);
                                      }}
                                      style={{ background: 'none', border: 'none', color: '#EF4444', cursor: 'pointer', fontSize: '13px', padding: '2px' }}
                                      title="Delete this clip"
                                    >
                                      ✕
                                    </button>
                                  )}
                                </div>

                                <div style={{ fontWeight: 600, fontSize: '13px', color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {vid.title || `Wave Clip ${idx + 1}`}
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '4px' }}>
                                  <span style={{ fontSize: '11px', color: '#94A3B8' }}>{vid.uploadedAt || 'Ready'}</span>
                                  <button
                                    type="button"
                                    style={{
                                      background: isCurrent ? '#0D9488' : '#F1F5F9',
                                      color: isCurrent ? '#FFFFFF' : '#0F766E',
                                      border: 'none',
                                      borderRadius: '4px',
                                      padding: '3px 8px',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '3px'
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const hubStudents = Array.from(new Set(
                                        (selectedHubSession.sessions || []).map((s, idx) => {
                                          let guestOcc = 0;
                                          for (let j = 0; j < idx; j++) {
                                            if (selectedHubSession.sessions[j].is_guest || (selectedHubSession.sessions[j].guest_name && selectedHubSession.sessions[j].guest_name.trim())) {
                                              guestOcc++;
                                            }
                                          }
                                          const resInfo = resolveStudentAndGuestDisplay(s, allStudentsList, guestOcc);
                                          return resInfo?.displayName || (s.guest_name && s.guest_name.trim()) || s.student;
                                        }).filter(Boolean)
                                      ));
                                      if (hubStudents.length === 0 && selectedHubSession.student) hubStudents.push(selectedHubSession.student);
                                      const allHubUrls = hubVideos.map(v => v.url).filter(Boolean);
                                      const activeFirst = [vid.url, ...allHubUrls.filter(u => u !== vid.url)];
                                      const videoParamVal = activeFirst.length > 1 ? JSON.stringify(activeFirst) : (vid.url || '');
                                      navigate(`/analysis?video=${encodeURIComponent(videoParamVal)}&student=${encodeURIComponent(selectedHubSession.groupName || selectedHubSession.student || '')}&date=${encodeURIComponent(selectedHubSession.date || '')}&athletes=${encodeURIComponent(JSON.stringify(hubStudents))}`);
                                    }}
                                  >
                                    ▶ Analyze
                                  </button>
                                </div>
                              </div>
                            );
                          })}

                          {/* Quick Add More Card in Row */}
                          {!isViewAdmin && (
                            <div
                              onClick={() => hubVideoFileRef.current?.click()}
                              style={{
                                minWidth: '130px',
                                padding: '10px 12px',
                                borderRadius: '10px',
                                border: '1.5px dashed #0D9488',
                                background: '#F0FDFA',
                                cursor: 'pointer',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '6px',
                                flexShrink: 0,
                                color: '#0D9488',
                                fontSize: '12px',
                                fontWeight: 700
                              }}
                            >
                              <span style={{ fontSize: '20px', lineHeight: 1 }}>+</span>
                              <span>Add Video</span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Active Video Player */}
                    {(() => {
                      const activeVideo = hubVideos.find(v => v.id === hubActiveVideoId) || hubVideos[0];
                      if (!activeVideo) {
                        if (isViewAdmin) {
                          return (
                            <div style={{
                              border: '1.5px dashed #CBD5E1',
                              borderRadius: '16px',
                              padding: '40px 20px',
                              textAlign: 'center',
                              background: '#F8FAFC'
                            }}>
                              <div style={{
                                width: '58px',
                                height: '58px',
                                borderRadius: '50%',
                                background: '#E2E8F0',
                                color: '#64748B',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                margin: '0 auto 14px'
                              }}>
                                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M23 7l-7 5 7 5V7z" />
                                  <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                                </svg>
                              </div>
                              <div style={{ fontSize: '16px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                                No Video Footage Uploaded Yet
                              </div>
                              <p style={{ margin: 0, fontSize: '13px', color: '#64748B' }}>
                                Video recordings uploaded by coaches will appear here.
                              </p>
                            </div>
                          );
                        }
                        return (
                          /* Clean Dropzone when NO videos uploaded */
                          <div>
                            <div
                              style={{
                                border: '2px dashed #0D9488',
                                borderRadius: '16px',
                                padding: '40px 20px',
                                textAlign: 'center',
                                background: '#F0FDFA',
                                cursor: 'pointer',
                                transition: 'all 0.2s ease',
                                boxShadow: '0 2px 6px rgba(13, 148, 136, 0.05)'
                              }}
                              onClick={() => hubVideoFileRef.current?.click()}
                            >
                              <div
                                style={{
                                  width: '58px',
                                  height: '58px',
                                  borderRadius: '50%',
                                  background: '#0D948818',
                                  color: '#0D9488',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  margin: '0 auto 14px'
                                }}
                              >
                                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M23 7l-7 5 7 5V7z" />
                                  <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                                </svg>
                              </div>

                              <div style={{ fontSize: '18px', fontWeight: 700, color: '#0F172A', marginBottom: '6px', fontFamily: 'Outfit, sans-serif' }}>
                                {hubIsUploadingVideo ? `Uploading Video (${hubVideoUploadProgress}%)` : 'Click to Upload Multiple Wave Videos'}
                              </div>
                              <p style={{ margin: 0, fontSize: '13px', color: '#64748B' }}>
                                {hubIsUploadingVideo ? (hubVideoUploadStatus || 'Uploading in progress...') : 'Select one or multiple MP4, MOV, WebM clips from your device or camera'}
                              </p>
                              {hubIsUploadingVideo && (
                                <div style={{ width: '100%', maxWidth: '320px', margin: '14px auto 0' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', fontSize: '12.5px' }}>
                                    <span style={{ fontWeight: 600, color: '#0F172A' }}>Uploading...</span>
                                    <span style={{ fontWeight: 800, color: '#0284C7', fontFamily: 'monospace', fontSize: '14px' }}>{hubVideoUploadProgress}%</span>
                                  </div>
                                  <div style={{ width: '100%', height: '8px', background: '#E2E8F0', borderRadius: '999px', overflow: 'hidden' }}>
                                    <div
                                      style={{
                                        width: `${Math.max(1, hubVideoUploadProgress)}%`,
                                        height: '100%',
                                        background: 'linear-gradient(90deg, #0D9488 0%, #0284C7 100%)',
                                        borderRadius: '999px',
                                        transition: 'width 0.2s ease-out'
                                      }}
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                                ▶ Playing: {activeVideo.title}
                              </span>
                            </div>
                            {!isStudent && !isViewAdmin && (
                              <div style={{ display: 'flex', gap: '8px' }}>
                                <button
                                  type="button"
                                  className="ses-btn-secondary"
                                  style={{ padding: '6px 12px', fontSize: '12px' }}
                                  onClick={() => hubVideoFileRef.current?.click()}
                                  disabled={hubIsUploadingVideo}
                                >
                                  + Upload More Videos
                                </button>
                                <button
                                  type="button"
                                  style={{ background: '#FEE2E2', color: '#DC2626', border: '1px solid #FCA5A5', padding: '6px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                                  onClick={() => handleDeleteHubVideo(activeVideo.id)}
                                >
                                  🗑️ Remove Clip
                                </button>
                              </div>
                            )}
                          </div>

                          <div style={{ borderRadius: '12px', overflow: 'hidden', background: '#0F172A', border: '2px solid #334155', boxShadow: '0 8px 24px rgba(0,0,0,0.15)' }}>
                            <video key={activeVideo.url} src={activeVideo.url} controls style={{ width: '100%', maxHeight: '430px', display: 'block', objectFit: 'contain' }} />
                          </div>

                          {/* Direct Launch AI Analysis CTA */}
                          <div style={{ marginTop: '16px', background: '#F0FDFA', border: '1.5px solid #0D948840', borderRadius: '12px', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                            <div>
                              <div style={{ fontSize: '15px', fontWeight: 700, color: '#0F172A' }}>
                                🚀 Ready for AI Pose & Wave Analysis
                              </div>
                              <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                                Analyze pop-up speed, stance balance, wave trajectory & posture for <strong>{activeVideo.title}</strong>
                              </div>
                            </div>
                            <button
                              type="button"
                              className="ses-btn-primary"
                              style={{ padding: '9px 18px', fontSize: '13px' }}
                              onClick={() => {
                                const hubStudents = Array.from(new Set(
                                  (selectedHubSession.sessions || []).map((s, idx) => {
                                    let guestOcc = 0;
                                    for (let j = 0; j < idx; j++) {
                                      if (selectedHubSession.sessions[j].is_guest || (selectedHubSession.sessions[j].guest_name && selectedHubSession.sessions[j].guest_name.trim())) {
                                        guestOcc++;
                                      }
                                    }
                                    const resInfo = resolveStudentAndGuestDisplay(s, allStudentsList, guestOcc);
                                    return resInfo?.displayName || (s.guest_name && s.guest_name.trim()) || s.student;
                                  }).filter(Boolean)
                                ));
                                if (hubStudents.length === 0 && selectedHubSession.student) hubStudents.push(selectedHubSession.student);
                                const allHubUrls = hubVideos.map(v => v.url).filter(Boolean);
                                const activeFirst = [activeVideo.url, ...allHubUrls.filter(u => u !== activeVideo.url)];
                                const videoParamVal = activeFirst.length > 1 ? JSON.stringify(activeFirst) : (activeVideo.url || '');
                                navigate(`/analysis?video=${encodeURIComponent(videoParamVal)}&student=${encodeURIComponent(selectedHubSession.groupName || selectedHubSession.student || '')}&date=${encodeURIComponent(selectedHubSession.date || '')}&athletes=${encodeURIComponent(JSON.stringify(hubStudents))}`);
                              }}
                            >
                              Launch AI Video Analysis ↗
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* ─── TAB 3: ACTION PHOTOS & IMAGES (MULTIPLE GALLERY) ─── */}
                {hubActiveTab === 'photos' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    <input
                      ref={hubImageFileRef}
                      type="file"
                      accept="image/*"
                      multiple
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          handleHubImageUpload(e.target.files);
                        }
                      }}
                    />

                    {hubImages.length > 0 ? (
                      <div>
                        {/* Gallery Header */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '15px', fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>
                              📸 Session Photos ({hubImages.length})
                            </span>
                            <span style={{ fontSize: '12px', color: '#64748B' }}>
                              • Click photo to view fullscreen
                            </span>
                          </div>
                          {!isStudent && !isViewAdmin && (
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button
                                type="button"
                                className="ses-btn-secondary"
                                style={{ padding: '6px 14px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
                                onClick={() => hubImageFileRef.current?.click()}
                                disabled={hubIsUploadingImage}
                              >
                                <span>+</span> Upload More Photos
                              </button>
                              <button
                                type="button"
                                style={{ background: '#FEE2E2', color: '#DC2626', border: '1px solid #FCA5A5', padding: '6px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                onClick={() => {
                                  const targetId = hubActiveImageId || hubImages[0]?.id;
                                  if (targetId) handleDeleteHubImage(targetId);
                                }}
                              >
                                🗑️ Remove Photo
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Active Hero Image */}
                        {(() => {
                          const activePhoto = hubImages.find(img => img.id === hubActiveImageId) || hubImages[0];
                          if (!activePhoto) return null;
                          const activeIdx = hubImages.findIndex(img => img.id === activePhoto.id);
                          return (
                            <div>
                              <div
                                style={{
                                  borderRadius: '14px',
                                  overflow: 'hidden',
                                  border: '2px solid #334155',
                                  background: '#0F172A',
                                  height: '380px',
                                  display: 'flex',
                                  justifyContent: 'center',
                                  alignItems: 'center',
                                  cursor: 'pointer',
                                  position: 'relative',
                                  boxShadow: '0 8px 24px rgba(0,0,0,0.15)'
                                }}
                                onClick={() => setHubZoomImage(activePhoto.url)}
                                title="Click to view full screen"
                              >
                                <img
                                  src={activePhoto.url}
                                  alt={activePhoto.title || 'Session Action Shot'}
                                  style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                                />
                                <div style={{
                                  position: 'absolute',
                                  bottom: '12px',
                                  left: '14px',
                                  background: 'rgba(15, 23, 42, 0.75)',
                                  backdropFilter: 'blur(6px)',
                                  color: '#FFFFFF',
                                  padding: '4px 10px',
                                  borderRadius: '6px',
                                  fontSize: '12px',
                                  fontWeight: 600
                                }}>
                                  Photo {activeIdx + 1} of {hubImages.length} • {activePhoto.title}
                                </div>
                                <div style={{
                                  position: 'absolute',
                                  top: '12px',
                                  right: '12px',
                                  background: 'rgba(15, 23, 42, 0.75)',
                                  backdropFilter: 'blur(6px)',
                                  color: '#FFFFFF',
                                  padding: '4px 8px',
                                  borderRadius: '6px',
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}>
                                  🔍 Click to Zoom
                                </div>
                              </div>

                              {/* Multiple Photos Thumbnails Strip */}
                              <div style={{ marginTop: '14px' }}>
                                <div style={{ fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                  Gallery Thumbnails ({hubImages.length})
                                </div>
                                <div style={{ display: 'flex', gap: '10px', overflowX: 'auto', paddingBottom: '6px' }}>
                                  {hubImages.map((img, idx) => {
                                    const isSelected = (hubActiveImageId === img.id) || (!hubActiveImageId && idx === 0);
                                    return (
                                      <div
                                        key={img.id || idx}
                                        style={{
                                          width: '76px',
                                          height: '58px',
                                          flexShrink: 0,
                                          borderRadius: '8px',
                                          overflow: 'hidden',
                                          cursor: 'pointer',
                                          border: isSelected ? '2.5px solid #0D9488' : '1.5px solid #CBD5E1',
                                          position: 'relative',
                                          background: '#0F172A',
                                          boxShadow: isSelected ? '0 0 0 2px rgba(13, 148, 136, 0.3)' : 'none',
                                          transition: 'all 0.15s ease'
                                        }}
                                        onClick={() => {
                                          setHubActiveImageId(img.id);
                                          setHubImageUrl(img.url);
                                        }}
                                      >
                                        <img src={img.url} alt={img.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                        {!isStudent && !isViewAdmin && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleDeleteHubImage(img.id);
                                            }}
                                            style={{
                                              position: 'absolute',
                                              top: '2px',
                                              right: '2px',
                                              background: 'rgba(239, 68, 68, 0.9)',
                                              color: '#FFFFFF',
                                              border: 'none',
                                              borderRadius: '50%',
                                              width: '18px',
                                              height: '18px',
                                              fontSize: '11px',
                                              fontWeight: 800,
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              cursor: 'pointer',
                                              padding: 0
                                            }}
                                            title="Delete this photo"
                                          >
                                            ×
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })}

                                  {/* Quick Add Thumbnail Card */}
                                  {!isStudent && !isViewAdmin && (
                                    <div
                                      style={{
                                        width: '76px',
                                        height: '58px',
                                        flexShrink: 0,
                                        borderRadius: '8px',
                                        border: '1.5px dashed #0D9488',
                                        background: '#F0FDFA',
                                        color: '#0D9488',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        cursor: 'pointer',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        gap: '2px'
                                      }}
                                      onClick={() => hubImageFileRef.current?.click()}
                                      title="Add more photos"
                                    >
                                      <span style={{ fontSize: '16px', lineHeight: 1 }}>+</span>
                                      <span>Add</span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      isViewAdmin ? (
                        <div style={{
                          border: '1.5px dashed #CBD5E1',
                          borderRadius: '16px',
                          padding: '36px 20px',
                          textAlign: 'center',
                          background: '#F8FAFC'
                        }}>
                          <div style={{
                            width: '56px',
                            height: '56px',
                            borderRadius: '50%',
                            background: '#E2E8F0',
                            color: '#64748B',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            margin: '0 auto 14px'
                          }}>
                            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                              <circle cx="8.5" cy="8.5" r="1.5" />
                              <polyline points="21 15 16 10 5 21" />
                            </svg>
                          </div>
                          <div style={{ fontSize: '16px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                            No Session Photos Uploaded Yet
                          </div>
                          <p style={{ margin: 0, fontSize: '13px', color: '#64748B' }}>
                            Photos taken during the session will appear here once uploaded by coaches.
                          </p>
                        </div>
                      ) : (
                        /* Clean Dropzone for Uploading Multiple Images */
                        <div>
                          <div
                            style={{
                              border: '2px dashed #0284C7',
                              borderRadius: '16px',
                              padding: '36px 20px',
                              textAlign: 'center',
                              background: '#F0F9FF',
                              cursor: 'pointer',
                              transition: 'all 0.2s ease',
                              boxShadow: '0 2px 6px rgba(2, 132, 199, 0.05)'
                            }}
                            onClick={() => hubImageFileRef.current?.click()}
                          >
                            <div
                              style={{
                                width: '56px',
                                height: '56px',
                                borderRadius: '50%',
                                background: '#0284C718',
                                color: '#0284C7',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                margin: '0 auto 14px'
                              }}
                            >
                              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                                <circle cx="8.5" cy="8.5" r="1.5" />
                                <polyline points="21 15 16 10 5 21" />
                              </svg>
                            </div>

                            <div style={{ fontSize: '17px', fontWeight: 700, color: '#0F172A', marginBottom: '6px', fontFamily: 'Outfit, sans-serif' }}>
                              {hubIsUploadingImage ? 'Uploading Photos…' : 'Click to Upload Multiple Session Photos'}
                            </div>
                            <p style={{ margin: 0, fontSize: '13px', color: '#64748B' }}>
                              {hubIsUploadingImage ? 'Processing photo files...' : 'Select multiple JPG, PNG, WebP photos taken during the session'}
                            </p>
                            {hubIsUploadingImage && (
                              <div style={{ marginTop: '12px' }}>
                                <div className="ses-spinner" style={{ width: '26px', height: '26px', margin: '0 auto' }} />
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* ─── TAB 4: COACH NOTES & OBJECTIVES ─── */}
                {hubActiveTab === 'notes' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {/* Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '15px', fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>
                          📝 Coach Feedback, Wave Counts & Tactical Briefing
                        </label>
                        <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748B' }}>
                          {isStudent || isViewAdmin ? 'Performance metrics and tactical advice from coach' : 'Fill in session wave count and evaluate performance with 1 to 10 scores'}
                        </p>
                      </div>
                      {!isStudent && !isViewAdmin && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '11px', color: '#0D9488', fontWeight: 700, background: '#F0FDFA', border: '1px solid #99F6E4', padding: '3px 8px', borderRadius: '6px' }}>
                            Interactive Scoring Mode
                          </span>
                        </div>
                      )}
                      {isViewAdmin && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 700, background: '#F1F5F9', border: '1px solid #CBD5E1', padding: '3px 8px', borderRadius: '6px' }}>
                            👁️ View-Only Mode
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Interactive Athlete Selector for Group Sessions (Always visible cards with 1-click switching) */}
                    {(() => {
                      const rawSessions = selectedHubSession?.sessions || [];
                      if (rawSessions.length <= 1) return null;

                      // Deduplicate duplicate student & guest rows consistently with Students tab
                      const isGenericGuestName = (g) => {
                        const low = (g || '').trim().toLowerCase();
                        return !low || low === 'guest' || /^guest\s*#?\d*$/.test(low) || low === 'accompanying guest';
                      };
                      const orderedNotesList = [...rawSessions].sort((a, b) => {
                        const aG = Boolean(a.is_guest || (a.guest_name && a.guest_name.trim()));
                        const bG = Boolean(b.is_guest || (b.guest_name && b.guest_name.trim()));
                        if (aG && bG) {
                          return (isGenericGuestName(a.guest_name) ? 1 : 0) - (isGenericGuestName(b.guest_name) ? 1 : 0);
                        }
                        return 0;
                      });
                      const seenAthleteKeys = new Set();
                      const seenGuestKeys = new Set();
                      const dedupedSessions = [];
                      orderedNotesList.forEach(s => {
                        const isGuestRow = Boolean(s.is_guest || (s.guest_name && s.guest_name.trim()));
                        if (isGuestRow) {
                          const prevG = dedupedSessions.filter(prevS =>
                            Boolean(prevS.is_guest || (prevS.guest_name && prevS.guest_name.trim())) &&
                            ((s.student_id != null && prevS.student_id != null && String(prevS.student_id) === String(s.student_id)) ||
                              ((prevS.student || '').trim().toLowerCase() === (s.student || '').trim().toLowerCase()))
                          );
                          const resolved = resolveStudentAndGuestDisplay(s, allStudentsList, prevG.length, prevG.map(p => (p.guest_name || '').trim()).filter(Boolean));
                          const rawG = (s.guest_name || '').trim().toLowerCase();
                          const dispG = (resolved?.displayName || rawG || '').trim().toLowerCase();
                          const gKeyDisp = dispG ? `guest_${s.student_id || '0'}_${dispG}` : '';
                          const gKeyRaw = rawG && !isGenericGuestName(rawG) ? `guest_${s.student_id || '0'}_${rawG}` : '';
                          if ((gKeyDisp && seenGuestKeys.has(gKeyDisp)) || (gKeyRaw && seenGuestKeys.has(gKeyRaw))) return;
                          if (gKeyDisp) seenGuestKeys.add(gKeyDisp);
                          if (gKeyRaw) seenGuestKeys.add(gKeyRaw);
                          dedupedSessions.push(s);
                          return;
                        }
                        const k = s.student_id ? `id_${s.student_id}` : `name_${(s.student || s.student_name || '').toLowerCase().trim()}`;
                        if (!k || k === 'name_') { dedupedSessions.push(s); return; }
                        if (seenAthleteKeys.has(k)) return;
                        seenAthleteKeys.add(k);
                        dedupedSessions.push(s);
                      });

                      const activeStudentId = hubSelectedStudentId || dedupedSessions[0]?.id;
                      const activeAthleteObj = dedupedSessions.find(s => s.id === activeStudentId) || dedupedSessions[0];
                      const activeAthleteIdx = dedupedSessions.findIndex(s => s.id === activeAthleteObj?.id);
                      const activeAthletePrevOcc = activeAthleteObj ? dedupedSessions.slice(0, activeAthleteIdx >= 0 ? activeAthleteIdx : 0).filter(prevS =>
                        Boolean(prevS.is_guest || (prevS.guest_name && prevS.guest_name.trim())) &&
                        ((activeAthleteObj.student_id != null && prevS.student_id != null && String(prevS.student_id) === String(activeAthleteObj.student_id)) ||
                          ((prevS.student || '').trim().toLowerCase() === (activeAthleteObj.student || '').trim().toLowerCase()))
                      ).length : 0;
                      const activeAthleteRes = activeAthleteObj ? resolveStudentAndGuestDisplay(activeAthleteObj, allStudentsList, activeAthletePrevOcc) : null;
                      const isActiveGuest = Boolean(activeAthleteRes?.isGuest || activeAthleteObj?.is_guest || (activeAthleteObj?.guest_name && activeAthleteObj.guest_name.trim()));
                      const activeAthleteName = isActiveGuest
                        ? (activeAthleteRes?.displayName || activeAthleteObj?.guest_name || 'Guest')
                        : (activeAthleteRes?.displayName || activeAthleteObj?.student || activeAthleteObj?.student_name || 'Athlete');

                      return (
                        <div style={{
                          background: 'linear-gradient(135deg, #F0FDFA 0%, #F8FAFC 100%)',
                          border: '1.5px solid #0D9488',
                          borderRadius: '16px',
                          padding: '16px 18px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '12px',
                          boxShadow: '0 4px 16px rgba(13, 148, 136, 0.08)'
                        }}>
                          {/* Header */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <div style={{
                                width: '36px',
                                height: '36px',
                                borderRadius: '10px',
                                background: 'linear-gradient(135deg, #0D9488 0%, #0284C7 100%)',
                                color: '#FFFFFF',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '17px',
                                fontWeight: 700,
                                flexShrink: 0
                              }}>
                                👥
                              </div>
                              <div>
                                <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span>Athletes in this Session ({dedupedSessions.length}):</span>
                                </div>
                                <div style={{ fontSize: '12px', color: '#64748B' }}>
                                  Click any athlete to view &amp; record their specific wave count and feedback
                                </div>
                              </div>
                            </div>

                            <div style={{
                              fontSize: '12px',
                              fontWeight: 700,
                              color: '#0F766E',
                              background: '#CCFBF1',
                              padding: '4px 12px',
                              borderRadius: '20px',
                              border: '1px solid #99F6E4',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px'
                            }}>
                              <span>Active:</span>
                              <span style={{ color: '#134E4A' }}>
                                {activeAthleteName}
                                {isActiveGuest && (
                                  <span style={{ fontSize: '11px', fontWeight: 600, color: '#0F766E', marginLeft: '6px' }}>
                                    (Guest{activeAthleteRes?.parentName ? ` of ${activeAthleteRes.parentName}` : ''})
                                  </span>
                                )}
                              </span>
                            </div>
                          </div>

                          {/* Athlete Selector Chips / Tabs (Uniform Equal Size Grid) */}
                          <div style={{
                            display: 'grid',
                            gridTemplateColumns: dedupedSessions.length <= 4
                              ? `repeat(${dedupedSessions.length}, minmax(0, 1fr))`
                              : 'repeat(auto-fit, minmax(200px, 1fr))',
                            gap: '10px',
                            width: '100%',
                            alignItems: 'stretch'
                          }}>
                            {dedupedSessions.map((s, idx) => {
                              const isSelected = s.id === activeStudentId;
                              const sObj = hubStudentNotesMap[s.id];
                              const hasFeedback = Boolean(sObj && (sObj.score || sObj.waveCount || sObj.whatDidWell || sObj.whatToImprove));

                              const prevGuestRows = dedupedSessions
                                .slice(0, idx)
                                .filter(prevS =>
                                  Boolean(prevS.is_guest || (prevS.guest_name && prevS.guest_name.trim())) &&
                                  ((s.student_id != null && prevS.student_id != null && String(prevS.student_id) === String(s.student_id)) ||
                                    ((prevS.student || '').trim().toLowerCase() === (s.student || '').trim().toLowerCase()))
                                );
                              const prevGuestOcc = prevGuestRows.length;
                              const prevUsedGuestNames = prevGuestRows
                                .map(prevS => (prevS.guest_name || '').trim())
                                .filter(Boolean);

                              const resInfo = resolveStudentAndGuestDisplay(s, allStudentsList, prevGuestOcc, prevUsedGuestNames);
                              const isGuestRow = Boolean(resInfo.isGuest || s.is_guest || (s.guest_name && s.guest_name.trim()));
                              const thisGuestNum = isGuestRow
                                ? dedupedSessions.slice(0, idx + 1).filter(prevS => Boolean(prevS.is_guest || (prevS.guest_name && prevS.guest_name.trim()))).length
                                : 0;
                              const studentDisplayName = isGuestRow
                                ? (resInfo.displayName || s.guest_name || 'Guest')
                                : (resInfo.displayName || s.student || s.student_name || `Student ${idx + 1}`);

                              const studentInitials = studentDisplayName.trim().split(/\s+/).map(p => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || (isGuestRow ? 'G' : 'ST');
                              const currentLvl = hubStudentLevelMap[s.id] || resInfo.level || s.level || 'Beginner';
                              const bMeta = BADGE_LEVELS.find(b => b.label.toLowerCase() === normalizeBadgeLevel(currentLvl).toLowerCase()) || BADGE_LEVELS[0];

                              return (
                                <button
                                  key={s.id || idx}
                                  type="button"
                                  onClick={() => handleSelectHubStudent(s.id)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '10px',
                                    padding: '8px 12px',
                                    borderRadius: '12px',
                                    border: isSelected ? '2px solid #0D9488' : '1.5px solid #CBD5E1',
                                    background: isSelected ? 'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)' : '#FFFFFF',
                                    color: isSelected ? '#FFFFFF' : '#1E293B',
                                    cursor: 'pointer',
                                    fontWeight: 700,
                                    fontSize: '13.5px',
                                    boxShadow: isSelected ? '0 4px 14px rgba(13, 148, 136, 0.32)' : '0 1px 3px rgba(0,0,0,0.04)',
                                    transition: 'all 0.18s ease',
                                    textAlign: 'left',
                                    width: '100%',
                                    minWidth: 0,
                                    minHeight: '56px',
                                    boxSizing: 'border-box'
                                  }}
                                  onMouseEnter={e => {
                                    if (!isSelected) {
                                      e.currentTarget.style.borderColor = '#0D9488';
                                      e.currentTarget.style.background = '#F0FDFA';
                                      e.currentTarget.style.transform = 'translateY(-1px)';
                                    }
                                  }}
                                  onMouseLeave={e => {
                                    if (!isSelected) {
                                      e.currentTarget.style.borderColor = '#CBD5E1';
                                      e.currentTarget.style.background = '#FFFFFF';
                                      e.currentTarget.style.transform = 'translateY(0)';
                                    }
                                  }}
                                >
                                  {/* Avatar Circle */}
                                  <div style={{
                                    width: '28px',
                                    height: '28px',
                                    borderRadius: '50%',
                                    background: isSelected
                                      ? '#FFFFFF'
                                      : (isGuestRow ? 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)' : 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)'),
                                    color: isSelected ? (isGuestRow ? '#B45309' : '#0D9488') : '#FFFFFF',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '11px',
                                    fontWeight: 800,
                                    flexShrink: 0
                                  }}>
                                    {studentInitials}
                                  </div>

                                  {/* Student Name & Details */}
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, flex: 1, overflow: 'hidden' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                                      <span style={{
                                        fontSize: '13.5px',
                                        fontWeight: 800,
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis'
                                      }} title={isGuestRow && resInfo.parentName ? `${studentDisplayName} (Guest of ${resInfo.parentName})` : studentDisplayName}>
                                        {studentDisplayName}
                                      </span>
                                      {isGuestRow && (
                                        <span style={{
                                          fontSize: '10px',
                                          fontWeight: 800,
                                          padding: '1px 6px',
                                          borderRadius: '6px',
                                          background: isSelected ? 'rgba(255,255,255,0.28)' : '#FEF3C7',
                                          color: isSelected ? '#FFFFFF' : '#92400E',
                                          border: isSelected ? '1px solid rgba(255,255,255,0.45)' : '1px solid #FDE68A',
                                          flexShrink: 0,
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '3px'
                                        }} title={resInfo.parentName ? `Guest of ${resInfo.parentName}` : 'Guest'}>
                                          👥 Guest #{thisGuestNum}
                                        </span>
                                      )}
                                    </div>
                                    {isGuestRow && resInfo.parentName && (
                                      <span style={{
                                        fontSize: '10.5px',
                                        fontWeight: 500,
                                        color: isSelected ? 'rgba(255,255,255,0.88)' : '#64748B',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis'
                                      }}>
                                        Guest of <strong style={{ color: isSelected ? '#FFFFFF' : '#334155' }}>{resInfo.parentName}</strong>
                                      </span>
                                    )}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, justifyContent: 'space-between' }}>
                                      <span style={{
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        opacity: isSelected ? 1 : 0.85,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '3px',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        minWidth: 0
                                      }} title={bMeta.label}>
                                        <span style={{ flexShrink: 0 }}>{bMeta.icon}</span>
                                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{bMeta.label}</span>
                                      </span>
                                      {hasFeedback ? (
                                        <span style={{
                                          fontSize: '10px',
                                          fontWeight: 700,
                                          padding: '1px 6px',
                                          borderRadius: '6px',
                                          background: isSelected ? '#10B981' : '#DCFCE7',
                                          color: isSelected ? '#FFFFFF' : '#15803D',
                                          flexShrink: 0
                                        }}>
                                          ✓ Evaluated
                                        </span>
                                      ) : (
                                        <span style={{
                                          fontSize: '10px',
                                          fontWeight: 600,
                                          opacity: 0.6,
                                          flexShrink: 0
                                        }}>
                                          Pending
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* ─── CONDITIONAL: STUDENT / VIEW ADMIN (REPORT CARD) vs COACH VIEW (INTERACTIVE EDITING) ─── */}
                    {isStudent || isViewAdmin ? (
                      /* ─── STUDENT & VIEW ADMIN PERFORMANCE REPORT CARD (READ-ONLY) ─── */
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>

                        {/* Student Current Badge Progression Badge */}
                        {(() => {
                          const currentStdLvl = hubStudentLevelMap[hubSelectedStudentId || selectedHubSession?.sessions?.[0]?.id || selectedHubSession?.id] || selectedHubSession?.level || 'Beginner';
                          const stdBadgeMeta = BADGE_LEVELS.find(b => b.label.toLowerCase() === normalizeBadgeLevel(currentStdLvl).toLowerCase()) || BADGE_LEVELS[0];
                          return (
                            <div style={{
                              background: 'linear-gradient(135deg, #F0FDFA 0%, #FFFFFF 100%)',
                              border: `1.5px solid ${stdBadgeMeta.border}`,
                              borderRadius: '14px',
                              padding: '14px 18px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '12px',
                              boxShadow: '0 2px 8px rgba(13, 148, 136, 0.08)'
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <span style={{ fontSize: '26px' }}>{stdBadgeMeta.icon}</span>
                                <div>
                                  <div style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span>Current Surfing Badge:</span>
                                    <span style={{ color: stdBadgeMeta.color }}>{stdBadgeMeta.badge} ({stdBadgeMeta.label})</span>
                                  </div>
                                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                                    Skill Rank {stdBadgeMeta.rank} of 5 • Certified by Coach
                                  </div>
                                </div>
                              </div>
                              <div style={{
                                fontSize: '12px',
                                fontWeight: 800,
                                color: stdBadgeMeta.color,
                                background: stdBadgeMeta.bg,
                                border: `1px solid ${stdBadgeMeta.border}`,
                                padding: '4px 12px',
                                borderRadius: '20px'
                              }}>
                                Rank {stdBadgeMeta.rank} / 5
                              </div>
                            </div>
                          );
                        })()}

                        {/* Overall Session Evaluation Banner */}
                        <div
                          style={{
                            background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)',
                            borderRadius: '16px',
                            padding: '18px 22px',
                            color: '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '16px',
                            boxShadow: '0 6px 20px rgba(15, 23, 42, 0.12)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                            <div
                              style={{
                                width: '48px',
                                height: '48px',
                                borderRadius: '14px',
                                background: 'linear-gradient(135deg, #0D9488 0%, #0284C7 100%)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '24px',
                                flexShrink: 0,
                                boxShadow: '0 4px 12px rgba(13, 148, 136, 0.35)'
                              }}
                            >
                              🏄‍♂️
                            </div>
                            <div>
                              <div style={{ fontSize: '11px', fontWeight: 800, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.6px' }}>
                                Session Evaluation
                              </div>
                              <h3 style={{ margin: '2px 0 0', fontSize: '17px', fontWeight: 800, color: '#FFFFFF', fontFamily: 'Outfit, sans-serif' }}>
                                Performance & Coach Tactical Feedback
                              </h3>
                              {(() => {
                                const activeStudentObj = selectedHubSession?.sessions?.find(s => s.id === (hubSelectedStudentId || selectedHubSession?.sessions?.[0]?.id)) || selectedHubSession;
                                const isG = Boolean(activeStudentObj?.is_guest || (activeStudentObj?.guest_name && activeStudentObj.guest_name.trim()));
                                const activeStudentName = isG
                                  ? (activeStudentObj?.guest_name || 'Guest')
                                  : (activeStudentObj?.student || activeStudentObj?.student_name || selectedHubSession?.student || 'Athlete');
                                return (
                                  <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: '#CBD5E1' }}>
                                    Athlete: <strong style={{ color: '#38BDF8' }}>{activeStudentName}</strong>
                                    {isG && (
                                      <span style={{ color: '#FCD34D', marginLeft: '6px', fontSize: '11px', fontWeight: 700 }}>
                                        (Guest{activeStudentObj?.student ? ` of ${activeStudentObj.student}` : ''})
                                      </span>
                                    )}
                                    {' '}• Coach: <strong>{selectedHubSession?.coach || selectedHubSession?.instructor || 'Instructor'}</strong>
                                  </p>
                                );
                              })()}
                            </div>
                          </div>

                          {/* Wave Count & Technique Score Metric Boxes */}
                          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                            <div
                              style={{
                                background: 'rgba(255, 255, 255, 0.08)',
                                border: '1px solid rgba(255, 255, 255, 0.18)',
                                borderRadius: '12px',
                                padding: '10px 18px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '12px'
                              }}
                            >
                              <span style={{ fontSize: '26px' }}>🌊</span>
                              <div>
                                <div style={{ fontSize: '11px', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                                  Waves Caught
                                </div>
                                <div style={{ fontSize: '20px', fontWeight: 900, color: '#38BDF8', fontFamily: 'Outfit, sans-serif' }}>
                                  {parseInt(hubWaveCount) > 0 ? `${hubWaveCount} Waves` : '0 Logged'}
                                </div>
                              </div>
                            </div>

                            <div
                              style={{
                                background: 'rgba(255, 255, 255, 0.08)',
                                border: '1px solid rgba(255, 255, 255, 0.18)',
                                borderRadius: '12px',
                                padding: '10px 18px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '12px'
                              }}
                            >
                              <span style={{ fontSize: '26px' }}>⭐</span>
                              <div>
                                <div style={{ fontSize: '11px', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                                  Coach Score
                                </div>
                                <div style={{ fontSize: '20px', fontWeight: 900, color: '#FCD34D', fontFamily: 'Outfit, sans-serif' }}>
                                  {hubScore ? `${hubScore} / 10` : 'Not Rated'}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* SECTION 1: What You Did Well */}
                        <div
                          style={{
                            background: '#FFFFFF',
                            border: '1.5px solid #86EFAC',
                            borderRadius: '16px',
                            padding: '18px 20px',
                            boxShadow: '0 4px 14px rgba(16, 185, 129, 0.07)'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: '#DCFCE7', color: '#15803D', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                                🌟
                              </div>
                              <div>
                                <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>
                                  What You Did Well
                                </h4>
                                <span style={{ fontSize: '12px', color: '#64748B' }}>Strengths & Key Highlights</span>
                              </div>
                            </div>
                          </div>

                          {/* Coach Comments */}
                          {hubWhatDidWell ? (
                            <div
                              style={{
                                background: '#F0FDF4',
                                border: '1.5px solid #BBF7D0',
                                borderLeft: '5px solid #10B981',
                                borderRadius: '12px',
                                padding: '16px 20px',
                                position: 'relative'
                              }}
                            >
                              <div style={{ fontSize: '11px', fontWeight: 800, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span>💬</span>
                                <span>Coach Remarks</span>
                              </div>
                              <p style={{ margin: 0, fontSize: '15px', color: '#0F172A', lineHeight: '1.6', fontWeight: 600 }}>
                                "{hubWhatDidWell}"
                              </p>
                            </div>
                          ) : (
                            <div
                              style={{
                                background: '#F8FAFC',
                                border: '1.5px dashed #CBD5E1',
                                borderRadius: '12px',
                                padding: '16px',
                                textAlign: 'center',
                                color: '#64748B',
                                fontSize: '13.5px'
                              }}
                            >
                              No positive remarks recorded yet by coach for this session.
                            </div>
                          )}
                        </div>

                        {/* SECTION 2: What to Improve */}
                        <div
                          style={{
                            background: '#FFFFFF',
                            border: '1.5px solid #FDBA74',
                            borderRadius: '16px',
                            padding: '18px 20px',
                            boxShadow: '0 4px 14px rgba(234, 88, 12, 0.07)'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: '#FFEDD5', color: '#C2410C', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                                🎯
                              </div>
                              <div>
                                <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>
                                  What to Improve
                                </h4>
                                <span style={{ fontSize: '12px', color: '#64748B' }}>Target Focus Areas & Technique Advice</span>
                              </div>
                            </div>
                          </div>

                          {/* Coach Comments */}
                          {hubWhatToImprove ? (
                            <div
                              style={{
                                background: '#FFF7ED',
                                border: '1.5px solid #FED7AA',
                                borderLeft: '5px solid #EA580C',
                                borderRadius: '12px',
                                padding: '16px 20px',
                                position: 'relative'
                              }}
                            >
                              <div style={{ fontSize: '11px', fontWeight: 800, color: '#C2410C', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span>🎯</span>
                                <span>Coaching Advice</span>
                              </div>
                              <p style={{ margin: 0, fontSize: '15px', color: '#0F172A', lineHeight: '1.6', fontWeight: 600 }}>
                                "{hubWhatToImprove}"
                              </p>
                            </div>
                          ) : (
                            <div
                              style={{
                                background: '#F8FAFC',
                                border: '1.5px dashed #CBD5E1',
                                borderRadius: '12px',
                                padding: '16px',
                                textAlign: 'center',
                                color: '#64748B',
                                fontSize: '13.5px'
                              }}
                            >
                              No improvement areas recorded yet by coach.
                            </div>
                          )}
                        </div>

                      </div>
                    ) : (
                      /* ─── COACH EDITING & SCORING VIEW ─── */
                      <>
                        {/* ─── CARD 0: SURFING LEVEL (CLEAN & COMPACT) ─── */}
                        {(() => {
                          const activeStudentSessionId = hubSelectedStudentId || (selectedHubSession?.sessions ? selectedHubSession.sessions[0]?.id : selectedHubSession?.id);
                          const activeSessionObj = (selectedHubSession?.sessions && selectedHubSession.sessions.length > 0)
                            ? (selectedHubSession.sessions.find(s => s.id === activeStudentSessionId) || selectedHubSession.sessions[0])
                            : selectedHubSession;
                          const rawActiveLevel = hubStudentLevelMap[activeStudentSessionId] || activeSessionObj?.level || activeSessionObj?.type || 'Beginner';
                          const activeBadgeNorm = normalizeBadgeLevel(rawActiveLevel);
                          const activeBadgeMeta = BADGE_LEVELS.find(b => b.label.toLowerCase() === activeBadgeNorm.toLowerCase()) || BADGE_LEVELS[0];
                          const activeRank = activeBadgeMeta.rank; // 1 to 5
                          const canDowngrade = activeRank > 1;
                          const canUpgrade = activeRank < 5;

                          return (
                            <div style={{
                              background: '#FFFFFF',
                              border: '1.5px solid #E2E8F0',
                              borderRadius: '14px',
                              padding: '14px 18px',
                              boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                            }}>
                              {/* Header: Title + Current Badge Pill + Downgrade/Upgrade Buttons */}
                              <div style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                marginBottom: '10px',
                                flexWrap: 'wrap',
                                gap: '8px'
                              }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span style={{ fontSize: '16px' }}>🏄</span> Surfing Level:
                                  </span>
                                  <span style={{
                                    fontSize: '11.5px',
                                    fontWeight: 700,
                                    color: activeBadgeMeta.color,
                                    background: activeBadgeMeta.bg,
                                    border: `1px solid ${activeBadgeMeta.border}`,
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}>
                                    <span>{activeBadgeMeta.icon}</span>
                                    <span>{activeBadgeMeta.label} ({activeBadgeMeta.badge} Badge)</span>
                                  </span>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <button
                                    type="button"
                                    disabled={!canDowngrade}
                                    onClick={() => handleDowngradeStudentLevel(activeStudentSessionId)}
                                    title={canDowngrade ? `Downgrade to ${BADGE_LEVELS[activeRank - 2].label}` : 'Minimum level'}
                                    style={{
                                      padding: '5px 10px',
                                      borderRadius: '7px',
                                      fontSize: '11.5px',
                                      fontWeight: 700,
                                      border: '1px solid #CBD5E1',
                                      background: canDowngrade ? '#F8FAFC' : '#F1F5F9',
                                      color: canDowngrade ? '#334155' : '#94A3B8',
                                      cursor: canDowngrade ? 'pointer' : 'not-allowed',
                                      opacity: canDowngrade ? 1 : 0.5,
                                      transition: 'all 0.15s ease'
                                    }}
                                  >
                                    ▼ Downgrade
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!canUpgrade}
                                    onClick={() => handleUpgradeStudentLevel(activeStudentSessionId)}
                                    title={canUpgrade ? `Upgrade to ${BADGE_LEVELS[activeRank].label}` : 'Maximum level'}
                                    style={{
                                      padding: '5px 12px',
                                      borderRadius: '7px',
                                      fontSize: '11.5px',
                                      fontWeight: 700,
                                      border: canUpgrade ? '1px solid #0D9488' : '1px solid #E2E8F0',
                                      background: canUpgrade ? '#0D9488' : '#F1F5F9',
                                      color: canUpgrade ? '#FFFFFF' : '#94A3B8',
                                      cursor: canUpgrade ? 'pointer' : 'not-allowed',
                                      opacity: canUpgrade ? 1 : 0.5,
                                      transition: 'all 0.15s ease'
                                    }}
                                  >
                                    ▲ Upgrade
                                  </button>
                                </div>
                              </div>

                              {/* 5 Compact Level Pills (Uniform Equal Size Grid) */}
                              <div className="ses-hub-level-grid" style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                                gap: '8px',
                                width: '100%'
                              }}>
                                {BADGE_LEVELS.map(lvl => {
                                  const isCurrent = lvl.rank === activeRank;
                                  return (
                                    <button
                                      key={lvl.badge}
                                      type="button"
                                      onClick={() => handleSetStudentLevel(activeStudentSessionId, lvl.label)}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '6px',
                                        padding: '7px 8px',
                                        borderRadius: '8px',
                                        border: isCurrent ? `2px solid ${lvl.border}` : '1.5px solid #E2E8F0',
                                        background: isCurrent ? lvl.bg : '#F8FAFC',
                                        color: isCurrent ? lvl.color : '#475569',
                                        fontWeight: isCurrent ? 800 : 600,
                                        fontSize: '12px',
                                        cursor: 'pointer',
                                        boxShadow: isCurrent ? `0 2px 6px ${lvl.border}33` : 'none',
                                        transition: 'all 0.15s ease',
                                        width: '100%',
                                        minWidth: 0,
                                        boxSizing: 'border-box',
                                        whiteSpace: 'nowrap'
                                      }}
                                    >
                                      <span style={{ flexShrink: 0 }}>{lvl.icon}</span>
                                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{lvl.label}</span>
                                      {isCurrent && (
                                        <span style={{
                                          fontSize: '9px',
                                          fontWeight: 800,
                                          background: lvl.border,
                                          color: '#FFFFFF',
                                          padding: '1px 5px',
                                          borderRadius: '4px',
                                          marginLeft: '2px',
                                          letterSpacing: '0.3px',
                                          flexShrink: 0
                                        }}>
                                          CURRENT
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}

                        {/* CARD 1: Coach Technique Score (1 to 10) */}
                        <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderRadius: '14px', padding: '16px 18px', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '4px' }}>
                            <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ fontSize: '16px' }}>⭐</span> Coach Technique Score:
                            </span>
                            <span style={{ fontSize: '12px', color: '#64748B' }}>Score out of 10 (Reflects directly in milestone story share)</span>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => {
                                const curr = parseInt(hubScore, 10) || 1;
                                handleUpdateNotesField({ score: Math.max(1, curr - 1).toString() });
                              }}
                              style={{
                                width: '36px',
                                height: '36px',
                                borderRadius: '8px',
                                border: '1.5px solid #CBD5E1',
                                background: '#F8FAFC',
                                fontSize: '18px',
                                fontWeight: 700,
                                color: '#334155',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                userSelect: 'none'
                              }}
                              title="Decrease score by 1"
                            >
                              −
                            </button>

                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <input
                                type="number"
                                min="1"
                                max="10"
                                placeholder="8"
                                value={hubScore}
                                onChange={(e) => {
                                  let val = e.target.value;
                                  if (val !== '') {
                                    const num = parseInt(val, 10);
                                    if (!isNaN(num)) val = Math.min(10, Math.max(1, num)).toString();
                                  }
                                  handleUpdateNotesField({ score: val });
                                }}
                                style={{
                                  width: '72px',
                                  height: '36px',
                                  padding: '0 10px',
                                  border: '1.5px solid #F59E0B',
                                  borderRadius: '8px',
                                  fontSize: '16px',
                                  fontWeight: 800,
                                  color: '#B45309',
                                  textAlign: 'center',
                                  background: '#FFFBEB',
                                  boxSizing: 'border-box'
                                }}
                              />
                              <span style={{ fontSize: '13px', fontWeight: 800, color: '#94A3B8' }}>/ 10</span>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                const curr = parseInt(hubScore, 10) || 0;
                                handleUpdateNotesField({ score: Math.min(10, curr + 1).toString() });
                              }}
                              style={{
                                width: '36px',
                                height: '36px',
                                borderRadius: '8px',
                                border: '1.5px solid #CBD5E1',
                                background: '#F8FAFC',
                                fontSize: '18px',
                                fontWeight: 700,
                                color: '#334155',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                userSelect: 'none'
                              }}
                              title="Increase score by 1"
                            >
                              +
                            </button>

                            <div style={{ display: 'flex', gap: '6px', marginLeft: '6px', flexWrap: 'wrap' }}>
                              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(sc => (
                                <button
                                  key={sc}
                                  type="button"
                                  onClick={() => handleUpdateNotesField({ score: sc.toString() })}
                                  style={{
                                    padding: '5px 10px',
                                    borderRadius: '6px',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    border: hubScore === sc.toString() ? '1.5px solid #F59E0B' : '1px solid #E2E8F0',
                                    background: hubScore === sc.toString() ? '#F59E0B' : '#F8FAFC',
                                    color: hubScore === sc.toString() ? '#FFFFFF' : '#475569',
                                    cursor: 'pointer'
                                  }}
                                >
                                  {sc}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* CARD 2: Wave Count */}
                        <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderRadius: '14px', padding: '16px 18px', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                            <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ fontSize: '16px' }}>🌊</span> Wave Count:
                            </span>
                            <span style={{ fontSize: '12px', color: '#64748B' }}>
                              Number of waves caught
                            </span>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => {
                                const curr = parseInt(hubWaveCount) || 0;
                                handleUpdateNotesField({ waveCount: Math.max(0, curr - 1).toString() });
                              }}
                              style={{
                                width: '36px',
                                height: '36px',
                                borderRadius: '8px',
                                border: '1.5px solid #CBD5E1',
                                background: '#F8FAFC',
                                fontSize: '18px',
                                fontWeight: 700,
                                color: '#334155',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                userSelect: 'none'
                              }}
                              title="Decrease wave count"
                            >
                              −
                            </button>

                            <input
                              type="number"
                              min="0"
                              max="100"
                              placeholder="0"
                              value={hubWaveCount}
                              onChange={(e) => handleUpdateNotesField({ waveCount: e.target.value })}
                              style={{
                                width: '90px',
                                height: '36px',
                                padding: '0 10px',
                                border: '1.5px solid #0D9488',
                                borderRadius: '8px',
                                fontSize: '16px',
                                fontWeight: 800,
                                color: '#0F766E',
                                textAlign: 'center',
                                background: '#F0FDFA',
                                boxSizing: 'border-box'
                              }}
                            />

                            <button
                              type="button"
                              onClick={() => {
                                const curr = parseInt(hubWaveCount) || 0;
                                handleUpdateNotesField({ waveCount: (curr + 1).toString() });
                              }}
                              style={{
                                width: '36px',
                                height: '36px',
                                borderRadius: '8px',
                                border: '1.5px solid #CBD5E1',
                                background: '#F8FAFC',
                                fontSize: '18px',
                                fontWeight: 700,
                                color: '#334155',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                userSelect: 'none'
                              }}
                              title="Increase wave count"
                            >
                              +
                            </button>

                            <div style={{ display: 'flex', gap: '6px', marginLeft: '6px', flexWrap: 'wrap' }}>
                              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(cnt => (
                                <button
                                  key={cnt}
                                  type="button"
                                  onClick={() => handleUpdateNotesField({ waveCount: cnt.toString() })}
                                  style={{
                                    padding: '5px 10px',
                                    borderRadius: '6px',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    border: hubWaveCount === cnt.toString() ? '1.5px solid #0D9488' : '1px solid #E2E8F0',
                                    background: hubWaveCount === cnt.toString() ? '#0D9488' : '#F8FAFC',
                                    color: hubWaveCount === cnt.toString() ? '#FFFFFF' : '#475569',
                                    cursor: 'pointer'
                                  }}
                                >
                                  {cnt}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* CARD 2: What You did Well */}
                        <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderRadius: '14px', padding: '16px 18px', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ fontSize: '16px' }}>🌟</span> What You did Well:
                            </span>
                          </div>

                          <input
                            type="text"
                            placeholder="e.g. Good Take off (Pop Up), clean bottom turn..."
                            value={hubWhatDidWell}
                            onChange={(e) => handleUpdateNotesField({ whatDidWell: e.target.value })}
                            style={{
                              width: '100%',
                              padding: '10px 14px',
                              border: '1.5px solid #CBD5E1',
                              borderRadius: '8px',
                              fontSize: '14px',
                              color: '#0F172A',
                              boxSizing: 'border-box',
                              background: '#FFFFFF',
                              outline: 'none'
                            }}
                          />
                        </div>

                        {/* CARD 3: What to Improve */}
                        <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderRadius: '14px', padding: '16px 18px', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ fontSize: '16px' }}>🎯</span> What to Improve:
                            </span>
                          </div>

                          <input
                            type="text"
                            placeholder="e.g. Paddling Strength, head position, wave anticipation..."
                            value={hubWhatToImprove}
                            onChange={(e) => handleUpdateNotesField({ whatToImprove: e.target.value })}
                            style={{
                              width: '100%',
                              padding: '10px 14px',
                              border: '1.5px solid #CBD5E1',
                              borderRadius: '8px',
                              fontSize: '14px',
                              color: '#0F172A',
                              boxSizing: 'border-box',
                              background: '#FFFFFF',
                              outline: 'none'
                            }}
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom Sticky Action Footer */}
              <div
                className="ses-hub-footer"
                style={{
                  padding: '14px 24px',
                  background: '#F8FAFC',
                  borderTop: '1px solid #E2E8F0',
                  borderRadius: '0 0 16px 16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px'
                }}
              >
                {(() => {
                  const rawHubList = (selectedHubSession?.isGroup && selectedHubSession?.sessions)
                    ? selectedHubSession.sessions
                    : (selectedHubSession ? [selectedHubSession] : []);
                  const seenIds = new Set();
                  const uniqueHubList = rawHubList.filter(s => {
                    if (!s || seenIds.has(s.id)) return false;
                    seenIds.add(s.id);
                    return true;
                  });
                  let evalCount = 0;
                  uniqueHubList.forEach(s => {
                    const obj = (s.id === hubSelectedStudentId)
                      ? { score: hubScore, waveCount: hubWaveCount, whatDidWell: hubWhatDidWell, whatToImprove: hubWhatToImprove }
                      : hubStudentNotesMap[s.id];
                    if (obj && (obj.score || obj.waveCount || obj.whatDidWell || obj.whatToImprove)) {
                      evalCount += 1;
                    }
                  });
                  const pendCount = Math.max(0, uniqueHubList.length - evalCount);
                  const canCompleteNow = pendCount === 0 && evalCount > 0 && hubStatus !== 'Completed';
                  const canSaveNow = hubHasChanges || canCompleteNow;

                  return (
                    <>
                      <div className="ses-hub-footer-left" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {uniqueHubList.length > 0 && (
                          <span className="ses-hub-eval-pill" style={{
                            fontSize: '12px',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '5px 11px',
                            borderRadius: '8px',
                            background: pendCount === 0 ? '#ECFDF5' : '#FFFBEB',
                            color: pendCount === 0 ? '#047857' : '#B45309',
                            border: `1px solid ${pendCount === 0 ? '#A7F3D0' : '#FDE68A'}`
                          }}>
                            <span>✓ {evalCount} Evaluated</span>
                            <span style={{ opacity: 0.45 }}>•</span>
                            <span>{pendCount === 0 ? 'All Done' : `⏳ ${pendCount} Pending`}</span>
                          </span>
                        )}
                        {hubSaveSuccess ? (
                          <span style={{ color: '#0D9488', fontWeight: 600, fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#F0FDFA', border: '1px solid #99F6E4', padding: '6px 12px', borderRadius: '8px' }}>
                            ✓ All changes saved successfully!
                          </span>
                        ) : canManageSessions ? (
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                              type="button"
                              className="ses-btn-secondary"
                              style={{ padding: '6px 14px', fontSize: '12px', background: '#FFFFFF', border: '1px solid #CBD5E1', color: '#475569', borderRadius: '8px' }}
                              onClick={() => handleOpenEditSession(selectedHubSession)}
                            >
                              Edit Session
                            </button>
                            <button
                              type="button"
                              style={{ padding: '6px 14px', fontSize: '12px', background: '#FEF2F2', border: '1px solid #FECACA', color: '#EF4444', borderRadius: '8px', cursor: 'pointer', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              onClick={() => {
                                if (selectedHubSession.isGroup) {
                                  handleDeleteGroupSessions(selectedHubSession);
                                } else {
                                  const targetSessionId = selectedHubSession.sessions ? selectedHubSession.sessions[0]?.id : selectedHubSession.id;
                                  handleDeleteSingleSession(targetSessionId, selectedHubSession.student);
                                }
                                closeSessionHub();
                              }}
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                                <polyline points="3 6 5 6 21 6"></polyline>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2 2v2"></path>
                              </svg>
                              Delete
                            </button>
                          </div>
                        ) : null}
                      </div>

                      <div className="ses-hub-footer-right" style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          style={{ padding: '7px 16px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#475569', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}
                          onClick={closeSessionHub}
                          disabled={hubIsSaving}
                        >
                          Close
                        </button>

                        {!isStudent && !isViewAdmin && (
                          <button
                            type="button"
                            style={{
                              padding: '8px 20px',
                              borderRadius: '8px',
                              border: 'none',
                              background: (hubSaveSuccess && !canSaveNow) ? '#10B981' : (canSaveNow ? '#0D9488' : '#CBD5E1'),
                              color: (hubSaveSuccess || canSaveNow) ? '#FFFFFF' : '#64748B',
                              fontWeight: 700,
                              fontSize: '13px',
                              cursor: canSaveNow ? 'pointer' : 'default',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              transition: 'all 0.25s ease',
                              boxShadow: (hubSaveSuccess && !canSaveNow) ? '0 2px 10px rgba(16, 185, 129, 0.35)' : (canSaveNow ? '0 2px 10px rgba(13, 148, 136, 0.3)' : 'none')
                            }}
                            onClick={canSaveNow ? handleSaveHubChanges : undefined}
                            disabled={hubIsSaving || (!canSaveNow && !hubSaveSuccess)}
                          >
                            {hubIsSaving ? (
                              <>
                                <span className="ses-spinner" style={{ width: '13px', height: '13px', borderWidth: '2px', display: 'inline-block' }} />
                                Saving…
                              </>
                            ) : (hubSaveSuccess && !canSaveNow) ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                                Auto-Saved
                              </span>
                            ) : canCompleteNow ? (
                              'Save & Complete'
                            ) : (
                              'Save Changes'
                            )}
                          </button>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* Zoom Photo Lightbox */}
        {hubZoomImage && (
          <div className="ses-modal-overlay" style={{ zIndex: 1200 }} onClick={() => setHubZoomImage(null)}>
            <div style={{ position: 'relative', maxWidth: '90vw', maxHeight: '90vh' }} onClick={(e) => e.stopPropagation()}>
              <button
                style={{
                  position: 'absolute',
                  top: '-15px',
                  right: '-15px',
                  background: '#FFFFFF',
                  border: 'none',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  fontSize: '16px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 4px 10px rgba(0,0,0,0.3)'
                }}
                onClick={() => setHubZoomImage(null)}
              >
                ✕
              </button>
              <img src={hubZoomImage} alt="Zoomed" style={{ maxWidth: '90vw', maxHeight: '85vh', borderRadius: '12px', display: 'block' }} />
            </div>
          </div>
        )}

        {/* Group Video Upload Modal */}
        {showGroupVideoModal && selectedGroupForVideo && (
          <div className="ses-modal-overlay" onClick={() => setShowGroupVideoModal(false)}>
            <div className="ses-modal-box" style={{ maxWidth: '480px', padding: '24px' }} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#0D948815', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0D9488' }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M23 7l-7 5 7 5V7z" /><rect x="1" y="5" width="15" height="14" rx="2" ry="2" /></svg>
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0F172A' }}>Upload Group Video</h3>
                    <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748B' }}>
                      Select 1 video file for <strong>{selectedGroupForVideo.sessions.length} students</strong> in {selectedGroupForVideo.groupName}
                    </p>
                  </div>
                </div>
                <button style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#94A3B8', fontSize: '20px' }} onClick={() => setShowGroupVideoModal(false)}>✕</button>
              </div>

              {/* Clean File Upload Dropzone */}
              <input
                ref={groupFileInputRef}
                type="file"
                accept="video/*"
                style={{ display: 'none' }}
                onChange={handleGroupFileSelect}
              />

              <div
                style={{
                  border: '2px dashed #0D9488',
                  borderRadius: '12px',
                  padding: '28px 16px',
                  textAlign: 'center',
                  background: '#F0FDFA',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  marginBottom: '20px'
                }}
                onClick={() => groupFileInputRef.current?.click()}
              >
                <div style={{
                  width: '50px',
                  height: '50px',
                  borderRadius: '50%',
                  background: '#0D948818',
                  color: '#0D9488',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px'
                }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                </div>

                <div style={{ fontSize: '15px', fontWeight: 700, color: '#0F172A', marginBottom: '4px' }}>
                  {selectedGroupFile ? selectedGroupFile.name : 'Click to Upload Video File'}
                </div>
                <p style={{ margin: 0, fontSize: '12px', color: '#64748B' }}>
                  {selectedGroupFile
                    ? `${(selectedGroupFile.size / (1024 * 1024)).toFixed(1)} MB · Ready to attach`
                    : 'Select video (MP4, MOV, WebM) from your device'}
                </p>
              </div>

              {/* Video Preview if file selected or video exists */}
              {groupVideoInput.trim() && (
                <div style={{ marginBottom: '20px', borderRadius: '10px', overflow: 'hidden', background: '#0F172A', border: '1px solid #334155' }}>
                  <video src={groupVideoInput} controls style={{ width: '100%', maxHeight: '180px', display: 'block' }} />
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#475569', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}
                  onClick={() => setShowGroupVideoModal(false)}
                  disabled={isSavingGroupVideo}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  style={{ padding: '9px 18px', borderRadius: '8px', border: 'none', background: 'linear-gradient(135deg, #0D9488 0%, #0284C7 100%)', color: '#FFFFFF', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
                  onClick={handleSaveGroupVideo}
                  disabled={isSavingGroupVideo || !groupVideoInput.trim()}
                >
                  {isSavingGroupVideo ? `Uploading Video (${groupVideoUploadProgress}%)…` : `Upload & Save for ${selectedGroupForVideo.sessions.length} Students`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Enhanced Pro Calendar Modal (Assigned Sessions & Group Rosters Only) */}
        {showCalendarModal && (
          <div className="ses-modal-overlay" onClick={() => { setShowCalendarModal(false); setSelectedSessionDetail(null); }}>
            <div className="ses-modal-box ses-cal-main-modal" onClick={(e) => e.stopPropagation()}>
              {/* Modal Topbar */}
              <div className="ses-modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div className="ses-modal-icon-badge">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0D9488" strokeWidth="2.5">
                      <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                      <line x1="16" y1="2" x2="16" y2="6"></line>
                      <line x1="8" y1="2" x2="8" y2="6"></line>
                      <line x1="3" y1="10" x2="21" y2="10"></line>
                    </svg>
                  </div>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '20px', fontFamily: 'Outfit, sans-serif', color: '#050B1A', fontWeight: 700 }}>
                      Surf Sessions Calendar & Roster
                    </h2>
                    <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748B' }}>
                      Visual schedule of assigned training sessions, groups & student rosters
                    </p>
                  </div>
                </div>

                <button className="ses-modal-close" onClick={() => { setShowCalendarModal(false); setSelectedSessionDetail(null); }}>✕</button>
              </div>

              {/* Modal Body */}
              <div className="ses-modal-content-scroll">

                {/* MONTHLY INTERACTIVE CALENDAR VIEW */}
                <div className="ses-cal-month-view">
                  {/* Month Navigator Header */}
                  {(() => {
                    const MONTH_CODES_LIST = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                    const currentMonthCode = MONTH_CODES_LIST[month];
                    const isCurrentMonthActive = !activeOperatingMonths || activeOperatingMonths.length === 0 || activeOperatingMonths.includes(currentMonthCode);

                    return (
                      <>
                        <div className="ses-cal-nav-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                          <div className="ses-cal-month-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span>{MONTH_NAMES[month]} {year}</span>
                            <span style={{
                              fontSize: '11px',
                              fontWeight: 800,
                              padding: '2px 8px',
                              borderRadius: '12px',
                              background: isCurrentMonthActive ? '#F0FDF4' : '#FFFBEB',
                              color: isCurrentMonthActive ? '#15803D' : '#B45309',
                              border: isCurrentMonthActive ? '1px solid #BBF7D0' : '1px solid #FDE68A',
                              textTransform: 'uppercase',
                              letterSpacing: '0.4px'
                            }}>
                              {isCurrentMonthActive ? '✓ Active Season' : '🏖️ Off-Season'}
                            </span>
                            {/* Coach Badge if Coach logged in */}
                            {isCoach && !isHeadCoach && (
                              <span style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: '12px',
                                background: '#E0F2FE',
                                color: '#0369A1',
                                border: '1px solid #BAE6FD',
                                textTransform: 'uppercase',
                                letterSpacing: '0.3px'
                              }}>
                                🏄 Coach: {loggedInCoach?.name || currentUser?.name || 'Assigned Groups'}
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            {/* Coach Filter Dropdown for Admin */}
                            {(!isCoach || isHeadCoach) && !isStudent && (
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>Coach:</label>
                                <select
                                  value={instructorFilter}
                                  onChange={(e) => setInstructorFilter(e.target.value)}
                                  style={{
                                    fontSize: '12px',
                                    padding: '4px 8px',
                                    borderRadius: '8px',
                                    border: '1px solid #CBD5E1',
                                    background: instructorFilter !== 'All' ? '#E6F9F5' : '#FFF',
                                    color: instructorFilter !== 'All' ? '#0D9488' : '#0F172A',
                                    fontWeight: instructorFilter !== 'All' ? 700 : 500,
                                    cursor: 'pointer',
                                    outline: 'none'
                                  }}
                                >
                                  <option value="All">All Coaches</option>
                                  {availableInstructors.map(name => (
                                    <option key={name} value={name}>{name}</option>
                                  ))}
                                </select>
                              </div>
                            )}
                            <button className="ses-cal-nav-btn" onClick={handlePrevMonth}>‹ Prev</button>
                            <button
                              className="ses-cal-nav-btn"
                              onClick={() => {
                                const todayIso = getTodayYYYYMMDD();
                                setCurrentDate(new Date());
                                setSelectedCalendarDate(todayIso);
                              }}
                            >
                              Active Month
                            </button>
                            <button className="ses-cal-nav-btn" onClick={handleNextMonth}>Next ›</button>
                          </div>
                        </div>

                        {!isCurrentMonthActive && (
                          <div style={{
                            background: '#FFFBEB',
                            border: '1.5px solid #FCD34D',
                            borderRadius: '10px',
                            padding: '10px 14px',
                            marginBottom: '14px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '10px',
                            fontSize: '12.5px',
                            color: '#92400E'
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ fontSize: '18px' }}>🏖️</span>
                              <div>
                                <strong>Off-Season Notice:</strong> {effectiveSchool || 'This school'} is configured as off-season / closed during <strong>{MONTH_NAMES[month]}</strong>.
                                <span style={{ display: 'block', fontSize: '11.5px', color: '#B45309', marginTop: '2px' }}>
                                  Active Operating Months: <strong>{activeOperatingMonths.join(', ')}</strong>.
                                </span>
                              </div>
                            </div>
                            <span style={{
                              fontSize: '11px',
                              fontWeight: 800,
                              background: '#FEF3C7',
                              color: '#B45309',
                              border: '1px solid #FDE68A',
                              padding: '4px 8px',
                              borderRadius: '6px',
                              whiteSpace: 'nowrap'
                            }}>
                              Off-Season
                            </span>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {/* Weekday Names Header */}
                  <div className="ses-cal-grid-header">
                    {DAYS_OF_WEEK.map(d => (
                      <div key={d} className="ses-cal-grid-th">{d}</div>
                    ))}
                  </div>

                  {/* Days Matrix */}
                  {(() => {
                    const todayObj = new Date();
                    const todayISO = `${todayObj.getFullYear()}-${String(todayObj.getMonth() + 1).padStart(2, '0')}-${String(todayObj.getDate()).padStart(2, '0')}`;

                    return (
                      <div className="ses-cal-days-grid">
                        {/* Blank pads for start of month */}
                        {Array.from({ length: firstDayIndex }).map((_, i) => (
                          <div key={`pad-${i}`} className="ses-cal-day-cell empty"></div>
                        ))}

                        {/* Day cells */}
                        {Array.from({ length: daysInMonth }).map((_, i) => {
                          const dayNum = i + 1;
                          const cellISO = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                          const daySessions = sessionsByISO[cellISO] || [];
                          const isSelected = selectedCalendarDate && (normalizeToYYYYMMDD(selectedCalendarDate) === cellISO);
                          const hasSessions = daySessions.length > 0;
                          const isToday = cellISO === todayISO;
                          const isPastDate = cellISO < todayISO;

                          // Group day sessions by Time Slot and by Groups within each slot
                          const slotMap = new Map();

                          daySessions.forEach(s => {
                            const t = (s.time || 'Unscheduled').trim();
                            if (!slotMap.has(t)) {
                              slotMap.set(t, {
                                time: t,
                                groups: {},
                                ungroupedCount: 0,
                                totalStudents: 0
                              });
                            }
                            const slotData = slotMap.get(t);
                            slotData.totalStudents++;

                            const grp = s.group_name || (s.notes && s.notes.includes(' - Automated') ? s.notes.split(' - Automated')[0].trim() : null);
                            if (grp) {
                              slotData.groups[grp] = (slotData.groups[grp] || 0) + 1;
                            } else {
                              slotData.ungroupedCount++;
                            }
                          });

                          const sortedSlots = Array.from(slotMap.values()).sort((a, b) => {
                            if (a.time === 'Unscheduled') return 1;
                            if (b.time === 'Unscheduled') return -1;
                            return parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time);
                          });

                          const totalSlotsCount = sortedSlots.length;
                          const totalGroupsCount = sortedSlots.reduce((sum, slot) => sum + Object.keys(slot.groups).length, 0);

                          return (
                            <div
                              key={dayNum}
                              className={`ses-cal-day-cell ${isSelected ? 'selected' : ''} ${hasSessions ? 'has-sessions' : ''} ${isToday ? 'today' : ''} ${isPastDate ? 'past-date' : ''}`}
                              style={{
                                backgroundColor: isToday
                                  ? '#F0F9FF'
                                  : isSelected
                                    ? '#F0FDFA'
                                    : isPastDate
                                      ? '#FAFAFA'
                                      : '#FFFFFF',
                                borderColor: isToday
                                  ? '#3B82F6'
                                  : isSelected
                                    ? '#0D9488'
                                    : isPastDate
                                      ? '#E2E8F0'
                                      : (hasSessions ? '#CBD5E1' : '#E2E8F0'),
                                boxShadow: isToday
                                  ? '0 0 0 2px rgba(59, 130, 246, 0.25), 0 2px 8px rgba(0,0,0,0.04)'
                                  : isSelected
                                    ? '0 0 0 2px rgba(13, 148, 136, 0.2), 0 2px 8px rgba(0,0,0,0.04)'
                                    : '0 1px 3px rgba(0,0,0,0.03)',
                                borderRadius: '12px',
                                padding: '10px 10px 8px',
                                minHeight: '275px',
                                opacity: isPastDate && !hasSessions ? 0.75 : 1,
                                cursor: 'pointer',
                                transition: 'all 0.2s ease',
                                display: 'flex',
                                flexDirection: 'column'
                              }}
                              title={isPastDate ? `${cellISO} (Past Date)` : `Date: ${cellISO}`}
                              onClick={() => {
                                setSelectedCalendarDate(cellISO);
                                if (!isStudent) {
                                  setSelectedDayDetailsModal(cellISO);
                                  setDayModalSlotFilter('All');
                                } else {
                                  const mySession = (calendarScopedSessions || []).find(s => normalizeToYYYYMMDD(s.date) === cellISO);
                                  if (mySession) {
                                    setSelectedHubSession(mySession);
                                  }
                                }
                              }}
                            >
                              <div className="ses-cal-day-num" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span style={{
                                    fontFamily: "'Outfit', sans-serif",
                                    fontSize: '14px',
                                    fontWeight: (isToday || hasSessions || isSelected) ? 800 : 600,
                                    color: isToday ? '#FFFFFF' : isSelected ? '#0D9488' : isPastDate ? '#94A3B8' : '#0F172A',
                                    width: isToday ? '24px' : 'auto',
                                    height: isToday ? '24px' : 'auto',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    borderRadius: isToday ? '50%' : '0',
                                    background: isToday ? '#2563EB' : 'transparent',
                                  }}>
                                    {dayNum}
                                  </span>
                                  {(() => {
                                    const cellMonthCode = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month];
                                    const isCellMonthActive = !activeOperatingMonths || activeOperatingMonths.length === 0 || activeOperatingMonths.includes(cellMonthCode);
                                    if (!isCellMonthActive && !hasSessions) {
                                      return (
                                        <span style={{
                                          fontSize: '9px',
                                          fontWeight: 700,
                                          background: '#F1F5F9',
                                          color: '#94A3B8',
                                          padding: '1px 5px',
                                          borderRadius: '4px',
                                          border: '1px solid #E2E8F0',
                                          letterSpacing: '0.2px'
                                        }}>
                                          Off-Season
                                        </span>
                                      );
                                    }
                                    return null;
                                  })()}
                                </div>

                                {hasSessions && (
                                  <div
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      background: isToday ? '#EFF6FF' : '#F1F5F9',
                                      color: isToday ? '#1D4ED8' : '#334155',
                                      border: `1px solid ${isToday ? '#BFDBFE' : '#E2E8F0'}`,
                                      padding: '2px 8px',
                                      fontSize: '11px',
                                      fontWeight: 800,
                                      borderRadius: '9999px',
                                      letterSpacing: '-0.1px',
                                      whiteSpace: 'nowrap',
                                      flexShrink: 0
                                    }}
                                    title={`${totalSlotsCount} Time Slots, ${totalGroupsCount} Groups, ${daySessions.length} Surfers`}
                                  >
                                    <span>⚡ {totalSlotsCount} {totalSlotsCount === 1 ? 'Slot' : 'Slots'}</span>
                                    <span style={{ color: '#94A3B8' }}>•</span>
                                    <span style={{ color: isToday ? '#2563EB' : '#0D9488' }}>{totalGroupsCount} {totalGroupsCount === 1 ? 'Grp' : 'Grps'}</span>
                                  </div>
                                )}
                                {isPastDate && !hasSessions && (
                                  <span style={{ fontSize: '11px', color: '#CBD5E1', fontWeight: 600 }}>Past</span>
                                )}
                              </div>

                              {/* Slot Rows with Groups per Slot */}
                              <div
                                className="ses-cal-day-events"
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '6px',
                                  flex: 1,
                                  overflowY: 'auto',
                                  maxHeight: '195px',
                                  paddingRight: '2px'
                                }}
                              >
                                {sortedSlots.map((slot, sIdx) => {
                                  const grpList = Object.entries(slot.groups)
                                    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
                                  const numGroups = grpList.length;

                                  const slotMins = parseTimeToMinutes(slot.time);
                                  const isAfternoon = slotMins >= 720;
                                  const accentColor = isToday ? '#2563EB' : isAfternoon ? '#6366F1' : '#0D9488';
                                  const lightBg = isToday ? '#F8FAFC' : '#FFFFFF';
                                  const displayTime = slot.time.includes(' - ') ? slot.time.split(' - ')[0].trim() : slot.time;

                                  return (
                                    <div
                                      key={slot.time || sIdx}
                                      className="ses-cal-slot-box"
                                      style={{
                                        background: lightBg,
                                        border: '1px solid #E2E8F0',
                                        borderLeft: `3px solid ${accentColor}`,
                                        borderRadius: '8px',
                                        padding: '6px 8px',
                                        boxShadow: '0 1px 3px rgba(15, 23, 42, 0.03)',
                                        cursor: 'pointer',
                                        transition: 'all 0.18s cubic-bezier(0.16, 1, 0.3, 1)'
                                      }}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedCalendarDate(cellISO);
                                        if (!isStudent) {
                                          setSelectedDayDetailsModal(cellISO);
                                          setDayModalSlotFilter(slot.time);
                                        } else {
                                          const mySession = (calendarScopedSessions || []).find(s => normalizeToYYYYMMDD(s.date) === cellISO);
                                          if (mySession) {
                                            setSelectedHubSession(mySession);
                                          }
                                        }
                                      }}
                                      title={`Slot ${slot.time}: ${numGroups} ${numGroups === 1 ? 'Group' : 'Groups'} (${slot.totalStudents} surfers). Click to open roster.`}
                                    >
                                      {/* Slot Top Bar: Time on left, Group count badge on right */}
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: numGroups > 0 ? '5px' : '0' }}>
                                        <span style={{
                                          fontSize: '11.5px',
                                          fontWeight: 800,
                                          color: '#0F172A',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '4px',
                                          whiteSpace: 'nowrap',
                                          letterSpacing: '-0.2px'
                                        }}>
                                          <span style={{ fontSize: '11px' }}>⏰</span> {displayTime}
                                        </span>
                                        <span style={{
                                          fontSize: '10px',
                                          fontWeight: 800,
                                          background: isAfternoon ? '#EEF2FF' : '#F0FDFA',
                                          color: isAfternoon ? '#4F46E5' : '#0D9488',
                                          border: `1px solid ${isAfternoon ? '#C7D2FE' : '#99F6E4'}`,
                                          padding: '1.5px 6px',
                                          borderRadius: '5px',
                                          whiteSpace: 'nowrap',
                                          flexShrink: 0
                                        }}>
                                          {numGroups} {numGroups === 1 ? 'Group' : 'Groups'}
                                        </span>
                                      </div>

                                      {/* Groups in this slot */}
                                      {numGroups > 0 && (
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', alignItems: 'center' }}>
                                          {grpList.slice(0, 3).map(([gName, count]) => (
                                            <span
                                              key={gName}
                                              style={{
                                                fontSize: '10px',
                                                fontWeight: 700,
                                                background: '#F8FAFC',
                                                color: '#334155',
                                                border: '1px solid #E2E8F0',
                                                padding: '1.5px 6px',
                                                borderRadius: '4px',
                                                whiteSpace: 'nowrap',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '3px'
                                              }}
                                            >
                                              <span>🏄</span>
                                              <span>{gName.replace(/^Group\s+/i, 'G-')}</span>
                                              <span style={{ color: '#64748B', fontWeight: 600 }}>({count})</span>
                                            </span>
                                          ))}
                                          {numGroups > 3 && (
                                            <span
                                              style={{
                                                fontSize: '9.5px',
                                                fontWeight: 800,
                                                color: isAfternoon ? '#4F46E5' : '#0D9488',
                                                background: isAfternoon ? '#EEF2FF' : '#F0FDFA',
                                                border: `1px solid ${isAfternoon ? '#C7D2FE' : '#99F6E4'}`,
                                                padding: '1.5px 6px',
                                                borderRadius: '4px',
                                                whiteSpace: 'nowrap'
                                              }}
                                              title={`${numGroups - 3} more groups in this slot`}
                                            >
                                              +{numGroups - 3} more
                                            </span>
                                          )}
                                        </div>
                                      )}

                                      {/* Ungrouped in this slot */}
                                      {slot.ungroupedCount > 0 && (
                                        <div style={{ fontSize: '9.5px', color: '#D97706', fontWeight: 700, marginTop: '3px', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                          <span>⚠️</span> {slot.ungroupedCount} ungrouped
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>

                              {/* Quick + Create Button in Date Box */}
                              {canManageSessions && (
                                <button
                                  type="button"
                                  className="ses-cal-add-btn"
                                  style={{
                                    marginTop: 'auto',
                                    width: '100%',
                                    height: '26px',
                                    padding: '0 8px',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    borderRadius: '7px',
                                    border: isSelected ? '1px solid #0D9488' : '1px dashed #CBD5E1',
                                    background: isSelected ? '#0D9488' : '#F8FAFC',
                                    color: isSelected ? '#FFFFFF' : '#64748B',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '4px',
                                    transition: 'all 0.15s ease'
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedCalendarDate(cellISO);
                                    setScheduleModalInitialDate(cellISO);
                                    setShowScheduleModal(true);
                                  }}
                                  title={`Click to schedule session on ${cellISO}`}
                                >
                                  + Create
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* Selected Date Details Roster Section (Embedded below calendar) */}
                  {selectedCalendarDate && (
                    <div className="ses-cal-day-drawer" style={{ marginTop: '24px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{ background: '#0D9488', color: '#FFFFFF', padding: '6px 10px', borderRadius: '8px', fontSize: '16px' }}>
                            📅
                          </div>
                          <div>
                            <h3 style={{ margin: 0, fontSize: '16px', color: '#0F172A', fontWeight: 700 }}>
                              {formatCalendarLongDate(selectedCalendarDate)}
                            </h3>
                            <span style={{ fontSize: '12px', color: '#64748B' }}>
                              {activeDaySessions.length} total student{activeDaySessions.length === 1 ? '' : 's'} scheduled
                            </span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          {canManageSessions && (
                            <button
                              type="button"
                              className="ses-btn-primary"
                              style={{ padding: '6px 12px', fontSize: '12px' }}
                              onClick={() => {
                                setScheduleModalInitialDate(selectedCalendarDate);
                                setShowScheduleModal(true);
                              }}
                            >
                              + Schedule on this Date
                            </button>
                          )}
                          <button
                            type="button"
                            className="ses-btn-secondary"
                            style={{ padding: '6px 10px', fontSize: '12px' }}
                            onClick={() => {
                              setDateFilter(selectedCalendarDate);
                              setDateRange({
                                startDate: selectedCalendarDate,
                                endDate: selectedCalendarDate,
                                preset: selectedCalendarDate === getTodayYYYYMMDD() ? 'today' : 'custom'
                              });
                              setShowCalendarModal(false);
                            }}
                          >
                            Filter in Table →
                          </button>
                        </div>
                      </div>

                      {activeDaySessions.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '28px 16px', background: '#FFFFFF', borderRadius: '10px', border: '1px dashed #CBD5E1', color: '#64748B' }}>
                          <div style={{ fontSize: '24px', marginBottom: '6px' }}>🏄‍♂️</div>
                          <div style={{ fontWeight: 600, color: '#334155' }}>No surf sessions scheduled on this date</div>
                          <div style={{ fontSize: '12px', marginTop: '2px', marginBottom: canManageSessions ? '14px' : '0' }}>Click "+ Schedule on this Date" to organize training groups.</div>
                          {canManageSessions && (
                            <button
                              type="button"
                              className="ses-btn-primary"
                              style={{ margin: '0 auto', padding: '7px 16px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                              onClick={() => {
                                setScheduleModalInitialDate(selectedCalendarDate);
                                setShowScheduleModal(true);
                              }}
                            >
                              <span>➕</span> Schedule Session on this Date
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="ses-cal-drawer-cards">
                          {activeDayGroups.groupedList.map(grp => (
                            <div
                              key={grp.key || grp.groupName}
                              className="ses-cal-drawer-item"
                              style={{ cursor: 'default' }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                                <div>
                                  <h4 style={{ margin: '0 0 2px', fontSize: '15px', color: '#0F172A', fontWeight: 700 }}>
                                    🏄‍♂️ {grp.groupName}
                                  </h4>
                                  <span style={{ fontSize: '12px', color: '#0D9488', fontWeight: 600 }}>
                                    ⏰ {grp.time}
                                  </span>
                                </div>
                                <span
                                  className="ses-status-pill"
                                  style={{
                                    backgroundColor: statusBg(grp),
                                    color: statusColor(grp),
                                    fontSize: '11px',
                                    padding: '2px 8px'
                                  }}
                                >
                                  {formatSessionStatus(grp)}
                                </span>
                              </div>
                              <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '8px' }}>
                                <span>Coach: {grp.instructor || 'Coach'}</span>
                                {grp.location && <span> &bull; 🌊 {grp.location}</span>}
                              </div>

                              {/* Students list chips */}
                              <div style={{ background: '#F8FAFC', padding: '8px 10px', borderRadius: '8px', border: '1px solid #E2E8F0', marginBottom: '10px' }}>
                                <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
                                  Students ({grp.sessions.length}):
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                  {grp.sessions.map((sess, sIdx) => {
                                    const prevGuestOcc = grp.sessions
                                      .slice(0, sIdx)
                                      .filter(prevS =>
                                        Boolean(prevS.is_guest || (prevS.guest_name && prevS.guest_name.trim())) &&
                                        ((sess.student_id != null && prevS.student_id != null && String(prevS.student_id) === String(sess.student_id)) ||
                                          ((prevS.student || '').trim().toLowerCase() === (sess.student || '').trim().toLowerCase()))
                                      ).length;

                                    const { displayName, isGuest, parentName, level: resolvedLevel } = resolveStudentAndGuestDisplay(sess, allStudentsList, prevGuestOcc);
                                    const displayLevel = resolvedLevel || sess.level || sess.type || 'Beginner';

                                    return (
                                      <span
                                        key={sess.id || sIdx}
                                        style={{
                                          background: '#FFFFFF',
                                          border: '1px solid #CBD5E1',
                                          borderRadius: '6px',
                                          padding: '2px 8px',
                                          fontSize: '12px',
                                          fontWeight: 600,
                                          color: '#0F172A',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '4px'
                                        }}
                                        title={isGuest && parentName ? `Guest of ${parentName}` : displayName}
                                      >
                                        <span>👤</span>
                                        <span>{displayName}</span>
                                        {isGuest && (
                                          <span style={{
                                            fontSize: '10px',
                                            background: '#FEF3C7',
                                            color: '#92400E',
                                            border: '1px solid #FDE68A',
                                            borderRadius: '4px',
                                            padding: '1px 5px',
                                            fontWeight: 700,
                                            lineHeight: '1.2'
                                          }}>
                                            {parentName ? `👥 Guest (${parentName})` : (sess.student ? `👥 Guest (${sess.student})` : 'Guest')}
                                          </span>
                                        )}
                                        <span style={{ fontSize: '10px', color: '#0D9488' }}>
                                          ({displayLevel})
                                        </span>
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Actions */}
                              <div style={{ display: 'flex', gap: '8px' }}>
                                <button
                                  type="button"
                                  className="ses-btn-secondary"
                                  style={{ flex: 1, padding: '6px 12px', fontSize: '11.5px', justifyContent: 'center' }}
                                  onClick={() => {
                                    const targetD = grp.date || selectedCalendarDate;
                                    setDateFilter(targetD);
                                    setDateRange({
                                      startDate: targetD,
                                      endDate: targetD,
                                      preset: targetD === getTodayYYYYMMDD() ? 'today' : 'custom'
                                    });
                                    setShowCalendarModal(false);
                                  }}
                                >
                                  View in Sessions Table →
                                </button>
                              </div>
                            </div>
                          ))}

                          {activeDayGroups.ungroupedList.map((sess, uIdx) => {
                            const isGuest = Boolean(sess.is_guest || (sess.guest_name && sess.guest_name.trim()));
                            const studentName = isGuest && sess.guest_name ? sess.guest_name.trim() : sess.student;
                            const parentStudent = isGuest && sess.student && sess.student !== studentName ? sess.student : null;

                            return (
                              <div
                                key={sess.id || uIdx}
                                className="ses-cal-drawer-item"
                                style={{ cursor: 'default' }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                                  <div>
                                    <h4 style={{ margin: '0 0 2px', fontSize: '14px', color: '#0F172A', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span>{isGuest ? '👥' : '👤'}</span>
                                      <span>{studentName}</span>
                                      {isGuest && (
                                        <span style={{ fontSize: '10.5px', background: '#FEF3C7', color: '#92400E', border: '1px solid #FDE68A', borderRadius: '4px', padding: '1px 5px', fontWeight: 700 }}>
                                          Guest{parentStudent ? ` (${parentStudent})` : ''}
                                        </span>
                                      )}
                                    </h4>
                                    <span style={{ fontSize: '12px', color: '#0D9488', fontWeight: 600 }}>
                                      ⏰ {sess.time}
                                    </span>
                                  </div>
                                  <span
                                    className="ses-status-pill"
                                    style={{
                                      backgroundColor: statusBg(sess),
                                      color: statusColor(sess),
                                      fontSize: '11px',
                                      padding: '2px 8px'
                                    }}
                                  >
                                    {formatSessionStatus(sess)}
                                  </span>
                                </div>
                                <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '10px' }}>
                                  <span>{sess.instructor?.includes(',') ? 'Coaches:' : 'Coach:'} <strong style={{ color: '#0F172A' }}>{sess.instructor || 'Assigned Coach'}</strong></span>
                                  {sess.location && <span> &bull; 🌊 {sess.location}</span>}
                                </div>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                  <button
                                    type="button"
                                    className="ses-btn-secondary"
                                    style={{ flex: 1, padding: '6px 10px', fontSize: '11.5px', justifyContent: 'center' }}
                                    onClick={() => setSelectedSessionDetail(sess)}
                                  >
                                    View Details
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

        {/* Pro Day Details Full-Roster Modal */}
        {!isStudent && selectedDayDetailsModal && (() => {
          const targetISO = selectedDayDetailsModal;
          const targetDaySessions = (calendarScopedSessions || []).filter(s => normalizeToYYYYMMDD(s.date) === targetISO);
          const { groups: modalGroups, ungrouped: modalUngrouped } = buildSessionGrouping(targetDaySessions);
          const todayISO = getTodayYYYYMMDD();
          const isPast = targetISO < todayISO;
          const isToday = targetISO === todayISO;

          // Helper to calculate which course day a student is on for this session date
          const getStudentSessionDay = (sess, currentTargetISO) => {
            if (!sess) return 1;
            const stId = sess.student_id;
            const sClean = (sess.student || sess.student_name || '').toLowerCase().trim();
            
            // Match in allStudentsList
            let st = null;
            if (Array.isArray(allStudentsList) && allStudentsList.length > 0) {
              st = allStudentsList.find(s => 
                (stId != null && (String(s.id) === String(stId) || s.id === parseInt(stId, 10))) ||
                (sClean && (s.name || '').toLowerCase().trim() === sClean)
              );
            }

            // If guest session without direct start_date, find parent student's start_date
            let rawStart = sess.start_date || st?.start_date || st?.startDate || '';
            if (!rawStart && sess.guest_name && sClean) {
              const parentSt = (allStudentsList || []).find(s => (s.name || '').toLowerCase().trim() === sClean);
              if (parentSt?.start_date) rawStart = parentSt.start_date;
            }

            const sessDateISO = currentTargetISO || normalizeToYYYYMMDD(sess.date);

            if (rawStart && sessDateISO) {
              const startISO = normalizeToYYYYMMDD(rawStart);
              if (startISO) {
                const d1 = new Date(startISO + 'T00:00:00');
                const d2 = new Date(sessDateISO + 'T00:00:00');
                if (!isNaN(d1.getTime()) && !isNaN(d2.getTime())) {
                  const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24)) + 1;
                  if (!isNaN(diff) && diff >= 1) {
                    return diff;
                  }
                }
              }
            }

            // Fallback: order all distinct session dates for this student chronologically
            if (stId || sClean) {
              const studentSessions = (sessions || []).filter(s => 
                (stId != null && s.student_id != null && (String(s.student_id) === String(stId) || s.student_id === parseInt(stId, 10))) ||
                (sClean && (s.student || s.student_name || '').toLowerCase().trim() === sClean)
              );
              const uniqueDates = Array.from(new Set(studentSessions.map(s => normalizeToYYYYMMDD(s.date)).filter(Boolean))).sort();
              const idx = uniqueDates.indexOf(sessDateISO);
              if (idx !== -1) {
                return idx + 1;
              }
            }

            return 1;
          };

          // Compute all unique time slots for this day sorted chronologically
          const dayTimeSlots = Array.from(
            new Set([
              ...modalGroups.map(g => (g.time || '').trim()).filter(Boolean),
              ...modalUngrouped.map(s => (s.time || '').trim()).filter(Boolean)
            ])
          ).sort((a, b) => parseTimeToMinutes(a) - parseTimeToMinutes(b));

          const slotGroupCountMap = {};
          const slotStudentCountMap = {};
          modalGroups.forEach(g => {
            const t = (g.time || '').trim();
            slotGroupCountMap[t] = (slotGroupCountMap[t] || 0) + 1;
            slotStudentCountMap[t] = (slotStudentCountMap[t] || 0) + (g.sessions ? g.sessions.length : 0);
          });
          modalUngrouped.forEach(s => {
            const t = (s.time || '').trim();
            slotStudentCountMap[t] = (slotStudentCountMap[t] || 0) + 1;
          });

          // Match time slot filter helper
          const matchTimeSlot = (itemTime, filterTime) => {
            if (!filterTime || filterTime === 'All') return true;
            if (!itemTime) return false;
            const normItem = itemTime.trim().toLowerCase();
            const normFilter = filterTime.trim().toLowerCase();
            if (normItem === normFilter || normItem.includes(normFilter) || normFilter.includes(normItem)) return true;
            const itemStart = normItem.includes(' - ') ? normItem.split(' - ')[0].trim() : normItem;
            const filterStart = normFilter.includes(' - ') ? normFilter.split(' - ')[0].trim() : normFilter;
            return itemStart === filterStart;
          };

          const query = (dayModalStudentSearch || '').trim().toLowerCase();

          let filteredGroups = modalGroups;
          let filteredUngrouped = modalUngrouped;

          // Apply Slot Filter
          if (dayModalSlotFilter !== 'All') {
            filteredGroups = filteredGroups.filter(grp => matchTimeSlot(grp.time, dayModalSlotFilter));
            filteredUngrouped = filteredUngrouped.filter(sess => matchTimeSlot(sess.time, dayModalSlotFilter));
          }

          // Student prefix / name fuzzy match helper
          const matchesStudent = (studentName, q) => {
            if (!studentName || !q) return false;
            const s = String(studentName).trim().toLowerCase();
            const cleanQuery = String(q).trim().toLowerCase();
            if (!cleanQuery) return true;
            if (s.startsWith(cleanQuery)) return true;
            const words = s.split(/[s,._-]+/).filter(Boolean);
            if (words.some(w => w.startsWith(cleanQuery))) return true;
            const queryParts = cleanQuery.split(/[s,._-]+/).filter(Boolean);
            if (queryParts.length > 1) {
              return queryParts.every(qp => words.some(w => w.startsWith(qp)));
            }
            return false;
          };

          // Apply Student Search Filter
          if (query) {
            const sessionMatches = (s) => matchesStudent(s.student, query) || matchesStudent(s.guest_name, query);
            filteredGroups = filteredGroups
              .map(grp => {
                const matchedSessions = grp.sessions.filter(sessionMatches);
                return matchedSessions.length > 0 ? { ...grp, sessions: matchedSessions } : null;
              })
              .filter(Boolean);
            filteredUngrouped = filteredUngrouped.filter(sessionMatches);
          }

          const totalMatchingStudents = filteredGroups.reduce((acc, g) => acc + g.sessions.length, 0) + filteredUngrouped.length;

          const totalDayPresent = targetDaySessions.filter(s => {
            const att = dayAttendanceMap[s.id] !== undefined ? dayAttendanceMap[s.id] : (s.attendance || '');
            return att === 'Present';
          }).length;

          const totalDayAbsent = targetDaySessions.filter(s => {
            const att = dayAttendanceMap[s.id] !== undefined ? dayAttendanceMap[s.id] : (s.attendance || '');
            return att === 'Absent';
          }).length;

          return (
            <div className="ses-modal-overlay ses-day-modal-overlay" style={{ zIndex: 10002 }} onClick={() => { setSelectedDayDetailsModal(null); setDayModalStudentSearch(''); setDayModalSlotFilter('All'); }}>
              <div
                className="ses-modal-box ses-day-details-modal-box"
                style={{ maxWidth: '640px', width: '92%', maxHeight: '88vh', display: 'flex', flexDirection: 'column', padding: '0', overflow: 'hidden' }}
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal Header */}
                <div className="ses-day-modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,0.1)', background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)', color: '#FFFFFF', flexShrink: 0, gap: '10px', flexWrap: 'nowrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                    <span style={{ fontSize: '20px', flexShrink: 0 }}>📅</span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <h3 style={{ margin: 0, fontSize: '15px', color: '#FFFFFF', fontFamily: 'Outfit, sans-serif', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {formatCalendarLongDate(targetISO)}
                        </h3>
                        {isToday && (
                          <span style={{ background: '#2563EB', color: '#FFFFFF', fontSize: '9.5px', fontWeight: 800, padding: '1px 5px', borderRadius: '4px', flexShrink: 0 }}>
                            TODAY
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginTop: '2px' }}>
                        <span style={{ fontSize: '11px', color: '#94A3B8', whiteSpace: 'nowrap' }}>
                          {targetDaySessions.length} students &bull; {modalGroups.length} group{modalGroups.length === 1 ? '' : 's'}
                        </span>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          fontSize: '10px',
                          fontWeight: 700,
                          color: '#4ADE80',
                          background: 'rgba(74, 222, 128, 0.15)',
                          border: '1px solid rgba(74, 222, 128, 0.3)',
                          padding: '1px 6px',
                          borderRadius: '8px',
                          whiteSpace: 'nowrap'
                        }}>
                          <span>✓</span> {totalDayPresent} Present
                        </span>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          fontSize: '10px',
                          fontWeight: 700,
                          color: totalDayAbsent > 0 ? '#F87171' : '#94A3B8',
                          background: totalDayAbsent > 0 ? 'rgba(248, 113, 113, 0.15)' : 'rgba(255, 255, 255, 0.08)',
                          border: totalDayAbsent > 0 ? '1px solid rgba(248, 113, 113, 0.3)' : '1px solid rgba(255, 255, 255, 0.12)',
                          padding: '1px 6px',
                          borderRadius: '8px',
                          whiteSpace: 'nowrap'
                        }}>
                          <span>✕</span> {totalDayAbsent} Absent
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="ses-modal-close"
                    style={{ width: '28px', height: '28px', fontSize: '13px', color: '#FFFFFF', background: 'rgba(255,255,255,0.14)', border: 'none', borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
                    onClick={() => { setSelectedDayDetailsModal(null); setDayModalStudentSearch(''); setDayModalSlotFilter('All'); }}
                  >
                    ✕
                  </button>
                </div>

                {/* Search & Time Slot Filter Bar */}
                {targetDaySessions.length > 0 && (
                  <div
                    className="ses-day-filter-bar"
                    style={{
                      padding: '8px 14px',
                      background: '#FFFFFF',
                      borderBottom: '1px solid #E2E8F0',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}>
                    {/* Student Search */}
                    <div style={{ position: 'relative', flex: 1, minWidth: 0, display: 'flex', alignItems: 'center' }}>
                      <span style={{ position: 'absolute', left: '8px', fontSize: '12px', color: '#64748B', pointerEvents: 'none' }}>
                        🔍
                      </span>
                      <input
                        type="text"
                        placeholder="Search student..."
                        value={dayModalStudentSearch}
                        onChange={e => setDayModalStudentSearch(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '5px 22px 5px 26px',
                          borderRadius: '7px',
                          border: dayModalStudentSearch.trim() ? '1.5px solid #0D9488' : '1px solid #CBD5E1',
                          background: dayModalStudentSearch.trim() ? '#F0FDFA' : '#F8FAFC',
                          fontSize: '12px',
                          fontWeight: 600,
                          color: '#0F172A',
                          outline: 'none',
                          boxSizing: 'border-box',
                          height: '32px'
                        }}
                      />
                      {dayModalStudentSearch && (
                        <button
                          type="button"
                          onClick={() => setDayModalStudentSearch('')}
                          style={{
                            position: 'absolute',
                            right: '6px',
                            background: '#E2E8F0',
                            border: 'none',
                            color: '#475569',
                            borderRadius: '50%',
                            width: '16px',
                            height: '16px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '9px',
                            fontWeight: 800,
                            cursor: 'pointer'
                          }}
                          title="Clear search"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    {/* Search count badge */}
                    {dayModalStudentSearch.trim() && (
                      <span style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        color: totalMatchingStudents > 0 ? '#0D9488' : '#DC2626',
                        background: totalMatchingStudents > 0 ? '#F0FDFA' : '#FEF2F2',
                        border: totalMatchingStudents > 0 ? '1px solid #99F6E4' : '1px solid #FECACA',
                        padding: '2px 6px',
                        borderRadius: '5px',
                        whiteSpace: 'nowrap',
                        flexShrink: 0
                      }}>
                        {totalMatchingStudents}
                      </span>
                    )}

                    {/* Compact Time Slot Select Dropdown Filter */}
                    {dayTimeSlots.length > 0 && (
                      <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                        <span style={{ position: 'absolute', left: '7px', fontSize: '11px', pointerEvents: 'none' }}>
                          ⏰
                        </span>
                        <select
                          value={dayModalSlotFilter}
                          onChange={e => setDayModalSlotFilter(e.target.value)}
                          style={{
                            padding: '4px 18px 4px 22px',
                            borderRadius: '7px',
                            border: dayModalSlotFilter !== 'All' ? '1.5px solid #0D9488' : '1px solid #CBD5E1',
                            background: dayModalSlotFilter !== 'All' ? '#F0FDFA' : '#F8FAFC',
                            color: dayModalSlotFilter !== 'All' ? '#0D9488' : '#0F172A',
                            fontWeight: dayModalSlotFilter !== 'All' ? 700 : 600,
                            fontSize: '11.5px',
                            cursor: 'pointer',
                            outline: 'none',
                            height: '32px',
                            maxWidth: '135px',
                            textOverflow: 'ellipsis',
                            appearance: 'none',
                            WebkitAppearance: 'none',
                            MozAppearance: 'none',
                            boxSizing: 'border-box'
                          }}
                          title="Filter by Time Slot"
                        >
                          <option value="All">All Slots ({modalGroups.length > 0 ? modalGroups.length : targetDaySessions.length})</option>
                          {dayTimeSlots.map(slotTime => (
                            <option key={slotTime} value={slotTime}>
                              {slotTime}
                            </option>
                          ))}
                        </select>
                        <span style={{ position: 'absolute', right: '6px', fontSize: '8px', color: dayModalSlotFilter !== 'All' ? '#0D9488' : '#64748B', pointerEvents: 'none' }}>
                          ▼
                        </span>
                      </div>
                    )}

                    {/* Clear Button for Slot Filter */}
                    {dayModalSlotFilter !== 'All' && (
                      <button
                        type="button"
                        onClick={() => setDayModalSlotFilter('All')}
                        style={{
                          background: '#F1F5F9',
                          border: '1px solid #CBD5E1',
                          color: '#475569',
                          cursor: 'pointer',
                          fontSize: '11px',
                          width: '24px',
                          height: '24px',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: 0,
                          flexShrink: 0
                        }}
                        title="Reset time slot"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                )}

                {/* Modal Body */}
                <div className="ses-day-details-content" style={{ padding: '14px 16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', background: '#F8FAFC', flex: 1 }}>
                  {targetDaySessions.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '36px 16px', background: '#FFFFFF', borderRadius: '12px', border: '1.5px dashed #CBD5E1' }}>
                      <div style={{ fontSize: '36px', marginBottom: '8px' }}>🏖️</div>
                      <h4 style={{ margin: '0 0 6px', color: '#0F172A', fontSize: '16px', fontWeight: 700 }}>
                        No Sessions Scheduled
                      </h4>
                      <p style={{ margin: '0 0 16px', color: '#64748B', fontSize: '13px' }}>
                        No surf coaching sessions are scheduled for {formatCalendarLongDate(targetISO)}.
                      </p>
                      {canManageSessions && !isPast && (
                        <button
                          type="button"
                          className="ses-btn-primary"
                          style={{ margin: '0 auto' }}
                          onClick={() => {
                            setScheduleModalInitialDate(targetISO);
                            setShowScheduleModal(true);
                            setSelectedDayDetailsModal(null);
                            setDayModalStudentSearch('');
                            setDayModalSlotFilter('All');
                          }}
                        >
                          + Schedule Session for this Date
                        </button>
                      )}
                    </div>
                  ) : (filteredGroups.length === 0 && filteredUngrouped.length === 0) ? (
                    <div style={{ textAlign: 'center', padding: '36px 16px', background: '#FFFFFF', borderRadius: '12px', border: '1.5px dashed #CBD5E1' }}>
                      <div style={{ fontSize: '32px', marginBottom: '8px' }}>{query ? '🔍' : '⏰'}</div>
                      <h4 style={{ margin: '0 0 6px', color: '#0F172A', fontSize: '15px', fontWeight: 700 }}>
                        {query ? 'No Students Found' : 'No Sessions in this Time Slot'}
                      </h4>
                      <p style={{ margin: '0 0 14px', color: '#64748B', fontSize: '13px' }}>
                        {query && dayModalSlotFilter !== 'All' ? (
                          <>No student matching &ldquo;<strong>{dayModalStudentSearch}</strong>&rdquo; was found in slot <strong>{dayModalSlotFilter}</strong>.</>
                        ) : query ? (
                          <>No student matching &ldquo;<strong>{dayModalStudentSearch}</strong>&rdquo; was found in this day&rsquo;s sessions.</>
                        ) : (
                          <>No sessions scheduled for time slot <strong>{dayModalSlotFilter}</strong>.</>
                        )}
                      </p>
                      <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {query && (
                          <button
                            type="button"
                            onClick={() => setDayModalStudentSearch('')}
                            style={{
                              background: '#0D9488',
                              color: '#FFFFFF',
                              border: 'none',
                              borderRadius: '8px',
                              padding: '7px 16px',
                              fontSize: '12.5px',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            Clear Search
                          </button>
                        )}
                        {dayModalSlotFilter !== 'All' && (
                          <button
                            type="button"
                            onClick={() => setDayModalSlotFilter('All')}
                            style={{
                              background: '#F1F5F9',
                              color: '#334155',
                              border: '1px solid #CBD5E1',
                              borderRadius: '8px',
                              padding: '7px 16px',
                              fontSize: '12.5px',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            ★ Show All Slots
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Groups list */}
                      {filteredGroups.map(grp => {
                        const statusColorCode = statusColor(grp);
                        const statusBgCode = statusBg(grp);
                        const grpPresentCount = grp.sessions.filter(s => {
                          const att = dayAttendanceMap[s.id] !== undefined ? dayAttendanceMap[s.id] : (s.attendance || '');
                          return att === 'Present';
                        }).length;
                        const grpAbsentCount = grp.sessions.filter(s => {
                          const att = dayAttendanceMap[s.id] !== undefined ? dayAttendanceMap[s.id] : (s.attendance || '');
                          return att === 'Absent';
                        }).length;

                        return (
                          <div
                            key={grp.key || grp.groupName}
                            className="ses-group-card"
                            style={{
                              background: '#FFFFFF',
                              border: '1.5px solid #E2E8F0',
                              borderRadius: '12px',
                              padding: '14px',
                              boxShadow: '0 2px 6px rgba(0,0,0,0.02)'
                            }}
                          >
                            {/* Row 1: Group Name & Status Pill */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px', flexWrap: 'nowrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                                <span style={{ fontSize: '15px' }}>🏄‍♂️</span>
                                <h4 style={{ margin: 0, fontSize: '15px', color: '#0F172A', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {grp.groupName}
                                </h4>
                              </div>
                              <span
                                className="ses-status-pill"
                                style={{
                                  backgroundColor: statusBgCode,
                                  color: statusColorCode,
                                  whiteSpace: 'nowrap',
                                  fontSize: '10.5px',
                                  padding: '2px 8px',
                                  flexShrink: 0
                                }}
                              >
                                <span className="ses-status-dot" style={{ backgroundColor: statusColorCode }}></span>
                                {formatSessionStatus(grp)}
                              </span>
                            </div>

                            {/* Row 2: Time Slot & Spot */}
                            <div style={{ fontSize: '12px', color: '#0D9488', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap', marginBottom: '4px' }}>
                              <span>⏰ {grp.time || '08:30 AM'}</span>
                              {grp.duration_mins && <span style={{ color: '#64748B', fontWeight: 600 }}>({grp.duration_mins} mins)</span>}
                              {grp.location && <span style={{ color: '#64748B', fontWeight: 500 }}>&bull; 🌊 {grp.location}</span>}
                            </div>

                            {/* Row 3: Coach Name */}
                            <div style={{ fontSize: '12px', color: '#475569', marginBottom: '6px' }}>
                              <span>Coach: <strong style={{ color: '#0F172A' }}>{grp.instructor || 'Assigned Coach'}</strong></span>
                            </div>

                            {/* Row 4: Course Day Badges (Horizontal Row) */}
                            {(() => {
                              const groupDays = Array.from(new Set((grp.sessions || []).map(s => getStudentSessionDay(s, targetISO)))).sort((a, b) => a - b);
                              if (groupDays.length === 0) return null;
                              return (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap', marginBottom: '10px' }}>
                                  <span style={{ fontSize: '10px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.3px', marginRight: '2px' }}>
                                    Days:
                                  </span>
                                  {groupDays.map(dayNum => {
                                    const isD1 = dayNum === 1;
                                    const isD2 = dayNum === 2;
                                    const isD3 = dayNum === 3;
                                    const pillColor = isD1 ? '#0369A1' : isD2 ? '#6B21A8' : isD3 ? '#0F766E' : '#B45309';
                                    const pillBg = isD1 ? '#E0F2FE' : isD2 ? '#F3E8FF' : isD3 ? '#CCFBF1' : '#FEF3C7';
                                    const pillBorder = isD1 ? '#7DD3FC' : isD2 ? '#D8B4FE' : isD3 ? '#5EEAD4' : '#FCD34D';
                                    return (
                                      <span
                                        key={dayNum}
                                        style={{
                                          fontSize: '10.5px',
                                          fontWeight: 800,
                                          color: pillColor,
                                          background: pillBg,
                                          border: `1px solid ${pillBorder}`,
                                          borderRadius: '4px',
                                          padding: '1px 6px',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '3px'
                                        }}
                                        title={`Group contains students on Day ${dayNum}`}
                                      >
                                        🗓️ Day {dayNum}
                                      </span>
                                    );
                                  })}
                                </div>
                              );
                            })()}

                            {/* Enrolled Students */}
                            <div className="ses-enrolled-box" style={{ background: '#F8FAFC', padding: '10px 12px', borderRadius: '10px', border: '1px solid #E2E8F0', marginBottom: '10px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                                    Enrolled Students ({grp.sessions.length}):
                                  </span>
                                  <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    fontSize: '10.5px',
                                    fontWeight: 700,
                                    color: '#15803D',
                                    background: '#DCFCE7',
                                    border: '1px solid #86EFAC',
                                    padding: '1px 6px',
                                    borderRadius: '8px'
                                  }}>
                                    <span>✓</span> {grpPresentCount} Present
                                  </span>
                                  <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    fontSize: '10.5px',
                                    fontWeight: 700,
                                    color: grpAbsentCount > 0 ? '#B91C1C' : '#64748B',
                                    background: grpAbsentCount > 0 ? '#FEE2E2' : '#F1F5F9',
                                    border: grpAbsentCount > 0 ? '1px solid #FCA5A5' : '1px solid #E2E8F0',
                                    padding: '1px 6px',
                                    borderRadius: '8px'
                                  }}>
                                    <span>✕</span> {grpAbsentCount} Absent
                                  </span>
                                </div>
                                {!isViewAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => handleMarkGroupAllPresent(grp.sessions)}
                                    style={{
                                      background: '#F0FDF4',
                                      color: '#15803D',
                                      border: '1px solid #BBF7D0',
                                      borderRadius: '6px',
                                      padding: '2px 8px',
                                      fontSize: '10.5px',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      transition: 'all 0.15s ease'
                                    }}
                                    title="Mark all students in this group as Present"
                                  >
                                    <span>✓</span>
                                    <span>Mark All Present</span>
                                  </button>
                                )}
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                {grp.sessions.map((sess, sIdx) => {
                                  const currentAtt = dayAttendanceMap[sess.id] !== undefined
                                    ? dayAttendanceMap[sess.id]
                                    : (sess.attendance || '');
                                  const isPresent = currentAtt === 'Present';
                                  const isAbsent = currentAtt === 'Absent';
                                  const isLoadingThis = Boolean(sess.id && attendanceLoadingIds[sess.id]);
                                  const prevGuestRows = grp.sessions
                                    .slice(0, sIdx)
                                    .filter(prevS =>
                                      Boolean(prevS.is_guest || (prevS.guest_name && prevS.guest_name.trim())) &&
                                      ((sess.student_id != null && prevS.student_id != null && String(prevS.student_id) === String(sess.student_id)) ||
                                        ((prevS.student || '').trim().toLowerCase() === (sess.student || '').trim().toLowerCase()))
                                    );
                                  const prevUsedGuestNames = prevGuestRows.map(prevS => (prevS.guest_name || '').trim()).filter(Boolean);
                                  const { displayName } = resolveStudentAndGuestDisplay(sess, allStudentsList, prevGuestRows.length, prevUsedGuestNames);

                                  return (
                                    <div
                                      key={sess.id || sIdx}
                                      className="ses-day-modal-student-row"
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        background: isPresent ? '#F0FDF4' : isAbsent ? '#FEF2F2' : '#FFFFFF',
                                        border: isPresent ? '1.5px solid #86EFAC' : isAbsent ? '1.5px solid #FECACA' : '1px solid #E2E8F0',
                                        borderRadius: '8px',
                                        padding: '7px 10px',
                                        gap: '8px',
                                        transition: 'all 0.15s ease'
                                      }}
                                    >
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                                        <UserAvatar src={sess.image || ''} name={displayName} size={28} />
                                        <div style={{ minWidth: 0, flex: 1 }}>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                                            <span style={{ fontWeight: 700, color: '#0F172A', fontSize: '13px' }}>
                                              {displayName}
                                            </span>
                                            {(() => {
                                              const studentDay = getStudentSessionDay(sess, targetISO);
                                              if (!studentDay) return null;
                                              const isD1 = studentDay === 1;
                                              const isD2 = studentDay === 2;
                                              const isD3 = studentDay === 3;
                                              const pillColor = isD1 ? '#0369A1' : isD2 ? '#6B21A8' : isD3 ? '#0F766E' : '#B45309';
                                              const pillBg = isD1 ? '#E0F2FE' : isD2 ? '#F3E8FF' : isD3 ? '#CCFBF1' : '#FEF3C7';
                                              const pillBorder = isD1 ? '#7DD3FC' : isD2 ? '#D8B4FE' : isD3 ? '#5EEAD4' : '#FCD34D';
                                              return (
                                                <span
                                                  style={{
                                                    fontSize: '10.5px',
                                                    fontWeight: 800,
                                                    color: pillColor,
                                                    background: pillBg,
                                                    border: `1px solid ${pillBorder}`,
                                                    borderRadius: '4px',
                                                    padding: '1px 5px',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '2px'
                                                  }}
                                                  title={`Student is attending Day ${studentDay}`}
                                                >
                                                  Day {studentDay}
                                                </span>
                                              );
                                            })()}
                                            {isPresent && (
                                              <span style={{ fontSize: '9.5px', fontWeight: 800, color: '#15803D', background: '#DCFCE7', padding: '1px 5px', borderRadius: '8px', border: '1px solid #86EFAC' }}>
                                                ✓ PRESENT
                                              </span>
                                            )}
                                            {isAbsent && (
                                              <span style={{ fontSize: '9.5px', fontWeight: 800, color: '#B91C1C', background: '#FEE2E2', padding: '1px 5px', borderRadius: '8px', border: '1px solid #FCA5A5' }}>
                                                ✕ ABSENT
                                              </span>
                                            )}
                                          </div>
                                          <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                                            {sess.guest_name ? (
                                              <span style={{ fontSize: '10px', background: '#FEF3C7', color: '#92400E', border: '1px solid #FDE68A', borderRadius: '4px', padding: '0px 4px', fontWeight: 700 }}>
                                                👥 Guest ({sess.student})
                                              </span>
                                            ) : null}
                                            <span>&bull; {(sess.level && sess.level.toLowerCase() !== 'general') ? sess.level : ((sess.type && sess.type.toLowerCase() !== 'general') ? sess.type : 'Beginner')}</span>
                                          </div>
                                        </div>
                                      </div>

                                      {/* Present / Absent Action Buttons */}
                                      <div className="ses-day-modal-actions" style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                                        {!isCoach && (() => {
                                          const phone = resolveStudentPhone(sess);
                                          const cleanDigits = phone ? phone.replace(/[^\d+]/g, '') : '';
                                          const finalTel = cleanDigits
                                            ? (cleanDigits.startsWith('+') ? cleanDigits : (cleanDigits.length === 10 ? `+91${cleanDigits}` : cleanDigits))
                                            : '';

                                          return (
                                            <a
                                              href={finalTel ? `tel:${finalTel}` : undefined}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                if (!finalTel) {
                                                  e.preventDefault();
                                                  showToast(`No phone number available for ${sess.guest_name ? `${sess.guest_name} (Guest of ${sess.student})` : (sess.student || 'student')}`, 'info');
                                                }
                                              }}
                                              title={phone ? `Call ${sess.guest_name ? `${sess.guest_name} (Guest of ${sess.student})` : sess.student}: ${phone}` : `No phone number for ${sess.guest_name ? sess.guest_name : sess.student}`}
                                              style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                padding: '4px 9px',
                                                borderRadius: '6px',
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                textDecoration: 'none',
                                                cursor: finalTel ? 'pointer' : 'not-allowed',
                                                transition: 'all 0.15s ease',
                                                border: finalTel ? '1px solid #0284C7' : '1px solid #E2E8F0',
                                                background: finalTel ? '#F0F9FF' : '#F8FAFC',
                                                color: finalTel ? '#0284C7' : '#94A3B8',
                                                boxShadow: finalTel ? '0 1px 2px rgba(2, 132, 199, 0.1)' : 'none'
                                              }}
                                            >
                                              <span style={{ fontSize: '11px' }}>📞</span>
                                              <span>Call</span>
                                            </a>
                                          );
                                        })()}

                                        {isViewAdmin ? (
                                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                            {isPresent && (
                                              <span
                                                title="Marked as Present (View Only)"
                                                style={{
                                                  display: 'inline-flex',
                                                  alignItems: 'center',
                                                  gap: '4px',
                                                  padding: '4px 10px',
                                                  borderRadius: '6px',
                                                  fontSize: '11px',
                                                  fontWeight: 700,
                                                  border: '1.5px solid #16A34A',
                                                  background: '#16A34A',
                                                  color: '#FFFFFF',
                                                  boxShadow: '0 2px 4px rgba(22, 163, 74, 0.25)',
                                                  cursor: 'default'
                                                }}
                                              >
                                                <span>✓</span>
                                                <span>Present</span>
                                              </span>
                                            )}
                                            {isAbsent && (
                                              <span
                                                title="Marked as Absent (View Only)"
                                                style={{
                                                  display: 'inline-flex',
                                                  alignItems: 'center',
                                                  gap: '4px',
                                                  padding: '4px 10px',
                                                  borderRadius: '6px',
                                                  fontSize: '11px',
                                                  fontWeight: 700,
                                                  border: '1.5px solid #DC2626',
                                                  background: '#DC2626',
                                                  color: '#FFFFFF',
                                                  boxShadow: '0 2px 4px rgba(220, 38, 38, 0.25)',
                                                  cursor: 'default'
                                                }}
                                              >
                                                <span>✕</span>
                                                <span>Absent</span>
                                              </span>
                                            )}
                                            {!isPresent && !isAbsent && (
                                              <span
                                                title="Attendance not marked (View Only)"
                                                style={{
                                                  display: 'inline-flex',
                                                  alignItems: 'center',
                                                  gap: '4px',
                                                  padding: '4px 8px',
                                                  borderRadius: '6px',
                                                  fontSize: '11px',
                                                  fontWeight: 600,
                                                  color: '#94A3B8',
                                                  background: '#F1F5F9',
                                                  border: '1px solid #E2E8F0',
                                                  cursor: 'default'
                                                }}
                                              >
                                                Unmarked
                                              </span>
                                            )}
                                          </div>
                                        ) : (
                                          <>
                                            <button
                                              type="button"
                                              disabled={isLoadingThis}
                                              onClick={() => handleToggleAttendance(sess, 'Present')}
                                              title={isPresent ? "Click to clear attendance" : "Mark as Present"}
                                              style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                padding: '4px 10px',
                                                borderRadius: '6px',
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                cursor: isLoadingThis ? 'wait' : 'pointer',
                                                transition: 'all 0.15s ease',
                                                border: isPresent ? '1.5px solid #16A34A' : '1px solid #CBD5E1',
                                                background: isPresent ? '#16A34A' : '#FFFFFF',
                                                color: isPresent ? '#FFFFFF' : '#475569',
                                                boxShadow: isPresent ? '0 2px 4px rgba(22, 163, 74, 0.25)' : 'none'
                                              }}
                                            >
                                              <span>✓</span>
                                              <span>Present</span>
                                            </button>

                                            <button
                                              type="button"
                                              disabled={isLoadingThis}
                                              onClick={() => handleToggleAttendance(sess, 'Absent')}
                                              title={isAbsent ? "Click to clear attendance" : "Mark as Absent"}
                                              style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                padding: '4px 10px',
                                                borderRadius: '6px',
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                cursor: isLoadingThis ? 'wait' : 'pointer',
                                                transition: 'all 0.15s ease',
                                                border: isAbsent ? '1.5px solid #DC2626' : '1px solid #CBD5E1',
                                                background: isAbsent ? '#DC2626' : '#FFFFFF',
                                                color: isAbsent ? '#FFFFFF' : '#475569',
                                                boxShadow: isAbsent ? '0 2px 4px rgba(220, 38, 38, 0.25)' : 'none'
                                              }}
                                            >
                                              <span>✕</span>
                                              <span>Absent</span>
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Group Action Buttons */}
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="ses-btn-secondary"
                                style={{ flex: 1, padding: '7px 12px', fontSize: '12px', fontWeight: 600, justifyContent: 'center' }}
                                onClick={() => {
                                  setDateFilter(targetISO);
                                  setDateRange({
                                    startDate: targetISO,
                                    endDate: targetISO,
                                    preset: targetISO === getTodayYYYYMMDD() ? 'today' : 'custom'
                                  });
                                  setShowCalendarModal(false);
                                  setSelectedDayDetailsModal(null);
                                }}
                              >
                                View in Sessions Table →
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {/* Ungrouped sessions */}
                      {filteredUngrouped.length > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '14px 0 8px', flexWrap: 'wrap', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                              Individual Sessions ({filteredUngrouped.length}):
                            </span>
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              color: '#15803D',
                              background: '#DCFCE7',
                              border: '1px solid #86EFAC',
                              padding: '1px 6px',
                              borderRadius: '8px'
                            }}>
                              <span>✓</span> {filteredUngrouped.filter(s => (dayAttendanceMap[s.id] !== undefined ? dayAttendanceMap[s.id] : (s.attendance || '')) === 'Present').length} Present
                            </span>
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              color: filteredUngrouped.filter(s => (dayAttendanceMap[s.id] !== undefined ? dayAttendanceMap[s.id] : (s.attendance || '')) === 'Absent').length > 0 ? '#B91C1C' : '#64748B',
                              background: filteredUngrouped.filter(s => (dayAttendanceMap[s.id] !== undefined ? dayAttendanceMap[s.id] : (s.attendance || '')) === 'Absent').length > 0 ? '#FEE2E2' : '#F1F5F9',
                              border: filteredUngrouped.filter(s => (dayAttendanceMap[s.id] !== undefined ? dayAttendanceMap[s.id] : (s.attendance || '')) === 'Absent').length > 0 ? '1px solid #FCA5A5' : '1px solid #E2E8F0',
                              padding: '1px 6px',
                              borderRadius: '8px'
                            }}>
                              <span>✕</span> {filteredUngrouped.filter(s => (dayAttendanceMap[s.id] !== undefined ? dayAttendanceMap[s.id] : (s.attendance || '')) === 'Absent').length} Absent
                            </span>
                          </div>
                        </div>
                      )}

                      {filteredUngrouped.map((sess, uIdx) => {
                        const currentAtt = dayAttendanceMap[sess.id] !== undefined
                          ? dayAttendanceMap[sess.id]
                          : (sess.attendance || '');
                        const isPresent = currentAtt === 'Present';
                        const isAbsent = currentAtt === 'Absent';
                        const isLoadingThis = Boolean(sess.id && attendanceLoadingIds[sess.id]);

                        return (
                          <div
                            key={sess.id || uIdx}
                            className="ses-day-modal-student-row"
                            style={{
                              background: isPresent ? '#F0FDF4' : isAbsent ? '#FEF2F2' : '#FFFFFF',
                              border: isPresent ? '1.5px solid #86EFAC' : isAbsent ? '1.5px solid #FECACA' : '1px solid #E2E8F0',
                              borderRadius: '10px',
                              padding: '10px 12px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '10px',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                              <UserAvatar src={sess.image || ''} name={sess.student} size={28} />
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                                  <h4 style={{ margin: 0, fontSize: '13.5px', color: '#0F172A', fontWeight: 700 }}>
                                    {sess.guest_name ? sess.guest_name : sess.student}
                                  </h4>
                                  {(() => {
                                    const studentDay = getStudentSessionDay(sess, targetISO);
                                    if (!studentDay) return null;
                                    const isD1 = studentDay === 1;
                                    const isD2 = studentDay === 2;
                                    const isD3 = studentDay === 3;
                                    const pillColor = isD1 ? '#0369A1' : isD2 ? '#6B21A8' : isD3 ? '#0F766E' : '#B45309';
                                    const pillBg = isD1 ? '#E0F2FE' : isD2 ? '#F3E8FF' : isD3 ? '#CCFBF1' : '#FEF3C7';
                                    const pillBorder = isD1 ? '#7DD3FC' : isD2 ? '#D8B4FE' : isD3 ? '#5EEAD4' : '#FCD34D';
                                    return (
                                      <span
                                        style={{
                                          fontSize: '10.5px',
                                          fontWeight: 800,
                                          color: pillColor,
                                          background: pillBg,
                                          border: `1px solid ${pillBorder}`,
                                          borderRadius: '4px',
                                          padding: '1px 5px',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '2px'
                                        }}
                                        title={`Student is attending Day ${studentDay}`}
                                      >
                                        Day {studentDay}
                                      </span>
                                    );
                                  })()}
                                  {isPresent && (
                                    <span style={{ fontSize: '9.5px', fontWeight: 800, color: '#15803D', background: '#DCFCE7', padding: '1px 5px', borderRadius: '8px', border: '1px solid #86EFAC' }}>
                                      ✓ PRESENT
                                    </span>
                                  )}
                                  {isAbsent && (
                                    <span style={{ fontSize: '9.5px', fontWeight: 800, color: '#B91C1C', background: '#FEE2E2', padding: '1px 5px', borderRadius: '8px', border: '1px solid #FCA5A5' }}>
                                      ✕ ABSENT
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                                  {sess.guest_name ? (
                                    <span style={{ fontSize: '10px', background: '#FEF3C7', color: '#92400E', border: '1px solid #FDE68A', borderRadius: '4px', padding: '0px 4px', fontWeight: 700 }}>
                                      👥 Guest ({sess.student})
                                    </span>
                                  ) : null}
                                  <span>⏰ {sess.time} &bull; Coach: {sess.instructor || 'Coach'}</span>
                                </div>
                              </div>
                            </div>

                            <div className="ses-day-modal-actions" style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                              {!isCoach && (() => {
                                const phone = resolveStudentPhone(sess);
                                const cleanDigits = phone ? phone.replace(/[^\d+]/g, '') : '';
                                const finalTel = cleanDigits
                                  ? (cleanDigits.startsWith('+') ? cleanDigits : (cleanDigits.length === 10 ? `+91${cleanDigits}` : cleanDigits))
                                  : '';

                                return (
                                  <a
                                    href={finalTel ? `tel:${finalTel}` : undefined}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (!finalTel) {
                                        e.preventDefault();
                                        showToast(`No phone number available for ${sess.guest_name ? `${sess.guest_name} (Guest of ${sess.student})` : (sess.student || 'student')}`, 'info');
                                      }
                                    }}
                                    title={phone ? `Call ${sess.guest_name ? `${sess.guest_name} (Guest of ${sess.student})` : sess.student}: ${phone}` : `No phone number for ${sess.guest_name ? sess.guest_name : sess.student}`}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '4px 9px',
                                      borderRadius: '6px',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      textDecoration: 'none',
                                      cursor: finalTel ? 'pointer' : 'not-allowed',
                                      transition: 'all 0.15s ease',
                                      border: finalTel ? '1px solid #0284C7' : '1px solid #E2E8F0',
                                      background: finalTel ? '#F0F9FF' : '#F8FAFC',
                                      color: finalTel ? '#0284C7' : '#94A3B8',
                                      boxShadow: finalTel ? '0 1px 2px rgba(2, 132, 199, 0.1)' : 'none'
                                    }}
                                  >
                                    <span style={{ fontSize: '11px' }}>📞</span>
                                    <span>Call</span>
                                  </a>
                                );
                              })()}

                              {isViewAdmin ? (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  {isPresent && (
                                    <span
                                      title="Marked as Present (View Only)"
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '4px 10px',
                                        borderRadius: '6px',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        border: '1.5px solid #16A34A',
                                        background: '#16A34A',
                                        color: '#FFFFFF',
                                        boxShadow: '0 2px 4px rgba(22, 163, 74, 0.25)',
                                        cursor: 'default'
                                      }}
                                    >
                                      <span>✓</span>
                                      <span>Present</span>
                                    </span>
                                  )}
                                  {isAbsent && (
                                    <span
                                      title="Marked as Absent (View Only)"
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '4px 10px',
                                        borderRadius: '6px',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        border: '1.5px solid #DC2626',
                                        background: '#DC2626',
                                        color: '#FFFFFF',
                                        boxShadow: '0 2px 4px rgba(220, 38, 38, 0.25)',
                                        cursor: 'default'
                                      }}
                                    >
                                      <span>✕</span>
                                      <span>Absent</span>
                                    </span>
                                  )}
                                  {!isPresent && !isAbsent && (
                                    <span
                                      title="Attendance not marked (View Only)"
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '4px 8px',
                                        borderRadius: '6px',
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        color: '#94A3B8',
                                        background: '#F1F5F9',
                                        border: '1px solid #E2E8F0',
                                        cursor: 'default'
                                      }}
                                    >
                                      Unmarked
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={isLoadingThis}
                                    onClick={() => handleToggleAttendance(sess, 'Present')}
                                    title={isPresent ? "Click to clear attendance" : "Mark as Present"}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '4px 10px',
                                      borderRadius: '6px',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      cursor: isLoadingThis ? 'wait' : 'pointer',
                                      transition: 'all 0.15s ease',
                                      border: isPresent ? '1.5px solid #16A34A' : '1px solid #CBD5E1',
                                      background: isPresent ? '#16A34A' : '#FFFFFF',
                                      color: isPresent ? '#FFFFFF' : '#475569',
                                      boxShadow: isPresent ? '0 2px 4px rgba(22, 163, 74, 0.25)' : 'none'
                                    }}
                                  >
                                    <span>✓</span>
                                    <span>Present</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isLoadingThis}
                                    onClick={() => handleToggleAttendance(sess, 'Absent')}
                                    title={isAbsent ? "Click to clear attendance" : "Mark as Absent"}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '4px 10px',
                                      borderRadius: '6px',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      cursor: isLoadingThis ? 'wait' : 'pointer',
                                      transition: 'all 0.15s ease',
                                      border: isAbsent ? '1.5px solid #DC2626' : '1px solid #CBD5E1',
                                      background: isAbsent ? '#DC2626' : '#FFFFFF',
                                      color: isAbsent ? '#FFFFFF' : '#475569',
                                      boxShadow: isAbsent ? '0 2px 4px rgba(220, 38, 38, 0.25)' : 'none'
                                    }}
                                  >
                                    <span>✕</span>
                                    <span>Absent</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>

                {/* Modal Footer */}
                <div
                  className="ses-day-modal-footer"
                  style={{
                    padding: '10px 18px',
                    borderTop: '1px solid #E2E8F0',
                    display: 'flex',
                    justifyContent: 'flex-end',
                    background: '#FFFFFF'
                  }}
                >
                  <button
                    type="button"
                    className="ses-btn-secondary"
                    style={{ fontSize: '12px', padding: '6px 14px' }}
                    onClick={() => { setSelectedDayDetailsModal(null); setDayModalStudentSearch(''); setDayModalSlotFilter('All'); }}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
{/* Single Session Detail Popup (When clicked) */}
              {selectedSessionDetail && (
                <div className="ses-detail-popup-overlay" onClick={() => setSelectedSessionDetail(null)}>
                  <div className="ses-detail-popup" onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #E2E8F0', paddingBottom: '12px', marginBottom: '16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '20px' }}>🏄‍♂️</span>
                        <h3 style={{ margin: 0, fontSize: '18px', color: '#050B1A', fontFamily: 'Outfit, sans-serif' }}>
                          Session Details
                        </h3>
                      </div>
                      <button className="ses-modal-close" style={{ width: '28px', height: '28px', fontSize: '12px' }} onClick={() => setSelectedSessionDetail(null)}>✕</button>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '14px' }}>
                      <div className="ses-detail-row">
                        <span className="ses-detail-label">Student</span>
                        <span className="ses-detail-val" style={{ fontWeight: 700, color: '#0F172A' }}>
                          {selectedSessionDetail.guest_name ? selectedSessionDetail.guest_name : selectedSessionDetail.student}
                          {selectedSessionDetail.guest_name && (
                            <span style={{ marginLeft: '8px', fontSize: '11px', background: '#FEF3C7', color: '#92400E', border: '1px solid #FDE68A', borderRadius: '4px', padding: '1px 5px', fontWeight: 700 }}>
                              👥 Guest ({selectedSessionDetail.student})
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="ses-detail-row">
                        <span className="ses-detail-label">Instructor / Coach</span>
                        <span className="ses-detail-val" style={{ color: '#0F766E', fontWeight: 600 }}>{selectedSessionDetail.instructor}</span>
                      </div>
                      <div className="ses-detail-row">
                        <span className="ses-detail-label">Date & Time</span>
                        <span className="ses-detail-val">{selectedSessionDetail.date} at {selectedSessionDetail.time} ({selectedSessionDetail.duration_mins}m)</span>
                      </div>
                      <div className="ses-detail-row">
                        <span className="ses-detail-label">Surf Spot</span>
                        <span className="ses-detail-val">🌊 {selectedSessionDetail.location}</span>
                      </div>
                      <div className="ses-detail-row">
                        <span className="ses-detail-label">Ocean Conditions</span>
                        <span className="ses-badge-cond" style={{ backgroundColor: `${conditionColor(selectedSessionDetail.condition)}18`, color: conditionColor(selectedSessionDetail.condition) }}>
                          {selectedSessionDetail.condition}
                        </span>
                      </div>
                      <div className="ses-detail-row">
                        <span className="ses-detail-label">Status</span>
                        {(() => {
                          const effStatus = formatSessionStatus(selectedSessionDetail);
                          return (
                            <span className="ses-status-pill" style={{ backgroundColor: statusBg(selectedSessionDetail), color: statusColor(selectedSessionDetail) }}>
                              {effStatus}
                            </span>
                          );
                        })()}
                      </div>
                      {selectedSessionDetail.notes && (
                        <div style={{ background: '#F8FAFC', padding: '10px 14px', borderRadius: '8px', border: '1px solid #E2E8F0', marginTop: '6px' }}>
                          <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Coach Notes:</span>
                          <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#334155' }}>{selectedSessionDetail.notes}</p>
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
                      <button
                        className="ses-btn-primary"
                        style={{ width: '100%', padding: '10px' }}
                        onClick={() => {
                          const videoParam = selectedSessionDetail.video_url ? `&video=${encodeURIComponent(selectedSessionDetail.video_url)}` : '';
                          navigate(`/analysis?student=${encodeURIComponent(selectedSessionDetail.student || '')}&date=${encodeURIComponent(selectedSessionDetail.date || '')}${videoParam}&athletes=${encodeURIComponent(JSON.stringify([selectedSessionDetail.student]))}`);
                        }}
                      >
                        Launch AI Video Analysis
                      </button>
                    </div>
                  </div>
                </div>
              )}

            </div>
          </div>
            </div>
        )}

        {/* ─── SCHEDULE SESSION POPUP MODAL (STEP 1, 2, 3 WIZARD) ─── */}
        {showScheduleModal && canManageSessions && (
          <NewSession
            isModal={true}
            initialDate={scheduleModalInitialDate}
            onClose={() => {
              setShowScheduleModal(false);
              if (searchParams.get('action') === 'new_session' || searchParams.get('action') === 'schedule' || searchParams.get('new_session') === 'true') {
                const newParams = new URLSearchParams(searchParams);
                newParams.delete('action');
                newParams.delete('new_session');
                setSearchParams(newParams, { replace: true });
              }
            }}
            onSessionCreated={() => {
              setShowScheduleModal(false);
              if (searchParams.get('action') === 'new_session' || searchParams.get('action') === 'schedule' || searchParams.get('new_session') === 'true') {
                const newParams = new URLSearchParams(searchParams);
                newParams.delete('action');
                newParams.delete('new_session');
                setSearchParams(newParams, { replace: true });
              }
              fetchSessions();
            }}
          />
        )}

        {/* ─── EDIT SESSION WIZARD (NewSession pre-filled) ─── */}
        {editSessionData && canManageSessions && (
          <NewSession
            isModal={true}
            editSession={editSessionData}
            onClose={() => {
              setEditSessionData(null);
            }}
            onSessionCreated={() => {
              setEditSessionData(null);
              closeSessionHub();
              showToast('Session updated successfully', 'success');
              fetchSessions();
            }}
          />
        )}

        {/* In-App Confirmation Modal (Replaces Native Browser window.confirm) */}
        {confirmModal.isOpen && (
          <div
            className="ses-confirm-overlay"
            onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.65)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 9999,
              padding: '16px',
              animation: 'sesFadeIn 0.15s ease-out'
            }}
          >
            <div
              className="ses-confirm-box"
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: '18px',
                padding: '28px',
                maxWidth: '460px',
                width: '100%',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25), 0 0 0 1px rgba(0, 0, 0, 0.05)',
                animation: 'sesPopIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
                <div style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '12px',
                  backgroundColor: confirmModal.isDanger ? '#FEE2E2' : '#EFF6FF',
                  color: confirmModal.isDanger ? '#EF4444' : '#2563EB',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  {confirmModal.isDanger ? (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 6h18" />
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                      <line x1="10" y1="11" x2="10" y2="17" />
                      <line x1="14" y1="11" x2="14" y2="17" />
                    </svg>
                  ) : (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="12" y1="8" x2="12" y2="12" />
                      <line x1="12" y1="16" x2="12.01" y2="16" />
                    </svg>
                  )}
                </div>

                <div style={{ flex: 1 }}>
                  <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: 800, color: '#0F172A', letterSpacing: '-0.3px' }}>
                    {confirmModal.title}
                  </h3>
                  <p style={{ margin: 0, fontSize: '14px', lineHeight: '1.5', color: '#64748B' }}>
                    {confirmModal.message}
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '24px' }}>
                <button
                  type="button"
                  onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '10px',
                    border: '1.5px solid #E2E8F0',
                    backgroundColor: '#F8FAFC',
                    color: '#475569',
                    fontSize: '13.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseOver={(e) => { e.currentTarget.style.backgroundColor = '#F1F5F9'; e.currentTarget.style.borderColor = '#CBD5E1'; }}
                  onMouseOut={(e) => { e.currentTarget.style.backgroundColor = '#F8FAFC'; e.currentTarget.style.borderColor = '#E2E8F0'; }}
                >
                  {confirmModal.cancelText || 'Cancel'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (confirmModal.onConfirm) confirmModal.onConfirm();
                  }}
                  style={{
                    padding: '10px 20px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: confirmModal.isDanger ? '#EF4444' : '#0D9488',
                    color: '#FFFFFF',
                    fontSize: '13.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: confirmModal.isDanger ? '0 4px 12px rgba(239, 68, 68, 0.3)' : '0 4px 12px rgba(13, 148, 136, 0.3)',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseOver={(e) => { e.currentTarget.style.backgroundColor = confirmModal.isDanger ? '#DC2626' : '#0F766E'; }}
                  onMouseOut={(e) => { e.currentTarget.style.backgroundColor = confirmModal.isDanger ? '#EF4444' : '#0D9488'; }}
                >
                  {confirmModal.confirmText || 'Confirm'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* In-App Toast Notification (Replaces Native Browser alert) */}
        {toast && (
          <div
            style={{
              position: 'fixed',
              top: '24px',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 10000,
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              backgroundColor: '#FFFFFF',
              border: `1.5px solid ${toast.type === 'error' ? '#FECACA' : toast.type === 'info' ? '#BAE6FD' : '#A7F3D0'}`,
              borderRadius: '14px',
              padding: '12px 20px',
              boxShadow: '0 12px 30px -4px rgba(0, 0, 0, 0.18)',
              animation: 'sesSlideDown 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
              maxWidth: '90%',
              width: 'max-content'
            }}
          >
            <div style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              backgroundColor: toast.type === 'error' ? '#FEE2E2' : toast.type === 'info' ? '#E0F2FE' : '#D1FAE5',
              color: toast.type === 'error' ? '#EF4444' : toast.type === 'info' ? '#0284C7' : '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '14px',
              fontWeight: 800,
              flexShrink: 0
            }}>
              {toast.type === 'error' ? '✕' : toast.type === 'info' ? 'ℹ' : '✓'}
            </div>
            <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#0F172A' }}>
              {toast.message}
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#94A3B8',
                cursor: 'pointer',
                fontSize: '16px',
                padding: '2px 4px',
                marginLeft: '8px',
                lineHeight: 1
              }}
            >
              ✕
            </button>
          </div>
        )}

        {/* Multi-Coach Modal: Displays all assigned coaches with profile & reviews access */}
        {multiCoachModalData && (
          <div
            className="ses-modal-backdrop"
            onClick={() => setMultiCoachModalData(null)}
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.65)',
              backdropFilter: 'blur(4px)',
              WebkitBackdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 9999,
              padding: '16px'
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: '#FFFFFF',
                borderRadius: '18px',
                maxWidth: '460px',
                width: '100%',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                border: '1px solid #E2E8F0',
                overflow: 'hidden',
                animation: 'sesFadeInUp 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
              }}
            >
              {/* Header */}
              <div style={{
                background: 'linear-gradient(135deg, #F0FDFA 0%, #E6FFFA 100%)',
                padding: '20px 24px',
                borderBottom: '1px solid #CCFBF1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #0D9488 0%, #0284C7 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#FFFFFF',
                    fontSize: '18px',
                    boxShadow: '0 4px 10px rgba(13, 148, 136, 0.3)'
                  }}>
                    🏄‍♂️
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      Assigned Coaches
                      <span style={{
                        fontSize: '11px',
                        background: '#0D9488',
                        color: '#FFFFFF',
                        padding: '2px 8px',
                        borderRadius: '12px',
                        fontWeight: 700
                      }}>
                        {multiCoachModalData.names?.length || 2} Total
                      </span>
                    </h3>
                    <p style={{ margin: '3px 0 0', fontSize: '12.5px', color: '#64748B' }}>
                      Team coaches assigned to this session
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMultiCoachModalData(null)}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#64748B',
                    cursor: 'pointer',
                    fontSize: '14px',
                    fontWeight: 700,
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = '#F1F5F9'; e.currentTarget.style.color = '#0F172A'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = '#FFFFFF'; e.currentTarget.style.color = '#64748B'; }}
                >
                  ✕
                </button>
              </div>

              {/* Coaches List */}
              <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {(multiCoachModalData.names || []).map((name, idx) => {
                  const coachObj = (allInstructorsList || []).find(
                    c => c.name?.toLowerCase().trim() === name.toLowerCase().trim()
                  );
                  const initial = name.charAt(0).toUpperCase();
                  const bgGradients = [
                    'linear-gradient(135deg, #0D9488 0%, #0284C7 100%)',
                    'linear-gradient(135deg, #7C3AED 0%, #2563EB 100%)',
                    'linear-gradient(135deg, #D97706 0%, #EA580C 100%)',
                  ];
                  const coachId = coachObj?.id || (idx === 0 ? multiCoachModalData.instId : null);

                  return (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '14px 16px',
                        background: '#F8FAFC',
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        transition: 'all 0.15s ease'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#99F6E4'; e.currentTarget.style.background = '#F0FDFA'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#E2E8F0'; e.currentTarget.style.background = '#F8FAFC'; }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        {coachObj?.avatar ? (
                          <img
                            src={coachObj.avatar}
                            alt={name}
                            style={{
                              width: '42px',
                              height: '42px',
                              borderRadius: '50%',
                              objectFit: 'cover',
                              border: '2px solid #0D9488'
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: '42px',
                              height: '42px',
                              borderRadius: '50%',
                              background: bgGradients[idx % bgGradients.length],
                              color: '#FFFFFF',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '16px',
                              fontWeight: 800,
                              boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
                            }}
                          >
                            {initial}
                          </div>
                        )}
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '15px', fontWeight: 700, color: '#0F172A' }}>
                              {name}
                            </span>
                            <span style={{
                              fontSize: '10px',
                              fontWeight: 700,
                              padding: '2px 7px',
                              borderRadius: '8px',
                              background: idx === 0 ? '#CCFBF1' : '#E0E7FF',
                              color: idx === 0 ? '#0F766E' : '#4338CA',
                              letterSpacing: '0.2px'
                            }}>
                              {coachObj?.role || (idx === 0 ? 'Lead Coach' : 'Co-Coach')}
                            </span>
                          </div>
                          <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                            {coachObj?.specialization || 'Surfing Coach'}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setMultiCoachModalData(null);
                          handleOpenCoachModal(name, coachId);
                        }}
                        style={{
                          background: '#FFFFFF',
                          border: '1.5px solid #0D9488',
                          color: '#0D9488',
                          padding: '6px 12px',
                          borderRadius: '8px',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          transition: 'all 0.15s ease',
                          whiteSpace: 'nowrap'
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = '#0D9488'; e.currentTarget.style.color = '#FFFFFF'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = '#FFFFFF'; e.currentTarget.style.color = '#0D9488'; }}
                      >
                        Profile & Reviews →
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Footer */}
              <div style={{
                padding: '12px 24px 18px',
                borderTop: '1px solid #F1F5F9',
                display: 'flex',
                justifyContent: 'flex-end',
                background: '#FAFAFA'
              }}>
                <button
                  type="button"
                  onClick={() => setMultiCoachModalData(null)}
                  style={{
                    padding: '8px 18px',
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    background: '#FFFFFF',
                    color: '#475569',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Coach Profile & Student Review Modal */}
        <CoachProfileModal
          isOpen={Boolean(selectedCoachForModal)}
          onClose={() => setSelectedCoachForModal(null)}
          coachId={selectedCoachForModal?.id}
          coachName={selectedCoachForModal?.name}
          currentUser={currentUser}
        />
      </main>

      <style>{`
        .ses-page { display: flex; min-height: 100vh; background: #F8FAFC; font-family: 'Instrument Sans', sans-serif; padding-top: 0px; box-sizing: border-box; width: 100%; }
        .ses-main { flex: 1; padding: 24px 40px 120px 40px; display: flex; flex-direction: column; gap: 24px; width: 100%; box-sizing: border-box; }

        /* Header */
        .ses-header { display: flex; justify-content: space-between; align-items: center; }
        .ses-header-info { display: flex; flex-direction: column; align-items: flex-start; text-align: left; }
        .ses-title { font-family: 'Outfit', sans-serif; font-size: 24px; font-weight: 700; color: #0F172A; margin: 0; line-height: 1.2; text-align: left; }
        .ses-live-pill {
          display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px;
          background: rgba(13, 148, 136, 0.1); border: 1px solid rgba(13, 148, 136, 0.3);
          border-radius: 20px; font-size: 11px; font-weight: 700; color: #0D9488; letter-spacing: 0.5px;
        }
        .ses-pulsing-dot {
          width: 7px; height: 7px; border-radius: 50%; background: #0D9488;
          box-shadow: 0 0 0 0 rgba(13, 148, 136, 0.7); animation: ses-pulse 1.8s infinite;
        }
        @keyframes ses-pulse {
          0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(13, 148, 136, 0.7); }
          70% { transform: scale(1); box-shadow: 0 0 0 6px rgba(13, 148, 136, 0); }
          100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(13, 148, 136, 0); }
        }

        .ses-actions { display: flex; gap: 12px; }
        .ses-btn-secondary {
          display: inline-flex; align-items: center; gap: 8px; padding: 10px 18px;
          background: #FFFFFF; border: 1.5px solid #CBD5E1; border-radius: 10px;
          font-family: 'Outfit', sans-serif; font-size: 14px; font-weight: 600; color: #0F172A; cursor: pointer;
          transition: all 0.2s; box-shadow: 0 1px 2px rgba(0,0,0,0.05);
        }
        .ses-btn-secondary:hover { background: #F1F5F9; border-color: #94A3B8; }
        
        .ses-btn-primary {
          display: inline-flex; align-items: center; gap: 8px; padding: 10px 20px;
          background: #F43F5E; border: none; border-radius: 10px;
          font-family: 'Outfit', sans-serif; font-size: 14px; font-weight: 600; color: #FFFFFF; cursor: pointer;
          transition: all 0.2s; box-shadow: 0 4px 12px rgba(244, 63, 94, 0.25);
        }
        .ses-btn-primary:hover { background: #E11D48; transform: translateY(-1px); }

        /* Filters Container */
        .ses-filters-container {
          background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 14px; padding: 16px 20px;
          display: flex; flex-direction: column; gap: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.03);
        }
        .ses-filters-top {
          display: flex; gap: 12px; flex-wrap: wrap; align-items: flex-end;
        }

        .ses-search-box {
          display: flex; align-items: center; gap: 8px; padding: 0 14px; height: 42px;
          background: #F8FAFC; border: 1.5px solid #E2E8F0; border-radius: 8px;
          flex: 1; min-width: 220px; transition: border-color 0.2s;
        }
        .ses-search-box:focus-within { border-color: #0D9488; background: #FFFFFF; }
        .ses-search-input {
          border: none; outline: none; background: transparent; width: 100%; font-size: 14px; color: #0F172A;
        }
        .ses-clear-btn {
          border: none; background: #CBD5E1; color: #475569; width: 18px; height: 18px;
          border-radius: 50%; display: flex; align-items: center; justify-content: center;
          font-size: 12px; cursor: pointer;
        }

        .ses-select-wrap {
          display: flex; flex-direction: column; gap: 4px; min-width: 140px;
        }
        .ses-select-label {
          font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748B; letter-spacing: 0.5px;
        }
        .ses-select {
          height: 42px; padding: 0 12px; background: #F8FAFC; border: 1.5px solid #E2E8F0; border-radius: 8px;
          font-size: 13px; font-weight: 600; color: #0F172A; cursor: pointer; outline: none; transition: border-color 0.2s;
        }
        .ses-select:focus { border-color: #0D9488; background: #FFFFFF; }

        .ses-reset-btn {
          display: flex; align-items: center; gap: 6px; height: 42px; padding: 0 14px;
          background: #FEE2E2; border: 1px solid #FECACA; border-radius: 8px;
          color: #DC2626; font-size: 13px; font-weight: 600; cursor: pointer; transition: all 0.2s;
        }
        .ses-reset-btn:hover { background: #FCA5A5; color: #991B1B; }

        .ses-filter-summary {
          display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: #64748B;
          padding-top: 8px; border-top: 1px solid #F1F5F9;
        }
        .ses-filter-active-pill {
          background: #CCFBF1; color: #0F766E; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 12px;
        }

        .ses-btn-select-all {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          background: #E0F2FE;
          color: #0284C7;
          border: 1.5px solid #BAE6FD;
          border-radius: 8px;
          font-family: 'Outfit', sans-serif;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .ses-btn-select-all:hover {
          background: #BAE6FD;
          color: #0369A1;
        }

        .ses-bulk-bar {
          background: #0F172A;
          color: #FFFFFF;
          border-radius: 12px;
          padding: 12px 20px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 16px;
          box-shadow: 0 8px 24px rgba(15, 23, 42, 0.18);
          animation: ses-slide-down 0.2s ease-out;
        }
        @keyframes ses-slide-down {
          from { opacity: 0; transform: translateY(-6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .ses-bulk-count-badge {
          background: rgba(255, 255, 255, 0.18);
          color: #FFFFFF;
          font-weight: 700;
          font-size: 13px;
          padding: 4px 12px;
          border-radius: 20px;
        }
        .ses-bulk-btn-clear {
          background: none; border: none; color: #94A3B8; font-size: 12px; font-weight: 600; cursor: pointer; text-decoration: underline;
        }
        .ses-bulk-btn-clear:hover { color: #FFFFFF; }
        .ses-bulk-btn-delete {
          display: inline-flex; align-items: center; gap: 6px; background: #EF4444; color: #FFFFFF;
          border: none; border-radius: 8px; padding: 7px 14px; font-size: 12px; font-weight: 700; cursor: pointer;
          transition: all 0.15s ease;
        }
        .ses-bulk-btn-delete:hover { background: #DC2626; transform: scale(1.02); }
        .ses-bulk-btn-complete {
          display: inline-flex; align-items: center; gap: 6px; background: #0D9488; color: #FFFFFF;
          border: none; border-radius: 8px; padding: 7px 14px; font-size: 12px; font-weight: 700; cursor: pointer;
          transition: all 0.15s ease;
        }
        .ses-bulk-btn-complete:hover { background: #0F766E; transform: scale(1.02); }
        
        .ses-checkbox-custom {
          width: 17px; height: 17px; border-radius: 4px; border: 1.5px solid #CBD5E1;
          background: #FFFFFF; cursor: pointer; accent-color: #0D9488;
          display: inline-block; vertical-align: middle;
        }

        .ses-table-container {
          width: 100%; box-sizing: border-box; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; 
          box-shadow: 0 1px 3px rgba(0,0,0,0.03); overflow-x: auto;
        }
        .ses-table { width: 100%; min-width: 1120px; border-collapse: collapse; text-align: left; table-layout: auto; }
        .ses-table th {
          padding: 14px 16px; font-size: 11px; font-weight: 700;
          color: #64748B; text-transform: uppercase; background: #F8FAFC;
          position: sticky; top: 0; z-index: 1; letter-spacing: 0.6px;
          border-bottom: 1px solid #E2E8F0;
          box-sizing: border-box;
        }
        .ses-table td { padding: 14px 16px; vertical-align: middle; box-sizing: border-box; }
        .ses-table-row:hover { background-color: #F8FAFC; }
        .ses-td-primary { font-size: 13.5px; font-weight: 600; color: #0F172A; line-height: 1.4; }
        .ses-td-secondary { font-size: 12px; color: #64748B; line-height: 1.4; margin-top: 2px; }
        
        .ses-badge-cond {
          display: inline-block; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 700; text-transform: uppercase;
        }
        .ses-badge-type {
          display: inline-block; padding: 3px 8px; border-radius: 6px; font-size: 11px; font-weight: 700; text-transform: uppercase;
          background: rgba(100, 116, 139, 0.12); color: #475569; white-space: nowrap;
        }
        .ses-status-pill {
          display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 20px;
          font-size: 11.5px; font-weight: 700; text-transform: uppercase;
        }
        .ses-status-dot {
          width: 6px; height: 6px; border-radius: 50%;
        }

        /* Multi-Coach Badge & Tooltip Popover */
        .ses-multi-coach-wrapper {
          position: relative;
          display: inline-flex;
          align-items: center;
          outline: none;
        }
        .ses-multi-coach-tooltip {
          position: absolute;
          bottom: calc(100% + 8px);
          left: 50%;
          transform: translateX(-50%) translateY(4px);
          background: #0F172A;
          color: #FFFFFF;
          padding: 8px 12px;
          border-radius: 10px;
          box-shadow: 0 10px 25px -3px rgba(15, 23, 42, 0.45);
          font-family: 'Outfit', sans-serif;
          font-size: 11.5px;
          z-index: 1000;
          pointer-events: none;
          opacity: 0;
          visibility: hidden;
          transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
          white-space: nowrap;
          border: 1px solid rgba(255, 255, 255, 0.12);
          min-width: 160px;
        }
        .ses-multi-coach-tooltip::after {
          content: '';
          position: absolute;
          top: 100%;
          left: 50%;
          transform: translateX(-50%);
          border-width: 5px;
          border-style: solid;
          border-color: #0F172A transparent transparent transparent;
        }
        .ses-multi-coach-wrapper:hover .ses-multi-coach-tooltip,
        .ses-multi-coach-wrapper:focus .ses-multi-coach-tooltip,
        .ses-multi-coach-wrapper:focus-within .ses-multi-coach-tooltip,
        .ses-multi-coach-wrapper:active .ses-multi-coach-tooltip {
          opacity: 1;
          visibility: visible;
          transform: translateX(-50%) translateY(0);
        }
        .ses-mct-title {
          font-size: 10.5px;
          font-weight: 800;
          color: #2DD4BF;
          margin-bottom: 5px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          display: flex;
          align-items: center;
          gap: 5px;
        }
        .ses-mct-list {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .ses-mct-item {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          font-weight: 600;
          color: #F8FAFC;
        }
        .ses-mct-num {
          color: #94A3B8;
          font-size: 10.5px;
          font-weight: 700;
        }
        .ses-mct-name {
          color: #FFFFFF;
        }
        .ses-mct-sub {
          font-size: 9.5px;
          color: #94A3B8;
          margin-top: 5px;
          border-top: 1px solid rgba(255, 255, 255, 0.12);
          padding-top: 4px;
        }

        .ses-actions-row { display: flex; gap: 6px; justify-content: flex-end; align-items: center; white-space: nowrap; flex-shrink: 0; }
        .ses-icon-btn {
          width: 30px; height: 30px; border-radius: 6px; border: 1px solid #E2E8F0;
          background: #FFFFFF; color: #64748B; display: flex; align-items: center; justify-content: center;
          cursor: pointer; transition: all 0.2s; flex-shrink: 0;
        }
        .ses-icon-btn:hover { background: #F1F5F9; color: #0F172A; border-color: #CBD5E1; }

        .ses-btn-delete-session {
          width: 30px; height: 30px; border-radius: 6px; border: 1px solid #FECACA;
          background: #FEF2F2; color: #EF4444; display: flex; align-items: center; justify-content: center;
          cursor: pointer; transition: all 0.2s ease; flex-shrink: 0;
        }
        .ses-btn-delete-session:hover {
          background: #FEE2E2; border-color: #F87171; color: #DC2626; transform: scale(1.06);
        }
        
        .ses-btn-student-video {
          display: inline-flex; align-items: center; gap: 4px; padding: 5px 9px;
          border-radius: 6px; font-family: 'Outfit', sans-serif; font-size: 11.5px;
          cursor: pointer; transition: all 0.2s ease; flex-shrink: 0; white-space: nowrap;
        }
        .ses-btn-student-video.has-video {
          background: #CCFBF1; color: #0F766E; border: 1px solid #0D9488; font-weight: 700;
          box-shadow: 0 1px 3px rgba(13, 148, 136, 0.15);
        }
        .ses-btn-student-video.has-video:hover {
          background: #99F6E4; border-color: #0F766E; color: #115E59; transform: translateY(-1px);
        }
        .ses-btn-student-video.no-video {
          background: #F8FAFC; color: #0D9488; border: 1px dashed #0D9488; font-weight: 600;
        }
        .ses-btn-student-video.no-video:hover {
          background: #F0FDFA; border-color: #0F766E; color: #0F766E; transform: translateY(-1px);
        }

        .ses-btn-view-analysis {
          display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px;
          border-radius: 6px;
          font-family: 'Outfit', sans-serif; font-size: 11.5px; font-weight: 600;
          cursor: pointer; transition: all 0.2s ease;
          border: 1px solid transparent; flex-shrink: 0;
        }
        .ses-btn-view-analysis.ses-btn-analysis-active {
          background: #0D9488; color: #FFFFFF; border-color: #0D9488;
          box-shadow: 0 2px 5px rgba(13, 148, 136, 0.2);
        }
        .ses-btn-view-analysis.ses-btn-analysis-active:hover {
          background: #0F766E; border-color: #0F766E; transform: translateY(-1px);
          box-shadow: 0 4px 8px rgba(13, 148, 136, 0.3);
        }
        .ses-btn-view-analysis.ses-btn-analysis-muted {
          background: #F1F5F9; color: #94A3B8; border-color: #E2E8F0;
          font-weight: 500;
        }
        .ses-btn-view-analysis.ses-btn-analysis-muted:hover {
          background: #E2E8F0; color: #475569; border-color: #CBD5E1;
        }

        .ses-whatsapp-quick-btn {
          display: inline-flex; align-items: center; gap: 4px; padding: 6px 10px;
          background: #25D366; color: #FFFFFF; font-size: 11px; font-weight: 700;
          border-radius: 6px; text-decoration: none; transition: all 0.2s;
        }
        .ses-whatsapp-quick-btn:hover { background: #1EBE5B; transform: translateY(-1px); }

        /* Metrics Row - Placed Horizontally Between Filters & Table */
        .ses-metrics-row {
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          gap: 14px;
        }
        .ses-metrics-row.student-view {
          grid-template-columns: repeat(4, 1fr);
        }
        @media (max-width: 1200px) {
          .ses-metrics-row {
            grid-template-columns: repeat(3, 1fr);
          }
          .ses-metrics-row.student-view {
            grid-template-columns: repeat(2, 1fr);
          }
        }
        @media (max-width: 768px) {
          .ses-metrics-row {
            grid-template-columns: repeat(2, 1fr);
            gap: 10px;
          }
        }
        @media (max-width: 500px) {
          .ses-metrics-row {
            grid-template-columns: repeat(2, 1fr);
            gap: 8px;
          }
          .ses-status-metric-card {
            padding: 12px 10px !important;
            border-radius: 10px !important;
          }
        }
        
        .ses-status-metric-card {
          background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 14px; padding: 18px 20px;
          display: flex; flex-direction: column; gap: 4px; box-shadow: 0 1px 3px rgba(0,0,0,0.02);
          transition: all 0.2s ease;
        }
        .ses-status-metric-card.upcoming-card {
          background: #F0F9FF; border: 1.5px solid #BAE6FD;
        }
        .ses-status-metric-card.upcoming-card .ses-smc-label {
          color: #0369A1;
        }
        .ses-status-metric-card.inprogress-card {
          background: #F0FDFA; border: 1.5px solid #99F6E4;
        }
        .ses-status-metric-card.inprogress-card .ses-smc-label {
          color: #0F766E;
        }
        .ses-status-metric-card.pending-review-card,
        .ses-status-metric-card.pending-card {
          background: #FFFBEB; border: 1.5px solid #FDE68A;
        }
        .ses-status-metric-card.pending-review-card .ses-smc-label,
        .ses-status-metric-card.pending-card .ses-smc-label {
          color: #B45309;
        }
        .ses-status-metric-card.booked-card {
          background: #F8FAFC; border: 1.5px solid #E2E8F0;
        }
        .ses-status-metric-card.completed-card {
          background: #F0FDF4; border: 1.5px solid #BBF7D0;
        }
        .ses-status-metric-card.completed-card .ses-smc-label {
          color: #15803D;
        }
        .ses-status-metric-card.students-card {
          background: #FAF5FF; border: 1.5px solid #E9D5FF;
        }
        .ses-status-metric-card.students-card .ses-smc-label {
          color: #7E22CE;
        }
        .ses-status-metric-card.active-filter {
          box-shadow: 0 0 0 2.5px #0284C7, 0 6px 16px rgba(2, 132, 199, 0.2);
          transform: translateY(-2px);
        }
        .ses-status-metric-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 18px rgba(0,0,0,0.04);
        }
        .ses-smc-label {
          font-size: 11px; font-weight: 800; color: #475569; text-transform: uppercase; letter-spacing: 0.6px;
        }
        .ses-smc-value {
          font-family: 'Outfit', sans-serif; font-size: 34px; font-weight: 800; color: #0F172A; line-height: 1.1; margin: 2px 0;
        }
        .ses-smc-sub {
          font-size: 13px; color: #64748B; font-weight: 500;
        }

        /* Calendar & Ground Ops Modal */
        .ses-modal-overlay {
          position: fixed; inset: 0; background: rgba(5, 11, 26, 0.8);
          -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px);
          display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 24px;
          overflow-y: auto;
          overscroll-behavior: contain;
          -webkit-transform: translate3d(0, 0, 0);
          transform: translate3d(0, 0, 0);
          -webkit-backface-visibility: hidden;
          backface-visibility: hidden;
        }
        .ses-modal-box {
          background: #FFFFFF; border-radius: 20px; max-width: 1100px; width: 100%; max-height: 90vh;
          display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,0.35);
          border: 1px solid rgba(255,255,255,0.2);
          -webkit-transform: translate3d(0, 0, 0);
          transform: translate3d(0, 0, 0);
          -webkit-backface-visibility: hidden;
          backface-visibility: hidden;
        }
        .ses-hub-modal {
          max-width: 1020px !important;
          width: 95% !important;
          height: min(720px, 92vh) !important;
          min-height: min(600px, 85vh) !important;
          max-height: 92vh !important;
        }
        @media (max-width: 768px) {
          .ses-hub-modal {
            width: 96vw !important;
            max-width: 96vw !important;
            height: 92vh !important;
            min-height: 0 !important;
            max-height: 92vh !important;
            border-radius: 14px !important;
          }
          .ses-hub-header {
            position: relative !important;
            padding: 12px 14px !important;
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 8px !important;
          }
          .ses-hub-header-left {
            width: 100% !important;
            padding-right: 40px !important;
            box-sizing: border-box !important;
          }
          .ses-hub-title-row {
            gap: 6px !important;
          }
          .ses-hub-title-row h2 {
            font-size: 16px !important;
          }
          .ses-hub-meta-row {
            gap: 4px 8px !important;
            margin-top: 6px !important;
            font-size: 11px !important;
            line-height: 1.35 !important;
          }
          .ses-hub-meta-dot {
            display: none !important;
          }
          .ses-hub-meta-row > span {
            background: #F1F5F9;
            padding: 2px 7px;
            border-radius: 6px;
            white-space: nowrap;
            max-width: 100%;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .ses-hub-header-right {
            position: static !important;
            justify-content: space-between !important;
            width: 100% !important;
            gap: 8px !important;
          }
          .ses-hub-header-right select {
            flex: 1 !important;
            min-width: 0 !important;
            font-size: 12px !important;
            padding: 6px 10px !important;
          }
          .ses-hub-header-right .ses-modal-close {
            position: absolute !important;
            top: 10px !important;
            right: 10px !important;
            width: 30px !important;
            height: 30px !important;
            font-size: 13px !important;
          }
          .ses-hub-tabs {
            padding: 6px 10px !important;
            gap: 4px !important;
            overflow-x: auto !important;
            -webkit-overflow-scrolling: touch;
            flex-wrap: nowrap !important;
          }
          .ses-hub-tabs .ses-modal-tab {
            padding: 6px 10px !important;
            font-size: 11.5px !important;
            white-space: nowrap !important;
            flex-shrink: 0 !important;
          }
          .ses-hub-body {
            padding: 10px !important;
          }
          .ses-hub-table-wrap {
            border: none !important;
            background: transparent !important;
            overflow-x: visible !important;
          }
          .ses-hub-students-table {
            min-width: 0 !important;
            width: 100% !important;
            display: block !important;
          }
          .ses-hub-students-table thead {
            display: none !important;
          }
          .ses-hub-students-table tbody {
            display: flex !important;
            flex-direction: column !important;
            gap: 8px !important;
          }
          .ses-hub-student-row {
            display: flex !important;
            flex-wrap: wrap !important;
            align-items: center !important;
            gap: 6px !important;
            padding: 10px !important;
            background: #FFFFFF !important;
            border: 1px solid #E2E8F0 !important;
            border-radius: 10px !important;
            box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
          }
          .ses-hub-td-idx {
            display: none !important;
          }
          .ses-hub-td-name {
            padding: 0 !important;
            flex: 1 1 100% !important;
            min-width: 0 !important;
          }
          .ses-hub-td-level,
          .ses-hub-td-status {
            padding: 0 !important;
            flex: 0 0 auto !important;
          }
          .ses-hub-td-level span,
          .ses-hub-td-status span {
            font-size: 10px !important;
            padding: 2px 7px !important;
          }
          .ses-hub-td-actions {
            padding: 6px 0 0 0 !important;
            border-top: 1px solid #F1F5F9 !important;
            flex: 1 1 100% !important;
            width: 100% !important;
            text-align: left !important;
            white-space: normal !important;
          }
          .ses-hub-actions-row {
            justify-content: flex-start !important;
            gap: 6px !important;
            flex-wrap: wrap !important;
            width: 100% !important;
          }
          .ses-hub-actions-row > a,
          .ses-hub-actions-row > button {
            flex: 1 1 auto !important;
            justify-content: center !important;
            padding: 6px 8px !important;
            font-size: 11px !important;
            text-align: center !important;
          }
          .ses-hub-footer {
            padding: 10px 12px !important;
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 8px !important;
            border-radius: 0 0 14px 14px !important;
          }
          .ses-hub-footer-left {
            width: 100% !important;
            justify-content: space-between !important;
            gap: 6px !important;
          }
          .ses-hub-eval-pill {
            width: 100% !important;
            justify-content: center !important;
            font-size: 11px !important;
            padding: 4px 8px !important;
            box-sizing: border-box !important;
            white-space: nowrap !important;
          }
          .ses-hub-footer-left > div {
            width: 100% !important;
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            gap: 6px !important;
          }
          .ses-hub-footer-left > div > button {
            width: 100% !important;
            justify-content: center !important;
            padding: 7px 8px !important;
            font-size: 11.5px !important;
            white-space: nowrap !important;
          }
          .ses-hub-footer-right {
            width: 100% !important;
            display: grid !important;
            grid-template-columns: 1fr 1.4fr !important;
            gap: 6px !important;
          }
          .ses-hub-footer-right > button {
            width: 100% !important;
            justify-content: center !important;
            padding: 8px 10px !important;
            font-size: 12px !important;
            white-space: nowrap !important;
          }
          .ses-hub-level-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            gap: 6px !important;
          }
          .ses-hub-level-grid > button {
            padding: 8px 10px !important;
            font-size: 11.5px !important;
            justify-content: flex-start !important;
            white-space: normal !important;
            line-height: 1.2 !important;
            min-height: 36px !important;
          }
          .ses-hub-level-grid > button:last-child {
            grid-column: 1 / -1 !important;
            justify-content: center !important;
          }
        }
        .ses-modal-header {
          display: flex; justify-content: space-between; align-items: center; padding: 20px 28px;
          border-bottom: 1px solid #E2E8F0; background: #FFFFFF;
        }
        .ses-modal-icon-badge {
          width: 44px; height: 44px; border-radius: 12px; background: #CCFBF1;
          display: flex; align-items: center; justify-content: center;
        }
        .ses-modal-tabs {
          display: flex; gap: 6px; background: #F1F5F9; padding: 4px; border-radius: 10px; margin-left: 20px;
        }
        .ses-modal-tab {
          padding: 6px 14px; border: none; border-radius: 8px; font-size: 13px; font-weight: 600;
          color: #64748B; background: transparent; cursor: pointer; transition: all 0.2s;
        }
        .ses-modal-tab.active {
          background: #FFFFFF; color: #0F172A; box-shadow: 0 2px 4px rgba(0,0,0,0.06);
        }
        .ses-modal-close {
          background: #F1F5F9; border: none; width: 34px; height: 34px; border-radius: 50%;
          font-size: 15px; font-weight: 700; color: #475569; cursor: pointer; transition: all 0.2s;
        }
        .ses-modal-close:hover { background: #E2E8F0; color: #0F172A; }

        .ses-modal-content-scroll {
          padding: 24px 28px; overflow-y: auto; flex: 1;
        }

        .ses-cal-main-modal {
          max-width: 1480px !important;
          width: 96vw !important;
          height: min(920px, 94vh) !important;
          max-height: 94vh !important;
        }
        .ses-cal-month-view {
          min-width: 1100px;
        }
        .ses-cal-nav-bar {
          display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;
        }
        .ses-cal-month-title {
          font-family: 'Outfit', sans-serif; font-size: 22px; font-weight: 700; color: #050B1A;
        }
        .ses-cal-nav-btn {
          padding: 6px 14px; background: #F8FAFC; border: 1.5px solid #E2E8F0; border-radius: 8px;
          font-size: 13px; font-weight: 600; color: #334155; cursor: pointer; transition: all 0.2s;
        }
        .ses-cal-nav-btn:hover { background: #E2E8F0; }

        .ses-cal-grid-header {
          display: grid; grid-template-columns: repeat(7, minmax(145px, 1fr)); gap: 10px; margin-bottom: 8px; text-align: center;
        }
        .ses-cal-grid-th {
          font-size: 12px; font-weight: 700; color: #64748B; text-transform: uppercase; padding: 6px 0;
        }

        .ses-cal-days-grid {
          display: grid; grid-template-columns: repeat(7, minmax(145px, 1fr)); gap: 10px;
        }
        .ses-cal-day-cell {
          min-height: 275px; background: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 12px;
          padding: 10px; display: flex; flex-direction: column; gap: 4px; cursor: pointer; transition: all 0.2s;
        }
        .ses-cal-day-cell:hover { border-color: #0D9488; transform: translateY(-1px); box-shadow: 0 4px 10px rgba(0,0,0,0.04); }
        .ses-cal-day-cell.selected { border-color: #0D9488; background: rgba(13, 148, 136, 0.03); }
        .ses-cal-day-cell.today { border-color: #3B82F6; }
        .ses-cal-day-cell.empty { background: transparent; border-color: transparent; cursor: default; }

        .ses-cal-day-events::-webkit-scrollbar {
          width: 4px;
        }
        .ses-cal-day-events::-webkit-scrollbar-thumb {
          background: #CBD5E1;
          border-radius: 4px;
        }

        .ses-cal-day-num {
          display: flex; justify-content: space-between; align-items: center; font-size: 13px; font-weight: 700; color: #0F172A;
        }
        .ses-cal-today-badge {
          background: #F43F5E; color: #FFFFFF; padding: 2px 6px; border-radius: 6px; font-size: 11px;
        }
        .ses-cal-session-count-badge {
          background: #0D9488; color: #FFFFFF; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 10px;
        }

        .ses-cal-day-events { display: flex; flex-direction: column; gap: 3px; margin-top: 4px; }
        .ses-cal-event-pill {
          font-size: 11px; padding: 3px 6px; border-radius: 4px; border-left: 3px solid #0D9488;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #334155;
        }
        .ses-cal-more-events { font-size: 10px; color: #64748B; font-weight: 600; text-align: center; }
        .ses-cal-slot-box {
          transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .ses-cal-slot-box:hover {
          border-color: #CBD5E1 !important;
          box-shadow: 0 3px 10px rgba(15, 23, 42, 0.08) !important;
          transform: translateY(-1px);
        }
        .ses-cal-add-btn {
          transition: all 0.15s ease;
        }
        .ses-cal-add-btn:hover {
          background: #0D9488 !important;
          color: #FFFFFF !important;
          border-color: #0D9488 !important;
          border-style: solid !important;
        }

        .ses-cal-day-drawer {
          margin-top: 20px; background: #F8FAFC; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 18px;
        }
        .ses-cal-drawer-cards {
          display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px;
        }
        .ses-cal-drawer-item {
          background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 10px; padding: 12px;
          cursor: pointer; transition: all 0.2s;
        }
        .ses-cal-drawer-item:hover { border-color: #0D9488; box-shadow: 0 4px 8px rgba(0,0,0,0.04); }

        /* Timeline View */
        .ses-timeline-grid { display: flex; flex-direction: column; gap: 14px; }
        .ses-timeline-row {
          background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 16px;
          display: flex; gap: 20px; align-items: center;
        }
        .ses-timeline-time-label { width: 180px; flex-shrink: 0; display: flex; flex-direction: column; }
        .ses-timeline-cards-flex { display: flex; gap: 12px; flex: 1; flex-wrap: wrap; }
        .ses-timeline-card {
          background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 10px; padding: 12px;
          min-width: 220px; cursor: pointer; transition: all 0.2s;
        }
        .ses-timeline-card:hover { border-color: #0D9488; transform: translateY(-1px); }
        .ses-timeline-empty-slot {
          padding: 10px 16px; border: 1.5px dashed #CBD5E1; border-radius: 8px; font-size: 12px;
          font-weight: 600; color: #64748B; cursor: pointer; transition: all 0.2s;
        }
        .ses-timeline-empty-slot:hover { border-color: #0D9488; color: #0D9488; background: #CCFBF1; }

        /* Detail Popup */
        .ses-detail-popup-overlay {
          position: fixed; inset: 0; background: rgba(5, 11, 26, 0.65);
          -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px);
          display: flex; align-items: center; justify-content: center; z-index: 1100;
          -webkit-transform: translate3d(0, 0, 0);
          transform: translate3d(0, 0, 0);
          -webkit-backface-visibility: hidden;
          backface-visibility: hidden;
        }
        .ses-detail-popup {
          background: #FFFFFF; border-radius: 16px; max-width: 480px; width: 90%; padding: 24px;
          box-shadow: 0 20px 40px rgba(0,0,0,0.25);
          -webkit-transform: translate3d(0, 0, 0);
          transform: translate3d(0, 0, 0);
          -webkit-backface-visibility: hidden;
          backface-visibility: hidden;
        }
        .ses-detail-row {
          display: flex; justify-content: space-between; align-items: center;
          padding: 6px 0; border-bottom: 1px solid #F1F5F9;
        }
        .ses-detail-label { color: #64748B; font-size: 13px; }
        .ses-detail-val { font-size: 14px; }

        .ses-loading { display: flex; flex-direction: column; gap: 12px; justify-content: center; align-items: center; height: 260px; }
        .ses-spinner {
          width: 38px; height: 38px;
          border: 3.5px solid rgba(13, 148, 136, 0.2); border-top-color: #0D9488;
          border-radius: 50%; animation: ses-spin 0.7s linear infinite;
        }
        @keyframes ses-spin { to { transform: rotate(360deg); } }
        @keyframes sesPopIn {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes sesSlideDown {
          from { opacity: 0; transform: translate(-50%, -15px); }
          to { opacity: 1; transform: translate(-50%, 0); }
        }
        @keyframes sesFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        /* Mobile Scroll Indicator */
        .ses-mobile-scroll-indicator {
          display: none;
          background: #F0FDFA;
          border-bottom: 1px solid #CCFBF1;
          padding: 8px 14px;
          font-size: 12px;
          font-weight: 600;
          color: #0F766E;
          text-align: center;
        }

        /* Empty State Card */
        .ses-empty-state-card {
          text-align: center;
          padding: 48px 20px;
          width: 100%;
          box-sizing: border-box;
          background: #FFFFFF;
        }

        .ses-slot-tabs-bar {
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 10px 16px;
          background: #FFFFFF;
          border-radius: 14px;
          border: 1px solid #E2E8F0;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.03);
          margin: 12px 0 16px 0;
          min-width: 0;
        }
        .ses-slot-tabs-label {
          display: flex;
          align-items: center;
          gap: 8px;
          white-space: nowrap;
          font-weight: 700;
          font-size: 13px;
          color: #0F172A;
          flex-shrink: 0;
        }
        .ses-slot-tabs-icon {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 26px;
          height: 26px;
          border-radius: 8px;
          background: #F1F5F9;
          font-size: 13px;
        }
        .ses-slot-tabs-scroll {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: nowrap;
          overflow-x: auto;
          -webkit-overflow-scrolling: touch;
          scrollbar-width: none;
          -ms-overflow-style: none;
          padding: 4px 2px;
          flex: 1;
          min-width: 0;
        }
        .ses-slot-tabs-scroll::-webkit-scrollbar {
          display: none;
        }
        .ses-slot-tab-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 14px;
          border-radius: 20px;
          cursor: pointer;
          font-size: 12.5px;
          font-weight: 600;
          white-space: nowrap;
          transition: all 0.18s ease;
          border: 1px solid #E2E8F0;
          background: #F8FAFC;
          color: #475569;
          user-select: none;
        }
        .ses-slot-tab-btn:hover {
          background: #F1F5F9;
          border-color: #CBD5E1;
          color: #0F172A;
          transform: translateY(-1px);
        }
        .ses-slot-tab-btn.active {
          background: linear-gradient(135deg, #0D9488 0%, #0F766E 100%);
          border-color: #0D9488;
          color: #FFFFFF;
          font-weight: 700;
          box-shadow: 0 3px 10px rgba(13, 148, 136, 0.28);
          transform: translateY(-1px);
        }
        .ses-slot-tab-num {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: #E2E8F0;
          color: #64748B;
          font-size: 11px;
          font-weight: 700;
          transition: all 0.18s ease;
        }
        .ses-slot-tab-btn:hover .ses-slot-tab-num {
          background: #CBD5E1;
          color: #0F172A;
        }
        .ses-slot-tab-btn.active .ses-slot-tab-num {
          background: rgba(255, 255, 255, 0.24);
          color: #FFFFFF;
        }
        .ses-slot-tab-badge {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 2px 7px;
          border-radius: 10px;
          font-size: 11px;
          font-weight: 700;
          background: #E2E8F0;
          color: #475569;
          transition: all 0.18s ease;
        }
        .ses-slot-tab-btn:hover .ses-slot-tab-badge {
          background: #CBD5E1;
          color: #0F172A;
        }
        .ses-slot-tab-btn.active .ses-slot-tab-badge {
          background: rgba(255, 255, 255, 0.24);
          color: #FFFFFF;
        }

        /* Responsive Media Queries */
        @media (max-width: 900px) {
          .ses-page {
            flex-direction: column !important;
            width: 100% !important;
            overflow-x: hidden !important;
          }
          .ses-main {
            margin-top: 64px !important;
            padding: 16px 12px 100px 12px !important;
            width: 100% !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
            gap: 16px !important;
            overflow-x: hidden !important;
          }
          .ses-header {
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 14px !important;
          }
          .ses-title-wrap {
            flex-wrap: wrap !important;
            gap: 8px !important;
          }
          .ses-title {
            font-size: 24px !important;
          }
          .ses-subtitle {
            font-size: 12.5px !important;
          }
          .ses-actions {
            flex-direction: column !important;
            width: 100% !important;
            gap: 8px !important;
          }
          .ses-btn-secondary,
          .ses-btn-primary {
            width: 100% !important;
            justify-content: center !important;
            padding: 10px 14px !important;
            box-sizing: border-box !important;
          }
          .ses-filters-container {
            padding: 14px 12px !important;
            gap: 12px !important;
          }
          .ses-filters-top {
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 10px !important;
          }
          .ses-search-box {
            width: 100% !important;
            min-width: 0 !important;
            box-sizing: border-box !important;
          }
          .ses-select-wrap {
            width: 100% !important;
            min-width: 0 !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
          }
          .ses-select {
            width: 100% !important;
            box-sizing: border-box !important;
          }
          .ses-slot-tabs-bar {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 10px !important;
            padding: 12px 14px !important;
          }
          .ses-slot-tabs-scroll {
            width: 100% !important;
            padding: 2px 0 6px 0 !important;
          }
          .ses-metrics-row {
            grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)) !important;
            gap: 10px !important;
          }
          .ses-status-metric-card {
            padding: 12px 14px !important;
          }
          .ses-smc-label {
            font-size: 10px !important;
          }
          .ses-smc-value {
            font-size: 26px !important;
          }
          .ses-smc-sub {
            font-size: 11.5px !important;
          }
          .ses-mobile-scroll-indicator {
            display: block !important;
          }
          .ses-bulk-bar {
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 10px !important;
            padding: 12px 14px !important;
          }
          .ses-modal-box {
            width: 95% !important;
            max-height: 92vh !important;
            border-radius: 14px !important;
          }
          .ses-modal-overlay {
            padding: 12px !important;
          }
          .ses-modal-header {
            padding: 14px 16px !important;
            flex-wrap: wrap !important;
            gap: 10px !important;
          }
          .ses-modal-content-scroll {
            padding: 16px 14px !important;
          }
          .ses-cal-days-grid {
            gap: 4px !important;
          }
          .ses-cal-day-cell {
            min-height: 60px !important;
            padding: 4px !important;
          }
          .ses-cal-day-num {
            font-size: 11.5px !important;
          }
          .ses-cal-drawer-cards {
            grid-template-columns: 1fr !important;
          }
          .ses-day-modal-overlay {
            padding: 0 !important;
            align-items: stretch !important;
            justify-content: stretch !important;
            display: flex !important;
            background: rgba(15, 23, 42, 0.75) !important;
          }
          .ses-day-details-modal-box {
            width: 100% !important;
            max-width: 100vw !important;
            max-height: 100dvh !important;
            height: 100dvh !important;
            border-radius: 0 !important;
            margin: 0 !important;
            display: flex !important;
            flex-direction: column !important;
            box-shadow: none !important;
          }
          .ses-day-modal-header {
            padding: 10px 14px !important;
            display: flex !important;
            flex-direction: row !important;
            flex-wrap: nowrap !important;
            justify-content: space-between !important;
            align-items: center !important;
            flex-shrink: 0 !important;
            gap: 8px !important;
          }
          .ses-day-modal-header > div:first-child {
            flex: 1 !important;
            min-width: 0 !important;
          }
          .ses-day-modal-header .ses-modal-close {
            flex-shrink: 0 !important;
            margin: 0 !important;
            width: 28px !important;
            height: 28px !important;
          }
          .ses-day-details-content {
            padding: 12px 10px !important;
            gap: 10px !important;
            flex: 1 !important;
            overflow-y: auto !important;
            -webkit-overflow-scrolling: touch !important;
          }

          /* Compact mobile modal styles */
          .ses-day-filter-bar {
            padding: 8px 10px !important;
            gap: 6px !important;
            display: flex !important;
            align-items: center !important;
          }
          .ses-day-filter-bar input {
            height: 32px !important;
            font-size: 11.5px !important;
            padding: 4px 20px 4px 24px !important;
          }
          .ses-day-filter-bar select {
            height: 32px !important;
            font-size: 11px !important;
            padding: 4px 18px 4px 22px !important;
            max-width: 125px !important;
          }

          .ses-day-modal-student-row {
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 6px !important;
            padding: 8px 10px !important;
          }

          .ses-day-modal-actions {
            width: 100% !important;
            display: grid !important;
            grid-template-columns: repeat(3, 1fr) !important;
            gap: 5px !important;
            border-top: 1px dashed #E2E8F0 !important;
            padding-top: 6px !important;
            margin-top: 2px !important;
          }
          .ses-day-modal-actions > * {
            width: 100% !important;
            justify-content: center !important;
            text-align: center !important;
            padding: 6px 2px !important;
            font-size: 11px !important;
            font-weight: 700 !important;
            border-radius: 6px !important;
            box-sizing: border-box !important;
            min-height: 28px !important;
          }

          .ses-day-modal-footer {
            padding: 8px 12px !important;
            flex-shrink: 0 !important;
          }
          .ses-day-modal-footer .ses-btn-secondary {
            width: 100% !important;
            justify-content: center !important;
            padding: 8px !important;
            font-size: 13px !important;
            font-weight: 700 !important;
          }
          .ses-modal-content {
            width: calc(100vw - 12px) !important;
            max-width: calc(100vw - 12px) !important;
            max-height: 94dvh !important;
            border-radius: 14px !important;
          }
          .ses-modal-header {
            padding: 12px 14px !important;
          }
          .ses-modal-tabs {
            overflow-x: auto !important;
            flex-wrap: nowrap !important;
            padding: 0 10px !important;
            -webkit-overflow-scrolling: touch !important;
          }
          .ses-modal-tabs button {
            white-space: nowrap !important;
            padding: 10px 10px !important;
            font-size: 12px !important;
          }
          .ses-modal-body {
            padding: 12px 10px !important;
          }
          .ses-modal-footer {
            flex-wrap: wrap !important;
            gap: 8px !important;
            padding: 10px 12px !important;
          }
        }
      
      `}</style>
    </div>
  );
};

export default Sessions;
