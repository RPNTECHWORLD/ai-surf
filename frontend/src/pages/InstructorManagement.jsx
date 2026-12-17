import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';

const API = import.meta.env.VITE_API_URL || '';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Checks whether a leave record overlaps with a given year and month (month is 0-indexed)
const isLeaveInMonth = (leave, year, month) => {
  const targetYearMonth = `${year}-${String(month + 1).padStart(2, '0')}`;
  const start = leave.start_date || (leave.created_at ? leave.created_at.split(' ')[0] : '');
  const end = leave.end_date || start;

  if (!start && !end) return false;

  const startYM = start.slice(0, 7);
  const endYM = end.slice(0, 7);

  if (startYM === targetYearMonth || endYM === targetYearMonth) return true;

  try {
    const sDate = new Date(start);
    const eDate = new Date(end);
    const mStart = new Date(year, month, 1);
    const mEnd = new Date(year, month + 1, 0);
    return sDate <= mEnd && eDate >= mStart;
  } catch (e) {
    return false;
  }
};

// Checks if a date string 'YYYY-MM-DD' falls within a leave range
const isDateInLeaveRange = (dateStr, leave) => {
  const start = leave.start_date || (leave.created_at ? leave.created_at.split(' ')[0] : '');
  const end = leave.end_date || start;
  if (!start) return false;
  return dateStr >= start && dateStr <= end;
};

const getIsoDate = (daysOffset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().split('T')[0];
};

const fitnessColors = { Elite: '#FF9800', Advanced: '#7C3AED', Intermediate: '#F59E0B', Beginner: '#6B7280' };

const getCoverImage = (name) => {
  const lowercase = name?.toLowerCase() || '';
  if (lowercase.includes('kai')) return 'https://images.unsplash.com/photo-1502680390469-be75c86b636f?auto=format&fit=crop&w=400&q=80'; // Surfer walking
  if (lowercase.includes('bethany')) return 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=400&q=80'; // Beach board
  if (lowercase.includes('carissa')) return 'https://images.unsplash.com/photo-1470246973918-29a93221c455?auto=format&fit=crop&w=400&q=80'; // Beach wave
  if (lowercase.includes('john') || lowercase.includes('kolohe') || lowercase.includes('florence')) return 'https://images.unsplash.com/photo-1519046904884-53103b34b206?auto=format&fit=crop&w=400&q=80'; // Palm beach
  return 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=400&q=80';
};

const formatExperience = (exp) => {
  if (!exp && exp !== 0) return '2 Years';
  const str = String(exp).trim();
  if (/^\d+$/.test(str)) return `${str} Years`;
  return str;
};

const formatCoachPhone = (phone) => {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  return String(phone).startsWith('+') ? String(phone) : `+91 ${String(phone)}`;
};

const calculateAge = (dobString) => {

  if (!dobString) return '';
  try {
    const birthDate = new Date(dobString);
    if (isNaN(birthDate.getTime())) {
      const parts = String(dobString).split(/[-/]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
          if (!isNaN(d.getTime())) return Math.floor((new Date() - d) / (365.25 * 24 * 60 * 60 * 1000));
        } else if (parts[2].length === 4) {
          const d = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
          if (!isNaN(d.getTime())) return Math.floor((new Date() - d) / (365.25 * 24 * 60 * 60 * 1000));
        }
      }
      return '';
    }
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age >= 0 && age < 120 ? age : '';
  } catch (e) {
    return '';
  }
};

const InstructorManagement = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [instructors, setInstructors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (location.state?.openAddModal || params.get('action') === 'add' || params.get('add') === 'true') {
      setSelected(null);
      setPhotoPreview('');
      setShowAddModal(true);
      if (window.history.replaceState) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, [location]);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);
  const addFormRef = useRef(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoPreview, setPhotoPreview] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [schoolsList, setSchoolsList] = useState([]);
  const [schoolsData, setSchoolsData] = useState([]);
  const [copiedInviteId, setCopiedInviteId] = useState(null);
  const [inviteModalData, setInviteModalData] = useState(null);
  const [inviteLinkCopied, setInviteLinkCopied] = useState(false);
  const [headerInviteCopied, setHeaderInviteCopied] = useState(false);
  const [customLangInput, setCustomLangInput] = useState('');

  // Coach Password Management State
  const [passwordModalCoach, setPasswordModalCoach] = useState(null);
  const [coachEmailInput, setCoachEmailInput] = useState('');
  const [coachNewPass, setCoachNewPass] = useState('');
  const [coachPassLoading, setCoachPassLoading] = useState(false);
  const [coachPassSuccess, setCoachPassSuccess] = useState('');
  const [coachPassError, setCoachPassError] = useState('');
  const [showPassCardMap, setShowPassCardMap] = useState({});
  const [copiedCoachPassId, setCopiedCoachPassId] = useState(null);
  const [showFormPass, setShowFormPass] = useState(false);
  const [showModalPass, setShowModalPass] = useState(false);

  // Status Toggle (Active / Inactive) State
  const [togglingStatusId, setTogglingStatusId] = useState(null);
  const [togglingHeadCoachId, setTogglingHeadCoachId] = useState(null);
  const [statusToast, setStatusToast] = useState({ show: false, text: '', isSuccess: true });

  // Auto-dismiss status notification toast after 4s
  useEffect(() => {
    if (statusToast.show) {
      const timer = setTimeout(() => {
        setStatusToast(prev => ({ ...prev, show: false }));
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [statusToast.show, statusToast.text]);

  // 3-dot Menu State
  const [activeMenuId, setActiveMenuId] = useState(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (!e.target.closest('.im-menu-container')) {
        setActiveMenuId(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setActiveMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Leave Requests State for School Admin
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leaveRequests, setLeaveRequests] = useState([]);

  // Session Record State (Coach session counts & full history)
  const [showSessionRecordModal, setShowSessionRecordModal] = useState(false);
  const [sessionRecordLoading, setSessionRecordLoading] = useState(false);
  const [sessionRecordSearch, setSessionRecordSearch] = useState('');
  const [sessionRecordStatusFilter, setSessionRecordStatusFilter] = useState('All');
  const [selectedSessionCoachId, setSelectedSessionCoachId] = useState('all');
  const [sessionRecordDatePreset, setSessionRecordDatePreset] = useState('all'); // 'all' | 'today' | '7days' | 'month' | 'custom'
  const [sessionRecordFromDate, setSessionRecordFromDate] = useState('');
  const [sessionRecordToDate, setSessionRecordToDate] = useState('');

  const fetchSessionRecords = () => {
    if (!isSuperAdmin && !currentSchool) {
      setAllSessions([]);
      setSessionRecordLoading(false);
      return;
    }
    setSessionRecordLoading(true);
    const url = (!isSuperAdmin && currentSchool)
      ? `${API}/api/sessions?school=${encodeURIComponent(currentSchool)}`
      : `${API}/api/sessions`;
    fetch(url)
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data)) {
          setAllSessions(data);
        }
      })
      .catch(err => console.error('Error fetching session records:', err))
      .finally(() => setSessionRecordLoading(false));
  };

  // Date Range Filter State
  const [dateRange, setDateRange] = useState(() => ({
    startDate: getIsoDate(0),
    endDate: getIsoDate(0),
    preset: 'today'
  }));
  const [leaveLoading, setLeaveLoading] = useState(false);
  const [leaveFilterStatus, setLeaveFilterStatus] = useState('All'); // 'All' | 'Pending' | 'Approved' | 'Rejected'
  const [leaveSearch, setLeaveSearch] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [changeApprovalLeave, setChangeApprovalLeave] = useState(null);
  const [filterPendingOnly, setFilterPendingOnly] = useState(false);
  const [showCoachJoinRequestsModal, setShowCoachJoinRequestsModal] = useState(false);
  const [coachPendingSearch, setCoachPendingSearch] = useState('');
  const [coachReqRefreshKey, setCoachReqRefreshKey] = useState(0);
  const [coachActionLoadingId, setCoachActionLoadingId] = useState(null);
  const [leaveMonthDate, setLeaveMonthDate] = useState(() => new Date()); // Default to current month
  const [leaveViewMode, setLeaveViewMode] = useState('list'); // 'list' (default) | 'calendar'
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(null);

  const fetchLeaveRequests = () => {
    if (!isSuperAdmin && !currentSchool) {
      setLeaveRequests([]);
      setLeaveLoading(false);
      return;
    }
    setLeaveLoading(true);
    const url = (!isSuperAdmin && currentSchool)
      ? `${API}/api/leave-requests?school=${encodeURIComponent(currentSchool)}`
      : `${API}/api/leave-requests`;

    fetch(url)
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data)) {
          setLeaveRequests(data);
        }
      })
      .catch(err => console.error('Error fetching leave requests:', err))
      .finally(() => setLeaveLoading(false));
  };

  const handleUpdateLeaveStatus = async (leaveId, status, adminNotes = '') => {
    if (isViewAdmin) {
      alert('Leave status actions are restricted for View Admin (Read-Only Mode)');
      return;
    }
    setActionLoadingId(leaveId);
    try {
      const res = await fetch(`${API}/api/leave-requests/${leaveId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          status: status,
          admin_notes: adminNotes
        })
      });
      if (res.ok) {
        const updated = await res.json();
        setLeaveRequests(prev => prev.map(l => l.id === leaveId ? updated : l));
        fetchInstructors();
      }
    } catch (err) {
      console.error('Error updating leave status:', err);
    } finally {
      setActionLoadingId(null);
    }
  };

  // In-App Confirmation Dialog State (Replaces native browser window.confirm)
  const [confirmDialog, setConfirmDialog] = useState({
    isOpen: false,
    title: 'Confirm Action',
    message: '',
    confirmText: 'Delete',
    cancelText: 'Cancel',
    isDanger: true,
    onConfirm: null
  });

  const showConfirm = (title, message, onConfirm, confirmText = 'Delete', isDanger = true) => {
    setConfirmDialog({
      isOpen: true,
      title,
      message,
      confirmText,
      cancelText: 'Cancel',
      isDanger,
      onConfirm
    });
  };

  const closeConfirm = () => {
    setConfirmDialog(prev => ({ ...prev, isOpen: false, onConfirm: null }));
  };

  const currentUser = (() => {
    try {
      const saved = sessionStorage.getItem('user') || localStorage.getItem('user');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  })();
  const userRole = (currentUser?.role || '').toLowerCase().trim();
  const isViewAdmin = userRole === 'guest_admin' && (currentUser?.guest_role === 'view_admin' || currentUser?.is_view_admin);
  const isCoach = userRole === 'coach' || userRole === 'instructor';
  const isAdminOrSchoolAdmin = !isViewAdmin && (currentUser?.role === 'superadmin' || userRole === 'admin' || userRole === 'guest_admin' || userRole === 'school' || userRole === 'school_admin' || userRole === 'schooladmin' || currentUser?.is_head_coach);
  const canDeleteInstructor = !isViewAdmin && isAdminOrSchoolAdmin && (!isCoach || currentUser?.is_head_coach);


  const getActiveSchoolName = () => {
    try {
      const activeSchool = sessionStorage.getItem('activeSchool') || localStorage.getItem('activeSchool');
      if (activeSchool) {
        const parsed = JSON.parse(activeSchool);
        if (parsed.name) {
          const s = typeof parsed.name === 'string' ? parsed.name : parsed.name?.name;
          if (s && s.toLowerCase() !== 'school admin') return s;
        }
      }
      const user = sessionStorage.getItem('user') || localStorage.getItem('user');
      if (user) {
        const parsed = JSON.parse(user);
        if (parsed.school_name) {
          const s = typeof parsed.school_name === 'string' ? parsed.school_name : parsed.school_name?.name;
          if (s && s.toLowerCase() !== 'school admin') return s;
        }
        if (parsed.school) {
          const s = typeof parsed.school === 'string' ? parsed.school : parsed.school?.name;
          if (s && s.toLowerCase() !== 'school admin') return s;
        }
        if (parsed.school_details?.name && parsed.school_details.name.toLowerCase() !== 'school admin') {
          return parsed.school_details.name;
        }
      }
    } catch (e) { }
    return '';
  };

  const currentSchool = getActiveSchoolName();
  const isSuperAdmin = currentUser?.role === 'superadmin' || currentSchool.toLowerCase() === 'super admin';

  const [form, setForm] = useState({
    name: '', email: '', phone: '', password: '', dob: '', age: '', gender: 'Male', fitness_level: 'Elite',
    experience: '', certifications: '', languages: '', biography: '', image: '',
    school: currentSchool, location: ''
  });

  const getSchoolLocation = (schoolName) => {
    if (!schoolName || schoolName === 'Individual / Freelance Coach') return '';
    const cleanName = schoolName.toLowerCase().trim();
    const found = schoolsData.find(s => (s.name || '').toLowerCase().trim() === cleanName);
    if (found) {
      const city = (found.city || '').trim();
      const country = (found.country || '').trim();
      if (!city && !country) return '';
      if (!country) return city;
      if (!city) return country;
      if (city.toLowerCase().includes(country.toLowerCase())) return city;
      return `${city}, ${country}`;
    }
    return '';
  };

  const effectiveCoachSchool = (!isSuperAdmin && currentSchool) ? currentSchool : (form.school || 'Individual / Freelance Coach');
  const isCoachSchoolAffiliated = Boolean(effectiveCoachSchool) && effectiveCoachSchool !== 'Individual / Freelance Coach';

  const handleCopyGeneralCoachInvite = () => {
    if (isViewAdmin) return;
    const baseUrl = window.location.origin;
    const schoolName = schoolsList[0] || getActiveSchoolName() || '';
    const inviteUrl = `${baseUrl}/coach-portal`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(inviteUrl);
    }
    setHeaderInviteCopied(true);
    setTimeout(() => setHeaderInviteCopied(false), 3000);
    setInviteModalData({
      name: `Coach / Instructor`,
      school: schoolName,
      link: inviteUrl,
      isGeneral: true
    });
  };

  const handleGenerateCoachInvite = (instructor) => {
    if (isViewAdmin) return;
    const baseUrl = window.location.origin;
    const schoolName = instructor.school || schoolsList[0] || getActiveSchoolName() || '';
    const inviteUrl = `${baseUrl}/coach-portal?code=${instructor.unique_code || instructor.id}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(inviteUrl);
    }
    setCopiedInviteId(instructor.id);
    setTimeout(() => setCopiedInviteId(null), 3000);
    setInviteModalData({
      id: instructor.id,
      name: instructor.name,
      school: schoolName,
      link: inviteUrl,
      phone: instructor.phone || instructor.whatsapp_number || ''
    });
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const previewUrl = URL.createObjectURL(file);
    setPhotoPreview(previewUrl);
    setUploadingPhoto(true);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch(`${API}/api/upload-image`, {
        method: 'POST',
        body: formData
      });
      if (res.ok) {
        const data = await res.json();
        const uploadedUrl = data.image_url || data.url;
        if (uploadedUrl) {
          setForm(prev => ({ ...prev, image: uploadedUrl }));
        }
      }
    } catch (err) {
      console.error('Photo upload error:', err);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const [allStudents, setAllStudents] = useState([]);
  const [allSessions, setAllSessions] = useState([]);

  // Group raw student-session rows into unique sessions (matching Sessions.jsx buildSessionGrouping)
  const groupedSessionRecords = useMemo(() => {
    const buckets = new Map();
    (allSessions || []).forEach(rawSession => {
      if (!rawSession) return;
      let explicitGrp = (rawSession.group_name && rawSession.group_name.trim() !== '') ? rawSession.group_name.trim() : null;
      if (!explicitGrp && rawSession.notes) {
        const notesStr = rawSession.notes.trim();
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

      const datePart = (rawSession.date || '').trim();
      const timePart = (rawSession.time || '').trim();
      const instPart = (rawSession.instructor || '').trim();
      const isSlotConfirmed = explicitGrp === 'Slot Confirmed' || (rawSession.notes && rawSession.notes.includes('Slot Confirmed'));

      let key;
      let groupTitle = '';
      if (explicitGrp && !isSlotConfirmed) {
        key = `EXPLICIT__${explicitGrp}__${datePart}__${timePart}`;
        groupTitle = explicitGrp;
      } else if (isSlotConfirmed) {
        key = `SLOT_CONFIRMED__${datePart}__${timePart}`;
        groupTitle = `${timePart || 'Session'} Slot Pool`;
      } else {
        key = `AUTO__${datePart}__${timePart}__${instPart}`;
        groupTitle = rawSession.group_name || '';
      }

      if (!buckets.has(key)) {
        buckets.set(key, {
          id: rawSession.id || key,
          key,
          date: rawSession.date,
          time: rawSession.time,
          duration_mins: rawSession.duration_mins,
          location: rawSession.location,
          level: rawSession.level,
          type: rawSession.type,
          group_name: groupTitle,
          isSlotConfirmed,
          rawSessions: []
        });
      }
      buckets.get(key).rawSessions.push(rawSession);
    });

    const result = [];
    buckets.forEach(bucket => {
      const allCoachNames = [];
      const allCoachIds = [];
      const studentNames = [];
      let hasCompleted = false;
      let hasScheduled = false;
      let hasPresent = false;
      let hasAbsent = false;

      bucket.rawSessions.forEach(s => {
        if (!bucket.isSlotConfirmed) {
          if (s.notes && s.notes.includes('Coaches:')) {
            const m = s.notes.match(/Coaches:\s*([^-\n]+)/i);
            if (m && m[1]) {
              const rawStr = m[1].trim();
              if (rawStr && rawStr !== 'Staff') {
                rawStr.split(/[,&]+|\band\b/i).forEach(n => {
                  const t = n.trim();
                  if (t && !allCoachNames.includes(t)) allCoachNames.push(t);
                });
              }
            }
          }
          if (s.instructor) {
            s.instructor.split(/[,&]+|\band\b/i).forEach(n => {
              const t = n.trim();
              if (t && !allCoachNames.includes(t)) allCoachNames.push(t);
            });
          } else if (s.instructor_name && !allCoachNames.includes(s.instructor_name.trim())) {
            allCoachNames.push(s.instructor_name.trim());
          }
          if (Array.isArray(s.instructor_ids)) {
            s.instructor_ids.forEach(idVal => {
              const num = Number(idVal);
              if (!isNaN(num) && num > 0 && !allCoachIds.includes(num)) allCoachIds.push(num);
            });
          } else if (s.instructor_id) {
            const num = Number(s.instructor_id);
            if (!isNaN(num) && num > 0 && !allCoachIds.includes(num)) allCoachIds.push(num);
          }
        }
      });

      const parseSessDate = (dateStr) => {
        if (!dateStr) return null;
        const str = String(dateStr).trim();
        if (!str) return null;
        const ymd = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
        if (ymd) return new Date(parseInt(ymd[1], 10), parseInt(ymd[2], 10) - 1, parseInt(ymd[3], 10));
        const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
        if (dmy) return new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10));
        const parsed = new Date(str);
        return !isNaN(parsed.getTime()) ? new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()) : null;
      };

      const parseTimeMins = (tStr) => {
        if (!tStr) return null;
        const m = String(tStr).trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
        if (!m) return null;
        let h = parseInt(m[1], 10);
        const mins = parseInt(m[2], 10);
        const ap = m[3] ? m[3].toUpperCase() : null;
        if (ap === 'PM' && h < 12) h += 12;
        if (ap === 'AM' && h === 12) h = 0;
        return h * 60 + mins;
      };

      const nowObj = new Date();
      const todayMidnight = new Date(nowObj.getFullYear(), nowObj.getMonth(), nowObj.getDate());
      const nowMinutes = nowObj.getHours() * 60 + nowObj.getMinutes();

      const resolveRowStatus = (s) => {
        const lower = String(s.status || '').trim().toLowerCase();
        if (lower === 'completed') return 'Completed';
        if (lower === 'cancelled') return 'Cancelled';
        if (lower === 'pending for review' || lower === 'pending review' || lower === 'pending_review') {
          return 'Pending for Review';
        }
        const sessDate = parseSessDate(s.date);
        if (sessDate) {
          if (sessDate < todayMidnight) return 'Pending for Review';
          if (sessDate > todayMidnight) return 'Upcoming';
          if (s.time) {
            const parts = String(s.time).split(/\s*(?:[-–—]|to)\s*/i);
            const startM = parseTimeMins(parts[0]);
            if (startM !== null) {
              let endM = parts.length >= 2 ? parseTimeMins(parts[1]) : null;
              if (endM === null || endM <= startM) endM = startM + (Number(s.duration_mins) || 60);
              if (nowMinutes < startM) return 'Upcoming';
              if (nowMinutes >= endM) return 'Pending for Review';
              return 'In Progress';
            }
          }
          return 'In Progress';
        }
        return lower === 'upcoming' ? 'Upcoming' : (s.status || 'Upcoming');
      };

      const rowStatuses = bucket.rawSessions.map(s => {
        const stName = (s.guest_name || s.student_name || s.student || '').trim();
        if (stName && !studentNames.includes(stName)) studentNames.push(stName);

        const att = (s.attendance || '').toLowerCase();
        if (att === 'present') hasPresent = true;
        if (att === 'absent') hasAbsent = true;
        return resolveRowStatus(s);
      });

      let resolvedStatus = 'Upcoming';
      if (rowStatuses.length > 0 && rowStatuses.every(st => st === 'Completed')) {
        resolvedStatus = 'Completed';
      } else if (rowStatuses.length > 0 && rowStatuses.every(st => st === 'Cancelled')) {
        resolvedStatus = 'Cancelled';
      } else if (rowStatuses.some(st => st === 'Pending for Review')) {
        resolvedStatus = 'Pending for Review';
      } else if (rowStatuses.some(st => st === 'In Progress')) {
        resolvedStatus = 'In Progress';
      } else if (rowStatuses.some(st => st === 'Completed')) {
        resolvedStatus = 'Pending for Review';
      }

      result.push({
        ...bucket,
        instructor: bucket.isSlotConfirmed ? 'Assigned at Beach' : (allCoachNames.join(', ') || 'Unassigned'),
        instructors_list: bucket.isSlotConfirmed ? [] : allCoachNames,
        instructor_ids: bucket.isSlotConfirmed ? [] : allCoachIds,
        instructor_id: bucket.isSlotConfirmed ? null : (allCoachIds[0] || bucket.rawSessions[0]?.instructor_id || null),
        students: studentNames,
        student_name: studentNames.join(', '),
        status: resolvedStatus,
        attendance: hasPresent ? 'Present' : (hasAbsent ? 'Absent' : '')
      });
    });

    return result;
  }, [allSessions]);

  const parseLocalDateOnly = (dateStr) => {
    if (!dateStr) return null;
    if (dateStr instanceof Date) {
      return new Date(dateStr.getFullYear(), dateStr.getMonth(), dateStr.getDate());
    }
    const s = String(dateStr).trim();
    if (!s) return null;
    const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (ymd) return new Date(parseInt(ymd[1], 10), parseInt(ymd[2], 10) - 1, parseInt(ymd[3], 10));
    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmy) return new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10));
    const d = new Date(s);
    if (!isNaN(d.getTime())) return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    return null;
  };

  const isDateToday = (dateStr) => {
    const d = parseLocalDateOnly(dateStr);
    if (!d) return false;
    const today = new Date();
    return d.getFullYear() === today.getFullYear() &&
      d.getMonth() === today.getMonth() &&
      d.getDate() === today.getDate();
  };

  const fetchInstructors = () => {
    const url = (!isSuperAdmin && currentSchool)
      ? `${API}/api/instructors?school=${encodeURIComponent(currentSchool)}`
      : (isSuperAdmin ? `${API}/api/instructors` : `${API}/api/instructors?school=none`);

    fetch(url)
      .then(r => {
        if (!r.ok) throw new Error('Failed to fetch');
        return r.json();
      })
      .then(data => {
        if (Array.isArray(data)) {
          setInstructors(data);
        }
      })
      .catch(err => {
        console.error('Error fetching instructors:', err);
      })
      .finally(() => setLoading(false));

    const stUrl = (!isSuperAdmin && currentSchool)
      ? `${API}/api/students?school=${encodeURIComponent(currentSchool)}`
      : (isSuperAdmin ? `${API}/api/students?school=all` : `${API}/api/students?school=none`);
    fetch(stUrl)
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data)) {
          setAllStudents(data);
        }
      })
      .catch(() => { });

    const sessUrl = (!isSuperAdmin && currentSchool)
      ? `${API}/api/sessions?school=${encodeURIComponent(currentSchool)}`
      : (isSuperAdmin ? `${API}/api/sessions` : '');
    if (sessUrl) {
      fetch(sessUrl)
        .then(r => r.json())
        .then(data => {
          if (Array.isArray(data)) {
            setAllSessions(data);
          }
        })
        .catch(() => { });
    }
  };

  useEffect(() => {
    fetchInstructors();
    fetchLeaveRequests();
    fetch(`${API}/api/schools`)
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setSchoolsData(data);
          const names = data.map(s => s.name).filter(Boolean);
          setSchoolsList(prev => Array.from(new Set([...names, ...prev])));
        }
      })
      .catch(() => { });
  }, [currentSchool]);

  const allPendingCoachRequests = useMemo(() => {
    const list = [];
    const seenEmails = new Set();
    const seenIds = new Set();

    const addIfCoachPending = (coachObj) => {
      if (!coachObj) return;
      const email = (coachObj.email || coachObj.student_email || '').toLowerCase().trim();
      const id = coachObj.id || coachObj.instructor_id;
      if (email && seenEmails.has(email)) return;
      if (id && seenIds.has(String(id))) return;

      // School filtering
      if (!isSuperAdmin && currentSchool) {
        const cSchool = (coachObj.school || coachObj.school_name || '').toLowerCase().trim();
        const activeS = currentSchool.toLowerCase().trim();
        if (cSchool && cSchool !== activeS && cSchool !== 'individual / freelance coach') {
          return;
        }
      }

      if (email) seenEmails.add(email);
      if (id) seenIds.add(String(id));

      const certs = Array.isArray(coachObj.certifications)
        ? coachObj.certifications
        : (coachObj.certifications ? String(coachObj.certifications).split(',').map(s => s.trim()).filter(Boolean) : []);

      list.push({
        id: id || `pending-coach-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        name: coachObj.name || coachObj.student_name || (email ? email.split('@')[0] : 'Coach'),
        email: email || '',
        phone: coachObj.phone || coachObj.whatsapp_number || '',
        school: coachObj.school || coachObj.school_name || currentSchool || '',
        experience: coachObj.experience || 'Experienced',
        certifications: certs.length > 0 ? certs : ['ISA Certified'],
        fitness_level: coachObj.fitness_level || 'Elite',
        gender: coachObj.gender || 'Male',
        age: coachObj.age || (coachObj.dob ? calculateAge(coachObj.dob) : ''),
        dob: coachObj.dob || '',
        created_at: coachObj.created_at || coachObj.createdAt || coachObj.start_date || '',
        raw: coachObj
      });
    };

    // 1. From backend instructors list where approval_status === 'pending'
    (instructors || []).forEach(inst => {
      if ((inst.approval_status || '').toLowerCase() === 'pending') {
        addIfCoachPending(inst);
      }
    });

    // 2. From school_join_requests where role is coach/instructor and status pending
    try {
      const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
      reqs.forEach(r => {
        const role = (r.role || '').toLowerCase();
        if (role === 'coach' || role === 'instructor') {
          if (r.status !== 'approved' && r.status !== 'rejected') {
            addIfCoachPending({
              id: r.id,
              name: r.name || r.student_name,
              email: r.email || r.student_email,
              phone: r.phone || r.whatsapp_number,
              school: r.school || r.school_name,
              certifications: r.certifications || (r.level ? [r.level] : []),
              dob: r.dob,
              created_at: r.created_at || r.timestamp || r.date,
              approval_status: 'pending'
            });
          }
        }
      });
    } catch (e) { }

    // 3. From savedAccounts where role is coach/instructor and pending
    try {
      const savedAccs = JSON.parse(localStorage.getItem('savedAccounts') || '[]');
      savedAccs.forEach(u => {
        const role = (u.role || '').toLowerCase();
        if (role === 'coach' || role === 'instructor') {
          if ((u.approval_status || '').toLowerCase() === 'pending') {
            addIfCoachPending(u);
          }
        }
      });
    } catch (e) { }

    return list;
  }, [instructors, coachReqRefreshKey, currentSchool, isSuperAdmin]);

  const pendingCoachesCount = allPendingCoachRequests.length;

  const filteredPendingCoachRequests = useMemo(() => {
    if (!coachPendingSearch || !coachPendingSearch.trim()) return allPendingCoachRequests;
    const q = coachPendingSearch.toLowerCase().trim();
    return allPendingCoachRequests.filter(c => {
      const name = (c.name || '').toLowerCase();
      const email = (c.email || '').toLowerCase();
      const phone = (c.phone || '').toLowerCase();
      const school = (c.school || '').toLowerCase();
      const certs = Array.isArray(c.certifications) ? c.certifications.join(' ').toLowerCase() : '';
      return name.includes(q) || email.includes(q) || phone.includes(q) || school.includes(q) || certs.includes(q);
    });
  }, [allPendingCoachRequests, coachPendingSearch]);

  const pendingCoachIdentifiers = useMemo(() => {
    const ids = new Set();
    const emails = new Set();
    const names = new Set();
    (allPendingCoachRequests || []).forEach(c => {
      if (c.email) emails.add(c.email.toLowerCase().trim());
      if (c.id) ids.add(String(c.id));
      if (c.name) names.add(c.name.toLowerCase().trim());
      if (c.raw?.id) ids.add(String(c.raw.id));
      if (c.raw?.user_id) ids.add(String(c.raw.user_id));
      if (c.raw?.email) emails.add(c.raw.email.toLowerCase().trim());
    });
    return { ids, emails, names };
  }, [allPendingCoachRequests]);

  const filtered = instructors
    .filter(i => {
      // Pending coach registrations are reviewed in the dedicated Join Requests modal and do not clutter active cards
      if ((i.approval_status || '').toLowerCase() === 'pending') {
        return false;
      }
      const iId = i.id ? String(i.id) : '';
      const iUserId = i.user_id ? String(i.user_id) : '';
      const iEmail = (i.email || '').toLowerCase().trim();
      const iName = (i.name || '').toLowerCase().trim();

      if (iId && pendingCoachIdentifiers.ids.has(iId)) return false;
      if (iUserId && pendingCoachIdentifiers.ids.has(iUserId)) return false;
      if (iEmail && pendingCoachIdentifiers.emails.has(iEmail)) return false;
      if (iName && pendingCoachIdentifiers.names.has(iName)) return false;

      if (!isSuperAdmin && currentSchool) {
        const iSchool = (i.school || '').toLowerCase().trim();
        if (iSchool && iSchool !== currentSchool.toLowerCase().trim()) return false;
      }
      return (
        i.name.toLowerCase().includes(search.toLowerCase()) ||
        i.fitness_level.toLowerCase().includes(search.toLowerCase()) ||
        (i.certifications && i.certifications.some(c => c.toLowerCase().includes(search.toLowerCase())))
      );
    })
    .sort((a, b) => {
      // Head Coach ALWAYS appears FIRST in the list!
      const aHead = Boolean(a.is_head_coach);
      const bHead = Boolean(b.is_head_coach);
      if (aHead && !bHead) return -1;
      if (!aHead && bHead) return 1;
      // Pending coaches next so school admin immediately sees requests requiring approval
      const aPending = (a.approval_status || '').toLowerCase() === 'pending';
      const bPending = (b.approval_status || '').toLowerCase() === 'pending';
      if (aPending && !bPending) return -1;
      if (!aPending && bPending) return 1;
      // Secondary sort: active instructors before inactive, then by id
      const aActive = a.is_active !== false;
      const bActive = b.is_active !== false;
      if (aActive && !bActive) return -1;
      if (!aActive && bActive) return 1;
      return (a.id || 0) - (b.id || 0);
    });

  const handlePrevMonth = () => {
    setLeaveMonthDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
    setSelectedCalendarDate(null);
  };

  const handleNextMonth = () => {
    setLeaveMonthDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
    setSelectedCalendarDate(null);
  };

  const handleCurrentMonth = () => {
    setLeaveMonthDate(new Date());
    setSelectedCalendarDate(null);
  };

  const selectedYear = leaveMonthDate.getFullYear();
  const selectedMonth = leaveMonthDate.getMonth();

  const isCurrentMonth = useMemo(() => {
    const now = new Date();
    return now.getFullYear() === selectedYear && now.getMonth() === selectedMonth;
  }, [selectedYear, selectedMonth]);

  // Leaves strictly overlapping with the selected month
  const currentMonthLeaves = useMemo(() => {
    return leaveRequests.filter(l => isLeaveInMonth(l, selectedYear, selectedMonth));
  }, [leaveRequests, selectedYear, selectedMonth]);

  const pendingLeavesCount = useMemo(() => {
    return currentMonthLeaves.filter(l => (l.status || '').toLowerCase() === 'pending').length;
  }, [currentMonthLeaves]);

  const monthApprovedCount = useMemo(() => {
    return currentMonthLeaves.filter(l => (l.status || '').toLowerCase() === 'approved').length;
  }, [currentMonthLeaves]);

  const monthRejectedCount = useMemo(() => {
    return currentMonthLeaves.filter(l => (l.status || '').toLowerCase() === 'rejected').length;
  }, [currentMonthLeaves]);

  const filteredLeaves = useMemo(() => {
    return currentMonthLeaves.filter(l => {
      if (leaveFilterStatus !== 'All' && (l.status || '').toLowerCase() !== leaveFilterStatus.toLowerCase()) {
        return false;
      }
      if (selectedCalendarDate) {
        if (!isDateInLeaveRange(selectedCalendarDate, l)) return false;
      }
      if (leaveSearch) {
        const q = leaveSearch.toLowerCase();
        const name = (l.instructor_name || '').toLowerCase();
        const type = (l.leave_type || '').toLowerCase();
        const reason = (l.reason || '').toLowerCase();
        return name.includes(q) || type.includes(q) || reason.includes(q);
      }
      return true;
    });
  }, [currentMonthLeaves, leaveFilterStatus, selectedCalendarDate, leaveSearch]);

  const calendarCells = useMemo(() => {
    const year = selectedYear;
    const month = selectedMonth;

    const firstDay = new Date(year, month, 1).getDay(); // 0 is Sun
    const startOffset = (firstDay + 6) % 7; // Monday is 0, Sunday is 6
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const cells = [];

    // Leading days from previous month
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevDate = new Date(year, month - 1, d);
      const dateStr = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        dayNum: d,
        dateStr,
        isCurrentMonth: false,
        leaves: leaveRequests.filter(l => isDateInLeaveRange(dateStr, l))
      });
    }

    // Days in current month
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        dayNum: d,
        dateStr,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        leaves: currentMonthLeaves.filter(l => isDateInLeaveRange(dateStr, l))
      });
    }

    // Trailing days
    const remaining = (7 - (cells.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      const nextDate = new Date(year, month + 1, d);
      const dateStr = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        dayNum: d,
        dateStr,
        isCurrentMonth: false,
        leaves: leaveRequests.filter(l => isDateInLeaveRange(dateStr, l))
      });
    }

    return cells;
  }, [selectedYear, selectedMonth, currentMonthLeaves, leaveRequests]);

  const handleSaveCoachPassword = async (e) => {
    e.preventDefault();
    if (!passwordModalCoach) return;
    setCoachPassError('');
    setCoachPassSuccess('');
    if (!coachNewPass || coachNewPass.length < 6) {
      setCoachPassError('Password must be at least 6 characters.');
      return;
    }
    setCoachPassLoading(true);
    try {
      const res = await fetch(`${API}/api/instructors/${passwordModalCoach.id}/set-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          email: coachEmailInput.trim(),
          password: coachNewPass.trim()
        })
      });
      const data = await res.json();
      if (res.ok && (data.success || data.message)) {
        setCoachPassSuccess(`Password set successfully for ${passwordModalCoach.name}! Coach can now log in with email: ${data.email || coachEmailInput}`);
        fetchInstructors();
        setTimeout(() => {
          setPasswordModalCoach(null);
          setCoachPassSuccess('');
          setCoachNewPass('');
          setCoachEmailInput('');
        }, 2000);
      } else {
        setCoachPassError(data.detail || data.message || 'Failed to set password.');
      }
    } catch (err) {
      setCoachPassError('Network error. Please try again.');
    } finally {
      setCoachPassLoading(false);
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (uploadingPhoto) return;
    setSaving(true);
    try {
      const certs = typeof form.certifications === 'string'
        ? form.certifications.split(',').map(c => c.trim()).filter(Boolean)
        : form.certifications;

      const safeImage = (form.image && !form.image.startsWith('blob:')) ? form.image : '';
      const coachLoc = isCoachSchoolAffiliated
        ? (getSchoolLocation(effectiveCoachSchool) || form.location || '')
        : (form.location || '');

      const res = await fetch(`${API}/api/instructors`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          name: form.name,
          email: form.email || '',
          phone: form.phone || '',
          password: form.password || '',
          dob: form.dob || '',
          age: form.age ? parseInt(form.age) : (form.dob ? (calculateAge(form.dob) || null) : null),
          gender: form.gender,
          fitness_level: form.fitness_level,
          experience: form.experience,
          certifications: certs,
          image: safeImage,
          school: (!isSuperAdmin && currentSchool) ? currentSchool : (form.school || 'Individual / Freelance Coach'),
          location: coachLoc,
          languages: Array.isArray(form.languages) ? form.languages : (form.languages ? String(form.languages).split(',').map(s => s.trim()).filter(Boolean) : ['English']),
          bio: form.biography || '',
        }),
      });
      if (res.ok) {
        setShowAddModal(false);
        setPhotoPreview('');
        setForm({ name: '', email: '', phone: '', password: '', dob: '', age: '', gender: 'Male', fitness_level: 'Elite', experience: '', certifications: '', languages: [], biography: '', image: '', school: getActiveSchoolName(), location: '' });
        fetchInstructors();
      }
    } catch (err) { }
    setSaving(false);
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      alert('School admins cannot edit coach details. Only coaches can manage their own profile.');
      return;
    }
    if (!selected || uploadingPhoto) return;
    setSaving(true);
    if (selected && selected.is_active !== false && form.school) {
      const origSchool = (selected.school || '').trim().toLowerCase();
      const newSchool = form.school.trim().toLowerCase();
      if (origSchool && origSchool !== 'individual / freelance coach' && origSchool !== newSchool) {
        alert(`Cannot switch school while coach is Active at '${selected.school}'. Please set status to Inactive before transferring.`);
        setSaving(false);
        return;
      }
    }

    try {
      const certs = typeof form.certifications === 'string'
        ? form.certifications.split(',').map(c => c.trim()).filter(Boolean)
        : form.certifications;

      const safeImage = (form.image && !form.image.startsWith('blob:')) ? form.image : '';
      const coachLoc = isCoachSchoolAffiliated
        ? (getSchoolLocation(effectiveCoachSchool) || form.location || '')
        : (form.location || '');

      const res = await fetch(`${API}/api/instructors/${selected.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          name: form.name,
          email: form.email || '',
          phone: form.phone || '',
          dob: form.dob || '',
          age: form.age ? parseInt(form.age) : (form.dob ? (calculateAge(form.dob) || null) : null),
          gender: form.gender,
          fitness_level: form.fitness_level,
          experience: form.experience,
          certifications: certs,
          languages: Array.isArray(form.languages) ? form.languages : (form.languages ? String(form.languages).split(',').map(s => s.trim()).filter(Boolean) : ['English']),
          bio: form.biography || '',
          image: safeImage,
          school: form.school || getActiveSchoolName(),
          location: coachLoc,
        }),
      });
      if (res.ok) {
        setShowAddModal(false);
        setSelected(null);
        setPhotoPreview('');
        setForm({ name: '', email: '', phone: '', dob: '', age: '', gender: 'Male', fitness_level: 'Elite', experience: '', certifications: '', languages: '', biography: '', image: '', school: getActiveSchoolName(), location: '' });
        fetchInstructors();
      } else {
        const errData = await res.json().catch(() => ({}));
        alert(errData.detail || 'Failed to update instructor.');
      }
    } catch (err) {
      alert('Error updating instructor: ' + (err.message || err));
    }
    setSaving(false);
  };

  const handleToggleInstructorStatus = async (e, instructor) => {
    e && e.stopPropagation();
    if (togglingStatusId === instructor.id) return;
    const currentActive = instructor.is_active !== false;
    const nextActive = !currentActive;

    // Optimistic UI update
    setInstructors(prev => prev.map(inst => inst.id === instructor.id ? { ...inst, is_active: nextActive } : inst));
    setTogglingStatusId(instructor.id);

    try {
      const res = await fetch(`${API}/api/instructors/${instructor.id}/toggle-status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({ is_active: nextActive })
      });
      if (res.ok) {
        const updated = await res.json();
        setInstructors(prev =>
          prev.map(inst =>
            inst.id === instructor.id
              ? {
                  ...inst,
                  is_active: updated?.is_active !== undefined ? updated.is_active : nextActive,
                  approval_status: inst.approval_status || updated?.approval_status,
                  school: inst.school || updated?.school,
                }
              : inst
          )
        );
        setStatusToast({
          show: true,
          text: nextActive
            ? `Coach "${instructor.name}" is now ACTIVE (Locked to ${instructor.school || 'school'}).`
            : `Coach "${instructor.name}" is now INACTIVE (Released / Can switch schools).`,
          isSuccess: true
        });
        setTimeout(() => setStatusToast(prev => ({ ...prev, show: false })), 4000);
      } else {
        // Revert on failure
        setInstructors(prev => prev.map(inst => inst.id === instructor.id ? { ...inst, is_active: currentActive } : inst));
        const errData = await res.json().catch(() => ({}));
        alert(errData.detail || 'Failed to update coach status. Please try again.');
      }
    } catch (err) {
      setInstructors(prev => prev.map(inst => inst.id === instructor.id ? { ...inst, is_active: currentActive } : inst));
      alert('Network error while toggling status: ' + (err.message || err));
    } finally {
      setTogglingStatusId(null);
    }
  };

  const handleApproveCoach = async (instructor) => {
    if (isViewAdmin) return;
    if (!instructor) return;
    const coachId = instructor.id;
    if (coachActionLoadingId === coachId) return;
    setCoachActionLoadingId(coachId);
    try {
      if (coachId && !String(coachId).startsWith('pending-coach-')) {
        try {
          await fetch(`${API}/api/instructors/${coachId}/approve`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${sessionStorage.getItem('token') || ''}`
            }
          });
        } catch (e) { }
      }

      // Update state instructors
      setInstructors(prev => {
        const found = prev.some(i => i.id === coachId || (i.email && i.email.toLowerCase() === (instructor.email || '').toLowerCase()));
        if (found) {
          return prev.map(inst =>
            (inst.id === coachId || (inst.email && inst.email.toLowerCase() === (instructor.email || '').toLowerCase()))
              ? { ...inst, approval_status: 'approved', is_active: true }
              : inst
          );
        } else {
          return [{
            ...instructor,
            approval_status: 'approved',
            is_active: true
          }, ...prev];
        }
      });

      // Update school_join_requests in localStorage
      try {
        const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
        const updatedReqs = reqs.map(r => {
          if ((r.email && r.email.toLowerCase() === (instructor.email || '').toLowerCase()) ||
            (r.student_email && r.student_email.toLowerCase() === (instructor.email || '').toLowerCase()) ||
            (r.id && String(r.id) === String(coachId))) {
            return { ...r, status: 'approved' };
          }
          return r;
        });
        localStorage.setItem('school_join_requests', JSON.stringify(updatedReqs));
      } catch (e) { }

      // Update savedAccounts in localStorage
      try {
        const savedAccs = JSON.parse(localStorage.getItem('savedAccounts') || '[]');
        const updatedAccs = savedAccs.map(u => {
          if ((u.email && u.email.toLowerCase() === (instructor.email || '').toLowerCase()) ||
            (u.id && String(u.id) === String(coachId))) {
            return { ...u, approval_status: 'approved', is_active: true };
          }
          return u;
        });
        localStorage.setItem('savedAccounts', JSON.stringify(updatedAccs));
      } catch (e) { }

      setCoachReqRefreshKey(k => k + 1);
      setStatusToast({
        show: true,
        text: `✓ Coach "${instructor.name}" approved and activated!`,
        isSuccess: true
      });
      setTimeout(() => setStatusToast(prev => ({ ...prev, show: false })), 4000);
      fetchInstructors();
    } catch (err) {
      alert('Error approving coach: ' + (err.message || err));
    } finally {
      setCoachActionLoadingId(null);
    }
  };

  const handleRejectCoach = async (instructor) => {
    if (isViewAdmin) return;
    if (!instructor) return;
    const coachId = instructor.id;
    if (coachActionLoadingId === coachId) return;
    if (!window.confirm(`Are you sure you want to reject coach "${instructor.name}"?`)) return;
    setCoachActionLoadingId(coachId);
    try {
      if (coachId && !String(coachId).startsWith('pending-coach-')) {
        try {
          await fetch(`${API}/api/instructors/${coachId}/reject`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${sessionStorage.getItem('token') || ''}`
            }
          });
        } catch (e) { }
      }

      setInstructors(prev => prev.filter(inst =>
        inst.id !== coachId && (!inst.email || inst.email.toLowerCase() !== (instructor.email || '').toLowerCase())
      ));

      // Update school_join_requests
      try {
        const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
        const updatedReqs = reqs.map(r => {
          if ((r.email && r.email.toLowerCase() === (instructor.email || '').toLowerCase()) ||
            (r.student_email && r.student_email.toLowerCase() === (instructor.email || '').toLowerCase()) ||
            (r.id && String(r.id) === String(coachId))) {
            return { ...r, status: 'rejected' };
          }
          return r;
        });
        localStorage.setItem('school_join_requests', JSON.stringify(updatedReqs));
      } catch (e) { }

      // Update savedAccounts
      try {
        const savedAccs = JSON.parse(localStorage.getItem('savedAccounts') || '[]');
        const updatedAccs = savedAccs.map(u => {
          if ((u.email && u.email.toLowerCase() === (instructor.email || '').toLowerCase()) ||
            (u.id && String(u.id) === String(coachId))) {
            return { ...u, approval_status: 'rejected' };
          }
          return u;
        });
        localStorage.setItem('savedAccounts', JSON.stringify(updatedAccs));
      } catch (e) { }

      setCoachReqRefreshKey(k => k + 1);
      setStatusToast({
        show: true,
        text: `✕ Coach "${instructor.name}" registration was rejected.`,
        isSuccess: true
      });
      setTimeout(() => setStatusToast(prev => ({ ...prev, show: false })), 4000);
      fetchInstructors();
    } catch (err) {
      alert('Error rejecting coach: ' + (err.message || err));
    } finally {
      setCoachActionLoadingId(null);
    }
  };

  const handleDelete = (e, instructor) => {
    e && e.stopPropagation();
    showConfirm(
      'Delete Instructor',
      `Are you sure you want to delete "${instructor.name}"? This action cannot be undone.`,
      async () => {
        closeConfirm();
        setDeletingId(instructor.id);
        try {
          const res = await fetch(`${API}/api/instructors/${instructor.id}`, {
            method: 'DELETE'
          });
          if (res.ok) {
            if (selected && selected.id === instructor.id) {
              setSelected(null);
              setShowAddModal(false);
            }
            fetchInstructors();
          } else {
            const errData = await res.json().catch(() => ({}));
            alert(errData.detail || 'Could not delete instructor. Please try again.');
          }
        } catch (err) {
          alert('Network error while deleting instructor: ' + (err.message || err));
        } finally {
          setDeletingId(null);
        }
      }
    );
  };

  const handleToggleHeadCoach = (instructor) => {
    const isCurrentHeadCoach = Boolean(instructor.is_head_coach);
    showConfirm(
      isCurrentHeadCoach ? 'Remove Head Coach Privileges' : 'Make as Head Coach',
      isCurrentHeadCoach
        ? `Are you sure you want to remove Head Coach privileges from "${instructor.name}"? All elevated admin permissions will be revoked immediately.`
        : `Are you sure you want to promote "${instructor.name}" to Head Coach? They will receive full Admin permissions to manage school students, sessions, instructors, and attendance.`,
      async () => {
        closeConfirm();
        setTogglingHeadCoachId(instructor.id);
        try {
          const token = sessionStorage.getItem('token');
          const res = await fetch(`${API}/api/instructors/${instructor.id}/toggle-head-coach`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'Authorization': `Bearer ${token}` } : {})
            },
            body: JSON.stringify({ is_head_coach: !isCurrentHeadCoach })
          });
          const data = await res.json();
          if (res.ok && data.success) {
            setInstructors(prev => {
              const updated = prev.map(inst => {
                if (inst.id === instructor.id) {
                  return { ...inst, is_head_coach: data.is_head_coach };
                }
                if (data.is_head_coach) {
                  const s1 = (inst.school || '').toLowerCase().trim();
                  const s2 = (instructor.school || '').toLowerCase().trim();
                  if (!s1 || !s2 || s1 === s2) {
                    return { ...inst, is_head_coach: false };
                  }
                }
                return inst;
              });
              return [...updated].sort((a, b) => {
                const aHead = Boolean(a.is_head_coach);
                const bHead = Boolean(b.is_head_coach);
                if (aHead && !bHead) return -1;
                if (!aHead && bHead) return 1;
                return (a.id || 0) - (b.id || 0);
              });
            });
            fetchInstructors();
            setStatusToast({
              show: true,
              text: data.is_head_coach
                ? `${instructor.name} is now Head Coach with full Admin permissions!`
                : `Head Coach permissions removed from ${instructor.name}.`,
              isSuccess: true
            });
            const savedUserStr = sessionStorage.getItem('user') || localStorage.getItem('user');
            if (savedUserStr) {
              try {
                const curUser = JSON.parse(savedUserStr);
                const curId = String(curUser.id || '');
                const curInstId = String(curUser.instructor_id || '');
                const targetInstId = String(instructor.id || '');
                const targetUserId = String(instructor.user_id || '');
                const curEmail = (curUser.email || '').toLowerCase().trim();
                const targetEmail = (instructor.email || '').toLowerCase().trim();

                const isMatch =
                  (curInstId && curInstId === targetInstId) ||
                  (curId && (curId === targetInstId || (targetUserId && curId === targetUserId))) ||
                  (curEmail && targetEmail && curEmail === targetEmail);

                if (isMatch) {
                  curUser.is_head_coach = Boolean(data.is_head_coach);
                  if (!data.is_head_coach && curUser.role === 'head_coach') {
                    curUser.role = 'coach';
                  }
                  sessionStorage.setItem('user', JSON.stringify(curUser));
                  localStorage.setItem('user', JSON.stringify(curUser));
                  window.dispatchEvent(new Event('user_updated'));
                  window.dispatchEvent(new Event('storage'));
                }
              } catch (e) { }
            }
          } else {
            alert(data.detail || 'Failed to update Head Coach status. Please try again.');
          }
        } catch (err) {
          alert('Network error while updating Head Coach status: ' + (err.message || err));
        } finally {
          setTogglingHeadCoachId(null);
        }
      },
      isCurrentHeadCoach ? 'Remove Head Coach' : 'Make Head Coach',
      isCurrentHeadCoach
    );
  };

  const handleOpenEditModal = (instructor) => {
    if (!isSuperAdmin) {
      alert('School admins cannot edit coach details. Only coaches can manage their own profile.');
      return;
    }
    setSelected(instructor);
    setPhotoPreview(instructor.image || '');
    const certsStr = Array.isArray(instructor.certifications)
      ? instructor.certifications.join(', ')
      : (instructor.certifications || '');
    const langsArr = Array.isArray(instructor.languages)
      ? instructor.languages
      : (instructor.languages ? (typeof instructor.languages === 'string' ? instructor.languages.split(',').map(s => s.trim()) : []) : []);

    setForm({
      name: instructor.name || '',
      email: instructor.email || '',
      phone: instructor.phone || '',
      password: '',
      dob: instructor.dob || '',
      age: instructor.age || (instructor.dob ? calculateAge(instructor.dob) : '') || '',
      gender: instructor.gender || 'Male',
      fitness_level: instructor.fitness_level || 'Elite',
      experience: instructor.experience || '',
      certifications: certsStr,
      languages: langsArr,
      biography: instructor.bio || '',
      image: instructor.image || '',
      school: instructor.school || currentSchool || getActiveSchoolName(),
      location: instructor.location || ''
    });
    setShowAddModal(true);
  };

  const hasInstructors = instructors.length > 0;

  const renderLeaveCard = (leave) => {
    const isPending = (leave.status || '').toLowerCase() === 'pending';
    const isApproved = (leave.status || '').toLowerCase() === 'approved';
    const isRejected = (leave.status || '').toLowerCase() === 'rejected';

    return (
      <div
        key={leave.id}
        style={{
          background: '#FFFFFF',

          boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)',
          border: '1px solid',
          borderColor: isPending ? '#FDE68A' : (isApproved ? '#A7F3D0' : '#E2E8F0'),
          borderRadius: '16px',
          padding: '20px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
          transition: 'all 0.2s ease'
        }}
      >
        {/* Top Row: Coach Info + Leave Type + Status */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            {leave.instructor_avatar ? (
              <img
                src={leave.instructor_avatar}
                alt={leave.instructor_name}
                style={{ width: '48px', height: '48px', borderRadius: '24px', objectFit: 'cover' }}
              />
            ) : (
              <div style={{ width: '48px', height: '48px', borderRadius: '24px', background: 'linear-gradient(135deg, #0D9488 0%, #0284C7 100%)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', fontWeight: 800 }}>
                {(leave.instructor_name || 'C')[0].toUpperCase()}
              </div>
            )}

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3
                  onClick={() => navigate(`/instructors/${leave.instructor_id}`)}
                  style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#0F172A', cursor: 'pointer', textDecoration: 'none' }}
                  title="Click to view coach profile"
                >
                  {leave.instructor_name}
                </h3>
                <span style={{ fontSize: '11px', background: '#F1F5F9', color: '#475569', padding: '2px 8px', borderRadius: '10px', fontWeight: 600 }}>
                  {leave.school || 'Freelance Coach'}
                </span>
              </div>
              <p style={{ margin: '2px 0 0 0', fontSize: '12.5px', color: '#64748B' }}>
                {leave.instructor_email || 'Coach'} • Applied on {leave.created_at || 'Recently'}
              </p>
            </div>
          </div>

          {/* Status & Type Pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                padding: '5px 12px',
                borderRadius: '20px',
                fontSize: '12px',
                fontWeight: 700,
                background: '#F0FDF4',
                color: '#15803D',
                border: '1px solid #BBF7D0'
              }}
            >
              {leave.leave_type}
            </span>

            <span
              style={{
                padding: '5px 14px',
                borderRadius: '20px',
                fontSize: '12px',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                background: isApproved ? '#DCFCE7' : (isRejected ? '#FEE2E2' : '#FEF3C7'),
                color: isApproved ? '#15803D' : (isRejected ? '#B91C1C' : '#B45309'),
                border: '1px solid',
                borderColor: isApproved ? '#86EFAC' : (isRejected ? '#FCA5A5' : '#FCD34D')
              }}
            >
              {isApproved ? '✅ Approved' : (isRejected ? '❌ Rejected' : '⏳ Pending Review')}
            </span>
          </div>
        </div>

        {/* Middle Row: Date Range + Total Days + Reason */}
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '14px', background: '#F8FAFC', padding: '12px 16px', borderRadius: '12px', border: '1px solid #F1F5F9' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '16px' }}>📅</span>
            <div>
              <span style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748B', fontWeight: 700 }}>Leave Period</span>
              <div style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A' }}>
                {leave.start_date} {leave.end_date && leave.end_date !== leave.start_date ? `➔ ${leave.end_date}` : ''}
              </div>
            </div>
          </div>

          <div style={{ height: '24px', width: '1px', background: '#CBD5E1' }} />

          <div>
            <span style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748B', fontWeight: 700 }}>Total Duration</span>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#0D9488' }}>
              {leave.total_days} Day{leave.total_days > 1 ? 's' : ''}
            </div>
          </div>

          {leave.reason && (
            <>
              <div style={{ height: '24px', width: '1px', background: '#CBD5E1' }} />
              <div style={{ flex: 1, minWidth: '200px' }}>
                <span style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748B', fontWeight: 700 }}>Coach Reason / Notes</span>
                <div style={{ fontSize: '13px', color: '#334155', fontStyle: 'italic' }}>
                  "{leave.reason}"
                </div>
              </div>
            </>
          )}
        </div>

        {/* Admin Remarks if present */}
        {leave.admin_notes && (
          <div style={{ padding: '8px 14px', background: 'rgba(13, 148, 136, 0.08)', borderRadius: '10px', border: '1px solid rgba(13, 148, 136, 0.2)', fontSize: '13px', color: '#0F766E' }}>
            <strong>Admin Feedback:</strong> {leave.admin_notes}
          </div>
        )}

        {/* Bottom Actions Row */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '10px', borderTop: '1px solid #F1F5F9', paddingTop: '12px' }}>
          {isViewAdmin ? (
            <span
              style={{
                fontSize: '12px',
                fontWeight: 700,
                color: isApproved ? '#15803D' : (isRejected ? '#B91C1C' : '#D97706'),
                background: isApproved ? '#DCFCE7' : (isRejected ? '#FEE2E2' : '#FEF3C7'),
                border: `1px solid ${isApproved ? '#86EFAC' : (isRejected ? '#FCA5A5' : '#FCD34D')}`,
                borderRadius: '8px',
                padding: '5px 12px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                cursor: 'default'
              }}
              title="Status (View-Only Mode)"
            >
              {isApproved ? '✓ Approved' : (isRejected ? '✕ Rejected' : '⏳ Pending Review')}
            </span>
          ) : isPending ? (
            <>
              <button
                type="button"
                disabled={actionLoadingId === leave.id}
                onClick={() => handleUpdateLeaveStatus(leave.id, 'Rejected')}
                style={{
                  padding: '8px 18px',
                  borderRadius: '10px',
                  border: '1.5px solid #FCA5A5',
                  background: '#FEF2F2',
                  color: '#DC2626',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: actionLoadingId === leave.id ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>{actionLoadingId === leave.id ? 'Rejecting...' : '❌ Reject'}</span>
              </button>

              <button
                type="button"
                disabled={actionLoadingId === leave.id}
                onClick={() => handleUpdateLeaveStatus(leave.id, 'Approved')}
                style={{
                  padding: '8px 20px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: actionLoadingId === leave.id ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>{actionLoadingId === leave.id ? 'Approving...' : '✓ Approve'}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={actionLoadingId === leave.id}
              onClick={() => setChangeApprovalLeave(leave)}
              style={{
                padding: '7px 16px',
                borderRadius: '8px',
                border: '1.5px solid #CBD5E1',
                background: '#FFFFFF',

                boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)',
                color: '#334155',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                transition: 'all 0.15s ease'
              }}
            >
              <span>✏️ Change Approval</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="im-page">
      <Sidebar />

      <main className="im-main">
        {/* Header */}
        <div className="im-header">
          <div className="im-header-text">
            <h1 className="im-title">Instructors</h1>
            <p className="im-subtitle">Manage your school's coaching roster and assignments.</p>
          </div>

          <div className="im-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setSelectedSessionCoachId('all');
                setSessionRecordSearch('');
                setSessionRecordStatusFilter('All');
                setSessionRecordDatePreset('all');
                setSessionRecordFromDate('');
                setSessionRecordToDate('');
                setShowSessionRecordModal(true);
                fetchSessionRecords();
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '11px 18px',
                borderRadius: '12px',
                border: '1.5px solid #CBD5E1',
                background: '#FFFFFF',
                color: '#0F172A',
                fontWeight: 700,
                fontSize: '13.5px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                boxSizing: 'border-box'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#0284C7';
                e.currentTarget.style.color = '#0284C7';
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(2, 132, 199, 0.15)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = '#CBD5E1';
                e.currentTarget.style.color = '#0F172A';
                e.currentTarget.style.boxShadow = '0 2px 6px rgba(0,0,0,0.03)';
              }}
              title="View every coach's session count and full session history"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#0284C7" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="16" y1="13" x2="8" y2="13"></line>
                <line x1="16" y1="17" x2="8" y2="17"></line>
                <polyline points="10 9 9 9 8 9"></polyline>
              </svg>
              <span>Session Record</span>
              {groupedSessionRecords.length > 0 && (
                <span style={{
                  background: '#E0F2FE',
                  color: '#0369A1',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  fontSize: '11px',
                  fontWeight: 800
                }}>
                  {groupedSessionRecords.length}
                </span>
              )}
            </button>

            <button
              type="button"
              className="im-btn-leave-requests"
              onClick={() => {
                setShowLeaveModal(true);
                setLeaveViewMode('list');
                fetchLeaveRequests();
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '11px 18px',
                borderRadius: '12px',
                border: '1.5px solid #CBD5E1',
                background: '#FFFFFF',

                boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)',
                color: '#0F172A',
                fontWeight: 700,
                fontSize: '13.5px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#0D9488';
                e.currentTarget.style.color = '#0D9488';
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(13, 148, 136, 0.15)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = '#CBD5E1';
                e.currentTarget.style.color = '#0F172A';
                e.currentTarget.style.boxShadow = '0 2px 6px rgba(0,0,0,0.03)';
              }}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#0D9488" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
              </svg>
              <span>Leave Requests</span>
              {pendingLeavesCount > 0 ? (
                <span style={{
                  background: '#EF4444',
                  color: '#FFFFFF',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  fontSize: '11.5px',
                  fontWeight: 800,
                  boxShadow: '0 2px 6px rgba(239, 68, 68, 0.4)'
                }}>
                  {pendingLeavesCount}
                </span>
              ) : (
                leaveRequests.length > 0 && (
                  <span style={{
                    background: '#F1F5F9',
                    color: '#64748B',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontSize: '11px',
                    fontWeight: 700
                  }}>
                    {leaveRequests.length}
                  </span>
                )
              )}
            </button>

            {!isViewAdmin && (
              <button
                type="button"
                onClick={() => setShowCoachJoinRequestsModal(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '11px 18px',
                  borderRadius: '12px',
                  border: pendingCoachesCount > 0 ? '1.5px solid #FCD34D' : '1.5px solid #CBD5E1',
                  background: pendingCoachesCount > 0 ? '#FEF3C7' : '#FFFFFF',
                  color: pendingCoachesCount > 0 ? '#B45309' : '#0F172A',
                  fontWeight: 700,
                  fontSize: '13.5px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                  boxSizing: 'border-box'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = '#D97706';
                  e.currentTarget.style.color = '#B45309';
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(245, 158, 11, 0.15)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = pendingCoachesCount > 0 ? '#FCD34D' : '#CBD5E1';
                  e.currentTarget.style.color = pendingCoachesCount > 0 ? '#B45309' : '#0F172A';
                  e.currentTarget.style.boxShadow = '0 2px 6px rgba(0,0,0,0.03)';
                }}
                title="View pending coach registration requests"
              >
                <span style={{ fontSize: '15px', lineHeight: 1 }}>⏳</span>
                <span>Join Requests</span>
                {pendingCoachesCount > 0 ? (
                  <span style={{
                    background: '#EF4444',
                    color: '#FFFFFF',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontSize: '11.5px',
                    fontWeight: 800,
                    boxShadow: '0 2px 6px rgba(239, 68, 68, 0.3)'
                  }}>
                    {pendingCoachesCount}
                  </span>
                ) : (
                  <span style={{
                    background: '#F1F5F9',
                    color: '#64748B',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontSize: '11px',
                    fontWeight: 700
                  }}>
                    0
                  </span>
                )}
              </button>
            )}

            {!isViewAdmin && (
              <button
                className="im-btn-add-primary"
                onClick={() => {
                  const currentActiveSchool = getActiveSchoolName();
                  setSelected(null);
                  setPhotoPreview('');
                  setForm({
                    name: '', email: '', phone: '', password: '', dob: '', age: '', gender: 'Male', fitness_level: 'Elite',
                    experience: '', certifications: '', languages: '', biography: '', image: '',
                    school: currentActiveSchool,
                    location: getSchoolLocation(currentActiveSchool)
                  });
                  setShowAddModal(true);
                  if (typeof window !== 'undefined' && window.innerWidth <= 1100) {
                    setTimeout(() => {
                      addFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 80);
                  }
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
                Add Instructor
              </button>
            )}
          </div>
        </div>
        {/* Search Bar Row */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          marginBottom: '18px'
        }}>
          <div className="im-search-bar" style={{ flex: '1', margin: 0 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
            <input
              type="text"
              placeholder="Search by name, certification, or language..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Top-Centered Toast Notification Popup (Matches Sessions.jsx) */}
        {statusToast.show && (
          <div
            className="im-toast-popup"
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
              border: `1.5px solid ${statusToast.isSuccess ? '#A7F3D0' : '#FECACA'}`,
              borderRadius: '14px',
              padding: '12px 20px',
              boxShadow: '0 12px 30px -4px rgba(0, 0, 0, 0.18)',
              animation: 'imSlideDown 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
              maxWidth: '90%',
              width: 'max-content'
            }}
          >
            <div
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '50%',
                backgroundColor: statusToast.isSuccess ? '#D1FAE5' : '#FEE2E2',
                color: statusToast.isSuccess ? '#059669' : '#EF4444',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '14px',
                fontWeight: 800,
                flexShrink: 0
              }}
            >
              {statusToast.isSuccess ? '✓' : '✕'}
            </div>
            <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#0F172A', whiteSpace: 'nowrap' }}>
              {statusToast.text}
            </span>
            <button
              type="button"
              onClick={() => setStatusToast(prev => ({ ...prev, show: false }))}
              style={{
                background: 'none',
                border: 'none',
                color: '#94A3B8',
                cursor: 'pointer',
                padding: '2px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '6px',
                marginLeft: '6px',
                transition: 'color 0.15s ease'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = '#0F172A'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = '#94A3B8'; }}
              title="Close notification"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        )}

        {/* Layout: Left Column        {/* Layout: Left Column (List) & Right Column (Add/Edit Sidebar) */}
        <div className="im-content-layout">
          {/* Left Column - Instructors List */}
          <div className="im-left-column">

            {loading ? (
              <div className="db-loading"><div className="db-spinner" /></div>
            ) : (
              <div className="im-grid">
                {filtered.length === 0 && (
                  <div className="im-empty">
                    {filterPendingOnly
                      ? 'No pending coach requests at this time. All coaches are approved!'
                      : 'No instructors match your search.'}
                  </div>
                )}
                {filtered.map((instructor) => {
                  const hasValidImage = instructor.image && !instructor.image.startsWith('blob:') && !instructor.image.includes('unsplash.com') && !instructor.image.includes('1500648767791');
                  const isCoachActive = instructor.is_active !== false;
                  const isPendingCoach = (instructor.approval_status || '').toLowerCase() === 'pending';
                  return (
                    <div
                      key={instructor.id}
                      className={`im-card ${!isCoachActive ? 'im-card-inactive' : ''}`}
                      style={activeMenuId === instructor.id ? { zIndex: 30 } : {}}
                    >
                      {/* Top Left: Active / Inactive / Pending Status Indicator */}
                      <div className="im-card-top-status">
                        {isPendingCoach ? (
                          <span
                            className="im-status-badge"
                            style={{
                              background: '#FEF3C7',
                              color: '#B45309',
                              border: '1px solid #FCD34D',
                              fontWeight: 700
                            }}
                            title="Status: Pending School Admin Approval"
                          >
                            <span className="im-status-dot" style={{ background: '#F59E0B' }} />
                            <span>Pending Approval</span>
                          </span>
                        ) : (
                          <span
                            className={`im-status-badge ${isCoachActive ? 'is-active' : 'is-inactive'}`}
                            title={`Status: ${isCoachActive ? 'Active' : 'Inactive'}`}
                          >
                            <span className="im-status-dot" />
                            <span>{isCoachActive ? 'Active' : 'Inactive'}</span>
                          </span>
                        )}
                      </div>

                      {/* Top Right: 3-dot Actions Menu */}
                      <div className="im-menu-container">
                        <button
                          type="button"
                          className={`im-dots-btn ${activeMenuId === instructor.id ? 'is-open' : ''}`}
                          title="More options"
                          aria-label="More options"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveMenuId(prev => prev === instructor.id ? null : instructor.id);
                          }}
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                            <circle cx="12" cy="5" r="2.2" />
                            <circle cx="12" cy="12" r="2.2" />
                            <circle cx="12" cy="19" r="2.2" />
                          </svg>
                        </button>

                        {activeMenuId === instructor.id && (
                          <div
                            className="im-dropdown-menu"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {/* Pending Coach Approval Actions in Dropdown */}
                            {isPendingCoach && !isViewAdmin && (
                              <>
                                <button
                                  type="button"
                                  className="im-dropdown-item"
                                  disabled={isViewAdmin || (!isAdminOrSchoolAdmin && !isSuperAdmin) || coachActionLoadingId === instructor.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveMenuId(null);
                                    handleApproveCoach(instructor);
                                  }}
                                  style={{ color: '#059669', fontWeight: 600 }}
                                >
                                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="20 6 9 17 4 12" />
                                  </svg>
                                  <span>{coachActionLoadingId === instructor.id ? 'Approving...' : 'Approve Coach'}</span>
                                </button>
                                <button
                                  type="button"
                                  className="im-dropdown-item"
                                  disabled={isViewAdmin || (!isAdminOrSchoolAdmin && !isSuperAdmin) || coachActionLoadingId === instructor.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveMenuId(null);
                                    handleRejectCoach(instructor);
                                  }}
                                  style={{ color: '#DC2626', fontWeight: 600 }}
                                >
                                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#DC2626" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <line x1="18" y1="6" x2="6" y2="18" />
                                    <line x1="6" y1="6" x2="18" y2="18" />
                                  </svg>
                                  <span>{coachActionLoadingId === instructor.id ? 'Rejecting...' : 'Reject Application'}</span>
                                </button>
                                <div className="im-dropdown-divider" />
                              </>
                            )}

                            {/* Action 1: Active / Inactive */}
                            <button
                              type="button"
                              className="im-dropdown-item"
                              disabled={isViewAdmin || (!isAdminOrSchoolAdmin && !isSuperAdmin) || togglingStatusId === instructor.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMenuId(null);
                                handleToggleInstructorStatus(e, instructor);
                              }}
                              title={isViewAdmin ? 'Status changes restricted (View Only)' : (isCoachActive ? 'Set Inactive' : 'Set Active')}
                            >
                              {isCoachActive ? (
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <circle cx="12" cy="12" r="10" />
                                  <line x1="12" y1="8" x2="12" y2="12" />
                                  <line x1="12" y1="16" x2="12.01" y2="16" />
                                </svg>
                              ) : (
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                                  <polyline points="22 4 12 14.01 9 11.01" />
                                </svg>
                              )}
                              <span>
                                {togglingStatusId === instructor.id
                                  ? 'Updating...'
                                  : (isCoachActive ? 'Mark as Inactive' : 'Mark as Active')}
                              </span>
                            </button>

                            {/* Action 2: Make as Head Coach / Remove as Head Coach */}
                            <button
                              type="button"
                              className="im-dropdown-item"
                              disabled={isViewAdmin || (!isAdminOrSchoolAdmin && !isSuperAdmin) || togglingHeadCoachId === instructor.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMenuId(null);
                                handleToggleHeadCoach(instructor);
                              }}
                              title={isViewAdmin ? 'Role changes restricted (View Only)' : (instructor.is_head_coach ? 'Revoke Head Coach privileges' : 'Assign Head Coach privileges')}
                            >
                              <span style={{ fontSize: '14px', lineHeight: 1 }}>👑</span>
                              <span style={instructor.is_head_coach ? { color: '#B45309', fontWeight: 600 } : {}}>
                                {togglingHeadCoachId === instructor.id
                                  ? 'Updating...'
                                  : (instructor.is_head_coach ? 'Remove as Head Coach' : 'Make as Head Coach')}
                              </span>
                            </button>

                            {/* SuperAdmin Edit if applicable */}
                            {isSuperAdmin && (
                              <button
                                type="button"
                                className="im-dropdown-item"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveMenuId(null);
                                  handleOpenEditModal(instructor);
                                }}
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0D9488" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                  <path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                </svg>
                                <span>Edit Profile</span>
                              </button>
                            )}

                            {/* Divider before Delete */}
                            <div className="im-dropdown-divider" />

                            {/* Action 3: Delete Instructor */}
                            <button
                              type="button"
                              className="im-dropdown-item danger"
                              disabled={isViewAdmin || (!canDeleteInstructor && !isSuperAdmin) || deletingId === instructor.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMenuId(null);
                                handleDelete(e, instructor);
                              }}
                              title={isViewAdmin ? 'Delete restricted (View Only)' : 'Delete instructor'}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                              </svg>
                              <span>
                                {deletingId === instructor.id ? 'Deleting...' : 'Delete Instructor'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                      {/* Profile photo avatar only */}
                      <div className="im-avatar-header">
                        <div className="im-avatar-wrapper">
                          {hasValidImage ? (
                            <img
                              src={instructor.image}
                              alt={instructor.name}
                              className="im-avatar-img"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                                const fallback = e.currentTarget.parentElement.querySelector('.im-avatar-fallback');
                                if (fallback) fallback.style.display = 'flex';
                              }}
                            />
                          ) : null}
                          <div
                            className="im-avatar-fallback"
                            style={{
                              display: hasValidImage ? 'none' : 'flex',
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
                            {instructor.name ? instructor.name.charAt(0).toUpperCase() : 'C'}
                          </div>
                        </div>
                      </div>

                      <div className="im-card-body">
                        <h3 className="im-card-name">
                          {instructor.name}
                          {(() => {
                            const hasSameNameCoach = instructors.some(i => i.id !== instructor.id && i.name && instructor.name && i.name.toLowerCase().trim() === instructor.name.toLowerCase().trim());
                            if (hasSameNameCoach) {
                              return (
                                <span
                                  style={{ fontSize: '12px', color: '#64748B', fontWeight: 600, marginLeft: '6px' }}
                                  title={`Coach ID: ${instructor.id}${instructor.email ? ` • ${instructor.email}` : ''}`}
                                >
                                  (#{instructor.id})
                                </span>
                              );
                            }
                            return null;
                          })()}
                          {instructor.is_head_coach && (
                            <span title="Head Coach with Admin Privileges" style={{ marginLeft: '6px', fontSize: '15px' }}>👑</span>
                          )}
                        </h3>
                        <p className="im-card-details">
                          {instructor.age} years{instructor.location ? ` • ${instructor.location}` : ''}
                        </p>
                        {instructor.phone && (
                          <p style={{ margin: '3px 0 0 0', fontSize: '12px', color: '#0D9488', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <span>📞</span> {formatCoachPhone(instructor.phone)}
                          </p>
                        )}

                        <div className="im-card-badges">
                          <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', alignItems: 'center', width: '100%' }}>
                            {(() => {
                              let certName = '';
                              if (Array.isArray(instructor.certifications) && instructor.certifications.length > 0) {
                                certName = instructor.certifications[0];
                              } else if (typeof instructor.certifications === 'string' && instructor.certifications.trim()) {
                                try {
                                  const parsed = JSON.parse(instructor.certifications);
                                  if (Array.isArray(parsed) && parsed.length > 0) certName = parsed[0];
                                  else if (typeof parsed === 'string' && parsed.trim()) certName = parsed;
                                } catch {
                                  certName = instructor.certifications.split(',')[0].trim();
                                }
                              }
                              if (!certName) return null;
                              return (
                                <span className="im-badge-cert" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '140px' }} title={certName}>
                                  {certName}
                                </span>
                              );
                            })()}
                            <span className="im-badge-level" style={{ background: instructor.school && instructor.school !== 'Individual / Freelance Coach' ? 'rgba(13, 148, 136, 0.12)' : 'rgba(59, 130, 246, 0.12)', color: instructor.school && instructor.school !== 'Individual / Freelance Coach' ? '#0D9488' : '#2563EB', borderColor: 'transparent', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '140px' }}>
                              {instructor.school ? (instructor.school.length > 16 ? instructor.school.slice(0, 14) + '...' : instructor.school) : 'Individual Coach'}
                            </span>
                          </div>
                          <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', alignItems: 'center', width: '100%', minHeight: '24px' }}>
                            <div style={{ display: 'contents' }}><span style={{ display: 'none' }}>
                            </span>
                              {(() => {
                                const rawL = instructor.languages;
                                let lList = [];
                                if (Array.isArray(rawL)) lList = rawL;
                                else if (typeof rawL === 'string' && rawL.trim()) {
                                  try { const p = JSON.parse(rawL); lList = Array.isArray(p) ? p : [rawL]; }
                                  catch { lList = rawL.split(',').map(s => s.trim()).filter(Boolean); }
                                }
                                if (lList.length === 0) lList = ['English'];
                                return (
                                  <span
                                    className="im-badge-cert"
                                    style={{ background: '#F0FDFA', color: '#0F766E', borderColor: '#CCFBF1' }}
                                    title={`Languages: ${lList.join(', ')}`}
                                  >
                                    🗣️ {lList.slice(0, 2).join(', ')}{lList.length > 2 ? ` +${lList.length - 2}` : ''}
                                  </span>
                                );
                              })()}
                            </div>
                            {(() => {
                              const leaves = instructor.approved_leaves || [];
                              let onLeaveInRange = false;
                              let matchingLeave = null;
                              if (dateRange.startDate && dateRange.endDate) {
                                matchingLeave = leaves.find(l => {
                                  const lStart = (l.start_date || '').slice(0, 10);
                                  const lEnd = (l.end_date || lStart || '').slice(0, 10);
                                  return lStart && lEnd && lStart <= dateRange.endDate && lEnd >= dateRange.startDate;
                                });
                                onLeaveInRange = Boolean(matchingLeave);
                              } else {
                                onLeaveInRange = instructor.is_on_leave || Boolean(instructor.active_leave);
                                matchingLeave = instructor.active_leave;
                              }
                              if (!onLeaveInRange) return null;
                              return (
                                <span
                                  style={{
                                    background: '#FEE2E2',
                                    color: '#DC2626',
                                    border: '1px solid #FCA5A5',
                                    padding: '3px 8px',
                                    borderRadius: '12px',
                                    fontSize: '11px',
                                    fontWeight: 800,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px'
                                  }}
                                  title={matchingLeave ? `On Leave: ${matchingLeave.start_date} to ${matchingLeave.end_date}` : 'On Leave'}
                                >
                                  🏖️ On Leave
                                </span>
                              );
                            })()}
                          </div>
                        </div>

                        {instructor.is_head_coach && (
                          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '6px' }}>
                            <span
                              style={{
                                background: 'linear-gradient(135deg, #FEF3C7 0%, #FDE68A 100%)',
                                color: '#92400E',
                                border: '1px solid #F59E0B',
                                padding: '3px 10px',
                                borderRadius: '12px',
                                fontSize: '11px',
                                fontWeight: 800,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                boxShadow: '0 1px 3px rgba(245, 158, 11, 0.2)'
                              }}
                              title="Head Coach with Admin Privileges"
                            >
                              👑 Head Coach
                            </span>
                          </div>
                        )}



                        <div className="im-card-divider" />
                        <div className="im-card-footer">
                          <button className="im-card-view-profile" onClick={() => navigate(`/instructors/${instructor.unique_code || instructor.id}`)}>
                            View Profile
                          </button>


                          {!isViewAdmin && (
                            <button
                              type="button"
                              className="im-card-invite-btn"
                              title="Generate & copy invite link for coach"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                background: copiedInviteId === instructor.id ? 'rgba(16, 185, 129, 0.12)' : 'rgba(13, 148, 136, 0.1)',
                                color: copiedInviteId === instructor.id ? '#10B981' : '#0D9488',
                                border: `1px solid ${copiedInviteId === instructor.id ? 'rgba(16, 185, 129, 0.3)' : 'rgba(13, 148, 136, 0.3)'}`,
                                padding: '8px 12px',
                                borderRadius: '10px',
                                fontSize: '12px',
                                fontWeight: '700',
                                cursor: 'pointer',
                                fontFamily: "'Outfit', sans-serif",
                                transition: 'all 0.2s ease',
                                flexShrink: 0
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleGenerateCoachInvite(instructor);
                              }}
                            >
                              {copiedInviteId === instructor.id ? (
                                <>
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                                  <span>Copied!</span>
                                </>
                              ) : (
                                <>
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>
                                  <span>Invite</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column - Add / Edit Sidebar Panel */}
          {showAddModal && (
            <div className="im-right-column" ref={addFormRef}>
              <div className="im-form-header">
                <h2>{selected ? 'Edit Instructor' : 'Add New Instructor'}</h2>
                <button className="im-form-close" onClick={() => { setShowAddModal(false); setSelected(null); setPhotoPreview(''); }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
              </div>

              <form onSubmit={selected ? handleUpdate : handleAdd} className="im-sidebar-form" autoComplete="off">
                {/* Browser password manager autofill absorbers */}
                <input type="text" style={{ position: 'absolute', opacity: 0, height: 0, width: 0, zIndex: -1, pointerEvents: 'none' }} tabIndex="-1" autoComplete="username" />
                <input type="password" style={{ position: 'absolute', opacity: 0, height: 0, width: 0, zIndex: -1, pointerEvents: 'none' }} tabIndex="-1" autoComplete="new-password" />

                {/* Profile photo upload block */}
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handlePhotoUpload}
                />
                {(() => {
                  const displayImage = photoPreview || (form.image && !form.image.startsWith('blob:') ? form.image : '');
                  return (
                    <div
                      className="im-photo-upload"
                      onClick={() => fileInputRef.current?.click()}
                      style={displayImage ? { padding: '16px', background: '#F0FDFA', borderColor: '#00D1B2' } : {}}
                    >
                      {displayImage ? (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                          <img
                            src={displayImage}
                            alt="Profile preview"
                            style={{
                              width: '72px',
                              height: '72px',
                              borderRadius: '50%',
                              objectFit: 'cover',
                              border: '3px solid #00D1B2',
                              boxShadow: '0 4px 12px rgba(0,209,178,0.25)'
                            }}
                          />
                          <span className="upload-label" style={{ color: '#0F766E', fontWeight: '700', fontSize: '12px' }}>
                            {uploadingPhoto ? 'Uploading to cloud...' : '✓ Photo Selected (Click to change)'}
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="upload-circle">
                            {uploadingPhoto ? (
                              <div className="db-spinner" style={{ width: '20px', height: '20px', borderWidth: '2px' }} />
                            ) : (
                              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                                <circle cx="12" cy="13" r="4" />
                              </svg>
                            )}
                          </div>
                          <span className="upload-label">{uploadingPhoto ? 'Uploading to cloud...' : 'Upload profile photo...'}</span>
                        </>
                      )}
                    </div>
                  );
                })()}

                <div className="form-group">
                  <label>Full Name <span style={{ color: '#EF4444' }}>*</span></label>
                  <input
                    type="text"
                    name="instructor_full_name"
                    autoComplete="off"
                    placeholder="e.g. Gabriel Medina"
                    value={form.name}
                    onChange={e => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Email Address <span style={{ color: '#EF4444' }}>*</span></label>
                  <input
                    type="email"
                    name="coach_registration_email"
                    autoComplete="new-coach-email-field"
                    placeholder="e.g. coach@surfclub.com"
                    value={form.email || ''}
                    onChange={e => setForm({ ...form, email: e.target.value })}
                    required
                    readOnly
                    onFocus={e => e.target.removeAttribute('readOnly')}
                  />
                </div>

                <div className="form-group">
                  <label>Phone Number (WhatsApp) <span style={{ color: '#EF4444' }}>*</span></label>
                  <input
                    type="tel"
                    name="coach_registration_phone"
                    placeholder="e.g. +91 98765 43210"
                    value={form.phone || ''}
                    onChange={e => setForm({ ...form, phone: e.target.value })}
                    required
                  />
                </div>

                {!selected && (
                  <div className="form-group">
                    <label>Login Password (Optional)</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <input
                        type={showFormPass ? 'text' : 'password'}
                        name="coach_registration_password"
                        autoComplete="new-password"
                        placeholder="Set password (min 6 chars) for coach login"
                        value={form.password || ''}
                        onChange={e => setForm({ ...form, password: e.target.value })}
                        style={{ width: '100%', paddingRight: '40px' }}
                        readOnly
                        onFocus={e => e.target.removeAttribute('readOnly')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowFormPass(!showFormPass)}
                        style={{ position: 'absolute', right: '12px', background: 'none', border: 'none', cursor: 'pointer', color: '#64748B', display: 'flex', alignItems: 'center' }}
                        title={showFormPass ? 'Hide password' : 'Show password'}
                      >
                        {showFormPass ? (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>
                        ) : (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                        )}
                      </button>
                    </div>
                    <small style={{ color: '#64748B', fontSize: '11.5px', marginTop: '2px', display: 'block' }}>
                      If set, the coach can immediately log in with their email and this password.
                    </small>
                  </div>
                )}

                <div className="form-row" style={{ alignItems: 'flex-end' }}>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label>Date of Birth (DOB) <span style={{ color: '#EF4444' }}>*</span></label>
                    <input
                      type="date"
                      value={form.dob || ''}
                      max={new Date().toISOString().split('T')[0]}
                      onChange={e => {
                        const dobVal = e.target.value;
                        const calculatedAge = calculateAge(dobVal);
                        setForm({ ...form, dob: dobVal, age: calculatedAge || '' });
                      }}
                      required
                    />
                  </div>
                  <div className="form-group" style={{ flex: '0 0 110px', maxWidth: '110px' }}>
                    <label>Age <span style={{ color: '#EF4444' }}>*</span></label>
                    <input
                      type="number"
                      placeholder="e.g. 28"
                      value={form.age !== undefined && form.age !== null ? form.age : ''}
                      onChange={e => setForm({ ...form, age: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Gender <span style={{ color: '#EF4444' }}>*</span></label>
                    <select value={form.gender} onChange={e => setForm({ ...form, gender: e.target.value })} required>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Non-binary">Non-binary</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Fitness Level <span style={{ color: '#EF4444' }}>*</span></label>
                    <select value={form.fitness_level} onChange={e => setForm({ ...form, fitness_level: e.target.value })} required>
                      <option value="Beginner">Beginner</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                      <option value="Elite">Elite</option>
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group" style={{ flex: '0 0 calc(50% - 6px)', maxWidth: 'calc(50% - 6px)' }}>
                    <label>Experience (Years) <span style={{ color: '#EF4444' }}>*</span></label>
                    <input type="number" min="0" max="60" placeholder="e.g. 5" value={form.experience} onChange={e => setForm({ ...form, experience: e.target.value })} required />
                  </div>
                </div>

                <div className="form-group">
                  <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Affiliation / Surf School <span style={{ color: '#EF4444' }}>*</span></span>
                    {selected && selected.is_active !== false && (
                      <span style={{ fontSize: '11px', color: '#D97706', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        🔒 Active (Locked)
                      </span>
                    )}
                  </label>
                  {!isSuperAdmin && currentSchool ? (
                    <select
                      value={currentSchool}
                      disabled
                      style={{ background: '#F8FAFC', color: '#0F172A', fontWeight: 700, cursor: 'not-allowed', opacity: 0.9 }}
                      required
                    >
                      <option value={currentSchool}>🏫 {currentSchool}</option>
                    </select>
                  ) : (
                    (() => {
                      const selSch = (selected?.school || '').trim();
                      const selIsAff = Boolean(selSch && selSch.toLowerCase() !== 'individual / freelance coach');
                      const isSelLocked = Boolean(selected && selIsAff && selected.is_active !== false);
                      return (
                        <>
                          <select
                            value={form.school || 'Individual / Freelance Coach'}
                            disabled={isSelLocked}
                            style={isSelLocked ? { background: '#F1F5F9', color: '#64748B', cursor: 'not-allowed' } : {}}
                            onChange={e => {
                              const chosen = e.target.value;
                              const isAff = chosen && chosen !== 'Individual / Freelance Coach';
                              setForm({
                                ...form,
                                school: chosen,
                                location: isAff ? (getSchoolLocation(chosen) || form.location) : ''
                              });
                            }}
                            required
                          >
                            <option value="Individual / Freelance Coach">👤 Individual / Freelance Coach (Independent)</option>
                            {schoolsList.filter(s => s !== 'Individual / Freelance Coach').map(s => (
                              <option key={s} value={s}>🏫 {s}</option>
                            ))}
                          </select>
                          {isSelLocked && (
                            <p style={{ margin: '4px 0 0 0', fontSize: '11px', color: '#B45309', fontWeight: 500 }}>
                              Active coaches cannot switch schools. Toggle to Inactive on the coach card to allow school change.
                            </p>
                          )}
                        </>
                      );
                    })()
                  )}
                </div>

                <div className="form-group">
                  <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Location / Region <span style={{ color: '#EF4444' }}>*</span></span>
                    {isCoachSchoolAffiliated && (
                      <span style={{ fontSize: '11px', color: '#0F766E', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        🔒 Locked to School Location
                      </span>
                    )}
                  </label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      type="text"
                      placeholder={isCoachSchoolAffiliated ? 'School location...' : 'e.g. North Shore, Oahu'}
                      value={isCoachSchoolAffiliated ? (getSchoolLocation(effectiveCoachSchool) || form.location || '') : (form.location || '')}
                      onChange={e => setForm({ ...form, location: e.target.value })}
                      readOnly={isCoachSchoolAffiliated}
                      disabled={isCoachSchoolAffiliated}
                      required={!isCoachSchoolAffiliated}
                      style={isCoachSchoolAffiliated ? {
                        background: '#F1F5F9',
                        color: '#334155',
                        borderColor: '#CBD5E1',
                        fontWeight: 600,
                        cursor: 'not-allowed',
                        paddingRight: '36px'
                      } : {}}
                    />
                    {isCoachSchoolAffiliated && (
                      <span
                        style={{
                          position: 'absolute',
                          right: '12px',
                          color: '#64748B',
                          fontSize: '14px',
                          pointerEvents: 'none'
                        }}
                        title="Location is locked to the affiliated surf school"
                      >
                        🔒
                      </span>
                    )}
                  </div>
                  {isCoachSchoolAffiliated ? (
                    <small style={{ color: '#0F766E', fontSize: '11.5px', marginTop: '3px', display: 'block', fontWeight: 600 }}>
                      🔒 Location locked to <strong>{effectiveCoachSchool}</strong>'s registered school location.
                    </small>
                  ) : (
                    <small style={{ color: '#64748B', fontSize: '11.5px', marginTop: '3px', display: 'block' }}>
                      Enter coach's primary region or location.
                    </small>
                  )}
                </div>

                <div className="form-group">
                  <label>Certifications (comma separated) <span style={{ color: '#EF4444' }}>*</span></label>
                  <input type="text" placeholder="ISA Level 2, Surf Coach Safety" value={form.certifications} onChange={e => setForm({ ...form, certifications: e.target.value })} required />
                </div>

                <div className="form-group">
                  <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <span>Languages Spoken <span style={{ color: '#EF4444' }}>*</span></span>
                    <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 500 }}>Select tags or type below</span>
                  </label>

                  {/* Selected Language Chips */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px', minHeight: '34px', padding: '6px 8px', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', alignItems: 'center' }}>
                    {(Array.isArray(form.languages) ? form.languages : (form.languages ? String(form.languages).split(',').map(l => l.trim()).filter(Boolean) : [])).map((lang, idx) => (
                      <span key={idx} style={{ background: '#0D9488', color: '#FFF', fontSize: '12px', fontWeight: 700, padding: '3px 10px', borderRadius: '14px', display: 'inline-flex', alignItems: 'center', gap: '6px', boxShadow: '0 1px 3px rgba(13, 148, 136, 0.2)' }}>
                        {lang}
                        <button
                          type="button"
                          onClick={() => {
                            const currentLangs = Array.isArray(form.languages) ? form.languages : (form.languages ? String(form.languages).split(',').map(l => l.trim()).filter(Boolean) : []);
                            const updated = currentLangs.filter((_, i) => i !== idx);
                            setForm({ ...form, languages: updated });
                          }}
                          style={{ background: 'none', border: 'none', color: '#FFF', cursor: 'pointer', padding: 0, fontSize: '12px', fontWeight: 800, lineHeight: 1 }}
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                    {(!form.languages || (Array.isArray(form.languages) && form.languages.length === 0)) && (
                      <span style={{ fontSize: '12px', color: '#94A3B8', fontStyle: 'italic', padding: '2px 4px' }}>No languages selected yet</span>
                    )}
                  </div>

                  {/* Quick Select Preset Buttons */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '8px' }}>
                    {['English', 'Tamil', 'Hindi', 'Spanish', 'French', 'German', 'Portuguese', 'Japanese', 'Malayalam', 'Telugu'].map(preset => {
                      const currentLangs = Array.isArray(form.languages) ? form.languages : (form.languages ? String(form.languages).split(',').map(l => l.trim()).filter(Boolean) : []);
                      const isSelected = currentLangs.some(l => l.toLowerCase() === preset.toLowerCase());
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            let updated;
                            if (isSelected) {
                              updated = currentLangs.filter(l => l.toLowerCase() !== preset.toLowerCase());
                            } else {
                              updated = [...currentLangs, preset];
                            }
                            setForm({ ...form, languages: updated });
                          }}
                          style={{
                            background: isSelected ? 'rgba(13, 148, 136, 0.15)' : '#F1F5F9',
                            color: isSelected ? '#0D9488' : '#475569',
                            border: `1px solid ${isSelected ? '#0D9488' : '#CBD5E1'}`,
                            fontSize: '11.5px',
                            fontWeight: 700,
                            padding: '4px 9px',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          {isSelected ? `✓ ${preset}` : `+ ${preset}`}
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Language Type & Add Input */}
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      type="text"
                      placeholder="Type another language (e.g. Italian)..."
                      value={customLangInput}
                      onChange={e => setCustomLangInput(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (customLangInput.trim()) {
                            const currentLangs = Array.isArray(form.languages) ? form.languages : (form.languages ? String(form.languages).split(',').map(l => l.trim()).filter(Boolean) : []);
                            if (!currentLangs.some(l => l.toLowerCase() === customLangInput.trim().toLowerCase())) {
                              setForm({ ...form, languages: [...currentLangs, customLangInput.trim()] });
                            }
                            setCustomLangInput('');
                          }
                        }
                      }}
                      style={{ flex: 1, fontSize: '13px' }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customLangInput.trim()) {
                          const currentLangs = Array.isArray(form.languages) ? form.languages : (form.languages ? String(form.languages).split(',').map(l => l.trim()).filter(Boolean) : []);
                          if (!currentLangs.some(l => l.toLowerCase() === customLangInput.trim().toLowerCase())) {
                            setForm({ ...form, languages: [...currentLangs, customLangInput.trim()] });
                          }
                          setCustomLangInput('');
                        }
                      }}
                      style={{ background: '#0D9488', color: '#FFF', border: 'none', borderRadius: '8px', padding: '0 14px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      + Add
                    </button>
                  </div>
                </div>

                <div className="form-group">
                  <label>Biography <span style={{ color: '#EF4444' }}>*</span></label>
                  <textarea placeholder="Quick bio for students..." value={form.biography || ''} onChange={e => setForm({ ...form, biography: e.target.value })} rows={3} required />
                </div>

                <div className="form-actions">
                  <button type="button" className="btn-cancel" onClick={() => { setShowAddModal(false); setSelected(null); setPhotoPreview(''); }}>Cancel</button>
                  <button type="submit" className="btn-save" disabled={saving || uploadingPhoto}>
                    {uploadingPhoto ? 'Uploading Photo...' : (saving ? 'Saving...' : 'Save Instructor')}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* LEAVE REQUESTS POPUP MODAL FOR SCHOOL ADMIN */}
        {showLeaveModal && (
          <div
            className="im-modal-overlay"
            onClick={() => setShowLeaveModal(false)}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(5, 11, 26, 0.65)',
              backdropFilter: 'blur(6px)',
              zIndex: 9990,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px',
              animation: 'imFadeIn 0.2s ease-out'
            }}
          >
            <div
              className="im-leave-modal"
              onClick={(e) => e.stopPropagation()}
              style={{
                maxWidth: '1060px',
                width: '96%',
                height: '88vh',
                maxHeight: '88vh',
                minHeight: '88vh',
                backgroundColor: '#F8FAFC',
                borderRadius: '24px',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
                border: '1px solid #E2E8F0',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden'
              }}
            >
              {/* Modal Header */}
              <div
                style={{
                  padding: '20px 28px',
                  backgroundColor: '#FFFFFF',
                  borderBottom: '1px solid #E2E8F0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexShrink: 0
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div
                    style={{
                      width: '46px',
                      height: '46px',
                      borderRadius: '14px',
                      background: 'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)',
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '22px',
                      boxShadow: '0 4px 12px rgba(13, 148, 136, 0.25)'
                    }}
                  >
                    📅
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>
                        Instructor Leave Requests
                      </h2>
                      {pendingLeavesCount > 0 && (
                        <span
                          style={{
                            background: '#FEE2E2',
                            color: '#DC2626',
                            fontSize: '12px',
                            fontWeight: 800,
                            padding: '2px 9px',
                            borderRadius: '8px',
                            border: '1px solid #FECDD3'
                          }}
                        >
                          {pendingLeavesCount} Pending
                        </span>
                      )}
                    </div>
                    <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748B' }}>
                      Monthly calendar & approval management for instructor leaves.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowLeaveModal(false)}
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    backgroundColor: '#F8FAFC',
                    color: '#64748B',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    fontSize: '18px',
                    fontWeight: 700,
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#EF4444';
                    e.currentTarget.style.color = '#FFFFFF';
                    e.currentTarget.style.borderColor = '#EF4444';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = '#F8FAFC';
                    e.currentTarget.style.color = '#64748B';
                    e.currentTarget.style.borderColor = '#E2E8F0';
                  }}
                >
                  ✕
                </button>
              </div>

              {/* Modal Scrollable Body */}
              <div
                style={{
                  padding: '22px 26px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '18px',
                  flex: 1,
                  minHeight: 0
                }}
              >
                {/* 1. Month Navigation & View Toggle Bar */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                    backgroundColor: '#FFFFFF',
                    padding: '14px 18px',
                    borderRadius: '16px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.02)'
                  }}
                >
                  {/* Month Navigation */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      title="Previous Month"
                      style={{
                        padding: '8px 14px',
                        borderRadius: '10px',
                        border: '1px solid #CBD5E1',
                        background: '#F8FAFC',
                        color: '#334155',
                        fontWeight: 700,
                        fontSize: '13px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        transition: 'all 0.15s'
                      }}
                    >
                      ◀ Prev
                    </button>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '18px', fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>
                        {MONTH_NAMES[selectedMonth]} {selectedYear}
                      </span>
                      {isCurrentMonth ? (
                        <span
                          style={{
                            background: '#DCFCE7',
                            color: '#15803D',
                            fontSize: '11px',
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: '12px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#16A34A' }} />
                          Current Month
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={handleCurrentMonth}
                          style={{
                            background: '#F1F5F9',
                            color: '#0F766E',
                            border: '1px solid #CCFBF1',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            padding: '4px 10px',
                            borderRadius: '10px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          📍 Jump to Current Month
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleNextMonth}
                      title="Next Month"
                      style={{
                        padding: '8px 14px',
                        borderRadius: '10px',
                        border: '1px solid #CBD5E1',
                        background: '#F8FAFC',
                        color: '#334155',
                        fontWeight: 700,
                        fontSize: '13px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        transition: 'all 0.15s'
                      }}
                    >
                      Next ▶
                    </button>
                  </div>

                  {/* View Mode Switcher + Refresh */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ display: 'inline-flex', background: '#F1F5F9', padding: '3px', borderRadius: '12px', border: '1px solid #E2E8F0' }}>
                      <button
                        type="button"
                        onClick={() => setLeaveViewMode('list')}
                        style={{
                          padding: '7px 15px',
                          borderRadius: '9px',
                          border: 'none',
                          background: leaveViewMode === 'list' ? '#FFFFFF' : 'transparent',
                          color: leaveViewMode === 'list' ? '#0F172A' : '#64748B',
                          fontWeight: leaveViewMode === 'list' ? 800 : 600,
                          fontSize: '12.5px',
                          cursor: 'pointer',
                          boxShadow: leaveViewMode === 'list' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          transition: 'all 0.15s'
                        }}
                      >
                        <span>📋</span>
                        <span>List View ({currentMonthLeaves.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLeaveViewMode(prev => prev === 'calendar' ? 'list' : 'calendar')}
                        style={{
                          padding: '7px 15px',
                          borderRadius: '9px',
                          border: 'none',
                          background: leaveViewMode === 'calendar' ? '#0D9488' : 'transparent',
                          color: leaveViewMode === 'calendar' ? '#FFFFFF' : '#64748B',
                          fontWeight: leaveViewMode === 'calendar' ? 800 : 600,
                          fontSize: '12.5px',
                          cursor: 'pointer',
                          boxShadow: leaveViewMode === 'calendar' ? '0 2px 6px rgba(13, 148, 136, 0.3)' : 'none',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          transition: 'all 0.15s'
                        }}
                      >
                        <span>📅</span>
                        <span>{leaveViewMode === 'calendar' ? '✕ Close Calendar' : 'Open Calendar'}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={fetchLeaveRequests}
                      style={{
                        padding: '8px 12px',
                        borderRadius: '10px',
                        border: '1px solid #CBD5E1',
                        background: '#FFFFFF',

                        boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)',
                        cursor: 'pointer',
                        fontSize: '13px',
                        fontWeight: 600,
                        color: '#475569',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                      title="Refresh leaves"
                    >
                      🔄
                    </button>
                  </div>
                </div>

                {/* 2. Month Metric Summary Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
                  <div style={{
                    background: '#FFFFFF',

                    boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '12px'
                  }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(15, 23, 42, 0.06)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
                      📋
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{MONTH_NAMES[selectedMonth]} Total</div>
                      <div style={{ fontSize: '22px', fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>{currentMonthLeaves.length}</div>
                    </div>
                  </div>

                  <div style={{
                    background: '#FFFFFF',

                    boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)', border: '1px solid #FDE68A', borderRadius: '14px', padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '12px'
                  }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#FEF3C7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', color: '#D97706' }}>
                      ⏳
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', fontWeight: 700, color: '#D97706', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Pending Review</div>
                      <div style={{ fontSize: '22px', fontWeight: 800, color: '#B45309', fontFamily: 'Outfit, sans-serif' }}>{pendingLeavesCount}</div>
                    </div>
                  </div>

                  <div style={{
                    background: '#FFFFFF',

                    boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)', border: '1px solid #A7F3D0', borderRadius: '14px', padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '12px'
                  }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#DCFCE7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', color: '#10B981' }}>
                      ✅
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', fontWeight: 700, color: '#15803D', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Approved</div>
                      <div style={{ fontSize: '22px', fontWeight: 800, color: '#166534', fontFamily: 'Outfit, sans-serif' }}>{monthApprovedCount}</div>
                    </div>
                  </div>

                  <div style={{
                    background: '#FFFFFF',

                    boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)', border: '1px solid #FECDD3', borderRadius: '14px', padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '12px'
                  }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#FFE4E6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', color: '#F43F5E' }}>
                      ❌
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', fontWeight: 700, color: '#BE123C', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Rejected</div>
                      <div style={{ fontSize: '22px', fontWeight: 800, color: '#9F1239', fontFamily: 'Outfit, sans-serif' }}>{monthRejectedCount}</div>
                    </div>
                  </div>
                </div>

                {/* 3. CALENDAR VIEW MODE */}
                {leaveViewMode === 'calendar' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1, minHeight: 0 }}>
                    {/* Calendar Grid Container */}
                    <div
                      style={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '18px',
                        padding: '18px',
                        boxShadow: '0 2px 10px rgba(0,0,0,0.02)'
                      }}
                    >
                      {/* Calendar Header with Close Button */}
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '14px',
                          paddingBottom: '10px',
                          borderBottom: '1px solid #F1F5F9'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '13.5px', fontWeight: 800, color: '#0F172A' }}>
                            📅 Monthly Calendar Schedule
                          </span>
                          <span style={{ fontSize: '12px', color: '#64748B' }}>
                            (Click any day cell to view or filter coaches)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setLeaveViewMode('list')}
                          style={{
                            padding: '6px 14px',
                            borderRadius: '9px',
                            border: '1px solid #CBD5E1',
                            background: '#F8FAFC',
                            color: '#475569',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            transition: 'all 0.15s'
                          }}
                        >
                          ✕ Close Calendar
                        </button>
                      </div>

                      {/* Days of Week Header */}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(7, 1fr)',
                          gap: '6px',
                          marginBottom: '8px',
                          textAlign: 'center'
                        }}
                      >
                        {DAYS_OF_WEEK.map(d => (
                          <div
                            key={d}
                            style={{
                              padding: '8px 4px',
                              fontSize: '12px',
                              fontWeight: 800,
                              color: '#64748B',
                              textTransform: 'uppercase',
                              letterSpacing: '0.05em'
                            }}
                          >
                            {d}
                          </div>
                        ))}
                      </div>

                      {/* 7-Column Day Grid */}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(7, 1fr)',
                          gap: '6px'
                        }}
                      >
                        {calendarCells.map((cell, idx) => {
                          const isSelected = selectedCalendarDate === cell.dateStr;
                          const hasLeaves = cell.leaves && cell.leaves.length > 0;

                          return (
                            <div
                              key={`${cell.dateStr}-${idx}`}
                              onClick={() => {
                                setSelectedCalendarDate(isSelected ? null : cell.dateStr);
                              }}
                              style={{
                                minHeight: '76px',
                                padding: '8px 7px',
                                borderRadius: '12px',
                                border: isSelected
                                  ? '2px solid #0D9488'
                                  : (cell.isToday ? '1.5px solid #0D9488' : '1px solid #E2E8F0'),
                                backgroundColor: isSelected
                                  ? '#F0FDFA'
                                  : (cell.isCurrentMonth ? '#FFFFFF' : '#F8FAFC'),
                                opacity: cell.isCurrentMonth ? 1 : 0.5,
                                cursor: 'pointer',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '4px',
                                transition: 'all 0.15s ease',
                                boxShadow: isSelected ? '0 0 0 3px rgba(13, 148, 136, 0.15)' : 'none'
                              }}
                              onMouseEnter={(e) => {
                                if (!isSelected) {
                                  e.currentTarget.style.borderColor = '#94A3B8';
                                  e.currentTarget.style.backgroundColor = '#F8FAFC';
                                }
                              }}
                              onMouseLeave={(e) => {
                                if (!isSelected) {
                                  e.currentTarget.style.borderColor = cell.isToday ? '#0D9488' : '#E2E8F0';
                                  e.currentTarget.style.backgroundColor = cell.isCurrentMonth ? '#FFFFFF' : '#F8FAFC';
                                }
                              }}
                            >
                              {/* Day Number and Today Indicator */}
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: cell.isToday ? '24px' : 'auto',
                                    height: cell.isToday ? '24px' : 'auto',
                                    borderRadius: cell.isToday ? '50%' : '0',
                                    backgroundColor: cell.isToday ? '#0D9488' : 'transparent',
                                    color: cell.isToday ? '#FFFFFF' : (cell.isCurrentMonth ? '#0F172A' : '#94A3B8'),
                                    fontWeight: cell.isToday ? 800 : (cell.isCurrentMonth ? 700 : 500),
                                    fontSize: '13px'
                                  }}
                                >
                                  {cell.dayNum}
                                </span>

                                {hasLeaves && (
                                  <span
                                    style={{
                                      fontSize: '10px',
                                      fontWeight: 800,
                                      padding: '1px 5px',
                                      borderRadius: '6px',
                                      background: '#0F172A',
                                      color: '#FFFFFF'
                                    }}
                                  >
                                    {cell.leaves.length}
                                  </span>
                                )}
                              </div>

                              {/* Leave Chips inside Day */}
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', marginTop: '2px', overflow: 'hidden' }}>
                                {cell.leaves.slice(0, 2).map((l, lIdx) => {
                                  const st = (l.status || '').toLowerCase();
                                  const isApp = st === 'approved';
                                  const isRej = st === 'rejected';

                                  return (
                                    <div
                                      key={`${l.id}-${lIdx}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setChangeApprovalLeave(l);
                                      }}
                                      title={`${l.instructor_name || 'Coach'} (${l.leave_type}) - Click to manage`}
                                      style={{
                                        fontSize: '10.5px',
                                        fontWeight: 700,
                                        padding: '2px 5px',
                                        borderRadius: '6px',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        cursor: 'pointer',
                                        background: isApp ? '#DCFCE7' : (isRej ? '#FEE2E2' : '#FEF3C7'),
                                        color: isApp ? '#15803D' : (isRej ? '#991B1B' : '#B45309'),
                                        border: `1px solid ${isApp ? '#BBF7D0' : (isRej ? '#FECDD3' : '#FDE68A')}`,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '3px'
                                      }}
                                    >
                                      <span>{isApp ? '✓' : (isRej ? '✕' : '⏳')}</span>
                                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        {(l.instructor_name || 'Coach').split(' ')[0]}
                                      </span>
                                    </div>
                                  );
                                })}

                                {cell.leaves.length > 2 && (
                                  <div
                                    style={{
                                      fontSize: '9.5px',
                                      color: '#64748B',
                                      fontWeight: 700,
                                      textAlign: 'center',
                                      padding: '1px'
                                    }}
                                  >
                                    +{cell.leaves.length - 2} more
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Section Below Calendar: Selected Day or Month Full List */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '10px'
                        }}
                      >
                        <div>
                          {selectedCalendarDate ? (
                            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span>📅 Leaves for {selectedCalendarDate}</span>
                              <span style={{ fontSize: '13px', background: '#E2E8F0', padding: '2px 8px', borderRadius: '10px', color: '#334155' }}>
                                {calendarCells.find(c => c.dateStr === selectedCalendarDate)?.leaves?.length || 0} found
                              </span>
                            </h3>
                          ) : (
                            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#0F172A' }}>
                              All Requests in {MONTH_NAMES[selectedMonth]} {selectedYear} ({currentMonthLeaves.length})
                            </h3>
                          )}
                          <p style={{ margin: '2px 0 0 0', fontSize: '12.5px', color: '#64748B' }}>
                            {selectedCalendarDate
                              ? 'Showing leaves active on this specific date. Click "Show All" to view entire month.'
                              : 'Select any day on the calendar above to inspect coaches on leave.'}
                          </p>
                        </div>

                        {selectedCalendarDate && (
                          <button
                            type="button"
                            onClick={() => setSelectedCalendarDate(null)}
                            style={{
                              padding: '6px 12px',
                              borderRadius: '8px',
                              border: '1px solid #CBD5E1',
                              background: '#FFFFFF',

                              boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)',
                              color: '#475569',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            ✕ Show All {MONTH_NAMES[selectedMonth]} Requests
                          </button>
                        )}
                      </div>

                      {/* Leaves Rendering for Calendar View */}
                      {leaveLoading ? (
                        <div className="db-loading"><div className="db-spinner" /></div>
                      ) : selectedCalendarDate ? (
                        (() => {
                          const dayLeaves = calendarCells.find(c => c.dateStr === selectedCalendarDate)?.leaves || [];
                          if (dayLeaves.length === 0) {
                            return (
                              <div style={{
                                background: '#FFFFFF',

                                boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)', border: '1px dashed #CBD5E1', borderRadius: '14px', padding: '36px 20px', textAlign: 'center', color: '#64748B'
                              }}>
                                <div style={{ fontSize: '32px', marginBottom: '8px' }}>🏖️</div>
                                <h4 style={{ margin: '0 0 4px 0', color: '#0F172A', fontSize: '15px', fontWeight: 700 }}>No Leaves on {selectedCalendarDate}</h4>
                                <p style={{ margin: 0, fontSize: '13px' }}>All coaches are available on this date.</p>
                              </div>
                            );
                          }
                          return (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                              {dayLeaves.map(leave => renderLeaveCard(leave))}
                            </div>
                          );
                        })()
                      ) : currentMonthLeaves.length === 0 ? (
                        <div style={{
                          background: '#FFFFFF',

                          boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)', border: '1px dashed #CBD5E1', borderRadius: '14px', padding: '40px 20px', textAlign: 'center', color: '#64748B'
                        }}>
                          <div style={{ fontSize: '36px', marginBottom: '8px' }}>🏖️</div>
                          <h4 style={{ margin: '0 0 4px 0', color: '#0F172A', fontSize: '16px', fontWeight: 700 }}>No Leaves in {MONTH_NAMES[selectedMonth]} {selectedYear}</h4>
                          <p style={{ margin: 0, fontSize: '13px' }}>No coach leave applications recorded for this month. Use ◀ / ▶ to browse other months.</p>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                          {currentMonthLeaves.map(leave => renderLeaveCard(leave))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 4. LIST VIEW MODE */}
                {leaveViewMode === 'list' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1, minHeight: 0 }}>
                    {/* Filter and Search Bar */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '14px',
                        flexWrap: 'wrap',
                        background: '#FFFFFF',

                        boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)',
                        padding: '12px 16px',
                        borderRadius: '14px',
                        border: '1px solid #E2E8F0'
                      }}
                    >
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                        {['All', 'Pending', 'Approved', 'Rejected'].map(st => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setLeaveFilterStatus(st)}
                            style={{
                              padding: '7px 14px',
                              borderRadius: '10px',
                              border: '1px solid',
                              borderColor: leaveFilterStatus === st ? '#0F172A' : '#E2E8F0',
                              background: leaveFilterStatus === st ? '#0F172A' : '#F8FAFC',
                              color: leaveFilterStatus === st ? '#FFFFFF' : '#475569',
                              fontWeight: 700,
                              fontSize: '12.5px',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            {st === 'All' ? `All (${currentMonthLeaves.length})` : st}
                            {st === 'Pending' && pendingLeavesCount > 0 && ` (${pendingLeavesCount})`}
                            {st === 'Approved' && monthApprovedCount > 0 && ` (${monthApprovedCount})`}
                            {st === 'Rejected' && monthRejectedCount > 0 && ` (${monthRejectedCount})`}
                          </button>
                        ))}

                        {/* Open Calendar button directly in toolbar */}
                        <button
                          type="button"
                          onClick={() => setLeaveViewMode('calendar')}
                          style={{
                            padding: '7px 14px',
                            borderRadius: '10px',
                            border: '1.5px solid #0D9488',
                            background: '#F0FDFA',
                            color: '#0F766E',
                            fontWeight: 700,
                            fontSize: '12.5px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            boxShadow: '0 1px 3px rgba(13, 148, 136, 0.1)',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <span>📅</span>
                          <span>Open Calendar</span>
                        </button>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, maxWidth: '340px', minWidth: '220px' }}>
                        <input
                          type="text"
                          placeholder="Search coach, leave type, reason..."
                          value={leaveSearch}
                          onChange={(e) => setLeaveSearch(e.target.value)}
                          style={{
                            width: '100%',
                            padding: '8px 12px',
                            borderRadius: '10px',
                            border: '1.5px solid #CBD5E1',
                            fontSize: '13px',
                            outline: 'none',
                            fontFamily: 'inherit'
                          }}
                        />
                      </div>
                    </div>

                    {/* List Content */}
                    {leaveLoading ? (
                      <div className="db-loading"><div className="db-spinner" /></div>
                    ) : filteredLeaves.length === 0 ? (
                      <div style={{
                        background: '#FFFFFF',

                        boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)',
                        border: '1px dashed #CBD5E1',
                        borderRadius: '16px',
                        padding: '40px 20px',
                        textAlign: 'center',
                        color: '#64748B',
                        flex: 1,
                        minHeight: '260px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}>
                        <div style={{ fontSize: '42px', marginBottom: '10px' }}>🏖️</div>
                        <h4 style={{ margin: '0 0 6px 0', color: '#0F172A', fontSize: '17px', fontWeight: 700 }}>No Requests Found</h4>
                        <p style={{ margin: 0, fontSize: '13px' }}>
                          {leaveFilterStatus !== 'All'
                            ? `No ${leaveFilterStatus.toLowerCase()} requests in ${MONTH_NAMES[selectedMonth]} ${selectedYear}.`
                            : `No leave applications recorded in ${MONTH_NAMES[selectedMonth]} ${selectedYear}.`}
                        </p>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {filteredLeaves.map(leave => renderLeaveCard(leave))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── COACH SESSION RECORD & HISTORY MODAL ── */}
        {showSessionRecordModal && (() => {
          const sessionBelongsToCoach = (sess, coach) => {
            if (!sess || !coach) return false;
            const cId = Number(coach.id);
            if (sess.instructor_id && Number(sess.instructor_id) === cId) return true;
            if (Array.isArray(sess.instructor_ids) && sess.instructor_ids.some(idVal => Number(idVal) === cId)) return true;
            const cName = (coach.name || '').trim().toLowerCase();
            if (!cName) return false;
            if (Array.isArray(sess.instructors_list) && sess.instructors_list.some(n => (n || '').trim().toLowerCase() === cName)) return true;
            if ((sess.instructor || '').split(',').some(n => n.trim().toLowerCase() === cName)) return true;
            if ((sess.instructor_name || '').trim().toLowerCase() === cName) return true;
            return false;
          };

          const rosterCoaches = instructors.filter(i => {
            if ((i.approval_status || '').toLowerCase() === 'pending') return false;
            const iId = i.id ? String(i.id) : '';
            const iEmail = (i.email || '').toLowerCase().trim();
            if (iId && pendingCoachIdentifiers.ids.has(iId)) return false;
            if (iEmail && pendingCoachIdentifiers.emails.has(iEmail)) return false;
            if (!isSuperAdmin && currentSchool) {
              const iSchool = (i.school || '').toLowerCase().trim();
              if (iSchool && iSchool !== currentSchool.toLowerCase().trim()) return false;
            }
            return true;
          });

          const nowDate = new Date();
          const todayOnly = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
          let effectiveFrom = sessionRecordFromDate ? parseLocalDateOnly(sessionRecordFromDate) : null;
          let effectiveTo = sessionRecordToDate ? parseLocalDateOnly(sessionRecordToDate) : null;

          if (sessionRecordDatePreset === 'today') {
            effectiveFrom = todayOnly;
            effectiveTo = todayOnly;
          } else if (sessionRecordDatePreset === '7days') {
            const sevenAgo = new Date(todayOnly);
            sevenAgo.setDate(sevenAgo.getDate() - 6);
            effectiveFrom = sevenAgo;
            effectiveTo = todayOnly;
          } else if (sessionRecordDatePreset === 'month') {
            effectiveFrom = new Date(nowDate.getFullYear(), nowDate.getMonth(), 1);
            effectiveTo = new Date(nowDate.getFullYear(), nowDate.getMonth() + 1, 0);
          }

          const dateFilteredSessions = groupedSessionRecords.filter(s => {
            if (!effectiveFrom && !effectiveTo) return true;
            const d = parseLocalDateOnly(s.date);
            if (!d) return false;
            if (effectiveFrom && d < effectiveFrom) return false;
            if (effectiveTo && d > effectiveTo) return false;
            return true;
          });

          const coachStatsList = rosterCoaches
            .map(coach => {
              const coachSessions = dateFilteredSessions.filter(s => sessionBelongsToCoach(s, coach));
              const completedCount = coachSessions.filter(s => (s.status || '').toLowerCase() === 'completed').length;
              const upcomingCount = coachSessions.filter(s => {
                const st = (s.status || '').toLowerCase();
                return st === 'upcoming' || st === 'scheduled';
              }).length;
              const pendingReviewCount = coachSessions.filter(s => (s.status || '').toLowerCase() === 'pending for review').length;
              const uniqueStudentsSet = new Set();
              coachSessions.forEach(s => {
                (s.students || []).forEach(stName => {
                  const clean = (stName || '').trim().toLowerCase();
                  if (clean) uniqueStudentsSet.add(clean);
                });
              });
              return {
                coach,
                sessions: coachSessions,
                totalCount: coachSessions.length,
                completedCount,
                upcomingCount,
                pendingReviewCount,
                uniqueStudents: uniqueStudentsSet.size
              };
            })
            .sort((a, b) => b.totalCount - a.totalCount || (a.coach.name || '').localeCompare(b.coach.name || ''));

          const selectedCoachObj = selectedSessionCoachId === 'all'
            ? null
            : coachStatsList.find(cs => String(cs.coach.id) === String(selectedSessionCoachId));

          const baseHistorySessions = selectedCoachObj
            ? selectedCoachObj.sessions
            : dateFilteredSessions;

          const q = sessionRecordSearch.trim().toLowerCase();
          const filteredHistory = baseHistorySessions
            .filter(s => {
              if (sessionRecordStatusFilter !== 'All') {
                const st = (s.status || '').toLowerCase();
                if (sessionRecordStatusFilter === 'Completed' && st !== 'completed') return false;
                if (sessionRecordStatusFilter === 'Upcoming' && st !== 'upcoming' && st !== 'scheduled') return false;
                if (sessionRecordStatusFilter === 'Pending for Review' && st !== 'pending for review') return false;
              }
              if (!q) return true;
              const haystack = [
                s.date,
                s.time,
                s.instructor,
                s.instructor_name,
                ...(Array.isArray(s.instructors_list) ? s.instructors_list : []),
                s.student_name,
                ...(Array.isArray(s.students) ? s.students : []),
                s.level,
                s.type,
                s.location,
                s.group_name,
                s.status,
                s.attendance
              ].filter(Boolean).join(' ').toLowerCase();
              return haystack.includes(q);
            })
            .sort((a, b) => {
              const dA = parseLocalDateOnly(a.date)?.getTime() || 0;
              const dB = parseLocalDateOnly(b.date)?.getTime() || 0;
              if (dA !== dB) return dB - dA;
              return (Number(b.id) || 0) - (Number(a.id) || 0);
            });

          const totalCompletedAll = dateFilteredSessions.filter(s => (s.status || '').toLowerCase() === 'completed' || (s.attendance || '').toLowerCase() === 'present').length;

          return (
            <div
              className="im-modal-overlay"
              onClick={() => setShowSessionRecordModal(false)}
              style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(5, 11, 26, 0.65)',
                backdropFilter: 'blur(6px)',
                zIndex: 9990,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '20px',
                animation: 'imFadeIn 0.2s ease-out'
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  maxWidth: '1160px',
                  width: '96%',
                  height: '88vh',
                  maxHeight: '88vh',
                  backgroundColor: '#F8FAFC',
                  borderRadius: '24px',
                  boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
                  border: '1px solid #E2E8F0',
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden'
                }}
              >
                {/* Modal Header */}
                <div
                  style={{
                    padding: '20px 28px',
                    backgroundColor: '#FFFFFF',
                    borderBottom: '1px solid #E2E8F0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexShrink: 0,
                    gap: '12px',
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <div
                      style={{
                        width: '46px',
                        height: '46px',
                        borderRadius: '14px',
                        background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '22px',
                        boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)'
                      }}
                    >
                      🏄
                    </div>
                    <div>
                      <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>
                        Coach Session Record
                      </h2>
                      <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748B' }}>
                        Total sessions count and complete session history for every coach.
                      </p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <button
                      type="button"
                      onClick={fetchSessionRecords}
                      disabled={sessionRecordLoading}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '10px',
                        border: '1px solid #CBD5E1',
                        background: '#FFFFFF',
                        color: '#0F172A',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        cursor: sessionRecordLoading ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {sessionRecordLoading ? 'Refreshing...' : '↻ Refresh'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSessionRecordModal(false)}
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '10px',
                        border: '1px solid #E2E8F0',
                        background: '#F8FAFC',
                        color: '#475569',
                        fontSize: '16px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {/* Summary KPI Strip */}
                <div
                  style={{
                    padding: '14px 28px',
                    backgroundColor: '#FFFFFF',
                    borderBottom: '1px solid #E2E8F0',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                    gap: '12px',
                    flexShrink: 0
                  }}
                >
                  <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '10px 14px' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Total Coaches</div>
                    <div style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A', marginTop: '2px' }}>{coachStatsList.length}</div>
                  </div>
                  <div style={{ background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '12px', padding: '10px 14px' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#0369A1', textTransform: 'uppercase' }}>Total Sessions</div>
                    <div style={{ fontSize: '20px', fontWeight: 800, color: '#0369A1', marginTop: '2px' }}>{dateFilteredSessions.length}</div>
                  </div>
                  <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '12px', padding: '10px 14px' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#15803D', textTransform: 'uppercase' }}>Completed</div>
                    <div style={{ fontSize: '20px', fontWeight: 800, color: '#15803D', marginTop: '2px' }}>{totalCompletedAll}</div>
                  </div>
                  <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '12px', padding: '10px 14px' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#B45309', textTransform: 'uppercase' }}>Showing History</div>
                    <div style={{ fontSize: '20px', fontWeight: 800, color: '#B45309', marginTop: '2px' }}>{filteredHistory.length}</div>
                  </div>
                </div>

                {/* Body: Left Coach Roster Counts + Right Session History */}
                <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '320px 1fr', minHeight: 0, overflow: 'hidden' }}>
                  {/* Left Sidebar: Every Coach & Their Total Sessions */}
                  <div style={{ borderRight: '1px solid #E2E8F0', backgroundColor: '#FFFFFF', overflowY: 'auto', padding: '14px' }}>
                    <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '10px', paddingLeft: '4px' }}>
                      Coaches ({coachStatsList.length})
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedSessionCoachId('all')}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: '12px',
                        border: selectedSessionCoachId === 'all' ? '1.5px solid #0284C7' : '1px solid #E2E8F0',
                        background: selectedSessionCoachId === 'all' ? '#F0F9FF' : '#FFFFFF',
                        marginBottom: '8px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0F172A' }}>All Coaches</div>
                        <div style={{ fontSize: '11.5px', color: '#64748B' }}>Combined session history</div>
                      </div>
                      <span style={{ background: '#0284C7', color: '#FFFFFF', padding: '3px 9px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 800 }}>
                        {dateFilteredSessions.length}
                      </span>
                    </button>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {coachStatsList.map(({ coach, totalCount, completedCount, uniqueStudents }) => {
                        const isSelected = String(selectedSessionCoachId) === String(coach.id);
                        return (
                          <button
                            key={coach.id}
                            type="button"
                            onClick={() => setSelectedSessionCoachId(coach.id)}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '10px 12px',
                              borderRadius: '12px',
                              border: isSelected ? '1.5px solid #0284C7' : '1px solid #E2E8F0',
                              background: isSelected ? '#F0F9FF' : '#F8FAFC',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '10px',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {coach.name}
                              </div>
                              <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '3px' }}>
                                {completedCount} completed • {uniqueStudents} {uniqueStudents === 1 ? 'student' : 'students'}
                              </div>
                            </div>
                            <span style={{
                              background: totalCount > 0 ? '#0F172A' : '#E2E8F0',
                              color: totalCount > 0 ? '#FFFFFF' : '#64748B',
                              padding: '4px 10px',
                              borderRadius: '999px',
                              fontSize: '12px',
                              fontWeight: 800,
                              flexShrink: 0
                            }}>
                              {totalCount}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right Panel: Filter Bar + Full Session History */}
                  <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
                    <div style={{ padding: '12px 20px', borderBottom: '1px solid #E2E8F0', backgroundColor: '#F8FAFC', display: 'flex', flexDirection: 'column', gap: '10px', flexShrink: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <input
                          type="text"
                          value={sessionRecordSearch}
                          onChange={(e) => setSessionRecordSearch(e.target.value)}
                          placeholder="Search by coach, student, date, location..."
                          style={{
                            flex: 1,
                            minWidth: '210px',
                            padding: '9px 14px',
                            borderRadius: '10px',
                            border: '1px solid #CBD5E1',
                            backgroundColor: '#FFFFFF',
                            fontSize: '13px',
                            outline: 'none'
                          }}
                        />
                        <select
                          value={sessionRecordStatusFilter}
                          onChange={(e) => setSessionRecordStatusFilter(e.target.value)}
                          style={{
                            padding: '9px 12px',
                            borderRadius: '10px',
                            border: '1px solid #CBD5E1',
                            backgroundColor: '#FFFFFF',
                            fontSize: '13px',
                            fontWeight: 600,
                            color: '#0F172A'
                          }}
                        >
                          <option value="All">All Statuses</option>
                          <option value="Completed">Completed</option>
                          <option value="Upcoming">Upcoming</option>
                          <option value="Pending for Review">Pending for Review</option>
                        </select>
                      </div>

                      {/* Date Filter Bar */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Date:</span>
                        {[
                          { id: 'all', label: 'All Dates' },
                          { id: 'today', label: 'Today' },
                          { id: '7days', label: 'Last 7 Days' },
                          { id: 'month', label: 'This Month' }
                        ].map(preset => {
                          const active = sessionRecordDatePreset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                setSessionRecordDatePreset(preset.id);
                                if (preset.id !== 'custom') {
                                  setSessionRecordFromDate('');
                                  setSessionRecordToDate('');
                                }
                              }}
                              style={{
                                padding: '5px 11px',
                                borderRadius: '8px',
                                border: active ? '1px solid #0284C7' : '1px solid #CBD5E1',
                                background: active ? '#0284C7' : '#FFFFFF',
                                color: active ? '#FFFFFF' : '#334155',
                                fontSize: '12px',
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              {preset.label}
                            </button>
                          );
                        })}

                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginLeft: 'auto', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '12px', color: '#64748B', fontWeight: 600 }}>From</span>
                          <input
                            type="date"
                            value={sessionRecordFromDate}
                            onChange={(e) => {
                              setSessionRecordFromDate(e.target.value);
                              setSessionRecordDatePreset('custom');
                            }}
                            style={{
                              padding: '5px 9px',
                              borderRadius: '8px',
                              border: '1px solid #CBD5E1',
                              backgroundColor: '#FFFFFF',
                              fontSize: '12px',
                              color: '#0F172A'
                            }}
                          />
                          <span style={{ fontSize: '12px', color: '#64748B', fontWeight: 600 }}>To</span>
                          <input
                            type="date"
                            value={sessionRecordToDate}
                            onChange={(e) => {
                              setSessionRecordToDate(e.target.value);
                              setSessionRecordDatePreset('custom');
                            }}
                            style={{
                              padding: '5px 9px',
                              borderRadius: '8px',
                              border: '1px solid #CBD5E1',
                              backgroundColor: '#FFFFFF',
                              fontSize: '12px',
                              color: '#0F172A'
                            }}
                          />
                          {(sessionRecordDatePreset !== 'all' || sessionRecordFromDate || sessionRecordToDate) && (
                            <button
                              type="button"
                              onClick={() => {
                                setSessionRecordDatePreset('all');
                                setSessionRecordFromDate('');
                                setSessionRecordToDate('');
                              }}
                              style={{
                                padding: '5px 10px',
                                borderRadius: '8px',
                                border: '1px solid #FECDD3',
                                background: '#FFF1F2',
                                color: '#BE123C',
                                fontSize: '11.5px',
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
                      {selectedCoachObj && (
                        <div style={{ marginBottom: '12px', padding: '12px 16px', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                          <div>
                            <div style={{ fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>{selectedCoachObj.coach.name}</div>
                            <div style={{ fontSize: '12px', color: '#64748B' }}>
                              {selectedCoachObj.totalCount} total sessions • {selectedCoachObj.completedCount} completed • {selectedCoachObj.upcomingCount} upcoming • {selectedCoachObj.pendingReviewCount} pending for review • {selectedCoachObj.uniqueStudents} students
                            </div>
                          </div>
                        </div>
                      )}

                      {sessionRecordLoading && filteredHistory.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '48px 20px', color: '#64748B', fontSize: '14px' }}>
                          Loading session records...
                        </div>
                      ) : filteredHistory.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '48px 20px', color: '#64748B', fontSize: '14px', background: '#FFFFFF', borderRadius: '16px', border: '1px dashed #CBD5E1' }}>
                          No session records found for this selection.
                        </div>
                      ) : (
                        <div style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', overflow: 'hidden' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                            <thead>
                              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569', fontSize: '11.5px', textTransform: 'uppercase' }}>
                                <th style={{ padding: '11px 14px' }}>Date & Time</th>
                                <th style={{ padding: '11px 14px' }}>Coach</th>
                                <th style={{ padding: '11px 14px' }}>Student</th>
                                <th style={{ padding: '11px 14px' }}>Level / Type</th>
                                <th style={{ padding: '11px 14px' }}>Location</th>
                                <th style={{ padding: '11px 14px' }}>Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredHistory.map((sess, idx) => {
                                const stLower = (sess.status || '').toLowerCase();
                                const badgeBg = stLower === 'completed'
                                  ? '#DCFCE7'
                                  : stLower === 'pending for review'
                                    ? '#FEF3C7'
                                    : '#E0F2FE';
                                const badgeColor = stLower === 'completed'
                                  ? '#15803D'
                                  : stLower === 'pending for review'
                                    ? '#B45309'
                                    : '#0369A1';
                                const statusLabel = sess.status || 'Upcoming';

                                return (
                                  <tr key={`${sess.id}-${idx}`} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                    <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                                      <div style={{ fontWeight: 700, color: '#0F172A' }}>{sess.date || '—'}</div>
                                      <div style={{ fontSize: '11.5px', color: '#64748B' }}>{sess.time || ''}{sess.duration_mins ? ` (${sess.duration_mins}m)` : ''}</div>
                                    </td>
                                    <td style={{ padding: '10px 14px', fontWeight: 700, color: '#0F172A' }}>
                                      {sess.instructor || sess.instructor_name || 'Unassigned'}
                                    </td>
                                    <td style={{ padding: '10px 14px', color: '#334155' }}>
                                      <div style={{ fontWeight: 600 }}>
                                        {Array.isArray(sess.students) && sess.students.length > 0
                                          ? sess.students.join(', ')
                                          : (sess.guest_name || sess.student_name || sess.student || '—')}
                                      </div>
                                      <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                                        {sess.group_name ? `${sess.group_name}` : ''}
                                        {Array.isArray(sess.students) && sess.students.length > 1
                                          ? `${sess.group_name ? ' • ' : ''}${sess.students.length} students`
                                          : ''}
                                      </div>
                                    </td>
                                    <td style={{ padding: '10px 14px', color: '#475569' }}>
                                      {sess.level || sess.type || 'Surfing'}
                                    </td>
                                    <td style={{ padding: '10px 14px', color: '#64748B' }}>
                                      {sess.location || '—'}
                                    </td>
                                    <td style={{ padding: '10px 14px' }}>
                                      <span style={{
                                        display: 'inline-block',
                                        padding: '3px 9px',
                                        borderRadius: '999px',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        background: badgeBg,
                                        color: badgeColor,
                                        whiteSpace: 'nowrap'
                                      }}>
                                        {statusLabel}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ── COACH / INSTRUCTOR JOIN REQUESTS MODAL ── */}
        {showCoachJoinRequestsModal && !isViewAdmin && (
          <div
            className="im-modal-overlay"
            onClick={() => setShowCoachJoinRequestsModal(false)}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(5, 11, 26, 0.65)',
              backdropFilter: 'blur(6px)',
              zIndex: 9990,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px',
              animation: 'imFadeIn 0.2s ease-out'
            }}
          >
            <div
              className="im-modal"
              onClick={e => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '1080px',
                maxHeight: '90vh',
                background: '#FFFFFF',
                borderRadius: '24px',
                boxShadow: '0 25px 60px rgba(0,0,0,0.22)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                animation: 'imSlideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
              }}
            >
              {/* Modal Header */}
              <div
                style={{
                  padding: '24px 28px 18px 28px',
                  borderBottom: '1.5px solid #F1F5F9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '16px'
                }}
              >
                <div>
                  <div className="im-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: '22px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                      Pending Coach Registration Requests
                    </h3>
                    <span style={{
                      background: '#FEF3C7',
                      color: '#B45309',
                      border: '1px solid #FCD34D',
                      fontSize: '12px',
                      fontWeight: 800,
                      padding: '3px 12px',
                      borderRadius: '20px',
                      letterSpacing: '0.4px'
                    }}>
                      {coachPendingSearch ? `${filteredPendingCoachRequests.length} of ${allPendingCoachRequests.length} PENDING` : `${allPendingCoachRequests.length} PENDING`}
                    </span>
                  </div>
                  <p style={{ color: '#64748B', fontSize: '13.5px', margin: '6px 0 0 0' }}>
                    Review pending coach registrations and approve them directly into your active coaching roster.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCoachJoinRequestsModal(false)}
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    background: '#F8FAFC',
                    color: '#64748B',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    fontSize: '18px',
                    fontWeight: 700,
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background = '#F1F5F9'; e.currentTarget.style.color = '#0F172A'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = '#F8FAFC'; e.currentTarget.style.color = '#64748B'; }}
                  title="Close"
                >
                  ✕
                </button>
              </div>

              {/* Search Bar */}
              <div style={{ padding: '16px 28px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
                <div style={{ position: 'relative', width: '100%', maxWidth: '380px' }}>
                  <input
                    type="text"
                    placeholder="Search coach by name, email, phone, certifications..."
                    value={coachPendingSearch}
                    onChange={e => setCoachPendingSearch(e.target.value)}
                    style={{
                      width: '100%',
                      height: '38px',
                      padding: '0 14px 0 36px',
                      borderRadius: '10px',
                      border: '1.5px solid #CBD5E1',
                      fontSize: '13px',
                      background: '#FFFFFF',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                  <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8', fontSize: '14px' }}>
                    🔍
                  </span>
                  {coachPendingSearch && (
                    <button
                      type="button"
                      onClick={() => setCoachPendingSearch('')}
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        color: '#94A3B8',
                        cursor: 'pointer',
                        fontSize: '14px',
                        fontWeight: 700,
                        padding: 0
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
                <div style={{ fontSize: '13px', color: '#64748B', fontWeight: 600 }}>
                  Showing {filteredPendingCoachRequests.length} coach request(s)
                </div>
              </div>

              {/* Requests Body */}
              <div style={{ padding: '24px 28px', overflowY: 'auto', flex: 1 }}>
                {allPendingCoachRequests.length === 0 ? (
                  <div style={{
                    textAlign: 'center',
                    padding: '60px 20px',
                    background: '#F8FAFC',
                    borderRadius: '16px',
                    border: '1.5px dashed #CBD5E1'
                  }}>
                    <div style={{ fontSize: '48px', marginBottom: '12px' }}>🏄‍♂️</div>
                    <h4 style={{ margin: 0, fontSize: '19px', fontWeight: 800, color: '#0F172A' }}>
                      No Pending Coach Requests
                    </h4>
                    <p style={{ margin: '8px 0 0', fontSize: '14px', color: '#64748B' }}>
                      No new coach registration requests waiting for review at this moment.
                    </p>
                  </div>
                ) : filteredPendingCoachRequests.length === 0 ? (
                  <div style={{
                    textAlign: 'center',
                    padding: '50px 20px',
                    background: '#F8FAFC',
                    borderRadius: '16px',
                    border: '1.5px dashed #CBD5E1'
                  }}>
                    <div style={{ fontSize: '40px', marginBottom: '10px' }}>🔍</div>
                    <h4 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>
                      No matching coach requests
                    </h4>
                    <p style={{ margin: '6px 0 0', fontSize: '13.5px', color: '#64748B' }}>
                      No pending requests matched "{coachPendingSearch}".
                    </p>
                    <button
                      type="button"
                      onClick={() => setCoachPendingSearch('')}
                      style={{
                        marginTop: '12px',
                        padding: '6px 14px',
                        borderRadius: '8px',
                        border: '1px solid #CBD5E1',
                        background: '#FFFFFF',
                        color: '#0D9488',
                        fontWeight: 700,
                        fontSize: '12.5px',
                        cursor: 'pointer'
                      }}
                    >
                      Clear Search
                    </button>
                  </div>
                ) : (
                  <div style={{
                    overflowX: 'auto',
                    borderRadius: '14px',
                    border: '1.5px solid #CBD5E1',
                    background: '#FFFFFF',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                  }}>
                    <table style={{ width: '100%', minWidth: '880px', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ background: '#F8FAFC', borderBottom: '2px solid #CBD5E1' }}>
                          <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'left', minWidth: '220px' }}>Coach</th>
                          <th style={{ padding: '14px 14px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'left', minWidth: '220px' }}>Contact</th>
                          <th style={{ padding: '14px 14px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'left', minWidth: '150px' }}>School</th>
                          <th style={{ padding: '14px 14px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'left', minWidth: '160px' }}>Certifications</th>
                          <th style={{ padding: '14px 14px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'left', minWidth: '110px' }}>Date</th>
                          <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'center', minWidth: '190px' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPendingCoachRequests.map((coach, cIdx) => {
                          const coachName = coach.name || 'Coach';
                          const initials = coachName.split(' ').map(n => n[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'CO';
                          const isLoading = coachActionLoadingId === coach.id;

                          return (
                            <tr key={coach.id || coach.email || cIdx} style={{ background: '#FFFFFF', borderBottom: '1px solid #F1F5F9', transition: 'background 0.15s ease' }}>
                              {/* 1. Coach Name & Avatar */}
                              <td style={{ padding: '16px 16px', verticalAlign: 'middle' }}>
                                <div className="im-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                                  <div style={{
                                    width: '44px',
                                    height: '44px',
                                    borderRadius: '50%',
                                    background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)',
                                    color: '#FFFFFF',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '15px',
                                    fontWeight: 800,
                                    boxShadow: '0 3px 8px rgba(2, 132, 199, 0.28)',
                                    flexShrink: 0
                                  }}>
                                    {initials}
                                  </div>
                                  <div>
                                    <div style={{ fontSize: '15px', fontWeight: 800, color: '#0F172A', lineHeight: 1.3 }}>
                                      {coachName}
                                    </div>
                                    <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                                      {coach.fitness_level || 'Elite'} &bull; {coach.gender || 'Coach'}
                                    </div>
                                  </div>
                                </div>
                              </td>

                              {/* 2. Contact Details */}
                              <td style={{ padding: '16px 14px', verticalAlign: 'middle' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  {coach.email && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: '#0F172A', fontWeight: 600 }}>
                                      <span style={{ color: '#0284C7' }}>✉</span>
                                      <span style={{ wordBreak: 'break-all' }}>{coach.email}</span>
                                    </div>
                                  )}
                                  {coach.phone && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#475569' }}>
                                      <span style={{ color: '#16A34A' }}>📞</span>
                                      <span>{coach.phone}</span>
                                    </div>
                                  )}
                                </div>
                              </td>

                              {/* 3. School */}
                              <td style={{ padding: '16px 14px', verticalAlign: 'middle' }}>
                                <span style={{
                                  display: 'inline-block',
                                  padding: '3px 9px',
                                  borderRadius: '6px',
                                  background: '#F1F5F9',
                                  color: '#334155',
                                  fontSize: '12px',
                                  fontWeight: 700
                                }}>
                                  {coach.school || currentSchool || 'Freelance Coach'}
                                </span>
                              </td>

                              {/* 4. Certifications */}
                              <td style={{ padding: '16px 14px', verticalAlign: 'middle' }}>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                  {(coach.certifications || []).map((cert, certIdx) => (
                                    <span
                                      key={certIdx}
                                      style={{
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        padding: '2px 7px',
                                        borderRadius: '5px',
                                        background: '#E0F2FE',
                                        color: '#0369A1',
                                        border: '1px solid #BAE6FD'
                                      }}
                                    >
                                      {cert}
                                    </span>
                                  ))}
                                </div>
                              </td>

                              {/* 5. Date */}
                              <td style={{ padding: '16px 14px', verticalAlign: 'middle', fontSize: '12px', color: '#64748B', whiteSpace: 'nowrap' }}>
                                {coach.created_at ? String(coach.created_at).split('T')[0].split(' ')[0] : '—'}
                              </td>

                              {/* 6. Action Buttons */}
                              <td style={{ padding: '16px 16px', verticalAlign: 'middle', textAlign: 'center' }}>
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                  <button
                                    type="button"
                                    disabled={isLoading}
                                    onClick={() => handleRejectCoach(coach)}
                                    style={{
                                      padding: '7px 14px',
                                      borderRadius: '8px',
                                      border: '1.5px solid #FECACA',
                                      background: '#FEF2F2',
                                      color: '#DC2626',
                                      fontWeight: 700,
                                      fontSize: '12.5px',
                                      cursor: isLoading ? 'not-allowed' : 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '5px',
                                      transition: 'all 0.15s ease'
                                    }}
                                    onMouseEnter={e => { if (!isLoading) { e.currentTarget.style.background = '#FEE2E2'; e.currentTarget.style.borderColor = '#F87171'; } }}
                                    onMouseLeave={e => { if (!isLoading) { e.currentTarget.style.background = '#FEF2F2'; e.currentTarget.style.borderColor = '#FECACA'; } }}
                                    title="Decline and remove coach registration"
                                  >
                                    <span>✕</span>
                                    <span>Decline</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isLoading}
                                    onClick={() => handleApproveCoach(coach)}
                                    style={{
                                      padding: '7px 16px',
                                      borderRadius: '8px',
                                      border: 'none',
                                      background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                                      color: '#FFFFFF',
                                      fontWeight: 700,
                                      fontSize: '12.5px',
                                      cursor: isLoading ? 'not-allowed' : 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '5px',
                                      boxShadow: '0 2px 6px rgba(16, 185, 129, 0.35)',
                                      transition: 'all 0.15s ease'
                                    }}
                                    onMouseEnter={e => { if (!isLoading) { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 4px 10px rgba(16, 185, 129, 0.45)'; } }}
                                    onMouseLeave={e => { if (!isLoading) { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 2px 6px rgba(16, 185, 129, 0.35)'; } }}
                                    title="Approve coach into school roster"
                                  >
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                                    <span>{isLoading ? 'Approving...' : 'Accept'}</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── Direct Coach / Instructor Invite Link Modal ── */}
        {inviteModalData && (
          <div
            className="im-modal-overlay"
            onClick={() => setInviteModalData(null)}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(5, 11, 26, 0.65)',
              backdropFilter: 'blur(6px)',
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px'
            }}
          >
            <div
              className="im-modal"
              style={{
                maxWidth: '520px',
                width: '100%',
                background: '#FFFFFF',

                boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)',
                borderRadius: '20px',
                padding: '28px',
                border: '1px solid #E2E8F0',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                position: 'relative'
              }}
              onClick={e => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
                <div className="im-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(13, 148, 136, 0.1)', color: '#0D9488', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px' }}>
                    🏄‍♂️
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>
                      Coach / Instructor Invite Link
                    </h3>
                    <p style={{ margin: '3px 0 0 0', fontSize: '13px', color: '#64748B' }}>
                      Ready for <strong>{inviteModalData.name}</strong> • {inviteModalData.school}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setInviteModalData(null)}
                  style={{ background: '#F1F5F9', border: 'none', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#64748B' }}
                >
                  ✕
                </button>
              </div>

              <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '16px', marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '11px', fontWeight: '700', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Direct Magic Coach Join Link</span>
                  <span style={{ fontSize: '11px', fontWeight: '700', color: '#10B981', background: '#ECFDF5', padding: '2px 8px', borderRadius: '10px' }}>
                    ✓ Copied to Clipboard
                  </span>
                </div>
                <input
                  type="text"
                  readOnly
                  value={inviteModalData.link}
                  style={{
                    width: '100%',
                    background: '#0F172A',
                    color: '#00F2FE',
                    border: '1px solid #334155',
                    borderRadius: '10px',
                    padding: '12px 14px',
                    fontSize: '13px',
                    fontFamily: 'monospace',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                  onClick={e => e.target.select()}
                />
                <p style={{ margin: '8px 0 0 0', fontSize: '12px', color: '#64748B', lineHeight: '1.4' }}>
                  The coach can open this link to sign up, link their account to <strong>{inviteModalData.school}</strong>, and access the coaching roster.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '10px', flexDirection: 'column' }}>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(inviteModalData.link);
                      setInviteLinkCopied(true);
                      setTimeout(() => setInviteLinkCopied(false), 2500);
                    }}
                    style={{
                      flex: 1,
                      padding: '12px 18px',
                      borderRadius: '12px',
                      background: inviteLinkCopied ? '#10B981' : '#0D9488',
                      color: '#FFFFFF',
                      border: 'none',
                      fontWeight: '700',
                      fontSize: '13px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      transition: 'all 0.2s ease',
                      boxShadow: '0 4px 12px rgba(13, 148, 136, 0.25)'
                    }}
                  >
                    {inviteLinkCopied ? '✓ Copied to Clipboard!' : '📋 Copy Invite Link'}
                  </button>

                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`Hi! Here is your coach invitation link to join ${inviteModalData.school}: ${inviteModalData.link}`)}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      padding: '12px 18px',
                      borderRadius: '12px',
                      background: '#25D366',
                      color: '#FFFFFF',
                      border: 'none',
                      fontWeight: '700',
                      fontSize: '13px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      textDecoration: 'none',
                      boxShadow: '0 4px 12px rgba(37, 211, 102, 0.25)'
                    }}
                  >
                    💬 Share WhatsApp
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Coach Password Management Modal */}
        {passwordModalCoach && (
          <div className="sp-modal-overlay" onClick={() => setPasswordModalCoach(null)}>
            <div className="sp-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '460px' }}>
              <div className="sp-modal-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(13, 148, 136, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                    🔑
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Manage Coach Credentials</h3>
                    <p style={{ margin: '2px 0 0 0', fontSize: '12.5px', color: '#64748B' }}>Coach: <strong>{passwordModalCoach.name}</strong></p>
                  </div>
                </div>
                <button className="sp-modal-close" onClick={() => setPasswordModalCoach(null)}>×</button>
              </div>

              {coachPassError && (
                <div style={{ margin: '14px 20px 0 20px', padding: '10px 14px', background: '#FEF2F2', border: '1px solid #FCA5A5', color: '#B91C1C', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600 }}>
                  ⚠️ {coachPassError}
                </div>
              )}
              {coachPassSuccess && (
                <div style={{ margin: '14px 20px 0 20px', padding: '10px 14px', background: '#ECFDF5', border: '1px solid #6EE7B7', color: '#065F46', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600 }}>
                  ✅ {coachPassSuccess}
                </div>
              )}

              <form onSubmit={handleSaveCoachPassword}>
                <div className="sp-modal-body" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {passwordModalCoach?.password_plain && (
                    <div style={{ padding: '10px 14px', background: '#F0FDFA', border: '1px solid #99F6E4', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <span style={{ fontSize: '11px', color: '#0F766E', fontWeight: 700, textTransform: 'uppercase' }}>Current Password:</span>
                        <div style={{ fontSize: '14px', fontWeight: 800, color: '#0D9488', fontFamily: 'monospace', marginTop: '2px' }}>
                          {passwordModalCoach.password_plain}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (navigator.clipboard) {
                            navigator.clipboard.writeText(passwordModalCoach.password_plain);
                            setCopiedCoachPassId(passwordModalCoach.id);
                            setTimeout(() => setCopiedCoachPassId(null), 2000);
                          }
                        }}
                        style={{ padding: '5px 10px', borderRadius: '6px', background: '#0D9488', color: '#FFF', border: 'none', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        {copiedCoachPassId === passwordModalCoach.id ? '✓ Copied' : '📋 Copy'}
                      </button>
                    </div>
                  )}

                  <div className="sp-form-field">
                    <label style={{ fontSize: '13px', fontWeight: 700, color: '#334155' }}>Coach Email (Login ID) *</label>
                    <input
                      type="email"
                      required
                      placeholder="e.g. coach@surfclub.com"
                      value={coachEmailInput}
                      onChange={(e) => setCoachEmailInput(e.target.value)}
                      style={{ padding: '10px 14px', borderRadius: '10px', border: '1.5px solid #CBD5E1', fontSize: '13.5px' }}
                    />
                    <small style={{ color: '#64748B', fontSize: '11.5px' }}>
                      Coach will use this email address to log in to athnexlive.
                    </small>
                  </div>

                  <div className="sp-form-field">
                    <label style={{ fontSize: '13px', fontWeight: 700, color: '#334155' }}>New Password *</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <input
                        type={showModalPass ? 'text' : 'password'}
                        required
                        placeholder="Minimum 6 characters"
                        value={coachNewPass}
                        onChange={(e) => setCoachNewPass(e.target.value)}
                        style={{ width: '100%', padding: '10px 40px 10px 14px', borderRadius: '10px', border: '1.5px solid #CBD5E1', fontSize: '13.5px' }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowModalPass(!showModalPass)}
                        style={{ position: 'absolute', right: '12px', background: 'none', border: 'none', cursor: 'pointer', color: '#64748B', display: 'flex', alignItems: 'center' }}
                        title={showModalPass ? 'Hide password' : 'Show password'}
                      >
                        {showModalPass ? (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>
                        ) : (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="sp-modal-footer" style={{ padding: '14px 20px', display: 'flex', justifyContent: 'flex-end', gap: '10px', background: '#F8FAFC', borderTop: '1px solid #E2E8F0' }}>
                  <button type="button" className="btn-secondary" onClick={() => setPasswordModalCoach(null)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#FFF', color: '#475569', fontWeight: 600, cursor: 'pointer' }}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={coachPassLoading}
                    style={{
                      padding: '8px 20px',
                      borderRadius: '8px',
                      background: '#0D9488',
                      color: '#FFF',
                      border: 'none',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    {coachPassLoading ? 'Saving...' : 'Save Password'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* In-App Confirmation Modal */}
        {confirmDialog.isOpen && (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.6)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 99999,
              animation: 'imFadeIn 0.2s ease-out'
            }}
            onClick={closeConfirm}
          >
            <div
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: '16px',
                padding: '28px',
                maxWidth: '440px',
                width: '90%',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                border: '1px solid #E2E8F0',
                position: 'relative'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', marginBottom: '20px' }}>
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '12px',
                    backgroundColor: confirmDialog.isDanger ? '#FEE2E2' : '#E0E7FF',
                    color: confirmDialog.isDanger ? '#EF4444' : '#6366F1',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                </div>

                <div style={{ flex: 1 }}>
                  <h3 style={{ margin: '0 0 8px 0', fontSize: '17px', fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>
                    {confirmDialog.title}
                  </h3>
                  <p style={{ margin: 0, fontSize: '13.5px', lineHeight: '1.5', color: '#64748B' }}>
                    {confirmDialog.message}
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={closeConfirm}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '10px',
                    border: '1.5px solid #E2E8F0',
                    backgroundColor: '#F8FAFC',
                    color: '#475569',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {confirmDialog.cancelText || 'Cancel'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (confirmDialog.onConfirm) confirmDialog.onConfirm();
                  }}
                  style={{
                    padding: '10px 20px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: confirmDialog.isDanger ? '#EF4444' : '#0D9488',
                    color: '#FFFFFF',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: confirmDialog.isDanger ? '0 4px 14px rgba(239, 68, 68, 0.4)' : '0 4px 14px rgba(13, 148, 136, 0.4)'
                  }}
                >
                  {confirmDialog.confirmText || 'Confirm'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* CHANGE APPROVAL MODAL (Clean 1-Click Approve / Reject, No Remarks) */}
        {changeApprovalLeave && !isViewAdmin && (
          <div
            className="im-modal-overlay"
            onClick={() => setChangeApprovalLeave(null)}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(5, 11, 26, 0.65)',
              backdropFilter: 'blur(6px)',
              zIndex: 10050,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px'
            }}
          >
            <div
              onClick={e => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '440px',
                background: '#FFFFFF',

                boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.22), 0 0 1px 1px rgba(15, 23, 42, 0.05)',
                borderRadius: '20px',
                padding: '24px',
                boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>
                  Change Approval
                </h3>
                <button
                  type="button"
                  onClick={() => setChangeApprovalLeave(null)}
                  style={{ background: 'none', border: 'none', fontSize: '22px', cursor: 'pointer', color: '#64748B' }}
                >
                  &times;
                </button>
              </div>

              <div style={{ padding: '12px 14px', background: '#F8FAFC', borderRadius: '12px', border: '1px solid #E2E8F0', fontSize: '13px', color: '#334155' }}>
                <div><strong>Coach:</strong> {changeApprovalLeave.instructor_name}</div>
                <div style={{ marginTop: '4px' }}><strong>Period:</strong> {changeApprovalLeave.start_date} to {changeApprovalLeave.end_date} ({changeApprovalLeave.total_days} Day{changeApprovalLeave.total_days === 1 ? '' : 's'})</div>
                <div style={{ marginTop: '4px' }}><strong>Type:</strong> {changeApprovalLeave.leave_type}</div>
                <div style={{ marginTop: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <strong>Current Status:</strong>
                  <span style={{
                    padding: '2px 8px',
                    borderRadius: '6px',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    background: changeApprovalLeave.status === 'Approved' ? '#DCFCE7' : '#FEE2E2',
                    color: changeApprovalLeave.status === 'Approved' ? '#15803D' : '#B91C1C'
                  }}>
                    {changeApprovalLeave.status}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '4px' }}>
                <button
                  type="button"
                  disabled={actionLoadingId === changeApprovalLeave.id}
                  onClick={async () => {
                    await handleUpdateLeaveStatus(changeApprovalLeave.id, 'Approved');
                    setChangeApprovalLeave(null);
                  }}
                  style={{
                    flex: 1,
                    padding: '12px 16px',
                    borderRadius: '12px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: '14px',
                    cursor: actionLoadingId === changeApprovalLeave.id ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <span>{actionLoadingId === changeApprovalLeave.id ? 'Saving...' : '✓ Approve'}</span>
                </button>

                <button
                  type="button"
                  disabled={actionLoadingId === changeApprovalLeave.id}
                  onClick={async () => {
                    await handleUpdateLeaveStatus(changeApprovalLeave.id, 'Rejected');
                    setChangeApprovalLeave(null);
                  }}
                  style={{
                    flex: 1,
                    padding: '12px 16px',
                    borderRadius: '12px',
                    border: '1.5px solid #FCA5A5',
                    background: '#FEF2F2',
                    color: '#DC2626',
                    fontWeight: 700,
                    fontSize: '14px',
                    cursor: actionLoadingId === changeApprovalLeave.id ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <span>{actionLoadingId === changeApprovalLeave.id ? 'Saving...' : '❌ Reject'}</span>
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2px' }}>
                <button
                  type="button"
                  onClick={() => setChangeApprovalLeave(null)}
                  style={{
                    padding: '7px 16px',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    background: '#F8FAFC',
                    color: '#64748B',
                    fontWeight: 600,
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <style>{`
        .im-page {
          display: flex;
          min-height: 100vh;
          background: #F8FAFC;
          font-family: 'Inter', sans-serif;
        }
        .im-main {
          flex: 1;
          padding: 32px 40px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 24px;
        }
        .im-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          width: 100%;
        }
        .im-header-text {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          text-align: left;
        }
        .im-title {
          font-family: 'Outfit', sans-serif;
          font-size: 24px;
          font-weight: 700;
          color: #050B1A;
          margin: 0;
          line-height: 1.2;
        }
        .im-subtitle {
          font-size: 13.5px;
          color: #64748B;
          margin: 4px 0 0 0;
          line-height: 1.4;
        }
        .im-btn-add-primary {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 12px 22px;
          background: #F43F5E;
          color: #FFFFFF;
          border: none;
          border-radius: 12px;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s;
          box-shadow: 0 4px 12px rgba(244, 63, 94, 0.25);
        }
        .im-btn-add-primary:hover {
          background: #E11D48;
          transform: translateY(-2px);
          box-shadow: 0 6px 16px rgba(244, 63, 94, 0.35);
        }

        /* Search input bar */
        .im-search-bar {
          display: flex;
          align-items: center;
          gap: 12px;
          background: #FFFFFF;
          border: 1.5px solid #E2E8F0;
          border-radius: 14px;
          padding: 14px 20px;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
          transition: all 0.2s;
        }
        .im-search-bar:focus-within {
          border-color: #00D1B2;
          box-shadow: 0 0 0 3px rgba(0, 209, 178, 0.12);
        }
        .im-search-bar svg {
          color: #94A3B8;
        }
        .im-search-bar input {
          border: none;
          outline: none;
          font-size: 15px;
          font-family: 'Inter', sans-serif;
          flex: 1;
          background: transparent;
          color: #050B1A;
        }
        .im-search-bar input::placeholder {
          color: #94A3B8;
        }

        /* 2-column layout grid */
        .im-content-layout {
          display: flex;
          gap: 32px;
          align-items: flex-start;
          width: 100%;
        }
        .im-left-column {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 24px;
        }
        .im-right-column {
          width: 380px;
          background: #FFFFFF;
          border-radius: 16px;
          border: 1px solid #E2E8F0;
          padding: 24px;
          box-shadow: 0 4px 20px rgba(0,0,0,0.02);
          display: flex;
          flex-direction: column;
          gap: 20px;
          box-sizing: border-box;
          flex-shrink: 0;
          position: sticky;
          top: 0;
          max-height: calc(100vh - 120px);
          overflow-y: auto;
        }

        /* Form Header */
        .im-form-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid #F1F5F9;
          padding-bottom: 16px;
        }
        .im-form-header h2 {
          font-size: 18px;
          font-weight: 800;
          color: #050B1A;
          margin: 0;
        }
        .im-form-close {
          background: none;
          border: none;
          cursor: pointer;
          color: #94A3B8;
          padding: 4px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: color 0.2s;
        }
        .im-form-close:hover {
          color: #050B1A;
        }

        /* Sidebar Form Styles */
        .im-sidebar-form {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .form-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
          text-align: left;
        }
        .form-group label {
          font-size: 11px;
          font-weight: 700;
          color: #64748B;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .form-group input, .form-group select, .form-group textarea {
          height: 42px;
          border: 1.5px solid #E2E8F0;
          border-radius: 10px;
          padding: 0 12px;
          font-size: 14px;
          font-family: 'Inter', sans-serif;
          outline: none;
          background: #FFFFFF !important;
          color: #0F172A !important;
          caret-color: #0F172A !important;
          box-sizing: border-box;
          transition: all 0.2s;
        }
        .form-group input[readOnly] {
          background: #FFFFFF !important;
          color: #0F172A !important;
        }
        .form-group input:-webkit-autofill,
        .form-group input:-webkit-autofill:hover,
        .form-group input:-webkit-autofill:focus,
        .form-group input:-webkit-autofill:active {
          -webkit-box-shadow: 0 0 0 30px #FFFFFF inset !important;
          -webkit-text-fill-color: #0F172A !important;
          caret-color: #0F172A !important;
        }
        .form-group textarea {
          height: auto;
          padding: 12px;
          resize: vertical;
        }
        .form-group input:focus, .form-group select:focus, .form-group textarea:focus {
          border-color: #00D1B2;
          box-shadow: 0 0 0 3px rgba(0, 209, 178, 0.1);
          caret-color: #0F172A !important;
          background: #FFFFFF !important;
        }
        .form-group input::placeholder, .form-group textarea::placeholder {
          color: #94A3B8;
        }
        .form-row {
          display: flex;
          gap: 12px;
        }
        .form-row .form-group {
          flex: 1;
        }

        /* Photo Upload UI */
        .im-photo-upload {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          border: 2px dashed #CBD5E1;
          border-radius: 12px;
          padding: 20px;
          cursor: pointer;
          background: #F8FAFC;
          transition: all 0.2s;
        }
        .im-photo-upload:hover {
          background: #F1F5F9;
          border-color: #94A3B8;
        }
        .upload-circle {
          width: 48px;
          height: 48px;
          border-radius: 50%;
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 8px;
          box-shadow: 0 2px 8px rgba(0,0,0,0.02);
        }
        .upload-label {
          font-size: 12.5px;
          color: #64748B;
          font-weight: 600;
        }

        /* Action Buttons */
        .form-actions {
          display: flex;
          gap: 12px;
          margin-top: 12px;
        }
        .btn-cancel {
          flex: 1;
          padding: 12px;
          background: #FFFFFF;
          border: 1.5px solid #E2E8F0;
          border-radius: 10px;
          font-size: 14px;
          font-weight: 700;
          color: #475569;
          cursor: pointer;
          font-family: 'Inter', sans-serif;
          transition: all 0.2s;
        }
        .btn-cancel:hover {
          background: #F1F5F9;
          color: #0F172A;
        }
        .btn-save {
          flex: 1.2;
          padding: 12px;
          background: #00D1B2;
          border: none;
          border-radius: 10px;
          font-size: 14px;
          font-weight: 700;
          color: #FFFFFF;
          cursor: pointer;
          font-family: 'Inter', sans-serif;
          transition: all 0.2s;
          box-shadow: 0 4px 12px rgba(0, 209, 178, 0.25);
        }
        .btn-save:hover {
          background: #00B89C;
          box-shadow: 0 6px 16px rgba(0, 209, 178, 0.35);
        }

        /* Grid */
        .im-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 24px;
        }
        .im-empty {
          grid-column: 1/-1;
          text-align: center;
          color: #9CA3AF;
          padding: 40px;
          font-size: 16px;
        }

        /* Instructor Card */
        .im-card {
          position: relative;
          background: #FFFFFF;
          border-radius: 16px;
          border: 1px solid #E2E8F0;
          display: flex;
          flex-direction: column;
          overflow: visible;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.02);
          transition: transform 0.22s ease-in-out, box-shadow 0.22s ease-in-out, border-color 0.22s ease-in-out;
          padding-top: 24px;
          height: 100%;
          z-index: 1;
        }
        .im-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 12px 24px rgba(5, 11, 26, 0.06);
          border-color: #CBD5E1;
        }
        .im-card-inactive {
          background: #FAFAFA;
          border-color: #E2E8F0;
        }
        .im-card-top-status {
          position: absolute;
          top: 12px;
          left: 12px;
          z-index: 5;
        }
        .im-status-toggle {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 3px 8px 3px 6px;
          border-radius: 20px;
          border: 1px solid;
          cursor: pointer;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          font-family: 'Outfit', sans-serif;
          font-size: 11px;
          font-weight: 700;
          line-height: 1;
          outline: none;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
        }
        .im-status-toggle:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .im-status-toggle.is-active {
          background: #F0FDF4;
          border-color: #86EFAC;
          color: #15803D;
        }
        .im-status-toggle.is-active:hover:not(:disabled) {
          background: #DCFCE7;
          border-color: #4ADE80;
          box-shadow: 0 2px 6px rgba(22, 163, 74, 0.15);
          transform: translateY(-1px);
        }
        .im-status-toggle.is-inactive {
          background: #F8FAFC;
          border-color: #CBD5E1;
          color: #64748B;
        }
        .im-status-toggle.is-inactive:hover:not(:disabled) {
          background: #F1F5F9;
          border-color: #94A3B8;
          color: #334155;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
          transform: translateY(-1px);
        }
        .im-toggle-track {
          width: 22px;
          height: 13px;
          border-radius: 10px;
          position: relative;
          transition: background-color 0.25s ease;
          display: inline-block;
          flex-shrink: 0;
        }
        .im-status-toggle.is-active .im-toggle-track {
          background: #22C55E;
        }
        .im-status-toggle.is-inactive .im-toggle-track {
          background: #CBD5E1;
        }
        .im-toggle-thumb {
          width: 9px;
          height: 9px;
          border-radius: 50%;
          background: #FFFFFF;
          position: absolute;
          top: 2px;
          left: 2px;
          transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
        }
        .im-status-toggle.is-active .im-toggle-thumb {
          transform: translateX(9px);
        }
        .im-status-toggle.is-inactive .im-toggle-thumb {
          transform: translateX(0);
        }
        .im-toggle-text {
          font-size: 11px;
          letter-spacing: 0.2px;
          user-select: none;
        }
        .im-card-top-actions {
          position: absolute;
          top: 12px;
          right: 12px;
          display: flex;
          align-items: center;
          gap: 6px;
          z-index: 5;
        }
        .im-card-top-btn {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          border: 1px solid #E2E8F0;
          background: #FFFFFF;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.2s;
          color: #64748B;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.03);
        }
        .im-btn-top-edit:hover {
          background: #F0FDFA;
          color: #0D9488;
          border-color: #00D1B2;
          transform: scale(1.06);
        }
        .im-btn-top-delete:hover {
          background: #FEF2F2;
          color: #EF4444;
          border-color: #F87171;
          transform: scale(1.06);
        }
        /* Status Badge */
        .im-status-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 10px;
          border-radius: 20px;
          font-family: 'Outfit', sans-serif;
          font-size: 11.5px;
          font-weight: 700;
          letter-spacing: 0.2px;
          line-height: 1;
        }
        .im-status-badge.is-active {
          background: #F0FDF4;
          border: 1px solid #BBF7D0;
          color: #16A34A;
        }
        .im-status-badge.is-inactive {
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          color: #64748B;
        }
        .im-status-badge .im-status-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
        }
        .im-status-badge.is-active .im-status-dot {
          background: #22C55E;
          box-shadow: 0 0 0 2px rgba(34, 197, 94, 0.2);
        }
        .im-status-badge.is-inactive .im-status-dot {
          background: #94A3B8;
        }

        /* 3-Dot Actions Menu Container */
        .im-menu-container {
          position: absolute;
          top: 12px;
          right: 12px;
          z-index: 20;
        }
        .im-dots-btn {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          border: 1px solid #E2E8F0;
          background: #FFFFFF;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.2s ease;
          color: #64748B;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
          padding: 0;
        }
        .im-dots-btn:hover, .im-dots-btn.is-open {
          background: #F1F5F9;
          color: #0F172A;
          border-color: #CBD5E1;
        }
        .im-dropdown-menu {
          position: absolute;
          top: 38px;
          right: 0;
          min-width: 215px;
          background: #FFFFFF;
          border-radius: 12px;
          box-shadow: 0 12px 28px rgba(15, 23, 42, 0.15), 0 4px 10px rgba(0, 0, 0, 0.06);
          border: 1px solid #E2E8F0;
          padding: 6px;
          z-index: 100;
          display: flex;
          flex-direction: column;
          gap: 2px;
          animation: imDropdownFadeIn 0.15s ease-out;
        }
        @keyframes imDropdownFadeIn {
          from { opacity: 0; transform: translateY(-4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .im-dropdown-item {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          padding: 8px 12px;
          border-radius: 8px;
          border: none;
          background: transparent;
          font-family: 'Outfit', sans-serif;
          font-size: 13px;
          font-weight: 500;
          color: #334155;
          text-align: left;
          cursor: pointer;
          transition: background-color 0.15s ease, color 0.15s ease;
        }
        .im-dropdown-item:hover:not(:disabled) {
          background: #F8FAFC;
          color: #0F172A;
        }
        .im-dropdown-item:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .im-dropdown-item.danger {
          color: #DC2626;
        }
        .im-dropdown-item.danger:hover:not(:disabled) {
          background: #FEF2F2;
          color: #B91C1C;
        }
        .im-dropdown-divider {
          height: 1px;
          background: #F1F5F9;
          margin: 4px 6px;
        }
        @keyframes imSlideDown {
          from {
            opacity: 0;
            transform: translate(-50%, -14px);
          }
          to {
            opacity: 1;
            transform: translate(-50%, 0);
          }
        }
          to {
            opacity: 1;
            transform: translateX(0) scale(1);
          }
        }
        @media (max-width: 640px) {
          .im-toast-popup {
            left: 16px !important;
            right: 16px !important;
            top: 16px !important;
            max-width: none !important;
          }
        }


        .im-avatar-header {
          display: flex;
          justify-content: center;
          align-items: center;
          width: 100%;
        }
        .im-avatar-wrapper {
          width: 84px;
          height: 84px;
          border-radius: 50%;
          border: 3px solid #E2E8F0;
          overflow: hidden;
          box-shadow: 0 4px 14px rgba(0,0,0,0.06);
          background: #F8FAFC;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .im-avatar-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .im-card-body {
          flex: 1;
          justify-content: space-between;
          padding: 16px 20px 20px 20px;
          display: flex;
          flex-direction: column;
          gap: 12px;
          text-align: center;
        }
        .im-card-name {
          text-transform: capitalize;
          font-size: 18px;
          font-weight: 750;
          color: #0F172A;
          margin: 0;
          text-align: center;
        }
        .im-card-details {
          font-size: 13px;
          color: #64748B;
          margin: 0;
          text-align: center;
        }
        .im-card-badges {
          min-height: 56px;
          display: flex;
          gap: 6px;
          flex-direction: column;
          justify-content: center;
        }
        .im-badge-cert {
          background: #E6F9F5;
          color: #00D1B2;
          font-size: 10.5px;
          font-weight: 700;
          padding: 4px 10px;
          border-radius: 20px;
          text-transform: uppercase;
          letter-spacing: 0.3px;
        }
        .im-badge-level {
          background: #FFF3E0;
          color: #FF9800;
          font-size: 10.5px;
          font-weight: 700;
          padding: 4px 10px;
          border-radius: 20px;
          text-transform: uppercase;
          letter-spacing: 0.3px;
        }
        .im-card-divider {
          height: 1px;
          background: #E2E8F0;
          width: 100%;
          margin: 4px 0;
        }
        .im-card-stats {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .im-card-stat {
          display: flex;
          flex-direction: column;
          gap: 2px;
          text-align: left;
        }
        .im-card-stat .stat-label {
          font-size: 11px;
          color: #94A3B8;
          font-weight: 600;
          text-transform: uppercase;
        }
        .im-card-stat .stat-value {
          font-size: 14px;
          color: #0F172A;
          font-weight: 700;
        }
        .im-card-footer {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-top: auto;
          width: 100%;
        }
        .im-card-view-profile {
          flex: 1;
          padding: 9px 12px;
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 700;
          color: #0F172A;
          cursor: pointer;
          transition: all 0.2s;
          text-align: center;
        }
        .im-card-view-profile:hover {
          background: #0F172A;
          color: #FFFFFF;
          border-color: #0F172A;
        }
        .im-card-edit {
          width: 38px;
          height: 38px;
          border: 1px solid #E2E8F0;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #64748B;
          cursor: pointer;
          background: #FFFFFF;
          transition: all 0.2s;
          flex-shrink: 0;
        }
        .im-card-edit:hover {
          background: #F0FDFA;
          color: #0D9488;
          border-color: #00D1B2;
        }
        .im-card-delete {
          width: 38px;
          height: 38px;
          border: 1px solid #E2E8F0;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #94A3B8;
          cursor: pointer;
          background: #FFFFFF;
          transition: all 0.2s;
          flex-shrink: 0;
        }
        .im-card-delete:hover {
          background: #FEF2F2;
          color: #EF4444;
          border-color: #F87171;
        }

        @keyframes imSlideDownForm {
          from {
            opacity: 0;
            transform: translateY(-12px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        /* Mobile adjustments: Form appears on TOP in mobile & tablet */
        @media (max-width: 1100px) {
          .im-content-layout {
            display: flex;
            flex-direction: column;
            gap: 20px;
          }
          .im-right-column {
            width: 100%;
            position: static;
            max-height: none;
            order: -1 !important; /* Put Add / Edit Instructor form on TOP in mobile & tablet */
            margin-bottom: 8px;
            box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.08), 0 0 0 1px rgba(13, 148, 136, 0.15);
            animation: imSlideDownForm 0.25s cubic-bezier(0.16, 1, 0.3, 1);
          }
          .im-left-column {
            width: 100%;
            order: 2 !important;
          }
        }

        @media (max-width: 768px) {
          .im-main {
            margin-top: 64px !important;
            padding: 14px 12px 90px 12px !important;
            gap: 12px !important;
            width: 100% !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
          }
          .im-header {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 8px !important;
          }
          .im-header-actions {
            width: 100% !important;
            gap: 8px !important;
          }
          .im-header-actions > button {
            flex: 1 1 auto !important;
            min-width: 0 !important;
            padding: 7px 10px !important;
            font-size: 11.5px !important;
            justify-content: center !important;
            white-space: nowrap !important;
            border-radius: 10px !important;
            gap: 5px !important;
          }
          .im-title {
            font-size: 19px !important;
            line-height: 1.25 !important;
          }
          .im-subtitle {
            font-size: 12px !important;
            margin-top: 2px !important;
            line-height: 1.35 !important;
          }
          .im-btn-add-primary {
            width: 100% !important;
            height: 36px !important;
            padding: 6px 14px !important;
            font-size: 12px !important;
            justify-content: center !important;
            border-radius: 8px !important;
          }
          .im-search-bar {
            height: 36px !important;
            padding: 0 10px !important;
            border-radius: 8px !important;
          }
          .im-search-bar input {
            font-size: 12px !important;
          }
          .im-grid {
            grid-template-columns: 1fr !important;
            gap: 10px !important;
          }
          .im-card {
            padding: 12px !important;
            border-radius: 12px !important;
            gap: 6px !important;
          }
          .im-card-avatar,
          .im-avatar-wrap {
            width: 50px !important;
            height: 50px !important;
          }
          .im-avatar-fallback {
            font-size: 19px !important;
          }
          .im-card-name {
            font-size: 15px !important;
            margin: 2px 0 0 0 !important;
          }
          .im-card-details {
            font-size: 11.5px !important;
            margin: 1px 0 !important;
          }
          .im-card-badges {
            gap: 4px !important;
            margin-top: 4px !important;
          }
          .im-badge-cert,
          .im-badge-level {
            font-size: 10px !important;
            padding: 2px 7px !important;
          }
          .im-card-actions {
            padding-top: 8px !important;
            margin-top: 6px !important;
            gap: 6px !important;
          }
          .im-card-actions button {
            padding: 6px 10px !important;
            font-size: 11.5px !important;
            border-radius: 8px !important;
            height: 32px !important;
          }
          .im-right-column {
            padding: 16px 14px !important;
            border-radius: 14px !important;
            order: -1 !important;
            margin-bottom: 8px !important;
          }
          .form-row {
            flex-direction: column !important;
            gap: 10px !important;
          }
        }
      `}</style>
    </div>
  );
};

export default InstructorManagement;
