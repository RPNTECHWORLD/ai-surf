import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import DateRangeFilterBar from '../components/DateRangeFilterBar';

const API = import.meta.env.VITE_API_URL || '';


const StudentsManagement = () => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (location.state?.openAddModal || params.get('action') === 'add' || params.get('add') === 'true') {
      setShowModal(true);
      setAddMode('single');
      if (window.history.replaceState) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, [location]);
  const getIsoDate = (offset = 0) => {
    const d = new Date();
    if (offset !== 0) d.setDate(d.getDate() + offset);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };
  const [students, setStudents] = useState([]);
  const [pendingUpiBookings, setPendingUpiBookings] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState('All');
  const [instructorFilter, setInstructorFilter] = useState('All');
  const [sessionTimeFilter, setSessionTimeFilter] = useState('All');
  const todayIsoString = getIsoDate(0);
  const [dateFilter, setDateFilter] = useState(todayIsoString);
  const [dateRange, setDateRange] = useState(() => ({
    startDate: todayIsoString,
    endDate: todayIsoString,
    preset: 'today'
  }));
  const [pendingDateFilter, setPendingDateFilter] = useState('All');
  const [pendingSearch, setPendingSearch] = useState('');
  const [swimmingFilter, setSwimmingFilter] = useState('All'); // 'All' | 'Swimmer' | 'Non-Swimmer'
  const [activeStatFilter, setActiveStatFilter] = useState('ACTIVE');
  const [showModal, setShowModal] = useState(false);
  const [modalSchoolSlots, setModalSchoolSlots] = useState([]);
  const [modalSlotsLoading, setModalSlotsLoading] = useState(false);
  const [modalInvite, setModalInvite] = useState(null); // link shown inside the add-student modal after creation
  const [copied, setCopied] = useState(false);
  const [copiedInviteId, setCopiedInviteId] = useState(null);
  const [inviteModalData, setInviteModalData] = useState(null);
  const [inviteLinkCopied, setInviteLinkCopied] = useState(false);
  // School Batch Registration Invite states
  const [showSchoolInviteModal, setShowSchoolInviteModal] = useState(false);
  const [inviteCapacityCount, setInviteCapacityCount] = useState(3);
  const [inviteCourseDuration, setInviteCourseDuration] = useState('3 Days Course');
  const [inviteStartDate, setInviteStartDate] = useState('');
  const [inviteSessionTime, setInviteSessionTime] = useState('');
  const [inviteSchoolSlots, setInviteSchoolSlots] = useState([]);
  const [inviteSlotsLoading, setInviteSlotsLoading] = useState(false);
  const [inviteNickname, setInviteNickname] = useState('');
  const [editingInviteCode, setEditingInviteCode] = useState(null);
  const [editingNicknameVal, setEditingNicknameVal] = useState('');
  const [savingNicknameCode, setSavingNicknameCode] = useState(null);
  const [inviteSearchQuery, setInviteSearchQuery] = useState('');
  const [createdSchoolInvite, setCreatedSchoolInvite] = useState(null);
  const [schoolInviteLoading, setSchoolInviteLoading] = useState(false);
  const [copiedSchoolInviteCode, setCopiedSchoolInviteCode] = useState(null);
  const [schoolInvitesList, setSchoolInvitesList] = useState([]);
  const [showActiveInvitesOnly, setShowActiveInvitesOnly] = useState(false);
  const [inviteHistoryDateFilter, setInviteHistoryDateFilter] = useState('');
  const [showInviteLinksPanel, setShowInviteLinksPanel] = useState(false);
  const [inviteModalTab, setInviteModalTab] = useState('generate'); // 'generate' | 'history'
  const [attendanceModal, setAttendanceModal] = useState(null); // student object to mark attendance
  const [attSaving, setAttSaving] = useState(false);
  const [attError, setAttError] = useState('');
  const DEFAULT_SLOTS = [];

  const SLOT_THEMES = [
    { name: 'Teal', primary: '#0D9488', dark: '#0F766E', light: '#ECFDF5', border: '#059669' },
    { name: 'Blue', primary: '#0284C7', dark: '#0369A1', light: '#EFF6FF', border: '#0284C7' },
    { name: 'Purple', primary: '#7C3AED', dark: '#6D28D9', light: '#F5F3FF', border: '#7C3AED' },
    { name: 'Amber', primary: '#D97706', dark: '#B45309', light: '#FFFBEB', border: '#D97706' },
    { name: 'Rose', primary: '#E11D48', dark: '#BE123C', light: '#FFF1F2', border: '#E11D48' }
  ];
  const getSlotTheme = (idx) => SLOT_THEMES[Math.abs(idx) % SLOT_THEMES.length];

  const [configuredSlots, setConfiguredSlots] = useState(DEFAULT_SLOTS);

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
          if (data && data.status === 'success' && Array.isArray(data.slots) && data.slots.length > 0) {
            setConfiguredSlots(data.slots);
          }
        })
        .catch(() => { });
    } catch (e) { }

    const handleSlotsSync = (e) => {
      if (e?.detail && Array.isArray(e.detail) && e.detail.length > 0) {
        setConfiguredSlots(e.detail);
      }
    };
    window.addEventListener('session_slots_updated', handleSlotsSync);
    return () => {
      isCancelled = true;
      window.removeEventListener('session_slots_updated', handleSlotsSync);
    };
  }, []);

  const availableSlotsForDate = useMemo(() => {
    const activeSlots = (configuredSlots || []).filter(s => s.active !== false);
    if (!dateFilter || dateFilter === 'All') {
      return activeSlots;
    }
    const parts = String(dateFilter).split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      if (!isNaN(year) && !isNaN(month) && !isNaN(day)) {
        const d = new Date(year, month, day);
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const selectedDayOfWeek = dayNames[d.getDay()];
        return activeSlots.filter(s => Array.isArray(s.days) && s.days.includes(selectedDayOfWeek));
      }
    }
    return activeSlots;
  }, [configuredSlots, dateFilter]);

  useEffect(() => {
    if (sessionTimeFilter !== 'All') {
      const exists = availableSlotsForDate.some(s => {
        const t = s.time || s.startTime;
        return t === sessionTimeFilter || sessionTimeFilter.startsWith(t) || t.startsWith(sessionTimeFilter);
      });
      if (!exists) {
        setSessionTimeFilter('All');
      }
    }
  }, [availableSlotsForDate, sessionTimeFilter]);

  const [saving, setSaving] = useState(false);
  const [addEmailError, setAddEmailError] = useState('');
  const addDaysToDate = (startDateStr, days) => {
    if (!startDateStr) return '';
    const numDays = parseInt(days, 10);
    if (isNaN(numDays) || numDays <= 0) return startDateStr;
    const parts = String(startDateStr).split('-');
    if (parts.length === 3) {
      const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      d.setDate(d.getDate() + (numDays - 1));
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }
    const d = new Date(startDateStr);
    if (isNaN(d.getTime())) return '';
    d.setDate(d.getDate() + (numDays - 1));
    return d.toISOString().split('T')[0];
  };

  const calculateDaysBetween = (startStr, endStr) => {
    if (!startStr || !endStr) return null;
    const sParts = String(startStr).split('-');
    const eParts = String(endStr).split('-');
    if (sParts.length === 3 && eParts.length === 3) {
      const s = new Date(parseInt(sParts[0], 10), parseInt(sParts[1], 10) - 1, parseInt(sParts[2], 10));
      const e = new Date(parseInt(eParts[0], 10), parseInt(eParts[1], 10) - 1, parseInt(eParts[2], 10));
      const diffTime = e.getTime() - s.getTime();
      const diffDays = Math.round(diffTime / (1000 * 3600 * 24)) + 1;
      return diffDays > 0 ? diffDays : 1;
    }
    const s = new Date(startStr);
    const e = new Date(endStr);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return null;
    const diffTime = e.getTime() - s.getTime();
    const diffDays = Math.round(diffTime / (1000 * 3600 * 24)) + 1;
    return diffDays > 0 ? diffDays : 1;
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

  const parseDateString = (dateStr) => {
    if (!dateStr) return '';
    const s = String(dateStr).trim();
    if (s.includes('-') || s.includes('/')) {
      const parts = s.split(/[-/]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          // YYYY-MM-DD
          return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
        } else if (parts[2].length === 4) {
          // DD-MM-YYYY
          return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
      }
    }
    return s;
  };

  const defaultStartDate = new Date().toISOString().split('T')[0];
  const defaultEndDate = addDaysToDate(defaultStartDate, 3);

  const parseGuestsArray = (val) => {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) { }
    }
    return [];
  };

  const getStudentGuestsDetails = (studentObj) => {
    if (!studentObj) return [];
    const directList = parseGuestsArray(studentObj.guests_details);
    if (directList.length > 0) return directList;

    try {
      const emailLower = (studentObj.email || '').toLowerCase().trim();
      const nameLower = (studentObj.name || '').toLowerCase().trim();

      const savedUser = JSON.parse(sessionStorage.getItem('user') || '{}');
      if ((emailLower && (savedUser.email || '').toLowerCase().trim() === emailLower) ||
        (nameLower && (savedUser.name || '').toLowerCase().trim() === nameLower)) {
        const userGuests = parseGuestsArray(savedUser.guests_details);
        if (userGuests.length > 0) return userGuests;
      }

      const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
      const req = reqs.find(r =>
        (emailLower && (r.student_email || r.email || '').toLowerCase().trim() === emailLower) ||
        (nameLower && (r.student_name || r.name || '').toLowerCase().trim() === nameLower)
      );
      if (req) {
        const reqGuests = parseGuestsArray(req.guests_details);
        if (reqGuests.length > 0) return reqGuests;
      }

      const mockStudents = JSON.parse(localStorage.getItem('mock_students_data') || '[]');
      const mock = mockStudents.find(m =>
        (emailLower && (m.email || '').toLowerCase().trim() === emailLower) ||
        (nameLower && (m.name || '').toLowerCase().trim() === nameLower)
      );
      if (mock) {
        const mockGuests = parseGuestsArray(mock.guests_details);
        if (mockGuests.length > 0) return mockGuests;
      }

      const savedAccs = JSON.parse(localStorage.getItem('savedAccounts') || '[]');
      const acc = savedAccs.find(a =>
        (emailLower && (a.email || '').toLowerCase().trim() === emailLower) ||
        (nameLower && (a.name || '').toLowerCase().trim() === nameLower)
      );
      if (acc) {
        const accGuests = parseGuestsArray(acc.guests_details);
        if (accGuests.length > 0) return accGuests;
      }
    } catch (e) { }

    return [];
  };

  const getStudentGuestCount = (studentObj) => {
    if (!studentObj) return 0;
    const details = getStudentGuestsDetails(studentObj);
    if (details && Array.isArray(details) && details.length > 0) return details.length;
    return 0;
  };

  const [form, setForm] = useState({
    name: '', email: '', password: '', level: 'Beginner', instructor_id: '',
    gender: 'Male',
    swimming_ability: 'Swimmer',
    whatsapp_number: '', dob: '', age: '', course_duration: '3 Days Course', session_time: '',
    start_date: defaultStartDate, end_date: defaultEndDate,
    guests: []
  });

  const handleCourseDurationChange = (val) => {
    const match = String(val).match(/^(\d+)/);
    const num = match ? parseInt(match[1], 10) : parseInt(val, 10);
    if (!isNaN(num) && num > 0) {
      const durLabel = `${num} ${num === 1 ? 'Day' : 'Days'} Course`;
      const newEnd = form.start_date ? addDaysToDate(form.start_date, num) : form.end_date;
      setForm(prev => ({
        ...prev,
        course_duration: durLabel,
        end_date: newEnd
      }));
    } else {
      setForm(prev => ({
        ...prev,
        course_duration: val
      }));
    }
  };

  const handleStartDateChange = (newStart) => {
    const match = (form.course_duration || '').match(/^(\d+)/);
    const currentDays = match ? parseInt(match[1], 10) : (calculateDaysBetween(form.start_date, form.end_date) || 3);
    const newEnd = addDaysToDate(newStart, currentDays);
    setForm(prev => ({
      ...prev,
      start_date: newStart,
      end_date: newEnd
    }));
  };

  const handleEndDateChange = (newEnd) => {
    const calculatedDays = calculateDaysBetween(form.start_date, newEnd) || 1;
    const durationLabel = `${calculatedDays} ${calculatedDays === 1 ? 'Day' : 'Days'} Course`;
    setForm(prev => ({
      ...prev,
      end_date: newEnd,
      course_duration: durationLabel
    }));
  };

  const handleAddSingleGuest = () => {
    setForm(prev => ({
      ...prev,
      guests: [...(prev.guests || []), { name: '', dob: '', age: '', gender: 'Male', swimming_ability: 'Swimmer', level: 'Beginner', phone: '' }]
    }));
  };

  const handleSingleGuestChange = (gIdx, field, value) => {
    setForm(prev => {
      const cur = [...(prev.guests || [])];
      if (!cur[gIdx]) return prev;
      const updated = { ...cur[gIdx], [field]: value };
      if (field === 'dob') {
        const computed = calculateAge(value);
        updated.age = computed ? String(computed) : '';
      }
      cur[gIdx] = updated;
      return { ...prev, guests: cur };
    });
  };

  const handleDeleteSingleGuest = (gIdx) => {
    setForm(prev => ({
      ...prev,
      guests: (prev.guests || []).filter((_, i) => i !== gIdx)
    }));
  };

  const closeModal = () => {
    setShowModal(false);
    setModalInvite(null);
    setAddedStudentSummary(null);
    setAddMode('single');
    setCopied(false);
    setCsvFileName('');
    setBulkRows([
      { name: '', email: '', phone: '', dob: '', age: '', level: 'Beginner', swimming_ability: 'Swimmer', days: 3, course_duration: '3 Days Course', start_date: '', end_date: '', instructor_id: '', guests: [] }
    ]);
    setForm({
      name: '', email: '', password: '', level: 'Beginner', instructor_id: '',
      swimming_ability: 'Swimmer',
      whatsapp_number: '', dob: '', age: '', course_duration: '3 Days Course', session_time: '',
      start_date: new Date().toISOString().split('T')[0], end_date: addDaysToDate(new Date().toISOString().split('T')[0], 3),
      guests: []
    });
  };

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = sessionStorage.getItem('user') || localStorage.getItem('user');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  const userRole = (currentUser?.role || '').toLowerCase().trim();
  const isStudent = userRole === 'athlete' || userRole === 'student';
  const isCoach = userRole === 'coach' || userRole === 'instructor';
  const currentCoachName = currentUser?.name || '';
  const currentCoachId = currentUser?.instructor_id || currentUser?.id || null;

  const activeSchoolName = (() => {
    try {
      const savedSchool = sessionStorage.getItem('activeSchool') || localStorage.getItem('activeSchool');
      if (savedSchool) {
        try {
          const parsed = JSON.parse(savedSchool);
          if (parsed && typeof parsed === 'object') {
            if (parsed.name && parsed.name.toLowerCase() !== 'school admin') {
              return typeof parsed.name === 'string' ? parsed.name : (parsed.name?.name || null);
            }
          } else if (typeof parsed === 'string' && parsed.toLowerCase() !== 'school admin') {
            return parsed;
          }
        } catch (e) {
          if (savedSchool.toLowerCase() !== 'school admin') return savedSchool;
        }
      }
      const savedUser = sessionStorage.getItem('user') || localStorage.getItem('user');
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        if (parsed.school_name && parsed.school_name.toLowerCase() !== 'school admin') {
          return typeof parsed.school_name === 'string' ? parsed.school_name : (parsed.school_name?.name || null);
        }
        if (parsed.school && parsed.school.toLowerCase() !== 'school admin') {
          return typeof parsed.school === 'string' ? parsed.school : (parsed.school?.name || null);
        }
        if (parsed.school_details?.name && parsed.school_details.name.toLowerCase() !== 'school admin') {
          return parsed.school_details.name;
        }
      }
    } catch (e) { }
    return null;
  })();

  const schoolLower = (activeSchoolName || '').toLowerCase().trim();
  const isViewAdmin = userRole === 'guest_admin' && (currentUser?.guest_role === 'view_admin' || currentUser?.is_view_admin);
  const isSuperAdmin = currentUser?.role === 'superadmin' || schoolLower === 'super admin';
  const isHeadCoach = Boolean(currentUser?.is_head_coach || userRole === 'head_coach');
  const isAdminOrSchoolAdmin = !isViewAdmin && (isSuperAdmin || userRole === 'admin' || userRole === 'guest_admin' || userRole === 'school' || userRole === 'school_admin' || userRole === 'schooladmin' || isHeadCoach);
  const canManagePendingRequests = !isViewAdmin && isAdminOrSchoolAdmin && (!isCoach || isHeadCoach);

  const loggedInCoach = useMemo(() => {
    if (!instructors || instructors.length === 0) return null;
    if (currentCoachId) {
      const byId = instructors.find(i => String(i.id) === String(currentCoachId) || parseInt(i.id) === parseInt(currentCoachId));
      if (byId) return byId;
    }
    if (currentCoachName) {
      return instructors.find(i => i.name && i.name.toLowerCase().trim() === currentCoachName.toLowerCase().trim());
    }
    return null;
  }, [instructors, currentCoachId, currentCoachName]);

  const coachAffiliatedSchool = (loggedInCoach?.school || currentUser?.school || currentUser?.school_name || activeSchoolName || '').trim();
  const isCoachFreelance = isCoach && (
    coachAffiliatedSchool.toLowerCase() === 'individual / freelance coach' ||
    (currentUser?.school || '').toLowerCase().trim() === 'individual / freelance coach'
  );
  // School coach ("schoola assign aagi iruka coach"): cannot see student phone numbers or delete students
  // Individual / Freelance Coach: works just like a school ("oru school mathiri dhan"), can view phone numbers, add & delete students
  const isSchoolCoach = isCoach && !isCoachFreelance && !isHeadCoach;

  // Both School Admins and Individual / Freelance Coaches can create and share registration invite links
  const canCreateInviteLink = !isViewAdmin && (isAdminOrSchoolAdmin || (isCoach && (isCoachFreelance || isHeadCoach)));

  // If coach belongs to a school ("oru schoola irutha"), they cannot add students.
  // Only Admins and Individual / Freelance Coaches can add students.
  const canAddStudent = !isViewAdmin && (isAdminOrSchoolAdmin || (isCoach && (isCoachFreelance || isHeadCoach)));

  // If coach belongs to a school ("schoola assion aki iruka coachla dhan athula pana mudiya kudathu"), they cannot delete students.
  // Only Admins and Individual / Freelance Coaches can delete students.
  const canDeleteStudent = !isViewAdmin && (isAdminOrSchoolAdmin || (isCoach && (isCoachFreelance || isHeadCoach)));

  // Both School Admins and Individual / Freelance Coaches (as well as Head Coaches) can edit student Dates & Expected Time
  const canEditStudentDatesAndTime = !isViewAdmin && (isAdminOrSchoolAdmin || (isCoach && (isCoachFreelance || isHeadCoach)));

  const resolveUserSchool = () => {
    const raw = currentUser?.school || currentUser?.school_name;
    if (!raw) return '';
    if (typeof raw === 'string') return raw;
    if (typeof raw === 'object') return raw.name || raw.school_name || '';
    return '';
  };
  const fallbackUserSchool = resolveUserSchool();

  const effectiveSchool = (isCoach && isCoachFreelance)
    ? 'Individual / Freelance Coach'
    : (activeSchoolName && schoolLower !== 'school admin' && schoolLower !== 'super admin')
      ? activeSchoolName
      : (fallbackUserSchool && fallbackUserSchool.toLowerCase() !== 'school admin' && fallbackUserSchool.toLowerCase() !== 'super admin')
        ? fallbackUserSchool
        : '';
  const effectiveSchoolLower = effectiveSchool.toLowerCase().trim();
  const isDefaultSchool = !activeSchoolName || (typeof activeSchoolName === 'string' && activeSchoolName.toLowerCase() === 'school admin');

  const [allSessions, setAllSessions] = useState([]);
  const [expandedGuestStudentId, setExpandedGuestStudentId] = useState(null);
  const [editingStudentDates, setEditingStudentDates] = useState(null);
  const [editStudentSearch, setEditStudentSearch] = useState('');
  const [showEditStudentList, setShowEditStudentList] = useState(false);
  const [savingDates, setSavingDates] = useState(false);
  const [editingStudentTime, setEditingStudentTime] = useState(null);
  const [savingTime, setSavingTime] = useState(false);

  const handleSaveStudentTime = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!editingStudentTime || !editingStudentTime.id) return;
    setSavingTime(true);
    try {
      const token = sessionStorage.getItem('token');
      const res = await fetch(`${API}/api/students/${editingStudentTime.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          session_time: editingStudentTime.session_time || ''
        })
      });
      if (res.ok) {
        setStudents(prev => prev.map(s =>
          s.id === editingStudentTime.id
            ? { ...s, session_time: editingStudentTime.session_time || '' }
            : s
        ));
        setEditingStudentTime(null);
        if (typeof showToast === 'function') {
          showToast('Expected time updated successfully');
        }
      } else {
        alert('Failed to update student expected time. Please try again.');
      }
    } catch (err) {
      console.error('Failed to update student expected time:', err);
      alert('Error updating expected time. Please check network connection.');
    } finally {
      setSavingTime(false);
    }
  };

  const toggleGuestDropdown = (studentId) => {
    setExpandedGuestStudentId(prev => (prev === studentId ? null : studentId));
  };

  const handleSaveStudentDates = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!editingStudentDates || !editingStudentDates.id) return;
    setSavingDates(true);
    try {
      const token = sessionStorage.getItem('token');
      const res = await fetch(`${API}/api/students/${editingStudentDates.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          start_date: editingStudentDates.start_date || '',
          end_date: editingStudentDates.end_date || '',
          course_duration: editingStudentDates.course_duration || undefined,
          ...(editingStudentDates.session_time ? { session_time: editingStudentDates.session_time } : {})
        })
      });
      if (res.ok) {
        setStudents(prev => prev.map(s =>
          s.id === editingStudentDates.id
            ? {
              ...s,
              start_date: editingStudentDates.start_date,
              end_date: editingStudentDates.end_date,
              course_duration: editingStudentDates.course_duration || s.course_duration,
              session_time: editingStudentDates.session_time || s.session_time
            }
            : s
        ));
        setEditingStudentDates(null);
      } else {
        alert('Failed to update student dates. Please try again.');
      }
    } catch (err) {
      console.error('Failed to update student dates:', err);
      alert('Error updating dates. Please check network connection.');
    } finally {
      setSavingDates(false);
    }
  };

  const fetchStudents = () => {
    setLoading(true);
    let targetSch = effectiveSchool || fallbackUserSchool;
    if (typeof targetSch === 'object') targetSch = targetSch?.name || '';
    if (targetSch && (targetSch.toLowerCase() === 'school admin' || targetSch.toLowerCase() === 'super admin')) targetSch = '';

    // Strict school isolation: Non-superadmins must NEVER query or see school=all
    let url = '';
    if (isSuperAdmin) {
      url = targetSch ? `${API}/api/students?school=${encodeURIComponent(targetSch)}` : `${API}/api/students?school=all`;
    } else {
      url = targetSch ? `${API}/api/students?school=${encodeURIComponent(targetSch)}` : `${API}/api/students?school=none`;
    }
    if (isCoach && !isHeadCoach && currentCoachId) {
      url += (url.includes('?') ? '&' : '?') + `instructor_id=${encodeURIComponent(currentCoachId)}`;
    }
    fetch(url)
      .then(r => r.json())
      .then(data => {
        const list = Array.isArray(data) ? data : [];
        if (!isSuperAdmin && targetSch) {
          const normTarget = targetSch.toLowerCase().trim();
          setStudents(list.filter(s => (s.school || '').toLowerCase().trim() === normTarget));
        } else {
          setStudents(list);
        }
      })
      .catch(() => { })
      .finally(() => setLoading(false));

    if (targetSch) {
      fetch(`${API}/api/school/bookings?school_name=${encodeURIComponent(targetSch)}`)
        .then(r => (r.ok ? r.json() : null))
        .then(data => {
          if (Array.isArray(data?.bookings)) {
            setPendingUpiBookings(data.bookings.filter(b => b.payment_status === 'pending_verification'));
          }
        })
        .catch(() => { });
    }
  };

  const [reqRefreshKey, setReqRefreshKey] = useState(0);

  useEffect(() => {
    fetchStudents();
    let targetSch = effectiveSchool || fallbackUserSchool;
    if (typeof targetSch === 'object') targetSch = targetSch?.name || '';
    if (targetSch && targetSch.toLowerCase() === 'school admin') targetSch = '';

    const instUrl = (targetSch && !isSuperAdmin)
      ? `${API}/api/instructors?school=${encodeURIComponent(targetSch)}`
      : (isSuperAdmin ? `${API}/api/instructors` : `${API}/api/instructors?school=none`);
    fetch(instUrl)
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data)) {
          setInstructors(data.filter(i => i.is_active !== false && (i.approval_status || '').toLowerCase() !== 'pending' && (i.approval_status || '').toLowerCase() !== 'rejected'));
        }
      })
      .catch(() => { });

    const sessUrl = (targetSch && !isSuperAdmin)
      ? `${API}/api/sessions?school=${encodeURIComponent(targetSch)}`
      : (isSuperAdmin ? `${API}/api/sessions` : '');
    if (sessUrl) {
      fetch(sessUrl)
        .then(r => r.json())
        .then(data => { if (Array.isArray(data)) setAllSessions(data); })
        .catch(() => { });
    }

    const onStorageChange = () => {
      fetchStudents();
      if (sessUrl) {
        fetch(sessUrl)
          .then(r => r.json())
          .then(data => { if (Array.isArray(data)) setAllSessions(data); })
          .catch(() => { });
      }
      setReqRefreshKey(k => k + 1);
    };
    window.addEventListener('storage', onStorageChange);
    window.addEventListener('focus', onStorageChange);
    window.addEventListener('user_updated', onStorageChange);
    window.addEventListener('session_slots_updated', onStorageChange);
    return () => {
      window.removeEventListener('storage', onStorageChange);
      window.removeEventListener('focus', onStorageChange);
      window.removeEventListener('user_updated', onStorageChange);
      window.removeEventListener('session_slots_updated', onStorageChange);
    };
  }, [effectiveSchool, isSuperAdmin]);

  const levels = ['Beginner', 'Advance Beginner', 'Intermediate', 'Advance Intermediate', 'Pro'];

  const normalizeLevel = (lvl) => {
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

  const approvedStudents = useMemo(() => {
    // Pure AWS Backend Students Only - Approved students
    const list = Array.isArray(students) ? students : [];
    const seenIds = new Set();
    const valid = list.filter(s => {
      if (!s || !s.id) return false;
      if (s.approval_status === 'pending' || s.approval_status === 'rejected') return false;
      if (seenIds.has(s.id)) return false;
      seenIds.add(s.id);

      const studentSchool = (s.school || s.school_name || '').toLowerCase().trim();

      // 1. In School View (!isCoach): Exclude students assigned to an Individual / Freelance Coach
      if (!isCoach) {
        if (studentSchool === 'individual / freelance coach') return false;
        if (s.instructor_id) {
          const inst = instructors.find(i => String(i.id) === String(s.instructor_id));
          if (inst && (inst.school || '').toLowerCase().trim() === 'individual / freelance coach') {
            return false;
          }
        }
      }

      // 2. School-level multi-tenant isolation
      if (effectiveSchoolLower && !isSuperAdmin && !isCoach) {
        if (studentSchool && studentSchool !== effectiveSchoolLower) return false;
      }

      return true;
    });

    // Coach Role Isolation: Only show students assigned to THIS coach (via primary instructor assignment, creator, or sessions)
    if (isCoach && !isHeadCoach && (currentCoachName || currentCoachId)) {
      const cNameLower = (currentCoachName || '').toLowerCase().trim();

      const coachStudentIdsFromSessions = new Set();
      const coachStudentNamesFromSessions = new Set();

      const coachIds = new Set(
        [
          currentCoachId,
          loggedInCoach?.id,
          currentUser?.instructor_id,
          currentUser?.id,
        ].filter(Boolean).map(String)
      );

      allSessions.forEach(sess => {
        const sSchool = (sess.school || '').toLowerCase().trim();
        if (isCoachFreelance) {
          if (sSchool && sSchool !== 'individual / freelance coach') return;
        } else if (coachAffiliatedSchool) {
          if (sSchool && sSchool !== coachAffiliatedSchool.toLowerCase() && sSchool !== effectiveSchoolLower) return;
        }

        const sessInstId = sess.instructor_id != null && sess.instructor_id !== '' ? String(sess.instructor_id) : '';
        const sessInstIds = Array.isArray(sess.instructor_ids) ? sess.instructor_ids.map(String) : [];
        let instMatch = false;

        // Strict ID check: if session has coach IDs, check ONLY coach IDs
        if (sessInstId || sessInstIds.length > 0) {
          instMatch = Array.from(coachIds).some(cId => sessInstId === cId || sessInstIds.includes(cId));
        } else if (cNameLower) {
          const sInstLower = (sess.instructor || sess.instructor_name || '').toLowerCase().trim();
          instMatch = sInstLower === cNameLower;
        }

        if (instMatch) {
          if (sess.student_id) coachStudentIdsFromSessions.add(String(sess.student_id));
          if (!sess.student_id && sess.student) coachStudentNamesFromSessions.add(sess.student.toLowerCase().trim());
        }
      });

      return valid.filter(s => {
        const studentSchool = (s.school || s.school_name || '').toLowerCase().trim();

        // Match 1: Primary Instructor ID Assignment
        const sInstId = s.instructor_id != null && s.instructor_id !== '' ? String(s.instructor_id) : '';
        const isDirectInstructor = Boolean(sInstId && coachIds.has(sInstId));

        // If explicitly assigned to a DIFFERENT coach, do NOT show to this coach!
        if (sInstId && !coachIds.has(sInstId)) {
          return false;
        }

        // Match 2: Primary Instructor Name Assignment (ONLY if student has NO instructor_id)
        const sInstNameLower = (s.instructor || s.instructor_name || '').toLowerCase().trim();
        const isInstructorNameMatch = Boolean(
          !sInstId && cNameLower && sInstNameLower && (sInstNameLower === cNameLower)
        );

        // Match 3: Created by Coach
        const sCreatorId = s.created_by_user_id != null ? String(s.created_by_user_id) : '';
        const isCreatedByCoach = Boolean(sCreatorId && coachIds.has(sCreatorId));

        // Match 4: Session Assignment
        const sIdStr = s.id != null ? String(s.id) : '';
        const sNameLower = (s.name || '').toLowerCase().trim();
        const sessionMatch = (sIdStr && coachStudentIdsFromSessions.has(sIdStr)) || (!sIdStr && sNameLower && coachStudentNamesFromSessions.has(sNameLower));

        // Affiliation isolation:
        if (isCoachFreelance) {
          // Individual freelance coach: MUST be freelance school or created by this coach
          const isFreelanceStudent = studentSchool === 'individual / freelance coach' || (!studentSchool && (isCreatedByCoach || isDirectInstructor));
          if (!isFreelanceStudent) return false;
          return isDirectInstructor || isInstructorNameMatch || isCreatedByCoach || sessionMatch;
        } else if (coachAffiliatedSchool) {
          // School coach: student MUST belong to this coach's school
          if (studentSchool && studentSchool !== coachAffiliatedSchool.toLowerCase() && studentSchool !== effectiveSchoolLower) {
            return false;
          }
          if (studentSchool === 'individual / freelance coach') return false;

          return isDirectInstructor || isInstructorNameMatch || sessionMatch;
        }

        return isDirectInstructor || isInstructorNameMatch || isCreatedByCoach || sessionMatch;
      });
    }

    return valid;
  }, [students, instructors, allSessions, isCoach, isHeadCoach, isCoachFreelance, coachAffiliatedSchool, currentCoachName, currentCoachId, loggedInCoach, currentUser, effectiveSchoolLower, isSuperAdmin]);

  const handleStatClick = (label) => {
    setActiveStatFilter(label);
    if (label === 'TOTAL') {
      setLevelFilter('All');
      setDateRange({ startDate: '', endDate: '', preset: 'all' });
      setDateFilter('All');
    } else if (label === 'ACTIVE') {
      setLevelFilter('All');
      if (dateRange.preset === 'all') {
        const todayIso = getIsoDate(0);
        setDateRange({ startDate: todayIso, endDate: todayIso, preset: 'today' });
        setDateFilter(todayIso);
      }
    } else if (label === 'UPCOMING') {
      setLevelFilter('All');
    } else if (label === 'BEGINNER') {
      setLevelFilter('Beginner');
    } else if (label === 'ADV. BEGINNER') {
      setLevelFilter('Advance Beginner');
    } else if (label === 'INTERMEDIATE') {
      setLevelFilter('Intermediate');
    } else if (label === 'ADV. INTERMEDIATE') {
      setLevelFilter('Advance Intermediate');
    } else if (label === 'ADVANCED' || label === 'PRO') {
      setLevelFilter('Pro');
    }
  };

  function parseLocalDateOnly(dateStr) {
    if (!dateStr) return null;
    if (dateStr instanceof Date) {
      return new Date(dateStr.getFullYear(), dateStr.getMonth(), dateStr.getDate());
    }
    const s = String(dateStr).trim();
    if (!s) return null;

    // Handle YYYY-MM-DD or YYYY/MM/DD
    const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (ymd) {
      return new Date(parseInt(ymd[1], 10), parseInt(ymd[2], 10) - 1, parseInt(ymd[3], 10));
    }

    // Handle DD-MM-YYYY or DD/MM/YYYY
    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmy) {
      return new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10));
    }

    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    }
    return null;
  }

  function getStudentCourseTotalDays(student) {
    if (!student) return 3;
    if (student.totalDays && !isNaN(parseInt(student.totalDays, 10))) {
      return parseInt(student.totalDays, 10);
    }
    if (student.total_days && !isNaN(parseInt(student.total_days, 10))) {
      return parseInt(student.total_days, 10);
    }
    const durStr = student.course_duration || student.courseDuration || student.course || student.waitlistGroup || '';
    const match = String(durStr).match(/(\d+)\s*Day/i);
    if (match) return parseInt(match[1], 10);
    return 3;
  }

  function getStudentStatusOnDate(student, targetDate) {
    const rawStart = student?.startDate || student?.start_date;
    const totalDays = getStudentCourseTotalDays(student);

    if (!rawStart) {
      return {
        isActive: false,
        status: 'no_date',
        whichDay: 1,
        totalDays
      };
    }

    const startDate = parseLocalDateOnly(rawStart);
    if (!startDate) {
      return {
        isActive: false,
        status: 'invalid_date',
        whichDay: 1,
        totalDays
      };
    }

    const target = targetDate instanceof Date ? targetDate : (parseLocalDateOnly(targetDate) || new Date());
    const targetClean = new Date(target.getFullYear(), target.getMonth(), target.getDate());
    const startClean = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());

    const diffMs = targetClean.getTime() - startClean.getTime();
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
    const dayNumber = diffDays + 1; // Day 1 is startDate itself

    if (dayNumber < 1) {
      return {
        isActive: false,
        status: 'upcoming',
        whichDay: 1,
        totalDays,
        daysUntilStart: Math.abs(diffDays)
      };
    } else if (dayNumber > totalDays) {
      return {
        isActive: false,
        status: 'completed',
        whichDay: totalDays,
        totalDays,
        daysAfterEnd: dayNumber - totalDays
      };
    } else {
      return {
        isActive: true,
        status: 'active',
        whichDay: dayNumber,
        totalDays
      };
    }
  }

  // Target date for evaluating student status:
  // If user selected a specific date in dateFilter, use that date.
  // Otherwise, use today's local date.
  const targetEvaluationDate = React.useMemo(() => {
    if (dateFilter && dateFilter !== 'All') {
      const parsed = parseLocalDateOnly(dateFilter);
      if (parsed) return parsed;
    }
    if (dateRange && dateRange.preset !== 'all') {
      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const start = dateRange.startDate || '';
      const end = dateRange.endDate || '';
      if (start && end && start === end) {
        const parsed = parseLocalDateOnly(start);
        if (parsed) return parsed;
      }
      if (start && end && start <= todayStr && todayStr <= end) {
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
      }
      if (end && end >= todayStr && (!start || start <= todayStr)) {
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
      }
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, [dateFilter, dateRange]);

  const calculateCurrentCourseDay = (s, targetDate = targetEvaluationDate) => {
    if (!s) return { which_day: 1, total_days: 3, status: 'no_data', completed: false, isActive: false };
    const res = getStudentStatusOnDate(s, targetDate);
    return {
      which_day: res.whichDay,
      total_days: res.totalDays,
      status: res.status, // 'active' | 'upcoming' | 'completed' | 'no_date'
      completed: res.status === 'completed',
      isActive: res.isActive
    };
  };

  const isStudentActive = (s, targetDate = targetEvaluationDate) => {
    return getStudentStatusOnDate(s, targetDate).isActive;
  };

  const isStudentUpcoming = (s, targetDate = targetEvaluationDate) => {
    return getStudentStatusOnDate(s, targetDate).status === 'upcoming';
  };

  const getStudentEndDate = (student) => {
    if (!student) return '';
    const rawStart = student.startDate || student.start_date;
    if (!rawStart) return student.end_date || student.endDate || '';

    const startDate = parseLocalDateOnly(rawStart);
    if (!startDate) return student.end_date || student.endDate || '';

    const totalDays = getStudentCourseTotalDays(student);
    const end = new Date(startDate);
    end.setDate(startDate.getDate() + (totalDays - 1));

    // If student has a valid end_date >= calculated course end (or manual override when totalDays <= 1), use it
    if (student.end_date) {
      const parsedEnd = parseLocalDateOnly(student.end_date);
      if (parsedEnd && parsedEnd >= startDate && (totalDays <= 1 || parsedEnd >= end)) {
        const y = parsedEnd.getFullYear();
        const m = String(parsedEnd.getMonth() + 1).padStart(2, '0');
        const d = String(parsedEnd.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
      }
    }

    const y = end.getFullYear();
    const m = String(end.getMonth() + 1).padStart(2, '0');
    const d = String(end.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const filtered = approvedStudents.filter(s => {
    const searchLower = (search || '').toLowerCase();
    const sName = (s.name || '').toLowerCase();
    const sEmail = (s.email || '').toLowerCase();
    const sPhone = String(s.whatsapp_number || '');

    const guestList = getStudentGuestsDetails(s);
    const matchGuest = searchLower ? guestList.some(g => {
      const gName = (g.name || '').toLowerCase();
      const gEmail = (g.email || '').toLowerCase();
      const gPhone = String(g.whatsapp_number || g.phone || '');
      if (isSchoolCoach) {
        return gName.includes(searchLower);
      }
      return gName.includes(searchLower) || gEmail.includes(searchLower) || gPhone.includes(searchLower);
    }) : false;

    const matchSearch = isSchoolCoach
      ? (sName.includes(searchLower) || matchGuest)
      : (sName.includes(searchLower) ||
        sEmail.includes(searchLower) ||
        sPhone.includes(search) ||
        matchGuest);

    const isTotalScope = activeStatFilter === 'TOTAL' || (dateRange.preset === 'all' && activeStatFilter !== 'ACTIVE' && activeStatFilter !== 'UPCOMING');
    const isUpcomingScope = activeStatFilter === 'UPCOMING';

    let matchStat = true;
    if (activeStatFilter === 'ACTIVE') {
      matchStat = isStudentActive(s, targetEvaluationDate);
    } else if (activeStatFilter === 'UPCOMING') {
      matchStat = isStudentUpcoming(s, targetEvaluationDate);
    } else if (activeStatFilter === 'BEGINNER') {
      const matchLvl = normalizeLevel(s.level) === 'Beginner' || (guestList || []).some(g => normalizeLevel(g.level || s.level) === 'Beginner');
      matchStat = isTotalScope ? matchLvl : isUpcomingScope ? (isStudentUpcoming(s, targetEvaluationDate) && matchLvl) : (isStudentActive(s, targetEvaluationDate) && matchLvl);
    } else if (activeStatFilter === 'ADV. BEGINNER') {
      const matchLvl = normalizeLevel(s.level) === 'Advance Beginner' || (guestList || []).some(g => normalizeLevel(g.level || s.level) === 'Advance Beginner');
      matchStat = isTotalScope ? matchLvl : isUpcomingScope ? (isStudentUpcoming(s, targetEvaluationDate) && matchLvl) : (isStudentActive(s, targetEvaluationDate) && matchLvl);
    } else if (activeStatFilter === 'INTERMEDIATE') {
      const matchLvl = normalizeLevel(s.level) === 'Intermediate' || (guestList || []).some(g => normalizeLevel(g.level || s.level) === 'Intermediate');
      matchStat = isTotalScope ? matchLvl : isUpcomingScope ? (isStudentUpcoming(s, targetEvaluationDate) && matchLvl) : (isStudentActive(s, targetEvaluationDate) && matchLvl);
    } else if (activeStatFilter === 'ADV. INTERMEDIATE') {
      const matchLvl = normalizeLevel(s.level) === 'Advance Intermediate' || (guestList || []).some(g => normalizeLevel(g.level || s.level) === 'Advance Intermediate');
      matchStat = isTotalScope ? matchLvl : isUpcomingScope ? (isStudentUpcoming(s, targetEvaluationDate) && matchLvl) : (isStudentActive(s, targetEvaluationDate) && matchLvl);
    } else if (activeStatFilter === 'ADVANCED' || activeStatFilter === 'PRO') {
      const matchLvl = normalizeLevel(s.level) === 'Pro' || (guestList || []).some(g => normalizeLevel(g.level || s.level) === 'Pro');
      matchStat = isTotalScope ? matchLvl : isUpcomingScope ? (isStudentUpcoming(s, targetEvaluationDate) && matchLvl) : (isStudentActive(s, targetEvaluationDate) && matchLvl);
    }

    const matchLevel = (!levelFilter || levelFilter === 'All')
      ? true
      : (normalizeLevel(s.level) === normalizeLevel(levelFilter) || (guestList || []).some(g => normalizeLevel(g.level || s.level) === normalizeLevel(levelFilter)));
    const matchInstructor = instructorFilter === 'All' || s.instructor === instructorFilter;
    const matchSession = sessionTimeFilter === 'All' ||
      s.session_time === sessionTimeFilter ||
      (s.session_time && s.session_time.startsWith(sessionTimeFilter)) ||
      (s.session_time && sessionTimeFilter.startsWith(s.session_time));

    // If a specific date or date range is selected:
    let matchDate = true;
    if (activeStatFilter === 'TOTAL') {
      matchDate = true;
    } else if (activeStatFilter === 'UPCOMING' || isUpcomingScope) {
      matchDate = isStudentUpcoming(s, targetEvaluationDate);
    } else if (dateRange && (dateRange.startDate || dateRange.endDate)) {
      if (dateRange.startDate && dateRange.endDate && dateRange.startDate === dateRange.endDate) {
        matchDate = isStudentActive(s, dateRange.startDate) || s.start_date === dateRange.startDate;
      } else {
        const sStart = (s.start_date || '').slice(0, 10);
        const sEnd = (s.end_date || sStart || '').slice(0, 10);
        if (sStart && sEnd) {
          matchDate = (!dateRange.startDate || sEnd >= dateRange.startDate) &&
            (!dateRange.endDate || sStart <= dateRange.endDate);
        } else if (sStart) {
          matchDate = (!dateRange.startDate || sStart >= dateRange.startDate) &&
            (!dateRange.endDate || sStart <= dateRange.endDate);
        } else {
          matchDate = true;
        }
      }
    } else if (dateFilter !== 'All') {
      matchDate = isStudentActive(s, targetEvaluationDate) || s.start_date === dateFilter;
    }

    const sSwim = (s.swimming_ability || 'Swimmer').toLowerCase();
    const matchSwimming = swimmingFilter === 'All' ||
      (swimmingFilter === 'Swimmer' && !sSwim.includes('non') && sSwim !== 'no') ||
      (swimmingFilter === 'Non-Swimmer' && (sSwim.includes('non') || sSwim === 'no'));
    return matchSearch && matchLevel && matchStat && matchInstructor && matchSession && matchDate && matchSwimming;
  });

  const availableDates = React.useMemo(() => {
    const dates = new Set();
    approvedStudents.forEach(s => {
      if (s.start_date && s.start_date.trim()) dates.add(s.start_date.trim());
    });
    return Array.from(dates).sort();
  }, [approvedStudents]);

  const totalApprovedGuests = React.useMemo(() => {
    return approvedStudents.reduce((sum, s) => sum + getStudentGuestCount(s), 0);
  }, [approvedStudents]);

  const totalPeopleCount = approvedStudents.length + totalApprovedGuests;

  const activeStudentsCount = React.useMemo(() => {
    return approvedStudents
      .filter(s => isStudentActive(s, targetEvaluationDate))
      .reduce((sum, s) => sum + 1 + getStudentGuestCount(s), 0);
  }, [approvedStudents, targetEvaluationDate]);

  const { activeScheduledCount, activeNotScheduledCount } = React.useMemo(() => {
    const evalDate = targetEvaluationDate || new Date();
    const isSameEvalDay = (rawDate) => {
      const d = parseLocalDateOnly(rawDate);
      return Boolean(
        d &&
        d.getFullYear() === evalDate.getFullYear() &&
        d.getMonth() === evalDate.getMonth() &&
        d.getDate() === evalDate.getDate()
      );
    };

    const scheduledIds = new Set();
    const scheduledNames = new Set();
    (allSessions || []).forEach(sess => {
      if (!sess || !isSameEvalDay(sess.date || sess.session_date)) return;
      const st = (sess.status || '').toLowerCase().trim();
      if (st === 'cancelled' || st === 'rejected') return;
      if (sess.student_id != null && sess.student_id !== '') scheduledIds.add(String(sess.student_id));
      if (Array.isArray(sess.student_ids)) {
        sess.student_ids.forEach(sid => {
          if (sid != null && sid !== '') scheduledIds.add(String(sid));
        });
      }
      if (sess.student) scheduledNames.add(String(sess.student).toLowerCase().trim());
      if (sess.student_name) scheduledNames.add(String(sess.student_name).toLowerCase().trim());
      if (sess.guest_name) scheduledNames.add(String(sess.guest_name).toLowerCase().trim());
    });

    let scheduled = 0;
    let notScheduled = 0;

    approvedStudents
      .filter(s => isStudentActive(s, targetEvaluationDate))
      .forEach(s => {
        const sName = (s.name || '').toLowerCase().trim();
        const isMainScheduled = Boolean(
          (s.id != null && scheduledIds.has(String(s.id))) ||
          (sName && scheduledNames.has(sName)) ||
          (Array.isArray(s.sessions) && s.sessions.some(ss =>
            ss && isSameEvalDay(ss.date || ss.session_date) &&
            !['cancelled', 'rejected'].includes((ss.status || '').toLowerCase().trim())
          ))
        );
        if (isMainScheduled) scheduled += 1;
        else notScheduled += 1;

        const guests = getStudentGuestsDetails(s) || [];
        if (guests.length > 0) {
          guests.forEach(g => {
            const gName = (g?.name || '').toLowerCase().trim();
            const isGuestScheduled = Boolean(
              (g?.id != null && scheduledIds.has(String(g.id))) ||
              (gName && scheduledNames.has(gName)) ||
              isMainScheduled
            );
            if (isGuestScheduled) scheduled += 1;
            else notScheduled += 1;
          });
        } else {
          const extraGuests = getStudentGuestCount(s);
          if (extraGuests > 0) {
            if (isMainScheduled) scheduled += extraGuests;
            else notScheduled += extraGuests;
          }
        }
      });

    return { activeScheduledCount: scheduled, activeNotScheduledCount: notScheduled };
  }, [approvedStudents, allSessions, targetEvaluationDate]);

  const upcomingStudentsCount = React.useMemo(() => {
    return approvedStudents
      .filter(s => isStudentUpcoming(s, targetEvaluationDate))
      .reduce((sum, s) => sum + 1 + getStudentGuestCount(s), 0);
  }, [approvedStudents, targetEvaluationDate]);

  const levelCounts = React.useMemo(() => {
    const counts = {
      'Beginner': 0,
      'Advance Beginner': 0,
      'Intermediate': 0,
      'Advance Intermediate': 0,
      'Pro': 0
    };

    const isTotalScope = activeStatFilter === 'TOTAL' || (dateRange.preset === 'all' && activeStatFilter !== 'ACTIVE' && activeStatFilter !== 'UPCOMING');
    const isUpcomingScope = activeStatFilter === 'UPCOMING';

    let targetStudents = approvedStudents;
    if (isUpcomingScope) {
      targetStudents = approvedStudents.filter(s => isStudentUpcoming(s, targetEvaluationDate));
    } else if (!isTotalScope) {
      targetStudents = approvedStudents.filter(s => isStudentActive(s, targetEvaluationDate));
    }

    targetStudents.forEach(s => {
      const sLvl = normalizeLevel(s.level);
      if (counts[sLvl] !== undefined) counts[sLvl] += 1;
      else counts['Beginner'] += 1;

      const guests = getStudentGuestsDetails(s) || [];
      guests.forEach(g => {
        const gLvl = normalizeLevel(g.level || s.level);
        if (counts[gLvl] !== undefined) counts[gLvl] += 1;
        else counts['Beginner'] += 1;
      });
    });
    return counts;
  }, [approvedStudents, activeStatFilter, dateRange.preset, targetEvaluationDate]);

  const stats = [
    {
      value: totalPeopleCount,
      label: 'TOTAL',
      shortLabel: 'TOTAL',
      color: '#050B1A',
      active: activeStatFilter === 'TOTAL'
    },
    {
      value: activeStudentsCount,
      label: 'ACTIVE',
      shortLabel: 'ACTIVE',
      color: '#0D9488',
      active: activeStatFilter === 'ACTIVE',
      scheduledCount: activeScheduledCount,
      notScheduledCount: activeNotScheduledCount
    },
    {
      value: upcomingStudentsCount,
      label: 'UPCOMING',
      shortLabel: 'UPCOMING',
      color: '#0284C7',
      active: activeStatFilter === 'UPCOMING'
    },
    { value: levelCounts['Beginner'] || 0, label: 'BEGINNER', shortLabel: 'BEGINNER', color: '#64748B', active: activeStatFilter === 'BEGINNER' },
    { value: levelCounts['Advance Beginner'] || 0, label: 'ADV. BEGINNER', shortLabel: 'ADV BEG', color: '#D97706', active: activeStatFilter === 'ADV. BEGINNER' },
    { value: levelCounts['Intermediate'] || 0, label: 'INTERMEDIATE', shortLabel: 'INTERMED', color: '#0D9488', active: activeStatFilter === 'INTERMEDIATE' },
    { value: levelCounts['Advance Intermediate'] || 0, label: 'ADV. INTERMEDIATE', shortLabel: 'ADV INT', color: '#2563EB', active: activeStatFilter === 'ADV. INTERMEDIATE' },
    { value: levelCounts['Pro'] || 0, label: 'PRO', shortLabel: 'PRO', color: '#E11D48', active: activeStatFilter === 'PRO' || activeStatFilter === 'ADVANCED' },
  ];


  const handleAdd = async (e) => {
    e.preventDefault();
    if (!form.session_time) {
      showToast('Please select an Expected Session Slot for this student.');
      return;
    }
    setSaving(true);
    try {
      const selectedInst = instructors.find(i => String(i.id) === String(form.instructor_id));
      const isInstFreelance = (selectedInst?.school || '').toLowerCase().trim() === 'individual / freelance coach';
      const studentSchool = (isCoach && isCoachFreelance)
        ? 'Individual / Freelance Coach'
        : (isInstFreelance ? 'Individual / Freelance Coach' : (coachAffiliatedSchool || effectiveSchool || activeSchoolName || ''));

      const assignedInstId = isCoach ? currentCoachId : (form.instructor_id ? parseInt(form.instructor_id) : null);
      const studentAge = form.dob ? (calculateAge(form.dob) || (form.age ? parseInt(form.age) : undefined)) : (form.age ? parseInt(form.age) : undefined);
      const cleanedSingleGuests = (form.guests || []).filter(g => g && g.name && g.name.trim()).map(g => ({
        name: g.name.trim(),
        dob: g.dob || '',
        age: g.dob ? (calculateAge(g.dob) || (g.age ? parseInt(g.age) : undefined)) : (g.age ? parseInt(g.age) : undefined),
        swimming_ability: g.swimming_ability || 'Swimmer',
        level: g.level || 'Beginner',
        phone: g.phone || g.whatsapp_number || ''
      }));

      setAddEmailError('');
      const res = await fetch(`${API}/api/students`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          password: form.password || undefined,
          level: form.level,
          gender: form.gender || 'Male',
          swimming_ability: form.swimming_ability || 'Swimmer',
          dob: form.dob || '',
          instructor_id: assignedInstId,
          created_by_user_id: currentCoachId || currentUser?.id || undefined,
          whatsapp_number: form.whatsapp_number,
          course_duration: form.course_duration,
          session_time: form.session_time,
          start_date: form.start_date,
          end_date: form.end_date,
          school: studentSchool,
          guests_count: cleanedSingleGuests.length,
          guests_details: cleanedSingleGuests,
        }),
      });
      if (res.ok) {
        const newStudent = await res.json();
        setStudents(prev => [newStudent, ...(Array.isArray(prev) ? prev.filter(s => s.id !== newStudent.id) : [])]);
        fetchStudents();
        const baseUrl = window.location.origin;
        let inviteToken = newStudent.invite_token || `inv_${Date.now()}`;
        if (!newStudent.invite_token) {
          try {
            const invRes = await fetch(`${API}/api/students/${newStudent.id}/generate-invite`, { method: 'POST' });
            if (invRes.ok) {
              const invData = await invRes.json();
              if (invData.token) inviteToken = invData.token;
            }
          } catch (err) { }
        }

        const studentInviteLink = `${baseUrl}/student-portal?token=${inviteToken}`;
        const summaryData = {
          ...newStudent,
          name: newStudent.name || form.name,
          email: newStudent.email || form.email,
          whatsapp_number: newStudent.whatsapp_number || form.whatsapp_number,
          dob: newStudent.dob || form.dob,
          age: newStudent.age || studentAge,
          level: newStudent.level || form.level,
          swimming_ability: newStudent.swimming_ability || form.swimming_ability || 'Swimmer',
          course_duration: newStudent.course_duration || form.course_duration,
          session_time: newStudent.session_time || form.session_time,
          start_date: newStudent.start_date || form.start_date,
          end_date: newStudent.end_date || form.end_date,
          instructor: 'Not Assigned Yet',
          inviteLink: studentInviteLink,
          guests_count: cleanedSingleGuests.length,
          guests_details: cleanedSingleGuests
        };

        setModalInvite({
          name: form.name,
          email: form.email,
          link: studentInviteLink,
        });
        setAddedStudentSummary(summaryData);
        setAddMode('summary');
      } else {
        const errData = await res.json().catch(() => ({}));
        const msg = errData.detail || 'Failed to add student. Please check input values.';
        if (msg.toLowerCase().includes('email') && msg.toLowerCase().includes('already')) {
          setAddEmailError(msg);
        }
        alert(msg);
      }
    } catch (err) {
      console.error(err);
      alert('Error creating student. Please try again.');
    }
    setSaving(false);
  };

  // Add Student modal tabs: 'single' | 'multiple' | 'csv' | 'summary'
  const [addMode, setAddMode] = useState('single');
  const [addedStudentSummary, setAddedStudentSummary] = useState(null);

  // Bulk grid rows state (Starts clean for manual data entry)
  const [bulkRows, setBulkRows] = useState([
    { name: '', email: '', phone: '', dob: '', age: '', level: 'Beginner', swimming_ability: 'Swimmer', days: 3, course_duration: '3 Days Course', start_date: '', end_date: '', session_time: '06:30 AM - 08:30 AM', instructor_id: '', guests: [] }
  ]);

  // CSV Drag-drop & parser state
  const [dragActive, setDragActive] = useState(false);
  const [csvFileName, setCsvFileName] = useState('');

  // Quick Action Toggles for Review Summary
  const [sendWelcomeEmail, setSendWelcomeEmail] = useState(true);
  const [notifyInstructor, setNotifyInstructor] = useState(true);

  // Dynamic session stats for the Review Summary modal
  const summaryStudentSessions = React.useMemo(() => {
    if (!addedStudentSummary) return [];
    const sid = addedStudentSummary.id;
    const sName = (addedStudentSummary.name || '').toLowerCase().trim();

    return allSessions.filter(s => {
      if (sid && s.student_id === sid) return true;
      if (sName && s.student && s.student.toLowerCase().trim() === sName) return true;
      return false;
    });
  }, [allSessions, addedStudentSummary]);

  const summaryPendingSessions = React.useMemo(() => {
    return summaryStudentSessions.filter(s => {
      const st = (s.status || '').toLowerCase().trim();
      return st === 'upcoming' || st === 'in progress' || st === 'pending' || st === 'scheduled';
    });
  }, [summaryStudentSessions]);

  const summaryCompletedSessions = React.useMemo(() => {
    return summaryStudentSessions.filter(s => {
      const st = (s.status || '').toLowerCase().trim();
      return st === 'completed';
    });
  }, [summaryStudentSessions]);

  const summaryPendingCount = summaryPendingSessions.length;
  const summaryPendingDays = React.useMemo(() => {
    return new Set(summaryPendingSessions.map(s => s.date).filter(Boolean)).size;
  }, [summaryPendingSessions]);

  const summaryCompletedCount = summaryCompletedSessions.length;
  const summaryCompletedDays = React.useMemo(() => {
    return new Set(summaryCompletedSessions.map(s => s.date).filter(Boolean)).size;
  }, [summaryCompletedSessions]);

  const handleAddRow = () => {
    const defaultTime = (modalSchoolSlots && modalSchoolSlots.length > 0) ? formatSlotDisplayTime(modalSchoolSlots[0]) : '06:30 AM';
    setBulkRows(prev => [...prev, { name: '', email: '', phone: '', dob: '', age: '', level: 'Beginner', swimming_ability: 'Swimmer', days: 3, course_duration: '3 Days Course', start_date: '', end_date: '', session_time: defaultTime, instructor_id: '', guests: [] }]);
  };

  const handleDeleteRow = (index) => {
    const defaultTime = (modalSchoolSlots && modalSchoolSlots.length > 0) ? formatSlotDisplayTime(modalSchoolSlots[0]) : '06:30 AM';
    if (bulkRows.length <= 1) {
      setBulkRows([{ name: '', email: '', phone: '', dob: '', age: '', level: 'Beginner', swimming_ability: 'Swimmer', days: 3, course_duration: '3 Days Course', start_date: '', end_date: '', session_time: defaultTime, instructor_id: '', guests: [] }]);
      return;
    }
    setBulkRows(prev => prev.filter((_, i) => i !== index));
  };

  const handleAddGuest = (parentIdx) => {
    setBulkRows(prev => {
      const next = [...prev];
      const parentRow = { ...next[parentIdx] };
      const currentGuests = Array.isArray(parentRow.guests) ? [...parentRow.guests] : [];
      currentGuests.push({
        name: '',
        dob: '',
        age: '',
        swimming_ability: 'Swimmer',
        level: 'Beginner',
        phone: ''
      });
      parentRow.guests = currentGuests;
      next[parentIdx] = parentRow;
      return next;
    });
  };

  const handleGuestChange = (parentIdx, guestIdx, field, value) => {
    setBulkRows(prev => {
      const next = [...prev];
      const parentRow = { ...next[parentIdx] };
      const currentGuests = Array.isArray(parentRow.guests) ? [...parentRow.guests] : [];
      if (!currentGuests[guestIdx]) return prev;

      const updatedGuest = { ...currentGuests[guestIdx], [field]: value };
      if (field === 'dob') {
        const computed = calculateAge(value);
        updatedGuest.age = computed ? String(computed) : '';
      }
      currentGuests[guestIdx] = updatedGuest;
      parentRow.guests = currentGuests;
      next[parentIdx] = parentRow;
      return next;
    });
  };

  const handleDeleteGuest = (parentIdx, guestIdx) => {
    setBulkRows(prev => {
      const next = [...prev];
      const parentRow = { ...next[parentIdx] };
      const currentGuests = Array.isArray(parentRow.guests) ? [...parentRow.guests] : [];
      parentRow.guests = currentGuests.filter((_, i) => i !== guestIdx);
      next[parentIdx] = parentRow;
      return next;
    });
  };

  const handleBulkChange = (index, field, value) => {
    setBulkRows(prev => {
      const next = [...prev];
      const updated = { ...next[index], [field]: value };
      if (field === 'dob') {
        const computed = calculateAge(value);
        updated.age = computed ? String(computed) : '';
      } else if (field === 'days') {
        const num = parseInt(value, 10);
        if (!isNaN(num) && num > 0) {
          updated.course_duration = `${num} ${num === 1 ? 'Day' : 'Days'} Course`;
          if (updated.start_date) {
            updated.end_date = addDaysToDate(updated.start_date, num);
          }
        } else {
          updated.course_duration = value ? `${value} Days Course` : '';
        }
      } else if (field === 'start_date') {
        const rowDays = parseInt(updated.days, 10);
        if (value && !isNaN(rowDays) && rowDays > 0) {
          updated.end_date = addDaysToDate(value, rowDays);
        } else if (value && updated.end_date) {
          const dBetween = calculateDaysBetween(value, updated.end_date);
          if (dBetween) {
            updated.days = dBetween;
            updated.course_duration = `${dBetween} ${dBetween === 1 ? 'Day' : 'Days'} Course`;
          }
        }
      } else if (field === 'end_date') {
        if (updated.start_date && value) {
          const dBetween = calculateDaysBetween(updated.start_date, value);
          if (dBetween) {
            updated.days = dBetween;
            updated.course_duration = `${dBetween} ${dBetween === 1 ? 'Day' : 'Days'} Course`;
          }
        }
      }
      next[index] = updated;
      return next;
    });
  };

  const handleBulkSubmit = async () => {
    if (saving) return;
    const validRows = bulkRows.filter(r => r.name && r.name.trim() && r.email && r.email.trim());
    if (validRows.length === 0) return;
    setSaving(true);
    try {
      const formatted = validRows.map(r => {
        const rowDays = parseInt(r.days, 10);
        let duration = r.course_duration;
        if (!duration) {
          if (!isNaN(rowDays) && rowDays > 0) {
            duration = `${rowDays} ${rowDays === 1 ? 'Day' : 'Days'} Course`;
          } else if (r.start_date && r.end_date) {
            const diff = calculateDaysBetween(r.start_date, r.end_date);
            duration = diff ? `${diff} ${diff === 1 ? 'Day' : 'Days'} Course` : '3 Days Course';
          } else {
            duration = '3 Days Course';
          }
        }
        const sDate = r.start_date || new Date().toISOString().split('T')[0];
        const eDate = r.end_date || (!isNaN(rowDays) && rowDays > 0 ? addDaysToDate(sDate, rowDays) : addDaysToDate(sDate, 3));

        const cleanedGuests = (r.guests || []).filter(g => g && g.name && g.name.trim()).map(g => ({
          name: g.name.trim(),
          dob: g.dob || '',
          age: g.dob ? (calculateAge(g.dob) || (g.age ? parseInt(g.age) : undefined)) : (g.age ? parseInt(g.age) : undefined),
          swimming_ability: g.swimming_ability || 'Swimmer',
          level: g.level || 'Beginner',
          phone: g.phone || g.whatsapp_number || ''
        }));

        return {
          name: r.name.trim(),
          email: r.email.trim().toLowerCase(),
          whatsapp_number: r.phone || '',
          dob: r.dob || '',
          age: r.dob ? (calculateAge(r.dob) || (r.age ? parseInt(r.age) : undefined)) : (r.age ? parseInt(r.age) : undefined),
          level: r.level || 'Beginner',
          swimming_ability: r.swimming_ability || 'Swimmer',
          start_date: sDate,
          end_date: eDate,
          instructor_id: isCoach ? currentCoachId : null,
          created_by_user_id: currentCoachId || currentUser?.id || undefined,
          course_duration: duration,
          session_time: r.session_time || ((modalSchoolSlots && modalSchoolSlots.length > 0) ? formatSlotDisplayTime(modalSchoolSlots[0]) : '06:30 AM'),
          school: (isCoach && isCoachFreelance)
            ? 'Individual / Freelance Coach'
            : (coachAffiliatedSchool || activeSchoolName || ''),
          guests_count: cleanedGuests.length,
          guests_details: cleanedGuests
        };
      });
      const res = await fetch(`${API}/api/students/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formatted)
      });
      if (res.ok) {
        const result = await res.json();
        if (result.students && result.students.length > 0) {
          setStudents(prev => [...result.students, ...(Array.isArray(prev) ? prev.filter(s => !result.students.some(ns => ns.id === s.id)) : [])]);
        }
        await fetchStudents();
        if (result.students && result.students.length > 0) {
          const first = result.students[0];
          const baseUrl = window.location.origin;
          const token = first.invite_token || `inv_${Date.now()}`;
          const matchingOriginalRow = formatted.find(f => f.email === first.email);
          setAddedStudentSummary({
            ...first,
            totalImported: result.students.length,
            inviteLink: `${baseUrl}/student-portal?token=${token}`,
            guests_count: matchingOriginalRow ? matchingOriginalRow.guests_count : (first.guests_count || 0),
            guests_details: matchingOriginalRow ? matchingOriginalRow.guests_details : (first.guests_details || [])
          });
          setAddMode('summary');
        } else {
          closeModal();
        }
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.detail || 'Failed to import students');
      }
    } catch (err) {
      console.error('Error submitting bulk students:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleCSVUpload = (file) => {
    if (!file) return;
    setCsvFileName(file.name);
    const reader = new FileReader();
    reader.onload = async (e) => {
      const text = e.target.result;
      const lines = text.split(/\r\n|\n/).filter(line => line.trim().length > 0);
      if (lines.length <= 1) return;

      const headerCols = lines[0].split(',').map(c => c.trim().toLowerCase().replace(/^"|"$/g, ''));

      const findIdx = (keywords, fallback) => {
        const idx = headerCols.findIndex(h => keywords.some(k => h.includes(k)));
        return idx !== -1 ? idx : fallback;
      };

      const nameIdx = findIdx(['full name', 'name', 'student'], 0);
      const emailIdx = findIdx(['email'], 1);
      const phoneIdx = findIdx(['phone', 'mobile', 'whatsapp'], 2);
      const dobIdx = findIdx(['birth', 'dob'], 3);
      const swimIdx = findIdx(['swim', 'ability'], -1);
      const levelIdx = findIdx(['level', 'surf'], 4);
      const daysIdx = findIdx(['days', 'course', 'duration'], -1);
      const startIdx = findIdx(['start', 'checkin', 'from'], -1);
      const endIdx = findIdx(['end', 'checkout', 'to'], -1);
      const coachIdx = findIdx(['instructor', 'coach', 'assign'], -1);
      const timeIdx = findIdx(['expected time', 'session time', 'time', 'slot'], -1);

      const rows = [];
      const seenEmails = new Set();
      const todayISO = new Date().toISOString().split('T')[0];

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map(c => c.trim().replace(/^"|"$/g, ''));
        const name = (cols[nameIdx] || '').trim();
        const email = (cols[emailIdx] || '').trim().toLowerCase();

        if (name && email) {
          if (seenEmails.has(email)) continue; // ignore duplicate in same CSV
          seenEmails.add(email);

          // Calculate age from DOB if given as YYYY-MM-DD or numeric
          let dobVal = '';
          let computedAge = '';
          const dobRaw = dobIdx !== -1 ? (cols[dobIdx] || '').trim() : '';
          if (dobRaw) {
            dobVal = parseDateString(dobRaw);
            const cAge = calculateAge(dobVal);
            if (cAge) computedAge = String(cAge);
            else if (!isNaN(parseInt(dobRaw, 10)) && parseInt(dobRaw, 10) > 0 && parseInt(dobRaw, 10) < 120) {
              computedAge = String(parseInt(dobRaw, 10));
            }
          }

          // Parse Swimming Ability
          let swimVal = 'Swimmer';
          if (swimIdx !== -1 && cols[swimIdx]) {
            const rawSwim = cols[swimIdx].trim().toLowerCase();
            if (rawSwim.includes('non') || rawSwim === 'no' || rawSwim === 'false') {
              swimVal = 'Non-Swimmer';
            } else {
              swimVal = 'Swimmer';
            }
          }

          // Parse Course Days / Duration
          let parsedDays = 3;
          let parsedCourseDuration = '3 Days Course';
          if (daysIdx !== -1 && cols[daysIdx]) {
            const rawDays = cols[daysIdx].trim();
            const match = rawDays.match(/^(\d+)/);
            if (match) {
              parsedDays = parseInt(match[1], 10);
              parsedCourseDuration = `${parsedDays} ${parsedDays === 1 ? 'Day' : 'Days'} Course`;
            } else if (rawDays) {
              parsedCourseDuration = rawDays;
            }
          }

          // Parse Start Date and End Date
          let startDate = startIdx !== -1 && cols[startIdx] ? parseDateString(cols[startIdx]) : '';
          if (!startDate) startDate = todayISO;

          let endDate = endIdx !== -1 && cols[endIdx] ? parseDateString(cols[endIdx]) : '';
          if (!endDate) {
            endDate = addDaysToDate(startDate, parsedDays);
          } else if (daysIdx === -1) {
            const diff = calculateDaysBetween(startDate, endDate);
            if (diff) {
              parsedDays = diff;
              parsedCourseDuration = `${diff} ${diff === 1 ? 'Day' : 'Days'} Course`;
            }
          }

          // Parse Expected Session Slot / Time
          let sessionTimeVal = timeIdx !== -1 && cols[timeIdx] ? cols[timeIdx].trim() : '';
          if (!sessionTimeVal && modalSchoolSlots && modalSchoolSlots.length > 0) {
            sessionTimeVal = formatSlotDisplayTime(modalSchoolSlots[0]);
          } else if (!sessionTimeVal) {
            sessionTimeVal = '06:30 AM - 08:30 AM';
          }

          // Match instructor by name if provided
          let instructor_id = '';
          let instructor_name = '';
          const coachQuery = coachIdx !== -1 ? (cols[coachIdx] || '').toLowerCase().trim() : '';
          if (coachQuery && Array.isArray(instructors) && instructors.length > 0) {
            const matched = instructors.find(ins => {
              const iname = (ins.name || '').toLowerCase().trim();
              return iname === coachQuery || iname.includes(coachQuery) || coachQuery.includes(iname);
            });
            if (matched) {
              instructor_id = matched.id;
              instructor_name = matched.name;
            } else {
              instructor_name = cols[coachIdx] || '';
            }
          }

          rows.push({
            name: name,
            email: email,
            phone: phoneIdx !== -1 ? (cols[phoneIdx] || '') : '',
            dob: dobVal,
            age: computedAge,
            level: levelIdx !== -1 && cols[levelIdx] ? cols[levelIdx] : 'Beginner',
            swimming_ability: swimVal,
            days: parsedDays,
            course_duration: parsedCourseDuration,
            start_date: startDate,
            end_date: endDate,
            session_time: sessionTimeVal,
            instructor_id: instructor_id,
            instructor_name: instructor_name,
            guests: []
          });
        }
      }
      if (rows.length > 0) {
        setBulkRows(rows);
      }
    };
    reader.readAsText(file);
  };

  const downloadCSVSample = () => {
    const headers = [
      "Full Name",
      "Email Address",
      "Phone Number",
      "Date of Birth",
      "Swimming Ability",
      "Surf Level",
      "Course Days",
      "Start Date",
      "End Date",
      "Expected Time"
    ];

    const sampleRows = [
      ["Liam Torres", "liam.torres@gmail.com", "+1 555-123-4567", "1998-05-22", "Swimmer", "Intermediate", "3", "2026-10-01", "2026-10-03", "06:30 AM - 08:30 AM"],
      ["Maya Chen", "maya.chen@yahoo.com", "+1 555-987-6543", "2001-11-08", "Non-Swimmer", "Beginner", "5", "2026-10-05", "2026-10-09", "09:30 AM - 11:30 AM"],
      ["Carlos Silva", "carlos.surf@hotmail.com", "+1 555-456-7890", "1995-03-14", "Swimmer", "Advanced", "7", "2026-10-10", "2026-10-16", "02:00 PM - 04:00 PM"]
    ];

    const allData = [headers, ...sampleRows];

    const csvContent = "\uFEFF" + allData.map(row =>
      row.map(field => {
        const val = String(field ?? '');
        if (val.includes(',') || val.includes('"') || val.includes('\n') || val.includes('\r')) {
          return `"${val.replace(/"/g, '""')}"`;
        }
        return val;
      }).join(",")
    ).join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "student_import_sample.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportCSV = () => {
    // Check if user has explicitly searched or filtered
    const hasSearch = Boolean(search && search.trim());
    const hasDropdownFilter = Boolean(
      (levelFilter && levelFilter !== 'All') ||
      (instructorFilter && instructorFilter !== 'All') ||
      (sessionTimeFilter && sessionTimeFilter !== 'All') ||
      (swimmingFilter && swimmingFilter !== 'All') ||
      (dateFilter && dateFilter !== 'All') ||
      (dateRange && (dateRange.startDate || dateRange.endDate))
    );
    const hasStatFilter = Boolean(activeStatFilter && activeStatFilter !== 'TOTAL');

    // If activeStatFilter is 'TOTAL' or user hasn't explicitly applied a narrowing filter/search,
    // export all approved students in this school/view so upcoming/completed students are not left out!
    const listToExport = (hasSearch || hasDropdownFilter || (hasStatFilter && activeStatFilter !== 'ACTIVE'))
      ? (filtered && filtered.length > 0 ? filtered : approvedStudents)
      : approvedStudents;

    if (!listToExport || listToExport.length === 0) {
      if (typeof showToast === 'function') {
        showToast('⚠️ No students available to export.');
      } else {
        alert('No students available to export.');
      }
      return;
    }

    const headers = [
      "Full Name",
      "Email Address",
      "Phone Number",
      "Gender",
      "Age",
      "Date of Birth",
      "Swimming Ability",
      "Surf Level",
      "Course Duration",
      "Start Date",
      "End Date",
      "Expected Time",
      "Course Progress",
      "Status",
      "Assigned Coach",
      "School",
      "Accompanying Guests"
    ];

    const rows = [];
    listToExport.forEach(s => {
      const progressInfo = calculateCurrentCourseDay(s);
      const progressText = progressInfo.status === 'active'
        ? `Day ${progressInfo.which_day} of ${progressInfo.total_days}`
        : (progressInfo.status === 'upcoming'
          ? `Starts ${s.start_date || s.startDate || '-'}`
          : (progressInfo.status === 'completed' ? `Completed (${progressInfo.total_days} Days)` : '-'));

      const guestList = getStudentGuestsDetails(s) || [];
      const guestsText = guestList.length > 0
        ? guestList.map(g => `${g.name || 'Guest'} (${g.level || 'Beginner'}, ${g.swimming_ability || 'Swimmer'})`).join('; ')
        : 'None';

      const ageVal = (s.age !== undefined && s.age !== null && s.age !== '')
        ? s.age
        : (s.dob ? calculateAge(s.dob) : '');

      const genderVal = s.gender || (s.division && /women|girl/i.test(s.division) ? 'Female' : 'Male');
      const statusLabel = progressInfo.status ? (progressInfo.status.charAt(0).toUpperCase() + progressInfo.status.slice(1)) : 'Active';

      // 1. Primary Student Row
      rows.push([
        s.name || '',
        s.email || '',
        s.whatsapp_number || s.phone || '',
        genderVal || '',
        ageVal || '',
        s.dob || '',
        s.swimming_ability || 'Swimmer',
        s.level || 'Beginner',
        s.course_duration || (s.days ? `${s.days} Days Course` : '3 Days Course'),
        s.start_date || s.startDate || '',
        getStudentEndDate(s) || '',
        s.session_time || '',
        progressText,
        statusLabel,
        s.instructor_name || s.instructor || '',
        s.school || s.school_name || activeSchoolName || '',
        guestList.length > 0 ? `${guestList.length} Guest(s): ${guestsText}` : 'None'
      ]);

      // 2. Accompanying Guest Individual Participant Rows
      guestList.forEach((g, gIdx) => {
        const gAgeVal = (g.age !== undefined && g.age !== null && g.age !== '')
          ? g.age
          : (g.dob ? calculateAge(g.dob) : '');

        const gGenderVal = g.gender || 'Male';

        rows.push([
          g.name || `Guest ${gIdx + 1} (${s.name})`,
          g.email || s.email || '',
          g.whatsapp_number || g.phone || s.whatsapp_number || s.phone || '',
          gGenderVal,
          gAgeVal || '',
          g.dob || '',
          g.swimming_ability || 'Swimmer',
          g.level || 'Beginner',
          s.course_duration || (s.days ? `${s.days} Days Course` : '3 Days Course'),
          s.start_date || s.startDate || '',
          getStudentEndDate(s) || '',
          s.session_time || '',
          progressText,
          statusLabel,
          s.instructor_name || s.instructor || '',
          s.school || s.school_name || activeSchoolName || '',
          `Accompanying Guest of ${s.name || 'Primary Student'}`
        ]);
      });
    });

    const allData = [headers, ...rows];

    const csvContent = "\uFEFF" + allData.map(row =>
      row.map(field => {
        const val = String(field ?? '');
        if (val.includes(',') || val.includes('"') || val.includes('\n') || val.includes('\r')) {
          return `"${val.replace(/"/g, '""')}"`;
        }
        return val;
      }).join(",")
    ).join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const filterTag = activeStatFilter ? `_${activeStatFilter.toLowerCase()}` : '';
    const dateStamp = new Date().toISOString().split('T')[0];
    link.download = `students_export${filterTag}_${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    if (typeof showToast === 'function') {
      showToast(`✓ Successfully exported ${rows.length} student(s) / participant(s) to CSV!`);
    }
  };

  const [inviteCopied, setInviteCopied] = useState(false);

  const handleCopyStudentInviteLink = () => {
    const savedUser = sessionStorage.getItem('user');
    let schoolName = activeSchoolName || '';
    if (savedUser) {
      try {
        const u = JSON.parse(savedUser);
        if (u.school) schoolName = u.school;
        else if (u.name && (u.role === 'school' || u.role === 'admin')) schoolName = u.name;
      } catch (e) { }
    }

    const link = `${window.location.origin}/auth?mode=signup${schoolName ? `&school=${encodeURIComponent(schoolName)}` : ''}`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link);
    } else {
      const el = document.createElement('textarea');
      el.value = link;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }

    setInviteCopied(true);
    setTimeout(() => setInviteCopied(false), 3500);
  };

  const [showPendingModal, setShowPendingModal] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const showToast = (msg) => { setToastMsg(msg); setTimeout(() => setToastMsg(''), 4000); };

  // In-App Confirmation Dialog State (Replaces native browser window.confirm)
  const [confirmDialog, setConfirmDialog] = useState({
    isOpen: false,
    title: 'Confirm Action',
    message: '',
    confirmText: 'Remove',
    cancelText: 'Cancel',
    isDanger: true,
    onConfirm: null
  });

  const showConfirm = (title, message, onConfirm, confirmText = 'Remove', isDanger = true) => {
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
    setConfirmDialog(prev => ({ ...prev, isOpen: false }));
  };

  // Lock background body scroll whenever any modal popup is open
  useEffect(() => {
    const isAnyModalOpen = Boolean(
      showSchoolInviteModal ||
      showModal ||
      showPendingModal ||
      attendanceModal ||
      inviteModalData ||
      confirmDialog?.isOpen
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
    showSchoolInviteModal,
    showModal,
    showPendingModal,
    attendanceModal,
    inviteModalData,
    confirmDialog?.isOpen
  ]);

  const handleDeleteStudent = (studentId, studentName, studentEmail) => {
    showConfirm(
      'Remove Student',
      `Are you sure you want to remove student "${studentName || 'this student'}"?`,
      async () => {
        closeConfirm();
        try {
          if (studentId) {
            await fetch(`${API}/api/students/${studentId}`, { method: 'DELETE' }).catch(() => { });
          }
          setStudents(prev => prev.filter(s => s.id !== studentId && (s.email || '').toLowerCase().trim() !== (studentEmail || '').toLowerCase().trim()));
          showToast(`Student "${studentName}" removed.`);
        } catch (err) {
          console.error('Failed to delete student:', err);
        }
      }
    );
  };

  // Set of emails that are already active/approved in the roster
  const approvedEmailsSet = new Set(
    (approvedStudents || []).map(s => String(s.email).toLowerCase().trim()).filter(Boolean)
  );

  // Comprehensive Pending Students List from AWS Backend
  const allPendingRequests = useMemo(() => {
    try {
      const seenEmails = new Set();
      const pending = [];

      const addIfPending = (email, name, schoolName, startDate, sessionTime, phone, id, courseDuration, extra = {}) => {
        const emailLower = (email || '').toLowerCase().trim();
        if (!emailLower || seenEmails.has(emailLower)) return;

        // If student is ALREADY approved and present in the active table, do not show in pending
        if (approvedEmailsSet.has(emailLower)) return;

        // Check if student was explicitly approved or rejected (skip stale localStorage check for live backend pending records)
        const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
        const req = reqs.find(r => (r.student_email || r.email || '').toLowerCase().trim() === emailLower);
        if (!extra.fromBackend && req && (req.status === 'approved' || req.status === 'rejected')) return;

        // Check school match
        const targetSchool = schoolName || req?.school_name || req?.school || activeSchoolName || '';
        if (activeSchoolName && !isDefaultSchool) {
          const normTarget = (targetSchool || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          const normActive = (activeSchoolName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          if (normTarget && normActive && !normTarget.includes(normActive) && !normActive.includes(normTarget)) {
            return;
          }
        }

        seenEmails.add(emailLower);
        pending.push({
          id: id || req?.id || `req_${emailLower}`,
          student_id: id || req?.student_id,
          student_name: name || req?.student_name || req?.name || emailLower.split('@')[0],
          student_email: emailLower,
          school_name: targetSchool,
          start_date: startDate || req?.start_date || new Date().toISOString().split('T')[0],
          session_time: sessionTime || req?.session_time || '',
          whatsapp_number: phone || req?.whatsapp_number || req?.phone || 'N/A',
          course_duration: courseDuration || req?.course_duration || '3 Days Course',
          level: extra.level || req?.level || 'Beginner',
          swimming_ability: extra.swimming_ability || req?.swimming_ability || 'Swimmer',
          dob: extra.dob || req?.dob || '',
          guests_count: extra.guests_count || req?.guests_count || 0,
          guests_details: extra.guests_details || req?.guests_details || [],
          booking_ref: extra.booking_ref || '',
          upi_utr: extra.upi_utr || '',
          status: 'pending'
        });
      };

      // 1. From backend students list if approval_status === 'pending'
      (students || []).forEach(s => {
        if (!s || !s.email) return;
        if (s.role && s.role !== 'athlete' && s.role !== 'student' && s.role !== 'user' && s.role !== 'Athlete') return;
        if (s.approval_status === 'pending') {
          const matchingBk = (pendingUpiBookings || []).find(
            b => String(b.student_id) === String(s.id) || (b.customerEmail || '').toLowerCase().trim() === s.email.toLowerCase().trim()
          );
          addIfPending(
            s.email, s.name, s.school, s.start_date, s.session_time,
            s.whatsapp_number, s.id, s.course_duration,
            {
              fromBackend: true,
              booking_ref: matchingBk?.booking_ref || matchingBk?.ref || '',
              upi_utr: matchingBk?.upi_utr || '',
              level: s.level,
              swimming_ability: s.swimming_ability,
              dob: s.dob,
              guests_count: s.guests_count,
              guests_details: s.guests_details,
            }
          );
        }
      });

      // 1b. From backend pending UPI bookings
      (pendingUpiBookings || []).forEach(b => {
        if (!b || !b.customerEmail) return;
        addIfPending(
          b.customerEmail,
          b.customerName,
          b.school_name,
          b.date || b.date_str,
          b.time || b.time_str,
          b.customerPhone,
          b.student_id,
          b.serviceName,
          { fromBackend: true, booking_ref: b.booking_ref || b.ref, upi_utr: b.upi_utr || '' }
        );
      });

      // 2. From school_join_requests (strictly for student/athlete requests only)
      const reqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
      reqs.forEach(r => {
        // Exclude coach/instructor requests from student pending requests
        if (r.role && r.role !== 'athlete' && r.role !== 'student' && r.role !== 'user' && r.role !== 'Athlete') return;
        if (r.role === 'coach' || r.role === 'instructor' || r.role === 'admin' || r.role === 'superadmin') return;
        if (r.status !== 'approved' && r.status !== 'rejected') {
          addIfPending(
            r.student_email || r.email,
            r.student_name || r.name,
            r.school_name || r.school,
            r.start_date,
            r.session_time,
            r.whatsapp_number,
            r.student_id || r.id,
            r.course_duration,
            { level: r.level, swimming_ability: r.swimming_ability, dob: r.dob, guests_count: r.guests_count, guests_details: r.guests_details }
          );
        }
      });

      // 3. From savedAccounts (stored during athlete registration)
      const savedAccs = JSON.parse(localStorage.getItem('savedAccounts') || '[]');
      savedAccs.forEach(u => {
        if (!u || !u.email) return;
        if (u.role && u.role !== 'athlete' && u.role !== 'student' && u.role !== 'Athlete' && u.role !== 'user') return;
        if (u.approval_status === 'pending') {
          addIfPending(
            u.email, u.name, u.school, u.start_date, u.session_time,
            u.whatsapp_number || u.phone, u.student_id || u.id,
            u.course_duration,
            { level: u.level, swimming_ability: u.swimming_ability, dob: u.dob, guests_count: u.guests_count, guests_details: u.guests_details }
          );
        }
      });

      // 4. From mock_students_data
      const mockStudents = JSON.parse(localStorage.getItem('mock_students_data') || '[]');
      mockStudents.forEach(u => {
        if (!u || !u.email) return;
        if (u.role && u.role !== 'athlete' && u.role !== 'student' && u.role !== 'user') return;
        if (u.approval_status === 'pending') {
          addIfPending(
            u.email, u.name, u.school, u.start_date, u.session_time,
            u.whatsapp_number || u.phone, u.student_id || u.id,
            u.course_duration,
            { level: u.level, swimming_ability: u.swimming_ability, dob: u.dob, guests_count: u.guests_count, guests_details: u.guests_details }
          );
        }
      });

      // 5. From current session user if athlete and pending
      try {
        const sessionUser = JSON.parse(sessionStorage.getItem('user') || '{}');
        if (sessionUser && sessionUser.email && (sessionUser.role === 'athlete' || sessionUser.role === 'student' || sessionUser.role === 'Athlete')) {
          if (sessionUser.approval_status === 'pending') {
            addIfPending(
              sessionUser.email, sessionUser.name, sessionUser.school, sessionUser.start_date, sessionUser.session_time,
              sessionUser.whatsapp_number || sessionUser.phone, sessionUser.student_id || sessionUser.id,
              sessionUser.course_duration,
              { level: sessionUser.level, swimming_ability: sessionUser.swimming_ability, dob: sessionUser.dob, guests_count: sessionUser.guests_count, guests_details: sessionUser.guests_details }
            );
          }
        }
      } catch (e) { }

      return pending;
    } catch (e) {
      return [];
    }
  }, [reqRefreshKey, students, pendingUpiBookings, approvedStudents, approvedEmailsSet, activeSchoolName, isDefaultSchool]);

  const filteredPendingRequests = useMemo(() => {
    return allPendingRequests.filter(req => {
      // 1. Filter by Start Date
      if (pendingDateFilter && pendingDateFilter !== 'All') {
        const reqDate = String(req.start_date || '').trim();
        if (!reqDate.includes(pendingDateFilter)) {
          return false;
        }
      }
      // 2. Filter by search query
      if (pendingSearch && pendingSearch.trim()) {
        const q = pendingSearch.toLowerCase().trim();
        const name = (req.student_name || req.name || '').toLowerCase();
        const email = (req.student_email || req.email || '').toLowerCase();
        const phone = (req.whatsapp_number || req.phone || '').toLowerCase();
        if (!name.includes(q) && !email.includes(q) && !phone.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [allPendingRequests, pendingDateFilter, pendingSearch]);

  const handleApproveStudentRequest = async (reqId, studentEmail) => {
    if (isViewAdmin) return;
    try {
      const emailLower = (studentEmail || '').toLowerCase().trim();
      const targetReq = allPendingRequests.find(r =>
        (r.student_id && String(r.student_id) === String(reqId)) ||
        (r.id && String(r.id) === String(reqId)) ||
        (r.student_email && r.student_email.toLowerCase().trim() === emailLower) ||
        (r.email && r.email.toLowerCase().trim() === emailLower)
      );

      const resolvedName = targetReq?.student_name || targetReq?.name || (emailLower.split('@')[0]);
      const resolvedSchool = targetReq?.school_name || targetReq?.school || activeSchoolName || '';
      const resolvedStartDate = targetReq?.start_date || new Date().toISOString().split('T')[0];
      const resolvedDuration = targetReq?.course_duration || '3 Days Course';
      const resolvedSession = targetReq?.session_time || '06:30 AM - 08:30 AM';
      const resolvedLevel = targetReq?.level || 'Beginner';
      const resolvedSwim = targetReq?.swimming_ability || 'Swimmer';
      const resolvedPhone = targetReq?.whatsapp_number || targetReq?.phone || '';

      // Check if student already exists in backend
      const existingStudent = students.find(s =>
        (s.id && String(s.id) === String(reqId)) ||
        (s.email && s.email.toLowerCase().trim() === emailLower)
      );

      if (targetReq?.booking_ref) {
        try {
          await fetch(`${API}/api/school/bookings/${encodeURIComponent(targetReq.booking_ref)}/approve-upi`, { method: 'POST' });
          setPendingUpiBookings(prev => prev.filter(b => (b.booking_ref || b.ref) !== targetReq.booking_ref));
        } catch (e) { }
      }

      if (existingStudent) {
        // Update existing student with complete details so start_date, school, name are populated
        try {
          await fetch(`${API}/api/students/${existingStudent.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: resolvedName,
              school: resolvedSchool || existingStudent.school,
              start_date: existingStudent.start_date || resolvedStartDate,
              course_duration: resolvedDuration,
              session_time: resolvedSession,
              level: resolvedLevel,
              swimming_ability: resolvedSwim,
              whatsapp_number: resolvedPhone || existingStudent.whatsapp_number,
              approval_status: 'approved'
            })
          });
        } catch (e) { }
      } else if (targetReq) {
        try {
          const createRes = await fetch(`${API}/api/students`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: resolvedName,
              email: emailLower,
              level: resolvedLevel,
              whatsapp_number: resolvedPhone,
              course_duration: resolvedDuration,
              session_time: resolvedSession,
              start_date: resolvedStartDate,
              school: resolvedSchool,
              approval_status: 'approved'
            })
          });
          if (createRes.ok) {
            const createdData = await createRes.json();
            if (createdData && createdData.id) {
              reqId = createdData.id;
            }
          }
        } catch (e) { }
      }

      const approvePayload = {
        email: emailLower,
        name: resolvedName,
        school: resolvedSchool,
        start_date: resolvedStartDate,
        course_duration: resolvedDuration,
        session_time: resolvedSession,
        level: resolvedLevel,
        swimming_ability: resolvedSwim,
        whatsapp_number: resolvedPhone
      };

      if (typeof reqId === 'number' || (!isNaN(reqId) && !String(reqId).startsWith('req_'))) {
        await fetch(`${API}/api/students/${reqId}/approve`, { method: 'POST' }).catch(() => { });
      }
      if (emailLower) {
        await fetch(`${API}/api/students/approve-by-email`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(approvePayload)
        }).catch(() => { });
      }

      fetchStudents();

      // Upsert approved status into school_join_requests & localStorage
      const allSavedReqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
      let found = false;
      const updatedReqs = allSavedReqs.map(r => {
        if (r.id === reqId || ((r.student_email || r.email) && (r.student_email || r.email).toLowerCase().trim() === emailLower)) {
          found = true;
          return { ...r, status: 'approved' };
        }
        return r;
      });

      if (!found && emailLower) {
        updatedReqs.push({
          id: reqId || `req_${Date.now()}`,
          student_id: reqId,
          student_email: emailLower,
          student_name: targetReq?.student_name || emailLower.split('@')[0],
          school_name: targetReq?.school_name || activeSchoolName || '',
          status: 'approved'
        });
      }

      localStorage.setItem('school_join_requests', JSON.stringify(updatedReqs));

      // Also mark savedAccounts + mock_students_data as approved
      try {
        const savedAccounts = JSON.parse(localStorage.getItem('savedAccounts') || '[]');
        const updatedAccounts = savedAccounts.map(a =>
          a.email && a.email.toLowerCase().trim() === emailLower ? { ...a, approval_status: 'approved' } : a
        );
        localStorage.setItem('savedAccounts', JSON.stringify(updatedAccounts));
      } catch (e) { }
      try {
        const mockStudents = JSON.parse(localStorage.getItem('mock_students_data') || '[]');
        const updatedMock = mockStudents.map(a =>
          a.email && a.email.toLowerCase().trim() === emailLower ? { ...a, approval_status: 'approved' } : a
        );
        localStorage.setItem('mock_students_data', JSON.stringify(updatedMock));
      } catch (e) { }

      // If current logged-in user in sessionStorage is this athlete, update their session too
      try {
        const sessionUser = JSON.parse(sessionStorage.getItem('user') || '{}');
        if (sessionUser.email && sessionUser.email.toLowerCase().trim() === emailLower) {
          sessionUser.approval_status = 'approved';
          sessionStorage.setItem('user', JSON.stringify(sessionUser));
        }
      } catch (e) { }

      fetchStudents();
      setReqRefreshKey(k => k + 1);
      showToast(`✅ Approved ${targetReq?.student_name || studentEmail || 'student'}! Added to My Students.`);
    } catch (err) {
      console.error(err);
    }
  };

  const handleRejectStudentRequest = (reqId, studentEmail) => {
    if (isViewAdmin) return;
    showConfirm(
      'Decline Request',
      `Decline registration request for ${studentEmail || 'student'}?`,
      () => {
        closeConfirm();
        const emailLower = (studentEmail || '').toLowerCase().trim();
        setStudents(prev => prev.filter(s => s.id !== reqId && (s.email && s.email.toLowerCase().trim() !== emailLower)));

        const allReqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
        let found2 = false;
        const updatedReqs2 = allReqs.map(r => {
          if (r.id === reqId || ((r.student_email || r.email) && (r.student_email || r.email).toLowerCase().trim() === emailLower)) {
            found2 = true;
            return { ...r, status: 'rejected' };
          }
          return r;
        });
        if (!found2 && emailLower) {
          updatedReqs2.push({ id: reqId || `req_${Date.now()}`, student_id: reqId, student_email: emailLower, status: 'rejected' });
        }
        localStorage.setItem('school_join_requests', JSON.stringify(updatedReqs2));

        try {
          const savedAccounts = JSON.parse(localStorage.getItem('savedAccounts') || '[]');
          const updatedAccounts = savedAccounts.map(a =>
            a.email && a.email.toLowerCase().trim() === emailLower ? { ...a, approval_status: 'rejected' } : a
          );
          localStorage.setItem('savedAccounts', JSON.stringify(updatedAccounts));
        } catch (e) { }

        try {
          const mockStudents = JSON.parse(localStorage.getItem('mock_students_data') || '[]');
          const updatedMock = mockStudents.map(a =>
            a.email && a.email.toLowerCase().trim() === emailLower ? { ...a, approval_status: 'rejected' } : a
          );
          localStorage.setItem('mock_students_data', JSON.stringify(updatedMock));
        } catch (e) { }

        setReqRefreshKey(k => k + 1);
        showToast(`❌ Declined request for ${studentEmail || 'student'}.`);
      }
    );
  };

  const fetchSchoolInvites = async () => {
    try {
      const sch = (effectiveSchool || activeSchoolName || (currentUser?.school || '')).trim();
      const url = sch && sch.toLowerCase() !== 'school admin' && sch.toLowerCase() !== 'super admin'
        ? `${API}/api/school-invites?school=${encodeURIComponent(sch)}`
        : `${API}/api/school-invites`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        // Only keep genuine server invites (filter out any old client-generated mock dummy invites)
        const genuine = Array.isArray(data) ? data.filter(i => i && i.code && !i.code.match(/^inv_[a-z0-9]{7,9}$/)) : [];
        setSchoolInvitesList(genuine.length > 0 ? genuine : (Array.isArray(data) ? data : []));
      }
    } catch (err) {
      console.error('Failed to fetch school invites from server:', err);
    }
  };

  const formatSlotDisplayTime = (slot) => {
    if (!slot) return '';
    const raw = typeof slot === 'string' ? slot : (slot.time || slot.startTime || '');
    if (!raw) return '';
    // Extract only start time (e.g. "06:00 AM - 08:00 AM" -> "06:00 AM")
    const startPart = String(raw).split(/\s*[-–—to]+\s*/i)[0].trim();
    const m = startPart.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (!m) return startPart;
    const [_, hStr, mStr, meridiem] = m;
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(hStr)}:${mStr} ${(meridiem || 'AM').toUpperCase()}`;
  };

  const time24To12 = (time24Str) => {
    if (!time24Str) return '';
    const clean = String(time24Str).trim();
    const match = clean.match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return clean;
    let hours = parseInt(match[1], 10);
    const minutes = match[2];
    const meridiem = hours >= 12 ? 'PM' : 'AM';
    const h12 = hours % 12 === 0 ? 12 : hours % 12;
    return `${String(h12).padStart(2, '0')}:${minutes} ${meridiem}`;
  };

  const time12To24 = (time12Str) => {
    if (!time12Str) return '';
    const clean = String(time12Str).trim();
    const startPart = clean.split(/\s*[-–—to]+\s*/i)[0].trim();
    const match = startPart.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
    if (!match) return '';

    let [_, hStr, mStr, meridiem] = match;
    let hours = parseInt(hStr, 10);
    let minutes = parseInt(mStr, 10);
    if (isNaN(hours) || isNaN(minutes)) return '';

    if (meridiem) {
      const med = meridiem.toUpperCase();
      if (med === 'PM' && hours < 12) hours += 12;
      if (med === 'AM' && hours === 12) hours = 0;
    }

    const h24 = String(hours).padStart(2, '0');
    const m24 = String(minutes).padStart(2, '0');
    return `${h24}:${m24}`;
  };

  // Load configured slots for school and invite start date
  useEffect(() => {
    if (!showSchoolInviteModal) return;
    let isCancelled = false;
    const fetchSlots = async () => {
      try {
        setInviteSlotsLoading(true);
        const targetSchool = (effectiveSchool || activeSchoolName || (currentUser?.school || '')).trim();
        const schoolId = currentUser?.school_id || null;
        const queryParams = new URLSearchParams();
        if (schoolId) queryParams.set('school_id', schoolId);
        if (targetSchool && targetSchool.toLowerCase() !== 'school admin' && targetSchool.toLowerCase() !== 'super admin') {
          queryParams.set('school_name', targetSchool);
        }
        if (inviteStartDate) {
          queryParams.set('date', inviteStartDate);
        }

        const res = await fetch(`${API}/api/session-slots?${queryParams.toString()}`);
        if (res.ok) {
          const data = await res.json();
          if (!isCancelled && data && data.status === 'success' && Array.isArray(data.slots) && data.slots.length > 0) {
            const activeSlots = data.slots.filter(s => s.active !== false);
            setInviteSchoolSlots(activeSlots);
            return;
          }
        }
        if (!isCancelled) {
          setInviteSchoolSlots(DEFAULT_SLOTS);
        }
      } catch (err) {
        if (!isCancelled) setInviteSchoolSlots(DEFAULT_SLOTS);
      } finally {
        if (!isCancelled) setInviteSlotsLoading(false);
      }
    };
    fetchSlots();
    return () => { isCancelled = true; };
  }, [showSchoolInviteModal, effectiveSchool, activeSchoolName, currentUser, inviteStartDate]);

  // Load configured slots for Add Single Student Modal based on start_date
  useEffect(() => {
    if (!showModal) return;
    let isCancelled = false;
    const fetchSlots = async () => {
      try {
        setModalSlotsLoading(true);
        const targetSchool = (coachAffiliatedSchool || effectiveSchool || activeSchoolName || (currentUser?.school || '')).trim();
        const schoolId = currentUser?.school_id || null;
        const queryParams = new URLSearchParams();
        if (schoolId) queryParams.set('school_id', schoolId);
        if (targetSchool && targetSchool.toLowerCase() !== 'school admin' && targetSchool.toLowerCase() !== 'super admin') {
          queryParams.set('school_name', targetSchool);
        }
        if (form.start_date) {
          queryParams.set('date', form.start_date);
        }

        const res = await fetch(`${API}/api/session-slots?${queryParams.toString()}`);
        if (res.ok) {
          const data = await res.json();
          if (!isCancelled && data && data.status === 'success' && Array.isArray(data.slots) && data.slots.length > 0) {
            const activeSlots = data.slots.filter(s => s.active !== false);
            setModalSchoolSlots(activeSlots);
            if (activeSlots.length > 0) {
              setForm(prev => {
                const currentMatches = prev.session_time && activeSlots.some(s => formatSlotDisplayTime(s) === prev.session_time);
                return currentMatches ? prev : { ...prev, session_time: formatSlotDisplayTime(activeSlots[0]) };
              });
            }
            return;
          }
        }
        if (!isCancelled) {
          setModalSchoolSlots([]);
        }
      } catch (err) {
        if (!isCancelled) setModalSchoolSlots(DEFAULT_SLOTS);
      } finally {
        if (!isCancelled) setModalSlotsLoading(false);
      }
    };
    fetchSlots();
    return () => { isCancelled = true; };
  }, [showModal, form.start_date, coachAffiliatedSchool, effectiveSchool, activeSchoolName, currentUser]);

  const handleCreateSchoolInvite = async () => {
    const count = parseInt(inviteCapacityCount) || 1;
    if (count < 1) {
      showToast('Please enter a capacity count of at least 1');
      return;
    }
    if (!canCreateInviteLink) {
      showToast('Only School Admins and Individual Coaches can create invite links');
      return;
    }
    const targetSchool = (effectiveSchool || activeSchoolName || (currentUser?.school || '')).trim();
    if (!targetSchool || targetSchool.toLowerCase() === 'school admin' || targetSchool.toLowerCase() === 'super admin') {
      showToast('⚠️ Please select or assign a valid school first before generating an invite link.');
      return;
    }
    let chosenDuration = inviteCourseDuration || '3 Days Course';
    const matchNum = String(chosenDuration).match(/^(\d+)/);
    if (matchNum) {
      const n = parseInt(matchNum[1], 10);
      chosenDuration = n === 1 ? '1 Day Crash Course' : `${n} Days Course`;
    }
    const sDate = inviteStartDate ? inviteStartDate.trim().replace(/\/+$/, '') : null;
    const sTime = inviteSessionTime ? inviteSessionTime.trim() : null;
    const nick = (inviteNickname || '').trim();
    setSchoolInviteLoading(true);
    try {
      const res = await fetch(`${API}/api/school-invites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school: targetSchool,
          max_count: count,
          course_duration: chosenDuration,
          start_date: sDate,
          session_time: sTime,
          nickname: nick
        })
      });
      if (res.ok) {
        const data = await res.json();
        const origin = window.location.origin;
        const dur = data.course_duration || chosenDuration;
        const sDateVal = data.start_date || sDate;
        const sTimeVal = data.session_time || sTime;
        const startDateParam = sDateVal ? `&start_date=${encodeURIComponent(sDateVal)}` : '';
        const sessionTimeParam = sTimeVal ? `&session_time=${encodeURIComponent(sTimeVal)}` : '';
        const coachParam = isCoach && currentCoachName ? `&coach=${encodeURIComponent(currentCoachName)}&coach_id=${encodeURIComponent(currentCoachId || '')}` : '';
        const fullUrl = `${origin}/auth?mode=signup&invite_code=${data.code}&school=${encodeURIComponent(data.school || targetSchool)}&course_duration=${encodeURIComponent(dur)}${startDateParam}${sessionTimeParam}${coachParam}`;
        const newInviteObj = { ...data, course_duration: dur, start_date: sDateVal, session_time: sTimeVal, nickname: data.nickname || nick, fullUrl };
        setCreatedSchoolInvite(newInviteObj);
        setSchoolInvitesList(prev => [newInviteObj, ...prev.filter(i => i.code !== data.code)]);

        if (navigator.clipboard) {
          await navigator.clipboard.writeText(fullUrl);
        }
        setCopiedSchoolInviteCode(data.code);
        const nickLabel = nick ? ` for "${nick}"` : '';
        const timeLabel = sTimeVal ? ` • Slot ${sTimeVal}` : '';
        showToast(`✓ Invite link for ${count} student(s)${nickLabel} (${dur}${sDateVal ? ` • Starts ${sDateVal}` : ''}${timeLabel}) copied to clipboard!`);
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.detail || '⚠️ Failed to generate invite link on server. Please try again.');
      }
    } catch (err) {
      console.error('Error generating invite link on server:', err);
      showToast('⚠️ Could not connect to server to generate link. Please check your internet connection and try again.');
    } finally {
      setSchoolInviteLoading(false);
    }
  };

  const handleUpdateInviteNickname = async (code, newNickname) => {
    const trimmed = (newNickname || '').trim();
    setSavingNicknameCode(code);
    try {
      const res = await fetch(`${API}/api/school-invites/${code}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: trimmed })
      });
      if (res.ok) {
        setSchoolInvitesList(prev => prev.map(inv => inv.code === code ? { ...inv, nickname: trimmed } : inv));
        if (createdSchoolInvite && createdSchoolInvite.code === code) {
          setCreatedSchoolInvite(prev => ({ ...prev, nickname: trimmed }));
        }
        setEditingInviteCode(null);
        showToast(trimmed ? `✓ Recipient nickname saved as "${trimmed}"` : '✓ Recipient nickname cleared');
      } else {
        showToast('⚠️ Could not update nickname on server.');
      }
    } catch (err) {
      console.error('Failed to update invite nickname:', err);
      showToast('⚠️ Network error updating nickname.');
    } finally {
      setSavingNicknameCode(null);
    }
  };

  const copySchoolInviteLink = async (inv) => {
    const origin = window.location.origin;
    const durParam = inv.course_duration ? `&course_duration=${encodeURIComponent(inv.course_duration)}` : '';
    const startDateParam = inv.start_date ? `&start_date=${encodeURIComponent(inv.start_date)}` : '';
    const sessionTimeParam = inv.session_time ? `&session_time=${encodeURIComponent(inv.session_time)}` : '';
    const coachParam = isCoach && currentCoachName ? `&coach=${encodeURIComponent(currentCoachName)}&coach_id=${encodeURIComponent(currentCoachId || '')}` : '';
    const link = inv.fullUrl || `${origin}/auth?mode=signup&invite_code=${inv.code}&school=${encodeURIComponent(inv.school || effectiveSchool)}${durParam}${startDateParam}${sessionTimeParam}${coachParam}`;
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(link);
    }
    setCopiedSchoolInviteCode(inv.code);
    showToast(inv.nickname ? `✓ Invite link for "${inv.nickname}" copied to clipboard!` : '✓ Invite link copied to clipboard!');
    setTimeout(() => setCopiedSchoolInviteCode(null), 3000);
  };


  return (

    <div className="sm-page">
      <Sidebar />
      <main className="sm-main">
        {/* Header */}
        <header className="sm-header">
          <div className="sm-header-text">
            <h1 className="sm-title">Students ({loading ? '…' : totalPeopleCount})</h1>
            <p className="sm-sub">
              Manage your student body and track their progression across badge levels.
            </p>
          </div>
          <div className="sm-actions">
            {canManagePendingRequests && (
              <button
                className="sm-btn-secondary"
                onClick={() => {
                  setReqRefreshKey(k => k + 1);
                  fetchStudents();
                  setShowPendingModal(true);
                }}
                style={{
                  background: allPendingRequests.length > 0 ? '#FFFBEB' : '#FFFFFF',
                  color: allPendingRequests.length > 0 ? '#D97706' : '#0F172A',
                  border: allPendingRequests.length > 0 ? '1.5px solid #FCD34D' : '1px solid #CBD5E1',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  position: 'relative'
                }}
                title="Review pending student registration requests"
              >
                <span>📩 Booking Request</span>
                {allPendingRequests.length > 0 && (
                  <span style={{ background: '#EF4444', color: '#FFF', borderRadius: '10px', padding: '2px 8px', fontSize: '11px', fontWeight: 800 }}>
                    {allPendingRequests.length}
                  </span>
                )}
              </button>
            )}


            {canEditStudentDatesAndTime && students.length > 0 && (
              <button
                type="button"
                className="sm-btn-secondary"
                onClick={() => {
                  setEditStudentSearch('');
                  setShowEditStudentList(false);
                  setEditingStudentDates({
                    id: '',
                    name: '',
                    course_duration: '',
                    start_date: '',
                    end_date: '',
                    session_time: '',
                    fromHeader: true,
                  });
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: '#F0FDFA',
                  color: '#0F766E',
                  border: '1.5px solid #99F6E4',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
                title="Reschedule a student's training date or time slot"
              >
                <span>🗓️</span>
                <span>Change Date / Slot</span>
              </button>
            )}

            {canCreateInviteLink && (
              <button
                className="sm-btn-secondary"
                onClick={() => {
                  fetchSchoolInvites();
                  setShowSchoolInviteModal(true);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: '#F0FDF4',
                  color: '#15803D',
                  border: '1.5px solid #BBF7D0',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
                title="Create and share student registration link with capacity limit"
              >
                <span style={{ fontSize: '15px' }}>🔗</span>
                <span>Invite Link</span>
              </button>
            )}
            {!isSchoolCoach && (
              <button className="sm-btn-secondary" onClick={handleExportCSV}>Export CSV</button>
            )}
            {canAddStudent && (
              <button className="sm-btn-primary" onClick={() => { setShowModal(true); setAddMode('single'); }}>+ Add Student</button>
            )}
          </div>
        </header>

        {/* Pending Requests Modal — Spacious, Enlarged Table Row UI */}
        {showPendingModal && canManagePendingRequests && (
          <div className="sm-modal-overlay" onClick={() => setShowPendingModal(false)}>
            <div
              className="sm-modal sm-add-student-modal"
              style={{ maxWidth: '1400px', width: '96%', maxHeight: '92vh', overflowY: 'auto', padding: '28px 32px' }}
              onClick={e => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="sm-modal-header" style={{ marginBottom: '22px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <h3 className="sm-modal-title" style={{ fontSize: '22px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                      Pending Registration Requests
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
                      {(pendingDateFilter !== 'All' || pendingSearch) ? `${filteredPendingRequests.length} of ${allPendingRequests.length} PENDING` : `${allPendingRequests.length} PENDING`}
                    </span>
                  </div>
                  <p className="sm-modal-sub" style={{ color: '#64748B', fontSize: '14px', margin: '6px 0 0 0' }}>
                    Review online student registrations and approve them directly into your active roster.
                  </p>
                </div>
                <button className="sm-modal-close" onClick={() => setShowPendingModal(false)} style={{ width: '38px', height: '38px' }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>

              {/* Date Filter & Search Bar */}
              {(() => {
                const yestIso = getIsoDate(-1);
                const todayIso = getIsoDate(0);
                const isCustomDate = pendingDateFilter !== 'All' && pendingDateFilter !== yestIso && pendingDateFilter !== todayIso;

                return (
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    flexWrap: 'wrap',
                    background: '#F8FAFC',
                    padding: '12px 18px',
                    borderRadius: '14px',
                    border: '1.5px solid #E2E8F0',
                    marginBottom: '18px'
                  }}>
                    {/* Left: Quick Date Filters */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '12.5px', fontWeight: 800, color: '#475569', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <span>🗓️</span>
                        <span>Start Date:</span>
                      </span>

                      <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        background: '#FFFFFF',
                        border: '1.5px solid #CBD5E1',
                        borderRadius: '10px',
                        padding: '3px 4px',
                        gap: '4px',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
                      }}>
                        <button
                          type="button"
                          onClick={() => setPendingDateFilter('All')}
                          style={{
                            padding: '6px 14px',
                            borderRadius: '7px',
                            border: 'none',
                            background: (!pendingDateFilter || pendingDateFilter === 'All') ? 'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)' : 'transparent',
                            color: (!pendingDateFilter || pendingDateFilter === 'All') ? '#FFFFFF' : '#475569',
                            fontWeight: 700,
                            fontSize: '12px',
                            fontFamily: "'Outfit', sans-serif",
                            cursor: 'pointer',
                            boxShadow: (!pendingDateFilter || pendingDateFilter === 'All') ? '0 2px 6px rgba(13, 148, 136, 0.3)' : 'none',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          All Dates ({allPendingRequests.length})
                        </button>

                        <button
                          type="button"
                          onClick={() => setPendingDateFilter(prev => prev === yestIso ? 'All' : yestIso)}
                          style={{
                            padding: '6px 14px',
                            borderRadius: '7px',
                            border: 'none',
                            background: pendingDateFilter === yestIso ? 'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)' : 'transparent',
                            color: pendingDateFilter === yestIso ? '#FFFFFF' : '#475569',
                            fontWeight: 700,
                            fontSize: '12px',
                            fontFamily: "'Outfit', sans-serif",
                            cursor: 'pointer',
                            boxShadow: pendingDateFilter === yestIso ? '0 2px 6px rgba(13, 148, 136, 0.3)' : 'none',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          Yesterday
                        </button>

                        <button
                          type="button"
                          onClick={() => setPendingDateFilter(prev => prev === todayIso ? 'All' : todayIso)}
                          style={{
                            padding: '6px 14px',
                            borderRadius: '7px',
                            border: 'none',
                            background: pendingDateFilter === todayIso ? 'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)' : 'transparent',
                            color: pendingDateFilter === todayIso ? '#FFFFFF' : '#475569',
                            fontWeight: 700,
                            fontSize: '12px',
                            fontFamily: "'Outfit', sans-serif",
                            cursor: 'pointer',
                            boxShadow: pendingDateFilter === todayIso ? '0 2px 6px rgba(13, 148, 136, 0.3)' : 'none',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          Today
                        </button>

                        {/* Calendar Date Picker Input */}
                        <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                          <input
                            type="date"
                            max={todayIso}
                            value={(!pendingDateFilter || pendingDateFilter === 'All') ? '' : pendingDateFilter}
                            onChange={e => {
                              const val = e.target.value;
                              if (val && val > todayIso) {
                                setPendingDateFilter(todayIso);
                                return;
                              }
                              setPendingDateFilter(val || 'All');
                            }}
                            style={{
                              height: '32px',
                              padding: '0 24px 0 8px',
                              borderRadius: '6px',
                              border: isCustomDate ? '1.5px solid #0D9488' : '1px solid #CBD5E1',
                              background: isCustomDate ? '#E6F9F5' : '#FFFFFF',
                              color: (pendingDateFilter && pendingDateFilter !== 'All') ? '#0D9488' : '#64748B',
                              fontWeight: (pendingDateFilter && pendingDateFilter !== 'All') ? 700 : 500,
                              fontSize: '12px',
                              cursor: 'pointer',
                              outline: 'none',
                              boxShadow: isCustomDate ? '0 2px 6px rgba(13, 148, 136, 0.2)' : 'none',
                              transition: 'all 0.15s ease'
                            }}
                            title="Pick a specific booking start date"
                          />
                          {pendingDateFilter && pendingDateFilter !== 'All' && (
                            <button
                              type="button"
                              onClick={() => setPendingDateFilter('All')}
                              style={{
                                position: 'absolute',
                                right: '6px',
                                background: 'none',
                                border: 'none',
                                color: '#0D9488',
                                cursor: 'pointer',
                                fontSize: '13px',
                                fontWeight: 800,
                                padding: 0
                              }}
                              title="Clear date filter"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Search box */}
                    <div style={{ position: 'relative', minWidth: '220px', flex: '1', maxWidth: '300px' }}>
                      <input
                        type="text"
                        placeholder="Search student, email, phone..."
                        value={pendingSearch}
                        onChange={e => setPendingSearch(e.target.value)}
                        style={{
                          width: '100%',
                          height: '35px',
                          padding: '0 12px 0 32px',
                          borderRadius: '8px',
                          border: '1.5px solid #CBD5E1',
                          fontSize: '12.5px',
                          background: '#FFFFFF',
                          outline: 'none',
                          boxSizing: 'border-box'
                        }}
                      />
                      <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8', fontSize: '13px' }}>
                        🔍
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* List of Requests in Table Rows or Empty State */}
              {allPendingRequests.length === 0 ? (
                <div style={{
                  textAlign: 'center',
                  padding: '70px 20px',
                  background: '#F8FAFC',
                  borderRadius: '16px',
                  border: '1.5px dashed #CBD5E1',
                  marginTop: '10px'
                }}>
                  <div style={{ fontSize: '48px', marginBottom: '14px' }}>🎉</div>
                  <h4 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                    All Caught Up!
                  </h4>
                  <p style={{ margin: '8px 0 0', fontSize: '14px', color: '#64748B' }}>
                    No pending registration requests waiting for review at this moment.
                  </p>
                </div>
              ) : filteredPendingRequests.length === 0 ? (
                <div style={{
                  textAlign: 'center',
                  padding: '60px 20px',
                  background: '#F8FAFC',
                  borderRadius: '16px',
                  border: '1.5px dashed #CBD5E1',
                  marginTop: '10px'
                }}>
                  <div style={{ fontSize: '44px', marginBottom: '12px' }}>📅</div>
                  <h4 style={{ margin: 0, fontSize: '19px', fontWeight: 800, color: '#0F172A' }}>
                    No Requests Found for Selected Date
                  </h4>
                  <p style={{ margin: '8px 0 0', fontSize: '13.5px', color: '#64748B' }}>
                    No pending registration requests match the filter "{pendingDateFilter !== 'All' ? pendingDateFilter : 'selected filters'}".
                  </p>
                  <button
                    type="button"
                    onClick={() => { setPendingDateFilter('All'); setPendingSearch(''); }}
                    style={{
                      marginTop: '14px',
                      padding: '7px 16px',
                      borderRadius: '8px',
                      border: '1px solid #CBD5E1',
                      background: '#FFFFFF',
                      color: '#0D9488',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      cursor: 'pointer'
                    }}
                  >
                    ✕ Clear Date Filter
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
                  <table style={{ width: '100%', minWidth: '960px', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ background: '#F8FAFC', borderBottom: '2px solid #CBD5E1' }}>
                        <th style={{ padding: '16px 16px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'left', minWidth: '220px' }}>Student</th>
                        <th style={{ padding: '16px 14px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'left', minWidth: '220px' }}>Contact</th>
                        <th style={{ padding: '16px 14px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'left', minWidth: '120px' }}>DOB / Age</th>
                        <th style={{ padding: '16px 14px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'left', minWidth: '120px' }}>Surf Level</th>
                        <th style={{ padding: '16px 14px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'left', minWidth: '135px' }}>Swimming</th>
                        <th style={{ padding: '16px 14px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'left', minWidth: '140px' }}>Course Duration</th>
                        <th style={{ padding: '16px 14px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'left', minWidth: '130px' }}>Start Date</th>
                        <th style={{ padding: '16px 14px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'left', minWidth: '110px' }}>Guests</th>
                        <th style={{ padding: '16px 16px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', textAlign: 'center', minWidth: '210px' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPendingRequests.map((req, rIdx) => {
                        const studentName = req.student_name || req.name || 'Student';
                        const initials = studentName.split(' ').map(n => n[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'ST';
                        const guestList = parseGuestsArray(req.guests_details);
                        const guestCount = req.guests_count || guestList.length;

                        return (
                          <React.Fragment key={req.id || req.student_email || rIdx}>
                            <tr style={{ background: '#FFFFFF', borderBottom: '1px solid #F1F5F9', transition: 'background 0.15s ease' }}>
                              {/* 1. Student Name & School */}
                              <td style={{ padding: '18px 16px', verticalAlign: 'middle' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                                  <div style={{
                                    width: '46px',
                                    height: '46px',
                                    borderRadius: '50%',
                                    background: 'linear-gradient(135deg, #0D9488 0%, #059669 100%)',
                                    color: '#FFFFFF',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '16px',
                                    fontWeight: 800,
                                    boxShadow: '0 3px 8px rgba(13,148,136,0.28)',
                                    flexShrink: 0
                                  }}>
                                    {initials}
                                  </div>
                                  <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                      <span style={{ fontSize: '15.5px', fontWeight: 800, color: '#0F172A', lineHeight: 1.3 }}>
                                        {studentName}
                                      </span>
                                      {(() => {
                                        const pAge = (req.age !== undefined && req.age !== null && req.age !== '') ? Number(req.age) : (req.dob ? Number(calculateAge(req.dob)) : null);
                                        if (pAge !== null && !isNaN(pAge) && pAge > 0 && pAge < 16) {
                                          return (
                                            <span style={{
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '3px',
                                              fontSize: '10.5px',
                                              fontWeight: 800,
                                              color: '#7C3AED',
                                              background: '#F5F3FF',
                                              border: '1px solid #DDD6FE',
                                              padding: '1px 6px',
                                              borderRadius: '5px'
                                            }}
                                              title={`Under 16 (${pAge} yrs)`}
                                            >
                                              🧒 Kids
                                            </span>
                                          );
                                        }
                                        return null;
                                      })()}
                                    </div>
                                    <div style={{ fontSize: '12px', color: '#D97706', fontWeight: 600, marginTop: '3px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                      <span>🏫</span>
                                      <span>{req.school_name || req.school || activeSchoolName || 'Surf School'}</span>
                                    </div>
                                  </div>
                                </div>
                              </td>

                              {/* 2. Contact */}
                              <td style={{ padding: '18px 14px', verticalAlign: 'middle' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                  <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#0F172A', wordBreak: 'break-all' }}>
                                    ✉️ {req.student_email || req.email || '—'}
                                  </span>
                                  <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: 500 }}>
                                    📱 {req.whatsapp_number && req.whatsapp_number !== 'N/A' ? `+91 ${req.whatsapp_number}` : 'N/A'}
                                  </span>
                                </div>
                              </td>

                              {/* 3. DOB & Age */}
                              <td style={{ padding: '18px 14px', verticalAlign: 'middle' }}>
                                <div style={{ fontSize: '13px', fontWeight: 600, color: '#0F172A' }}>
                                  {req.dob || '—'}
                                </div>
                                {(calculateAge(req.dob) || req.age) && (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '3px', flexWrap: 'wrap' }}>
                                    <span style={{
                                      display: 'inline-block',
                                      fontSize: '11px',
                                      color: '#0D9488',
                                      fontWeight: 700,
                                      background: 'rgba(13,148,136,0.1)',
                                      padding: '2px 8px',
                                      borderRadius: '10px'
                                    }}>
                                      {calculateAge(req.dob) || req.age} yrs
                                    </span>
                                    {(() => {
                                      const pAge = Number(calculateAge(req.dob) || req.age);
                                      if (pAge && pAge > 0 && pAge < 16) {
                                        return (
                                          <span style={{
                                            fontSize: '10px',
                                            fontWeight: 800,
                                            color: '#7C3AED',
                                            background: '#F5F3FF',
                                            border: '1px solid #DDD6FE',
                                            padding: '1px 5px',
                                            borderRadius: '4px'
                                          }}>
                                            🧒 Kids
                                          </span>
                                        );
                                      }
                                      return null;
                                    })()}
                                  </div>
                                )}
                              </td>

                              {/* 4. Surf Level */}
                              <td style={{ padding: '18px 14px', verticalAlign: 'middle' }}>
                                <span className="sm-summary-teal-badge" style={{ fontSize: '11.5px', padding: '4px 10px', borderRadius: '6px' }}>
                                  {(req.level || 'Beginner').toUpperCase()}
                                </span>
                              </td>

                              {/* 5. Swimming */}
                              <td style={{ padding: '18px 14px', verticalAlign: 'middle' }}>
                                {(req.swimming_ability || 'Swimmer').toLowerCase().includes('non') ? (
                                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#D97706', background: '#FEF3C7', border: '1px solid #FDE68A', padding: '4px 10px', borderRadius: '6px', whiteSpace: 'nowrap' }}>
                                    🤿 Non-Swimmer
                                  </span>
                                ) : (
                                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#0D9488', background: '#ECFDF5', border: '1px solid #A7F3D0', padding: '4px 10px', borderRadius: '6px', whiteSpace: 'nowrap' }}>
                                    🏊 Swimmer
                                  </span>
                                )}
                              </td>

                              {/* 6. Course Duration */}
                              <td style={{ padding: '18px 14px', verticalAlign: 'middle' }}>
                                <strong style={{ color: '#0D9488', fontSize: '14px', whiteSpace: 'nowrap' }}>
                                  🏄 {req.course_duration || '3 Days Course'}
                                </strong>
                              </td>

                              {/* 7. Start Date */}
                              <td style={{ padding: '18px 14px', verticalAlign: 'middle' }}>
                                <div style={{ fontSize: '13px', fontWeight: 600, color: '#0F172A', whiteSpace: 'nowrap' }}>
                                  🗓️ {req.start_date || 'Flexible'}
                                </div>
                                {req.session_time && (
                                  <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>
                                    {req.session_time}
                                  </div>
                                )}
                              </td>

                              {/* 8. Accompanying Guests */}
                              <td style={{ padding: '18px 14px', verticalAlign: 'middle' }}>
                                {guestCount > 0 ? (
                                  <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    background: '#E0F2FE',
                                    color: '#0284C7',
                                    border: '1px solid #BAE6FD',
                                    padding: '4px 10px',
                                    borderRadius: '12px',
                                    whiteSpace: 'nowrap'
                                  }}>
                                    👥 {guestCount} Guest{guestCount > 1 ? 's' : ''}
                                  </span>
                                ) : (
                                  <span style={{ color: '#94A3B8', fontSize: '13px' }}>—</span>
                                )}
                              </td>

                              {/* 9. Actions (Decline / Accept buttons side-by-side with full visibility) */}
                              <td style={{ padding: '18px 16px', verticalAlign: 'middle', textAlign: 'center' }}>
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleRejectStudentRequest(req.student_id || req.id, req.student_email || req.email);
                                      if (allPendingRequests.length <= 1) setShowPendingModal(false);
                                    }}
                                    style={{
                                      background: '#FEF2F2',
                                      color: '#EF4444',
                                      border: '1.5px solid #FECACA',
                                      borderRadius: '9px',
                                      padding: '8px 16px',
                                      fontWeight: 700,
                                      fontSize: '13px',
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '5px',
                                      whiteSpace: 'nowrap',
                                      transition: 'all 0.15s ease'
                                    }}
                                    onMouseEnter={e => { e.currentTarget.style.background = '#FEE2E2'; }}
                                    onMouseLeave={e => { e.currentTarget.style.background = '#FEF2F2'; }}
                                    title="Decline request"
                                  >
                                    <span>✕</span>
                                    <span>Decline</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleApproveStudentRequest(req.student_id || req.id, req.student_email || req.email);
                                      if (allPendingRequests.length <= 1) setShowPendingModal(false);
                                    }}
                                    className="sm-btn-primary"
                                    style={{
                                      background: 'linear-gradient(135deg, #0D9488 0%, #059669 100%)',
                                      color: '#FFFFFF',
                                      border: 'none',
                                      borderRadius: '9px',
                                      padding: '8px 20px',
                                      fontWeight: 800,
                                      fontSize: '13px',
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      whiteSpace: 'nowrap',
                                      boxShadow: '0 3px 10px rgba(13, 148, 136, 0.3)',
                                      transition: 'all 0.15s ease'
                                    }}
                                    title="Accept and enroll student"
                                  >
                                    <span>✓</span>
                                    <span>Accept</span>
                                  </button>
                                </div>
                              </td>
                            </tr>

                            {/* Sub-row for Accompanying Guests if any */}
                            {guestCount > 0 && (
                              <tr key={`guest-row-${rIdx}`} style={{ background: '#F8FAFC' }}>
                                <td colSpan={9} style={{ padding: '10px 18px 14px 28px', borderBottom: '2px solid #CBD5E1' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: '12.5px', fontWeight: 800, color: '#0369A1' }}>
                                      👥 Accompanying Guests ({guestCount}) for {studentName}:
                                    </span>
                                    {guestList.length > 0 ? (
                                      guestList.map((g, gIdx) => (
                                        <span key={gIdx} style={{
                                          fontSize: '12px',
                                          fontWeight: 600,
                                          background: '#FFFFFF',
                                          color: '#0369A1',
                                          border: '1px solid #BAE6FD',
                                          borderRadius: '6px',
                                          padding: '3px 10px'
                                        }}>
                                          {g.name || `Guest #${gIdx + 1}`} ({g.level || 'Beginner'})
                                        </span>
                                      ))
                                    ) : (
                                      <span style={{ fontSize: '12px', color: '#64748B' }}>
                                        {guestCount} Guest(s) attached to this registration
                                      </span>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}



        {/* Toast notification */}
        {toastMsg && (
          <div style={{ position: 'fixed', top: '20px', right: '20px', background: '#0F172A', color: '#FFF', padding: '12px 20px', borderRadius: '10px', fontWeight: 700, zIndex: 9999, boxShadow: '0 10px 25px rgba(0,0,0,0.3)', border: '1px solid #334155' }}>
            {toastMsg}
          </div>
        )}



        {/* Filters */}
        <div className="sm-filters">

          <div className="sm-search-wrap">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
            <input
              type="text"
              placeholder={isSchoolCoach ? "Search students by name..." : "Search students by name, email, phone..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="sm-search-input"
            />
          </div>
          {/* Quick Date Range Filter Bar with Presets & From-To Range Picker */}
          <DateRangeFilterBar
            startDate={dateRange.startDate}
            endDate={dateRange.endDate}
            preset={dateRange.preset}
            onChange={({ startDate, endDate, preset }) => {
              setDateRange({ startDate, endDate, preset });
              setDateFilter(startDate === endDate ? (startDate || 'All') : 'All');
              if (preset === 'all' && activeStatFilter === 'ACTIVE') {
                setActiveStatFilter('TOTAL');
              } else if (preset !== 'all' && activeStatFilter === 'TOTAL') {
                setActiveStatFilter('ACTIVE');
              }
            }}
          />

          {/* Dropdown Filters Row */}
          <div className="sm-dropdowns-row">
            {/* 2. Swimming Ability Filter */}
            <div className="sm-select-wrap">
              <select
                className="sm-select"
                value={swimmingFilter}
                onChange={e => setSwimmingFilter(e.target.value)}
                style={{
                  cursor: 'pointer',
                  fontWeight: swimmingFilter !== 'All' ? 700 : 500,
                  color: swimmingFilter !== 'All' ? (swimmingFilter === 'Non-Swimmer' ? '#D97706' : '#0D9488') : '#334155',
                  borderColor: swimmingFilter !== 'All' ? (swimmingFilter === 'Non-Swimmer' ? '#F59E0B' : '#0D9488') : '#CBD5E1',
                  background: swimmingFilter !== 'All' ? (swimmingFilter === 'Non-Swimmer' ? '#FFFBEB' : '#E6F9F5') : '#FFFFFF',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  fontSize: '12.5px'
                }}
                title="Filter by Swimmer or Non-Swimmer"
              >
                <option value="All">🏊 All Swimming</option>
                <option value="Swimmer">🏊 Swimmer Only</option>
                <option value="Non-Swimmer">🤿 Non-Swimmer Only</option>
              </select>
            </div>

            {/* 3. Surf Level Filter */}
            <div className="sm-select-wrap">
              <select
                className="sm-select"
                value={levelFilter}
                onChange={e => {
                  const val = e.target.value;
                  setLevelFilter(val);
                  if (val === 'All') {
                    if (['BEGINNER', 'ADV. BEGINNER', 'INTERMEDIATE', 'ADV. INTERMEDIATE', 'PRO', 'ADVANCED'].includes(activeStatFilter)) {
                      setActiveStatFilter('ACTIVE');
                    }
                  } else {
                    if (val === 'Beginner') setActiveStatFilter('BEGINNER');
                    else if (val === 'Advance Beginner') setActiveStatFilter('ADV. BEGINNER');
                    else if (val === 'Intermediate') setActiveStatFilter('INTERMEDIATE');
                    else if (val === 'Advance Intermediate') setActiveStatFilter('ADV. INTERMEDIATE');
                    else if (val === 'Pro') setActiveStatFilter('PRO');
                  }
                }}
                style={{
                  cursor: 'pointer',
                  fontWeight: levelFilter !== 'All' ? 700 : 500,
                  color: levelFilter !== 'All' ? '#0D9488' : '#334155',
                  borderColor: levelFilter !== 'All' ? '#0D9488' : '#CBD5E1',
                  background: levelFilter !== 'All' ? '#E6F9F5' : '#FFFFFF',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  fontSize: '12.5px'
                }}
                title="Filter by Surf Level"
              >
                <option value="All">🏄 All Surf Levels</option>
                <option value="Beginner">⚪ Beginner</option>
                <option value="Advance Beginner">🟡 Adv. Beginner</option>
                <option value="Intermediate">🟢 Intermediate</option>
                <option value="Advance Intermediate">🔵 Adv. Intermediate</option>
                <option value="Pro">🔴 Pro</option>
              </select>
            </div>
          </div>
        </div>



        {/* Stats */}
        <div className="sm-stats-grid">
          {stats.map(s => (
            <div
              key={s.label}
              className={`sm-stat-card ${s.active ? 'sm-stat-active' : ''}`}
              onClick={() => handleStatClick(s.label)}
              title={`Click to filter by ${s.label}`}
            >
              <span className="sm-stat-value" style={{ color: s.color }}>{s.value}</span>
              <span className="sm-stat-label">
                <span className="sm-label-full">{s.label}</span>
                <span className="sm-label-short">{s.shortLabel || s.label}</span>
              </span>
              {s.scheduledCount !== undefined && (
                <div className="sm-stat-breakdown">
                  <span className="sm-bd-sch">
                    <span className="sm-label-full">Scheduled: {s.scheduledCount}</span>
                    <span className="sm-label-short">Sch: {s.scheduledCount}</span>
                  </span>
                  <span className="sm-bd-sep">•</span>
                  <span className="sm-bd-ns">
                    <span className="sm-label-full">Not Scheduled: {s.notScheduledCount}</span>
                    <span className="sm-label-short">Not: {s.notScheduledCount}</span>
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Table */}
        <div className="sm-table-container">
          {loading ? (
            <div className="sm-loading"><div className="sm-spinner" /></div>
          ) : filtered.length === 0 ? (
            <div className="sm-empty-state-card">
              <div style={{ fontSize: '38px', marginBottom: '8px' }}>🏄‍♂️</div>
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#0F172A', marginBottom: '4px' }}>
                {students.length === 0 ? 'No students yet' : 'No students match your search'}
              </div>
              <p style={{ margin: '0 auto 16px', fontSize: '13px', color: '#64748B', maxWidth: '340px', lineHeight: '1.4' }}>
                {students.length === 0 ? 'Add your first student to get started.' : 'Try changing your search query or clearing filters.'}
              </p>
              {students.length === 0 ? (
                canAddStudent ? (
                  <button
                    className="sm-btn-primary"
                    style={{ margin: '0 auto', height: '36px', padding: '6px 16px', fontSize: '12.5px' }}
                    onClick={() => { setShowModal(true); setAddMode('single'); }}
                  >
                    + Add Student
                  </button>
                ) : null
              ) : (
                <button
                  className="sm-btn-secondary"
                  style={{ margin: '0 auto', height: '36px', padding: '6px 16px', fontSize: '12.5px' }}
                  onClick={() => {
                    setSearch('');
                    setDateFilter('All');
                    setDateRange({ startDate: '', endDate: '', preset: 'all' });
                    setSwimmingFilter('All');
                    setLevelFilter('All');
                    setInstructorFilter('All');
                    setSessionTimeFilter('All');
                    setActiveStatFilter('TOTAL');
                  }}
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="sm-mobile-scroll-hint">
                <span>👉 Swipe horizontally on the table to view students & actions</span>
              </div>
              <table className="sm-table">
                <thead>
                  <tr>
                    <th>{isSchoolCoach ? 'Student' : 'Student & WhatsApp'}</th>
                    <th>Course Progress</th>
                    <th>Date</th>
                    <th>Expected Time</th>
                    <th>Invite</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s, i) => (
                    <tr
                      key={s.id}
                      style={{ borderBottom: i === filtered.length - 1 ? 'none' : '1px solid #E2E8F0', cursor: 'pointer' }}
                      onClick={() => {
                        if (s && s.id && s.id !== 'undefined') {
                          navigate(`/students/${s.unique_code || s.id}`);
                        }
                      }}
                    >
                      <td>
                        <div className="sm-student-info">
                          {s.image && !s.image.includes('unsplash.com') && !s.image.includes('1500648767791') ? (
                            <img
                              src={s.image}
                              alt={s.name}
                              className="sm-student-avatar"
                              onError={e => {
                                e.currentTarget.style.display = 'none';
                                const fallback = e.currentTarget.parentElement.querySelector('.sm-avatar-fallback');
                                if (fallback) fallback.style.display = 'flex';
                              }}
                            />
                          ) : null}
                          <div
                            className="sm-avatar-fallback"
                            style={{
                              display: (s.image && !s.image.includes('unsplash.com') && !s.image.includes('1500648767791')) ? 'none' : 'flex',
                              width: '38px',
                              height: '38px',
                              borderRadius: '50%',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: 'linear-gradient(135deg, #0D9488 0%, #0284C7 100%)',
                              color: '#FFFFFF',
                              fontWeight: '800',
                              fontSize: '15px',
                              fontFamily: 'Outfit, sans-serif',
                              flexShrink: 0
                            }}
                          >
                            {s.name ? s.name.charAt(0).toUpperCase() : 'S'}
                          </div>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <div className="sm-student-name">{s.name}</div>
                              {(() => {
                                const genderVal = s.gender || (s.division && /women|girl/i.test(s.division) ? 'Female' : 'Male');
                                if (!genderVal) return null;
                                const isFemale = genderVal.toLowerCase() === 'female';
                                return (
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '3px',
                                      fontSize: '10.5px',
                                      fontWeight: 700,
                                      color: isFemale ? '#DB2777' : '#0284C7',
                                      background: isFemale ? '#FDF2F8' : '#F0F9FF',
                                      border: `1px solid ${isFemale ? '#FBCFE8' : '#BAE6FD'}`,
                                      padding: '1px 6px',
                                      borderRadius: '5px'
                                    }}
                                    title={`Gender: ${genderVal}`}
                                  >
                                    {isFemale ? '♀ Female' : '♂ Male'}
                                  </span>
                                );
                              })()}
                              {(() => {
                                const ageVal = (s.age !== undefined && s.age !== null && s.age !== '') ? Number(s.age) : (s.dob ? Number(calculateAge(s.dob)) : null);
                                if (ageVal !== null && !isNaN(ageVal) && ageVal > 0 && ageVal < 16) {
                                  return (
                                    <span
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '3px',
                                        fontSize: '10.5px',
                                        fontWeight: 800,
                                        color: '#7C3AED',
                                        background: '#F5F3FF',
                                        border: '1px solid #DDD6FE',
                                        padding: '1px 6px',
                                        borderRadius: '5px'
                                      }}
                                      title={`Under 16 (${ageVal} yrs)`}
                                    >
                                      🧒 Kids
                                    </span>
                                  );
                                }
                                return null;
                              })()}
                              {s.swimming_ability?.toLowerCase() === 'non-swimmer' ? (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '10.5px', fontWeight: 700, color: '#D97706', background: '#FEF3C7', border: '1px solid #FDE68A', padding: '1px 6px', borderRadius: '5px' }}>
                                  🤿 Non-Swimmer
                                </span>
                              ) : (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '10.5px', fontWeight: 700, color: '#0D9488', background: '#ECFDF5', border: '1px solid #A7F3D0', padding: '1px 6px', borderRadius: '5px' }}>
                                  🏊 Swimmer
                                </span>
                              )}
                              {(() => {
                                const normLvl = normalizeLevel(s.level);
                                const lvlStyles = {
                                  'Beginner': { bg: '#F8FAFC', color: '#475569', border: '#CBD5E1', icon: '⚪' },
                                  'Advance Beginner': { bg: '#FEF3C7', color: '#B45309', border: '#F59E0B', icon: '🟡' },
                                  'Intermediate': { bg: '#D1FAE5', color: '#047857', border: '#10B981', icon: '🟢' },
                                  'Advance Intermediate': { bg: '#DBEAFE', color: '#1D4ED8', border: '#3B82F6', icon: '🔵' },
                                  'Pro': { bg: '#FFE4E6', color: '#BE123C', border: '#F43F5E', icon: '🔴' }
                                };
                                const st = lvlStyles[normLvl] || lvlStyles['Beginner'];
                                return (
                                  <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    fontSize: '10.5px',
                                    fontWeight: 700,
                                    background: st.bg,
                                    color: st.color,
                                    border: `1px solid ${st.border}`,
                                    padding: '1px 6px',
                                    borderRadius: '5px'
                                  }} title={`Surf Level: ${normLvl}`}>
                                    {st.icon} {normLvl}
                                  </span>
                                );
                              })()}
                            </div>
                            {!isSchoolCoach && (
                              <div className="sm-student-email" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px', marginTop: '3px' }}>
                                {s.whatsapp_number ? (
                                  <a
                                    href={`https://wa.me/${String(s.whatsapp_number).replace(/\D/g, '')}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={e => e.stopPropagation()}
                                    style={{ color: '#0D9488', textDecoration: 'none', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '11.5px' }}
                                    title="Chat on WhatsApp"
                                  >
                                    📱 {String(s.whatsapp_number).startsWith('+') ? s.whatsapp_number : (String(s.whatsapp_number).length === 10 ? `+91 ${s.whatsapp_number}` : s.whatsapp_number)}
                                  </a>
                                ) : null}
                                {s.whatsapp_number && s.email && <span style={{ color: '#CBD5E1', margin: '0 2px' }}>•</span>}
                                {s.email && (
                                  <a
                                    href={`mailto:${s.email}`}
                                    onClick={e => e.stopPropagation()}
                                    style={{ color: '#64748B', textDecoration: 'none', fontSize: '11px' }}
                                  >
                                    {s.email}
                                  </a>
                                )}
                              </div>
                            )}
                            {(() => {
                              const guestList = getStudentGuestsDetails(s);
                              // Inga guest illathavangalukku ethuvume kaatta koodathu
                              if (!guestList || guestList.length === 0) {
                                return null;
                              }

                              const isExpanded = expandedGuestStudentId === s.id;

                              return (
                                <div style={{ marginTop: '5px' }}>
                                  {/* Dropdown Toggle Button */}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleGuestDropdown(s.id);
                                    }}
                                    title={isExpanded ? "Click to hide guest details" : "Click to view guest details"}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      fontSize: '11px',
                                      fontWeight: '700',
                                      color: isExpanded ? '#0369A1' : '#0284C7',
                                      background: isExpanded ? '#E0F2FE' : '#F0F9FF',
                                      border: `1px solid ${isExpanded ? '#38BDF8' : '#BAE6FD'}`,
                                      padding: '2.5px 8px',
                                      borderRadius: '6px',
                                      cursor: 'pointer',
                                      outline: 'none',
                                      transition: 'all 0.15s ease',
                                      boxShadow: isExpanded ? '0 1px 4px rgba(2, 132, 199, 0.15)' : 'none'
                                    }}
                                  >
                                    <span>👥</span>
                                    <span>{guestList.length} {guestList.length === 1 ? 'Guest' : 'Guests'}</span>
                                    <span style={{
                                      fontSize: '9px',
                                      transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                                      transition: 'transform 0.2s ease',
                                      display: 'inline-block',
                                      color: isExpanded ? '#0369A1' : '#0284C7'
                                    }}>
                                      ▼
                                    </span>
                                  </button>

                                  {/* Perfectly Aligned Straight-Line Grid (Shown on Dropdown) */}
                                  {isExpanded && (
                                    <div
                                      onClick={e => e.stopPropagation()}
                                      style={{
                                        marginTop: '6px',
                                        padding: '8px 12px',
                                        background: '#F8FAFC',
                                        border: '1px solid #E2E8F0',
                                        borderLeft: '3.5px solid #0284C7',
                                        borderRadius: '6px',
                                        display: 'inline-grid',
                                        gridTemplateColumns: isSchoolCoach
                                          ? 'max-content max-content max-content'
                                          : 'max-content max-content max-content max-content max-content',
                                        columnGap: '14px',
                                        rowGap: '6px',
                                        alignItems: 'center',
                                        maxWidth: '100%',
                                        overflowX: 'auto'
                                      }}
                                    >
                                      {guestList.map((g, gIdx) => {
                                        const gName = g.name || `Guest #${gIdx + 1}`;
                                        const gPhone = g.whatsapp_number || g.phone;
                                        const gAge = g.age || calculateAge(g.dob);

                                        return (
                                          <div key={gIdx} style={{ display: 'contents' }}>
                                            {/* Col 1: Fixed Badge */}
                                            <span style={{
                                              fontWeight: 700,
                                              color: '#0284C7',
                                              background: '#F0F9FF',
                                              border: '1px solid #BAE6FD',
                                              padding: '1px 6px',
                                              borderRadius: '4px',
                                              fontSize: '10.5px',
                                              whiteSpace: 'nowrap'
                                            }}>
                                              👥 Guest {gIdx + 1}:
                                            </span>

                                            {/* Col 2: Name */}
                                            <span style={{
                                              fontWeight: 700,
                                              color: '#0F172A',
                                              fontSize: '11.5px',
                                              whiteSpace: 'nowrap'
                                            }}>
                                              {gName}
                                            </span>

                                            {/* Col 3: Gender & Age & Level */}
                                            <div style={{
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '5px',
                                              fontSize: '11px',
                                              color: '#64748B',
                                              whiteSpace: 'nowrap'
                                            }}>
                                              {g.gender && <span>{g.gender}</span>}
                                              {gAge ? <span>• {gAge} yrs</span> : null}
                                              {(() => {
                                                const numGAge = gAge ? Number(gAge) : null;
                                                if (numGAge !== null && !isNaN(numGAge) && numGAge > 0 && numGAge < 16) {
                                                  return (
                                                    <span style={{
                                                      fontSize: '9.5px',
                                                      fontWeight: 800,
                                                      background: '#F5F3FF',
                                                      color: '#7C3AED',
                                                      border: '1px solid #DDD6FE',
                                                      padding: '1px 5px',
                                                      borderRadius: '3px'
                                                    }}>
                                                      🧒 Kids
                                                    </span>
                                                  );
                                                }
                                                return null;
                                              })()}
                                              {g.level && (
                                                <span style={{
                                                  fontSize: '9.5px',
                                                  fontWeight: 700,
                                                  background: '#ECFDF5',
                                                  color: '#065F46',
                                                  border: '1px solid #A7F3D0',
                                                  padding: '1px 5px',
                                                  borderRadius: '3px'
                                                }}>
                                                  {g.level}
                                                </span>
                                              )}
                                            </div>

                                            {/* Col 4: WhatsApp / Phone */}
                                            {!isSchoolCoach && (
                                              <div style={{ fontSize: '11px', whiteSpace: 'nowrap' }}>
                                                {gPhone ? (
                                                  <a
                                                    href={`https://wa.me/${String(gPhone).replace(/\D/g, '')}`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    onClick={e => e.stopPropagation()}
                                                    style={{
                                                      color: '#0D9488',
                                                      textDecoration: 'none',
                                                      fontWeight: 600,
                                                      display: 'inline-flex',
                                                      alignItems: 'center',
                                                      gap: '3px'
                                                    }}
                                                  >
                                                    📱 +91 {gPhone}
                                                  </a>
                                                ) : (
                                                  <span style={{ color: '#94A3B8' }}>-</span>
                                                )}
                                              </div>
                                            )}

                                            {/* Col 5: Email */}
                                            {!isSchoolCoach && (
                                              <div style={{ fontSize: '11px', whiteSpace: 'nowrap' }}>
                                                {g.email ? (
                                                  <a
                                                    href={`mailto:${g.email}`}
                                                    onClick={e => e.stopPropagation()}
                                                    style={{ color: '#64748B', textDecoration: 'none' }}
                                                  >
                                                    ✉️ {g.email}
                                                  </a>
                                                ) : null}
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      </td>
                      <td>
                        {(() => {
                          const { which_day, total_days, status, completed } = calculateCurrentCourseDay(s, targetEvaluationDate);
                          return (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                              {completed ? (
                                <>
                                  <span style={{ fontSize: '13px', fontWeight: 700, color: '#64748B', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                    Day {total_days} of {total_days}
                                    <span style={{ fontSize: '10px', background: '#F1F5F9', color: '#64748B', border: '1px solid #CBD5E1', padding: '1px 5px', borderRadius: '4px', fontWeight: 700 }}>
                                      Completed
                                    </span>
                                  </span>
                                  <span style={{ fontSize: '11px', color: '#94A3B8' }}>
                                    {s.course_duration || `${total_days} Days Course`} (Finished)
                                  </span>
                                </>
                              ) : status === 'upcoming' ? (
                                <>
                                  <span style={{ fontSize: '13px', fontWeight: 700, color: '#D97706', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                    Day 1 of {total_days}
                                    <span style={{ fontSize: '10px', background: '#FEF3C7', color: '#D97706', border: '1px solid #FDE68A', padding: '1px 5px', borderRadius: '4px', fontWeight: 700 }}>
                                      Upcoming
                                    </span>
                                  </span>
                                  <span style={{ fontSize: '11px', color: '#B45309' }}>
                                    Starts {s.start_date}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                    Day {which_day} of {total_days}
                                    <span style={{ fontSize: '10px', background: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0', padding: '1px 5px', borderRadius: '4px', fontWeight: 700 }}>
                                      Active
                                    </span>
                                  </span>
                                  <span style={{ fontSize: '11px', color: '#64748B' }}>
                                    {s.course_duration || `${total_days} Days Course`}
                                  </span>
                                </>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td
                        style={{ cursor: canEditStudentDatesAndTime ? 'pointer' : 'default' }}
                        onClick={(e) => {
                          if (canEditStudentDatesAndTime) {
                            e.stopPropagation();
                            const currentEnd = getStudentEndDate(s);
                            setEditingStudentDates({
                              id: s.id,
                              name: s.name,
                              course_duration: s.course_duration || '',
                              start_date: s.start_date || '',
                              end_date: s.end_date || currentEnd || '',
                              session_time: s.session_time || ''
                            });
                          }
                        }}
                        title={canEditStudentDatesAndTime ? "Click to edit Start & End dates" : undefined}
                      >
                        {(() => {
                          const calculatedEndDate = getStudentEndDate(s);
                          return (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap' }}>
                                  {s.start_date || '—'}
                                </span>
                                {canEditStudentDatesAndTime && (
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      fontSize: '10px',
                                      padding: '1px 6px',
                                      borderRadius: '4px',
                                      background: '#F1F5F9',
                                      color: '#475569',
                                      border: '1px solid #CBD5E1',
                                      fontWeight: 700,
                                      lineHeight: 1.2,
                                      cursor: 'pointer'
                                    }}
                                    title="Edit Dates"
                                  >
                                    Edit
                                  </span>
                                )}
                              </div>
                              {calculatedEndDate ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748B', whiteSpace: 'nowrap' }}>
                                    to {calculatedEndDate}
                                  </span>
                                </div>
                              ) : null}
                            </div>
                          );
                        })()}
                      </td>
                      <td
                        style={{ cursor: canEditStudentDatesAndTime ? 'pointer' : 'default' }}
                        onClick={(e) => {
                          if (canEditStudentDatesAndTime) {
                            e.stopPropagation();
                            setEditingStudentTime({
                              id: s.id,
                              name: s.name,
                              session_time: formatSlotDisplayTime(s.session_time) || s.session_time || ''
                            });
                          }
                        }}
                        title={canEditStudentDatesAndTime ? "Click to edit Expected Time" : undefined}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {s.session_time ? (
                            <span style={{
                              fontSize: '11.5px',
                              fontWeight: 700,
                              background: '#F0FDFA',
                              color: '#0F766E',
                              border: '1px solid #99F6E4',
                              borderRadius: '6px',
                              padding: '3px 8px',
                              whiteSpace: 'nowrap',
                              display: 'inline-flex',
                              alignItems: 'center'
                            }}>
                              {formatSlotDisplayTime(s.session_time)}
                            </span>
                          ) : (
                            <span style={{ fontSize: '11.5px', color: '#94A3B8', fontWeight: 500 }}>
                              —
                            </span>
                          )}
                          {canEditStudentDatesAndTime && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                fontSize: '10px',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                background: '#F1F5F9',
                                color: '#475569',
                                border: '1px solid #CBD5E1',
                                fontWeight: 700,
                                lineHeight: 1.2,
                                cursor: 'pointer'
                              }}
                              title="Edit Expected Time"
                            >
                              Edit
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        {!isViewAdmin && !s.has_password && (
                          <button
                            className="sm-invite-btn"
                            title="Generate & copy invite link"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              background: copiedInviteId === s.id ? 'rgba(16, 185, 129, 0.12)' : 'rgba(99, 102, 241, 0.08)',
                              color: copiedInviteId === s.id ? '#10B981' : '#6366F1',
                              borderColor: copiedInviteId === s.id ? 'rgba(16, 185, 129, 0.3)' : 'rgba(99, 102, 241, 0.25)',
                              transition: 'all 0.2s ease',
                              padding: '6px 12px',
                              borderRadius: '8px',
                              fontSize: '12px',
                              fontWeight: '700',
                              cursor: 'pointer'
                            }}
                            onClick={async (e) => {
                              e.stopPropagation();
                              try {
                                const invRes = await fetch(`${API}/api/students/${s.id}/generate-invite`, { method: 'POST' });
                                if (invRes.ok) {
                                  const invData = await invRes.json();
                                  const baseUrl = window.location.origin;
                                  const inviteUrl = `${baseUrl}/student-portal?token=${invData.token}`;

                                  // Auto-copy to clipboard
                                  if (navigator.clipboard) {
                                    await navigator.clipboard.writeText(inviteUrl);
                                  }

                                  // Show copied state on button
                                  setCopiedInviteId(s.id);
                                  setTimeout(() => setCopiedInviteId(null), 3000);

                                  // Open invite modal popup
                                  setInviteModalData({
                                    id: s.id,
                                    name: s.name,
                                    email: isSchoolCoach ? '' : s.email,
                                    phone: isSchoolCoach ? '' : s.whatsapp_number,
                                    link: inviteUrl
                                  });
                                }
                              } catch (err) {
                                console.error('Error generating invite:', err);
                              }
                            }}
                          >
                            {copiedInviteId === s.id ? (
                              <>
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                                <span>Copied!</span>
                              </>
                            ) : (
                              <>
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>
                                <span>Invite</span>
                              </>
                            )}
                          </button>
                        )}
                        {isViewAdmin && !s.has_password && (
                          <span style={{
                            fontSize: '11px',
                            color: '#64748B',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: '#F1F5F9',
                            border: '1px solid #CBD5E1',
                            padding: '3px 8px',
                            borderRadius: '6px'
                          }}>
                            Not Joined
                          </span>
                        )}
                        {s.has_password && (
                          <span style={{
                            fontSize: '11.5px',
                            color: '#059669',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: '#ECFDF5',
                            border: '1px solid #A7F3D0',
                            padding: '3px 9px',
                            borderRadius: '6px'
                          }}>
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                            Joined
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          {canDeleteStudent && (
                            <button
                              className="sm-action-btn"
                              title="Delete / Remove Student"
                              style={{ color: '#EF4444', borderColor: 'rgba(239, 68, 68, 0.25)', background: 'rgba(239, 68, 68, 0.06)' }}
                              onClick={e => { e.stopPropagation(); handleDeleteStudent(s.id, s.name, s.email); }}
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                            </button>
                          )}
                          <button className="sm-action-btn" title="View Profile" onClick={e => {
                            e.stopPropagation();
                            if (s && s.id && s.id !== 'undefined') {
                              navigate(`/students/${s.unique_code || s.id}`);
                            }
                          }}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Mobile-Friendly Card List (Zero Horizontal Scroll) */}
              <div className="sm-mobile-cards">
                {filtered.map((s) => {
                  const prog = calculateCurrentCourseDay(s, targetEvaluationDate);
                  const calculatedEndDate = getStudentEndDate(s);
                  const genderVal = s.gender || (s.division && /women|girl/i.test(s.division) ? 'Female' : 'Male');
                  const isFemale = genderVal && genderVal.toLowerCase() === 'female';
                  const ageVal = (s.age !== undefined && s.age !== null && s.age !== '') ? Number(s.age) : (s.dob ? Number(calculateAge(s.dob)) : null);
                  const normLvl = normalizeLevel(s.level);
                  const isNonSwimmer = s.swimming_ability?.toLowerCase() === 'non-swimmer';
                  const hasImg = s.image && !s.image.includes('unsplash.com') && !s.image.includes('1500648767791');

                  return (
                    <div
                      key={`mob-${s.id}`}
                      className="sm-mobile-card"
                      onClick={() => {
                        if (s && s.id && s.id !== 'undefined') navigate(`/students/${s.unique_code || s.id}`);
                      }}
                    >
                      {/* Top Row: Avatar + Name + Course Progress */}
                      <div className="sm-mc-top">
                        <div className="sm-mc-identity">
                          {hasImg ? (
                            <img src={s.image} alt={s.name} className="sm-mc-avatar" />
                          ) : (
                            <div className="sm-mc-avatar-fallback">
                              {s.name ? s.name.charAt(0).toUpperCase() : 'S'}
                            </div>
                          )}
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="sm-mc-name">{s.name}</div>
                            <div className="sm-mc-badges">
                              {genderVal && (
                                <span style={{
                                  fontSize: '10px', fontWeight: 700, padding: '1px 5px', borderRadius: '4px',
                                  color: isFemale ? '#DB2777' : '#0284C7',
                                  background: isFemale ? '#FDF2F8' : '#F0F9FF',
                                  border: `1px solid ${isFemale ? '#FBCFE8' : '#BAE6FD'}`
                                }}>
                                  {isFemale ? '♀ Female' : '♂ Male'}
                                </span>
                              )}
                              {ageVal !== null && !isNaN(ageVal) && ageVal > 0 && ageVal < 16 && (
                                <span style={{ fontSize: '10px', fontWeight: 800, padding: '1px 5px', borderRadius: '4px', color: '#7C3AED', background: '#F5F3FF', border: '1px solid #DDD6FE' }}>
                                  🧒 Kids
                                </span>
                              )}
                              <span style={{
                                fontSize: '10px', fontWeight: 700, padding: '1px 5px', borderRadius: '4px',
                                color: isNonSwimmer ? '#D97706' : '#0D9488',
                                background: isNonSwimmer ? '#FEF3C7' : '#ECFDF5',
                                border: `1px solid ${isNonSwimmer ? '#FDE68A' : '#A7F3D0'}`
                              }}>
                                {isNonSwimmer ? '🤿 Non-Swimmer' : '🏊 Swimmer'}
                              </span>
                              {normLvl && (
                                <span style={{ fontSize: '10px', fontWeight: 700, padding: '1px 5px', borderRadius: '4px', color: '#334155', background: '#F1F5F9', border: '1px solid #CBD5E1' }}>
                                  {normLvl}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="sm-mc-progress">
                          <span style={{
                            fontSize: '10px', fontWeight: 800, padding: '2px 6px', borderRadius: '5px', whiteSpace: 'nowrap',
                            background: prog.completed ? '#F1F5F9' : prog.status === 'upcoming' ? '#FEF3C7' : '#ECFDF5',
                            color: prog.completed ? '#64748B' : prog.status === 'upcoming' ? '#D97706' : '#059669',
                            border: `1px solid ${prog.completed ? '#CBD5E1' : prog.status === 'upcoming' ? '#FDE68A' : '#A7F3D0'}`
                          }}>
                            {prog.completed ? `Done (${prog.total_days}d)` : prog.status === 'upcoming' ? `Upcoming` : `Day ${prog.which_day}/${prog.total_days}`}
                          </span>
                          <span style={{ fontSize: '10px', color: '#64748B', fontWeight: 600 }}>
                            {s.course_duration || `${prog.total_days} Days`}
                          </span>
                        </div>
                      </div>

                      {/* Middle Row: Contact + Dates & Expected Time */}
                      <div className="sm-mc-meta">
                        {!isSchoolCoach && (s.whatsapp_number || s.email) && (
                          <div className="sm-mc-contact">
                            {s.whatsapp_number && (
                              <a href={`tel:${s.whatsapp_number}`} onClick={e => e.stopPropagation()} style={{ color: '#0D9488', fontWeight: 700, textDecoration: 'none', fontSize: '11.5px' }}>
                                📱 {s.whatsapp_number}
                              </a>
                            )}
                            {s.email && (
                              <span style={{ color: '#64748B', fontSize: '11px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                • {s.email}
                              </span>
                            )}
                          </div>
                        )}
                        <div className="sm-mc-schedule">
                          <span
                            onClick={(e) => {
                              if (!canEditStudentDatesAndTime) return;
                              e.stopPropagation();
                              setEditingStudentDates({
                                id: s.id, name: s.name, course_duration: s.course_duration || '',
                                start_date: s.start_date || '', end_date: s.end_date || calculatedEndDate || '',
                                session_time: s.session_time || ''
                              });
                            }}
                            style={{ fontSize: '11px', color: '#334155', fontWeight: 600, background: '#F8FAFC', border: '1px solid #E2E8F0', padding: '3px 7px', borderRadius: '6px' }}
                          >
                            📅 {s.start_date || '—'}{calculatedEndDate ? ` → ${calculatedEndDate}` : ''}
                            {canEditStudentDatesAndTime && <span style={{ color: '#0D9488', marginLeft: '4px', fontWeight: 800 }}>✎</span>}
                          </span>
                          <span
                            onClick={(e) => {
                              if (!canEditStudentDatesAndTime) return;
                              e.stopPropagation();
                              setEditingStudentTime({
                                id: s.id, name: s.name, session_time: formatSlotDisplayTime(s.session_time) || s.session_time || ''
                              });
                            }}
                            style={{ fontSize: '11px', color: '#0F766E', fontWeight: 700, background: '#F0FDFA', border: '1px solid #99F6E4', padding: '3px 7px', borderRadius: '6px' }}
                          >
                            ⏰ {s.session_time ? formatSlotDisplayTime(s.session_time) : 'No Time'}
                            {canEditStudentDatesAndTime && <span style={{ marginLeft: '4px', fontWeight: 800 }}>✎</span>}
                          </span>
                        </div>
                      </div>

                      {/* Bottom Row: Actions */}
                      <div className="sm-mc-actions">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (s && s.id && s.id !== 'undefined') navigate(`/students/${s.unique_code || s.id}`);
                          }}
                          style={{ flex: 1, height: '30px', borderRadius: '7px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
                        >
                          View Profile →
                        </button>
                        {!isViewAdmin && !s.has_password && (
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              try {
                                const invRes = await fetch(`${API}/api/students/${s.id}/generate-invite`, { method: 'POST' });
                                if (invRes.ok) {
                                  const invData = await invRes.json();
                                  const inviteUrl = `${window.location.origin}/student-portal?token=${invData.token}`;
                                  if (navigator.clipboard) await navigator.clipboard.writeText(inviteUrl);
                                  setCopiedInviteId(s.id);
                                  setTimeout(() => setCopiedInviteId(null), 3000);
                                  setInviteModalData({
                                    id: s.id, name: s.name,
                                    email: isSchoolCoach ? '' : s.email,
                                    phone: isSchoolCoach ? '' : s.whatsapp_number,
                                    link: inviteUrl
                                  });
                                }
                              } catch (err) { }
                            }}
                            style={{
                              height: '30px', padding: '0 10px', borderRadius: '7px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer',
                              background: copiedInviteId === s.id ? '#ECFDF5' : '#EEF2FF',
                              color: copiedInviteId === s.id ? '#059669' : '#4F46E5',
                              border: `1px solid ${copiedInviteId === s.id ? '#A7F3D0' : '#C7D2FE'}`
                            }}
                          >
                            {copiedInviteId === s.id ? '✓ Copied' : '🔗 Invite'}
                          </button>
                        )}
                        {s.has_password && (
                          <span style={{ height: '30px', display: 'inline-flex', alignItems: 'center', padding: '0 8px', borderRadius: '7px', fontSize: '11px', fontWeight: 700, background: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0' }}>
                            ✓ Joined
                          </span>
                        )}
                        {canDeleteStudent && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleDeleteStudent(s.id, s.name, s.email); }}
                            title="Delete Student"
                            style={{ width: '30px', height: '30px', borderRadius: '7px', border: '1px solid #FECACA', background: '#FEF2F2', color: '#EF4444', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
                          >
                            🗑️
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </main>

      {/* ── Edit Student Dates Modal (School Admin & Individual Coaches) ── */}
      {editingStudentDates && canEditStudentDatesAndTime && (
        <div className="sm-modal-overlay" onClick={() => setEditingStudentDates(null)}>
          <div className="sm-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '420px', padding: '24px', borderRadius: '18px', background: '#FFFFFF', boxShadow: '0 20px 40px rgba(0,0,0,0.15)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>🗓️ Edit Dates &amp; Slot</span>
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: '#64748B' }}>
                  Student: <strong style={{ color: '#0F172A' }}>{editingStudentDates.name || 'Select a student below'}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStudentDates(null)}
                style={{ background: 'none', border: 'none', fontSize: '20px', color: '#94A3B8', cursor: 'pointer', padding: '4px' }}
              >
                ✕
              </button>
            </div>

            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '10px 14px', marginBottom: '16px', fontSize: '12px', color: '#475569', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '16px' }}>🛡️</span>
              <span><strong>{isCoachFreelance ? 'Coach Access:' : 'School Admin Access:'}</strong> Modify start and end dates of training for this student.</span>
            </div>

            <form onSubmit={handleSaveStudentDates} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {editingStudentDates.fromHeader && (
                <div style={{ position: 'relative' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Select Student
                  </label>
                  <input
                    type="text"
                    value={showEditStudentList ? editStudentSearch : (editingStudentDates.name || '')}
                    placeholder="Type student name, email, or phone..."
                    onFocus={() => {
                      setEditStudentSearch('');
                      setShowEditStudentList(true);
                    }}
                    onChange={(e) => {
                      setEditStudentSearch(e.target.value);
                      setShowEditStudentList(true);
                    }}
                    onBlur={() => setTimeout(() => setShowEditStudentList(false), 150)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1.5px solid #CBD5E1', fontSize: '13.5px', background: '#FFFFFF', boxSizing: 'border-box' }}
                  />
                  {showEditStudentList && (
                    <div
                      style={{
                        position: 'absolute',
                        left: 0,
                        right: 0,
                        top: '100%',
                        marginTop: '4px',
                        maxHeight: '190px',
                        overflowY: 'auto',
                        background: '#FFFFFF',
                        border: '1px solid #CBD5E1',
                        borderRadius: '10px',
                        boxShadow: '0 10px 25px rgba(15, 23, 42, 0.14)',
                        zIndex: 50,
                      }}
                    >
                      {students
                        .filter((st) => {
                          const q = editStudentSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            String(st.name || '').toLowerCase().includes(q) ||
                            String(st.email || '').toLowerCase().includes(q) ||
                            String(st.phone || st.whatsapp_number || '').toLowerCase().includes(q)
                          );
                        })
                        .map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setEditingStudentDates({
                                id: st.id,
                                name: st.name,
                                course_duration: st.course_duration || '',
                                start_date: st.start_date || '',
                                end_date: st.end_date || getStudentEndDate(st) || '',
                                session_time: st.session_time || '',
                                fromHeader: true,
                              });
                              setEditStudentSearch(st.name || '');
                              setShowEditStudentList(false);
                            }}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '9px 12px',
                              border: 'none',
                              borderBottom: '1px solid #F1F5F9',
                              background: String(st.id) === String(editingStudentDates.id) ? '#F0FDFA' : '#FFFFFF',
                              cursor: 'pointer',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '8px',
                              fontSize: '13px',
                              color: '#0F172A',
                            }}
                          >
                            <span style={{ fontWeight: 700 }}>{st.name}</span>
                            <span style={{ fontSize: '11.5px', color: '#64748B' }}>{st.start_date || st.email || ''}</span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              )}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Start Date
                </label>
                <input
                  type="date"
                  value={editingStudentDates.start_date || ''}
                  onChange={(e) => {
                    const newStart = e.target.value;
                    const match = (editingStudentDates.course_duration || '').match(/^(\d+)/);
                    const days = match ? parseInt(match[1], 10) : (calculateDaysBetween(editingStudentDates.start_date, editingStudentDates.end_date) || 3);
                    const newEnd = newStart ? addDaysToDate(newStart, days) : editingStudentDates.end_date;
                    setEditingStudentDates(prev => ({
                      ...prev,
                      start_date: newStart,
                      end_date: newEnd
                    }));
                  }}
                  required
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1.5px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                    End Date
                  </label>
                  {editingStudentDates.start_date && editingStudentDates.end_date && (
                    <span style={{ fontSize: '11px', color: '#0D9488', fontWeight: 700 }}>
                      {calculateDaysBetween(editingStudentDates.start_date, editingStudentDates.end_date)} Days
                    </span>
                  )}
                </div>
                <input
                  type="date"
                  min={editingStudentDates.start_date || undefined}
                  value={editingStudentDates.end_date || ''}
                  onChange={(e) => {
                    const newEnd = e.target.value;
                    let dur = editingStudentDates.course_duration;
                    if (editingStudentDates.start_date && newEnd) {
                      const days = calculateDaysBetween(editingStudentDates.start_date, newEnd);
                      if (days) dur = `${days} ${days === 1 ? 'Day' : 'Days'} Course`;
                    }
                    setEditingStudentDates(prev => ({
                      ...prev,
                      end_date: newEnd,
                      course_duration: dur
                    }));
                  }}
                  required
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1.5px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Change Slot / Time
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {((configuredSlots && configuredSlots.length > 0) ? configuredSlots : ((modalSchoolSlots && modalSchoolSlots.length > 0) ? modalSchoolSlots : DEFAULT_SLOTS)).map((slot, sIdx) => {
                    const label = typeof slot === 'string' ? slot : formatSlotDisplayTime(slot);
                    const isActive = (editingStudentDates.session_time || '').trim().toLowerCase() === label.trim().toLowerCase();
                    return (
                      <button
                        key={slot.id ?? `${label}-${sIdx}`}
                        type="button"
                        onClick={() => setEditingStudentDates(prev => ({ ...prev, session_time: label }))}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '8px',
                          border: isActive ? '1.5px solid #0D9488' : '1px solid #CBD5E1',
                          background: isActive ? '#0D9488' : '#FFFFFF',
                          color: isActive ? '#FFFFFF' : '#334155',
                          fontSize: '12.5px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setEditingStudentDates(null)}
                  style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#F8FAFC', color: '#475569', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDates}
                  style={{ padding: '9px 18px', borderRadius: '8px', border: 'none', background: '#0D9488', color: '#FFFFFF', fontSize: '13px', fontWeight: 800, cursor: savingDates ? 'not-allowed' : 'pointer', opacity: savingDates ? 0.7 : 1 }}
                >
                  {savingDates ? 'Saving...' : '💾 Save Dates & Slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Edit Student Expected Time Modal (School Admin & Individual Coaches) ── */}
      {editingStudentTime && canEditStudentDatesAndTime && (
        <div className="sm-modal-overlay" onClick={() => setEditingStudentTime(null)}>
          <div className="sm-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '440px', padding: '24px', borderRadius: '18px', background: '#FFFFFF', boxShadow: '0 20px 40px rgba(0,0,0,0.15)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#0F172A', fontFamily: 'Outfit, sans-serif', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>⏰ Edit Expected Time</span>
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: '#64748B' }}>
                  Student: <strong style={{ color: '#0F172A' }}>{editingStudentTime.name}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStudentTime(null)}
                style={{ background: 'none', border: 'none', fontSize: '20px', color: '#94A3B8', cursor: 'pointer', padding: '4px' }}
              >
                ✕
              </button>
            </div>

            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '10px 14px', marginBottom: '16px', fontSize: '12px', color: '#475569', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '16px' }}>🛡️</span>
              <span><strong>{isCoachFreelance ? 'Coach Access:' : 'School Admin Access:'}</strong> Modify the expected session time slot for this student.</span>
            </div>

            <form onSubmit={handleSaveStudentTime} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '8px' }}>
                  Select Time Slot
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '4px' }}>
                  {(
                    (configuredSlots && configuredSlots.length > 0 ? configuredSlots : (modalSchoolSlots && modalSchoolSlots.length > 0 ? modalSchoolSlots : DEFAULT_SLOTS))
                      .filter(s => s.active !== false)
                  ).map((slot, sIdx) => {
                    const displaySlot = formatSlotDisplayTime(slot);
                    const isSelected = editingStudentTime.session_time === displaySlot;
                    return (
                      <button
                        key={slot.id || sIdx}
                        type="button"
                        onClick={() => setEditingStudentTime(prev => ({ ...prev, session_time: displaySlot }))}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '8px',
                          fontSize: '12.5px',
                          fontWeight: '600',
                          background: isSelected ? '#F0FDFA' : '#FFFFFF',
                          color: isSelected ? '#0F766E' : '#334155',
                          border: '1.5px solid',
                          borderColor: isSelected ? '#0D9488' : '#CBD5E1',
                          cursor: 'pointer',
                          transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          boxSizing: 'border-box'
                        }}
                      >
                        <span>{displaySlot}</span>
                        <span style={{
                          display: 'inline-block',
                          width: '12px',
                          textAlign: 'center',
                          color: '#0D9488',
                          fontWeight: 800,
                          visibility: isSelected ? 'visible' : 'hidden'
                        }}>
                          ✓
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setEditingStudentTime(prev => ({ ...prev, session_time: '' }))}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '8px',
                      fontSize: '12.5px',
                      fontWeight: '600',
                      background: !editingStudentTime.session_time ? '#F0FDFA' : '#FFFFFF',
                      color: !editingStudentTime.session_time ? '#0F766E' : '#64748B',
                      border: '1.5px solid',
                      borderColor: !editingStudentTime.session_time ? '#0D9488' : '#CBD5E1',
                      cursor: 'pointer',
                      transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      boxSizing: 'border-box'
                    }}
                  >
                    <span>— Clear Time</span>
                    <span style={{
                      display: 'inline-block',
                      width: '12px',
                      textAlign: 'center',
                      color: '#0D9488',
                      fontWeight: 800,
                      visibility: !editingStudentTime.session_time ? 'visible' : 'hidden'
                    }}>
                      ✓
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Custom Time / Range
                </label>
                <div
                  onClick={() => {
                    const el = document.getElementById('edit-student-clock-input');
                    if (el) {
                      try {
                        if (typeof el.showPicker === 'function') el.showPicker();
                        else el.focus();
                      } catch (e) {
                        el.focus();
                      }
                    }
                  }}
                  style={{
                    position: 'relative',
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    padding: '7px 12px',
                    borderRadius: '8px',
                    border: '1.5px solid',
                    borderColor: editingStudentTime.session_time ? '#0D9488' : '#CBD5E1',
                    background: editingStudentTime.session_time ? '#F0FDFA' : '#FFFFFF',
                    cursor: 'pointer',
                    boxSizing: 'border-box'
                  }}
                >
                  <span style={{ fontSize: '18px', marginRight: '8px', display: 'flex', alignItems: 'center' }} title="Click clock to choose time">
                    ⏰
                  </span>
                  <input
                    id="edit-student-clock-input"
                    type="time"
                    value={time12To24(editingStudentTime.session_time)}
                    onChange={(e) => {
                      if (e.target.value) {
                        setEditingStudentTime(prev => ({ ...prev, session_time: time24To12(e.target.value) }));
                      }
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      try {
                        if (typeof e.target.showPicker === 'function') e.target.showPicker();
                      } catch (err) { }
                    }}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      fontSize: '13.5px',
                      fontWeight: '700',
                      color: '#0F172A',
                      outline: 'none',
                      cursor: 'pointer',
                      fontFamily: 'Outfit, sans-serif'
                    }}
                  />
                  <span style={{ marginLeft: 'auto', fontSize: '12px', fontWeight: '700', color: editingStudentTime.session_time ? '#0D9488' : '#64748B' }}>
                    {editingStudentTime.session_time ? `Selected: ${editingStudentTime.session_time}` : 'Pick with Clock 🕒'}
                  </span>
                </div>
                <span style={{ display: 'block', marginTop: '4px', fontSize: '11px', color: '#94A3B8' }}>
                  Pick from standard slots above or enter any custom time slot.
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setEditingStudentTime(null)}
                  style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#F8FAFC', color: '#475569', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTime}
                  style={{ padding: '9px 18px', borderRadius: '8px', border: 'none', background: '#0D9488', color: '#FFFFFF', fontSize: '13px', fontWeight: 800, cursor: savingTime ? 'not-allowed' : 'pointer', opacity: savingTime ? 0.7 : 1 }}
                >
                  {savingTime ? 'Saving...' : '💾 Save Expected Time'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Add Students Modal & Review Summary ── */}
      {showModal && canAddStudent && (
        <div className="sm-modal-overlay" onClick={closeModal}>
          <div className="sm-modal sm-add-student-modal" onClick={e => e.stopPropagation()}>
            <div className="sm-modal-header">
              <div>
                <h3 className="sm-modal-title">
                  {addMode === 'summary' ? 'Student Successfully Added!' : 'Add Students'}
                </h3>
                <p className="sm-modal-sub font-13" style={{ color: '#64748B', margin: '4px 0 0 0' }}>
                  {addMode === 'summary'
                    ? 'Review onboarding details, quick actions, and schedule sessions.'
                    : 'Add individual students, bulk add, or import from a spreadsheet.'}
                </p>
              </div>
              <button className="sm-modal-close" onClick={closeModal}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>

            {/* Mode Selection Cards (Tabs) */}
            {addMode !== 'summary' && (
              <div className="sm-tab-cards-grid">
                <div
                  className={`sm-tab-card ${addMode === 'single' ? 'active' : ''}`}
                  onClick={() => setAddMode('single')}
                >
                  <div className="sm-tab-card-radio">{addMode === 'single' ? '●' : '○'}</div>
                  <div>
                    <div className="sm-tab-card-title">Add Single Student</div>
                    <div className="sm-tab-card-sub">Register one student with a guided form.</div>
                  </div>
                </div>

                <div
                  className={`sm-tab-card ${addMode === 'multiple' ? 'active' : ''}`}
                  onClick={() => setAddMode('multiple')}
                >
                  <div className="sm-tab-card-radio">{addMode === 'multiple' ? '●' : '○'}</div>
                  <div>
                    <div className="sm-tab-card-title">Add Multiple Students</div>
                    <div className="sm-tab-card-sub">Quick grid-entry for multiple registrations.</div>
                  </div>
                </div>

                <div
                  className={`sm-tab-card ${addMode === 'csv' ? 'active' : ''}`}
                  onClick={() => setAddMode('csv')}
                >
                  <div className="sm-tab-card-radio">{addMode === 'csv' ? '●' : '○'}</div>
                  <div>
                    <div className="sm-tab-card-title">Import CSV</div>
                    <div className="sm-tab-card-sub">Upload Excel or CSV spreadsheet rosters.</div>
                  </div>
                </div>
              </div>
            )}

            {/* ── MODE 1: SINGLE STUDENT FORM ── */}
            {addMode === 'single' && (
              <div className="sm-single-layout">
                <form onSubmit={handleAdd} className="sm-single-form">
                  <h4 className="sm-form-section-title">Student Profile Form</h4>
                  <div className="sm-grid-2">
                    <div className="sm-field">
                      <label>Full Name *</label>
                      <input type="text" placeholder="e.g. Chloe Kim" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
                    </div>
                    <div className="sm-field">
                      <label>Email Address *</label>
                      <input
                        type="email"
                        placeholder="chloe.kim@wavecoach.com"
                        value={form.email}
                        onChange={e => {
                          setForm({ ...form, email: e.target.value });
                          if (addEmailError) setAddEmailError('');
                        }}
                        onBlur={async () => {
                          const em = (form.email || '').trim().toLowerCase();
                          if (!em || !em.includes('@')) return;
                          try {
                            const r = await fetch(`${API}/api/public/check-email?email=${encodeURIComponent(em)}`);
                            if (r.ok) {
                              const d = await r.json();
                              if (d && d.available === false) {
                                setAddEmailError(d.message || 'This email already exists.');
                              }
                            }
                          } catch (_) { }
                        }}
                        required
                      />
                      {addEmailError && (
                        <div style={{ marginTop: '6px', fontSize: '12px', fontWeight: 600, color: '#DC2626' }}>
                          ⚠ {addEmailError}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="sm-grid-2">
                    <div className="sm-field">
                      <label>Phone Number</label>
                      <input type="text" placeholder="(555) 321-7654" value={form.whatsapp_number} onChange={e => setForm({ ...form, whatsapp_number: e.target.value })} />
                    </div>
                    <div className="sm-field">
                      <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>Date of Birth (DOB) *</span>
                        {form.dob && calculateAge(form.dob) !== '' && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#0D9488', fontWeight: '700', background: 'rgba(13,148,136,0.12)', padding: '2px 8px', borderRadius: '12px' }}>
                            <span>Age: {calculateAge(form.dob)} yrs</span>
                            {Number(calculateAge(form.dob)) > 0 && Number(calculateAge(form.dob)) < 16 && (
                              <span style={{ background: '#7C3AED', color: '#FFFFFF', padding: '1px 6px', borderRadius: '4px', fontSize: '9.5px', fontWeight: 800 }}>🧒 Kids</span>
                            )}
                          </span>
                        )}
                      </label>
                      <input
                        type="date"
                        value={form.dob || ''}
                        max={new Date().toISOString().split('T')[0]}
                        onChange={e => {
                          const val = e.target.value;
                          const cAge = calculateAge(val);
                          setForm({ ...form, dob: val, age: cAge || '' });
                        }}
                        required
                      />
                    </div>
                  </div>

                  <div className="sm-grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '12px' }}>
                    <div className="sm-field">
                      <label>Surf Level *</label>
                      <select value={form.level} onChange={e => setForm({ ...form, level: e.target.value })}>
                        <option value="Beginner">Beginner</option>
                        <option value="Advance Beginner">Advance Beginner</option>
                        <option value="Intermediate">Intermediate</option>
                        <option value="Advance Intermediate">Advance Intermediate</option>
                        <option value="Pro">Pro</option>
                      </select>
                    </div>
                    <div className="sm-field">
                      <label>Gender *</label>
                      <select value={form.gender || 'Male'} onChange={e => setForm({ ...form, gender: e.target.value })}>
                        <option value="Male">♂ Male</option>
                        <option value="Female">♀ Female</option>
                      </select>
                    </div>
                    <div className="sm-field">
                      <label>Swimming Ability *</label>
                      <select value={form.swimming_ability || 'Swimmer'} onChange={e => setForm({ ...form, swimming_ability: e.target.value })}>
                        <option value="Swimmer">🏊 Swimmer</option>
                        <option value="Non-Swimmer">🤿 Non-Swimmer</option>
                      </select>
                    </div>
                  </div>

                  <div className="sm-field">
                    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>Course Duration (Days) *</span>
                      <span style={{ fontSize: '11px', color: '#0D9488', fontWeight: '700', background: 'rgba(13,148,136,0.12)', padding: '2px 8px', borderRadius: '12px' }}>
                        {form.course_duration || '3 Days Course'}
                      </span>
                    </label>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                        <input
                          type="number"
                          min="1"
                          max="365"
                          placeholder="e.g. 3"
                          value={
                            (() => {
                              const match = (form.course_duration || '').match(/^(\d+)/);
                              return match ? match[1] : '';
                            })()
                          }
                          onChange={e => handleCourseDurationChange(e.target.value)}
                          required
                          style={{ width: '100%', paddingRight: '55px', fontSize: '13px', fontWeight: 600 }}
                        />
                        <span style={{ position: 'absolute', right: '12px', fontSize: '12px', fontWeight: 700, color: '#64748B', pointerEvents: 'none' }}>
                          Days
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        {[3, 5, 7, 10].map(d => {
                          const isActive = form.course_duration === `${d} Days Course`;
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => handleCourseDurationChange(String(d))}
                              style={{
                                padding: '8px 10px',
                                borderRadius: '8px',
                                border: isActive ? '1.5px solid #0D9488' : '1px solid #CBD5E1',
                                background: isActive ? '#0D9488' : '#F8FAFC',
                                color: isActive ? '#FFFFFF' : '#334155',
                                fontWeight: 700,
                                fontSize: '12px',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              {d}D
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>



                  <div className="sm-grid-2">
                    <div className="sm-field">
                      <label>Start Date *</label>
                      <input type="date" value={form.start_date} onChange={e => handleStartDateChange(e.target.value)} required />
                    </div>
                    <div className="sm-field">
                      <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>End Date *</span>
                        {form.start_date && form.end_date && (
                          <span style={{ fontSize: '11px', color: '#0D9488', fontWeight: '700', background: 'rgba(13,148,136,0.12)', padding: '2px 8px', borderRadius: '12px' }}>
                            {calculateDaysBetween(form.start_date, form.end_date)} Days
                          </span>
                        )}
                      </label>
                      <input type="date" min={form.start_date} value={form.end_date} onChange={e => handleEndDateChange(e.target.value)} required />
                    </div>
                  </div>

                  {/* Expected Session Time Slot Block */}
                  <div className="sm-field" style={{ marginTop: '10px', marginBottom: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <label style={{ fontSize: '12px', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', margin: 0 }}>
                        Expected Session Slot <span style={{ color: '#EF4444' }}>*</span>
                      </label>
                      <span style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        background: form.session_time ? '#F0FDFA' : '#FEF2F2',
                        color: form.session_time ? '#0F766E' : '#DC2626',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        border: form.session_time ? '1px solid #99F6E4' : '1px solid #FECACA'
                      }}>
                        {modalSlotsLoading
                          ? 'Loading slots...'
                          : form.session_time
                            ? `Selected: ${form.session_time}`
                            : 'Required *'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {(modalSchoolSlots && modalSchoolSlots.length > 0 ? modalSchoolSlots : DEFAULT_SLOTS).map((slot, sIdx) => {
                        const displaySlot = formatSlotDisplayTime(slot);
                        const isSelected = form.session_time === displaySlot || form.session_time === slot.time;
                        return (
                          <button
                            key={slot.id || sIdx}
                            type="button"
                            onClick={() => setForm(prev => ({ ...prev, session_time: displaySlot }))}
                            style={{
                              padding: '7px 14px',
                              borderRadius: '8px',
                              border: '1.5px solid',
                              borderColor: isSelected ? '#0D9488' : '#CBD5E1',
                              background: isSelected ? '#F0FDFA' : '#FFFFFF',
                              color: isSelected ? '#0F766E' : '#334155',
                              fontSize: '12.5px',
                              fontWeight: '600',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              boxSizing: 'border-box',
                              transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease'
                            }}
                          >
                            <span>{displaySlot}</span>
                            <span style={{
                              display: 'inline-block',
                              width: '12px',
                              textAlign: 'center',
                              color: '#0D9488',
                              fontWeight: 800,
                              visibility: isSelected ? 'visible' : 'hidden'
                            }}>
                              ✓
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div style={{ marginTop: '8px' }}>
                      <div
                        onClick={() => {
                          const el = document.getElementById('single-student-clock-input');
                          if (el) {
                            try {
                              if (typeof el.showPicker === 'function') el.showPicker();
                              else el.focus();
                            } catch (e) {
                              el.focus();
                            }
                          }
                        }}
                        style={{
                          position: 'relative',
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          padding: '7px 12px',
                          borderRadius: '8px',
                          border: '1.5px solid',
                          borderColor: form.session_time ? '#0D9488' : '#CBD5E1',
                          background: form.session_time ? '#F0FDFA' : '#FFFFFF',
                          cursor: 'pointer',
                          boxSizing: 'border-box',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <span style={{ fontSize: '18px', marginRight: '8px', display: 'flex', alignItems: 'center', cursor: 'pointer' }} title="Click clock to choose time">
                          ⏰
                        </span>
                        <input
                          id="single-student-clock-input"
                          type="time"
                          value={time12To24(form.session_time)}
                          onChange={(e) => {
                            if (e.target.value) {
                              setForm(prev => ({ ...prev, session_time: time24To12(e.target.value) }));
                            }
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            try {
                              if (typeof e.target.showPicker === 'function') e.target.showPicker();
                            } catch (err) { }
                          }}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            fontSize: '13px',
                            fontWeight: '700',
                            color: '#0F172A',
                            outline: 'none',
                            cursor: 'pointer',
                            fontFamily: 'Outfit, sans-serif'
                          }}
                        />
                        <span style={{ marginLeft: 'auto', fontSize: '12px', fontWeight: '700', color: form.session_time ? '#0D9488' : '#64748B' }}>
                          {form.session_time ? `Selected: ${form.session_time}` : 'Pick custom slot with Clock 🕒'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Accompanying Guests Section */}
                  <div style={{
                    marginTop: '6px',
                    padding: '14px 16px',
                    background: '#F0F9FF',
                    border: '1.5px solid #BAE6FD',
                    borderLeft: '4px solid #0284C7',
                    borderRadius: '10px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: form.guests && form.guests.length > 0 ? '12px' : 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 800, color: '#0369A1' }}>👥 Accompanying Guests</span>
                        {form.guests && form.guests.length > 0 && (
                          <span style={{ background: '#0284C7', color: '#fff', fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '12px' }}>
                            {form.guests.length} {form.guests.length === 1 ? 'Guest' : 'Guests'}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleAddSingleGuest}
                        style={{
                          background: '#FFFFFF',
                          color: '#0284C7',
                          border: '1.5px solid #38BDF8',
                          padding: '5px 12px',
                          borderRadius: '7px',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <span>👥</span>
                        <span>+ Add Guest</span>
                      </button>
                    </div>

                    {(!form.guests || form.guests.length === 0) && (
                      <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748B' }}>
                        Click <strong>+ Add Guest</strong> if this student has accompanying friends or family surfing along.
                      </p>
                    )}

                    {form.guests && form.guests.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
                        {form.guests.map((g, gIdx) => (
                          <div key={gIdx} style={{
                            background: '#FFFFFF',
                            border: '1px solid #E2E8F0',
                            borderRadius: '8px',
                            padding: '10px 12px',
                            display: 'grid',
                            gridTemplateColumns: '60px 1.3fr 1.05fr 0.85fr 1fr 1fr 30px',
                            gap: '8px',
                            alignItems: 'center'
                          }}>
                            <span style={{ fontSize: '11px', fontWeight: 700, color: '#0284C7', background: '#E0F2FE', padding: '4px 6px', borderRadius: '5px', textAlign: 'center' }}>
                              #{gIdx + 1}
                            </span>
                            <input
                              type="text"
                              placeholder="Guest Name *"
                              value={g.name || ''}
                              onChange={e => handleSingleGuestChange(gIdx, 'name', e.target.value)}
                              style={{ height: '36px', fontSize: '12.5px', padding: '0 8px', borderRadius: '6px', border: '1px solid #CBD5E1', outline: 'none' }}
                              required
                            />
                            <div>
                              <input
                                type="date"
                                value={g.dob || ''}
                                max={new Date().toISOString().split('T')[0]}
                                onChange={e => handleSingleGuestChange(gIdx, 'dob', e.target.value)}
                                style={{ height: '36px', fontSize: '12px', padding: '0 6px', borderRadius: '6px', border: '1px solid #CBD5E1', outline: 'none', width: '100%' }}
                              />
                              {g.dob && calculateAge(g.dob) !== '' && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10px', color: '#0D9488', fontWeight: 700 }}>
                                  <span>Age: {calculateAge(g.dob)} yrs</span>
                                  {Number(calculateAge(g.dob)) > 0 && Number(calculateAge(g.dob)) < 16 && (
                                    <span style={{ background: '#F5F3FF', color: '#7C3AED', border: '1px solid #DDD6FE', padding: '0 4px', borderRadius: '3px', fontSize: '9px', fontWeight: 800 }}>🧒 Kids</span>
                                  )}
                                </span>
                              )}
                            </div>
                            <select
                              value={g.gender || 'Male'}
                              onChange={e => handleSingleGuestChange(gIdx, 'gender', e.target.value)}
                              style={{ height: '36px', fontSize: '12px', padding: '0 6px', borderRadius: '6px', border: '1px solid #CBD5E1', outline: 'none' }}
                            >
                              <option value="Male">Male</option>
                              <option value="Female">Female</option>
                              <option value="Other">Other</option>
                            </select>
                            <select
                              value={g.swimming_ability || 'Swimmer'}
                              onChange={e => handleSingleGuestChange(gIdx, 'swimming_ability', e.target.value)}
                              style={{ height: '36px', fontSize: '12px', padding: '0 6px', borderRadius: '6px', border: '1px solid #CBD5E1', outline: 'none' }}
                            >
                              <option value="Swimmer">🏊 Swimmer</option>
                              <option value="Non-Swimmer">🤿 Non-Swimmer</option>
                            </select>
                            <select
                              value={g.level || 'Beginner'}
                              onChange={e => handleSingleGuestChange(gIdx, 'level', e.target.value)}
                              style={{ height: '36px', fontSize: '12px', padding: '0 6px', borderRadius: '6px', border: '1px solid #CBD5E1', outline: 'none' }}
                            >
                              <option value="Beginner">Beginner</option>
                              <option value="Advance Beginner">Advance Beginner</option>
                              <option value="Intermediate">Intermediate</option>
                              <option value="Advance Intermediate">Advance Intermediate</option>
                              <option value="Pro">Pro</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => handleDeleteSingleGuest(gIdx)}
                              style={{
                                width: '28px',
                                height: '28px',
                                border: '1px solid #FECACA',
                                background: '#FEF2F2',
                                color: '#EF4444',
                                borderRadius: '6px',
                                cursor: 'pointer',
                                fontWeight: 700,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="sm-form-actions-row">
                    <button type="submit" className="sm-btn-primary" disabled={saving}>
                      {saving ? <span className="sm-btn-spinner" /> : '👤+ Add Student'}
                    </button>
                  </div>
                </form>

                {/* Right Side Box: Requirements */}
                <div className="sm-requirements-box">
                  <h4 className="sm-req-title">Surf School Requirements</h4>
                  <div className="sm-req-list">
                    <div className="sm-req-item">
                      <span className="sm-req-check">✓</span>
                      <span>All students must have filled emergency waivers before session scheduling.</span>
                    </div>
                    <div className="sm-req-item">
                      <span className="sm-req-check">✓</span>
                      <span>Instructors are auto-notified via SMS once assigned to a student.</span>
                    </div>
                    <div className="sm-req-item sm-req-warn">
                      <span className="sm-req-warn-icon">⚠️</span>
                      <span>Pipeline & Sunset spots require minimum Advanced surf level certification.</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── MODE 2: MULTIPLE STUDENTS GRID ── */}
            {addMode === 'multiple' && (
              <div className="sm-bulk-grid-layout">
                <div className="sm-bulk-table-wrap">
                  <table className="sm-bulk-table">
                    <thead>
                      <tr>
                        <th style={{ minWidth: '190px' }}>Full Name *</th>
                        <th style={{ minWidth: '220px' }}>Email Address *</th>
                        <th style={{ minWidth: '150px' }}>Phone Number</th>
                        <th style={{ minWidth: '165px' }}>Date of Birth *</th>
                        <th style={{ minWidth: '155px' }}>Swimming Ability *</th>
                        <th style={{ minWidth: '155px' }}>Surf Level *</th>
                        <th style={{ minWidth: '135px' }}>Course Days *</th>
                        <th style={{ minWidth: '155px' }}>Start Date</th>
                        <th style={{ minWidth: '155px' }}>End Date</th>
                        <th style={{ minWidth: '185px' }}>Expected Time *</th>
                        <th style={{ width: '130px', textAlign: 'center' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bulkRows.map((row, rIdx) => (
                        <React.Fragment key={rIdx}>
                          <tr style={{ background: '#FFFFFF' }}>
                            <td>
                              <input
                                type="text"
                                placeholder="e.g. Connor Coffin"
                                value={row.name}
                                onChange={e => handleBulkChange(rIdx, 'name', e.target.value)}
                                style={{ minWidth: '180px' }}
                              />
                            </td>
                            <td>
                              <input
                                type="email"
                                placeholder="email@address.com"
                                value={row.email}
                                onChange={e => handleBulkChange(rIdx, 'email', e.target.value)}
                                style={{ minWidth: '210px' }}
                              />
                            </td>
                            <td>
                              <input
                                type="text"
                                placeholder="(555) 000-0000"
                                value={row.phone}
                                onChange={e => handleBulkChange(rIdx, 'phone', e.target.value)}
                                style={{ minWidth: '140px' }}
                              />
                            </td>
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <input
                                  type="date"
                                  value={row.dob || ''}
                                  max={new Date().toISOString().split('T')[0]}
                                  onChange={e => handleBulkChange(rIdx, 'dob', e.target.value)}
                                  style={{ minWidth: '150px', padding: '6px 10px', fontSize: '13px' }}
                                  required
                                />
                                {row.dob && calculateAge(row.dob) && (
                                  <span style={{ fontSize: '11px', color: '#0D9488', fontWeight: 700, paddingLeft: '4px' }}>
                                    Age: {calculateAge(row.dob)} yrs
                                  </span>
                                )}
                              </div>
                            </td>
                            <td>
                              <select
                                value={row.swimming_ability || 'Swimmer'}
                                onChange={e => handleBulkChange(rIdx, 'swimming_ability', e.target.value)}
                                style={{ minWidth: '145px' }}
                              >
                                <option value="Swimmer">🏊 Swimmer</option>
                                <option value="Non-Swimmer">🤿 Non-Swimmer</option>
                              </select>
                            </td>
                            <td>
                              <select
                                value={row.level}
                                onChange={e => handleBulkChange(rIdx, 'level', e.target.value)}
                                style={{ minWidth: '170px' }}
                              >
                                <option value="Beginner">Beginner</option>
                                <option value="Advance Beginner">Advance Beginner</option>
                                <option value="Intermediate">Intermediate</option>
                                <option value="Advance Intermediate">Advance Intermediate</option>
                                <option value="Pro">Pro</option>
                              </select>
                            </td>
                            <td>
                              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <input
                                  type="number"
                                  min="1"
                                  max="365"
                                  placeholder="e.g. 3"
                                  value={row.days !== undefined && row.days !== null ? row.days : ''}
                                  onChange={e => handleBulkChange(rIdx, 'days', e.target.value)}
                                  style={{
                                    minWidth: '115px',
                                    paddingRight: '45px',
                                    fontWeight: '700',
                                    color: '#0F172A',
                                    fontSize: '13px'
                                  }}
                                  required
                                />
                                <span style={{
                                  position: 'absolute',
                                  right: '10px',
                                  fontSize: '11px',
                                  fontWeight: '700',
                                  color: '#64748B',
                                  pointerEvents: 'none'
                                }}>
                                  Days
                                </span>
                              </div>
                            </td>
                            <td>
                              <input
                                type="date"
                                value={row.start_date}
                                onChange={e => handleBulkChange(rIdx, 'start_date', e.target.value)}
                                style={{ minWidth: '145px' }}
                              />
                            </td>
                            <td>
                              <input
                                type="date"
                                min={row.start_date || undefined}
                                value={row.end_date}
                                onChange={e => handleBulkChange(rIdx, 'end_date', e.target.value)}
                                style={{ minWidth: '145px' }}
                              />
                            </td>
                            <td>
                              <select
                                value={row.session_time || ((modalSchoolSlots && modalSchoolSlots.length > 0) ? formatSlotDisplayTime(modalSchoolSlots[0]) : '06:30 AM')}
                                onChange={e => handleBulkChange(rIdx, 'session_time', e.target.value)}
                                style={{
                                  minWidth: '175px',
                                  padding: '7px 10px',
                                  borderRadius: '8px',
                                  border: '1.5px solid #CBD5E1',
                                  background: '#FFFFFF',
                                  fontSize: '12.5px',
                                  fontWeight: 600,
                                  color: '#0F172A'
                                }}
                              >
                                {(modalSchoolSlots && modalSchoolSlots.length > 0 ? modalSchoolSlots : DEFAULT_SLOTS).map((slot, sIdx) => {
                                  const displaySlot = formatSlotDisplayTime(slot);
                                  return (
                                    <option key={slot.id || sIdx} value={displaySlot}>
                                      {displaySlot}
                                    </option>
                                  );
                                })}
                              </select>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => handleAddGuest(rIdx)}
                                  title="Add Guest for this student"
                                  style={{
                                    background: '#F0F9FF',
                                    border: '1px solid #BAE6FD',
                                    color: '#0284C7',
                                    borderRadius: '8px',
                                    padding: '6px 8px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    fontSize: '11px',
                                    fontWeight: '700',
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease',
                                    whiteSpace: 'nowrap'
                                  }}
                                >
                                  <span>👥</span>
                                  <span>+ Guest</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRow(rIdx)}
                                  title="Delete this row"
                                  style={{
                                    background: '#FEF2F2',
                                    border: '1px solid #FECACA',
                                    color: '#EF4444',
                                    borderRadius: '8px',
                                    width: '32px',
                                    height: '32px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s'
                                  }}
                                >
                                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="3 6 5 6 21 6" />
                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                  </svg>
                                </button>
                              </div>
                            </td>
                          </tr>

                          {/* ── Sub-row directly beneath this student: + Add Guest and Guest Details ── */}
                          {/* Only show when student has guests, OR when student name/email is entered */}
                          {(!row.guests || row.guests.length === 0) ? (
                            ((row.name && row.name.trim()) || (row.email && row.email.trim())) ? (
                              <tr key={`guest-bar-${rIdx}`} style={{ background: '#F8FAFC' }}>
                                <td colSpan={11} style={{ padding: '8px 16px 14px 20px', borderBottom: '2px solid #E2E8F0' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    <button
                                      type="button"
                                      onClick={() => handleAddGuest(rIdx)}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        fontSize: '12px',
                                        fontWeight: '700',
                                        color: '#0284C7',
                                        background: '#FFFFFF',
                                        border: '1.5px dashed #38BDF8',
                                        padding: '6px 14px',
                                        borderRadius: '8px',
                                        cursor: 'pointer',
                                        transition: 'all 0.15s ease',
                                        boxShadow: '0 1px 3px rgba(2, 132, 199, 0.08)'
                                      }}
                                      onMouseEnter={e => { e.currentTarget.style.background = '#E0F2FE'; e.currentTarget.style.borderColor = '#0284C7'; }}
                                      onMouseLeave={e => { e.currentTarget.style.background = '#FFFFFF'; e.currentTarget.style.borderColor = '#38BDF8'; }}
                                    >
                                      <span>👥</span>
                                      <span>+ Add Guest for <strong>{row.name || row.email}</strong></span>
                                    </button>
                                    <span style={{ fontSize: '12px', color: '#64748B' }}>
                                      Click <strong>+ Add Guest</strong> to add accompanying friends or family surfing with <strong>{row.name || row.email}</strong>.
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            ) : null
                          ) : (
                            <tr key={`guest-panel-${rIdx}`} style={{ background: '#F8FAFC' }}>
                              <td colSpan={11} style={{ padding: '10px 14px 18px 18px', borderBottom: '2px solid #CBD5E1' }}>
                                <div style={{
                                  background: '#FFFFFF',
                                  border: '1.5px solid #BAE6FD',
                                  borderLeft: '4px solid #0284C7',
                                  borderRadius: '10px',
                                  padding: '14px 18px',
                                  boxShadow: '0 2px 8px rgba(2, 132, 199, 0.08)'
                                }}>
                                  {/* Top header bar */}
                                  <div style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    marginBottom: '12px',
                                    paddingBottom: '8px',
                                    borderBottom: '1px solid #F1F5F9'
                                  }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                      <span style={{ fontSize: '13px', fontWeight: 800, color: '#0369A1' }}>
                                        👥 Accompanying Guests for {row.name ? row.name : `Student #${rIdx + 1}`}
                                      </span>
                                      <span style={{
                                        background: '#E0F2FE',
                                        color: '#0284C7',
                                        border: '1px solid #BAE6FD',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        padding: '2px 8px',
                                        borderRadius: '12px'
                                      }}>
                                        {row.guests.length} {row.guests.length === 1 ? 'Guest' : 'Guests'}
                                      </span>
                                      <span style={{ fontSize: '11.5px', color: '#64748B' }}>
                                        (Shares {row.days ? `${row.days} Days` : '3 Days'} Course & booking dates with {row.name || 'Student'})
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleAddGuest(rIdx)}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        fontSize: '12px',
                                        fontWeight: 700,
                                        color: '#0284C7',
                                        background: '#F0F9FF',
                                        border: '1.5px solid #38BDF8',
                                        padding: '5px 12px',
                                        borderRadius: '7px',
                                        cursor: 'pointer',
                                        transition: 'all 0.15s ease'
                                      }}
                                      onMouseEnter={e => { e.currentTarget.style.background = '#E0F2FE'; }}
                                      onMouseLeave={e => { e.currentTarget.style.background = '#F0F9FF'; }}
                                    >
                                      <span>👥</span>
                                      <span>+ Add Guest</span>
                                    </button>
                                  </div>

                                  {/* Guest Table Column Headers */}
                                  <div style={{
                                    display: 'grid',
                                    gridTemplateColumns: '90px 220px 170px 170px 170px 160px 44px',
                                    gap: '10px',
                                    padding: '0 8px 6px 8px',
                                    fontSize: '10.5px',
                                    fontWeight: 700,
                                    color: '#64748B',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.04em'
                                  }}>
                                    <span>Guest #</span>
                                    <span>Full Name *</span>
                                    <span>Date of Birth *</span>
                                    <span>Swimming Ability *</span>
                                    <span>Surf Level *</span>
                                    <span>Phone / WhatsApp</span>
                                    <span style={{ textAlign: 'center' }}>Action</span>
                                  </div>

                                  {/* Guest Input Rows */}
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    {row.guests.map((guest, gIdx) => (
                                      <div
                                        key={gIdx}
                                        style={{
                                          display: 'grid',
                                          gridTemplateColumns: '90px 220px 170px 170px 170px 160px 44px',
                                          gap: '10px',
                                          alignItems: 'center',
                                          background: '#F8FAFC',
                                          border: '1px solid #E2E8F0',
                                          borderRadius: '8px',
                                          padding: '8px 10px'
                                        }}
                                      >
                                        <span style={{
                                          fontWeight: 700,
                                          fontSize: '11px',
                                          color: '#0284C7',
                                          background: '#E0F2FE',
                                          border: '1px solid #BAE6FD',
                                          padding: '6px 8px',
                                          borderRadius: '6px',
                                          textAlign: 'center',
                                          whiteSpace: 'nowrap'
                                        }}>
                                          Guest #{gIdx + 1}
                                        </span>

                                        <input
                                          type="text"
                                          placeholder="Guest Full Name *"
                                          value={guest.name || ''}
                                          onChange={e => handleGuestChange(rIdx, gIdx, 'name', e.target.value)}
                                          style={{
                                            width: '100%',
                                            height: '38px',
                                            padding: '0 10px',
                                            fontSize: '12.5px',
                                            fontWeight: 500,
                                            borderRadius: '6px',
                                            border: '1.5px solid #CBD5E1',
                                            background: '#FFFFFF',
                                            boxSizing: 'border-box'
                                          }}
                                          required
                                        />

                                        <div>
                                          <input
                                            type="date"
                                            value={guest.dob || ''}
                                            max={new Date().toISOString().split('T')[0]}
                                            onChange={e => handleGuestChange(rIdx, gIdx, 'dob', e.target.value)}
                                            style={{
                                              width: '100%',
                                              height: '38px',
                                              padding: '0 8px',
                                              fontSize: '12px',
                                              borderRadius: '6px',
                                              border: '1.5px solid #CBD5E1',
                                              background: '#FFFFFF',
                                              boxSizing: 'border-box'
                                            }}
                                          />
                                          {guest.dob && calculateAge(guest.dob) && (
                                            <span style={{ fontSize: '10.5px', color: '#0D9488', fontWeight: 700, paddingLeft: '4px' }}>
                                              Age: {calculateAge(guest.dob)} yrs
                                            </span>
                                          )}
                                        </div>

                                        <select
                                          value={guest.swimming_ability || 'Swimmer'}
                                          onChange={e => handleGuestChange(rIdx, gIdx, 'swimming_ability', e.target.value)}
                                          style={{
                                            width: '100%',
                                            height: '38px',
                                            padding: '0 8px',
                                            fontSize: '12px',
                                            borderRadius: '6px',
                                            border: '1.5px solid #CBD5E1',
                                            background: '#FFFFFF',
                                            boxSizing: 'border-box'
                                          }}
                                        >
                                          <option value="Swimmer">🏊 Swimmer</option>
                                          <option value="Non-Swimmer">🤿 Non-Swimmer</option>
                                        </select>

                                        <select
                                          value={guest.level || 'Beginner'}
                                          onChange={e => handleGuestChange(rIdx, gIdx, 'level', e.target.value)}
                                          style={{
                                            width: '100%',
                                            height: '38px',
                                            padding: '0 8px',
                                            fontSize: '12px',
                                            borderRadius: '6px',
                                            border: '1.5px solid #CBD5E1',
                                            background: '#FFFFFF',
                                            boxSizing: 'border-box'
                                          }}
                                        >
                                          <option value="Beginner">Beginner</option>
                                          <option value="Advance Beginner">Advance Beginner</option>
                                          <option value="Intermediate">Intermediate</option>
                                          <option value="Advance Intermediate">Advance Intermediate</option>
                                          <option value="Pro">Pro</option>
                                        </select>

                                        <input
                                          type="text"
                                          placeholder="(555) 000-0000"
                                          value={guest.phone || ''}
                                          onChange={e => handleGuestChange(rIdx, gIdx, 'phone', e.target.value)}
                                          style={{
                                            width: '100%',
                                            height: '38px',
                                            padding: '0 10px',
                                            fontSize: '12px',
                                            borderRadius: '6px',
                                            border: '1.5px solid #CBD5E1',
                                            background: '#FFFFFF',
                                            boxSizing: 'border-box'
                                          }}
                                        />

                                        <div style={{ textAlign: 'center' }}>
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteGuest(rIdx, gIdx)}
                                            title="Remove this guest"
                                            style={{
                                              width: '32px',
                                              height: '32px',
                                              borderRadius: '6px',
                                              border: '1px solid #FECACA',
                                              background: '#FEF2F2',
                                              color: '#EF4444',
                                              cursor: 'pointer',
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              fontSize: '14px',
                                              fontWeight: '700',
                                              transition: 'all 0.15s ease'
                                            }}
                                          >
                                            ✕
                                          </button>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="sm-bulk-actions-bar">
                  <button type="button" className="sm-btn-secondary" onClick={handleAddRow}>
                    + Add Row
                  </button>
                  <button type="button" className="sm-btn-primary" disabled={saving} onClick={handleBulkSubmit}>
                    {saving ? <span className="sm-btn-spinner" /> : '+ Add All Guests / Students'}
                  </button>
                </div>

                <div className="sm-bulk-tips-box">
                  <h4 className="sm-req-title">Bulk Entry Tips</h4>
                  <div className="sm-tips-grid">
                    <div className="sm-req-item"><span className="sm-req-check">✓</span><span>Tab between cells to move across columns quickly.</span></div>
                    <div className="sm-req-item"><span className="sm-req-check">✓</span><span>Paste data directly from a spreadsheet to auto-fill rows.</span></div>
                    <div className="sm-req-item"><span className="sm-req-check">✓</span><span>Surf Level options: Beginner, Intermediate, Advanced, Master.</span></div>
                    <div className="sm-req-item"><span className="sm-req-check">✓</span><span>Start Date and End Date define the guest booking session period.</span></div>
                  </div>
                </div>
              </div>
            )}

            {/* ── MODE 3: IMPORT CSV ── */}
            {addMode === 'csv' && (
              <div className="sm-csv-layout">
                <div className="sm-csv-left">
                  {/* Dropzone */}
                  <div
                    className={`sm-dropzone ${dragActive ? 'active' : ''}`}
                    onDragOver={e => { e.preventDefault(); setDragActive(true); }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={e => {
                      e.preventDefault();
                      setDragActive(false);
                      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                        handleCSVUpload(e.dataTransfer.files[0]);
                      }
                    }}
                  >
                    <div className="sm-dropzone-icon">☁️</div>
                    <div className="sm-dropzone-title">Drag & drop your CSV file here</div>
                    <div className="sm-dropzone-sub">or</div>
                    <label className="sm-btn-secondary sm-browse-btn">
                      Browse Files
                      <input
                        type="file"
                        accept=".csv,.xlsx"
                        style={{ display: 'none' }}
                        onChange={e => e.target.files && handleCSVUpload(e.target.files[0])}
                      />
                    </label>
                    {csvFileName && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                        <span className="sm-csv-filename">Uploaded: {csvFileName}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setCsvFileName('');
                            setBulkRows([{ name: '', email: '', phone: '', dob: '', age: '', level: 'Beginner', swimming_ability: 'Swimmer', days: 3, course_duration: '3 Days Course', start_date: '', end_date: '', instructor_id: '' }]);
                          }}
                          style={{
                            background: 'none', border: 'none', color: '#EF4444',
                            fontSize: '12px', cursor: 'pointer', textDecoration: 'underline'
                          }}
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {/* If CSV has been parsed, display preview card with Import button right here! */}
                  {bulkRows.some(r => r.name && r.email) && (
                    <div className="sm-csv-preview-card" style={{
                      background: '#FFFFFF',
                      border: '1.5px solid #0D9488',
                      borderRadius: '14px',
                      padding: '18px 20px',
                      boxShadow: '0 4px 16px rgba(13,148,136,0.08)'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
                        <div>
                          <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span>✅</span>
                            <span>Ready to Import: {bulkRows.filter(r => r.name && r.email).length} Students</span>
                          </h4>
                          <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#64748B' }}>
                            File: <strong>{csvFileName || 'CSV Upload'}</strong> — duplicates are automatically updated without redundant rows.
                          </p>
                        </div>
                        <div style={{ display: 'flex', gap: '10px' }}>
                          <button
                            type="button"
                            onClick={() => setAddMode('multiple')}
                            className="sm-btn-secondary"
                            style={{ fontSize: '12px', padding: '8px 14px' }}
                          >
                            ✏️ Edit in Grid
                          </button>
                          <button
                            type="button"
                            onClick={handleBulkSubmit}
                            disabled={saving}
                            className="sm-btn-primary"
                            style={{
                              fontSize: '13px',
                              padding: '8px 20px',
                              background: 'linear-gradient(135deg, #0D9488 0%, #059669 100%)',
                              color: '#FFFFFF',
                              fontWeight: 700,
                              borderRadius: '10px',
                              cursor: saving ? 'not-allowed' : 'pointer',
                              boxShadow: '0 2px 10px rgba(13,148,136,0.3)'
                            }}
                          >
                            {saving ? '⏳ Importing & Sending Emails...' : `🚀 Import ${bulkRows.filter(r => r.name && r.email).length} Students Now`}
                          </button>
                        </div>
                      </div>

                      {/* Preview mini table */}
                      <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid #E2E8F0', borderRadius: '8px' }}>
                        <table className="sm-csv-table" style={{ margin: 0 }}>
                          <thead>
                            <tr>
                              <th>Name</th>
                              <th>Email</th>
                              <th>Phone</th>
                              <th>DOB / Level</th>
                              <th>Swimming</th>
                              <th>Start / End Date</th>
                              <th>Expected Time</th>
                            </tr>
                          </thead>
                          <tbody>
                            {bulkRows.filter(r => r.name && r.email).map((row, idx) => (
                              <tr key={idx}>
                                <td><strong>{row.name}</strong></td>
                                <td>{row.email}</td>
                                <td>{row.phone || '—'}</td>
                                <td>
                                  {row.dob ? (
                                    <span>
                                      {row.dob}
                                      {calculateAge(row.dob) && (
                                        <span style={{ color: '#0D9488', fontWeight: 600 }}> ({calculateAge(row.dob)} yrs)</span>
                                      )}
                                    </span>
                                  ) : (
                                    row.age ? `${row.age} yrs` : '—'
                                  )} • <span className="sm-badge-opt">{row.level}</span>
                                </td>
                                <td>
                                  {row.swimming_ability?.toLowerCase() === 'non-swimmer' ? (
                                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#D97706', background: '#FEF3C7', padding: '2px 6px', borderRadius: '4px' }}>
                                      🤿 Non-Swimmer
                                    </span>
                                  ) : (
                                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#0D9488', background: '#ECFDF5', padding: '2px 6px', borderRadius: '4px' }}>
                                      🏊 Swimmer
                                    </span>
                                  )}
                                </td>
                                <td>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                    <span style={{ fontSize: '12px', fontWeight: 600, color: '#0F172A' }}>
                                      {row.start_date || '—'}
                                    </span>
                                    {row.end_date && (
                                      <span style={{ fontSize: '11px', color: '#64748B' }}>
                                        to {row.end_date}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td>
                                  <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#0F766E', background: '#F0FDFA', border: '1px solid #99F6E4', padding: '3px 8px', borderRadius: '6px', whiteSpace: 'nowrap' }}>
                                    {row.session_time || '06:30 AM - 08:30 AM'}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* CSV Format Table */}
                  <div className="sm-csv-format-wrap">
                    <h4 className="sm-form-section-title">CSV Format Requirements</h4>
                    <table className="sm-csv-table">
                      <thead>
                        <tr>
                          <th>Column Header</th>
                          <th>Requirement</th>
                          <th>Accepted Formats / Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td><strong>Full Name</strong></td>
                          <td><span className="sm-badge-req">Required</span></td>
                          <td>First & last name (e.g., Liam Torres)</td>
                        </tr>
                        <tr>
                          <td><strong>Email Address</strong></td>
                          <td><span className="sm-badge-req">Required</span></td>
                          <td>Must be unique, verified email format</td>
                        </tr>
                        <tr>
                          <td><strong>Phone Number</strong></td>
                          <td><span className="sm-badge-req">Required</span></td>
                          <td>Standard formats accepted</td>
                        </tr>
                        <tr>
                          <td><strong>Date of Birth (DOB)</strong></td>
                          <td><span className="sm-badge-req">Required</span></td>
                          <td>Date of Birth in YYYY-MM-DD (e.g., 1998-05-22) or DD-MM-YYYY format</td>
                        </tr>
                        <tr>
                          <td><strong>Swimming Ability</strong></td>
                          <td><span className="sm-badge-opt">Optional</span></td>
                          <td>Swimmer or Non-Swimmer (defaults to Swimmer)</td>
                        </tr>
                        <tr>
                          <td><strong>Surf Level</strong></td>
                          <td><span className="sm-badge-opt">Optional</span></td>
                          <td>Must match: Beginner, Intermediate, or Advanced</td>
                        </tr>
                        <tr>
                          <td><strong>Course Days</strong></td>
                          <td><span className="sm-badge-opt">Optional</span></td>
                          <td>Number of course training days (e.g. 3, 5, 7, 10, or custom). Defaults to 3 days.</td>
                        </tr>
                        <tr>
                          <td><strong>Start Date</strong></td>
                          <td><span className="sm-badge-req">Required</span></td>
                          <td>Session start date in YYYY-MM-DD (e.g., 2026-10-01) or DD-MM-YYYY</td>
                        </tr>
                        <tr>
                          <td><strong>End Date</strong></td>
                          <td><span className="sm-badge-opt">Optional</span></td>
                          <td>Session end date in YYYY-MM-DD (auto-calculated from Course Days if left blank)</td>
                        </tr>
                        <tr>
                          <td><strong>Expected Time</strong></td>
                          <td><span className="sm-badge-opt">Optional</span></td>
                          <td>Expected surf session slot (e.g. 06:30 AM - 08:30 AM, 09:30 AM - 11:30 AM, 02:00 PM - 04:00 PM). Defaults to first slot.</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Right Side Panel: Import Guidelines */}
                <div className="sm-requirements-box">
                  <h4 className="sm-req-title">Import Guidelines</h4>
                  <div className="sm-req-list">
                    <div className="sm-req-item">
                      <span className="sm-req-check">✓</span>
                      <span>Download our sample CSV template to ensure headers match.</span>
                    </div>
                    <div className="sm-req-item">
                      <span className="sm-req-check">✓</span>
                      <span>The first row of your sheet must contain exact column headers.</span>
                    </div>
                    <div className="sm-req-item sm-req-warn">
                      <span className="sm-req-warn-icon">⚠️</span>
                      <span>Duplicate emails will be flagged and held for review.</span>
                    </div>
                    <div className="sm-req-item sm-req-warn">
                      <span className="sm-req-warn-icon">⚠️</span>
                      <span>Maximum limit of 200 students per import upload.</span>
                    </div>
                  </div>
                  <button type="button" className="sm-btn-secondary" onClick={downloadCSVSample} style={{ width: '100%', marginTop: '20px' }}>
                    📥 Download Sample Template
                  </button>
                </div>
              </div>
            )}

            {/* ── MODE 4: REVIEW SUMMARY / SUCCESS PAGE ── */}
            {addMode === 'summary' && addedStudentSummary && (
              <div className="sm-summary-layout">
                {/* Green Banner */}
                <div className="sm-summary-banner">
                  <span className="sm-summary-banner-check">✓</span>
                  <span>
                    {addedStudentSummary.totalImported && addedStudentSummary.totalImported > 1
                      ? `${addedStudentSummary.totalImported} Students Successfully Added & Invited!`
                      : 'Student Successfully Added!'}
                  </span>
                </div>

                {/* Email Confirmation Notice */}
                <div style={{
                  background: 'rgba(13, 148, 136, 0.12)',
                  border: '1px solid rgba(13, 148, 136, 0.35)',
                  borderRadius: '12px',
                  padding: '12px 18px',
                  marginBottom: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  color: '#0D9488',
                  fontSize: '13px',
                  fontWeight: 600
                }}>
                  <span style={{ fontSize: '20px' }}>✉️</span>
                  <span>
                    Welcome and student portal invitation emails with access links have been automatically sent to{' '}
                    <strong>
                      {addedStudentSummary.totalImported && addedStudentSummary.totalImported > 1
                        ? `all ${addedStudentSummary.totalImported} students`
                        : (addedStudentSummary.email || 'the student')}
                    </strong>!
                  </span>
                </div>

                {/* Magic Invite Link Card */}
                {addedStudentSummary.inviteLink && (
                  <div style={{
                    background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)',
                    borderRadius: '16px',
                    padding: '20px 24px',
                    marginBottom: '24px',
                    border: '1px solid rgba(0, 242, 254, 0.3)',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.12)'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '20px' }}>🔗</span>
                        <span style={{ color: '#00F2FE', fontWeight: 800, fontSize: '15px', fontFamily: 'Outfit, sans-serif' }}>
                          Student Magic Portal Link
                        </span>
                      </div>
                      <span style={{ background: 'rgba(0, 242, 254, 0.15)', color: '#00F2FE', fontSize: '11px', fontWeight: 700, padding: '3px 10px', borderRadius: '12px', border: '1px solid rgba(0, 242, 254, 0.3)' }}>
                        READY TO SHARE
                      </span>
                    </div>
                    <p style={{ margin: '0 0 12px 0', fontSize: '13px', color: '#94A3B8', lineHeight: '1.5' }}>
                      Send this direct link to <strong>{addedStudentSummary.name}</strong>. Opening this link lands them directly in their student portal where they can set their password without needing credentials beforehand.
                    </p>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                      <input
                        type="text"
                        readOnly
                        value={addedStudentSummary.inviteLink}
                        style={{
                          flex: 1,
                          background: '#090D1A',
                          border: '1px solid #334155',
                          borderRadius: '10px',
                          padding: '10px 14px',
                          color: '#F8FAFC',
                          fontSize: '13px',
                          fontFamily: 'monospace',
                          outline: 'none'
                        }}
                        onClick={(e) => e.target.select()}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(addedStudentSummary.inviteLink);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2500);
                        }}
                        style={{
                          background: copied ? '#10B981' : '#FF3355',
                          color: '#FFFFFF',
                          border: 'none',
                          borderRadius: '10px',
                          padding: '10px 20px',
                          fontWeight: 700,
                          fontSize: '13px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          transition: 'all 0.2s',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {copied ? '✓ Copied!' : '📋 Copy Link'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="sm-summary-grid">
                  {/* Left Column: Student Details Card */}
                  <div className="sm-summary-card" style={{ gridColumn: '1 / -1' }}>
                    <div className="sm-summary-avatar-row">
                      <div className="sm-summary-avatar">
                        {(addedStudentSummary.name || 'S').split(' ').map(n => n[0]).join('').toUpperCase()}
                      </div>
                      <div>
                        <div className="sm-summary-name">{addedStudentSummary.name}</div>
                        <div className="sm-summary-enrolled">Enrolled: {new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })}</div>
                      </div>
                    </div>

                    <table className="sm-summary-details-table">
                      <tbody>
                        <tr><td>Email Address</td><td>{addedStudentSummary.email || '—'}</td></tr>
                        <tr><td>Phone Number</td><td>{addedStudentSummary.whatsapp_number || '—'}</td></tr>
                        <tr>
                          <td>Date of Birth</td>
                          <td>
                            {addedStudentSummary.dob
                              ? `${addedStudentSummary.dob}${calculateAge(addedStudentSummary.dob) ? ` (${calculateAge(addedStudentSummary.dob)} yrs${Number(calculateAge(addedStudentSummary.dob)) > 0 && Number(calculateAge(addedStudentSummary.dob)) < 16 ? ' • 🧒 Kids' : ''})` : ''}`
                              : (addedStudentSummary.age ? `${addedStudentSummary.age} yrs${Number(addedStudentSummary.age) > 0 && Number(addedStudentSummary.age) < 16 ? ' • 🧒 Kids' : ''}` : '—')}
                          </td>
                        </tr>
                        <tr>
                          <td>Surf Level</td>
                          <td><span className="sm-summary-teal-badge">{(addedStudentSummary.level || 'Beginner').toUpperCase()} TEAL LEVEL</span></td>
                        </tr>
                        <tr>
                          <td>Swimming Ability</td>
                          <td>
                            {addedStudentSummary.swimming_ability?.toLowerCase() === 'non-swimmer' ? (
                              <span style={{ color: '#D97706', fontWeight: 700 }}>🤿 Non-Swimmer</span>
                            ) : (
                              <span style={{ color: '#0D9488', fontWeight: 700 }}>🏊 Swimmer</span>
                            )}
                          </td>
                        </tr>
                        <tr><td>Course Duration</td><td><strong style={{ color: '#0D9488' }}>{addedStudentSummary.course_duration || '3 Days Course'}</strong></td></tr>
                        <tr><td>Assigned Instructor</td><td>{addedStudentSummary.instructor || 'Auto-Assigned Coach'}</td></tr>
                        <tr><td>Booking Start Date</td><td>{addedStudentSummary.start_date || '—'}</td></tr>
                        <tr><td>Booking End Date</td><td>{addedStudentSummary.end_date || '—'}</td></tr>
                        {((addedStudentSummary.guests_count > 0) || (addedStudentSummary.guests_details && addedStudentSummary.guests_details.length > 0)) && (
                          <tr>
                            <td>Accompanying Guests</td>
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                <span style={{ color: '#0284C7', fontWeight: 700 }}>
                                  👥 {addedStudentSummary.guests_count || (addedStudentSummary.guests_details?.length)} Guest(s)
                                </span>
                                {Array.isArray(addedStudentSummary.guests_details) && addedStudentSummary.guests_details.length > 0 && (
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '2px' }}>
                                    {addedStudentSummary.guests_details.map((g, idx) => (
                                      <span key={idx} style={{
                                        fontSize: '11px',
                                        background: '#E0F2FE',
                                        color: '#0369A1',
                                        border: '1px solid #BAE6FD',
                                        borderRadius: '4px',
                                        padding: '1px 6px',
                                        fontWeight: 600
                                      }}>
                                        {g.name} ({g.level || 'Beginner'})
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                        <tr><td>Medical Considerations</td><td>None reported</td></tr>
                        <tr>
                          <td>Status</td>
                          <td><span className="sm-summary-active-tag">ACTIVE</span></td>
                        </tr>
                      </tbody>
                    </table>

                    <div className="sm-summary-card-actions">
                      <button type="button" className="sm-btn-primary sm-summary-pink-btn" onClick={() => { setAddMode('single'); setAddedStudentSummary(null); }}>
                        + Add Another Student
                      </button>
                      <button type="button" className="sm-btn-secondary" onClick={() => {
                        closeModal();
                        if (addedStudentSummary?.id && addedStudentSummary.id !== 'undefined') {
                          navigate(`/students/${addedStudentSummary.id}`);
                        } else {
                          navigate('/students');
                        }
                      }}>
                        View Student Profile
                      </button>
                    </div>
                  </div>
                </div>

              </div>
            )}
          </div>
        </div>
      )}

      {/* Daily Attendance Modal — Tamper-Proof Attendance Marking */}
      {attendanceModal && (
        <div className="sm-modal-overlay" onClick={() => setAttendanceModal(null)}>
          <div className="sm-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '440px' }}>
            <div className="sm-modal-header">
              <h3 className="sm-modal-title">📋 Mark Attendance</h3>
              <button className="sm-modal-close" onClick={() => setAttendanceModal(null)}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>

            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '14px', marginBottom: '16px' }}>
              <div style={{ fontWeight: 700, fontSize: '15px', color: '#0F172A' }}>{attendanceModal.name}</div>
              <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                Course: {attendanceModal.course_duration || '3 Days Course'} · Current: Day {calculateCurrentCourseDay(attendanceModal).which_day} of {calculateCurrentCourseDay(attendanceModal).total_days}
              </div>
            </div>

            {attError && (
              <div style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#EF4444', padding: '10px 14px', borderRadius: '10px', fontSize: '12px', marginBottom: '14px' }}>
                ⚠️ {attError}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAttSaving(true);
                setAttError('');
                const formEl = e.target;
                const dateVal = formEl.elements.att_date.value;
                const statusVal = formEl.elements.att_status.value;
                const guestsVal = parseInt(formEl.elements.att_guests.value) || 0;
                const notesVal = formEl.elements.att_notes.value;

                try {
                  const res = await fetch(`${API}/api/attendance`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      student_id: attendanceModal.id,
                      date: dateVal,
                      present_status: statusVal,
                      guests_present: guestsVal,
                      notes: notesVal
                    })
                  });
                  const data = await res.json();
                  if (res.ok) {
                    setAttendanceModal(null);
                    fetchStudents();
                  } else {
                    setAttError(data.detail || 'Failed to mark attendance.');
                  }
                } catch (err) {
                  setAttError('Server connection error.');
                } finally {
                  setAttSaving(false);
                }
              }}
              className="sm-modal-form"
            >
              <div className="sm-field">
                <label>Attendance Date</label>
                <input type="date" name="att_date" defaultValue={new Date().toISOString().split('T')[0]} required />
              </div>

              <div style={{ display: 'flex', gap: '12px' }}>
                <div className="sm-field" style={{ flex: 1 }}>
                  <label>Status</label>
                  <select name="att_status" defaultValue="Present">
                    <option value="Present">Present (Attended)</option>
                    <option value="Absent">Absent</option>
                    <option value="Excused">Excused Leave</option>
                  </select>
                </div>
                <div className="sm-field" style={{ flex: 1 }}>
                  <label>Guests Present</label>
                  <input type="number" name="att_guests" defaultValue={0} min={0} />
                </div>
              </div>

              <div className="sm-field">
                <label>Notes / Observations</label>
                <input type="text" name="att_notes" placeholder="e.g. Wave pop-up drills performed" />
              </div>

              <div className="sm-modal-actions" style={{ marginTop: '12px' }}>
                <button type="button" className="sm-btn-secondary" onClick={() => setAttendanceModal(null)}>Cancel</button>
                <button type="submit" className="sm-btn-primary" disabled={attSaving}>
                  {attSaving ? <span className="sm-btn-spinner" /> : 'Save Attendance'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Direct Student Invite Link Modal ── */}
      {inviteModalData && (
        <div className="sm-modal-overlay" onClick={() => setInviteModalData(null)}>
          <div
            className="sm-modal"
            style={{ maxWidth: '520px', width: '100%', background: '#FFFFFF', borderRadius: '20px', padding: '28px', border: '1px solid #E2E8F0', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(99, 102, 241, 0.1)', color: '#6366F1', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px' }}>
                  🔗
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>
                    Student Invite Link
                  </h3>
                  <p style={{ margin: '3px 0 0 0', fontSize: '13px', color: '#64748B' }}>
                    Ready for <strong>{inviteModalData.name}</strong>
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
                <span style={{ fontSize: '11px', fontWeight: '700', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Direct Magic Portal Link</span>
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
                The student can open this link directly to access their portal and set up their profile & password without pre-existing credentials.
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
                    background: inviteLinkCopied ? '#10B981' : '#6366F1',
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
                    boxShadow: '0 4px 12px rgba(99, 102, 241, 0.25)'
                  }}
                >
                  {inviteLinkCopied ? '✓ Copied to Clipboard!' : '📋 Copy Invite Link'}
                </button>

                {!isSchoolCoach && inviteModalData.phone && (
                  <button
                    type="button"
                    onClick={() => {
                      const cleanPhone = String(inviteModalData.phone).replace(/\D/g, '');
                      const text = encodeURIComponent(
                        `Hi ${inviteModalData.name}! Here is your student portal registration link: ${inviteModalData.link}\n\nClick the link to access your portal and set your password.`
                      );
                      window.open(`https://wa.me/${cleanPhone}?text=${text}`, '_blank');
                    }}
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
                      gap: '8px',
                      boxShadow: '0 4px 12px rgba(37, 211, 102, 0.25)'
                    }}
                  >
                    💬 WhatsApp
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => window.open(inviteModalData.link, '_blank')}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: '10px',
                  background: 'transparent',
                  color: '#64748B',
                  border: '1px solid #E2E8F0',
                  fontWeight: '600',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                🚀 Open Portal in New Tab
              </button>
            </div>
          </div>
        </div>
      )}

      {/* School Registration Invite Modal */}
      {showSchoolInviteModal && canCreateInviteLink && (
        <div
          className="sm-modal-overlay"
          onClick={() => { setShowSchoolInviteModal(false); setCreatedSchoolInvite(null); }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '16px' }}
        >
          <div
            className="sm-modal"
            style={{
              maxWidth: '580px',
              width: '100%',
              background: '#FFFFFF',
              borderRadius: '20px',
              padding: '28px',
              border: '1px solid #E2E8F0',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              maxHeight: '90vh',
              overflowY: 'auto'
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '46px', height: '46px', borderRadius: '14px', background: '#ECFDF5', color: '#10B981', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>
                  🔗
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '19px', fontWeight: '800', color: '#0F172A', fontFamily: 'Outfit, sans-serif' }}>
                    {isCoach ? 'Coach Registration Invite Link' : 'School Invite Link'}
                  </h3>
                  <p style={{ margin: '3px 0 0 0', fontSize: '13px', color: '#64748B' }}>
                    {isCoach
                      ? <>Share registration link assigned to <strong>Coach {currentCoachName || 'Instructor'}</strong> with custom capacity.</>
                      : <>Share registration link locked to <strong>{effectiveSchool}</strong> with custom capacity.</>}
                  </p>
                </div>
              </div>
              <button
                onClick={() => { setShowSchoolInviteModal(false); setCreatedSchoolInvite(null); }}
                style={{ background: '#F1F5F9', border: 'none', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#64748B', fontSize: '14px' }}
              >
                ✕
              </button>
            </div>

            {/* Top Navigation Tabs */}
            <div style={{
              display: 'flex',
              gap: '6px',
              padding: '4px',
              background: '#F1F5F9',
              borderRadius: '12px',
              marginBottom: '20px'
            }}>
              <button
                type="button"
                onClick={() => setInviteModalTab('generate')}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '9px 16px',
                  borderRadius: '9px',
                  border: 'none',
                  background: inviteModalTab === 'generate' ? '#FFFFFF' : 'transparent',
                  color: inviteModalTab === 'generate' ? '#0F172A' : '#64748B',
                  fontWeight: inviteModalTab === 'generate' ? 800 : 600,
                  fontSize: '13px',
                  cursor: 'pointer',
                  boxShadow: inviteModalTab === 'generate' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>⚡</span>
                <span>Generate Link</span>
              </button>

              <button
                type="button"
                onClick={() => setInviteModalTab('history')}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '9px 16px',
                  borderRadius: '9px',
                  border: 'none',
                  background: inviteModalTab === 'history' ? '#FFFFFF' : 'transparent',
                  color: inviteModalTab === 'history' ? '#0F172A' : '#64748B',
                  fontWeight: inviteModalTab === 'history' ? 800 : 600,
                  fontSize: '13px',
                  cursor: 'pointer',
                  boxShadow: inviteModalTab === 'history' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>📋</span>
                <span>History</span>
                <span style={{
                  background: inviteModalTab === 'history' ? '#0D9488' : '#CBD5E1',
                  color: '#FFFFFF',
                  borderRadius: '10px',
                  padding: '1px 7px',
                  fontSize: '11px',
                  fontWeight: 800,
                  marginLeft: '2px'
                }}>
                  {schoolInvitesList.length}
                </span>
                {(() => {
                  const actCnt = schoolInvitesList.filter(inv => {
                    const rem = inv.remaining !== undefined ? inv.remaining : Math.max(0, inv.max_count - (inv.used_count || 0));
                    return rem > 0 && inv.is_active;
                  }).length;
                  return actCnt > 0 ? (
                    <span style={{
                      background: '#DCFCE7',
                      color: '#16A34A',
                      borderRadius: '10px',
                      padding: '1px 6px',
                      fontSize: '10.5px',
                      fontWeight: 800
                    }}>
                      ⚡ {actCnt} Active
                    </span>
                  ) : null;
                })()}
              </button>
            </div>

            {/* TAB 1: GENERATE INVITE LINK */}
            {inviteModalTab === 'generate' && (
              <div>
                {/* School / Coach Locking Card */}
                <div style={{ background: '#F8FAFC', border: '1.5px solid #E2E8F0', borderRadius: '14px', padding: '14px 16px', marginBottom: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '20px' }}>{isCoach ? '🏄‍♂️' : '🏫'}</span>
                    <div>
                      <div style={{ fontSize: '11px', fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        {isCoach ? 'Assigned Coach' : 'Active School'}
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: '800', color: '#0F172A', marginTop: '1px' }}>
                        {isCoach ? (currentCoachName ? `Coach ${currentCoachName}` : 'Individual / Freelance Coach') : effectiveSchool}
                      </div>
                    </div>
                  </div>
                  <div style={{ background: '#DCFCE7', color: '#15803D', padding: '4px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <span>🔒</span>
                    <span>{isCoach ? 'Coach Assigned on Signup' : 'School Locked on Signup'}</span>
                  </div>
                </div>

                {/* Capacity Input Block */}
                <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderRadius: '16px', padding: '20px', marginBottom: '20px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '800', color: '#0F172A', marginBottom: '8px' }}>
                    👥 Registration Capacity / Student Count
                  </label>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                    <button
                      type="button"
                      onClick={() => setInviteCapacityCount(c => Math.max(1, (parseInt(c) || 1) - 1))}
                      style={{ width: '40px', height: '40px', borderRadius: '10px', border: '1.5px solid #CBD5E1', background: '#F8FAFC', color: '#0F172A', fontSize: '18px', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={inviteCapacityCount}
                      onChange={e => setInviteCapacityCount(e.target.value)}
                      style={{ flex: 1, height: '40px', borderRadius: '10px', border: '1.5px solid #0D9488', textAlign: 'center', fontSize: '18px', fontWeight: 800, color: '#0F172A', outline: 'none' }}
                    />
                    <button
                      type="button"
                      onClick={() => setInviteCapacityCount(c => (parseInt(c) || 0) + 1)}
                      style={{ width: '40px', height: '40px', borderRadius: '10px', border: '1.5px solid #CBD5E1', background: '#F8FAFC', color: '#0F172A', fontSize: '18px', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      +
                    </button>
                  </div>

                  {/* Quick Preset Buttons */}
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                    {[1, 2, 3, 5, 10].map(cnt => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setInviteCapacityCount(cnt)}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '8px',
                          border: parseInt(inviteCapacityCount) === cnt ? '1.5px solid #0D9488' : '1px solid #E2E8F0',
                          background: parseInt(inviteCapacityCount) === cnt ? '#F0FDFA' : '#F8FAFC',
                          color: parseInt(inviteCapacityCount) === cnt ? '#0D9488' : '#64748B',
                          fontWeight: '700',
                          fontSize: '12px',
                          cursor: 'pointer'
                        }}
                      >
                        {cnt} {cnt === 1 ? 'Person' : 'People'}
                      </button>
                    ))}
                  </div>

                  {/* How it works note */}
                  <div style={{ background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '10px', padding: '12px', fontSize: '12.5px', color: '#0369A1', lineHeight: '1.5' }}>
                    <div style={{ fontWeight: 800, marginBottom: '3px' }}>💡 How this group capacity works:</div>
                    Total Group Capacity: <strong>{inviteCapacityCount || 3} People</strong>
                    <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                      <li><strong>Primary Student:</strong> 1 main email registration (Account Owner)</li>
                      <li><strong>Accompanying Guests:</strong> {Math.max(0, (parseInt(inviteCapacityCount) || 3) - 1)} guest(s) (Locked on registration)</li>
                    </ul>
                    <div style={{ marginTop: '6px', fontSize: '12px', color: '#0284C7', fontWeight: 600 }}>
                      🔒 <strong>Single-Use Link:</strong> Multiple emails cannot register with this link. Once the primary student signs up with their accompanying guests, this invite link automatically closes.
                    </div>
                  </div>
                </div>

                {/* Course Duration / Allowed Days Block - Manual Entry */}
                <div style={{ marginBottom: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontSize: '12px', fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      Course Duration (Allowed Days)
                    </label>
                    <span style={{ fontSize: '11px', fontWeight: '800', background: '#F0FDFA', color: '#0D9488', padding: '2px 8px', borderRadius: '6px' }}>
                      {(() => {
                        const m = String(inviteCourseDuration || '').match(/^(\d+)/);
                        const n = m ? parseInt(m[1], 10) : 3;
                        return n === 1 ? '1 Day Crash Course' : `${n} Days Course`;
                      })()}
                    </span>
                  </div>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      type="number"
                      min="1"
                      max="365"
                      placeholder="Enter days (e.g. 3, 5, 7, 10)"
                      value={(() => {
                        const match = String(inviteCourseDuration || '').match(/^(\d+)/);
                        return match ? match[1] : (inviteCourseDuration || '');
                      })()}
                      onChange={e => {
                        const val = e.target.value;
                        const num = parseInt(val, 10);
                        if (!isNaN(num) && num > 0) {
                          setInviteCourseDuration(num === 1 ? '1 Day Crash Course' : `${num} Days Course`);
                        } else {
                          setInviteCourseDuration(val);
                        }
                      }}
                      style={{
                        width: '100%',
                        padding: '10px 65px 10px 14px',
                        borderRadius: '10px',
                        border: '1.5px solid #CBD5E1',
                        fontSize: '14px',
                        fontWeight: '700',
                        color: '#0F172A',
                        background: '#F8FAFC',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                    <span style={{ position: 'absolute', right: '14px', fontSize: '13px', fontWeight: '700', color: '#64748B', pointerEvents: 'none' }}>
                      Days
                    </span>
                  </div>
                </div>

                {/* Course Start Date Block (Optional Lock) */}
                <div style={{ marginBottom: '20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontSize: '12px', fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      Course Start Date <span style={{ fontSize: '11px', fontWeight: 600, color: '#94A3B8', textTransform: 'none' }}>(Optional)</span>
                    </label>
                    <span style={{
                      fontSize: '11px',
                      fontWeight: '800',
                      background: inviteStartDate ? '#DCFCE7' : '#F1F5F9',
                      color: inviteStartDate ? '#15803D' : '#64748B',
                      padding: '2px 8px',
                      borderRadius: '6px'
                    }}>
                      {inviteStartDate ? `🔒 Locked to ${inviteStartDate}` : '🔓 Student Selects Date'}
                    </span>
                  </div>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="date"
                      value={inviteStartDate}
                      onChange={e => setInviteStartDate(e.target.value)}
                      style={{
                        flex: 1,
                        padding: '10px 14px',
                        borderRadius: '10px',
                        border: inviteStartDate ? '1.5px solid #10B981' : '1.5px solid #CBD5E1',
                        fontSize: '14px',
                        fontWeight: '700',
                        color: '#0F172A',
                        background: inviteStartDate ? '#F0FDF4' : '#F8FAFC',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                    {inviteStartDate && (
                      <button
                        type="button"
                        onClick={() => setInviteStartDate('')}
                        style={{
                          background: '#FEE2E2',
                          border: '1px solid #FCA5A5',
                          color: '#DC2626',
                          borderRadius: '8px',
                          padding: '10px 12px',
                          fontSize: '12px',
                          fontWeight: '800',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap'
                        }}
                        title="Clear start date to let student choose on signup"
                      >
                        ✕ Clear
                      </button>
                    )}
                  </div>
                  <p style={{ margin: '6px 0 0 0', fontSize: '11.5px', color: '#64748B', lineHeight: '1.4' }}>
                    {inviteStartDate
                      ? '🔒 Start date will be strictly locked in the student onboarding form.'
                      : '💡 Leave empty so student can choose their start date on onboarding (Start date will be mandatory).'}
                  </p>
                </div>

                {/* Expected Session Time Slot Block */}
                <div style={{ marginBottom: '20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <label style={{ fontSize: '12px', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      Expected Session Slot <span style={{ fontSize: '11px', fontWeight: 600, color: '#94A3B8', textTransform: 'none' }}>(Optional)</span>
                    </label>
                    <span style={{
                      fontSize: '11px',
                      fontWeight: '700',
                      background: inviteSessionTime ? '#FEF3C7' : '#F1F5F9',
                      color: inviteSessionTime ? '#92400E' : '#475569',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      border: inviteSessionTime ? '1px solid #FCD34D' : '1px solid #E2E8F0'
                    }}>
                      {inviteSessionTime ? `Locked: ${inviteSessionTime}` : 'Flexible (Student Choice)'}
                    </span>
                  </div>

                  {/* 1-Click Slot Pills from school/date config */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                    {(() => {
                      const isFlexible = !inviteSessionTime;
                      return (
                        <button
                          type="button"
                          onClick={() => setInviteSessionTime('')}
                          style={{
                            padding: '7px 12px',
                            borderRadius: '8px',
                            border: '1.5px solid',
                            borderColor: isFlexible ? '#0D9488' : '#CBD5E1',
                            background: isFlexible ? '#F0FDFA' : '#FFFFFF',
                            color: isFlexible ? '#0F766E' : '#475569',
                            fontSize: '12.5px',
                            fontWeight: '600',
                            cursor: 'pointer',
                            transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            boxSizing: 'border-box'
                          }}
                        >
                          <span>Student Choice (Flexible)</span>
                          <span style={{
                            display: 'inline-block',
                            width: '12px',
                            textAlign: 'center',
                            color: '#0D9488',
                            fontWeight: 800,
                            visibility: isFlexible ? 'visible' : 'hidden'
                          }}>
                            ✓
                          </span>
                        </button>
                      );
                    })()}

                    {(inviteSchoolSlots && inviteSchoolSlots.length > 0 ? inviteSchoolSlots : DEFAULT_SLOTS).map((slot, sIdx) => {
                      const displaySlot = formatSlotDisplayTime(slot);
                      const isSelected = inviteSessionTime === displaySlot;
                      return (
                        <button
                          key={slot.id || sIdx}
                          type="button"
                          onClick={() => setInviteSessionTime(isSelected ? '' : displaySlot)}
                          style={{
                            padding: '7px 12px',
                            borderRadius: '8px',
                            border: '1.5px solid',
                            borderColor: isSelected ? '#0D9488' : '#CBD5E1',
                            background: isSelected ? '#F0FDFA' : '#FFFFFF',
                            color: isSelected ? '#0F766E' : '#1E293B',
                            fontSize: '12.5px',
                            fontWeight: '600',
                            cursor: 'pointer',
                            transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            boxSizing: 'border-box'
                          }}
                        >
                          <span>{displaySlot}</span>
                          <span style={{
                            display: 'inline-block',
                            width: '12px',
                            textAlign: 'center',
                            color: '#0D9488',
                            fontWeight: 800,
                            visibility: isSelected ? 'visible' : 'hidden'
                          }}>
                            ✓
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Clock Time Slot Picker */}
                  <div style={{ marginTop: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div
                        onClick={() => {
                          const el = document.getElementById('invite-clock-time-input');
                          if (el) {
                            try {
                              if (typeof el.showPicker === 'function') el.showPicker();
                              else el.focus();
                            } catch (e) {
                              el.focus();
                            }
                          }
                        }}
                        style={{
                          position: 'relative',
                          flex: 1,
                          display: 'flex',
                          alignItems: 'center',
                          padding: '7px 12px',
                          borderRadius: '8px',
                          border: '1.5px solid',
                          borderColor: inviteSessionTime ? '#0D9488' : '#CBD5E1',
                          background: inviteSessionTime ? '#F0FDFA' : '#FFFFFF',
                          cursor: 'pointer',
                          boxSizing: 'border-box',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <span
                          style={{
                            fontSize: '18px',
                            marginRight: '8px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            cursor: 'pointer'
                          }}
                          title="Click to open clock and pick custom time"
                        >
                          ⏰
                        </span>
                        <input
                          id="invite-clock-time-input"
                          type="time"
                          value={time12To24(inviteSessionTime)}
                          onChange={(e) => {
                            if (e.target.value) {
                              setInviteSessionTime(time24To12(e.target.value));
                            }
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            try {
                              if (typeof e.target.showPicker === 'function') e.target.showPicker();
                            } catch (err) { }
                          }}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            fontSize: '13px',
                            fontWeight: '700',
                            color: '#0F172A',
                            outline: 'none',
                            cursor: 'pointer',
                            fontFamily: 'Outfit, sans-serif'
                          }}
                        />
                        <span style={{ marginLeft: 'auto', fontSize: '12px', fontWeight: '700', color: inviteSessionTime ? '#0D9488' : '#64748B' }}>
                          {inviteSessionTime ? `Selected: ${inviteSessionTime}` : 'Pick custom slot with Clock 🕒'}
                        </span>
                      </div>
                      {inviteSessionTime && (
                        <button
                          type="button"
                          onClick={() => setInviteSessionTime('')}
                          style={{
                            background: '#F1F5F9',
                            border: '1.5px solid #CBD5E1',
                            color: '#475569',
                            borderRadius: '8px',
                            padding: '8px 12px',
                            fontSize: '12px',
                            fontWeight: '700',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                            transition: 'all 0.15s ease'
                          }}
                          title="Reset to Student Choice (Flexible)"
                        >
                          ✕ Clear
                        </button>
                      )}
                    </div>
                  </div>

                  <p style={{ margin: '6px 0 0 0', fontSize: '11.5px', color: '#64748B', lineHeight: '1.4' }}>
                    {inviteSlotsLoading
                      ? 'Loading school slots for selected date...'
                      : inviteSessionTime
                        ? '🔒 This slot will be pre-assigned and locked in the invite link.'
                        : '💡 Student can select their preferred slot from the school schedule during onboarding.'}
                  </p>
                </div>

                {/* Recipient Nickname / Reference Name Block */}
                <div style={{ marginBottom: '20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontSize: '12px', fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      👤 Recipient / Nickname <span style={{ fontSize: '11px', fontWeight: 600, color: '#94A3B8', textTransform: 'none' }}>(Optional)</span>
                    </label>
                    <span style={{
                      fontSize: '11px',
                      fontWeight: '800',
                      background: inviteNickname.trim() ? '#F0FDFA' : '#F1F5F9',
                      color: inviteNickname.trim() ? '#0D9488' : '#64748B',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      border: inviteNickname.trim() ? '1px solid #99F6E4' : '1px solid #E2E8F0'
                    }}>
                      {inviteNickname.trim() ? `🏷️ ${inviteNickname.trim()}` : '🏷️ Identifies in History'}
                    </span>
                  </div>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="text"
                      placeholder="e.g. Rahul Family, Vikram & Friends, Anita..."
                      value={inviteNickname}
                      onChange={e => setInviteNickname(e.target.value)}
                      maxLength={100}
                      style={{
                        flex: 1,
                        padding: '10px 14px',
                        borderRadius: '10px',
                        border: inviteNickname.trim() ? '1.5px solid #0D9488' : '1.5px solid #CBD5E1',
                        fontSize: '14px',
                        fontWeight: '700',
                        color: '#0F172A',
                        background: inviteNickname.trim() ? '#F0FDFA' : '#F8FAFC',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                    {inviteNickname && (
                      <button
                        type="button"
                        onClick={() => setInviteNickname('')}
                        style={{
                          background: '#FEE2E2',
                          border: '1px solid #FCA5A5',
                          color: '#DC2626',
                          borderRadius: '8px',
                          padding: '10px 12px',
                          fontSize: '12px',
                          fontWeight: '800',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap'
                        }}
                        title="Clear nickname"
                      >
                        ✕ Clear
                      </button>
                    )}
                  </div>
                  <p style={{ margin: '6px 0 0 0', fontSize: '11.5px', color: '#64748B', lineHeight: '1.4' }}>
                    💡 Give a nickname or recipient name so you can easily identify who this link was shared with in the <strong>History</strong> tab.
                  </p>
                </div>

                {/* Generate Button */}
                <button
                  type="button"
                  onClick={handleCreateSchoolInvite}
                  disabled={schoolInviteLoading}
                  style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #0D9488 0%, #0284C7 100%)',
                    color: '#FFFFFF',
                    border: 'none',
                    fontWeight: 800,
                    fontSize: '14px',
                    cursor: schoolInviteLoading ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 12px rgba(13, 148, 136, 0.25)',
                    marginBottom: '16px'
                  }}
                >
                  {schoolInviteLoading ? 'Generating…' : '⚡ Generate & Copy Invite Link'}
                </button>

                {/* Created Invite Box */}
                {createdSchoolInvite && (
                  <div style={{ background: '#ECFDF5', border: '1.5px solid #10B981', borderRadius: '16px', padding: '18px', marginBottom: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '6px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 800, color: '#065F46', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>✅</span>
                        <span>Link Ready & Copied!</span>
                      </span>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                        {createdSchoolInvite.nickname && (
                          <span style={{ fontSize: '11px', fontWeight: 800, color: '#0F766E', background: '#CCFBF1', border: '1px solid #99F6E4', padding: '3px 8px', borderRadius: '12px' }}>
                            👤 {createdSchoolInvite.nickname}
                          </span>
                        )}
                        <span style={{ fontSize: '11px', fontWeight: 800, color: '#15803D', background: '#DCFCE7', padding: '3px 10px', borderRadius: '12px' }}>
                          1 Main Account + {Math.max(0, createdSchoolInvite.max_count - 1)} Guests
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="text"
                        readOnly
                        value={createdSchoolInvite.fullUrl}
                        style={{ flex: 1, padding: '10px 12px', borderRadius: '8px', border: '1px solid #A7F3D0', background: '#FFFFFF', fontSize: '12px', color: '#0F172A', outline: 'none' }}
                      />
                      <button
                        type="button"
                        onClick={() => copySchoolInviteLink(createdSchoolInvite)}
                        style={{
                          background: copiedSchoolInviteCode === createdSchoolInvite.code ? '#10B981' : '#0D9488',
                          color: '#FFF',
                          border: 'none',
                          borderRadius: '8px',
                          padding: '0 16px',
                          fontWeight: 800,
                          fontSize: '12px',
                          cursor: 'pointer'
                        }}
                      >
                        {copiedSchoolInviteCode === createdSchoolInvite.code ? '✓ Copied!' : 'Copy'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: INVITE LINKS HISTORY */}
            {inviteModalTab === 'history' && (() => {
              const parseInviteCreatedAt = (createdVal) => {
                if (!createdVal) return null;
                if (typeof createdVal === 'number') return new Date(createdVal);
                let s = String(createdVal).trim();
                if (s.includes('T') && !s.endsWith('Z') && !s.includes('+') && !s.match(/-\d{2}:\d{2}$/)) {
                  s += 'Z';
                }
                const d = new Date(s);
                return isNaN(d.getTime()) ? new Date(createdVal) : d;
              };

              const getInviteCreatedDateISO = (createdVal) => {
                const d = parseInviteCreatedAt(createdVal);
                if (!d || isNaN(d.getTime())) return '';
                const y = d.getFullYear();
                const m = String(d.getMonth() + 1).padStart(2, '0');
                const day = String(d.getDate()).padStart(2, '0');
                return `${y}-${m}-${day}`;
              };

              const formatInviteCreatedDateTime = (createdVal) => {
                const d = parseInviteCreatedAt(createdVal);
                if (!d || isNaN(d.getTime())) return '';
                const dateStr = d.toLocaleDateString();
                const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
                return `${dateStr}, ${timeStr}`;
              };

              return (
                <div>
                  {/* Search Bar for Recipient Nickname or Code */}
                  <div style={{ position: 'relative', marginBottom: '12px' }}>
                    <input
                      type="text"
                      placeholder="🔍 Search history by recipient nickname, code, or course..."
                      value={inviteSearchQuery}
                      onChange={e => setInviteSearchQuery(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '9px 36px 9px 14px',
                        borderRadius: '10px',
                        border: inviteSearchQuery.trim() ? '1.5px solid #0D9488' : '1.5px solid #CBD5E1',
                        background: inviteSearchQuery.trim() ? '#F0FDFA' : '#F8FAFC',
                        fontSize: '12.5px',
                        fontWeight: '700',
                        color: '#0F172A',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                    {inviteSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setInviteSearchQuery('')}
                        style={{
                          position: 'absolute',
                          right: '10px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: '#E2E8F0',
                          border: 'none',
                          color: '#475569',
                          borderRadius: '50%',
                          width: '20px',
                          height: '20px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                        title="Clear search"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* History Header & Filter Pills */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setShowActiveInvitesOnly(false)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px',
                          background: !showActiveInvitesOnly ? '#0D9488' : '#F1F5F9',
                          color: !showActiveInvitesOnly ? '#FFFFFF' : '#64748B',
                          border: !showActiveInvitesOnly ? '1.5px solid #0D9488' : '1.5px solid #E2E8F0',
                          borderRadius: '20px',
                          padding: '4px 12px',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          transition: 'all 0.2s'
                        }}
                      >
                        All Links
                        <span style={{
                          background: !showActiveInvitesOnly ? 'rgba(255,255,255,0.25)' : '#E2E8F0',
                          color: !showActiveInvitesOnly ? '#FFFFFF' : '#475569',
                          borderRadius: '10px',
                          padding: '0 6px',
                          fontSize: '11px',
                          fontWeight: 800
                        }}>
                          {schoolInvitesList.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowActiveInvitesOnly(true)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px',
                          background: showActiveInvitesOnly ? '#10B981' : '#F1F5F9',
                          color: showActiveInvitesOnly ? '#FFFFFF' : '#64748B',
                          border: showActiveInvitesOnly ? '1.5px solid #10B981' : '1.5px solid #E2E8F0',
                          borderRadius: '20px',
                          padding: '4px 12px',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          transition: 'all 0.2s'
                        }}
                      >
                        ⚡ Active Only
                        <span style={{
                          background: showActiveInvitesOnly ? 'rgba(255,255,255,0.25)' : '#DCFCE7',
                          color: showActiveInvitesOnly ? '#FFFFFF' : '#16A34A',
                          borderRadius: '10px',
                          padding: '0 6px',
                          fontSize: '11px',
                          fontWeight: 800
                        }}>
                          {schoolInvitesList.filter(inv => {
                            const rem = inv.remaining !== undefined ? inv.remaining : Math.max(0, inv.max_count - (inv.used_count || 0));
                            return rem > 0 && inv.is_active;
                          }).length}
                        </span>
                      </button>

                      {/* History Quick Date Filters: Yesterday - Today + Calendar */}
                      {(() => {
                        const getIsoDate = (offset = 0) => {
                          const d = new Date();
                          if (offset !== 0) d.setDate(d.getDate() + offset);
                          const y = d.getFullYear();
                          const m = String(d.getMonth() + 1).padStart(2, '0');
                          const day = String(d.getDate()).padStart(2, '0');
                          return `${y}-${m}-${day}`;
                        };
                        const yestIso = getIsoDate(-1);
                        const todayIso = getIsoDate(0);

                        return (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#F1F5F9', padding: '2px 4px', borderRadius: '20px', border: '1px solid #E2E8F0' }}>
                            <button
                              type="button"
                              onClick={() => setInviteHistoryDateFilter(prev => prev === yestIso ? '' : yestIso)}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '14px',
                                border: 'none',
                                background: inviteHistoryDateFilter === yestIso ? '#0D9488' : 'transparent',
                                color: inviteHistoryDateFilter === yestIso ? '#FFFFFF' : '#475569',
                                fontWeight: 700,
                                fontSize: '11px',
                                cursor: 'pointer',
                                boxShadow: inviteHistoryDateFilter === yestIso ? '0 1px 4px rgba(13,148,136,0.3)' : 'none',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              Yesterday
                            </button>
                            <button
                              type="button"
                              onClick={() => setInviteHistoryDateFilter(prev => prev === todayIso ? '' : todayIso)}
                              style={{
                                padding: '3px 8px',
                                borderRadius: '14px',
                                border: 'none',
                                background: inviteHistoryDateFilter === todayIso ? '#0D9488' : 'transparent',
                                color: inviteHistoryDateFilter === todayIso ? '#FFFFFF' : '#475569',
                                fontWeight: 700,
                                fontSize: '11px',
                                cursor: 'pointer',
                                boxShadow: inviteHistoryDateFilter === todayIso ? '0 1px 4px rgba(13,148,136,0.3)' : 'none',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              Today
                            </button>
                            <div style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              background: inviteHistoryDateFilter ? '#F0FDFA' : '#FFFFFF',
                              border: inviteHistoryDateFilter ? '1px solid #0D9488' : '1px solid #CBD5E1',
                              borderRadius: '14px',
                              padding: '2px 8px'
                            }}>
                              <span style={{ fontSize: '11px' }}>📅</span>
                              <input
                                type="date"
                                value={inviteHistoryDateFilter}
                                onChange={e => setInviteHistoryDateFilter(e.target.value)}
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  color: inviteHistoryDateFilter ? '#0D9488' : '#475569',
                                  outline: 'none',
                                  cursor: 'pointer',
                                  padding: 0
                                }}
                                title="Filter by creation date"
                              />
                              {inviteHistoryDateFilter && (
                                <button
                                  type="button"
                                  onClick={() => setInviteHistoryDateFilter('')}
                                  style={{
                                    background: 'none',
                                    border: 'none',
                                    color: '#0D9488',
                                    cursor: 'pointer',
                                    fontSize: '11px',
                                    fontWeight: 800,
                                    padding: 0
                                  }}
                                  title="Clear date"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    <span style={{ fontSize: '11.5px', color: '#64748B' }}>
                      Click <strong>Copy Link</strong> to share
                    </span>
                  </div>

                  {/* Date Filter Result Banner */}
                  {inviteHistoryDateFilter && (() => {
                    const countOnSelectedDate = schoolInvitesList.filter(inv => getInviteCreatedDateISO(inv.created_at) === inviteHistoryDateFilter).length;
                    const activeOnSelectedDate = schoolInvitesList.filter(inv => {
                      const matchesDate = getInviteCreatedDateISO(inv.created_at) === inviteHistoryDateFilter;
                      const rem = inv.remaining !== undefined ? inv.remaining : Math.max(0, inv.max_count - (inv.used_count || 0));
                      return matchesDate && rem > 0 && inv.is_active;
                    }).length;

                    return (
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 14px',
                        background: '#F0FDFA',
                        border: '1.5px solid #99F6E4',
                        borderRadius: '12px',
                        marginBottom: '14px',
                        fontSize: '12px',
                        boxShadow: '0 2px 6px rgba(13,148,136,0.08)'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#0F766E', fontWeight: 700 }}>
                          <span style={{ fontSize: '14px' }}>📅</span>
                          <span>
                            <strong>{countOnSelectedDate}</strong> link{countOnSelectedDate === 1 ? '' : 's'} created on{' '}
                            <u style={{ textDecorationColor: '#0D9488' }}>
                              {new Date(inviteHistoryDateFilter + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                            </u>
                            {countOnSelectedDate > 0 && (
                              <span style={{ marginLeft: '6px', color: '#15803D', fontWeight: 800 }}>
                                ({activeOnSelectedDate} Active)
                              </span>
                            )}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setInviteHistoryDateFilter('')}
                          style={{
                            background: '#CCFBF1',
                            border: '1px solid #5EEAD4',
                            color: '#0F766E',
                            borderRadius: '6px',
                            padding: '3px 10px',
                            fontSize: '11px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          Show All Dates ✕
                        </button>
                      </div>
                    );
                  })()}

                  {/* List of Previous Invites */}
                  {(() => {
                    const activeInvites = schoolInvitesList.filter(inv => {
                      const rem = inv.remaining !== undefined ? inv.remaining : Math.max(0, inv.max_count - (inv.used_count || 0));
                      return rem > 0 && inv.is_active;
                    });

                    let filteredByDate = schoolInvitesList;
                    if (inviteHistoryDateFilter) {
                      filteredByDate = schoolInvitesList.filter(inv => getInviteCreatedDateISO(inv.created_at) === inviteHistoryDateFilter);
                    }

                    let displayedInvites = showActiveInvitesOnly
                      ? filteredByDate.filter(inv => {
                        const rem = inv.remaining !== undefined ? inv.remaining : Math.max(0, inv.max_count - (inv.used_count || 0));
                        return rem > 0 && inv.is_active;
                      })
                      : filteredByDate;

                    if (inviteSearchQuery.trim()) {
                      const q = inviteSearchQuery.trim().toLowerCase();
                      displayedInvites = displayedInvites.filter(inv =>
                        (inv.nickname && String(inv.nickname).toLowerCase().includes(q)) ||
                        (inv.code && String(inv.code).toLowerCase().includes(q)) ||
                        (inv.course_duration && String(inv.course_duration).toLowerCase().includes(q))
                      );
                    }

                    if (displayedInvites.length === 0) {
                      return (
                        <div style={{
                          textAlign: 'center',
                          padding: '36px 16px',
                          background: '#F8FAFC',
                          border: '1.5px dashed #CBD5E1',
                          borderRadius: '14px',
                          color: '#64748B'
                        }}>
                          <div style={{ fontSize: '32px', marginBottom: '8px' }}>
                            {inviteSearchQuery.trim() ? '🔍' : (inviteHistoryDateFilter ? '📅' : '🔗')}
                          </div>
                          <div style={{ fontWeight: 800, fontSize: '14px', color: '#0F172A', marginBottom: '4px' }}>
                            {inviteSearchQuery.trim()
                              ? `0 Links Found Matching "${inviteSearchQuery}"`
                              : (inviteHistoryDateFilter
                                ? `0 Links Created on ${new Date(inviteHistoryDateFilter + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
                                : (showActiveInvitesOnly ? 'No Active Invite Links' : 'No Invite Links Created Yet'))}
                          </div>
                          <div style={{ fontSize: '12.5px', color: '#64748B', maxWidth: '320px', margin: '0 auto 14px' }}>
                            {inviteSearchQuery.trim()
                              ? 'No invite link matching this recipient nickname, code, or duration was found. Try searching another term or clear search.'
                              : (inviteHistoryDateFilter
                                ? 'No registration invite links were created on this date. Select another date or clear the filter.'
                                : (showActiveInvitesOnly
                                  ? 'All previous invite links are currently full or expired.'
                                  : 'Generate a new batch registration link from the Generate Link tab.'))}
                          </div>
                          {inviteSearchQuery.trim() ? (
                            <button
                              type="button"
                              onClick={() => setInviteSearchQuery('')}
                              style={{
                                background: '#0D9488',
                                color: '#FFFFFF',
                                border: 'none',
                                borderRadius: '8px',
                                padding: '8px 16px',
                                fontSize: '12.5px',
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              ✕ Clear Search
                            </button>
                          ) : inviteHistoryDateFilter ? (
                            <button
                              type="button"
                              onClick={() => setInviteHistoryDateFilter('')}
                              style={{
                                background: '#0D9488',
                                color: '#FFFFFF',
                                border: 'none',
                                borderRadius: '8px',
                                padding: '8px 16px',
                                fontSize: '12.5px',
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              ✕ Clear Date Filter
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setInviteModalTab('generate')}
                              style={{
                                background: '#0D9488',
                                color: '#FFFFFF',
                                border: 'none',
                                borderRadius: '8px',
                                padding: '8px 16px',
                                fontSize: '12.5px',
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              ⚡ Go to Generate Link Tab
                            </button>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '380px', overflowY: 'auto', paddingRight: '4px' }}>
                        {displayedInvites.map((inv, idx) => {
                          const rem = inv.remaining !== undefined ? inv.remaining : Math.max(0, inv.max_count - (inv.used_count || 0));
                          const isFull = rem <= 0 || !inv.is_active;
                          const isCopied = copiedSchoolInviteCode === inv.code;
                          const isEditingThis = editingInviteCode === inv.code;

                          return (
                            <div
                              key={inv.id || inv.code || idx}
                              style={{
                                background: isFull ? '#F8FAFC' : '#FFFFFF',
                                border: isFull ? '1.5px solid #E2E8F0' : '1.5px solid #BBF7D0',
                                borderRadius: '12px',
                                padding: '12px 14px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '12px',
                                boxShadow: isFull ? 'none' : '0 2px 6px rgba(16, 185, 129, 0.08)'
                              }}
                            >
                              <div style={{ flex: 1, minWidth: 0 }}>
                                {/* Row 1: Nickname (or Add Nickname button) + Code */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                                  {isEditingThis ? (
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                      <input
                                        type="text"
                                        autoFocus
                                        placeholder="Recipient / Nickname..."
                                        value={editingNicknameVal}
                                        onChange={e => setEditingNicknameVal(e.target.value)}
                                        onKeyDown={e => {
                                          if (e.key === 'Enter') handleUpdateInviteNickname(inv.code, editingNicknameVal);
                                          if (e.key === 'Escape') setEditingInviteCode(null);
                                        }}
                                        style={{
                                          padding: '4px 8px',
                                          borderRadius: '6px',
                                          border: '1.5px solid #0D9488',
                                          fontSize: '12px',
                                          fontWeight: 700,
                                          color: '#0F172A',
                                          background: '#FFFFFF',
                                          outline: 'none',
                                          maxWidth: '180px'
                                        }}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateInviteNickname(inv.code, editingNicknameVal)}
                                        disabled={savingNicknameCode === inv.code}
                                        style={{
                                          background: '#0D9488',
                                          color: '#FFF',
                                          border: 'none',
                                          borderRadius: '6px',
                                          padding: '4px 8px',
                                          fontSize: '11px',
                                          fontWeight: 800,
                                          cursor: 'pointer'
                                        }}
                                      >
                                        {savingNicknameCode === inv.code ? '...' : '✓ Save'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingInviteCode(null)}
                                        style={{
                                          background: '#F1F5F9',
                                          color: '#64748B',
                                          border: '1px solid #CBD5E1',
                                          borderRadius: '6px',
                                          padding: '4px 6px',
                                          fontSize: '11px',
                                          fontWeight: 700,
                                          cursor: 'pointer'
                                        }}
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ) : (
                                    <>
                                      {inv.nickname ? (
                                        <span style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '5px',
                                          background: isFull ? '#F1F5F9' : 'linear-gradient(135deg, #F0FDFA 0%, #E0F2FE 100%)',
                                          border: isFull ? '1px solid #CBD5E1' : '1.5px solid #99F6E4',
                                          color: isFull ? '#475569' : '#0F766E',
                                          padding: '2px 8px',
                                          borderRadius: '6px',
                                          fontSize: '12px',
                                          fontWeight: 800
                                        }}>
                                          <span>👤</span>
                                          <span>{inv.nickname}</span>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setEditingInviteCode(inv.code);
                                              setEditingNicknameVal(inv.nickname || '');
                                            }}
                                            title="Edit recipient nickname"
                                            style={{
                                              background: 'none',
                                              border: 'none',
                                              cursor: 'pointer',
                                              padding: '0 2px',
                                              fontSize: '11px',
                                              color: '#0D9488',
                                              opacity: 0.85
                                            }}
                                          >
                                            ✏️
                                          </button>
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setEditingInviteCode(inv.code);
                                            setEditingNicknameVal('');
                                          }}
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            background: '#F8FAFC',
                                            border: '1px dashed #CBD5E1',
                                            color: '#64748B',
                                            padding: '2px 8px',
                                            borderRadius: '6px',
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            cursor: 'pointer'
                                          }}
                                          title="Click to add a recipient nickname or note"
                                        >
                                          <span>+ Add Nickname</span>
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>

                                {/* Row 2: Capacity, Course Duration, Starts Date - in a single neat line */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '6px' }}>
                                  <span style={{
                                    fontSize: '11px',
                                    color: '#334155',
                                    fontWeight: 700,
                                    background: '#F8FAFC',
                                    padding: '1.5px 7px',
                                    borderRadius: '6px',
                                    border: '1px solid #E2E8F0',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px'
                                  }}>
                                    <span>👥 Capacity:</span>
                                    <strong style={{ color: '#0F172A' }}>{inv.max_count}</strong>
                                  </span>

                                  <span style={{
                                    fontSize: '11px',
                                    color: '#0D9488',
                                    fontWeight: 700,
                                    background: '#F0FDFA',
                                    padding: '1.5px 7px',
                                    borderRadius: '6px',
                                    border: '1px solid #CCFBF1',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px'
                                  }}>
                                    🗓️ {inv.course_duration || '3 Days Course'}
                                  </span>

                                  {inv.start_date ? (
                                    <span style={{
                                      fontSize: '11px',
                                      color: '#15803D',
                                      fontWeight: 700,
                                      background: '#DCFCE7',
                                      padding: '1.5px 7px',
                                      borderRadius: '6px',
                                      border: '1px solid #BBF7D0',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '3px'
                                    }}>
                                      🔒 Starts: {inv.start_date}
                                    </span>
                                  ) : (
                                    <span style={{
                                      fontSize: '11px',
                                      color: '#64748B',
                                      fontWeight: 600,
                                      background: '#F1F5F9',
                                      padding: '1.5px 7px',
                                      borderRadius: '6px',
                                      border: '1px solid #E2E8F0',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '3px'
                                    }}>
                                      🔓 Flexible Start
                                    </span>
                                  )}

                                  {inv.session_time ? (
                                    <span style={{
                                      fontSize: '11px',
                                      color: '#B45309',
                                      fontWeight: 700,
                                      background: '#FEF3C7',
                                      padding: '1.5px 7px',
                                      borderRadius: '6px',
                                      border: '1px solid #FDE68A',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '3px'
                                    }}>
                                      ⏰ {inv.session_time}
                                    </span>
                                  ) : (
                                    <span style={{
                                      fontSize: '11px',
                                      color: '#64748B',
                                      fontWeight: 600,
                                      background: '#F1F5F9',
                                      padding: '1.5px 7px',
                                      borderRadius: '6px',
                                      border: '1px solid #E2E8F0',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '3px'
                                    }}>
                                      ⏰ Student Choice
                                    </span>
                                  )}
                                </div>

                                {/* Row 3: Status & Created Date - in a single neat line */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '11.5px' }}>
                                  <span style={{
                                    color: isFull ? '#EF4444' : '#15803D',
                                    fontWeight: 800,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}>
                                    {isFull
                                      ? `⛔ Used (${inv.used_count || inv.max_count}/${inv.max_count} slots registered)`
                                      : `⚡ Active (1 Main + ${Math.max(0, inv.max_count - 1)} Guests)`}
                                  </span>
                                  {inv.created_at && (
                                    <span style={{ color: '#64748B', fontWeight: 600 }}>
                                      • Created {formatInviteCreatedDateTime(inv.created_at)}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => copySchoolInviteLink(inv)}
                                disabled={isFull}
                                style={{
                                  background: isFull ? '#E2E8F0' : (isCopied ? '#10B981' : '#F0FDFA'),
                                  color: isFull ? '#94A3B8' : (isCopied ? '#FFFFFF' : '#0D9488'),
                                  border: isFull ? 'none' : (isCopied ? '1px solid #10B981' : '1.5px solid #0D9488'),
                                  borderRadius: '8px',
                                  padding: '6px 14px',
                                  fontSize: '12px',
                                  fontWeight: 800,
                                  cursor: isFull ? 'not-allowed' : 'pointer',
                                  whiteSpace: 'nowrap',
                                  transition: 'all 0.15s ease'
                                }}
                              >
                                {isCopied ? '✓ Copied' : isFull ? 'Expired' : 'Copy Link'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              );
            })()}
          </div>
        </div>
      )}


      {/* Software-Native Confirmation Dialog (Replaces Browser window.confirm) */}
      {confirmDialog.isOpen && (
        <div
          onClick={closeConfirm}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 99999,
            padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '18px',
              padding: '28px',
              maxWidth: '450px',
              width: '100%',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(0, 0, 0, 0.06)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
              <div style={{
                width: '46px',
                height: '46px',
                borderRadius: '12px',
                backgroundColor: confirmDialog.isDanger ? '#FEE2E2' : '#EFF6FF',
                color: confirmDialog.isDanger ? '#EF4444' : '#0D9488',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}>
                {confirmDialog.isDanger ? (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 6h18" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    <line x1="10" y1="11" x2="10" y2="17" />
                    <line x1="14" y1="11" x2="14" y2="17" />
                  </svg>
                ) : (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                )}
              </div>

              <div style={{ flex: 1 }}>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '17px', fontWeight: 800, color: '#0F172A', letterSpacing: '-0.3px', fontFamily: 'Outfit, sans-serif' }}>
                  {confirmDialog.title}
                </h3>
                <p style={{ margin: 0, fontSize: '13.5px', lineHeight: '1.5', color: '#64748B' }}>
                  {confirmDialog.message}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '24px' }}>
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
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                onMouseOver={(e) => { e.currentTarget.style.backgroundColor = '#F1F5F9'; }}
                onMouseOut={(e) => { e.currentTarget.style.backgroundColor = '#F8FAFC'; }}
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
                  boxShadow: confirmDialog.isDanger ? '0 4px 14px rgba(239, 68, 68, 0.4)' : '0 4px 14px rgba(13, 148, 136, 0.4)',
                  transition: 'all 0.15s ease'
                }}
                onMouseOver={(e) => { e.currentTarget.style.backgroundColor = confirmDialog.isDanger ? '#DC2626' : '#0F766E'; }}
                onMouseOut={(e) => { e.currentTarget.style.backgroundColor = confirmDialog.isDanger ? '#EF4444' : '#0D9488'; }}
              >
                {confirmDialog.confirmText || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App Toast Notification */}
      {toastMsg && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          backgroundColor: '#0F172A',
          color: '#FFFFFF',
          padding: '12px 20px',
          borderRadius: '12px',
          fontSize: '13.5px',
          fontWeight: 600,
          boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.3)',
          zIndex: 100000,
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          <span>🏄</span>
          <span>{toastMsg}</span>
        </div>
      )}

      <style>{`
        .sm-page { display: flex; min-height: 100vh; background: #F8FAFC; font-family: 'Instrument Sans', sans-serif; }
        .sm-main { flex: 1; padding: 28px 40px 80px 40px; display: flex; flex-direction: column; gap: 32px; overflow-y: auto; }
        
        .sm-header { display: flex; justify-content: space-between; align-items: center; }
        .sm-header-text { display: flex; flex-direction: column; align-items: flex-start; text-align: left; }
        .sm-title { font-family: 'Outfit', sans-serif; font-size: 24px; font-weight: 700; color: #0F172A; margin: 0; line-height: 1.2; text-align: left; }
        .sm-sub { font-size: 13.5px; color: #64748B; margin: 4px 0 0 0; line-height: 1.4; text-align: left; }
        
        .sm-actions { display: flex; gap: 12px; }
        .sm-btn-secondary {
          background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 8px;
          padding: 12px 24px; font-family: 'Outfit', sans-serif; font-size: 12px; font-weight: 600; color: #0F172A; cursor: pointer;
        }
        .sm-btn-primary {
          background: #F43F5E; border: none; border-radius: 8px;
          padding: 12px 24px; font-family: 'Outfit', sans-serif; font-size: 12px; font-weight: 600; color: #FFFFFF; cursor: pointer;
          display: flex; align-items: center; gap: 8px;
        }
        .sm-btn-primary:disabled { opacity: 0.7; cursor: not-allowed; }

        .sm-filters { display: flex; gap: 12px; align-items: center; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px 16px; flex-wrap: wrap; }
        .sm-search-wrap { display: flex; align-items: center; gap: 10px; background: #F8F6F2; border-radius: 8px; padding: 0 14px; height: 40px; flex: 1 1 200px; min-width: 180px; }
        .sm-search-input { border: none; outline: none; background: transparent; font-size: 13px; color: #0F172A; width: 100%; }
        .sm-dropdowns-row { display: flex; gap: 10px; align-items: center; }
        .sm-select-wrap { position: relative; display: inline-flex; align-items: center; }
        .sm-select {
          border: 1px solid #CBD5E1; border-radius: 10px; height: 40px; padding: 0 12px;
          font-size: 13px; color: #0F172A; background: #FFF; outline: none; cursor: pointer;
        }

        .sm-stats-grid { display: flex; gap: 20px; }
        .sm-stat-card {
          flex: 1; background: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 12px; height: 100px;
          display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
          cursor: pointer; transition: all 0.2s ease; user-select: none;
        }
        .sm-stat-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 6px 16px rgba(0,0,0,0.06);
          border-color: #CBD5E1;
        }
        .sm-stat-active {
          border-color: #0D9488 !important;
          background: rgba(13, 148, 136, 0.06) !important;
          box-shadow: 0 0 0 1px #0D9488, 0 4px 12px rgba(13, 148, 136, 0.12) !important;
        }
        .sm-stat-value { font-family: 'Outfit', sans-serif; font-size: 26px; font-weight: 800; line-height: 1.2; }
        .sm-stat-label { font-size: 12px; font-weight: 700; text-transform: uppercase; color: #64748B; letter-spacing: 0.5px; }
        .sm-stat-breakdown {
          display: flex; align-items: center; justify-content: center; gap: 5px; flex-wrap: wrap;
          font-size: 10px; font-weight: 700; line-height: 1.2; padding: 0 6px; margin-top: 2px;
        }
        .sm-bd-sch { color: #059669; white-space: nowrap; }
        .sm-bd-ns { color: #D97706; white-space: nowrap; }
        .sm-bd-sep { color: #CBD5E1; }

        .sm-table-container { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; overflow: hidden; }
        .sm-table { width: 100%; border-collapse: collapse; }
        .sm-table th {
          text-align: left; padding: 24px 16px 12px 16px; font-size: 11px; font-weight: 600;
          color: #9CA3AF; text-transform: uppercase; border-bottom: 1px solid #E2E8F0;
        }
        .sm-table td { padding: 16px; vertical-align: middle; }
        
        .sm-student-info { display: flex; align-items: center; gap: 16px; }
        .sm-student-avatar { width: 40px; height: 40px; border-radius: 20px; object-fit: cover; }
        .sm-student-name { font-size: 12px; font-weight: 700; color: #0F172A; }
        .sm-student-email { font-size: 13px; color: #64748B; margin-top: 2px; }
        
        .sm-level-badge { padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: 700; text-transform: uppercase; display: inline-block; }
        .level-beginner { background: rgba(245, 158, 11, 0.12); color: #F59E0B; }
        .level-intermediate { background: rgba(13, 148, 136, 0.12); color: #0D9488; }
        .level-advanced { background: rgba(124, 58, 237, 0.12); color: #7C3AED; }
        .level-master { background: rgba(5, 11, 26, 0.07); color: #050B1A; border: 1px solid #E2E8F0; }

        .sm-instructor-text { font-size: 13px; color: #64748B; }
        .sm-date-text { font-size: 13px; color: #64748B; }
        
        .sm-action-btn { background: transparent; border: none; color: #94A3B8; cursor: pointer; padding: 8px; border-radius: 4px; }
        .sm-action-btn:hover { background: #F8FAFC; color: #0F172A; }

        .sm-loading { display: flex; justify-content: center; align-items: center; height: 200px; }
        .sm-spinner {
          width: 36px; height: 36px;
          border: 3px solid rgba(244, 63, 94, 0.2);
          border-top-color: #F43F5E;
          border-radius: 50%;
          animation: sm-spin 0.7s linear infinite;
        }
        @keyframes sm-spin { to { transform: rotate(360deg); } }

        /* Modal */
        .sm-modal-overlay {
          position: fixed; inset: 0; background: rgba(5,11,26,0.65);
          -webkit-backdrop-filter: blur(10px);
          backdrop-filter: blur(10px); display: flex; align-items: center; justify-content: center;
          z-index: 1000; animation: sm-fadeIn 0.2s ease;
          -webkit-transform: translate3d(0, 0, 0);
          transform: translate3d(0, 0, 0);
          -webkit-backface-visibility: hidden;
          backface-visibility: hidden;
          will-change: opacity;
        }
        @keyframes sm-fadeIn { from { opacity: 0; } to { opacity: 1; } }
        .sm-modal {
          background: #FFFFFF; border-radius: 24px; padding: 36px; width: 100%; max-width: 480px;
          box-shadow: 0 24px 60px rgba(5,11,26,0.18);
          animation: sm-slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1);
          -webkit-transform: translate3d(0, 0, 0);
          transform: translate3d(0, 0, 0);
          -webkit-backface-visibility: hidden;
          backface-visibility: hidden;
          will-change: transform, opacity;
        }
        @keyframes sm-slideUp { 
          from { -webkit-transform: translate3d(0, 20px, 0) scale(0.98); transform: translate3d(0, 20px, 0) scale(0.98); opacity: 0; } 
          to { -webkit-transform: translate3d(0, 0, 0) scale(1); transform: translate3d(0, 0, 0) scale(1); opacity: 1; } 
        }
        .sm-modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 28px; }
        .sm-modal-title { font-family: 'Outfit', sans-serif; font-size: 22px; font-weight: 700; color: #0F172A; margin: 0; }
        .sm-modal-close {
          background: #F1F5F9; border: none; width: 36px; height: 36px; border-radius: 50%;
          display: flex; align-items: center; justify-content: center; cursor: pointer; color: #64748B;
        }
        .sm-modal-close:hover { background: #E2E8F0; }
        .sm-modal-form { display: flex; flex-direction: column; gap: 18px; }
        .sm-field { display: flex; flex-direction: column; gap: 6px; }
        .sm-field label { font-size: 12px; font-weight: 700; color: #0F172A; text-transform: uppercase; letter-spacing: 0.4px; }
        .sm-field input, .sm-field select {
          height: 46px; border: 1.5px solid #E2E8F0; border-radius: 10px;
          padding: 0 14px; font-size: 14px; color: #0F172A !important; background: #FFF !important;
          caret-color: #0F172A !important;
          outline: none; font-family: 'Instrument Sans', sans-serif; transition: border-color 0.2s;
        }
        .sm-field input:focus, .sm-field select:focus {
          border-color: #F43F5E; box-shadow: 0 0 0 3px rgba(244,63,94,0.1);
          caret-color: #0F172A !important;
          background: #FFF !important;
        }
        .sm-field input:-webkit-autofill,
        .sm-field input:-webkit-autofill:hover,
        .sm-field input:-webkit-autofill:focus,
        .sm-field input:-webkit-autofill:active {
          -webkit-box-shadow: 0 0 0 30px #FFFFFF inset !important;
          -webkit-text-fill-color: #0F172A !important;
          caret-color: #0F172A !important;
        }
        .sm-field input::placeholder { color: #94A3B8; }
        .sm-modal-actions { display: flex; gap: 12px; margin-top: 8px; }
        .sm-modal-actions .sm-btn-secondary { flex: 1; text-align: center; justify-content: center; }
        .sm-modal-actions .sm-btn-primary { flex: 1; justify-content: center; padding: 12px; font-size: 14px; }
        .sm-btn-spinner {
          width: 16px; height: 16px; border: 2px solid rgba(255,255,255,0.4); border-top-color: #fff;
          border-radius: 50%; animation: sm-spin 0.7s linear infinite;
        }

        /* Invite link button in table */
        .sm-invite-btn {
          display: inline-flex; align-items: center; gap: 5px;
          background: rgba(99,102,241,0.08); color: #6366F1;
          border: 1px solid rgba(99,102,241,0.25); padding: 6px 11px;
          border-radius: 8px; font-size: 12px; font-weight: 700; cursor: pointer;
          transition: all 0.2s;
        }
        .sm-invite-btn:hover { background: rgba(99,102,241,0.16); border-color: #6366F1; }

        /* Invite Modal Extras */
        .sm-invite-modal { max-width: 520px; }
        .invite-success-banner {
          display: flex; align-items: flex-start; gap: 14px;
          background: rgba(16,185,129,0.07); border: 1px solid rgba(16,185,129,0.2);
          border-radius: 14px; padding: 16px 18px; margin-bottom: 20px;
        }
        .invite-success-icon {
          width: 32px; height: 32px; border-radius: 50%;
          background: #10B981; color: #fff;
          display: flex; align-items: center; justify-content: center;
          font-size: 16px; font-weight: 700; flex-shrink: 0; margin-top: 2px;
        }
        .invite-success-title { font-size: 15px; font-weight: 700; color: #0F172A; margin-bottom: 4px; }
        .invite-success-sub { font-size: 13px; color: #64748B; line-height: 1.5; }
        .invite-link-section { margin-bottom: 20px; }
        .invite-link-box {
          display: flex; gap: 8px; align-items: center;
          background: #F8FAFC; border: 1.5px solid #E2E8F0;
          border-radius: 12px; padding: 4px 4px 4px 14px; overflow: hidden;
        }
        .invite-link-input {
          flex: 1; border: none; outline: none; background: transparent;
          font-size: 13px; color: #334155; font-family: monospace;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .invite-copy-btn {
          background: #F43F5E; color: #fff; border: none;
          border-radius: 8px; padding: 9px 16px; font-size: 13px;
          font-weight: 700; cursor: pointer; white-space: nowrap; transition: all 0.2s; flex-shrink: 0;
        }
        .invite-copy-btn.copied { background: #10B981; }
        .invite-copy-btn:hover { opacity: 0.88; }
        .invite-actions { display: flex; gap: 10px; flex-wrap: wrap; }
        .invite-action-btn {
          flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 7px;
          padding: 11px 16px; border-radius: 10px; font-size: 13px; font-weight: 700;
          cursor: pointer; text-decoration: none; border: none; transition: all 0.2s; min-width: 130px;
        }
        .invite-email { background: rgba(99,102,241,0.1); color: #6366F1; border: 1px solid rgba(99,102,241,0.2); }
        .invite-email:hover { background: rgba(99,102,241,0.18); }
        .invite-wa { background: rgba(37,211,102,0.1); color: #16A34A; border: 1px solid rgba(37,211,102,0.2); }
        .invite-wa:hover { background: rgba(37,211,102,0.18); }
        .invite-done { background: #F43F5E; color: #fff; }
        .invite-done:hover { background: #e8374f; }

        /* Add Students Modal (Multi-Mode) */
        .sm-add-student-modal { 
          max-width: 1320px; width: 96%; max-height: 92vh; overflow-y: auto; 
          -webkit-overflow-scrolling: touch;
          -webkit-transform: translate3d(0, 0, 0);
          transform: translate3d(0, 0, 0);
          -webkit-backface-visibility: hidden;
          backface-visibility: hidden;
        }
        
        .sm-tab-cards-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 24px; }
        .sm-tab-card {
          display: flex; gap: 12px; align-items: flex-start; padding: 16px;
          border: 1.5px solid #E2E8F0; border-radius: 14px; cursor: pointer;
          background: #FFFFFF; transition: all 0.2s;
        }
        .sm-tab-card:hover { border-color: #0D9488; }
        .sm-tab-card.active { border-color: #0D9488; background: rgba(13, 148, 136, 0.04); box-shadow: 0 4px 12px rgba(13,148,136,0.08); }
        .sm-tab-card-radio { font-size: 16px; color: #0D9488; font-weight: 700; margin-top: 2px; }
        .sm-tab-card-title { font-size: 14px; font-weight: 700; color: #0F172A; }
        .sm-tab-card-sub { font-size: 12px; color: #64748B; margin-top: 2px; line-height: 1.3; }

        .sm-single-layout { display: grid; grid-template-columns: 2fr 1fr; gap: 24px; }
        .sm-single-form { display: flex; flex-direction: column; gap: 16px; }
        .sm-form-section-title { font-size: 16px; font-weight: 700; color: #0F172A; margin: 0 0 4px 0; }
        .sm-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
        .sm-form-actions-row { margin-top: 8px; display: flex; justify-content: flex-end; }

        .sm-requirements-box {
          background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 16px;
          padding: 24px; height: fit-content;
        }
        .sm-req-title { font-size: 15px; font-weight: 700; color: #0F172A; margin: 0 0 16px 0; }
        .sm-req-list { display: flex; flex-direction: column; gap: 14px; }
        .sm-req-item { display: flex; gap: 10px; font-size: 13px; color: #475569; line-height: 1.5; }
        .sm-req-check { color: #10B981; font-weight: 800; font-size: 14px; flex-shrink: 0; }
        .sm-req-warn { color: #D97706; background: rgba(245, 158, 11, 0.08); padding: 10px 12px; border-radius: 8px; border: 1px solid rgba(245,158,11,0.2); }
        .sm-req-warn-icon { font-size: 14px; flex-shrink: 0; }

        /* Bulk Grid Entry */
        .sm-bulk-grid-layout { display: flex; flex-direction: column; gap: 20px; }
        .sm-bulk-table-wrap { overflow-x: auto; border: 1px solid #CBD5E1; border-radius: 12px; background: #FFF; box-shadow: 0 1px 3px rgba(0,0,0,0.05); }
        .sm-bulk-table { width: 100%; border-collapse: collapse; min-width: 1400px; }
        .sm-bulk-table th { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #475569; background: #F1F5F9; padding: 14px 12px; border-bottom: 2px solid #CBD5E1; text-align: left; white-space: nowrap; }
        .sm-bulk-table td { padding: 10px 10px; border-bottom: 1px solid #F1F5F9; vertical-align: middle; }
        .sm-bulk-table input, .sm-bulk-table select {
          width: 100%; height: 42px; border: 1.5px solid #CBD5E1; border-radius: 8px;
          padding: 0 12px; font-size: 13px; font-weight: 500; color: #0F172A; background: #FFF; outline: none;
          box-sizing: border-box; transition: all 0.15s ease;
        }
        .sm-bulk-table input:focus, .sm-bulk-table select:focus {
          border-color: #0D9488;
          box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.15);
        }
        .sm-bulk-actions-bar { display: flex; justify-content: space-between; align-items: center; }
        .sm-bulk-tips-box { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 14px; padding: 18px; }
        .sm-tips-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }

        /* CSV Mode */
        .sm-csv-layout { display: grid; grid-template-columns: 2.2fr 1fr; gap: 24px; }
        .sm-csv-left { display: flex; flex-direction: column; gap: 24px; }
        .sm-dropzone {
          border: 2px dashed #CBD5E1; border-radius: 18px; padding: 36px 20px;
          text-align: center; background: #FAFAFA; transition: all 0.2s;
          display: flex; flex-direction: column; align-items: center; gap: 10px;
        }
        .sm-dropzone.active { border-color: #0D9488; background: rgba(13, 148, 136, 0.05); }
        .sm-dropzone-icon { font-size: 38px; margin-bottom: 4px; }
        .sm-dropzone-title { font-size: 16px; font-weight: 700; color: #0F172A; }
        .sm-dropzone-sub { font-size: 12px; color: #94A3B8; }
        .sm-browse-btn { cursor: pointer; display: inline-block; }
        .sm-dropzone-hint { font-size: 11px; color: #94A3B8; margin-top: 4px; }
        .sm-csv-filename { font-size: 13px; font-weight: 700; color: #0D9488; background: rgba(13,148,136,0.1); padding: 6px 14px; border-radius: 20px; }

        .sm-csv-table { width: 100%; border-collapse: collapse; border: 1px solid #E2E8F0; border-radius: 10px; overflow: hidden; font-size: 13px; }
        .sm-csv-table th { background: #F8FAFC; text-align: left; padding: 10px 14px; font-size: 11px; text-transform: uppercase; color: #64748B; border-bottom: 1px solid #E2E8F0; }
        .sm-csv-table td { padding: 10px 14px; border-bottom: 1px solid #F1F5F9; color: #334155; }
        .sm-badge-req { background: #FEE2E2; color: #EF4444; font-size: 10px; font-weight: 700; padding: 2px 8px; border-radius: 4px; }
        .sm-badge-opt { background: #ECFDF5; color: #10B981; font-size: 10px; font-weight: 700; padding: 2px 8px; border-radius: 4px; }

        /* Review Summary Screen (Image 4) */
        .sm-summary-layout { display: flex; flex-direction: column; gap: 20px; }
        .sm-summary-banner {
          display: flex; align-items: center; gap: 12px;
          background: #ECFDF5; border: 1px solid #A7F3D0; color: #065F46;
          font-weight: 700; border-radius: 14px; padding: 16px 20px; font-size: 16px;
        }
        .sm-summary-banner-check {
          width: 26px; height: 26px; border-radius: 50%; background: #10B981; color: #FFF;
          display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 800;
        }
        .sm-summary-grid { display: grid; grid-template-columns: 1.6fr 1fr; gap: 24px; }
        
        .sm-summary-card {
          background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 18px; padding: 24px;
          display: flex; flex-direction: column; gap: 20px;
        }
        .sm-summary-avatar-row { display: flex; align-items: center; gap: 16px; }
        .sm-summary-avatar {
          width: 54px; height: 54px; border-radius: 50%; background: #CCFBF1; color: #0D9488;
          display: flex; align-items: center; justify-content: center; font-size: 18px; font-weight: 800;
        }
        .sm-summary-name { font-size: 20px; font-weight: 700; color: #0F172A; }
        .sm-summary-enrolled { font-size: 12px; color: #64748B; margin-top: 2px; }

        .sm-summary-details-table { width: 100%; border-collapse: collapse; font-size: 13px; }
        .sm-summary-details-table td { padding: 10px 0; border-bottom: 1px solid #F1F5F9; }
        .sm-summary-details-table td:first-child { color: #64748B; font-weight: 600; width: 45%; }
        .sm-summary-details-table td:last-child { color: #0F172A; font-weight: 700; }
        
        .sm-summary-teal-badge { background: rgba(13, 148, 136, 0.12); color: #0D9488; font-size: 10px; font-weight: 800; padding: 3px 8px; border-radius: 4px; text-transform: uppercase; }
        .sm-summary-active-tag { background: #ECFDF5; color: #10B981; font-size: 11px; font-weight: 800; padding: 3px 8px; border-radius: 4px; }

        .sm-summary-card-actions { display: flex; gap: 12px; margin-top: 8px; }
        .sm-summary-pink-btn { background: #F43F5E; }

        .sm-summary-right-col { display: flex; flex-direction: column; gap: 16px; }
        .sm-summary-panel { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 18px; padding: 20px; display: flex; flex-direction: column; gap: 14px; }
        
        .sm-qa-action-item {
          display: flex; align-items: center; gap: 12px; background: #F8FAFC; border: 1px solid #E2E8F0;
          border-radius: 12px; padding: 14px; cursor: pointer; transition: all 0.2s;
        }
        .sm-qa-action-item:hover { border-color: #0D9488; background: #F0FDF4; }
        .sm-qa-icon { font-size: 20px; }
        .sm-qa-text { flex: 1; }
        .sm-qa-title { font-size: 13px; font-weight: 700; color: #0F172A; }
        .sm-qa-sub { font-size: 11px; color: #64748B; margin-top: 2px; }
        .sm-qa-arrow { font-size: 16px; color: #0D9488; font-weight: 800; }

        .sm-qa-toggle-item {
          display: flex; align-items: center; gap: 12px; background: #F8FAFC; border: 1px solid #E2E8F0;
          border-radius: 12px; padding: 14px;
        }
        .sm-toggle-input { width: 20px; height: 20px; accent-color: #0D9488; cursor: pointer; }

        .sm-session-stat-card {
          background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; padding: 18px;
          display: flex; flex-direction: column; gap: 4px;
        }
        .sm-ssc-label { font-size: 11px; font-weight: 700; color: #64748B; letter-spacing: 0.5px; }
        .sm-ssc-value { font-size: 32px; font-weight: 800; color: #0F172A; line-height: 1; }
        .sm-ssc-sub { font-size: 12px; color: #64748B; }

        .sm-summary-step-bar {
          display: flex; align-items: center; justify-content: center; gap: 16px;
          padding-top: 16px; border-top: 1px solid #E2E8F0;
        }
        .sm-step-item { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; color: #94A3B8; }
        .sm-step-item.done { color: #10B981; }
        .sm-step-item.active { color: #0D9488; }
        .sm-step-circle {
          width: 24px; height: 24px; border-radius: 50%; background: #E2E8F0; color: #475569;
          display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700;
        }
        .sm-step-item.done .sm-step-circle { background: #10B981; color: #FFF; }
        .sm-step-item.active .sm-step-circle { background: #0D9488; color: #FFF; }
        .sm-step-line { width: 32px; height: 2px; background: #E2E8F0; }

        /* Responsive Overrides */
        @media (max-width: 900px) {
          .sm-page {
            width: 100% !important;
            max-width: 100vw !important;
            overflow-x: hidden !important;
          }
          .sm-main {
            padding: 20px 16px !important;
            gap: 20px !important;
            margin-left: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
          }
          .sm-stats-grid {
            display: grid !important;
            grid-template-columns: repeat(4, 1fr) !important;
            gap: 8px !important;
          }
          .sm-header {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 14px !important;
          }
          .sm-actions {
            width: 100% !important;
            display: grid !important;
            grid-template-columns: repeat(2, 1fr) !important;
            gap: 8px !important;
          }
          .sm-actions button {
            width: 100% !important;
            min-width: 0 !important;
            justify-content: center !important;
          }
        }

        .sm-label-short { display: none; }
        .sm-label-full { display: inline; }
        .sm-mobile-scroll-hint { display: none; }
        .sm-mobile-cards { display: none; }
        .sm-empty-state-card {
          text-align: center;
          padding: 44px 20px;
          width: 100%;
          box-sizing: border-box;
          background: #FFFFFF;
        }

        @media (max-width: 768px) {
          .sm-label-full { display: none !important; }
          .sm-label-short { display: inline !important; }
          .sm-mobile-scroll-hint { display: none !important; }
          .sm-table { display: none !important; }
          .sm-table-card {
            background: transparent !important;
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            overflow: visible !important;
          }
          .sm-mobile-cards {
            display: flex !important;
            flex-direction: column !important;
            gap: 10px !important;
            width: 100% !important;
          }
          .sm-mobile-card {
            background: #FFFFFF !important;
            border: 1px solid #E2E8F0 !important;
            border-radius: 12px !important;
            padding: 12px !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 8px !important;
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04) !important;
            cursor: pointer !important;
          }
          .sm-mc-top {
            display: flex !important;
            align-items: flex-start !important;
            justify-content: space-between !important;
            gap: 8px !important;
          }
          .sm-mc-identity {
            display: flex !important;
            align-items: flex-start !important;
            gap: 9px !important;
            min-width: 0 !important;
            flex: 1 !important;
          }
          .sm-mc-avatar,
          .sm-mc-avatar-fallback {
            width: 36px !important;
            height: 36px !important;
            border-radius: 50% !important;
            object-fit: cover !important;
            flex-shrink: 0 !important;
          }
          .sm-mc-avatar-fallback {
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            background: linear-gradient(135deg, #0D9488 0%, #0284C7 100%) !important;
            color: #FFFFFF !important;
            font-weight: 800 !important;
            font-size: 14px !important;
          }
          .sm-mc-name {
            font-size: 14px !important;
            font-weight: 800 !important;
            color: #0F172A !important;
            line-height: 1.25 !important;
            margin-bottom: 4px !important;
          }
          .sm-mc-badges {
            display: flex !important;
            flex-wrap: wrap !important;
            gap: 4px !important;
          }
          .sm-mc-progress {
            display: flex !important;
            flex-direction: column !important;
            align-items: flex-end !important;
            gap: 2px !important;
            flex-shrink: 0 !important;
          }
          .sm-mc-meta {
            display: flex !important;
            flex-direction: column !important;
            gap: 6px !important;
            padding-top: 6px !important;
            border-top: 1px dashed #E2E8F0 !important;
          }
          .sm-mc-contact {
            display: flex !important;
            align-items: center !important;
            gap: 6px !important;
            flex-wrap: wrap !important;
          }
          .sm-mc-schedule {
            display: flex !important;
            align-items: center !important;
            gap: 6px !important;
            flex-wrap: wrap !important;
          }
          .sm-mc-actions {
            display: flex !important;
            align-items: center !important;
            gap: 6px !important;
            padding-top: 6px !important;
            border-top: 1px solid #F1F5F9 !important;
          }
          .sm-page {
            width: 100% !important;
            max-width: 100vw !important;
            overflow-x: hidden !important;
            flex-direction: column !important;
            box-sizing: border-box !important;
          }
          .sm-main {
            margin-top: 60px !important;
            padding: 12px 10px 85px 10px !important;
            gap: 12px !important;
            width: 100% !important;
            max-width: 100vw !important;
            box-sizing: border-box !important;
            overflow-x: hidden !important;
          }
          .sm-header {
            display: flex !important;
            flex-direction: column !important;
            align-items: flex-start !important;
            text-align: left !important;
            gap: 8px !important;
            width: 100% !important;
            box-sizing: border-box !important;
          }
          .sm-header-text {
            display: flex !important;
            flex-direction: column !important;
            align-items: flex-start !important;
            text-align: left !important;
            width: 100% !important;
          }
          .sm-title {
            font-size: 19px !important;
            font-weight: 800 !important;
            text-align: left !important;
            line-height: 1.2 !important;
            width: 100% !important;
          }
          .sm-sub {
            font-size: 11.5px !important;
            text-align: left !important;
            margin: 2px 0 0 0 !important;
            line-height: 1.35 !important;
            width: 100% !important;
          }
          .sm-actions {
            display: grid !important;
            grid-template-columns: repeat(2, 1fr) !important;
            gap: 6px !important;
            width: 100% !important;
            box-sizing: border-box !important;
          }
          .sm-btn-secondary,
          .sm-btn-primary {
            width: 100% !important;
            min-width: 0 !important;
            height: 38px !important;
            padding: 0 8px !important;
            font-size: 11.5px !important;
            font-weight: 700 !important;
            border-radius: 8px !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            text-align: center !important;
            white-space: nowrap !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
          }
          .sm-filters {
            display: flex !important;
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 8px !important;
            padding: 8px !important;
            border-radius: 12px !important;
            background: #FFFFFF !important;
            border: 1px solid #E2E8F0 !important;
            box-sizing: border-box !important;
            width: 100% !important;
          }
          .sm-search-wrap {
            width: 100% !important;
            height: 38px !important;
            padding: 0 10px !important;
            gap: 8px !important;
            background: #F8FAFC !important;
            border: 1.5px solid #CBD5E1 !important;
            border-radius: 8px !important;
            box-sizing: border-box !important;
            flex: none !important;
          }
          .sm-search-input {
            font-size: 12px !important;
            color: #0F172A !important;
          }
          .sm-dropdowns-row {
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            gap: 6px !important;
            width: 100% !important;
            box-sizing: border-box !important;
          }
          .sm-select-wrap {
            width: 100% !important;
            min-width: 0 !important;
            display: flex !important;
            box-sizing: border-box !important;
          }
          .sm-select {
            width: 100% !important;
            min-width: 0 !important;
            height: 36px !important;
            padding: 0 8px !important;
            font-size: 11px !important;
            font-weight: 600 !important;
            border-radius: 8px !important;
            border: 1.5px solid #CBD5E1 !important;
            box-sizing: border-box !important;
            text-overflow: ellipsis !important;
            white-space: nowrap !important;
            overflow: hidden !important;
          }
          .sm-stats-grid {
            display: grid !important;
            grid-template-columns: repeat(4, 1fr) !important;
            gap: 5px !important;
            width: 100% !important;
            box-sizing: border-box !important;
          }
          .sm-stat-card {
            min-height: 50px !important;
            height: auto !important;
            min-width: 0 !important;
            border-radius: 8px !important;
            border: 1.5px solid #E2E8F0 !important;
            padding: 4px 2px !important;
            display: flex !important;
            flex-direction: column !important;
            align-items: center !important;
            justify-content: center !important;
            gap: 2px !important;
            background: #FFFFFF !important;
            box-sizing: border-box !important;
          }
          .sm-stat-breakdown {
            font-size: 7.5px !important;
            gap: 3px !important;
            padding: 0 2px !important;
            margin-top: 1px !important;
          }
          .sm-bd-sep {
            display: none !important;
          }
          .sm-stat-value {
            font-size: 16px !important;
            font-weight: 800 !important;
            line-height: 1 !important;
          }
          .sm-stat-label {
            font-size: 8px !important;
            font-weight: 700 !important;
            letter-spacing: 0 !important;
            text-transform: uppercase !important;
            white-space: nowrap !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
            max-width: 100% !important;
            text-align: center !important;
          }
          .sm-table-container {
            overflow-x: auto !important;
            -webkit-overflow-scrolling: touch !important;
            border-radius: 12px !important;
            width: 100% !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
            border: 1px solid #E2E8F0 !important;
            background: #FFFFFF !important;
          }
          .sm-table {
            min-width: 680px !important;
            width: 100% !important;
          }
          .sm-table th {
            padding: 12px 10px !important;
            font-size: 10px !important;
            white-space: nowrap !important;
          }
          .sm-table td {
            padding: 10px !important;
            font-size: 11.5px !important;
          }

          /* Modal Responsiveness */
          .sm-modal-overlay {
            padding: 8px !important;
            align-items: flex-end !important;
          }
          .sm-modal {
            width: 100% !important;
            max-width: 100% !important;
            padding: 18px 14px !important;
            margin: 0 !important;
            max-height: 92vh !important;
            border-radius: 20px 20px 0 0 !important;
            box-sizing: border-box !important;
          }
          .sm-tab-cards-grid {
            grid-template-columns: 1fr !important;
            gap: 6px !important;
            margin-bottom: 14px !important;
          }
          .sm-tab-card {
            padding: 10px 12px !important;
          }
          .sm-single-layout {
            display: flex !important;
            flex-direction: column !important;
            gap: 14px !important;
          }
          .sm-grid-2 {
            grid-template-columns: 1fr !important;
            gap: 10px !important;
          }
          .sm-requirements-box {
            padding: 14px !important;
          }
          .sm-modal-form {
            gap: 12px !important;
          }
          .sm-modal-actions {
            flex-direction: column-reverse !important;
            gap: 8px !important;
          }
          .sm-modal-actions button {
            width: 100% !important;
            height: 40px !important;
          }
          .sm-bulk-table-wrap {
            overflow-x: auto !important;
            -webkit-overflow-scrolling: touch !important;
          }
          .sm-csv-layout {
            grid-template-columns: 1fr !important;
            gap: 14px !important;
          }
        }

        @media (max-width: 480px) {
          .sm-main {
            padding: 10px 6px 85px 6px !important;
            gap: 10px !important;
          }
          .sm-actions {
            grid-template-columns: repeat(2, 1fr) !important;
            gap: 5px !important;
          }
          .sm-btn-secondary,
          .sm-btn-primary {
            height: 36px !important;
            font-size: 11px !important;
            padding: 0 4px !important;
          }
          .sm-title {
            font-size: 18px !important;
          }
          .sm-sub {
            font-size: 11px !important;
          }
          .sm-stats-grid {
            grid-template-columns: repeat(4, 1fr) !important;
            gap: 4px !important;
          }
          .sm-stat-card {
            height: 48px !important;
            padding: 3px 1px !important;
          }
          .sm-stat-value {
            font-size: 15px !important;
          }
          .sm-stat-label {
            font-size: 7.5px !important;
          }
        }
      `}</style>
    </div>
  );
};

export default StudentsManagement;
