import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import CoachProfileModal from '../components/CoachProfileModal';

const API = import.meta.env.VITE_API_URL || '';


const calculateAge = (dobString) => {
  if (!dobString) return '';
  try {
    const today = new Date();
    const birthDate = new Date(dobString);
    if (isNaN(birthDate.getTime())) return '';
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age >= 0 ? age : 0;
  } catch (e) {
    return '';
  }
};

const parseCoachNotes = (raw) => {
  if (!raw || typeof raw !== 'string') return null;
  const clean = raw.trim();
  if (!clean || clean.toLowerCase() === 'no notes recorded' || clean.toLowerCase() === 'no notes yet' || clean.toLowerCase() === 'no notes') {
    return null;
  }

  let waveCount = '';
  const waveMatch = clean.match(/Wave Count:\s*(\d+)/i);
  if (waveMatch) waveCount = waveMatch[1];

  let whatDidWell = '';
  let whatDidWellScore = '';
  const wellBlockMatch = clean.match(/What You did Well:\s*\n?([\s\S]*?)(?=(?:What to Improve:|$))/i);
  if (wellBlockMatch) {
    const block = wellBlockMatch[1];
    const scoreMatch = block.match(/\[\s*(\d+)\s*(?:out of|\/)\s*10\s*\]/i) || block.match(/\(\s*(\d+)\s*(?:out of|\/)\s*10\s*\)/i);
    if (scoreMatch) whatDidWellScore = scoreMatch[1];
    whatDidWell = block
      .replace(/\[\s*\d+\s*(?:out of|\/)\s*10\s*\]\.?/gi, '')
      .replace(/\(\s*\d+\s*(?:out of|\/)\s*10\s*\)/gi, '')
      .replace(/^-\s*/gm, '')
      .trim();
  }

  let whatToImprove = '';
  let whatToImproveScore = '';
  const impBlockMatch = clean.match(/What to Improve:\s*\n?([\s\S]*?)$/i);
  if (impBlockMatch) {
    const block = impBlockMatch[1];
    const scoreMatch = block.match(/\[\s*(\d+)\s*(?:out of|\/)\s*10\s*\]/i) || block.match(/\(\s*(\d+)\s*(?:out of|\/)\s*10\s*\)/i);
    if (scoreMatch) whatToImproveScore = scoreMatch[1];
    whatToImprove = block
      .replace(/\[\s*\d+\s*(?:out of|\/)\s*10\s*\]\.?/gi, '')
      .replace(/\(\s*\d+\s*(?:out of|\/)\s*10\s*\)/gi, '')
      .replace(/^-\s*/gm, '')
      .trim();
  }

  return {
    raw: clean,
    waveCount,
    whatDidWell,
    whatDidWellScore,
    whatToImprove,
    whatToImproveScore,
    hasStructured: Boolean(whatDidWell || whatToImprove || waveCount)
  };
};

const getCoachRemarksData = (session) => {
  if (!session) return null;
  const rawNotes = session.notes || session.coach_notes || session.session_notes || session.feedback || session.remarks || '';
  return parseCoachNotes(rawNotes);
};

const normalizeToYYYYMMDD = (dateStr) => {
  if (!dateStr) return '';
  const str = String(dateStr).trim();
  const yyyymmdd = str.match(/^(\d{4})[-/](\d{2})[-/](\d{2})/);
  if (yyyymmdd) return `${yyyymmdd[1]}-${yyyymmdd[2]}-${yyyymmdd[3]}`;
  const ddmmyyyy = str.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (ddmmyyyy) return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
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

const isSessionCompleted = (s) => {
  if (!s) return false;
  const st = String(s.status || '').toLowerCase().trim();
  if (st === 'pending for review' || st === 'pending review' || st === 'pending_review') return false;
  if (st === 'cancelled' || st === 'canceled') return false;
  if (st === 'completed' || st === 'finished' || st === 'attended') return true;
  const att = String(s.attendance || '').toLowerCase().trim();
  if (att === 'present' || att === 'completed') return true;
  return false;
};

const getSessionDisplayStatus = (s) => {
  if (!s) return 'Upcoming';
  const rawStatus = s.status;
  const rawDate = s.date;
  const rawTime = s.time;
  const rawDuration = s.duration_mins;

  const str = String(rawStatus || '').trim();
  const lower = str.toLowerCase();

  if (lower === 'cancelled' || lower === 'canceled') return 'Cancelled';
  if (lower === 'pending for review' || lower === 'pending review' || lower === 'pending_review') {
    return 'Pending for Review';
  }
  if (isSessionCompleted(s)) return 'Completed';

  if (rawDate) {
    const sessionISO = normalizeToYYYYMMDD(rawDate);
    const todayISO = getTodayYYYYMMDD();
    if (sessionISO) {
      if (sessionISO < todayISO) {
        return 'Pending for Review';
      } else if (sessionISO > todayISO) {
        return 'Upcoming';
      } else {
        if (rawTime) {
          const timeParts = String(rawTime).split(/\s*(?:[-–—]|to)\s*/i);
          const startMins = parseTimeStrToMinutes(timeParts[0]);
          if (startMins !== null) {
            let endMins = null;
            if (timeParts.length >= 2) endMins = parseTimeStrToMinutes(timeParts[1]);
            if (endMins === null || endMins <= startMins) {
              const dur = Number(rawDuration) || 60;
              endMins = startMins + dur;
            }
            const now = new Date();
            const nowMins = now.getHours() * 60 + now.getMinutes();
            if (nowMins < startMins) return 'Upcoming';
            if (nowMins >= endMins) return 'Pending for Review';
            return 'In Progress';
          }
        }
        return 'Upcoming';
      }
    }
  }

  if (lower === 'in progress' || lower === 'in_progress') return 'In Progress';
  if (lower === 'upcoming' || lower === 'scheduled') return 'Upcoming';
  return str || 'Upcoming';
};

const sortSessionsAscending = (sessionsList) => {
  return [...sessionsList].sort((a, b) => {
    const dateA = normalizeToYYYYMMDD(a.date) || a.date || '';
    const dateB = normalizeToYYYYMMDD(b.date) || b.date || '';
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    const timeA = parseTimeStrToMinutes(a.time) ?? 0;
    const timeB = parseTimeStrToMinutes(b.time) ?? 0;
    return timeA - timeB;
  });
};

const sortSessionsDescending = (sessionsList) => {
  return [...sessionsList].sort((a, b) => {
    const dateA = normalizeToYYYYMMDD(a.date) || a.date || '';
    const dateB = normalizeToYYYYMMDD(b.date) || b.date || '';
    if (dateA !== dateB) return dateB.localeCompare(dateA);
    const timeA = parseTimeStrToMinutes(a.time) ?? 0;
    const timeB = parseTimeStrToMinutes(b.time) ?? 0;
    return timeB - timeA;
  });
};

const StudentProfile = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mockHeats, setMockHeats] = useState([]);
  const [expandedHeatId, setExpandedHeatId] = useState(null);
  const [studentPublicBookings, setStudentPublicBookings] = useState([]);

  useEffect(() => {
    const targetSid = student?.id || id;
    if (!targetSid || targetSid === 'undefined' || targetSid === 'null') return;
    fetch(`${API}/api/students/${encodeURIComponent(targetSid)}/public-bookings`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.bookings)) setStudentPublicBookings(data.bookings);
      })
      .catch(() => { });
  }, [id, student?.id]);

  // Guard against invalid or undefined student IDs (e.g. /students/undefined)
  useEffect(() => {
    if (!id || id === 'undefined' || id === 'null') {
      try {
        const rawUser = sessionStorage.getItem('user') || localStorage.getItem('user');
        const u = rawUser ? JSON.parse(rawUser) : null;
        if (u && (u.role === 'athlete' || u.role === 'student' || u.role === 'user') && (u.student_id || u.id)) {
          navigate(`/students/${u.student_id || u.id}`, { replace: true });
          return;
        }
      } catch (e) { }
      navigate('/students', { replace: true });
    }
  }, [id, navigate]);

  // Auth state
  const [currentUser, setCurrentUser] = useState(null);
  const [selectedCoachForModal, setSelectedCoachForModal] = useState(null);

  const handleOpenCoachModal = (instName, instId) => {
    if (!instName || instName.includes('Not Assigned')) return;
    setSelectedCoachForModal({ id: instId || null, name: instName });
  };
  const [showEditModal, setShowEditModal] = useState(false);
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [guestFormList, setGuestFormList] = useState([]);
  const [savingGuests, setSavingGuests] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const avatarFileInputRef = useRef(null);
  const modalPhotoInputRef = useRef(null);

  // Primary Athlete Swap state
  const [swapModalGuest, setSwapModalGuest] = useState(null); // the guest to promote
  const [swappingPrimary, setSwappingPrimary] = useState(false);
  const [showAllCoaches, setShowAllCoaches] = useState(false);

  const handleOpenGuestModal = () => {
    const existing = student?.guests_details && student.guests_details.length > 0
      ? student.guests_details
      : [];
    if (existing.length === 0) {
      setGuestFormList([{ name: '', whatsapp_number: '', email: '', dob: '', age: '', level: 'Beginner' }]);
    } else {
      setGuestFormList(JSON.parse(JSON.stringify(existing)));
    }
    setShowGuestModal(true);
  };

  const handleAddGuestRow = () => {
    setGuestFormList(prev => [
      ...prev,
      { name: '', whatsapp_number: '', email: '', dob: '', age: '', level: 'Beginner' }
    ]);
  };

  const handleRemoveGuestRow = (index) => {
    setGuestFormList(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleGuestChange = (index, field, value) => {
    setGuestFormList(prev => {
      const updated = [...prev];
      let computedAge = updated[index]?.age || '';
      if (field === 'dob') {
        computedAge = calculateAge(value);
      }
      updated[index] = {
        ...updated[index],
        [field]: value,
        ...(field === 'dob' ? { age: computedAge } : {})
      };
      return updated;
    });
  };

  const handleSaveGuests = async (e) => {
    if (e) e.preventDefault();
    setSavingGuests(true);
    try {
      const token = sessionStorage.getItem('token');
      const updatedCount = Math.max(1, guestFormList.length);
      const res = await fetch(`${API}/api/students/${student?.id || id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          guests_count: updatedCount,
          guests_details: guestFormList
        })
      });

      if (res.ok || res.status === 200 || !API) {
        setStudent(prev => ({
          ...prev,
          guests_count: updatedCount,
          guests_details: guestFormList
        }));
        try {
          const savedUser = JSON.parse(sessionStorage.getItem('user') || '{}');
          if (savedUser && (savedUser.student_id === parseInt(id) || savedUser.id === parseInt(id))) {
            savedUser.guests_count = updatedCount;
            savedUser.guests_details = guestFormList;
            sessionStorage.setItem('user', JSON.stringify(savedUser));
          }
        } catch (err) { }
        setShowGuestModal(false);
        fetchStudent();
      } else {
        alert('Failed to update guests.');
      }
    } catch (err) {
      console.error('Error saving guests:', err);
      setStudent(prev => ({
        ...prev,
        guests_count: Math.max(1, guestFormList.length),
        guests_details: guestFormList
      }));
      setShowGuestModal(false);
    } finally {
      setSavingGuests(false);
    }
  };
  const [editForm, setEditForm] = useState({
    name: '',
    bio: '',
    age: '',
    division: '',
    stance: 'regular',
    waves_ridden: 0,
    max_speed: '0 mph',
    avg_session_mins: 0,
    performance_logs: '',
    whatsapp_number: '',
    guests_count: 1,
    course_duration: '3 Days Course',
    start_date: '',
    end_date: '',
    session_time: '',
    reminder_preference: 'WhatsApp Text',
    guests_details: [],
    image: ''
  });

  // Session Configuration Slot Date Filter State
  const [selectedSlotDate, setSelectedSlotDate] = useState(() => {
    return new Date().toISOString().split('T')[0];
  });

  const formatSlotDateDisplay = (dateStr) => {
    if (!dateStr) return 'Select Date';
    try {
      const d = new Date(dateStr + 'T00:00:00');
      return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    } catch (e) {
      return dateStr;
    }
  };

  // Password Management State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [isSavingPass, setIsSavingPass] = useState(false);
  const [passError, setPassError] = useState('');
  const [passSuccess, setPassSuccess] = useState('');
  const [showPassVisible, setShowPassVisible] = useState(false);
  const [showConfirmVisible, setShowConfirmVisible] = useState(false);

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setPassError('');
    setPassSuccess('');
    if (newPass.length < 6) {
      setPassError('Password must be at least 6 characters.');
      return;
    }
    if (newPass !== confirmPass) {
      setPassError('Passwords do not match.');
      return;
    }

    setIsSavingPass(true);
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const token = urlParams.get('token') || currentUser?.invite_token;

      let res;
      if (token) {
        res = await fetch(`${API}/api/invite/${token}/set-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: newPass })
        });
      } else {
        res = await fetch(`${API}/api/students/${student?.id || id}/set-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: newPass })
        });
      }

      const data = await res.json();
      if (res.ok && (data.success || data.message)) {
        setPassSuccess('Password updated successfully! You can now log in anytime with your email.');
        setStudent(prev => ({ ...prev, has_password: true, password_updated: true }));
        if (currentUser) {
          const updatedUser = { ...currentUser, has_password: true, password_updated: true };
          sessionStorage.setItem('user', JSON.stringify(updatedUser));
          setCurrentUser(updatedUser);
        }
        try {
          const emailLower = (student?.email || currentUser?.email || '').toLowerCase().trim();
          if (emailLower) {
            const updatedPassEmails = JSON.parse(localStorage.getItem('passwords_updated_emails') || '[]');
            if (!updatedPassEmails.includes(emailLower)) {
              updatedPassEmails.push(emailLower);
              localStorage.setItem('passwords_updated_emails', JSON.stringify(updatedPassEmails));
            }
            const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
            reqs.forEach(r => {
              if ((r.student_email || r.email || '').toLowerCase().trim() === emailLower) {
                r.password_updated = true;
                r.has_password = true;
              }
            });
            localStorage.setItem('school_join_requests', JSON.stringify(reqs));
          }
        } catch (e) { }

        // Remove invite token from URL so banner and modal never re-trigger on refresh
        try {
          window.history.replaceState({}, document.title, window.location.pathname);
        } catch (e) { }

        setTimeout(() => {
          setShowPasswordModal(false);
          setPassSuccess('');
          setNewPass('');
          setConfirmPass('');
        }, 1800);
      } else {
        setPassError(data.detail || data.message || 'Failed to update password.');
      }
    } catch (err) {
      setPassError('Network error. Please try again.');
    } finally {
      setIsSavingPass(false);
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const previewUrl = URL.createObjectURL(file);
    setEditForm(prev => ({ ...prev, image: previewUrl }));
    setUploadingPhoto(true);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch(`${API}/api/upload-image`, {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        if (data.url) {
          setEditForm(prev => ({ ...prev, image: data.url }));
          const token = sessionStorage.getItem('token');
          await fetch(`${API}/api/students/${id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ image: data.url })
          });
          fetchStudent();
        }
      }
    } catch (err) {
      console.error('Photo upload error:', err);
    } finally {
      setUploadingPhoto(false);
    }
  };

  // Available schools for joining
  const [schoolsList, setSchoolsList] = useState([]);
  const [selectedSchoolToJoin, setSelectedSchoolToJoin] = useState('');
  const [joiningSchool, setJoiningSchool] = useState(false);

  useEffect(() => {
    fetch(`${API}/api/schools`)
      .then(r => r.ok ? r.json() : [])
      .then(data => {
        let names = [];
        if (Array.isArray(data)) {
          names = data.map(s => (typeof s === 'string' ? s : s?.name)).filter(Boolean);
        }
        try {
          const savedSchools = JSON.parse(localStorage.getItem('saved_schools_list') || '[]');
          names = [...names, ...savedSchools];
        } catch (e) { }
        names = names.filter(Boolean);
        setSchoolsList(Array.from(new Set(names)));
      })
      .catch(() => {
        setSchoolsList([]);
      });
  }, []);

  const handleJoinSchoolSubmit = async () => {
    if (!selectedSchoolToJoin) return;
    setJoiningSchool(true);
    try {
      const emailLower = (student?.email || currentUser?.email || '').toLowerCase().trim();
      const studentName = student?.name || currentUser?.name || 'Registered Surfer';

      // 1. Save join request in localStorage for school admin approval
      const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
      const existingIdx = reqs.findIndex(r => (r.student_email || r.email || '').toLowerCase().trim() === emailLower);
      const newReq = {
        id: `req_${Date.now()}`,
        student_id: student?.id || currentUser?.id || Date.now(),
        student_name: studentName,
        student_email: emailLower,
        school_name: selectedSchoolToJoin,
        start_date: student?.start_date || new Date().toISOString().split('T')[0],
        session_time: student?.session_time || '',
        whatsapp_number: student?.whatsapp_number || 'N/A',
        status: 'pending',
        request_date: new Date().toLocaleDateString(),
        time: new Date().toLocaleTimeString()
      };
      if (existingIdx >= 0) {
        reqs[existingIdx] = { ...reqs[existingIdx], ...newReq, status: 'pending' };
      } else {
        reqs.unshift(newReq);
      }
      localStorage.setItem('school_join_requests', JSON.stringify(reqs));

      // 2. Call backend join-school API
      if (id && API) {
        const token = sessionStorage.getItem('token');
        await fetch(`${API}/api/students/${student?.id || id}/join-school`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          },
          body: JSON.stringify({ school: selectedSchoolToJoin })
        }).catch(() => { });
      }

      // 3. Update student state
      setStudent(prev => ({
        ...prev,
        school: selectedSchoolToJoin,
        approval_status: 'pending'
      }));

      // 4. Update session storage and notify sidebar
      const savedUser = JSON.parse(sessionStorage.getItem('user') || '{}');
      savedUser.school = selectedSchoolToJoin;
      savedUser.approval_status = 'pending';
      sessionStorage.setItem('user', JSON.stringify(savedUser));
      sessionStorage.setItem('activeSchool', JSON.stringify({ name: selectedSchoolToJoin }));
      window.dispatchEvent(new Event('user_updated'));
    } catch (e) {
      console.error(e);
      alert('Failed to submit join request. Please try again.');
    } finally {
      setJoiningSchool(false);
    }
  };

  const handleCancelSchoolJoin = async () => {
    if (!window.confirm('Do you want to cancel your join request and choose a different surf school?')) return;
    try {
      const emailLower = (student?.email || currentUser?.email || '').toLowerCase().trim();
      // Remove from school_join_requests
      const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
      const updatedReqs = reqs.filter(r => (r.student_email || r.email || '').toLowerCase().trim() !== emailLower);
      localStorage.setItem('school_join_requests', JSON.stringify(updatedReqs));

      // Call backend leave API
      if (id && API) {
        const token = sessionStorage.getItem('token');
        await fetch(`${API}/api/students/${student?.id || id}/leave-school`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          }
        }).catch(() => { });
      }

      // Reset student state
      setStudent(prev => ({
        ...prev,
        school: '',
        approval_status: 'approved'
      }));

      // Update session storage
      const savedUser = JSON.parse(sessionStorage.getItem('user') || '{}');
      savedUser.school = '';
      savedUser.approval_status = 'approved';
      sessionStorage.setItem('user', JSON.stringify(savedUser));
      sessionStorage.setItem('activeSchool', JSON.stringify({ name: 'No School Selected' }));
      window.dispatchEvent(new Event('user_updated'));
    } catch (e) {
      console.error(e);
    }
  };

  // Dynamic fallback for registered surfer (never use School Admin details when admin views a student)
  const getFallbackStudent = () => {
    const savedUser = JSON.parse(sessionStorage.getItem('user') || '{}');
    const isStudentSelf = Boolean(
      savedUser && (savedUser.role === 'athlete' || savedUser.role === 'student' || savedUser.role === 'user') &&
      (!id || String(savedUser.student_id) === String(id) || String(savedUser.id) === String(id))
    );

    const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
    const savedAccs = JSON.parse(localStorage.getItem('savedAccounts') || '[]');
    const mockStudents = JSON.parse(localStorage.getItem('mock_students_data') || '[]');

    // If admin is viewing student by ID, look up matching student in local storage records first
    const matchedRecord = !isStudentSelf && id
      ? reqs.find(r => String(r.student_id || r.id) === String(id)) ||
      mockStudents.find(m => String(m.student_id || m.id) === String(id)) ||
      savedAccs.find(a => String(a.student_id || a.id) === String(id))
      : null;

    const emailLower = (isStudentSelf ? (savedUser.email || '') : (matchedRecord?.email || '')).toLowerCase().trim();
    const nameLower = (isStudentSelf ? (savedUser.name || '') : (matchedRecord?.name || '')).toLowerCase().trim();

    // Use email as the primary key — never match by name alone (two students can share the same name)
    const req = matchedRecord || (isStudentSelf && emailLower ? reqs.find(r =>
      emailLower && (r.student_email || r.email || '').toLowerCase().trim() === emailLower
    ) : null);
    const acc = matchedRecord || (isStudentSelf && emailLower ? savedAccs.find(a =>
      emailLower && (a.email || '').toLowerCase().trim() === emailLower
    ) : null);
    const mock = matchedRecord || (isStudentSelf && emailLower ? mockStudents.find(m =>
      emailLower && (m.email || '').toLowerCase().trim() === emailLower
    ) : null);

    let isApproved = false;
    if (isStudentSelf && savedUser.approval_status === 'approved') isApproved = true;
    if (req && req.status === 'approved') isApproved = true;
    if (acc && acc.approval_status === 'approved') isApproved = true;
    if (mock && mock.approval_status === 'approved') isApproved = true;

    // Explicit rejection check
    if (req && req.status === 'rejected') isApproved = false;
    if (acc && acc.approval_status === 'rejected') isApproved = false;

    const approvalStatus = isApproved ? 'approved' : 'pending';

    const fallbackName = isStudentSelf
      ? (savedUser.name || req?.student_name || req?.name || 'Registered Surfer')
      : (matchedRecord?.name || req?.student_name || req?.name || (id ? `Student #${id}` : 'Student Profile'));

    const fallbackEmail = isStudentSelf
      ? (savedUser.email || req?.student_email || req?.email || '')
      : (matchedRecord?.email || req?.student_email || req?.email || '');

    return {
      id: id || (isStudentSelf ? (savedUser.student_id || savedUser.id) : 1),
      name: fallbackName,
      email: fallbackEmail,
      level: matchedRecord?.level || (isStudentSelf ? (savedUser.level || 'Beginner') : 'Beginner'),
      instructor: matchedRecord?.instructor || (isStudentSelf ? (savedUser.instructor || req?.instructor || '') : ''),
      image: matchedRecord?.image || (isStudentSelf ? (savedUser.image || '') : ''),
      bio: 'Registered athlete & surf trainee.',
      age: matchedRecord?.age || 24,
      division: matchedRecord?.division || "Men's Open",
      stance: matchedRecord?.stance || 'regular',
      approval_status: approvalStatus,
      school: matchedRecord?.school || (isStudentSelf ? (savedUser.school || req?.school_name || req?.school || '') : ''),
      surf_stats: { waves_ridden: 0, max_speed: '0 mph', avg_session_mins: 0 },
      performance_logs: [],
      whatsapp_number: matchedRecord?.whatsapp_number || (isStudentSelf ? (savedUser.whatsapp_number || req?.whatsapp_number || '') : ''),
      guests_count: (matchedRecord?.guests_details && matchedRecord.guests_details.length) || (isStudentSelf ? (savedUser.guests_details?.length || 0) : 0),
      course_duration: matchedRecord?.course_duration || (isStudentSelf ? (savedUser.course_duration || '3 Days Course') : '3 Days Course'),
      session_time: matchedRecord?.session_time || (isStudentSelf ? (savedUser.session_time || '') : ''),
      reminder_preference: 'WhatsApp Text',
      guests_details: matchedRecord?.guests_details || (isStudentSelf ? (savedUser.guests_details || []) : []),
      has_password: false,
      password_updated: false,
      badges: [
        { id: 1, name: 'White Badge (Student Registered)', date: 'Earned Today', color: '#00F2FE', textColor: '#0F172A' }
      ]
    };
  };

  const fetchStudent = async () => {
    if (!id || id === 'undefined' || id === 'null') {
      setLoading(false);
      return;
    }
    try {
      const savedUser = JSON.parse(sessionStorage.getItem('user') || '{}');
      const isStudentSelf = Boolean(
        savedUser && (savedUser.role === 'athlete' || savedUser.role === 'student' || savedUser.role === 'user') &&
        (!id || id === 'me' || String(savedUser.student_id) === String(id) || String(savedUser.id) === String(id))
      );
      const emailLower = (savedUser.email || '').toLowerCase().trim();
      const nameLower = (savedUser.name || '').toLowerCase().trim();

      // Check local storage approval markers — use email only (name alone is not unique)
      let isApprovedLocally = false;
      try {
        const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
        const req = emailLower ? reqs.find(r =>
          emailLower && (r.student_email || r.email || '').toLowerCase().trim() === emailLower
        ) : null;
        if (req && req.status === 'approved') isApprovedLocally = true;

        const savedAccs = JSON.parse(localStorage.getItem('savedAccounts') || '[]');
        const acc = emailLower ? savedAccs.find(a =>
          emailLower && (a.email || '').toLowerCase().trim() === emailLower
        ) : null;
        if (acc && acc.approval_status === 'approved') isApprovedLocally = true;

        const mockStudents = JSON.parse(localStorage.getItem('mock_students_data') || '[]');
        const mock = emailLower ? mockStudents.find(m =>
          emailLower && (m.email || '').toLowerCase().trim() === emailLower
        ) : null;
        if (mock && mock.approval_status === 'approved') isApprovedLocally = true;
      } catch (e) { }

      // Try fetching student by ID or /api/students/me
      let data = null;
      if (id === 'me') {
        try {
          const meUrl = emailLower ? `${API}/api/students/me?email=${encodeURIComponent(emailLower)}` : `${API}/api/students/me`;
          const res = await fetch(meUrl);
          if (res.ok) {
            data = await res.json();
          }
        } catch (e) { }
      } else {
        try {
          const res = await fetch(`${API}/api/students/${encodeURIComponent(id)}`);
          if (res.ok) {
            data = await res.json();
          } else if (res.status === 401 || res.status === 403) {
            navigate(`/auth?redirect=${encodeURIComponent(window.location.pathname)}`, { replace: true });
            return;
          }
        } catch (e) { }
      }

      // If viewing own profile, verify the returned student record actually matches this user's email
      if (data && isStudentSelf && emailLower && data.email) {
        if (data.email.toLowerCase().trim() !== emailLower) {
          // ID collision: numeric ID in route was not this user's student record
          data = null;
        }
      }

      // Only search by email if we did NOT already resolve a verified matching student for the requested ID
      if (!data && emailLower && isStudentSelf) {
        try {
          const listRes = await fetch(`${API}/api/students?email=${encodeURIComponent(emailLower)}`);
          if (listRes.ok) {
            const list = await listRes.json();
            if (Array.isArray(list) && list.length > 0) {
              const sidPref = savedUser?.student_id ? String(savedUser.student_id) : null;
              const matchedByStudentId = sidPref ? list.find(s => String(s.id) === sidPref) : null;
              const uid = savedUser?.id && String(savedUser.id) !== sidPref ? String(savedUser.id) : null;
              const matchedByUser = uid ? list.find(s => s.user_id && String(s.user_id) === uid) : null;
              const matchedWithSessions = list.find(s => (s.session_count && s.session_count > 0) || (Array.isArray(s.sessions) && s.sessions.length > 0));
              const bestMatch = matchedByStudentId || matchedByUser || matchedWithSessions || list[0];
              if (bestMatch) {
                data = bestMatch;
                if (String(id) !== String(bestMatch.id)) {
                  navigate(`/students/${bestMatch.id}`, { replace: true });
                }
              }
            }
          }
        } catch (e) { }
      }

      if (data && data.unique_code && String(id).toLowerCase() !== String(data.unique_code).toLowerCase()) {
        navigate(`/students/${data.unique_code}`, { replace: true });
      }
      if (data && isStudentSelf && savedUser && savedUser.student_id !== data.id) {
        savedUser.student_id = data.id;
        sessionStorage.setItem('user', JSON.stringify(savedUser));
      }

      // Also check remote approval status if user has email (only for own profile)
      if (emailLower && isStudentSelf) {
        try {
          const appRes = await fetch(`${API}/api/auth/check-approval?email=${encodeURIComponent(emailLower)}`);
          if (appRes.ok) {
            const appData = await appRes.json();
            if (appData.is_approved) {
              isApprovedLocally = true;
            }
          }
        } catch (e) { }
      }

      if (!data) {
        const fallback = getFallbackStudent();
        if (isApprovedLocally) {
          fallback.approval_status = 'approved';
        }
        // Fetch sessions and sync coach even for fallback (scoped strictly to this student)
        try {
          const fallbackParams = new URLSearchParams();
          const fbStudentId = fallback?.id || savedUser?.student_id;
          const fbSchool = (fallback?.school || savedUser?.school || '').trim();
          if (fbStudentId && !Number.isNaN(Number(fbStudentId))) {
            fallbackParams.set('student_id', String(fbStudentId));
          }
          if (fbSchool && !['surf academy', 'no school selected', 'all'].includes(fbSchool.toLowerCase())) {
            fallbackParams.set('school', fbSchool);
          }
          if (!fallbackParams.toString()) throw new Error('No student scope');
          const sessRes = await fetch(`${API}/api/sessions?${fallbackParams.toString()}`);
          if (sessRes.ok) {
            const allSess = await sessRes.json();
            if (Array.isArray(allSess) && allSess.length > 0) {
              const isOwn = Boolean(
                savedUser &&
                savedUser.role === 'athlete' &&
                (id === 'me' || savedUser.student_id === parseInt(id) || savedUser.id === parseInt(id) || (savedUser.email && fallback?.email && savedUser.email.toLowerCase().trim() === fallback.email.toLowerCase().trim()))
              );
              const targetNames = new Set([
                (fallback.name || '').toLowerCase().trim(),
                (isOwn && savedUser?.name ? savedUser.name : '').toLowerCase().trim(),
              ].filter(Boolean));

              const studentCandidateIds = new Set([
                fallback.id ? String(fallback.id) : null,
                (isOwn && savedUser?.student_id) ? String(savedUser.student_id) : null,
              ].filter(Boolean));

              const studentSchool = (fallback.school || (isOwn && savedUser?.school ? savedUser.school : '') || '').toLowerCase().trim();
              const isGenericSchool = (sch) => !sch || ['surf academy', 'no school selected', 'your selected surf school', 'athnex', 'athnex live', 'all'].includes(sch);

              const mySess = allSess.filter(s => {
                const sid = s.student_id != null ? String(s.student_id) : '';
                const sSchool = (s.school || '').toLowerCase().trim();

                // 1. Direct verified ID match
                if (sid && studentCandidateIds.has(sid)) return true;

                // If session is already assigned to another student ID, do NOT match
                if (sid && !studentCandidateIds.has(sid)) return false;

                // School isolation: if both have explicit schools and they don't match, reject unassigned session!
                if (studentSchool && sSchool && !isGenericSchool(studentSchool) && !isGenericSchool(sSchool)) {
                  if (studentSchool !== sSchool && !studentSchool.includes(sSchool) && !sSchool.includes(studentSchool)) {
                    return false;
                  }
                }

                // 2. Unassigned session matching name
                const sName = (s.student || '').toLowerCase().trim();
                const sStudentName = (s.student_name || '').toLowerCase().trim();
                const sGuest = (s.guest_name || '').toLowerCase().trim();

                for (const tName of targetNames) {
                  if (!tName || tName.length < 2) continue;
                  if (sName === tName || sStudentName === tName || sGuest === tName) {
                    return true;
                  }
                }

                return false;
              });

              if (mySess.length > 0) {
                fallback.sessions = mySess;
                const sortedFallbackSess = sortSessionsDescending(mySess);
                const coachSess = sortedFallbackSess.find(s => s.instructor && !['—', 'Coach', 'Not Assigned Yet', 'Assigned Surf Coach'].includes(s.instructor));
                if (coachSess) {
                  fallback.instructor = coachSess.instructor;
                  fallback.instructor_id = coachSess.instructor_id;
                }
              }
            }
          }
        } catch (e) { }

        setStudent(fallback);
        if (isApprovedLocally && savedUser && savedUser.approval_status !== 'approved') {
          savedUser.approval_status = 'approved';
          sessionStorage.setItem('user', JSON.stringify(savedUser));
          setCurrentUser(savedUser);
        }
        setLoading(false);
        return;
      }

      const stEmail = (data.email || '').toLowerCase().trim();
      const stName = (data.name || '').toLowerCase().trim();

      let isApproved = data.approval_status === 'approved' || isApprovedLocally;
      if (data.id && data.approval_status && data.approval_status !== 'pending') {
        isApproved = true;
      }

      if (!isApproved) {
        try {
          const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
          // Prefer email match — name alone is not a safe unique identifier
          const req = reqs.find(r =>
            stEmail && (r.student_email || r.email || '').toLowerCase().trim() === stEmail
          );
          if (req && req.status === 'approved') isApproved = true;
        } catch (e) { }
      }

      let parsedGuests = [];
      try {
        if (Array.isArray(data.guests_details)) {
          parsedGuests = data.guests_details;
        } else if (typeof data.guests_details === 'string') {
          parsedGuests = JSON.parse(data.guests_details);
        }
      } catch (e) { }
      if ((!parsedGuests || parsedGuests.length === 0) && savedUser) {
        try {
          if (Array.isArray(savedUser.guests_details)) parsedGuests = savedUser.guests_details;
          else if (typeof savedUser.guests_details === 'string') parsedGuests = JSON.parse(savedUser.guests_details);
        } catch (e) { }
      }
      if (!Array.isArray(parsedGuests)) parsedGuests = [];

      // Ensure student sessions and coach are synced with all sessions (both student_id and name matched)
      let stSessions = Array.isArray(data.sessions) ? [...data.sessions] : [];
      let resolvedInstructor = data.instructor || '';
      let resolvedInstructorId = data.instructor_id || null;

      try {
        const sessParams = new URLSearchParams();
        const targetSid = data?.id || savedUser?.student_id;
        const targetSch = (data?.school || savedUser?.school || '').trim();
        if (targetSid && !Number.isNaN(Number(targetSid))) {
          sessParams.set('student_id', String(targetSid));
        }
        if (targetSch && !['surf academy', 'no school selected', 'all'].includes(targetSch.toLowerCase())) {
          sessParams.set('school', targetSch);
        }
        if (!sessParams.toString()) throw new Error('No student scope');
        const sessRes = await fetch(`${API}/api/sessions?${sessParams.toString()}`);
        if (sessRes.ok) {
          const allSess = await sessRes.json();
          if (Array.isArray(allSess) && allSess.length > 0) {
            const isOwn = Boolean(
              savedUser &&
              savedUser.role === 'athlete' &&
              (id === 'me' || savedUser.student_id === parseInt(id) || savedUser.id === parseInt(id) || (savedUser.email && data?.email && savedUser.email.toLowerCase().trim() === data.email.toLowerCase().trim()))
            );
            const targetNames = new Set([
              (data.name || '').toLowerCase().trim(),
              (isOwn && savedUser?.name ? savedUser.name : '').toLowerCase().trim(),
            ].filter(Boolean));

            const studentCandidateIds = new Set([
              data.id ? String(data.id) : null,
              (isOwn && savedUser?.student_id) ? String(savedUser.student_id) : null,
            ].filter(Boolean));

            const studentSchool = (data.school || (isOwn && savedUser?.school ? savedUser.school : '') || '').toLowerCase().trim();
            const isGenericSchool = (sch) => !sch || ['surf academy', 'no school selected', 'your selected surf school', 'athnex', 'athnex live', 'all'].includes(sch);

            const matchedFromApi = allSess.filter(s => {
              const sid = s.student_id != null ? String(s.student_id) : '';
              const sSchool = (s.school || '').toLowerCase().trim();

              // 1. Direct verified ID match
              if (sid && studentCandidateIds.has(sid)) return true;

              // If session is already assigned to another student ID, do NOT match
              if (sid && !studentCandidateIds.has(sid)) return false;

              // School isolation: if both have explicit schools and they don't match, reject unassigned session!
              if (studentSchool && sSchool && !isGenericSchool(studentSchool) && !isGenericSchool(sSchool)) {
                if (studentSchool !== sSchool && !studentSchool.includes(sSchool) && !sSchool.includes(studentSchool)) {
                  return false;
                }
              }

              // 2. Unassigned session matching name
              const sName = (s.student || '').toLowerCase().trim();
              const sStudentName = (s.student_name || '').toLowerCase().trim();
              const sGuest = (s.guest_name || '').toLowerCase().trim();

              for (const tName of targetNames) {
                if (!tName || tName.length < 2) continue;
                if (sName === tName || sStudentName === tName || sGuest === tName) {
                  return true;
                }
              }

              return false;
            });

            if (matchedFromApi.length > 0) {
              const apiMap = new Map(matchedFromApi.map(s => [String(s.id), s]));
              // Update existing sessions with latest api data (e.g. status changes, review notes)
              stSessions = stSessions.map(s => {
                const fresh = apiMap.get(String(s.id));
                return fresh ? { ...s, ...fresh } : s;
              });
              // Add any new sessions that weren't in stSessions
              const existingIds = new Set(stSessions.map(s => String(s.id)));
              matchedFromApi.forEach(s => {
                if (!existingIds.has(String(s.id))) {
                  stSessions.push(s);
                }
              });
            }
          }
        }
      } catch (e) {
        console.warn('Could not sync all sessions for student profile:', e);
      }

      if (stSessions.length > 0 && !resolvedInstructor) {
        const sortedMySess = sortSessionsDescending(stSessions);
        const coachSess = sortedMySess.find(s => s.instructor && !['—', 'Coach', 'Not Assigned Yet', 'Assigned Surf Coach'].includes(s.instructor));
        if (coachSess) {
          resolvedInstructor = coachSess.instructor;
          resolvedInstructorId = coachSess.instructor_id;
        }
      }

      const cleanStudent = {
        ...data,
        sessions: stSessions,
        guests_details: parsedGuests,
        guests_count: parsedGuests.length,
        surf_stats: data.surf_stats && Object.keys(data.surf_stats).length > 0
          ? data.surf_stats
          : { waves_ridden: 0, max_speed: '0 mph', avg_session_mins: 0 },
        performance_logs: data.performance_logs || [],
        instructor: resolvedInstructor,
        instructor_id: resolvedInstructorId,
        bio: data.bio || 'Registered athlete & surf trainee.',
        division: data.division || (data.gender === 'Female' ? "Women's Open" : "Men's Open"),
        approval_status: isApproved ? 'approved' : (data.approval_status || 'pending'),
        badges: (data.badges && data.badges.length > 0)
          ? data.badges.map((b, bIdx) => ({
            id: bIdx + 1,
            name: `${b} Badge`,
            date: 'Earned',
            color: b === 'YELLOW' ? '#F59E0B' : b === 'GREEN' ? '#10B981' : b === 'BLUE' ? '#3B82F6' : b === 'RED' ? '#EF4444' : '#E2E8F0',
            textColor: b === 'WHITE' ? '#0F172A' : '#FFFFFF'
          }))
          : []
      };

      // Only mutate savedUser if the logged-in user is actually this student
      const isViewingOwnProfile = Boolean(
        savedUser && (
          (savedUser.role === 'athlete' && (savedUser.student_id === parseInt(id) || savedUser.id === parseInt(id))) ||
          (savedUser.role === 'athlete' && savedUser.email && cleanStudent.email && savedUser.email.toLowerCase().trim() === cleanStudent.email.toLowerCase().trim())
        )
      );

      if (isViewingOwnProfile) {
        let userChanged = false;
        if (isApproved && savedUser.approval_status !== 'approved') {
          savedUser.approval_status = 'approved';
          userChanged = true;
        }
        if (cleanStudent.instructor && cleanStudent.instructor !== 'Assigned Surf Coach' && savedUser.instructor !== cleanStudent.instructor) {
          savedUser.instructor = cleanStudent.instructor;
          userChanged = true;
        }
        if (cleanStudent.school && savedUser.school !== cleanStudent.school) {
          savedUser.school = cleanStudent.school;
          userChanged = true;
        }
        if (userChanged) {
          sessionStorage.setItem('user', JSON.stringify(savedUser));
          setCurrentUser(savedUser);
        }
      }

      // Check if password has been set in database or updated locally
      const updatedPassEmails = (JSON.parse(localStorage.getItem('passwords_updated_emails') || '[]')).map(e => String(e).toLowerCase().trim());
      const emailUpdatedLocally = Boolean(stEmail && updatedPassEmails.includes(stEmail));

      let isPassSet = Boolean(data.has_password);
      if (data.has_password === false || data.password_set === false) {
        isPassSet = emailUpdatedLocally;
      }

      cleanStudent.has_password = isPassSet;
      cleanStudent.password_updated = isPassSet;

      // Only auto-show password modal if the logged in user IS THE STUDENT themselves or opened via direct student invite link
      const urlParams = new URLSearchParams(window.location.search);
      const isStudentMagicLink = Boolean(urlParams.get('token'));
      const shouldPromptPass = (isViewingOwnProfile || isStudentMagicLink) && savedUser?.role !== 'coach' && savedUser?.role !== 'admin';

      if (!isPassSet && shouldPromptPass) {
        setShowPasswordModal(true);
      }

      setStudent(cleanStudent);
    } catch (err) {
      const fallback = getFallbackStudent();
      setStudent(fallback);
    } finally {
      setLoading(false);
    }
  };

  const fetchMockHeats = (targetId = id) => {
    const sId = targetId === 'me' ? student?.id : targetId;
    if (!sId || sId === 'undefined' || sId === 'null' || sId === 'me') return;
    fetch(`${API}/api/students/${sId}/mock-heats`)
      .then(res => res.ok ? res.json() : [])
      .then(setMockHeats)
      .catch(() => { });
  };

  useEffect(() => {
    if (!id || id === 'undefined' || id === 'null') return;

    const syncUserAndFetch = () => {
      const saved = sessionStorage.getItem('user');
      if (saved) {
        try {
          let u = JSON.parse(saved);
          const emailLower = (u.email || '').toLowerCase().trim();
          // Match by email only — never by name alone (two students can share the same name)
          const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
          const req = emailLower ? reqs.find(r =>
            emailLower && (r.student_email || r.email || '').toLowerCase().trim() === emailLower
          ) : null;
          if (req && req.status === 'approved' && u.approval_status !== 'approved') {
            u.approval_status = 'approved';
            sessionStorage.setItem('user', JSON.stringify(u));
          }
          setCurrentUser(u);
        } catch (e) { }
      }
      fetchStudent();
      fetchMockHeats();
    };

    syncUserAndFetch();

    window.addEventListener('storage', syncUserAndFetch);
    window.addEventListener('focus', syncUserAndFetch);
    const interval = setInterval(syncUserAndFetch, 15000);

    return () => {
      clearInterval(interval);
      window.removeEventListener('storage', syncUserAndFetch);
      window.removeEventListener('focus', syncUserAndFetch);
    };
  }, [id]);

  // Send one-time passwordless direct profile access link email if not already sent during registration/invite
  const firstLoginMailTriggeredRef = useRef(false);
  useEffect(() => {
    if (firstLoginMailTriggeredRef.current) return;
    if (!student?.id || !student?.email || student?.first_login_mail_sent) return;
    const isOwn = Boolean(
      currentUser &&
      currentUser.role === 'athlete' &&
      (id === 'me' || currentUser.student_id === parseInt(id) || currentUser.id === parseInt(id) || (currentUser.email && student.email && currentUser.email.toLowerCase().trim() === student.email.toLowerCase().trim()))
    );
    if (!isOwn) return;

    firstLoginMailTriggeredRef.current = true;
    fetch(`${API}/api/students/${student.id}/send-first-login-mail`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ app_base_url: window.location.origin })
    }).catch(() => { });
  }, [student?.id, student?.email, student?.first_login_mail_sent, currentUser, id]);

  const toggleHeatExpand = (heatId) => {
    setExpandedHeatId(expandedHeatId === heatId ? null : heatId);
  };

  const handleEditClick = () => {
    if (!isOwnProfile) return;
    setEditForm({
      name: student.name || '',
      bio: student.bio || '',
      dob: student.dob || '',
      age: student.age || '',
      gender: student.gender || 'Male',
      division: student.division || "Men's Open",
      stance: student.stance || 'regular',
      swimming_ability: student.swimming_ability || 'Swimmer',
      waves_ridden: student.surf_stats?.waves_ridden || 0,
      max_speed: student.surf_stats?.max_speed || '0 mph',
      avg_session_mins: student.surf_stats?.avg_session_mins || 0,
      performance_logs: (student.performance_logs || []).join('\n'),
      whatsapp_number: student.whatsapp_number || '',
      guests_count: (student.guests_details && student.guests_details.length) || student.guests_count || 0,
      course_duration: student.course_duration || '3 Days Course',
      start_date: student.start_date || '',
      end_date: student.end_date || (() => {
        if (!student.start_date) return '';
        const d = new Date(student.start_date);
        if (isNaN(d.getTime())) return '';
        const match = (student.course_duration || '').match(/^(\d+)/);
        const days = match ? parseInt(match[1], 10) : 3;
        d.setDate(d.getDate() + (days - 1));
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      })(),
      session_time: student.session_time || '',
      reminder_preference: student.reminder_preference || 'WhatsApp Text',
      guests_details: student.guests_details || [],
      image: student.image || ''
    });
    setShowEditModal(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const token = sessionStorage.getItem('token');
      const res = await fetch(`${API}/api/students/${student?.id || id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          name: editForm.name,
          bio: editForm.bio,
          dob: editForm.dob || '',
          age: editForm.dob ? calculateAge(editForm.dob) : (editForm.age ? parseInt(editForm.age) : null),
          division: editForm.division,
          stance: editForm.stance,
          gender: editForm.gender,
          swimming_ability: editForm.swimming_ability,
          surf_stats: {
            waves_ridden: parseInt(editForm.waves_ridden) || 0,
            max_speed: editForm.max_speed,
            avg_session_mins: parseInt(editForm.avg_session_mins) || 0
          },
          performance_logs: editForm.performance_logs.split('\n').filter(l => l.trim() !== ''),
          whatsapp_number: editForm.whatsapp_number,
          guests_count: (editForm.guests_details && editForm.guests_details.length) || parseInt(editForm.guests_count) || 0,
          course_duration: editForm.course_duration,
          start_date: editForm.start_date,
          end_date: editForm.end_date,
          session_time: editForm.session_time,
          reminder_preference: editForm.reminder_preference,
          guests_details: editForm.guests_details || [],
          image: editForm.image || undefined
        })
      });

      if (res.ok) {
        // Update user storage if name changed
        if (currentUser && currentUser.student_id === parseInt(id) && editForm.name !== currentUser.name) {
          const updatedUser = { ...currentUser, name: editForm.name };
          sessionStorage.setItem('user', JSON.stringify(updatedUser));
          setCurrentUser(updatedUser);
        }
        setShowEditModal(false);
        fetchStudent();
      } else {
        alert('Failed to save profile changes.');
      }
    } catch (err) {
      console.error(err);
      alert('Error connecting to the server.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="db-page">
        <Sidebar />
        <main className="db-main" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '65vh', padding: '40px 20px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
            <div className="db-spinner" style={{ width: '46px', height: '46px', border: '3.5px solid rgba(13, 148, 136, 0.2)', borderTopColor: '#0D9488', borderRadius: '50%', animation: 'db-spin 0.8s linear infinite' }} />
            <p style={{ color: '#64748B', fontSize: '15px', fontWeight: 600, margin: 0, fontFamily: 'Outfit, sans-serif' }}>Loading Student Profile…</p>
          </div>
        </main>
      </div>
    );
  }

  if (!student) {
    return (
      <div className="db-page">
        <Sidebar />
        <main className="db-main" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '65vh', padding: '24px' }}>
          <div style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '16px',
            padding: '40px 32px',
            textAlign: 'center',
            maxWidth: '460px',
            boxShadow: '0 8px 30px rgba(0,0,0,0.06)'
          }}>
            <div style={{ fontSize: '44px', marginBottom: '16px' }}>🏄‍♂️</div>
            <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A', marginBottom: '8px', fontFamily: 'Outfit, sans-serif' }}>Student Profile Not Found</h2>
            <p style={{ fontSize: '14px', color: '#64748B', lineHeight: '1.5', marginBottom: '24px' }}>
              We could not find the requested student profile or the link is invalid.
            </p>
            <button
              onClick={() => navigate('/students')}
              style={{
                background: 'linear-gradient(135deg, #0D9488 0%, #0284C7 100%)',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: '10px',
                padding: '10px 22px',
                fontWeight: 700,
                fontSize: '14px',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(13,148,136,0.25)'
              }}
            >
              ← Back to Students
            </button>
          </div>
        </main>
      </div>
    );
  }

  const isOwnProfile = Boolean(
    currentUser &&
    currentUser.role === 'athlete' &&
    (id === 'me' || currentUser.student_id === parseInt(id) || currentUser.id === parseInt(id) || (currentUser.email && student?.email && currentUser.email.toLowerCase().trim() === student.email.toLowerCase().trim()))
  );

  const isStudentSelf = Boolean(
    (currentUser?.role === 'athlete' && (id === 'me' || currentUser?.student_id === parseInt(id) || currentUser?.id === parseInt(id) || (currentUser?.email && student?.email && currentUser.email.toLowerCase().trim() === student.email.toLowerCase().trim()))) ||
    Boolean(new URLSearchParams(window.location.search).get('token'))
  );

  const userRole = (currentUser?.role || '').toLowerCase().trim();
  const isHeadCoach = Boolean(currentUser?.is_head_coach || userRole === 'head_coach');
  const isSchoolAdmin = userRole === 'admin' || userRole === 'superadmin' || userRole === 'school_admin' || userRole === 'schooladmin' || userRole === 'school' || isHeadCoach;
  const isCoach = (userRole === 'coach' || userRole === 'instructor') && !isHeadCoach;
  const userSchool = (currentUser?.school || currentUser?.school_name || '').toLowerCase().trim();
  const isCoachFreelance = isCoach && (userSchool === 'individual / freelance coach' || !userSchool);
  const isSchoolCoach = isCoach && !isCoachFreelance;
  const currentCoachName = (currentUser?.name || currentUser?.instructor_name || '').toLowerCase().trim();
  const currentCoachId = currentUser?.instructor_id || currentUser?.id;
  const isAssignedToCurrentCoach = Boolean(
    isCoach && (
      (student?.instructor && currentCoachName && student.instructor.toLowerCase().trim() === currentCoachName) ||
      (student?.instructor_id && currentCoachId && String(student.instructor_id) === String(currentCoachId))
    )
  );

  const handleAssignToMe = async () => {
    if (!currentUser || currentUser.role !== 'coach' || !id) return;
    try {
      const token = sessionStorage.getItem('token');
      const coachId = currentUser.instructor_id || currentUser.id;
      const res = await fetch(`${API}/api/students/${student?.id || id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          instructor_id: coachId ? parseInt(coachId) : undefined
        })
      });
      if (res.ok) {
        fetchStudent();
      }
    } catch (e) {
      console.error('Error assigning coach:', e);
    }
  };

  // ── Primary Athlete Swap ────────────────────────────────────────────────────
  const handleSwapPrimary = async () => {
    if (!swapModalGuest || !student) return;
    setSwappingPrimary(true);
    try {
      const token = sessionStorage.getItem('token');

      // Build the original-primary-as-guest entry
      const originalAsPrimaryGuest = {
        name: student.name || '',
        whatsapp_number: student.whatsapp_number || '',
        email: student.email || '',
        dob: student.dob || '',
        age: student.age || '',
        level: student.level || 'Beginner',
      };

      // Collect all guests EXCEPT the one being promoted, plus original primary as a new guest
      let currentGuests = [];
      try {
        if (Array.isArray(student.guests_details)) currentGuests = student.guests_details;
        else if (typeof student.guests_details === 'string') currentGuests = JSON.parse(student.guests_details);
      } catch (e) { currentGuests = []; }
      if (!Array.isArray(currentGuests)) currentGuests = [];

      const remainingGuests = currentGuests.filter(
        g => (g.name || '').toLowerCase().trim() !== (swapModalGuest.name || '').toLowerCase().trim()
      );
      const newGuestsList = [originalAsPrimaryGuest, ...remainingGuests];

      // Build updated student payload: guest data → primary fields
      const updatedStudentData = {
        name: swapModalGuest.name || student.name,
        whatsapp_number: swapModalGuest.whatsapp_number || student.whatsapp_number || '',
        email: swapModalGuest.email || student.email || '',
        dob: swapModalGuest.dob || '',
        age: swapModalGuest.age ? parseInt(swapModalGuest.age) : null,
        level: swapModalGuest.level || student.level || 'Beginner',
        guests_count: newGuestsList.length,
        guests_details: newGuestsList,
      };

      const res = await fetch(`${API}/api/students/${student?.id || id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(updatedStudentData),
      });

      // Optimistic UI update regardless of backend
      setStudent(prev => ({
        ...prev,
        name: updatedStudentData.name,
        whatsapp_number: updatedStudentData.whatsapp_number,
        email: updatedStudentData.email,
        dob: updatedStudentData.dob,
        age: updatedStudentData.age,
        level: updatedStudentData.level,
        guests_count: newGuestsList.length,
        guests_details: newGuestsList,
      }));

      // Sync sessionStorage if viewing own profile
      try {
        const savedUser = JSON.parse(sessionStorage.getItem('user') || '{}');
        if (savedUser && (savedUser.student_id === parseInt(id) || savedUser.id === parseInt(id))) {
          Object.assign(savedUser, {
            name: updatedStudentData.name,
            guests_count: newGuestsList.length,
            guests_details: newGuestsList,
          });
          sessionStorage.setItem('user', JSON.stringify(savedUser));
        }
      } catch (e) { }

      setSwapModalGuest(null);
      // Re-fetch to sync with server
      setTimeout(fetchStudent, 300);
    } catch (err) {
      console.error('Swap primary error:', err);
      alert('Failed to swap primary athlete. Please try again.');
    } finally {
      setSwappingPrimary(false);
    }
  };
  // ───────────────────────────────────────────────────────────────────────────

  const hasSchool = Boolean(
    student?.school &&
    typeof student.school === 'string' &&
    student.school.trim() !== '' &&
    student.school.trim().toLowerCase() !== 'no school selected' &&
    student.school.trim().toLowerCase() !== 'surf academy' &&
    student.school.trim().toLowerCase() !== 'your selected surf school'
  );

  const isPendingApproval = (() => {
    if (!hasSchool) return false;
    if (student?.approval_status === 'approved') return false;
    if (currentUser?.approval_status === 'approved') return false;

    // Check if student or user was approved in localStorage
    try {
      const emailLower = (student?.email || currentUser?.email || '').toLowerCase().trim();
      const nameLower = (student?.name || currentUser?.name || '').toLowerCase().trim();
      if (emailLower) {
        const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
        // Match by email first — email is unique per account; name alone is not safe
        const req = reqs.find(r =>
          emailLower && (r.student_email || r.email || '').toLowerCase().trim() === emailLower
        );
        if (req && req.status === 'approved') return false;

        const savedAccs = JSON.parse(localStorage.getItem('savedAccounts') || '[]');
        const acc = savedAccs.find(a =>
          emailLower && (a.email || '').toLowerCase().trim() === emailLower
        );
        if (acc && acc.approval_status === 'approved') return false;
      }
    } catch (e) { }

    if (student?.id && student?.approval_status !== 'pending' && student?.approval_status !== undefined) return false;
    if (student?.approval_status === 'pending') return true;
    if (currentUser?.role === 'athlete' && currentUser?.approval_status === 'pending' && !student?.id) return true;
    return false;
  })();

  const currentBadge = (student.badges && student.badges.length > 0)
    ? student.badges[student.badges.length - 1]
    : { name: 'Yellow Badge', color: '#F59E0B' };
  const badgeDisplayName = currentBadge.name ? currentBadge.name.replace(' (Student Registered)', '') : 'Yellow Badge';
  const badgeDotColor = currentBadge.color || '#F59E0B';

  const effectiveSessions = (student?.sessions && Array.isArray(student.sessions)) ? student.sessions : [];

  const completedSessions = sortSessionsDescending(effectiveSessions.filter(s => getSessionDisplayStatus(s) === 'Completed'));
  const upcomingSessions = sortSessionsAscending(effectiveSessions.filter(s => getSessionDisplayStatus(s) === 'Upcoming'));
  const pendingReviewSessions = sortSessionsAscending(effectiveSessions.filter(s => getSessionDisplayStatus(s) === 'Pending for Review'));
  const inProgressSessions = sortSessionsAscending(effectiveSessions.filter(s => getSessionDisplayStatus(s) === 'In Progress'));

  // All active or pending sessions (Pending for Review + In Progress + Upcoming) sorted chronologically (earliest first)
  const pendingOrActiveSessions = sortSessionsAscending(effectiveSessions.filter(s => {
    const st = getSessionDisplayStatus(s);
    return st !== 'Completed' && st !== 'Cancelled';
  }));

  // Strict validator for real uploaded videos (exclude legacy dummy seeds, placeholders, and empty values)
  const isRealUploadedVideo = (raw) => {
    if (!raw) return false;
    let url = '';
    if (typeof raw === 'string') {
      url = raw.trim();
    } else if (typeof raw === 'object' && raw) {
      url = (raw.url || raw.video_url || raw.video || '').trim();
    }
    if (!url) return false;
    // Handle serialized JSON arrays or objects
    if ((url.startsWith('[') && url.endsWith(']')) || (url.startsWith('{') && url.endsWith('}'))) {
      try {
        const parsed = JSON.parse(url);
        if (Array.isArray(parsed)) return parsed.some(v => isRealUploadedVideo(v));
        if (parsed && typeof parsed === 'object') return isRealUploadedVideo(parsed.url || parsed.video_url || parsed.video);
      } catch (e) { }
    }
    const u = url.toLowerCase();
    if (u === 'none' || u === 'null' || u === 'undefined' || u === '#' || u === '[]' || u === '{}') return false;
    if (u.includes('placeholder') || u.includes('c041fea3-b7ed-40d0-ad1e-2c1e14ee6e4d')) return false;
    if (u.includes('watch?v=demo') || u.includes('mixkit.co') || u.includes('commondatastorage.googleapis.com') || u.includes('w3schools.com')) return false;
    return u.startsWith('http://') || u.startsWith('https://') || u.startsWith('/uploads/') || u.startsWith('uploads/') || u.startsWith('blob:') || u.startsWith('data:') || u.includes('/uploads/');
  };

  const parseSessionVideoList = (rawSource) => {
    if (!rawSource) return [];
    if (Array.isArray(rawSource)) {
      const list = [];
      rawSource.forEach((item, i) => {
        if (!item) return;
        if (typeof item === 'string') {
          const trimmed = item.trim();
          if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
            list.push(...parseSessionVideoList(trimmed));
          } else if (isRealUploadedVideo(trimmed)) {
            list.push({ url: trimmed, title: `Wave Clip #${i + 1}` });
          }
        } else if (typeof item === 'object') {
          const u = item.url || item.video_url || item.video || '';
          if (isRealUploadedVideo(u)) {
            list.push({ url: u, title: item.title || `Wave Clip #${i + 1}` });
          }
        }
      });
      return list;
    }
    if (typeof rawSource === 'string') {
      const trimmed = rawSource.trim();
      if (!trimmed) return [];
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            return parseSessionVideoList(parsed);
          }
        } catch (e) { }
      }
      if (trimmed.includes('|||')) {
        return trimmed.split('|||').map(t => t.trim()).filter(Boolean).map((u, i) => ({ url: u, title: `Wave Clip #${i + 1}` }));
      }
      if (isRealUploadedVideo(trimmed)) {
        return [{ url: trimmed, title: 'Wave Clip #1' }];
      }
    } else if (typeof rawSource === 'object') {
      const u = rawSource.url || rawSource.video_url || rawSource.video || '';
      if (isRealUploadedVideo(u)) {
        return [{ url: u, title: rawSource.title || 'Wave Clip #1' }];
      }
    }
    return [];
  };

  // Extract all genuinely uploaded videos across all sessions and technical logs
  const allUploadedVideos = (() => {
    const list = [];
    const seenUrls = new Set();

    // 1. Scan all student sessions
    effectiveSessions.forEach((sess, sIdx) => {
      const sessDate = sess.date || (sess.start_date ? sess.start_date : `Session #${sIdx + 1}`);
      const coachTxt = sess.instructor || sess.primary_instructor || sess.coach || '';
      const studentName = sess.student || sess.student_name || student?.name || '';

      const candidates = [sess.video_url, sess.video, sess.video_urls].filter(Boolean);
      candidates.forEach(cand => {
        const parsedList = parseSessionVideoList(cand);
        parsedList.forEach((vObj, vIdx) => {
          const normUrl = (vObj?.url || (typeof vObj === 'string' ? vObj : '') || '').trim();
          if (normUrl && !seenUrls.has(normUrl.toLowerCase())) {
            seenUrls.add(normUrl.toLowerCase());
            list.push({
              id: `${sess.id || sIdx}-${vIdx}-${normUrl}`,
              url: normUrl,
              title: vObj.title || `Wave Clip #${list.length + 1}`,
              date: sessDate,
              coach: coachTxt,
              session: sess,
              studentName: studentName
            });
          }
        });
      });
    });

    // 2. Scan technical logs if available
    const techLogs = Array.isArray(student?.technical_logs) ? student.technical_logs : [];
    techLogs.forEach((log, lIdx) => {
      const logDate = log.date || 'Technical Log';
      const parsedList = parseSessionVideoList(log.video_url || log.video);
      parsedList.forEach((vObj, vIdx) => {
        const normUrl = vObj.url.trim();
        if (normUrl && !seenUrls.has(normUrl.toLowerCase())) {
          seenUrls.add(normUrl.toLowerCase());
          list.push({
            id: `tech-${log.id || lIdx}-${vIdx}-${normUrl}`,
            url: normUrl,
            title: vObj.title || `Technical Log #${list.length + 1}`,
            date: logDate,
            coach: student?.instructor || '',
            session: log,
            studentName: student?.name || ''
          });
        }
      });
    });

    return list;
  })();

  // Sessions with genuine uploaded videos only
  const validVideoSessions = effectiveSessions.filter(s => {
    return parseSessionVideoList(s.video_url || s.video || s.video_urls).length > 0;
  });

  // Fallback upcoming session from student's paid/booked PublicBookings or registration start_date
  // when no SurfSession row has been assigned by a coach yet.
  const bookedUpcomingFallback = (() => {
    const bookingSessions = (studentPublicBookings || [])
      .filter((b) => {
        const st = String(b.status || '').toLowerCase();
        const paySt = String(b.payment_status || '').toLowerCase();
        const svcType = String(b.serviceType || b.service_type || '').toLowerCase();
        return st !== 'cancelled' && paySt !== 'rejected' && svcType !== 'stay' && Boolean(b.date);
      })
      .map((b) => ({
        id: `booking-${b.id || b.ref || b.date}`,
        date: b.date,
        time: b.time || '07:00 AM',
        duration_mins: b.durationMins || b.duration_mins || 60,
        location: b.school_name || student?.school || 'Surf Beach',
        group_name: 'Slot Confirmed',
        instructor: 'Assigned at Beach',
        service_name: b.serviceName || b.service_name || 'Surf Session',
        payment_status: b.payment_status,
        status: 'Upcoming',
        isBookedFallback: true,
      }))
      .filter((s) => {
        const disp = getSessionDisplayStatus(s);
        return disp === 'Upcoming' || disp === 'In Progress';
      });

    if (bookingSessions.length > 0) {
      return sortSessionsAscending(bookingSessions)[0];
    }

    if (student?.start_date) {
      const regFallback = {
        id: `student-start-${student.id}`,
        date: student.start_date,
        time: student.session_time || '07:00 AM',
        duration_mins: 60,
        location: student.school || 'Surf Beach',
        group_name: 'Slot Confirmed',
        instructor: 'Assigned at Beach',
        status: 'Upcoming',
        isBookedFallback: true,
      };
      const disp = getSessionDisplayStatus(regFallback);
      if (disp === 'Upcoming' || disp === 'In Progress') {
        return regFallback;
      }
    }
    return null;
  })();

  // Next Session banner:
  // Earliest upcoming future session -> that's the next session
  // If no upcoming session, fall back to student's booked slot before showing finished/empty state
  const nextSession = upcomingSessions.length > 0 ? upcomingSessions[0] : bookedUpcomingFallback;

  // Find latest finished or current session if no upcoming session exists
  const finishedOrActiveSessions = sortSessionsDescending(
    effectiveSessions.filter(s => {
      const st = getSessionDisplayStatus(s);
      return st === 'In Progress' || st === 'Pending for Review' || st === 'Completed';
    })
  );
  const latestFinishedSession = !nextSession && finishedOrActiveSessions.length > 0
    ? (inProgressSessions.length > 0 ? inProgressSessions[0] : finishedOrActiveSessions[0])
    : null;
  const latestFinishedStatus = latestFinishedSession ? getSessionDisplayStatus(latestFinishedSession) : null;

  const isSlotConfirmedSession = (s) => {
    if (!s) return false;
    const hasCoachId = Boolean(s.instructor_id) || (Array.isArray(s.instructor_ids) && s.instructor_ids.length > 0);
    if (hasCoachId) return false;
    const gName = (s.group_name || '').trim();
    const inst = (s.instructor || '').trim();
    const notes = (s.notes || '');
    return gName === 'Slot Confirmed' || inst === 'Assigned at Beach' || notes.includes('Slot Confirmed');
  };

  // Comprehensive coach resolution supporting multiple assigned coaches
  const assignedCoaches = (() => {
    const list = [];
    const seenNames = new Set();

    const addCoach = (rawName, id = null) => {
      if (!rawName || typeof rawName !== 'string') return;
      rawName.split(/[,&]+|\band\b/i).forEach(n => {
        const trimmed = n.trim();
        const lower = trimmed.toLowerCase();
        if (trimmed && !seenNames.has(lower) && !['—', 'coach', 'not assigned yet', 'not assigned', 'assigned at beach', 'assigned surf coach', 'staff', 'instructor', 'surf instructor', 'instructors'].includes(lower)) {
          seenNames.add(lower);
          list.push({ name: trimmed, id: id || null });
        }
      });
    };

    // 1. Upcoming or Latest Finished Session coaches
    if (nextSession && !isSlotConfirmedSession(nextSession)) {
      if (nextSession.notes && nextSession.notes.includes('Coaches:')) {
        const m = nextSession.notes.match(/Coaches:\s*([^-\n]+)/i);
        if (m && m[1]) addCoach(m[1], nextSession.instructor_id);
      }
      if (nextSession.instructor) addCoach(nextSession.instructor, nextSession.instructor_id);
    }
    if (latestFinishedSession && !isSlotConfirmedSession(latestFinishedSession)) {
      if (latestFinishedSession.notes && latestFinishedSession.notes.includes('Coaches:')) {
        const m = latestFinishedSession.notes.match(/Coaches:\s*([^-\n]+)/i);
        if (m && m[1]) addCoach(m[1], latestFinishedSession.instructor_id);
      }
      if (latestFinishedSession.instructor) addCoach(latestFinishedSession.instructor, latestFinishedSession.instructor_id);
    }

    // 2. All sessions sorted descending
    const sorted = sortSessionsDescending(effectiveSessions);
    sorted.forEach(s => {
      if (isSlotConfirmedSession(s)) return;
      if (s.notes && s.notes.includes('Coaches:')) {
        const m = s.notes.match(/Coaches:\s*([^-\n]+)/i);
        if (m && m[1]) addCoach(m[1], s.instructor_id);
      }
      if (s.instructor) addCoach(s.instructor, s.instructor_id);
    });

    // 3. Student direct instructor field
    if (student?.instructor) {
      addCoach(student.instructor, student.instructor_id);
    }

    return list;
  })();

  const assignedCoachName = assignedCoaches.length > 0
    ? assignedCoaches.map(c => c.name).join(', ')
    : 'Not Assigned Yet';

  const assignedCoachId = assignedCoaches.length > 0 ? assignedCoaches[0].id : null;

  const dedupeCoachNames = (raw) => {
    if (!raw || typeof raw !== 'string') return '';
    const seen = new Set();
    const out = [];
    raw.split(/[,&]+|\band\b/i).forEach(p => {
      const t = p.trim();
      const low = t.toLowerCase();
      if (t && !seen.has(low)) {
        seen.add(low);
        out.push(t);
      }
    });
    return out.join(', ');
  };

  const latestFinishedCoach = (() => {
    if (!latestFinishedSession) return null;
    if (isSlotConfirmedSession(latestFinishedSession)) return 'Not Assigned';
    if (latestFinishedSession.instructor && !['—', 'Coach', 'Not Assigned Yet', 'Assigned Surf Coach'].includes(latestFinishedSession.instructor)) {
      return dedupeCoachNames(latestFinishedSession.instructor);
    }
    if (latestFinishedSession.notes && latestFinishedSession.notes.includes('Coaches:')) {
      const m = latestFinishedSession.notes.match(/Coaches:\s*([^-\n]+)/i);
      if (m && m[1]) return dedupeCoachNames(m[1].trim());
    }
    return (assignedCoachName && assignedCoachName !== 'Not Assigned Yet') ? assignedCoachName : null;
  })();

  const nextSessionTime = nextSession
    ? `${nextSession.date ? nextSession.date + ', ' : ''}${nextSession.time || ''}`
    : null;
  const nextSessionSub = nextSession
    ? `${nextSession.location || student.school || 'Surf Spot'}${student.school && nextSession.location !== student.school ? ` • ${student.school}` : ''}`
    : null;

  return (
    <div className="sp-page">
      <Sidebar />
      <main className="sp-main">
        {/* Case 1: Student has no school affiliated yet -> Show "Select Your Surf School" card */}
        {!hasSchool && (
          <div style={{
            background: 'linear-gradient(135deg, #FFFFFF 0%, #F0F9FF 100%)',
            border: '2px dashed #0284C7',
            borderRadius: '16px',
            padding: '22px 24px',
            marginBottom: '24px',
            boxShadow: '0 8px 24px rgba(2, 132, 199, 0.08)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '12px',
                  background: 'linear-gradient(135deg, #0284C7 0%, #0D9488 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '24px',
                  color: '#FFFFFF',
                  flexShrink: 0,
                  boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)'
                }}>
                  🏫
                </div>
                <div>
                  <h3 style={{ margin: 0, color: '#0F172A', fontSize: '17px', fontWeight: 800 }}>
                    Select Your Surf School
                  </h3>
                  <p style={{ margin: '4px 0 0 0', color: '#64748B', fontSize: '13.5px' }}>
                    You have not joined any surf school yet. Select your surf school below to access training sessions, wave analytics, and connect with your coach.
                  </p>
                </div>
              </div>
              <span style={{
                background: '#E0F2FE',
                color: '#0369A1',
                padding: '6px 14px',
                borderRadius: '20px',
                fontSize: '12px',
                fontWeight: 800,
                border: '1px solid #BAE6FD'
              }}>
                SELECT SCHOOL
              </span>
            </div>

            {/* School Selector Dropdown + Submit */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap',
              background: '#FFFFFF',
              padding: '14px 16px',
              borderRadius: '12px',
              border: '1px solid #E2E8F0',
              boxShadow: '0 2px 6px rgba(0,0,0,0.02)'
            }}>
              <select
                value={selectedSchoolToJoin}
                onChange={(e) => setSelectedSchoolToJoin(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: '260px',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: '1.5px solid #CBD5E1',
                  fontSize: '14px',
                  fontWeight: 600,
                  color: '#1E293B',
                  outline: 'none',
                  background: '#F8FAFC',
                  cursor: 'pointer'
                }}
              >
                <option value="">-- Select Surf School --</option>
                {schoolsList.map(sch => (
                  <option key={sch} value={sch}>{sch}</option>
                ))}
              </select>
              <button
                onClick={handleJoinSchoolSubmit}
                disabled={!selectedSchoolToJoin || joiningSchool}
                style={{
                  padding: '10px 24px',
                  borderRadius: '8px',
                  background: selectedSchoolToJoin ? 'linear-gradient(135deg, #0284C7 0%, #0D9488 100%)' : '#94A3B8',
                  color: '#FFFFFF',
                  fontSize: '14px',
                  fontWeight: 700,
                  border: 'none',
                  cursor: selectedSchoolToJoin ? 'pointer' : 'not-allowed',
                  boxShadow: selectedSchoolToJoin ? '0 4px 14px rgba(2, 132, 199, 0.35)' : 'none',
                  transition: 'all 0.2s',
                  whiteSpace: 'nowrap'
                }}
              >
                {joiningSchool ? 'Submitting...' : 'Join Surf School'}
              </button>
            </div>
          </div>
        )}

        {/* Case 2: Student has selected a school and request is pending approval */}
        {hasSchool && isPendingApproval && (
          <div style={{ background: '#FFFBEB', border: '1px solid #FCD34D', borderRadius: '14px', padding: '16px 20px', marginBottom: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 4px 12px rgba(245,158,11,0.08)', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '26px' }}>⏳</span>
              <div>
                <h3 style={{ margin: 0, color: '#92400E', fontSize: '15px', fontWeight: 800 }}>Join Request Pending Approval</h3>
                <p style={{ margin: '2px 0 0 0', color: '#B45309', fontSize: '13px' }}>
                  Your join request to <strong>{student?.school}</strong> is waiting for School Admin approval.
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                onClick={handleCancelSchoolJoin}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #F59E0B',
                  color: '#B45309',
                  padding: '6px 14px',
                  borderRadius: '20px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
                title="Cancel request to choose another school"
              >
                Change School
              </button>
              <span style={{ background: '#FEF3C7', color: '#D97706', padding: '6px 14px', borderRadius: '20px', fontSize: '12px', fontWeight: 800, border: '1px solid #FDE68A' }}>
                PENDING APPROVAL
              </span>
            </div>
          </div>
        )}



        {/* Hero Section - Exact Match to User Mockup */}
        <section className="sp-hero">
          <input
            type="file"
            ref={avatarFileInputRef}
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handlePhotoUpload}
          />

          <div className="sp-hero-left">
            <div
              className="sp-avatar-wrapper"
              onClick={() => isOwnProfile && avatarFileInputRef.current?.click()}
              style={{ cursor: isOwnProfile ? 'pointer' : 'default' }}
              title={isOwnProfile ? "Click to change profile photo" : ""}
            >
              {student.image && !student.image.includes('1500648767791') && !student.image.includes('unsplash.com') ? (
                <img
                  src={student.image}
                  alt={student.name}
                  className="sp-avatar-img"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                    const fallback = e.currentTarget.parentElement.querySelector('.sp-avatar-fallback');
                    if (fallback) fallback.style.display = 'flex';
                  }}
                />
              ) : null}
              <div
                className="sp-avatar-fallback"
                style={{
                  display: (student.image && !student.image.includes('1500648767791') && !student.image.includes('unsplash.com')) ? 'none' : 'flex',
                  width: '100%',
                  height: '100%',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'linear-gradient(135deg, #0D9488 0%, #0284C7 100%)',
                  color: '#FFFFFF',
                  fontWeight: '800',
                  fontSize: '28px',
                  fontFamily: 'Outfit, sans-serif'
                }}
              >
                {student.name ? student.name.charAt(0).toUpperCase() : 'S'}
              </div>
              {isOwnProfile && (
                <div className="sp-avatar-overlay">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                    <circle cx="12" cy="13" r="4"></circle>
                  </svg>
                </div>
              )}
            </div>

            <div className="sp-hero-info">
              <div className="sp-name-row" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h1 className="sp-name">{student.name}</h1>
                {isOwnProfile && (
                  <button
                    type="button"
                    onClick={handleEditClick}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px', color: '#94A3B8', display: 'flex', alignItems: 'center' }}
                    title="Edit Profile"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                      <path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                  </button>
                )}
              </div>
              <div className="sp-hero-meta">
                <div className="sp-hero-badges-row" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="sp-level-badge">
                    {(student.level || 'INTERMEDIATE').toUpperCase()}
                  </span>
                  {student.gender && (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '11px',
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: '20px',
                      color: student.gender?.toLowerCase() === 'female' ? '#DB2777' : '#0284C7',
                      background: student.gender?.toLowerCase() === 'female' ? '#FDF2F8' : '#F0F9FF',
                      border: `1px solid ${student.gender?.toLowerCase() === 'female' ? '#FBCFE8' : '#BAE6FD'}`
                    }}>
                      {student.gender?.toLowerCase() === 'female' ? '♀ Female' : '♂ Male'}
                    </span>
                  )}
                  {(() => {
                    const stAge = (student.age !== undefined && student.age !== null && student.age !== '') ? Number(student.age) : (student.dob ? Number(calculateAge(student.dob)) : null);
                    if (stAge !== null && !isNaN(stAge) && stAge > 0 && stAge < 16) {
                      return (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '11px',
                          fontWeight: 800,
                          padding: '4px 10px',
                          borderRadius: '20px',
                          color: '#7C3AED',
                          background: '#F5F3FF',
                          border: '1px solid #DDD6FE'
                        }}
                          title={`Kids / Under 16 (${stAge} yrs)`}
                        >
                          🧒 Kids ({stAge} yrs)
                        </span>
                      );
                    }
                    return null;
                  })()}
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: '20px',
                    color: student.swimming_ability?.toLowerCase() === 'non-swimmer' ? '#D97706' : '#0D9488',
                    background: student.swimming_ability?.toLowerCase() === 'non-swimmer' ? '#FEF3C7' : '#ECFDF5',
                    border: `1px solid ${student.swimming_ability?.toLowerCase() === 'non-swimmer' ? '#FDE68A' : '#A7F3D0'}`
                  }}>
                    {student.swimming_ability?.toLowerCase() === 'non-swimmer' ? '🤿 Non-Swimmer' : '🏊 Swimmer'}
                  </span>
                  <span className="sp-badge-dot-label">
                    <span className="sp-color-dot" style={{ backgroundColor: badgeDotColor }} />
                    {badgeDisplayName}
                  </span>
                </div>
                <div className="sp-hero-coach-actions" style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  {currentUser?.role === 'coach' ? (
                    <div style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '12px',
                      color: isAssignedToCurrentCoach ? '#0D9488' : '#475569',
                      background: isAssignedToCurrentCoach ? '#F0FDFA' : '#F1F5F9',
                      border: isAssignedToCurrentCoach ? '1.5px solid #99F6E4' : '1px solid #E2E8F0',
                      padding: '4px 12px',
                      borderRadius: '20px',
                      fontWeight: 600
                    }}>
                      <span>🏄‍♂️</span>
                      {isAssignedToCurrentCoach ? (
                        <span style={{ color: '#0F766E', fontWeight: 700 }}>Your Student</span>
                      ) : (
                        <>
                          <span>Assigned Coach:</span>
                          <span style={{ color: '#0F172A', fontWeight: 700 }}>
                            {(assignedCoachName && assignedCoachName !== 'Not Assigned Yet') ? assignedCoachName : 'Unassigned'}
                          </span>
                          <button
                            type="button"
                            onClick={handleAssignToMe}
                            style={{
                              background: '#0D9488',
                              color: '#FFFFFF',
                              border: 'none',
                              borderRadius: '10px',
                              padding: '2px 8px',
                              fontSize: '11px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              marginLeft: '4px'
                            }}
                          >
                            Assign to Me
                          </button>
                        </>
                      )}
                    </div>
                  ) : (
                    <div
                      className="sp-coach-pill"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '12px',
                        color: '#0F766E',
                        background: '#CCFBF1',
                        border: '1px solid #99F6E4',
                        padding: '4px 12px',
                        borderRadius: '20px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        flexWrap: 'wrap',
                        justifyContent: 'center'
                      }}
                      onClick={() => {
                        handleOpenCoachModal(assignedCoaches[0]?.name || assignedCoachName, assignedCoaches[0]?.id || assignedCoachId);
                      }}
                      title="Click to view coach profile & submit a review"
                    >
                      <span style={{ whiteSpace: 'nowrap' }}>🏄‍♂️ Coach:</span>
                      <span style={{ color: '#0F172A', fontWeight: 800, textDecoration: 'underline', whiteSpace: 'nowrap' }}>
                        {assignedCoaches[0]?.name || assignedCoachName}
                      </span>
                      {(assignedCoaches.length > 0 || (assignedCoachName && assignedCoachName !== 'Not Assigned Yet')) && (
                        <span style={{ fontSize: '11px', color: '#0D9488', fontWeight: 800, whiteSpace: 'nowrap' }}>★ Review</span>
                      )}
                    </div>
                  )}
                  {isStudentSelf && (
                    <button
                      type="button"
                      className="sp-password-btn"
                      onClick={() => {
                        setPassError('');
                        setPassSuccess('');
                        setShowPasswordModal(true);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '12px',
                        color: student.has_password ? '#475569' : '#B45309',
                        background: student.has_password ? '#F1F5F9' : '#FEF3C7',
                        border: student.has_password ? '1px solid #CBD5E1' : '1.5px solid #F59E0B',
                        padding: '4px 12px',
                        borderRadius: '20px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        boxShadow: student.has_password ? 'none' : '0 2px 8px rgba(245, 158, 11, 0.25)'
                      }}
                      title={student.has_password ? 'Change Password' : 'Action Required: Set Your Permanent Password'}
                    >
                      <span>{student.has_password ? '🔑' : '🔐'}</span>
                      <span>{student.has_password ? 'Change Password' : 'Set Permanent Password'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="sp-hero-right">
            {/* NEXT SESSION / LATEST FINISHED SESSION / EMPTY Banner Box */}
            {nextSession ? (
              <div className="sp-next-session-box" style={{
                background: isSlotConfirmedSession(nextSession)
                  ? 'linear-gradient(135deg, #042F2C 0%, #0F766E 100%)'
                  : undefined
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>⏰</span>
                    <span className="sp-ns-box-label">NEXT SESSION</span>
                  </div>
                  {isSlotConfirmedSession(nextSession) && (
                    <span style={{
                      fontSize: '10.5px',
                      fontWeight: 800,
                      background: nextSession.payment_status === 'pending_verification' ? '#FDE68A' : '#2DD4BF',
                      color: nextSession.payment_status === 'pending_verification' ? '#78350F' : '#042F2C',
                      padding: '2px 8px',
                      borderRadius: '10px',
                      letterSpacing: '0.4px',
                      textTransform: 'uppercase'
                    }}>
                      {nextSession.payment_status === 'pending_verification' ? '⏳ Payment Pending' : '✓ Slot Confirmed'}
                    </span>
                  )}
                </div>
                <div className="sp-ns-box-time">{nextSessionTime}</div>
                <div className="sp-ns-box-sub">
                  {isSlotConfirmedSession(nextSession)
                    ? `🌊 ${nextSession.location || student.school || 'Surf Beach'} • Coach: Not Assigned (Assigned at beach)`
                    : nextSessionSub
                  }
                </div>
              </div>
            ) : latestFinishedSession ? (
              isSlotConfirmedSession(latestFinishedSession) ? (
                <div className="sp-next-session-box" style={{
                  background: 'linear-gradient(135deg, #042F2C 0%, #0F766E 100%)',
                  boxShadow: '0 6px 20px rgba(15, 118, 110, 0.28)',
                  border: '1px solid rgba(45, 212, 191, 0.35)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span>⏰</span>
                      <span className="sp-ns-box-label" style={{ color: '#CCFBF1', letterSpacing: '0.6px', fontWeight: 800 }}>
                        SLOT CONFIRMED
                      </span>
                    </div>
                    <span style={{
                      fontSize: '10.5px',
                      fontWeight: 800,
                      background: '#2DD4BF',
                      color: '#042F2C',
                      padding: '2px 8px',
                      borderRadius: '10px',
                      letterSpacing: '0.4px',
                      textTransform: 'uppercase'
                    }}>
                      ✓ Slot Confirmed
                    </span>
                  </div>
                  <div className="sp-ns-box-time" style={{ fontSize: '20px', fontWeight: 800, marginTop: '2px', color: '#FFFFFF' }}>
                    {latestFinishedSession.date ? latestFinishedSession.date : 'Confirmed Slot'}
                    {latestFinishedSession.time ? ` • ${latestFinishedSession.time}` : ''}
                  </div>
                  <div className="sp-ns-box-sub" style={{ color: 'rgba(255, 255, 255, 0.92)', fontSize: '12.5px', marginTop: '2px' }}>
                    🌊 {latestFinishedSession.location || student?.school || 'Surf Beach'} • Coach: Not Assigned (Assigned at beach)
                  </div>
                </div>
              ) : latestFinishedStatus === 'Pending for Review' ? (
                <div className="sp-next-session-box" style={{
                  background: 'linear-gradient(135deg, #D97706 0%, #B45309 100%)',
                  boxShadow: '0 6px 20px rgba(217, 119, 6, 0.28)',
                  border: '1px solid rgba(251, 191, 36, 0.35)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '13px' }}>⏳</span>
                      <span className="sp-ns-box-label" style={{ color: '#FEF3C7', letterSpacing: '0.6px', fontWeight: 800 }}>
                        PENDING FOR REVIEW
                      </span>
                    </div>
                    <span style={{
                      fontSize: '10.5px',
                      background: 'rgba(255, 255, 255, 0.22)',
                      color: '#FFFFFF',
                      padding: '2px 8px',
                      borderRadius: '10px',
                      fontWeight: 700,
                      letterSpacing: '0.3px'
                    }}>
                      Under Review
                    </span>
                  </div>
                  <div className="sp-ns-box-time" style={{ fontSize: '20px', fontWeight: 800, marginTop: '2px', color: '#FFFFFF' }}>
                    {latestFinishedSession.date ? latestFinishedSession.date : 'Recent Session'}
                    {latestFinishedSession.time ? ` • ${latestFinishedSession.time}` : ''}
                  </div>
                  <div className="sp-ns-box-sub" style={{ color: 'rgba(255, 255, 255, 0.92)', fontSize: '12.5px', marginTop: '2px' }}>
                    {latestFinishedSession.location || student?.school || 'Surf Spot'}{latestFinishedCoach ? ` • Coach: ${latestFinishedCoach}` : ''}{student?.school && latestFinishedSession.location !== student.school ? ` • ${student.school}` : ''}
                  </div>
                  <div style={{ fontSize: '11px', color: 'rgba(255, 255, 255, 0.82)', marginTop: '4px', fontStyle: 'italic' }}>
                    Awaiting Coach Review • Next session will appear once scheduled
                  </div>
                </div>
              ) : latestFinishedStatus === 'In Progress' ? (
                <div className="sp-next-session-box" style={{
                  background: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
                  boxShadow: '0 6px 20px rgba(37, 99, 235, 0.28)',
                  border: '1px solid rgba(96, 165, 250, 0.4)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '13px' }}>🏄</span>
                      <span className="sp-ns-box-label" style={{ color: '#DBEAFE', letterSpacing: '0.6px', fontWeight: 800 }}>
                        SESSION IN PROGRESS
                      </span>
                    </div>
                    <span style={{
                      fontSize: '10.5px',
                      background: 'rgba(255, 255, 255, 0.22)',
                      color: '#FFFFFF',
                      padding: '2px 8px',
                      borderRadius: '10px',
                      fontWeight: 700,
                      letterSpacing: '0.3px'
                    }}>
                      Live Now
                    </span>
                  </div>
                  <div className="sp-ns-box-time" style={{ fontSize: '20px', fontWeight: 800, marginTop: '2px', color: '#FFFFFF' }}>
                    {latestFinishedSession.date ? latestFinishedSession.date : 'Today'}
                    {latestFinishedSession.time ? ` • ${latestFinishedSession.time}` : ''}
                  </div>
                  <div className="sp-ns-box-sub" style={{ color: 'rgba(255, 255, 255, 0.92)', fontSize: '12.5px', marginTop: '2px' }}>
                    {latestFinishedSession.location || student?.school || 'Surf Spot'}{latestFinishedCoach ? ` • Coach: ${latestFinishedCoach}` : ''}
                  </div>
                </div>
              ) : (
                <div
                  className="sp-next-session-box"
                  style={{
                    background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                    boxShadow: '0 4px 16px rgba(5, 150, 105, 0.28)',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    cursor: 'pointer'
                  }}
                  onClick={() => navigate('/achievements')}
                  title="Session completed! Click to view your achievements & track record"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '13px' }}>✅</span>
                      <span className="sp-ns-box-label" style={{ color: '#A7F3D0', letterSpacing: '0.6px', fontWeight: 800 }}>
                        SESSION COMPLETED
                      </span>
                    </div>
                    <span style={{
                      fontSize: '10.5px',
                      background: 'rgba(255, 255, 255, 0.22)',
                      color: '#FFFFFF',
                      padding: '2px 8px',
                      borderRadius: '10px',
                      fontWeight: 700,
                      letterSpacing: '0.3px'
                    }}>
                      Completed
                    </span>
                  </div>
                  <div className="sp-ns-box-time" style={{ fontSize: '20px', fontWeight: 800, marginTop: '2px', color: '#FFFFFF' }}>
                    {latestFinishedSession.date ? latestFinishedSession.date : 'Finished Session'}
                    {latestFinishedSession.time ? ` • ${latestFinishedSession.time}` : ''}
                  </div>
                  <div className="sp-ns-box-sub" style={{ color: 'rgba(255, 255, 255, 0.95)', fontSize: '12.5px', marginTop: '2px' }}>
                    {latestFinishedSession.location || student?.school || 'Surf Spot'}{latestFinishedCoach ? ` • Coach: ${latestFinishedCoach}` : ''}{student?.school && latestFinishedSession.location !== student.school ? ` • ${student.school}` : ''}
                  </div>
                  <div style={{ fontSize: '11px', color: 'rgba(255, 255, 255, 0.85)', marginTop: '4px', fontStyle: 'italic' }}>
                    Next session will appear once scheduled • View in My Achievements →
                  </div>
                </div>
              )
            ) : (
              <div className="sp-next-session-box-empty">
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                  <span style={{ fontSize: '13px' }}>📅</span>
                  <span className="sp-ns-empty-label">NEXT SESSION</span>
                </div>
                <div className="sp-ns-empty-title">Not Assigned Yet</div>
                <div className="sp-ns-empty-sub">Your next surf session will appear here once scheduled</div>
              </div>
            )}
          </div>
        </section>

        {(() => {
          if (!isStudentSelf) return null;
          const emailLower = (student?.email || currentUser?.email || '').toLowerCase().trim();
          let updatedEmails = [];
          try {
            updatedEmails = (JSON.parse(localStorage.getItem('passwords_updated_emails') || '[]')).map(e => String(e).toLowerCase().trim());
          } catch (e) { }
          const isPasswordSet = Boolean(student?.password_updated || (student?.has_password && !student?.is_temporary_password) || (emailLower && updatedEmails.includes(emailLower)));

          if (isPasswordSet) return null;

          return (
            <div style={{
              background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1) 0%, rgba(239, 68, 68, 0.08) 100%)',
              border: '1.5px solid rgba(245, 158, 11, 0.35)',
              borderRadius: '16px',
              padding: '18px 22px',
              marginBottom: '24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              flexWrap: 'wrap',
              boxShadow: '0 8px 20px rgba(245, 158, 11, 0.08)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '12px',
                  background: 'rgba(245, 158, 11, 0.2)',
                  color: '#D97706',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '22px',
                  flexShrink: 0
                }}>
                  🔐
                </div>
                <div>
                  <h4 style={{ margin: '0 0 3px 0', fontSize: '15px', fontWeight: 800, color: '#92400E', fontFamily: 'Outfit, sans-serif' }}>
                    Action Required: Set Your Permanent Password
                  </h4>
                  <p style={{ margin: 0, fontSize: '13px', color: '#B45309', lineHeight: 1.4 }}>
                    Your account password is not updated yet. Please set your permanent password to enable direct login with your email anytime.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPassError('');
                  setPassSuccess('');
                  setShowPasswordModal(true);
                }}
                style={{
                  background: '#D97706',
                  color: '#FFFFFF',
                  border: 'none',
                  padding: '10px 20px',
                  borderRadius: '10px',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(217, 119, 6, 0.3)',
                  whiteSpace: 'nowrap'
                }}
              >
                🔑 Set Password Now
              </button>
            </div>
          );
        })()}



        {(() => {
          const pendingUpiList = (studentPublicBookings || []).filter(b => b.payment_status === 'pending_verification');
          const rejectedUpiList = (studentPublicBookings || []).filter(b => b.payment_status === 'rejected');
          const isStudentPending = String(student?.approval_status || '').toLowerCase() === 'pending';
          if (pendingUpiList.length === 0 && rejectedUpiList.length === 0 && !isStudentPending) return null;
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '18px' }}>
              {(pendingUpiList.length > 0 || isStudentPending) && (
                <div
                  style={{
                    background: '#FFFBEB',
                    border: '1.5px solid #FCD34D',
                    borderRadius: '14px',
                    padding: '16px 20px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <span style={{ fontSize: '14px', fontWeight: 800, color: '#92400E' }}>
                      {(() => {
                        const allCash = pendingUpiList.every((bk) => (bk.payment_method || bk.paymentMethod || '').toLowerCase() === 'cash' || String(bk.upi_utr || '').toUpperCase() === 'CASH');
                        const anyCash = pendingUpiList.some((bk) => (bk.payment_method || bk.paymentMethod || '').toLowerCase() === 'cash' || String(bk.upi_utr || '').toUpperCase() === 'CASH');
                        if (allCash) return '⏳ Request Pending — Cash Payment Verification';
                        if (anyCash) return '⏳ Request Pending — Payment Verification';
                        return '⏳ Request Pending — UPI Payment Verification';
                      })()}
                    </span>
                    <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 800, background: '#FEF3C7', color: '#B45309', border: '1px solid #FDE68A' }}>
                      Pending School Approval
                    </span>
                  </div>
                  <div style={{ fontSize: '13px', color: '#78350F', lineHeight: 1.5 }}>
                    Waiting for <strong>{student?.school || 'the school'}</strong> admin to verify your {pendingUpiList.every((bk) => (bk.payment_method || bk.paymentMethod || '').toLowerCase() === 'cash' || String(bk.upi_utr || '').toUpperCase() === 'CASH') ? 'cash' : 'payment'}. Once approved, your booking will be confirmed automatically.
                  </div>
                  {pendingUpiList.map((bk) => (
                    <div
                      key={bk.ref}
                      style={{
                        marginTop: '4px',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        background: '#FFFFFF',
                        border: '1px solid #FDE68A',
                        fontSize: '12.5px',
                        color: '#0F172A',
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '10px',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span>
                        {(() => {
                          const toDmy = (str) => String(str || '').replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3-$2-$1');
                          const hasDateRange = /\d{4}-\d{2}-\d{2}\s+to\s+\d{4}-\d{2}-\d{2}/.test(String(bk.serviceName || ''));
                          const cleanName = toDmy(bk.serviceName);
                          const cleanDate = toDmy(bk.date);
                          return (
                            <>
                              <strong>{bk.ref}</strong> · {bk.serviceType} · {cleanName}
                              {!hasDateRange && cleanDate ? ` (${cleanDate})` : ''}
                            </>
                          );
                        })()}
                      </span>
                      <span>
                        ₹{Number(bk.amount || 0).toLocaleString('en-IN')} · UTR: <strong style={{ color: '#0F766E' }}>{bk.upi_utr || 'Submitted'}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {rejectedUpiList.map((bk) => (
                <div
                  key={bk.ref}
                  style={{
                    background: '#FEF2F2',
                    border: '1.5px solid #FECACA',
                    borderRadius: '14px',
                    padding: '14px 18px',
                    fontSize: '13px',
                    color: '#991B1B',
                    fontWeight: 600,
                  }}
                >
                  ✕ UPI Payment Rejected for Booking <strong>{bk.ref}</strong> (UTR: {bk.upi_utr || 'N/A'}). Please contact {student?.school || 'the school'} for details.
                </div>
              ))}
            </div>
          );
        })()}

        <div className="sp-content">
          {/* Left Column */}
          <div className="sp-col-left">
            {/* Accompanying Guests Card */}
            {(() => {
              let guestsList = [];
              if (Array.isArray(student.guests_details)) {
                guestsList = student.guests_details;
              } else if (typeof student.guests_details === 'string') {
                try {
                  guestsList = JSON.parse(student.guests_details);
                } catch (e) {
                  guestsList = [];
                }
              }
              if (!Array.isArray(guestsList)) guestsList = [];
              const guestsCount = guestsList.length;

              // If student has no accompanying guests, hide this card completely
              if (guestsCount <= 0) {
                return null;
              }

              return (
                <div className="sp-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <h2 className="sp-card-title" style={{ whiteSpace: 'nowrap' }}>Accompanying Guests</h2>
                      <span style={{
                        background: '#0284C7',
                        color: '#FFFFFF',
                        fontSize: '11px',
                        fontWeight: 800,
                        padding: '2px 8px',
                        minWidth: '22px',
                        height: '22px',
                        borderRadius: '11px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}>
                        {guestsCount}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {guestsList.map((g, gIdx) => (
                      <div key={gIdx} className="sp-guest-row" style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        {/* ↳ indent arrow */}
                        <div className="sp-guest-arrow" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: '16px', flexShrink: 0 }}>
                          <span style={{ fontSize: '16px', color: '#94A3B8', lineHeight: 1 }}>↳</span>
                        </div>

                        {/* Guest card */}
                        <div className="sp-guest-card" style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '12px', padding: '12px 14px', background: '#F0F9FF', borderRadius: '12px', border: '1px solid #BAE6FD', borderLeft: '3px solid #0284C7', boxSizing: 'border-box' }}>
                          <div className="sp-guest-avatar" style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'linear-gradient(135deg, #0EA5E9, #2563EB)', color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '15px', flexShrink: 0 }}>
                            {g.name ? g.name.charAt(0).toUpperCase() : `G${gIdx + 1}`}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '14.5px', fontWeight: 800, color: '#0F172A' }}>
                                {g.name || `Guest #${gIdx + 1}`}
                              </span>
                              {/* ↳ Guest of [primary] label */}
                              <span style={{
                                fontSize: '10.5px',
                                background: '#E0F2FE',
                                color: '#0369A1',
                                border: '1px solid #BAE6FD',
                                padding: '1px 7px',
                                borderRadius: '5px',
                                fontWeight: 700,
                              }}>
                                Guest of {student.name}
                              </span>
                              {g.level && (
                                <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '10px', background: '#ECFDF5', color: '#059669' }}>
                                  {g.level}
                                </span>
                              )}
                            </div>
                            <div className="sp-guest-meta" style={{ fontSize: '12px', color: '#64748B', display: 'flex', flexWrap: 'wrap', gap: '6px 10px', marginTop: '4px', alignItems: 'center' }}>
                              {g.age && <span>🎂 Age: {g.age} yrs</span>}
                              {(() => {
                                const numGAge = g.age ? Number(g.age) : (g.dob ? Number(calculateAge(g.dob)) : null);
                                if (numGAge !== null && !isNaN(numGAge) && numGAge > 0 && numGAge < 16) {
                                  return (
                                    <span style={{
                                      fontSize: '10.5px',
                                      fontWeight: 800,
                                      color: '#7C3AED',
                                      background: '#F5F3FF',
                                      border: '1px solid #DDD6FE',
                                      padding: '1px 6px',
                                      borderRadius: '4px'
                                    }}>
                                      🧒 Kids
                                    </span>
                                  );
                                }
                                return null;
                              })()}
                              {g.gender && <span>• {g.gender}</span>}
                              {g.stance && <span>• Stance: {g.stance}</span>}
                              {!isSchoolCoach && g.whatsapp_number && <span>📱 {g.whatsapp_number}</span>}
                              {!isSchoolCoach && g.email && <span>✉️ {g.email}</span>}
                            </div>
                          </div>
                          {/* ⇄ Swap button — visible to athlete (own profile), coach, or admin */}
                          {(isOwnProfile || isCoach || currentUser?.role === 'admin') && (
                            <button
                              id={`swap-primary-guest-${gIdx}`}
                              className="sp-guest-swap-btn"
                              title={`Make ${g.name || 'this guest'} the primary athlete`}
                              onClick={() => setSwapModalGuest(g)}
                              style={{
                                flexShrink: 0,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '5px',
                                padding: '6px 12px',
                                borderRadius: '8px',
                                border: '1.5px solid #7C3AED',
                                background: 'transparent',
                                color: '#7C3AED',
                                fontWeight: 700,
                                fontSize: '12px',
                                cursor: 'pointer',
                                transition: 'background 0.18s, color 0.18s',
                                whiteSpace: 'nowrap',
                              }}
                              onMouseEnter={e => { e.currentTarget.style.background = '#7C3AED'; e.currentTarget.style.color = '#FFF'; }}
                              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#7C3AED'; }}
                            >
                              ⇄ Make Primary
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Session History Card */}
            <div className="sp-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <h2 className="sp-card-title">Session History</h2>
                  {completedSessions.length > 0 && (
                    <span style={{
                      background: '#ECFDF5',
                      color: '#059669',
                      border: '1px solid #A7F3D0',
                      fontSize: '11px',
                      fontWeight: 800,
                      padding: '2px 9px',
                      borderRadius: '20px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10B981' }} />
                      {completedSessions.length} Completed
                    </span>
                  )}
                  {completedSessions.some(s => Boolean(getCoachRemarksData(s))) && (
                    <span
                      onClick={() => navigate('/achievements')}
                      title="Click to view all coach remarks in My Achievements"
                      style={{
                        background: 'linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)',
                        color: '#065F46',
                        border: '1px solid #6EE7B7',
                        fontSize: '11px',
                        fontWeight: 800,
                        padding: '2px 9px',
                        borderRadius: '20px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        cursor: 'pointer',
                        boxShadow: '0 1px 3px rgba(16, 185, 129, 0.15)'
                      }}
                    >
                      <span>💬</span> Coach Remarks Available
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/sessions')}
                  style={{
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    color: '#0284C7',
                    fontSize: '12px',
                    fontWeight: 700,
                    padding: '5px 12px',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.background = '#F0F9FF';
                    e.currentTarget.style.borderColor = '#BAE6FD';
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = '#F8FAFC';
                    e.currentTarget.style.borderColor = '#E2E8F0';
                  }}
                >
                  <span>All Sessions</span>
                  <span style={{ fontSize: '13px' }}>&rarr;</span>
                </button>
              </div>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '11px',
                fontWeight: 800,
                color: '#64748B',
                textTransform: 'uppercase',
                letterSpacing: '0.6px',
                marginTop: '4px',
                marginBottom: '8px'
              }}>
                <span>Recent Completed Sessions</span>
                <div style={{ flex: 1, height: '1px', background: '#F1F5F9' }} />
              </div>

              {completedSessions.length === 0 ? (
                <div className="sp-empty-box" style={{ padding: '24px 16px', textAlign: 'center', background: '#F8FAFC', borderRadius: '12px', border: '1px dashed #CBD5E1' }}>
                  <div style={{ fontSize: '28px', marginBottom: '6px' }}>🏄‍♂️</div>
                  <div style={{ fontWeight: 700, color: '#1E293B', fontSize: '14px' }}>No Completed Sessions Yet</div>
                  <div style={{ fontSize: '12px', color: '#94A3B8', marginTop: '3px' }}>Your surf coaching logs, attendance, and video analysis will appear here after each completed session.</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {completedSessions.slice(0, 5).map((session, sIdx) => {
                    const coachName = dedupeCoachNames(session.instructor || student.instructor) || 'Surf Coach';
                    const coachId = session.instructor_id || student.instructor_id || null;
                    const sessionTitle = session.title || session.group_name || session.location || 'Surf Training Session';
                    const remarksData = getCoachRemarksData(session);

                    return (
                      <div
                        key={session.id || sIdx}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '14px',
                          padding: '14px 16px',
                          background: '#FFFFFF',
                          border: '1px solid #E2E8F0',
                          borderLeft: '4px solid #10B981',
                          borderRadius: '12px',
                          transition: 'all 0.18s ease',
                          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02)'
                        }}
                        onMouseEnter={e => {
                          e.currentTarget.style.background = '#F8FAFC';
                          e.currentTarget.style.borderColor = '#CBD5E1';
                          e.currentTarget.style.borderLeftColor = '#059669';
                          e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.05)';
                          e.currentTarget.style.transform = 'translateY(-1px)';
                        }}
                        onMouseLeave={e => {
                          e.currentTarget.style.background = '#FFFFFF';
                          e.currentTarget.style.borderColor = '#E2E8F0';
                          e.currentTarget.style.borderLeftColor = '#10B981';
                          e.currentTarget.style.boxShadow = '0 1px 3px rgba(0, 0, 0, 0.02)';
                          e.currentTarget.style.transform = 'none';
                        }}
                      >
                        {/* Surf Icon Pill */}
                        <div style={{
                          width: '38px',
                          height: '38px',
                          borderRadius: '10px',
                          background: 'linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)',
                          border: '1px solid #A7F3D0',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '18px',
                          flexShrink: 0,
                          marginTop: '2px',
                          boxShadow: '0 1px 2px rgba(16, 185, 129, 0.1)'
                        }}>
                          🏄‍♂️
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1, minWidth: 0 }}>
                          {/* Top Row: Date, Time, Remarks Notification & Completed Badge */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '11px', fontWeight: 800, color: '#047857', textTransform: 'uppercase', letterSpacing: '0.4px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                📅 {session.date}
                              </span>
                              {session.time && (
                                <span style={{
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  color: '#475569',
                                  background: '#F1F5F9',
                                  border: '1px solid #E2E8F0',
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '3px'
                                }}>
                                  ⏰ {session.time}
                                </span>
                              )}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{
                                fontSize: '10.5px',
                                fontWeight: 800,
                                background: '#ECFDF5',
                                color: '#065F46',
                                border: '1px solid #A7F3D0',
                                padding: '2px 8px',
                                borderRadius: '6px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}>
                                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                                Completed
                              </span>
                            </div>
                          </div>

                          {/* Middle Row: Title & Participant/Guest Tag */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '14.5px', fontWeight: 800, color: '#0F172A' }}>
                              {sessionTitle}
                            </strong>

                            {(session.is_guest || session.guest_name) ? (
                              <span style={{
                                fontSize: '10.5px',
                                background: '#FEF3C7',
                                color: '#92400E',
                                border: '1px solid #FDE68A',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px'
                              }}>
                                👥 Guest: {session.guest_name || session.student}
                              </span>
                            ) : (
                              <span style={{
                                fontSize: '10.5px',
                                background: '#E0F2FE',
                                color: '#0369A1',
                                border: '1px solid #BAE6FD',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px'
                              }}>
                                👤 {session.student || 'You'}
                              </span>
                            )}
                          </div>

                          {/* Direct Notification Callout Banner: If Coach gave notes */}
                          {remarksData && (
                            <div
                              onClick={() => navigate(`/achievements?session=${session.id}`)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                gap: '8px',
                                padding: '8px 10px',
                                background: 'linear-gradient(135deg, #F0FDF4 0%, #ECFDF5 100%)',
                                border: '1.5px solid #A7F3D0',
                                borderRadius: '8px',
                                cursor: 'pointer',
                                margin: '2px 0',
                                boxSizing: 'border-box',
                                width: '100%',
                                transition: 'all 0.15s ease'
                              }}
                              onMouseEnter={e => {
                                e.currentTarget.style.borderColor = '#10B981';
                                e.currentTarget.style.transform = 'translateY(-1px)';
                                e.currentTarget.style.boxShadow = '0 3px 8px rgba(16, 185, 129, 0.12)';
                              }}
                              onMouseLeave={e => {
                                e.currentTarget.style.borderColor = '#A7F3D0';
                                e.currentTarget.style.transform = 'none';
                                e.currentTarget.style.boxShadow = 'none';
                              }}
                              title="Click to view your remarks in My Achievements"
                            >
                              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', flex: '1 1 200px', minWidth: 0 }}>
                                <span style={{ fontSize: '15px', flexShrink: 0 }}>💬</span>
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#065F46', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                                    <span>See your remarks</span>
                                    <span style={{ fontSize: '9px', background: '#059669', color: '#FFFFFF', padding: '1px 6px', borderRadius: '4px', fontWeight: 800, whiteSpace: 'nowrap' }}>
                                      Feedback Ready
                                    </span>
                                  </div>
                                  <div style={{ fontSize: '11px', color: '#047857', marginTop: '2px', lineHeight: 1.35 }}>
                                    Coach {coachName} added evaluation scores & feedback. Click to view in My Achievements.
                                  </div>
                                </div>
                              </div>
                              <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#059669', display: 'inline-flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', flexShrink: 0 }}>
                                View in Achievements &rarr;
                              </span>
                            </div>
                          )}

                          {/* Bottom Row: Coach & Review link + View Details */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '12px', flexWrap: 'wrap', marginTop: '2px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span
                                style={{
                                  color: '#0F766E',
                                  fontWeight: 700,
                                  cursor: (coachName && coachName !== 'Surf Coach') ? 'pointer' : 'default',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  background: '#F0FDFA',
                                  border: '1px solid #CCFBF1',
                                  padding: '2px 8px',
                                  borderRadius: '6px'
                                }}
                                onClick={() => handleOpenCoachModal(coachName, coachId)}
                                title="Click to view coach profile & submit a review"
                              >
                                <span>🏄‍♂️ Coach: {coachName}</span>
                                <span style={{ fontSize: '9.5px', background: '#0D9488', color: '#FFFFFF', padding: '2px 6px', borderRadius: '4px', fontWeight: 800, whiteSpace: 'nowrap', flexShrink: 0 }}>
                                  ★ Review
                                </span>
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                if (remarksData) {
                                  navigate(`/sessions?openSession=${session.id}&tab=notes`);
                                } else {
                                  navigate(`/sessions?openSession=${session.id}`);
                                }
                              }}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#0284C7',
                                fontSize: '12px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                padding: 0,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px'
                              }}
                            >
                              View Details &rarr;
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Pending Sessions Card */}
            <div className="sp-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                <h2 className="sp-card-title">Pending Sessions</h2>
                <span style={{
                  background: '#F59E0B',
                  color: '#FFFFFF',
                  fontSize: '11px',
                  fontWeight: 800,
                  padding: '2px 8px',
                  minWidth: '20px',
                  height: '20px',
                  borderRadius: '10px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {pendingOrActiveSessions.length}
                </span>
              </div>

              {pendingOrActiveSessions.length === 0 ? (
                <div className="sp-empty-box" style={{ padding: '14px 12px', textAlign: 'center', color: '#94A3B8', fontSize: '13px', background: '#F8FAFC', borderRadius: '10px', border: '1px dashed #E2E8F0' }}>
                  <div style={{ fontSize: '24px', marginBottom: '6px' }}>📅</div>
                  <div style={{ fontWeight: 600, color: '#64748B' }}>No pending sessions</div>
                  <div style={{ fontSize: '11.5px', marginTop: '2px' }}>Upcoming scheduled sessions will appear here once assigned by the school.</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {pendingOrActiveSessions.map((session, pIdx, arr) => {
                    const st = getSessionDisplayStatus(session);
                    const isSlotOnly = isSlotConfirmedSession(session);
                    const isPendingReview = !isSlotOnly && st === 'Pending for Review';
                    const isInProgress = !isSlotOnly && st === 'In Progress';
                    const dotColor = isSlotOnly ? '#0D9488' : isPendingReview ? '#D97706' : isInProgress ? '#10B981' : '#0284C7';
                    const badgeBg = isSlotOnly ? '#CCFBF1' : isPendingReview ? '#FEF3C7' : isInProgress ? '#DCFCE7' : '#E0F2FE';
                    const badgeColor = isSlotOnly ? '#0F766E' : isPendingReview ? '#92400E' : isInProgress ? '#166534' : '#0369A1';
                    const badgeBorder = isSlotOnly ? '#99F6E4' : isPendingReview ? '#FDE68A' : isInProgress ? '#BBF7D0' : '#BAE6FD';
                    const badgeLabel = isSlotOnly ? '✓ Slot Confirmed' : isPendingReview ? '⏳ Pending for Review' : isInProgress ? '⚡ In Progress' : '🗓️ Scheduled';

                    return (
                      <div
                        key={session.id || pIdx}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '14px',
                          padding: pIdx === 0 ? '0 0 16px 0' : (pIdx === arr.length - 1 ? '16px 0 0 0' : '16px 0'),
                          borderBottom: pIdx !== arr.length - 1 ? '1px solid #F1F5F9' : 'none'
                        }}
                      >
                        <div style={{
                          width: '10px',
                          height: '10px',
                          borderRadius: '50%',
                          background: dotColor,
                          marginTop: '5px',
                          flexShrink: 0
                        }} />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '11px', fontWeight: 700, color: dotColor, textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                              {session.date}
                            </span>
                            <span style={{
                              fontSize: '11px',
                              fontWeight: 700,
                              background: badgeBg,
                              color: badgeColor,
                              border: `1px solid ${badgeBorder}`,
                              padding: '2px 8px',
                              borderRadius: '6px'
                            }}>
                              {badgeLabel}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A' }}>
                              {session.title || session.group_name || session.location || 'Surf Session'}
                            </strong>
                            {(session.is_guest || session.guest_name) ? (
                              <span style={{
                                fontSize: '11px',
                                background: '#FEF3C7',
                                color: '#92400E',
                                border: '1px solid #FDE68A',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px'
                              }}>
                                👥 Guest: {session.guest_name || session.student}
                              </span>
                            ) : (
                              <span style={{
                                fontSize: '11px',
                                background: '#E0F2FE',
                                color: '#0369A1',
                                border: '1px solid #BAE6FD',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px'
                              }}>
                                👤 {session.student || 'You'}
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', flexWrap: 'wrap' }}>
                            {isSlotOnly ? (
                              <span style={{ color: '#64748B', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <span>🏄‍♂️ Coach: Not Assigned</span>
                              </span>
                            ) : (
                              <span
                                style={{
                                  color: '#0F766E',
                                  fontWeight: 700,
                                  cursor: session.instructor ? 'pointer' : 'default',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                                onClick={() => handleOpenCoachModal(dedupeCoachNames(session.instructor) || session.instructor, session.instructor_id)}
                                title="Click to view coach profile & submit a review"
                              >
                                <span style={{ textDecoration: session.instructor ? 'underline' : 'none' }}>
                                  🏄‍♂️ Coach: {dedupeCoachNames(session.instructor) || 'Not Assigned'}
                                </span>
                                {session.instructor && (
                                  <span style={{ fontSize: '10px', background: '#CCFBF1', color: '#0F766E', padding: '1px 5px', borderRadius: '4px', fontWeight: 700 }}>
                                    ★ Review
                                  </span>
                                )}
                              </span>
                            )}
                            {session.time && (
                              <span style={{ color: '#64748B' }}>• {session.time}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column */}
          <div className="sp-col-right">
            {/* Video Analysis */}
            <div className="sp-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                <h2 className="sp-card-title" style={{ margin: 0 }}>Video Analysis</h2>
                {allUploadedVideos.length > 0 && (
                  <span style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    background: '#ECFDF5',
                    color: '#047857',
                    border: '1px solid #A7F3D0',
                    padding: '2px 9px',
                    borderRadius: '12px'
                  }}>
                    {allUploadedVideos.length} {allUploadedVideos.length === 1 ? 'Uploaded Video' : 'Uploaded Videos'}
                  </span>
                )}
              </div>

              {allUploadedVideos.length === 0 ? (
                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '36px 20px',
                  background: '#F8FAFC',
                  border: '1.5px dashed #CBD5E1',
                  borderRadius: '14px',
                  textAlign: 'center',
                  gap: '8px'
                }}>
                  <span style={{ fontSize: '32px' }}>📹</span>
                  <strong style={{ fontSize: '14px', color: '#334155' }}>No Video Analysis Uploaded Yet</strong>
                  <p style={{ margin: 0, fontSize: '12.5px', color: '#64748B', maxWidth: '320px' }}>
                    Session recordings and AI wave diagnostics will appear here once uploaded by your coach.
                  </p>
                </div>
              ) : (
                <div className="sp-video-grid">
                  {allUploadedVideos.map((vidItem, idx) => {
                    const vUrl = vidItem.url;
                    const sessDate = vidItem.date || `Session #${idx + 1}`;
                    const coachTxt = vidItem.coach || '';
                    return (
                      <div
                        key={vidItem.id || idx}
                        className="sp-video-card"
                        style={{ background: '#0F172A', position: 'relative', overflow: 'hidden' }}
                        title={`Open video analysis for ${sessDate} (${vidItem.title})`}
                      >
                        {vUrl && (
                          <video
                            src={`${vUrl}#t=0.5`}
                            preload="metadata"
                            style={{
                              position: 'absolute',
                              top: 0,
                              left: 0,
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover',
                              opacity: 0.65
                            }}
                          />
                        )}
                        <div className="sp-video-overlay" style={{ background: 'linear-gradient(180deg, rgba(15, 23, 42, 0.35) 0%, rgba(15, 23, 42, 0.85) 100%)' }}>
                          <div className="sp-video-status status-teal" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span>●</span>
                            <span>ANALYZED</span>
                          </div>

                          <div
                            className="sp-play-btn"
                            onClick={() => {
                              const sParam = encodeURIComponent(vidItem.studentName || student?.name || '');
                              const dParam = encodeURIComponent(vidItem.date || '');
                              const vParam = encodeURIComponent(vUrl);
                              navigate(`/analysis?student=${sParam}&date=${dParam}&video=${vParam}`);
                            }}
                            title="Click to launch AI Video Analysis"
                          >
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3" fill="currentColor" /></svg>
                          </div>

                          <div style={{
                            position: 'absolute',
                            bottom: '8px',
                            left: '10px',
                            right: '10px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            color: '#F8FAFC',
                            fontSize: '11px',
                            fontWeight: 700
                          }}>
                            <span>📅 {sessDate}</span>
                            {coachTxt && <span style={{ opacity: 0.9 }}>🏄 {coachTxt}</span>}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>


        {/* EDIT PROFILE MODAL */}
        {showEditModal && (
          <div className="sp-modal-overlay">
            <div className="sp-modal glass">
              <div className="sp-modal-header">
                <h3>Edit Student Profile</h3>
                <button className="sp-modal-close" onClick={() => setShowEditModal(false)}>&times;</button>
              </div>
              <form onSubmit={handleEditSubmit}>
                <div className="sp-modal-body">
                  {/* Photo Upload in Modal */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px', padding: '12px', background: '#F8FAFC', borderRadius: '12px', border: '1px solid #E2E8F0' }}>
                    <div style={{ width: '56px', height: '56px', borderRadius: '50%', overflow: 'hidden', background: '#0D9488', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFF', fontWeight: 800, fontSize: '20px' }}>
                      {editForm.image && !editForm.image.includes('1500648767791') ? (
                        <img src={editForm.image} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <span>{editForm.name ? editForm.name.charAt(0).toUpperCase() : 'S'}</span>
                      )}
                    </div>
                    <div style={{ flex: 1 }}>
                      <button
                        type="button"
                        onClick={() => modalPhotoInputRef.current?.click()}
                        style={{ background: '#0D9488', color: '#FFF', border: 'none', padding: '8px 14px', borderRadius: '8px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        📷 Change Profile Photo
                      </button>
                      <input
                        type="file"
                        ref={modalPhotoInputRef}
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={handlePhotoUpload}
                      />
                    </div>
                  </div>

                  {/* Full Name */}
                  <div className="sp-form-field">
                    <label>Full Name</label>
                    <input type="text" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} required />
                  </div>

                  {/* Phone & Group Size */}
                  <div className="sp-form-row">
                    <div className="sp-form-field">
                      <label>WhatsApp Number</label>
                      <input type="text" value={editForm.whatsapp_number} onChange={(e) => setEditForm({ ...editForm, whatsapp_number: e.target.value })} placeholder="9876543210" />
                    </div>
                    <div className="sp-form-field">
                      <label>Accompanying Guests</label>
                      <input
                        type="text"
                        value={editForm.guests_details && editForm.guests_details.length > 0 ? `${editForm.guests_details.length} Guests Registered` : 'No Guests'}
                        disabled
                        style={{ background: '#F1F5F9', color: '#64748B', cursor: 'not-allowed', fontWeight: 600 }}
                        title="Accompanying guests can only be registered during sign up"
                      />
                    </div>
                  </div>

                  {/* DOB & Start Date */}
                  <div className="sp-form-row">
                    <div className="sp-form-field">
                      <label style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Date of Birth (DOB)</span>
                        {editForm.dob && (
                          <span style={{ color: '#0D9488', fontSize: '11px', fontWeight: 700 }}>
                            Age: {calculateAge(editForm.dob)} yrs
                          </span>
                        )}
                      </label>
                      <input
                        type="date"
                        value={editForm.dob || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          const cAge = calculateAge(val);
                          setEditForm({ ...editForm, dob: val, age: cAge });
                        }}
                        max={new Date().toISOString().split('T')[0]}
                      />
                    </div>
                    <div className="sp-form-field">
                      <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>Start Date</span>
                        {isSchoolAdmin ? (
                          <span style={{ fontSize: '10px', color: '#0D9488', fontWeight: 700, background: '#ECFDF5', padding: '1px 5px', borderRadius: '4px', border: '1px solid #A7F3D0' }}>Admin Editable</span>
                        ) : (
                          <span style={{ fontSize: '10px', color: '#94A3B8', fontWeight: 600 }}>🔒 School Admin Only</span>
                        )}
                      </label>
                      <input
                        type="date"
                        value={editForm.start_date || ''}
                        disabled={!isSchoolAdmin}
                        onChange={(e) => {
                          const newStart = e.target.value;
                          const match = (editForm.course_duration || '').match(/^(\d+)/);
                          const days = match ? parseInt(match[1], 10) : 3;
                          let newEnd = editForm.end_date;
                          if (newStart) {
                            const d = new Date(newStart);
                            d.setDate(d.getDate() + (days - 1));
                            const y = d.getFullYear();
                            const m = String(d.getMonth() + 1).padStart(2, '0');
                            const day = String(d.getDate()).padStart(2, '0');
                            newEnd = `${y}-${m}-${day}`;
                          }
                          setEditForm({ ...editForm, start_date: newStart, end_date: newEnd });
                        }}
                        style={{
                          opacity: isSchoolAdmin ? 1 : 0.65,
                          cursor: isSchoolAdmin ? 'pointer' : 'not-allowed',
                          background: isSchoolAdmin ? '#FFFFFF' : '#F8FAFC'
                        }}
                      />
                    </div>
                  </div>

                  {/* End Date (School Admin Only) */}
                  <div className="sp-form-row">
                    <div className="sp-form-field">
                      <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>End Date</span>
                        {isSchoolAdmin ? (
                          <span style={{ fontSize: '10px', color: '#0D9488', fontWeight: 700, background: '#ECFDF5', padding: '1px 5px', borderRadius: '4px', border: '1px solid #A7F3D0' }}>Admin Editable</span>
                        ) : (
                          <span style={{ fontSize: '10px', color: '#94A3B8', fontWeight: 600 }}>🔒 School Admin Only</span>
                        )}
                      </label>
                      <input
                        type="date"
                        value={editForm.end_date || ''}
                        disabled={!isSchoolAdmin}
                        onChange={(e) => setEditForm({ ...editForm, end_date: e.target.value })}
                        style={{
                          opacity: isSchoolAdmin ? 1 : 0.65,
                          cursor: isSchoolAdmin ? 'pointer' : 'not-allowed',
                          background: isSchoolAdmin ? '#FFFFFF' : '#F8FAFC'
                        }}
                      />
                    </div>
                  </div>

                  {/* Course Duration & Swimming Ability */}
                  <div className="sp-form-row">
                    <div className="sp-form-field">
                      <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>Course Duration</span>
                        <span style={{ fontSize: '11px', color: '#0D9488', fontWeight: '700' }}>
                          {editForm.course_duration || '3 Days Course'}
                        </span>
                      </label>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                          <input
                            type="number"
                            min="1"
                            max="365"
                            placeholder="e.g. 3"
                            value={
                              (() => {
                                const match = (editForm.course_duration || '').match(/^(\d+)/);
                                return match ? match[1] : '';
                              })()
                            }
                            onChange={(e) => {
                              const val = e.target.value;
                              const num = parseInt(val, 10);
                              if (!isNaN(num) && num > 0) {
                                setEditForm({ ...editForm, course_duration: `${num} ${num === 1 ? 'Day' : 'Days'} Course` });
                              } else {
                                setEditForm({ ...editForm, course_duration: val });
                              }
                            }}
                            style={{ width: '100%', paddingRight: '50px' }}
                          />
                          <span style={{ position: 'absolute', right: '10px', fontSize: '12px', fontWeight: 600, color: '#64748B', pointerEvents: 'none' }}>
                            Days
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: '3px' }}>
                          {[3, 5, 7, 10].map(d => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => setEditForm({ ...editForm, course_duration: `${d} Days Course` })}
                              style={{
                                padding: '6px 8px',
                                borderRadius: '6px',
                                border: editForm.course_duration === `${d} Days Course` ? '1.5px solid #0D9488' : '1px solid #CBD5E1',
                                background: editForm.course_duration === `${d} Days Course` ? '#0D9488' : '#F8FAFC',
                                color: editForm.course_duration === `${d} Days Course` ? '#FFFFFF' : '#334155',
                                fontWeight: 700,
                                fontSize: '11px',
                                cursor: 'pointer'
                              }}
                            >
                              {d}D
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                      <div className="sp-form-field">
                        <label>Gender</label>
                        <select value={editForm.gender || 'Male'} onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}>
                          <option value="Male">♂ Male</option>
                          <option value="Female">♀ Female</option>
                        </select>
                      </div>
                      <div className="sp-form-field">
                        <label>Swimming Ability</label>
                        <select value={editForm.swimming_ability || 'Swimmer'} onChange={(e) => setEditForm({ ...editForm, swimming_ability: e.target.value })}>
                          <option value="Swimmer">🏊 Swimmer</option>
                          <option value="Non-Swimmer">🤿 Non-Swimmer</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="sp-modal-footer">
                  <button type="button" className="btn-secondary" onClick={() => setShowEditModal(false)}>Cancel</button>
                  <button type="submit" className="btn-primary" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* DEDICATED GUEST MANAGEMENT MODAL */}
        {showGuestModal && (
          <div className="sp-modal-overlay" onClick={() => setShowGuestModal(false)}>
            <div className="sp-modal glass" onClick={e => e.stopPropagation()} style={{ maxWidth: '580px' }}>
              <div className="sp-modal-header" style={{ borderBottom: '1px solid #E2E8F0', padding: '18px 24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '22px' }}>👥</span>
                  <h3 style={{ margin: 0, fontSize: '19px', fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>
                    Accompanying Guests
                  </h3>
                </div>
                <button className="sp-modal-close" onClick={() => setShowGuestModal(false)}>&times;</button>
              </div>

              <form onSubmit={handleSaveGuests}>
                <div className="sp-modal-body" style={{ padding: '20px 24px', maxHeight: '65vh', overflowY: 'auto' }}>
                  <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#64748B', lineHeight: 1.4 }}>
                    Add and edit information for family members, friends, or companions joining this surf training course.
                  </p>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {guestFormList.map((g, gIdx) => (
                      <div key={gIdx} style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '14px', position: 'relative' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                          <span style={{ fontSize: '12px', fontWeight: 800, color: '#0284C7', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                            Guest #{gIdx + 1} Profile
                          </span>
                          {guestFormList.length > 0 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveGuestRow(gIdx)}
                              style={{ background: '#FEE2E2', border: 'none', color: '#EF4444', padding: '4px 10px', borderRadius: '6px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                            >
                              🗑️ Remove
                            </button>
                          )}
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                          <div className="sp-form-field">
                            <label style={{ fontSize: '11.5px', fontWeight: 700, color: '#475569' }}>Full Name</label>
                            <input
                              type="text"
                              placeholder="Guest Name"
                              value={g.name || ''}
                              onChange={(e) => handleGuestChange(gIdx, 'name', e.target.value)}
                              required
                            />
                          </div>
                          <div className="sp-form-field">
                            <label style={{ fontSize: '11.5px', fontWeight: 700, color: '#475569' }}>WhatsApp / Phone</label>
                            <input
                              type="tel"
                              placeholder="Phone number"
                              value={g.whatsapp_number || ''}
                              onChange={(e) => handleGuestChange(gIdx, 'whatsapp_number', e.target.value)}
                            />
                          </div>
                          <div className="sp-form-field">
                            <label style={{ fontSize: '11.5px', fontWeight: 700, color: '#475569' }}>Email Address</label>
                            <input
                              type="email"
                              placeholder="Email address"
                              value={g.email || ''}
                              onChange={(e) => handleGuestChange(gIdx, 'email', e.target.value)}
                            />
                          </div>
                          <div className="sp-form-field">
                            <label style={{ fontSize: '11.5px', fontWeight: 700, color: '#475569', display: 'flex', justifyContent: 'space-between' }}>
                              <span>Date of Birth</span>
                              {g.dob && g.age && <span style={{ color: '#0284C7' }}>Age: {g.age}</span>}
                            </label>
                            <input
                              type="date"
                              value={g.dob || ''}
                              max={new Date().toISOString().split('T')[0]}
                              onChange={(e) => handleGuestChange(gIdx, 'dob', e.target.value)}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleAddGuestRow}
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: '10px',
                      border: '1.5px dashed #0284C7',
                      background: '#F0F9FF',
                      color: '#0284C7',
                      fontWeight: 800,
                      fontSize: '13px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      marginTop: '14px'
                    }}
                  >
                    ➕ Add Another Guest
                  </button>
                </div>

                <div className="sp-modal-footer">
                  <button type="button" className="btn-secondary" onClick={() => setShowGuestModal(false)}>Cancel</button>
                  <button type="submit" className="btn-primary" disabled={savingGuests}>
                    {savingGuests ? 'Saving...' : 'Save Guests'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* Password Setup Modal */}
        {showPasswordModal && isStudentSelf && (
          <div className="sp-modal-overlay" onClick={() => {
            if (student?.password_updated || student?.has_password) {
              setShowPasswordModal(false);
            }
          }}>
            <div className="sp-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '440px', background: '#FFFFFF', borderRadius: '20px', padding: '28px', boxShadow: '0 20px 50px rgba(0,0,0,0.25)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '24px' }}>🔐</span>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>Update Account Password</h3>
                </div>
                {(student?.password_updated || student?.has_password) && (
                  <button
                    type="button"
                    onClick={() => setShowPasswordModal(false)}
                    style={{ background: 'none', border: 'none', fontSize: '20px', color: '#64748B', cursor: 'pointer' }}
                  >
                    ✕
                  </button>
                )}
              </div>

              <p style={{ fontSize: '13px', color: '#64748B', margin: '0 0 20px 0', lineHeight: 1.5 }}>
                Set a permanent password for <strong>{student.email || student.name}</strong>. Once saved, you can log in directly anytime from the Login page.
              </p>

              {passError && (
                <div style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#EF4444', padding: '10px 14px', borderRadius: '10px', fontSize: '12px', marginBottom: '16px' }}>
                  ⚠️ {passError}
                </div>
              )}
              {passSuccess && (
                <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', color: '#10B981', padding: '10px 14px', borderRadius: '10px', fontSize: '12px', marginBottom: '16px' }}>
                  ✅ {passSuccess}
                </div>
              )}

              <form onSubmit={handleUpdatePassword}>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>New Password</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showPassVisible ? 'text' : 'password'}
                      placeholder="At least 6 characters"
                      value={newPass}
                      onChange={e => setNewPass(e.target.value)}
                      required
                      style={{ width: '100%', padding: '12px 44px 12px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassVisible(v => !v)}
                      style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94A3B8', padding: '0', lineHeight: 1, display: 'flex', alignItems: 'center' }}
                      tabIndex={-1}
                      title={showPassVisible ? 'Hide password' : 'Show password'}
                    >
                      {showPassVisible ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                          <line x1="1" y1="1" x2="23" y2="23" />
                        </svg>
                      ) : (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <div style={{ marginBottom: '22px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>Confirm Password</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showConfirmVisible ? 'text' : 'password'}
                      placeholder="Repeat new password"
                      value={confirmPass}
                      onChange={e => setConfirmPass(e.target.value)}
                      required
                      style={{ width: '100%', padding: '12px 44px 12px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmVisible(v => !v)}
                      style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94A3B8', padding: '0', lineHeight: 1, display: 'flex', alignItems: 'center' }}
                      tabIndex={-1}
                      title={showConfirmVisible ? 'Hide password' : 'Show password'}
                    >
                      {showConfirmVisible ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                          <line x1="1" y1="1" x2="23" y2="23" />
                        </svg>
                      ) : (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setShowPasswordModal(false)}
                    style={{ flex: 1, padding: '12px', borderRadius: '10px', border: '1px solid #E2E8F0', background: '#F8FAFC', color: '#64748B', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingPass}
                    style={{ flex: 2, padding: '12px', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg, #FF3366 0%, #FF6584 100%)', color: '#FFFFFF', fontWeight: 800, fontSize: '14px', cursor: 'pointer', boxShadow: '0 4px 15px rgba(255,51,102,0.3)' }}
                  >
                    {isSavingPass ? 'Saving...' : '💾 Save Password'}
                  </button>
                </div>
              </form>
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
        .sp-page { display: flex; min-height: 100vh; background: #F8FAFC; font-family: 'Instrument Sans', sans-serif; }
        .sp-main { flex: 1; padding: 40px 80px; overflow-y: auto; display: flex; flex-direction: column; gap: 32px; position: relative; }
 
        /* Hero Header */
        .sp-hero {
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: 24px;
          padding: 22px 32px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 24px;
          box-shadow: 0px 4px 20px rgba(0, 0, 0, 0.03);
          box-sizing: border-box;
          width: 100%;
        }
        .sp-hero-left {
          display: flex;
          align-items: center;
          gap: 20px;
        }
        .sp-avatar-wrapper {
          width: 72px;
          height: 72px;
          border-radius: 50%;
          position: relative;
          overflow: hidden;
          box-shadow: 0 4px 12px rgba(0,0,0,0.06);
          border: 2px solid #E2E8F0;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #F1F5F9;
        }
        .sp-avatar-img { width: 100%; height: 100%; object-fit: cover; }
        .sp-avatar-overlay {
          position: absolute; inset: 0; background: rgba(15, 23, 42, 0.55);
          display: flex; align-items: center; justify-content: center;
          opacity: 0; transition: opacity 0.2s; border-radius: 50%;
        }
        .sp-avatar-wrapper:hover .sp-avatar-overlay { opacity: 1; }
        
        .sp-hero-info { display: flex; flex-direction: column; gap: 6px; justify-content: center; }
        .sp-name { font-family: 'Outfit', sans-serif; font-size: 26px; font-weight: 800; color: #0F172A; margin: 0; line-height: 1.1; letter-spacing: -0.3px; }
        .sp-hero-meta { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
        
        .sp-level-badge {
          padding: 4px 10px;
          border-radius: 6px;
          font-size: 11px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          background: #E6F8F6;
          color: #0D9488;
        }
        
        .sp-badge-dot-label {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 13px;
          font-weight: 700;
          color: #1E293B;
        }
        .sp-color-dot {
          width: 9px;
          height: 9px;
          border-radius: 50%;
          display: inline-block;
          flex-shrink: 0;
        }
        
        .sp-instructor-text { font-size: 13px; color: #64748B; font-weight: 500; }

        .sp-hero-right {
          display: flex;
          align-items: center;
        }
        .sp-next-session-box {
          background: #008B7A;
          border-radius: 18px;
          padding: 16px 32px;
          min-width: 260px;
          display: flex;
          flex-direction: column;
          gap: 2px;
          color: #FFFFFF;
          box-shadow: 0 4px 14px rgba(0, 139, 122, 0.22);
        }
        .sp-ns-box-label {
          font-size: 10px;
          font-weight: 800;
          color: rgba(255, 255, 255, 0.75);
          text-transform: uppercase;
          letter-spacing: 0.7px;
        }
        .sp-ns-box-time {
          font-family: 'Outfit', sans-serif;
          font-size: 21px;
          font-weight: 800;
          color: #FFFFFF;
          margin: 1px 0;
          line-height: 1.2;
        }
        .sp-ns-box-sub {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.85);
          font-weight: 500;
        }

        /* Two Column Layout */
        .sp-content { display: flex; gap: 24px; align-items: flex-start; }
        .sp-col-left { display: flex; flex-direction: column; gap: 24px; flex: 1; min-width: 0; }
        .sp-col-right { display: flex; flex-direction: column; gap: 24px; flex: 1; min-width: 0; }

        /* Cards */
        .sp-card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; padding: 24px; display: flex; flex-direction: column; gap: 16px; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.02); }
        .sp-card-title { font-family: 'Outfit', sans-serif; font-size: 20px; font-weight: 800; color: #0F172A; margin: 0; }

        /* Next Session Card */
        .sp-next-session { background: #0D9488; border-radius: 16px; padding: 24px; display: flex; flex-direction: column; gap: 16px; }
        .sp-ns-label { font-size: 12px; font-weight: 700; color: rgba(255,255,255,0.6); text-transform: uppercase; }
        .sp-ns-details { display: flex; flex-direction: column; gap: 4px; }
        .sp-ns-time { font-family: 'Outfit', sans-serif; font-size: 24px; font-weight: 700; color: #FFF; }
        .sp-ns-loc { font-size: 13px; color: rgba(255,255,255,0.8); }

        /* Details list */
        .sp-details-list { display: flex; flex-direction: column; gap: 12px; }
        .sp-detail-row { display: flex; justify-content: space-between; font-size: 14px; }
        .sp-detail-label { color: #64748B; font-weight: 500; }
        .sp-detail-value { color: #0F172A; font-weight: 600; }
        .sp-divider { height: 1px; background: #E2E8F0; width: 100%; margin: 4px 0; }
        .sp-bio { display: flex; flex-direction: column; gap: 8px; }
        .sp-bio-label { font-size: 12px; font-weight: 700; color: #94A3B8; text-transform: uppercase; letter-spacing: 0.5px; }
        .sp-bio-text { font-size: 14px; color: #334155; line-height: 1.5; margin: 0; }

        /* Performance logs list */
        .sp-logs-list { display: flex; flex-direction: column; gap: 8px; padding-left: 16px; margin: 0; }
        .sp-log-item { font-size: 13px; color: #475569; line-height: 1.4; }

        /* Top Row (Radar & Badges) */
        .sp-row-top { display: flex; gap: 24px; }
        .sp-skill-card { flex: 1.3; }
        .sp-badge-card { flex: 1; }

        /* Radar Chart Mock */
        .sp-radar-container { display: flex; justify-content: center; align-items: center; padding: 16px 0; }
        .sp-radar-mock { position: relative; width: 170px; height: 170px; display: flex; justify-content: center; align-items: center; }
        .sp-radar-poly { position: absolute; border: 1px solid #E2E8F0; transform: rotate(45deg); }
        .sp-poly-lg { width: 170px; height: 170px; }
        .sp-poly-md { width: 110px; height: 110px; }
        .sp-poly-sm { width: 55px; height: 55px; }
        .sp-radar-fill { position: absolute; width: 130px; height: 120px; background: rgba(13, 148, 136, 0.3); border: 2px solid #0D9488; clip-path: polygon(50% 0%, 100% 38%, 82% 100%, 18% 100%, 0% 38%); }
        .sp-radar-label { position: absolute; font-size: 10px; color: #64748B; font-weight: 700; letter-spacing: 0.5px; }
        .label-top { top: -20px; left: 50%; transform: translateX(-50%); }
        .label-bottom { bottom: -20px; left: 50%; transform: translateX(-50%); }
        .label-left { left: -30px; top: 50%; transform: translateY(-50%); }
        .label-right { right: -35px; top: 50%; transform: translateY(-50%); }

        /* Badge History */
        .sp-badge-list { display: flex; flex-direction: column; gap: 16px; margin-top: 4px; }
        .sp-badge-item { display: flex; align-items: center; gap: 14px; }
        .sp-badge-icon { width: 42px; height: 42px; border-radius: 50%; flex-shrink: 0; box-shadow: 0 2px 8px rgba(0,0,0,0.06); }
        .sp-badge-info { display: flex; flex-direction: column; }
        .sp-badge-name { font-size: 14px; font-weight: 800; color: #0F172A; }
        .sp-badge-date { font-size: 12px; color: #64748B; margin-top: 2px; }

        /* Video Grid */
        .sp-video-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
        .sp-video-card { height: 165px; border-radius: 14px; background-size: cover; background-position: center; position: relative; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
        .sp-video-overlay {
          position: absolute; top: 0; left: 0; right: 0; bottom: 0;
          background: rgba(0, 0, 0, 0.2); display: flex; justify-content: center; align-items: center;
        }
        .sp-video-status { position: absolute; top: 10px; left: 10px; padding: 4px 8px; border-radius: 5px; font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; }
        .status-teal { background: rgba(13, 148, 136, 0.95); color: #FFF; }
        .status-orange { background: rgba(245, 158, 11, 0.95); color: #FFF; }
        .sp-play-btn { width: 44px; height: 44px; border-radius: 50%; border: 2px solid #FFF; display: flex; align-items: center; justify-content: center; color: #FFF; background: rgba(255,255,255,0.2); backdrop-filter: blur(4px); cursor: pointer; transition: all 0.2s; }
        .sp-play-btn:hover { background: rgba(255,255,255,0.45); transform: scale(1.08); }

        /* Modal styling */
        .sp-modal-overlay {
          position: fixed; top: 0; left: 0; right: 0; bottom: 0;
          background: rgba(5, 11, 26, 0.5); display: flex; justify-content: center;
          align-items: center; z-index: 1000; backdrop-filter: blur(4px);
        }
        .sp-modal {
          width: 100%; max-width: 540px; border-radius: 20px;
          border: 1px solid rgba(255, 255, 255, 0.1); display: flex; flex-direction: column;
          background: #FFFFFF; box-shadow: 0px 20px 40px rgba(0, 0, 0, 0.2); color: #0F172A;
          overflow: hidden;
        }
        .sp-modal-header {
          padding: 20px 24px; border-bottom: 1px solid #E2E8F0;
          display: flex; justify-content: space-between; align-items: center;
        }
        .sp-modal-header h3 { font-family: 'Outfit', sans-serif; font-size: 20px; font-weight: 700; margin: 0; }
        .sp-modal-close { background: none; border: none; font-size: 24px; cursor: pointer; color: #64748B; }
        .sp-modal-body { padding: 24px; display: flex; flex-direction: column; gap: 16px; max-height: 70vh; overflow-y: auto; }
        .sp-form-field { display: flex; flex-direction: column; gap: 8px; }
        .sp-form-field label { font-size: 13px; font-weight: 600; color: #475569; }
        .sp-form-field input,
        .sp-form-field select,
        .sp-form-field textarea {
          padding: 12px; border: 1.5px solid #CBD5E1; border-radius: 10px;
          font-size: 14px; outline: none; transition: border-color 0.2s;
          font-family: inherit;
        }
        .sp-form-field input:focus,
        .sp-form-field select:focus,
        .sp-form-field textarea:focus { border-color: #0D9488; }
        .sp-form-row { display: flex; gap: 16px; }
        .sp-form-row .sp-form-field { flex: 1; }
        .sp-modal-footer {
          padding: 16px 24px; border-top: 1px solid #E2E8F0;
          display: flex; justify-content: flex-end; gap: 12px;
        }

        .sp-next-session-box-empty {
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 16px;
          padding: 12px 20px;
          display: flex;
          flex-direction: column;
          gap: 2px;
          text-align: center;
          align-items: center;
          box-sizing: border-box;
          width: 100%;
        }
        .sp-ns-empty-label {
          font-size: 10px;
          font-weight: 800;
          color: #64748B;
          letter-spacing: 0.7px;
        }
        .sp-ns-empty-title {
          font-family: 'Outfit', sans-serif;
          font-size: 15px;
          font-weight: 700;
          color: #0F172A;
          margin: 1px 0;
        }
        .sp-ns-empty-sub {
          font-size: 11.5px;
          color: #94A3B8;
        }

        @media (max-width: 900px) {
          .sp-main { padding: 20px 16px !important; gap: 20px !important; }
          .sp-content { flex-direction: column !important; gap: 20px !important; }
          .sp-col-left, .sp-col-right { width: 100% !important; min-width: 0 !important; }
          .sp-row-top { flex-direction: column !important; }
        }

        @media (max-width: 768px) {
          .sp-page {
            width: 100% !important;
            max-width: 100% !important;
            flex-direction: column !important;
            overflow-x: hidden !important;
            box-sizing: border-box !important;
          }
          .sp-main {
            padding: 10px 10px 70px 10px !important;
            margin-top: 64px !important;
            gap: 10px !important;
            width: 100% !important;
            max-width: 100% !important;
            overflow-x: hidden !important;
            box-sizing: border-box !important;
          }
          .sp-content {
            flex-direction: column !important;
            gap: 10px !important;
            width: 100% !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
          }
          .sp-col-left, .sp-col-right {
            width: 100% !important;
            min-width: 0 !important;
            max-width: 100% !important;
            gap: 10px !important;
            box-sizing: border-box !important;
          }
          .sp-row-top {
            flex-direction: column !important;
            gap: 10px !important;
          }

          /* Compact Hero Section */
          .sp-hero {
            flex-direction: column !important;
            align-items: stretch !important;
            text-align: left !important;
            padding: 14px 14px !important;
            border-radius: 14px !important;
            gap: 10px !important;
            box-sizing: border-box !important;
            width: 100% !important;
            max-width: 100% !important;
          }
          .sp-hero-left {
            display: grid !important;
            grid-template-columns: 46px 1fr !important;
            column-gap: 12px !important;
            row-gap: 4px !important;
            align-items: center !important;
            width: 100% !important;
            text-align: left !important;
          }
          .sp-avatar-wrapper {
            grid-column: 1 !important;
            grid-row: 1 / span 2 !important;
            width: 46px !important;
            height: 46px !important;
            border-radius: 23px !important;
            flex-shrink: 0 !important;
            margin-top: 0 !important;
          }
          .sp-avatar-fallback {
            font-size: 18px !important;
          }
          .sp-hero-info,
          .sp-hero-meta {
            display: contents !important;
          }
          .sp-name-row {
            grid-column: 2 !important;
            grid-row: 1 !important;
            justify-content: flex-start !important;
            flex-wrap: wrap !important;
            width: 100% !important;
          }
          .sp-name {
            font-size: 17px !important;
            font-weight: 800 !important;
            line-height: 1.2 !important;
            margin: 0 !important;
            text-align: left !important;
            word-break: break-word !important;
          }
          .sp-hero-badges-row {
            grid-column: 2 !important;
            grid-row: 2 !important;
            justify-content: flex-start !important;
            gap: 4px !important;
            width: 100% !important;
          }
          .sp-hero-badges-row > span {
            font-size: 9.5px !important;
            padding: 2px 7px !important;
            line-height: 1.3 !important;
          }
          .sp-hero-meta span {
            font-size: 9.5px !important;
          }
          .sp-level-badge {
            font-size: 9px !important;
            padding: 2px 6px !important;
            border-radius: 4px !important;
          }
          .sp-badge-dot-label {
            font-size: 10px !important;
            gap: 4px !important;
            padding: 2px 6px !important;
          }
          .sp-color-dot {
            width: 7px !important;
            height: 7px !important;
          }
          .sp-hero-coach-actions {
            grid-column: 1 / -1 !important;
            grid-row: 3 !important;
            width: 100% !important;
            display: flex !important;
            align-items: center !important;
            justify-content: flex-start !important;
            flex-wrap: wrap !important;
            gap: 6px !important;
            margin-top: 6px !important;
            padding-top: 8px !important;
            border-top: 1px solid #F1F5F9 !important;
          }
          .sp-coach-pill {
            font-size: 11px !important;
            padding: 4px 10px !important;
            gap: 5px !important;
            max-width: 100% !important;
          }
          .sp-password-btn {
            font-size: 11px !important;
            padding: 4px 10px !important;
            white-space: nowrap !important;
          }
          .sp-hero-right {
            width: 100% !important;
            margin-top: 0 !important;
          }
          .sp-next-session-box {
            width: 100% !important;
            min-width: unset !important;
            box-sizing: border-box !important;
            padding: 10px 12px !important;
            border-radius: 10px !important;
            gap: 3px !important;
            text-align: left !important;
            align-items: flex-start !important;
          }
          .sp-ns-box-label {
            font-size: 9px !important;
            letter-spacing: 0.5px !important;
          }
          .sp-ns-box-time {
            font-size: 13px !important;
            font-weight: 800 !important;
            line-height: 1.25 !important;
            margin: 0 !important;
          }
          .sp-ns-box-sub {
            font-size: 10.5px !important;
            line-height: 1.2 !important;
          }
          .sp-next-session-box-empty {
            width: 100% !important;
            min-width: unset !important;
            box-sizing: border-box !important;
            padding: 8px 12px !important;
            border-radius: 10px !important;
            gap: 2px !important;
            text-align: center !important;
            align-items: center !important;
          }
          .sp-ns-empty-label {
            font-size: 8.5px !important;
          }
          .sp-ns-empty-title {
            font-size: 12px !important;
          }
          .sp-ns-empty-sub {
            font-size: 10.5px !important;
          }

          /* Compact Cards */
          .sp-card {
            padding: 12px 12px !important;
            border-radius: 12px !important;
            gap: 10px !important;
            width: 100% !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
          }
          .sp-card-title {
            font-size: 14.5px !important;
            font-weight: 800 !important;
            margin: 0 !important;
          }
          .sp-detail-row {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 2px !important;
            padding: 4px 0 !important;
            font-size: 12px !important;
          }
          .sp-detail-label {
            font-size: 10px !important;
            text-transform: uppercase !important;
            letter-spacing: 0.3px !important;
            color: #64748B !important;
            font-weight: 700 !important;
          }
          .sp-detail-value {
            font-size: 12px !important;
            font-weight: 700 !important;
            color: #0F172A !important;
            word-break: break-word !important;
          }
          .sp-video-grid {
            grid-template-columns: 1fr !important;
            gap: 10px !important;
          }
          .sp-video-card {
            height: 130px !important;
          }
          .sp-guest-grid {
            grid-template-columns: 1fr !important;
            gap: 8px !important;
          }
          .sp-guest-arrow {
            display: none !important;
          }
          .sp-guest-card {
            padding: 10px 10px !important;
            gap: 8px 10px !important;
            border-radius: 10px !important;
            width: 100% !important;
          }
          .sp-guest-avatar {
            width: 34px !important;
            height: 34px !important;
            font-size: 13px !important;
          }
          .sp-guest-meta {
            font-size: 11px !important;
            gap: 4px 8px !important;
          }
          .sp-guest-meta span {
            word-break: break-word !important;
            max-width: 100% !important;
          }
          .sp-guest-swap-btn {
            width: 100% !important;
            justify-content: center !important;
            padding: 6px 10px !important;
            font-size: 11.5px !important;
            margin-top: 2px !important;
          }
          .sp-radar-container {
            overflow-x: auto !important;
            padding: 8px 0 !important;
          }
          .sp-radar-mock {
            transform: scale(0.85) !important;
          }
          .sp-empty-box {
            padding: 10px 10px !important;
            border-radius: 8px !important;
          }
          .sp-empty-box > div:first-child, .sp-empty-box > span:first-child {
            font-size: 16px !important;
            margin-bottom: 2px !important;
          }
          .sp-empty-box div, .sp-empty-box span {
            font-size: 11.5px !important;
          }
          .sp-modal {
            width: calc(100% - 24px) !important;
            margin: 12px !important;
            max-height: 90vh !important;
            border-radius: 14px !important;
          }
          .sp-modal-body {
            padding: 14px !important;
          }
          .sp-form-row {
            flex-direction: column !important;
            gap: 8px !important;
          }
        }
      `}</style>

      {/* ── Primary Athlete Swap Confirmation Modal ── */}
      {swapModalGuest && (
        <div
          id="swap-primary-modal-overlay"
          onClick={(e) => { if (e.target === e.currentTarget) setSwapModalGuest(null); }}
          style={{
            position: 'fixed', inset: 0, zIndex: 9999,
            background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            id="swap-primary-modal"
            style={{
              background: '#FFFFFF', borderRadius: '18px', padding: '32px 28px',
              maxWidth: '440px', width: '100%',
              boxShadow: '0 24px 60px rgba(124,58,237,0.18), 0 4px 20px rgba(0,0,0,0.12)',
              border: '1.5px solid #EDE9FE',
              animation: 'sp-fade-in 0.22s ease',
            }}
          >
            {/* Icon + Title */}
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <div style={{
                width: '56px', height: '56px', borderRadius: '50%',
                background: 'linear-gradient(135deg, #7C3AED, #A78BFA)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '26px', margin: '0 auto 14px',
                boxShadow: '0 4px 16px rgba(124,58,237,0.3)',
              }}>
                ⇄
              </div>
              <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>
                Swap Primary Athlete
              </h2>
              <p style={{ margin: '6px 0 0', fontSize: '13.5px', color: '#64748B', lineHeight: 1.5 }}>
                This will change who is registered as the primary student.
              </p>
            </div>

            {/* Swap preview */}
            <div style={{
              background: '#F8FAFC', borderRadius: '12px', padding: '16px',
              border: '1px solid #E2E8F0', marginBottom: '22px',
            }}>
              {/* Guest → Primary */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                <div style={{
                  width: '38px', height: '38px', borderRadius: '50%', flexShrink: 0,
                  background: 'linear-gradient(135deg, #7C3AED, #A78BFA)',
                  color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 800, fontSize: '15px',
                }}>
                  {(swapModalGuest.name || 'G').charAt(0).toUpperCase()}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: '#0F172A' }}>
                    {swapModalGuest.name || 'Guest'}
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#7C3AED', fontWeight: 700 }}>
                    → Becomes Primary Athlete
                  </div>
                </div>
              </div>

              <div style={{ borderTop: '1px dashed #E2E8F0', margin: '0 0 12px' }} />

              {/* Current Primary → Guest */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '38px', height: '38px', borderRadius: '50%', flexShrink: 0,
                  background: 'linear-gradient(135deg, #0EA5E9, #2563EB)',
                  color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 800, fontSize: '15px',
                }}>
                  {(student.name || 'S').charAt(0).toUpperCase()}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: '#0F172A' }}>
                    {student.name}
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#64748B', fontWeight: 700 }}>
                    → Moves to Guest list
                  </div>
                </div>
              </div>
            </div>

            {/* Action buttons */}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                id="swap-primary-cancel-btn"
                onClick={() => setSwapModalGuest(null)}
                disabled={swappingPrimary}
                style={{
                  flex: 1, padding: '11px 0', borderRadius: '10px',
                  border: '1.5px solid #E2E8F0', background: '#F8FAFC',
                  color: '#475569', fontWeight: 700, fontSize: '14px',
                  cursor: 'pointer', transition: 'background 0.15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = '#E2E8F0'; }}
                onMouseLeave={e => { e.currentTarget.style.background = '#F8FAFC'; }}
              >
                Cancel
              </button>
              <button
                id="swap-primary-confirm-btn"
                onClick={handleSwapPrimary}
                disabled={swappingPrimary}
                style={{
                  flex: 1, padding: '11px 0', borderRadius: '10px',
                  border: 'none', background: 'linear-gradient(135deg, #7C3AED, #A78BFA)',
                  color: '#FFF', fontWeight: 800, fontSize: '14px',
                  cursor: swappingPrimary ? 'not-allowed' : 'pointer',
                  opacity: swappingPrimary ? 0.7 : 1,
                  transition: 'opacity 0.15s, transform 0.15s',
                  boxShadow: '0 4px 14px rgba(124,58,237,0.35)',
                }}
                onMouseEnter={e => { if (!swappingPrimary) e.currentTarget.style.transform = 'translateY(-1px)'; }}
                onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; }}
              >
                {swappingPrimary ? 'Swapping…' : '⇄ Confirm Swap'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentProfile;
