import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

const API = import.meta.env.VITE_API_URL || '';

const safeJson = async (res) => {
  try {
    return await res.json();
  } catch (e) {
    return { detail: `Server response error (${res.status || 'unknown'}). Please try again in a few moments.` };
  }
};


const calculateAge = (dobString) => {
  if (!dobString) return '';
  try {
    const today = new Date();
    const birthDate = new Date(dobString);
    if (isNaN(birthDate.getTime())) return '';
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
    return age >= 0 ? age : 0;
  } catch (e) {
    return '';
  }
};

const AuthPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite');
  const rawInviteCode = searchParams.get('invite_code');
  const inviteCode = rawInviteCode ? rawInviteCode.trim().replace(/\/+$/, '') : null;
  const rawBookingRef = searchParams.get('booking_ref');
  const bookingRef = rawBookingRef ? rawBookingRef.trim() : null;
  const rawSchool = searchParams.get('school');
  const urlSchool = rawSchool ? rawSchool.trim().replace(/\/+$/, '') : null;
  const urlCoach = searchParams.get('coach');
  const urlCoachId = searchParams.get('coach_id');
  const [inviteData, setInviteData] = useState(null);
  const [inviteLoading, setInviteLoading] = useState(!!inviteToken);
  const [inviteError, setInviteError] = useState('');
  const [schoolInviteData, setSchoolInviteData] = useState(null);
  const [schoolInviteLoading, setSchoolInviteLoading] = useState(!!inviteCode);
  const [schoolInviteError, setSchoolInviteError] = useState('');
  const [isLogin, setIsLogin] = useState(!inviteToken && !inviteCode && !urlSchool && !bookingRef); // default to register when school, invite, or paid booking in URL
  const isInviteRoleLocked = !!(inviteCode || inviteToken || bookingRef || schoolInviteData || searchParams.get('invite_code') || searchParams.get('invite'));
  const [role, setRole] = useState('athlete');
  const [loginRole, setLoginRole] = useState('athlete');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const activeInviteError = inviteError || schoolInviteError || (
    schoolInviteData && (!schoolInviteData.valid || schoolInviteData.remaining <= 0 || (schoolInviteData.used_count || 0) > 0)
      ? (schoolInviteData.detail || `This invite link has already been used. Each invite link is valid for 1 primary account registration with accompanying guests only. Please request a new invite link from ${schoolInviteData.school || 'the school'}.`)
      : ''
  );

  // Strictly enforce Student role when coming via any invite link
  useEffect(() => {
    if (isInviteRoleLocked && role !== 'athlete') {
      setRole('athlete');
    }
  }, [isInviteRoleLocked, role]);

  // Saved device accounts (Only populated when real users save accounts on this device)
  const [savedAccounts, setSavedAccounts] = useState(() => {
    try {
      localStorage.removeItem('savedAccounts'); // Clear any cached demo accounts
      return [];
    } catch (e) {
      return [];
    }
  });

  // Google SSO modal
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');
  const [customGoogleMode, setCustomGoogleMode] = useState(false);

  // Registration OTP states
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // Password Visibility Toggles
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Forgot Password states
  const [forgotStep, setForgotStep] = useState(0); // 0=none, 1=email, 2=otp, 3=new password
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Explicit separate states for login vs signup passwords to strictly prevent browser auto-fill bleeding
  const [loginPassword, setLoginPassword] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [isManualDuration, setIsManualDuration] = useState(false);
  const [schoolSlots, setSchoolSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  // 7-Day Account Deletion Retention & Restoration
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [pendingDeletionData, setPendingDeletionData] = useState(null);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const [restoreSuccessModal, setRestoreSuccessModal] = useState({
    isOpen: false,
    message: '',
    token: null,
    user: null
  });

  // Previous Account Pending Deletion Notification Modal on Signup
  const [showPreviousAccountModal, setShowPreviousAccountModal] = useState(false);
  const [previousAccountPendingData, setPreviousAccountPendingData] = useState(null);
  const [purgeLoading, setPurgeLoading] = useState(false);


  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    dob: '',
    age: '',
    gender: '',
    level: 'Beginner',
    stance: '',
    swimming_ability: 'Swimmer',
    specializations: [],
    rates: '',
    location: '',
    school: '',
    schoolLocation: '',
    phone: '',
    whatsapp_number: '',
    course_duration: '',
    start_date: '',
    session_time: '',
    reminder_preference: '',
    guests_count: '',
    certifications: '',
    languages: '',
    bio: '',
  });

  const [schoolsList, setSchoolsList] = useState([]);
  const [schoolsData, setSchoolsData] = useState([]);

  const getSchoolLocation = (schoolName) => {
    if (!schoolName || schoolName === 'Individual / Freelance Coach') return '';
    const clean = schoolName.toLowerCase().trim();
    const found = schoolsData.find(s => (s.name || '').toLowerCase().trim() === clean);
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

  const isCoachSchoolAffiliated = role === 'coach' && Boolean(formData.school) && formData.school !== 'Individual / Freelance Coach';

  // Ensure signup passwords are blank whenever switching to registration
  useEffect(() => {
    if (!isLogin) {
      setSignupPassword('');
      setSignupConfirmPassword('');
      setFormData(prev => ({ ...prev, password: '', confirmPassword: '' }));
    }
  }, [isLogin]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown(c => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  // Auto-fill school and land directly on Student Registration when opening via ?school=...
  useEffect(() => {
    const urlSchool = searchParams.get('school');
    if (urlSchool && !inviteCode && !bookingRef) {
      setSignupPassword('');
      setSignupConfirmPassword('');
      setFormData(prev => ({ ...prev, school: urlSchool, password: '', confirmPassword: '' }));
      setSchoolsList(prev => Array.from(new Set([urlSchool, ...prev])));
      setRole('athlete');
      setOtpVerified(false);
      setOtpSent(false);
      setIsLogin(false);
    }
  }, [searchParams, inviteCode, bookingRef]);

  // Auto-fill and lock paid booking details when redirected after Checkout Payment (?booking_ref=...)
  useEffect(() => {
    if (!bookingRef) return;
    try {
      const raw = localStorage.getItem(`athnex_paid_booking_${bookingRef}`);
      if (!raw) return;
      const paid = JSON.parse(raw);
      if (!paid) return;

      const qty = Math.max(1, Number(paid.quantity) || 1);
      const lockedGuests = Math.max(0, qty - 1);
      const cleanSlotTime = String(paid.timeSlot || '').replace(/\s*\(\d+m\)\s*/i, '').trim();
      const extraParticipants = Array.isArray(paid.participants) ? paid.participants.slice(1) : [];
      const firstLevel = (Array.isArray(paid.participants) && paid.participants[0]?.level) || 'Beginner';

      setSchoolInviteData({
        valid: true,
        remaining: 1,
        used_count: 0,
        isPaidBooking: true,
        booking_ref: paid.ref,
        total: paid.total,
        serviceName: paid.serviceName,
        school: paid.schoolName || urlSchool || '',
        start_date: paid.date || '',
        session_time: cleanSlotTime,
        max_count: qty,
        locked_guests: lockedGuests,
      });

      setFormData(prev => ({
        ...prev,
        name: paid.guestName || prev.name,
        email: paid.guestEmail || prev.email,
        whatsapp_number: paid.guestPhone || prev.whatsapp_number,
        school: paid.schoolName || urlSchool || prev.school,
        level: firstLevel,
        start_date: paid.date || prev.start_date,
        session_time: cleanSlotTime || prev.session_time || '',
        guests_count: lockedGuests,
        guests_details: Array.from({ length: lockedGuests }).map((_, i) => ({
          name: extraParticipants[i]?.name || '',
          whatsapp_number: '',
          email: '',
        })),
        password: '',
        confirmPassword: '',
      }));

      if (paid.schoolName) setSchoolsList(prev => Array.from(new Set([paid.schoolName, ...prev])));
      setIsLogin(false);
      setRole('athlete');
      setOtpVerified(false);
      setOtpSent(false);
    } catch {
      // ignore invalid booking payload
    }
  }, [bookingRef, urlSchool]);

  // Fetch school batch invite info if invite_code present in URL
  useEffect(() => {
    if (bookingRef) return;
    if (!inviteCode) {
      setSchoolInviteData(null);
      setSchoolInviteError('');
      setSchoolInviteLoading(false);
      return;
    }
    setSchoolInviteLoading(true);
    setSchoolInviteError('');
    setSchoolInviteData(null); // Reset previous invite data immediately so stale data is never shown
    setIsLogin(false);
    setRole('athlete');
    setOtpVerified(false);
    setOtpSent(false);

    const cleanCode = inviteCode.trim().replace(/\/+$/, '');
    fetch(`${API}/api/school-invites/${cleanCode}`)
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (data && (data.valid || data.remaining !== undefined)) {
          const isAlreadyUsed = (data.used_count > 0) || !data.valid || (data.remaining !== undefined && data.remaining <= 0);
          const safeData = {
            ...data,
            valid: !isAlreadyUsed,
            remaining: isAlreadyUsed ? 0 : data.max_count
          };
          setSchoolInviteData(safeData);
          const lockedSchool = data.school || urlSchool || '';
          const rawCourse = searchParams.get('course_duration') || '';
          const lockedCourse = data.course_duration || (rawCourse ? rawCourse.trim().replace(/\/+$/, '') : '');
          const rawParamStart = searchParams.get('start_date') || '';
          const lockedStartDate = data.start_date || (rawParamStart ? rawParamStart.trim().replace(/\/+$/, '') : '');
          const rawParamSession = searchParams.get('session_time') || '';
          const lockedSessionTime = data.session_time || (rawParamSession ? rawParamSession.trim().replace(/\/+$/, '') : '');
          const lockedGuests = data.locked_guests !== undefined ? data.locked_guests : Math.max(0, (data.max_count || 1) - 1);
          setFormData(prev => ({
            ...prev,
            school: lockedSchool,
            course_duration: lockedCourse || prev.course_duration,
            start_date: lockedStartDate || prev.start_date,
            session_time: lockedSessionTime || prev.session_time || '',
            guests_count: lockedGuests,
            guests_details: Array.from({ length: lockedGuests }).map((_, i) => (prev.guests_details || [])[i] || { name: '', whatsapp_number: '', email: '' }),
            password: '',
            confirmPassword: '',
          }));
          if (lockedSchool) setSchoolsList(prev => Array.from(new Set([lockedSchool, ...prev])));
          if (isAlreadyUsed) {
            setSchoolInviteError(data.detail || 'This invite link has already been used. Each invite link is valid for 1 primary account registration only.');
          }
        } else {
          setSchoolInviteData(null);
          setSchoolInviteError(data.detail || 'Invalid or expired invite link.');
        }
      })
      .catch((err) => {
        console.error('Error verifying invite link:', err);
        setSchoolInviteData(null);
        setSchoolInviteError('Could not verify invite link. Please check your internet connection.');
      })
      .finally(() => setSchoolInviteLoading(false));
  }, [inviteCode, urlSchool]);

  const formatSlotDisplayTime = (slot) => {
    if (!slot) return '';
    const raw = typeof slot === 'string' ? slot : (slot.time || slot.startTime || '');
    if (!raw) return '';
    const startPart = String(raw).split(/\s*[-–—to]+\s*/i)[0].trim();
    const m = startPart.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (!m) return startPart;
    const [_, hStr, mStr, meridiem] = m;
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(hStr)}:${mStr} ${(meridiem || 'AM').toUpperCase()}`;
  };

  // Fetch school schedule session slots for selected date
  useEffect(() => {
    const targetSchool = (schoolInviteData?.school) || formData.school;
    const effectiveStartDate = (schoolInviteData?.start_date || searchParams.get('start_date')) || formData.start_date;
    if (!targetSchool || targetSchool.toLowerCase() === 'school admin' || targetSchool.toLowerCase() === 'super admin') {
      return;
    }

    let isCancelled = false;
    setLoadingSlots(true);
    const queryParams = new URLSearchParams();
    queryParams.set('school_name', targetSchool);
    if (effectiveStartDate) queryParams.set('date', effectiveStartDate);

    fetch(`${API}/api/session-slots?${queryParams.toString()}`)
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (isCancelled) return;
        const fallbackSlots = [
          { time: '06:30 AM', duration: '120' },
          { time: '09:30 AM', duration: '120' },
          { time: '02:00 PM', duration: '120' }
        ];
        let available = fallbackSlots;
        if (data && data.status === 'success' && Array.isArray(data.slots) && data.slots.length > 0) {
          const active = data.slots.filter(s => s.active !== false);
          if (active.length > 0) available = active;
        }
        setSchoolSlots(available);
        if (!schoolInviteData?.session_time && !searchParams.get('session_time')) {
          setFormData(prev => {
            if (prev.session_time) {
              const matches = available.some(s => formatSlotDisplayTime(s) === prev.session_time || s.time === prev.session_time);
              if (matches) return prev;
            }
            return { ...prev, session_time: formatSlotDisplayTime(available[0]) };
          });
        }
      })
      .catch(() => {
        if (!isCancelled) {
          const fallback = [
            { time: '06:30 AM', duration: '120' },
            { time: '09:30 AM', duration: '120' },
            { time: '02:00 PM', duration: '120' }
          ];
          setSchoolSlots(fallback);
          if (!schoolInviteData?.session_time && !searchParams.get('session_time')) {
            setFormData(prev => prev.session_time ? prev : { ...prev, session_time: formatSlotDisplayTime(fallback[0]) });
          }
        }
      })
      .finally(() => {
        if (!isCancelled) setLoadingSlots(false);
      });

    return () => { isCancelled = true; };
  }, [schoolInviteData?.school, formData.school, schoolInviteData?.start_date, searchParams, formData.start_date]);

  // Always fetch all registered surf schools for dropdown options on load
  useEffect(() => {
    fetch(`${API}/api/schools`)
      .then(r => (r.ok ? r.json() : []))
      .then(data => {
        const deletedIds = new Set(JSON.parse(localStorage.getItem('deleted_school_ids') || '[]').map(String));
        const deletedNames = new Set(JSON.parse(localStorage.getItem('deleted_school_names') || '[]').map(n => String(n).toLowerCase().trim()));
        const deletedEmails = new Set(JSON.parse(localStorage.getItem('deleted_school_emails') || '[]').map(e => String(e).toLowerCase().trim()));

        let validSchools = [];
        let validNames = [];
        if (Array.isArray(data)) {
          validSchools = data.filter(s => {
            if (!s) return false;
            if (s.id && deletedIds.has(String(s.id))) return false;
            if (s.name && deletedNames.has(String(s.name).toLowerCase().trim())) return false;
            return true;
          });
          validNames = validSchools.map(s => s.name).filter(Boolean);
        }

        setSchoolsData(validSchools);
        const uniqueSchools = Array.from(new Set(validNames));
        setSchoolsList(uniqueSchools);
      })
      .catch(() => {
        setSchoolsData([]);
        setSchoolsList([]);
      });
  }, []);

  // When school changes for coach, sync and lock location to school's location
  useEffect(() => {
    if (role === 'coach') {
      if (formData.school && formData.school !== 'Individual / Freelance Coach') {
        const schoolLoc = getSchoolLocation(formData.school);
        if (schoolLoc && formData.location !== schoolLoc) {
          setFormData(prev => ({ ...prev, location: schoolLoc }));
        }
      }
    }
  }, [role, formData.school, schoolsData]);

  // Fetch invite info if token present in URL
  useEffect(() => {
    if (!inviteToken) return;
    setInviteLoading(true);
    fetch(`${API}/api/invite/${inviteToken}`)
      .then(r => (r.ok ? r.json() : { valid: false }))
      .then(data => {
        if (data.valid) {
          setInviteData(data);
          const urlSchool = searchParams.get('school');
          const finalSchool = data.school_name || urlSchool || '';
          setFormData(prev => ({
            ...prev,
            email: data.email || prev.email,
            name: data.name || prev.name,
            school: finalSchool,
          }));
          setSchoolsList(prev => Array.from(new Set([finalSchool, ...prev])));
          setOtpSent(true);
          setOtpVerified(true); // skip OTP for pre-invited specific students
          setIsLogin(false);
        } else {
          setInviteError(data.detail || 'Invalid invite link.');
        }
      })
      .catch(() => setInviteError('Could not load invite. Please try a fresh link.'))
      .finally(() => setInviteLoading(false));
  }, [inviteToken]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    let next = { ...formData, [name]: value };
    if (name === 'dob') next.age = calculateAge(value);
    if (name === 'phone') {
      next.phone = value;
      next.whatsapp_number = value;
    }
    if (name === 'whatsapp_number') {
      next.phone = value;
      next.whatsapp_number = value;
    }
    setFormData(next);
  };

  const handleGuestChange = (index, field, value) => {
    setFormData(prev => {
      const guests = [...(prev.guests_details || [])];
      while (guests.length <= index) {
        guests.push({ name: '', whatsapp_number: '', email: '' });
      }
      guests[index] = { ...guests[index], [field]: value };
      return { ...prev, guests_details: guests };
    });
  };

  const handleCheckboxChange = (spec) => {
    const specs = [...formData.specializations];
    setFormData({
      ...formData,
      specializations: specs.includes(spec) ? specs.filter(s => s !== spec) : [...specs, spec]
    });
  };

  const removeSavedAccount = (e, emailToRemove) => {
    e.stopPropagation();
    const updated = savedAccounts.filter(a => a.email.toLowerCase() !== emailToRemove.toLowerCase());
    setSavedAccounts(updated);
    localStorage.setItem('savedAccounts', JSON.stringify(updated));
  };

  // ── OpenStreetMap Location Auto-Suggest ────────────────────────────
  const POPULAR_LOCATIONS = [
    'Dapoli, Maharashtra',
    'Mulki, Karnataka',
    'Mangalore, Karnataka',
    'Kovalam, Chennai, Tamil Nadu',
    'Mahabalipuram, Tamil Nadu',
    'Varkala, Kerala',
    'Gokarna, Karnataka',
    'Goa, India',
    'Pondicherry, India',
    'Puri, Odisha',
    'Visakhapatnam, Andhra Pradesh',
    'Alappuzha, Kerala',
    'Kochi, Kerala',
    'Kozhikode, Kerala',
    'Kannur, Kerala',
    'Udupi, Karnataka',
    'Kanyakumari, Tamil Nadu',
    'Rameswaram, Tamil Nadu',
    'Manapad, Tamil Nadu',
    'Trivandrum, Kerala',
    'Tiruchirappalli, Tamil Nadu',
    'Trincomalee, Sri Lanka',
    'Mumbai, Maharashtra',
    'Bengaluru, Karnataka',
    'Chennai, Tamil Nadu',
    'Andaman and Nicobar Islands',
    'Lakshadweep'
  ];

  const formatNominatimItem = (item) => {
    if (!item) return '';
    const addr = item.address || {};
    const city = addr.city || addr.town || addr.village || addr.municipality || addr.suburb || addr.county || item.name;
    const state = addr.state || addr.region || '';
    const country = addr.country || '';
    const parts = [city, state, country].filter(Boolean);
    if (parts.length >= 2) {
      return Array.from(new Set(parts)).slice(0, 3).join(', ');
    }
    if (item.display_name) {
      const dParts = item.display_name.split(',').map(s => s.trim()).filter(Boolean);
      return dParts.slice(0, 3).join(', ');
    }
    return item.name || '';
  };

  const [schoolLocSuggestions, setSchoolLocSuggestions] = useState([]);
  const [showSchoolLocDropdown, setShowSchoolLocDropdown] = useState(false);
  const [schoolLocSearching, setSchoolLocSearching] = useState(false);
  const schoolLocDebounceTimer = useRef(null);
  const schoolLocContainerRef = useRef(null);

  const [coachLocSuggestions, setCoachLocSuggestions] = useState([]);
  const [showCoachLocDropdown, setShowCoachLocDropdown] = useState(false);
  const [coachLocSearching, setCoachLocSearching] = useState(false);
  const coachLocDebounceTimer = useRef(null);
  const coachLocContainerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (schoolLocContainerRef.current && !schoolLocContainerRef.current.contains(e.target)) {
        setShowSchoolLocDropdown(false);
      }
      if (coachLocContainerRef.current && !coachLocContainerRef.current.contains(e.target)) {
        setShowCoachLocDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSchoolLocationChange = (val) => {
    setFormData(prev => ({ ...prev, schoolLocation: val }));
    if (!val || val.trim().length === 0) {
      setSchoolLocSuggestions(POPULAR_LOCATIONS.slice(0, 6));
      setShowSchoolLocDropdown(true);
      return;
    }

    const query = val.trim().toLowerCase();
    const localMatches = POPULAR_LOCATIONS.filter(loc => loc.toLowerCase().includes(query));
    setSchoolLocSuggestions(localMatches);
    setShowSchoolLocDropdown(true);

    if (schoolLocDebounceTimer.current) {
      clearTimeout(schoolLocDebounceTimer.current);
    }

    if (val.trim().length >= 2) {
      schoolLocDebounceTimer.current = setTimeout(async () => {
        try {
          setSchoolLocSearching(true);
          const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(val.trim())}&addressdetails=1&limit=8`, {
            headers: { 'Accept': 'application/json' }
          });
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data)) {
              const apiSuggestions = data.map(formatNominatimItem).filter(Boolean);
              const combined = Array.from(new Set([...localMatches, ...apiSuggestions]));
              setSchoolLocSuggestions(combined.slice(0, 8));
              setShowSchoolLocDropdown(true);
            }
          }
        } catch (err) {
          // Keep local matches if offline
        } finally {
          setSchoolLocSearching(false);
        }
      }, 250);
    }
  };

  const selectSchoolLocation = (loc) => {
    setFormData(prev => ({ ...prev, schoolLocation: loc }));
    setShowSchoolLocDropdown(false);
  };

  const handleCoachLocationChange = (val) => {
    setFormData(prev => ({ ...prev, location: val }));
    if (!val || val.trim().length === 0) {
      setCoachLocSuggestions(POPULAR_LOCATIONS.slice(0, 6));
      setShowCoachLocDropdown(true);
      return;
    }

    const query = val.trim().toLowerCase();
    const localMatches = POPULAR_LOCATIONS.filter(loc => loc.toLowerCase().includes(query));
    setCoachLocSuggestions(localMatches);
    setShowCoachLocDropdown(true);

    if (coachLocDebounceTimer.current) {
      clearTimeout(coachLocDebounceTimer.current);
    }

    if (val.trim().length >= 2) {
      coachLocDebounceTimer.current = setTimeout(async () => {
        try {
          setCoachLocSearching(true);
          const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(val.trim())}&addressdetails=1&limit=8`, {
            headers: { 'Accept': 'application/json' }
          });
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data)) {
              const apiSuggestions = data.map(formatNominatimItem).filter(Boolean);
              const combined = Array.from(new Set([...localMatches, ...apiSuggestions]));
              setCoachLocSuggestions(combined.slice(0, 8));
              setShowCoachLocDropdown(true);
            }
          }
        } catch (err) {
          // Keep local matches if offline
        } finally {
          setCoachLocSearching(false);
        }
      }, 250);
    }
  };

  const selectCoachLocation = (loc) => {
    setFormData(prev => ({ ...prev, location: loc }));
    setShowCoachLocDropdown(false);
  };

  const [pendingApprovalUser, setPendingApprovalUser] = useState(null);

  const checkApprovalStatus = async () => {
    if (!pendingApprovalUser) return;
    setErrorMsg('');
    try {
      const studentEmail = pendingApprovalUser.email?.toLowerCase();

      // 1. First check remote backend API (server database)
      let isApprovedOnServer = false;
      let serverStudentId = null;
      let serverInstructorId = null;

      try {
        const res = await fetch(`${API}/api/auth/check-approval?email=${encodeURIComponent(studentEmail)}`);
        if (res.ok) {
          const data = await safeJson(res);
          if (data.is_approved) {
            isApprovedOnServer = true;
            serverStudentId = data.student_id;
            serverInstructorId = data.instructor_id;
          }
        }
      } catch (err) {
        console.warn('Backend API unreachable, checking local cache', err);
      }

      // 2. Check local storage cache fallback
      const savedReqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
      const currentReq = savedReqs.find(r => (r.student_email || r.email)?.toLowerCase() === studentEmail);
      const isApprovedInLocal = currentReq && currentReq.status === 'approved';

      const isApproved = isApprovedOnServer || isApprovedInLocal;

      if (isApproved) {
        // Sync local storage so subsequent local checks pass
        try {
          const updatedReqs = savedReqs.map(r => 
            (r.student_email || r.email)?.toLowerCase() === studentEmail ? { ...r, status: 'approved' } : r
          );
          if (!savedReqs.some(r => (r.student_email || r.email)?.toLowerCase() === studentEmail)) {
            updatedReqs.push({ student_email: studentEmail, email: studentEmail, status: 'approved' });
          }
          localStorage.setItem('school_join_requests', JSON.stringify(updatedReqs));
        } catch (e) {}

        const approvedUser = { ...pendingApprovalUser, approval_status: 'approved' };
        if (serverStudentId) approvedUser.student_id = serverStudentId;
        if (serverInstructorId) approvedUser.instructor_id = serverInstructorId;

        const schoolNameStr = typeof approvedUser.school === 'string'
          ? approvedUser.school
          : (approvedUser.school?.name || approvedUser.school_name || '');
        const activeTok = sessionStorage.getItem('token') || localStorage.getItem('token') || 'session_active_token';
        sessionStorage.setItem('token', activeTok);
        sessionStorage.setItem('user', JSON.stringify(approvedUser));
        localStorage.setItem('token', activeTok);
        localStorage.setItem('user', JSON.stringify(approvedUser));
        sessionStorage.setItem('activeSchool', JSON.stringify({
          name: schoolNameStr,
          owner: approvedUser.name,
          email: approvedUser.email,
        }));
        localStorage.setItem('activeSchool', JSON.stringify({
          name: schoolNameStr,
          owner: approvedUser.name,
          email: approvedUser.email,
        }));
        setPendingApprovalUser(null);
        if (approvedUser.role === 'coach') {
          navigate(`/instructors/${serverInstructorId || approvedUser.instructor_id || approvedUser.id || 1}`);
        } else {
          navigate(`/students/${serverStudentId || approvedUser.student_id || approvedUser.id || 1}`);
        }
      } else {
        const pendingSchoolName = typeof pendingApprovalUser.school === 'string'
          ? pendingApprovalUser.school
          : (pendingApprovalUser.school?.name || 'your selected Surf School');
        setErrorMsg(`⏳ Your join request to "${pendingSchoolName}" is STILL PENDING approval from the School Admin.`);
      }
    } catch (e) {
      setErrorMsg('Could not verify status. Please try again.');
    }
  };


  const handleAuthSuccess = (token, user) => {
    sessionStorage.setItem('token', token);
    sessionStorage.setItem('user', JSON.stringify(user));
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    try {
      const existingSaved = JSON.parse(localStorage.getItem('savedAccounts') || '[]');
      const filtered = existingSaved.filter(a => a.email && a.email.toLowerCase() !== user.email.toLowerCase());
      const updatedAccounts = [{
        name: user.name && user.name !== 'System Admin' ? user.name : 'School Admin',
        email: user.email.toLowerCase(),
        role: user.role === 'admin' ? 'School Admin' : (user.role || 'athlete'),
        school: user.school || formData.school || '',
        image: user.image || '',
        approval_status: (user.role === 'admin' || user.role === 'superadmin') ? 'approved' : (user.approval_status || (inviteToken ? 'approved' : ((user.school || formData.school) ? 'pending' : 'approved'))),
        whatsapp_number: formData.whatsapp_number || '',
        start_date: formData.start_date || new Date().toISOString().split('T')[0],
        session_time: formData.session_time || '',
        lastLogin: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      }, ...filtered];
      localStorage.setItem('savedAccounts', JSON.stringify(updatedAccounts));
      setSavedAccounts(updatedAccounts);

      if (user.role === 'athlete' || role === 'athlete') {
        const mockStudents = JSON.parse(localStorage.getItem('mock_students_data') || '[]');
        const filteredMock = mockStudents.filter(m => (m.email || '').toLowerCase() !== user.email.toLowerCase());
        filteredMock.unshift({
          id: user.student_id || user.id || Date.now(),
          name: user.name,
          email: user.email.toLowerCase(),
          role: 'athlete',
          school: user.school || formData.school || '',
          approval_status: (user.role === 'admin' || user.role === 'superadmin') ? 'approved' : (user.approval_status || (inviteToken ? 'approved' : ((user.school || formData.school) ? 'pending' : 'approved'))),
          whatsapp_number: formData.whatsapp_number || '',
          start_date: formData.start_date || new Date().toISOString().split('T')[0],
          session_time: formData.session_time || '',
        });
        localStorage.setItem('mock_students_data', JSON.stringify(filteredMock));
      }
    } catch (e) {}

    // Check if coach or student approval is pending (only for direct signups without invite link)
    let isApprovedInStorage = false;
    try {
      const savedReqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
      const currentReq = savedReqs.find(r => (r.student_email || r.email)?.toLowerCase() === user.email?.toLowerCase());
      if (currentReq && currentReq.status === 'approved') {
        isApprovedInStorage = true;
      }
    } catch (e) {}

    // All roles (Athlete, Coach, Admin, Super Admin) navigate directly into their portal/dashboard upon signup & login.
    // If approval is pending, students and coaches see their pending approval banner inside their profile page.

    const userSchName = (typeof user.school_name === 'string' ? user.school_name : user.school_name?.name)
      || (typeof user.school === 'string' ? user.school : user.school?.name)
      || (user.school_details?.name)
      || (formData.school && formData.school.trim());

    const activeSchoolName = (userSchName && userSchName.toLowerCase() !== 'school admin')
      ? userSchName
      : (formData.school && formData.school.trim() ? formData.school.trim() : (user.role === 'coach' && !user.is_head_coach ? 'Coach Portal' : (userSchName || '')));

    const activeSchoolLocation = user.school_location || user.location || user.school_details?.city || formData.schoolLocation || '';

    const schoolPayload = {
      name: activeSchoolName,
      owner: user.name || formData.name,
      email: user.email || formData.email,
      city: activeSchoolLocation,
      location: activeSchoolLocation
    };
    sessionStorage.setItem('activeSchool', JSON.stringify(schoolPayload));
    localStorage.setItem('activeSchool', JSON.stringify(schoolPayload));
    try {
      const redir = new URLSearchParams(window.location.search).get('redirect') || '';
      if (redir.startsWith('/') && !redir.startsWith('//')) {
        navigate(redir, { replace: true });
        return;
      }
    } catch {
      // ignore
    }
    if (user.role === 'athlete') navigate(`/students/${user.student_code || user.student_id || user.id || 1}`);
    else if (user.role === 'coach' && !user.is_head_coach) navigate(`/instructors/${user.instructor_code || user.instructor_id || user.id || 1}`);
    else navigate('/dashboard');
  };


  // ── Login ──────────────────────────────────────────────────────────────────
  const handleLoginSubmit = async (e) => {
    e && e.preventDefault();
    setErrorMsg(''); setSuccessMsg('');
    const pwd = loginPassword || formData.password;
    if (!formData.email.trim() || !pwd) {
      setErrorMsg('Please enter email and password.'); return;
    }
    setLoading(true);
    try {
      const payload = {
        email: formData.email.toLowerCase().trim(),
        password: pwd
      };
      const res = await fetch(`${API}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await safeJson(res);
      if (res.ok) {
        if (data.status === 'pending_deletion' || data.pending_deletion) {
          setPendingDeletionData({
            days_remaining: data.days_remaining,
            deletion_scheduled_at: data.deletion_scheduled_at,
            email: data.email,
            password: pwd,
            name: data.name || data.email,
            role: data.role || role
          });
          setShowRestoreModal(true);
          return;
        }
        handleAuthSuccess(data.token, data.user);
      } else {
        setErrorMsg(data.detail || 'Incorrect email or password.');
      }
    } catch (err) {
      setErrorMsg('Login request failed. Please try again.');
    } finally { setLoading(false); }
  };

  // ── Account Retention & Restoration (Within 7-Day Window) ───────────────────
  const handleRestoreAccount = async () => {
    if (!pendingDeletionData) return;
    setRestoreLoading(true);
    setRestoreError('');
    try {
      const res = await fetch(`${API}/api/users/restore-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: pendingDeletionData.email,
          password: pendingDeletionData.password,
          role: pendingDeletionData.role
        })
      });
      const data = await safeJson(res);
      if (res.ok) {
        setShowRestoreModal(false);
        setPendingDeletionData(null);
        setRestoreSuccessModal({
          isOpen: true,
          message: data.message || 'Welcome back! Your account has been retained and all your data is safely restored.',
          token: data.token,
          user: data.user
        });
      } else {
        setRestoreError(data.detail || 'Failed to restore account.');
      }
    } catch (err) {
      setRestoreError('Network error while restoring account. Please try again.');
    } finally {
      setRestoreLoading(false);
    }
  };

  const handleProceedAfterRestore = () => {
    if (restoreSuccessModal.token && restoreSuccessModal.user) {
      const { token, user } = restoreSuccessModal;
      setRestoreSuccessModal({ isOpen: false, message: '', token: null, user: null });
      handleAuthSuccess(token, user);
    }
  };


  // ── Registration OTP ───────────────────────────────────────────────────────
  const sendOTP = async (isResend = false, purgePrevious = false) => {
    setErrorMsg(''); setSuccessMsg('');
    if (activeInviteError) {
      setErrorMsg(activeInviteError);
      return;
    }
    if (!formData.email.trim()) { setErrorMsg('Please enter your email address.'); return; }
    setLoading(true);
    try {
      const res = await fetch(`${API}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: formData.email.trim(),
          purpose: 'signup',
          role,
          purge_previous: purgePrevious
        })
      });
      const data = await safeJson(res);
      if (res.ok) {
        setResendCooldown(60);
        if (!isResend) setOtpSent(true);
        setOtpCode('');
        setSuccessMsg(data.message || `Verification code sent to ${formData.email}. Please check your inbox.`);
      } else {
        if (res.status === 409 || data.status === 'previous_account_pending_deletion' || data.pending_previous_account) {
          setPreviousAccountPendingData({
            email: data.email || formData.email.toLowerCase().trim(),
            days_remaining: data.days_remaining || 7,
            deletion_scheduled_at: data.deletion_scheduled_at,
            message: data.message
          });
          setShowPreviousAccountModal(true);
          setOtpSent(false);
          return;
        }
        setOtpSent(false);
        setErrorMsg(data.detail || `Failed to send OTP (${res.status}). Please try again.`);
      }
    } catch (err) {
      setErrorMsg('Failed to send OTP. Please check your connection and try again.');
    } finally { setLoading(false); }
  };

  const verifyOTP = async () => {
    setErrorMsg(''); setSuccessMsg('');
    if (!otpCode.trim()) { setErrorMsg('Please enter the OTP.'); return; }
    setLoading(true);
    try {
      const res = await fetch(`${API}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: formData.email.trim(), otp: otpCode.trim(), purpose: 'signup', role })
      });
      const data = await safeJson(res);
      if (res.ok) setOtpVerified(true);
      else setErrorMsg(data.detail || 'Invalid OTP. Please check and try again.');
    } catch (err) {
      setErrorMsg('OTP verification failed. Please try again.');
    } finally { setLoading(false); }
  };

  const completeRegistration = async (e, purgePrevious = false) => {
    e && e.preventDefault();
    setErrorMsg(''); setSuccessMsg('');
    if (activeInviteError) {
      setErrorMsg(activeInviteError);
      return;
    }
    const pwd = signupPassword;
    const confirmPwd = signupConfirmPassword;
    if (!formData.name.trim() || !pwd || !confirmPwd) {
      setErrorMsg('Please enter and confirm your password.'); return;
    }
    if (pwd !== confirmPwd) {
      setErrorMsg('Passwords do not match.'); return;
    }
    if (pwd.length < 6) {
      setErrorMsg('Password must be at least 6 characters.'); return;
    }
    const userPhone = (formData.phone || formData.whatsapp_number || '').trim();
    if (!userPhone) {
      setErrorMsg('Please enter your phone number.'); return;
    }
    const phoneDigits = userPhone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      setErrorMsg('Please enter a valid 10-digit phone number.'); return;
    }
    if (role === 'athlete' && !formData.gender) {
      setErrorMsg('Please select your gender.'); return;
    }
    const effectiveStartDate = (schoolInviteData?.start_date || searchParams.get('start_date')) || formData.start_date;
    if (role === 'athlete' && !effectiveStartDate) {
      setErrorMsg('Please select your course start date.'); return;
    }
    const effectiveSessionTime = (schoolInviteData?.session_time || searchParams.get('session_time')) || formData.session_time;
    if (role === 'athlete' && !effectiveSessionTime) {
      setErrorMsg('Please select your expected session time slot.'); return;
    }
    if (role === 'coach') {
      if (!formData.school) {
        setErrorMsg('Please select your affiliation / surf school.'); return;
      }
      if (!formData.rates?.trim()) {
        setErrorMsg('Please enter your hourly rate.'); return;
      }
      if (!isCoachSchoolAffiliated && !formData.location?.trim()) {
        setErrorMsg('Please enter your coaching location / region.'); return;
      }
      if (!formData.specializations || formData.specializations.length === 0) {
        setErrorMsg('Please select at least one coaching specialization.'); return;
      }
      if (!formData.certifications?.trim()) {
        setErrorMsg('Please enter your coaching certifications.'); return;
      }
      if (!formData.languages?.trim()) {
        setErrorMsg('Please enter or select at least one language spoken.'); return;
      }
      if (!formData.bio?.trim()) {
        setErrorMsg('Please enter your coach bio / background.'); return;
      }
    }
    if (role === 'admin' && !formData.schoolLocation?.trim()) {
      setErrorMsg('Please enter your school location.'); return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: formData.email.toLowerCase().trim(),
          password: pwd,
          role,
          name: formData.name.trim(),
          dob: formData.dob,
          age: formData.dob ? calculateAge(formData.dob) : (formData.age ? parseInt(formData.age) : null),
          gender: formData.gender,
          level: formData.level || 'Beginner',
          stance: formData.stance || '',
          swimming_ability: formData.swimming_ability || 'Swimmer',
          specializations: formData.specializations,
          rates: formData.rates,
          certifications: formData.certifications ? formData.certifications.split(',').map(c => c.trim()).filter(Boolean) : [],
          languages: formData.languages ? formData.languages.split(',').map(l => l.trim()).filter(Boolean) : [],
          bio: (formData.bio || '').trim(),
          location: isCoachSchoolAffiliated
            ? (getSchoolLocation(formData.school) || formData.location)
            : formData.location,
          phone: (formData.phone || formData.whatsapp_number || '').trim(),
          whatsapp_number: (formData.phone || formData.whatsapp_number || '').trim(),
          course_duration: formData.course_duration,
          start_date: (schoolInviteData?.start_date || searchParams.get('start_date')) || formData.start_date,
          session_time: formData.session_time,
          reminder_preference: formData.reminder_preference,
          guests_count: schoolInviteData ? Math.max(0, (schoolInviteData.max_count || 1) - 1) : (parseInt(formData.guests_count) || 0),
          guests_details: formData.guests_details || [],
          school: (schoolInviteData?.school) || formData.school,
          school_location: formData.schoolLocation?.trim() || '',
          // Pass individual invite token or school batch invite code
          ...(inviteToken ? { invite_token: inviteToken } : {}),
          ...(inviteCode ? { invite_code: inviteCode } : {}),
          purge_previous: purgePrevious,
        })
      });
      const data = await safeJson(res);
      if (res.ok) {
        setShowPreviousAccountModal(false);
        setPreviousAccountPendingData(null);
        const chosenSchool = (schoolInviteData?.school) || (formData.school || '').trim();
        const isCoachWithSchool = role === 'coach' && chosenSchool && chosenSchool.toLowerCase() !== 'individual / freelance coach';
        const isStudentWithSchool = (role === 'athlete' || role === 'student' || role === 'user') && chosenSchool;
        const initialStatus = (role === 'admin' || role === 'superadmin') ? 'approved' : ((inviteToken || inviteCode) ? 'approved' : ((isCoachWithSchool || isStudentWithSchool) ? 'pending' : 'approved'));

        const userObj = data.user || {
          id: Date.now(),
          name: formData.name.trim(),
          email: formData.email.toLowerCase().trim(),
          role: role,
          school: chosenSchool,
          approval_status: initialStatus
        };
        userObj.approval_status = (role === 'admin' || role === 'superadmin' || userObj.role === 'admin') ? 'approved' : (data.user?.approval_status || initialStatus);

        // If invited by coach, assign instructor to student immediately
        if (urlCoach || urlCoachId) {
          if (urlCoach) userObj.instructor = urlCoach;
          if (urlCoachId) userObj.instructor_id = parseInt(urlCoachId);
          const studentId = data.user?.student_id || userObj.student_id || data.student?.id;
          if (studentId) {
            fetch(`${API}/api/students/${studentId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                instructor: urlCoach,
                ...(urlCoachId ? { instructor_id: parseInt(urlCoachId) } : {})
              })
            }).catch(() => {});
          }
        }

        // Update local school invite tracking if inviteCode used (single-use: mark fully used)
        if (inviteCode) {
          try {
            const saved = JSON.parse(localStorage.getItem('local_school_invites') || '[]');
            const updated = saved.map(i => {
              if (i.code === inviteCode) {
                return {
                  ...i,
                  used_count: i.max_count,
                  remaining: 0,
                  is_active: false
                };
              }
              return i;
            });
            localStorage.setItem('local_school_invites', JSON.stringify(updated));
          } catch (e) {}
        }

        // If direct signup without invite token/code, record pending join request for school admin ONLY if school chosen
        if (!inviteToken && !inviteCode && ((role === 'athlete' || role === 'student' || role === 'user') || role === 'coach')) {
          if (chosenSchool && chosenSchool.toLowerCase() !== 'individual / freelance coach') {
            try {
              const existingReqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
              const userEmail = formData.email.toLowerCase().trim();
              const existingIdx = existingReqs.findIndex(r => (r.student_email || r.email || '').toLowerCase().trim() === userEmail);
              const newReq = {
                id: `req_${Date.now()}`,
                student_id: userObj.student_id || userObj.id || Date.now(),
                instructor_id: userObj.instructor_id || userObj.id || Date.now(),
                student_name: formData.name.trim(),
                name: formData.name.trim(),
                student_email: userEmail,
                email: userEmail,
                role: role,
                school_name: chosenSchool,
                start_date: formData.start_date || new Date().toISOString().split('T')[0],
                session_time: formData.session_time || '',
                whatsapp_number: formData.whatsapp_number || formData.phone || 'N/A',
                status: 'pending',
                request_date: new Date().toLocaleDateString(),
                time: new Date().toLocaleTimeString()
              };
              if (existingIdx >= 0) {
                existingReqs[existingIdx] = { ...existingReqs[existingIdx], ...newReq, status: 'pending' };
              } else {
                existingReqs.unshift(newReq);
              }
              localStorage.setItem('school_join_requests', JSON.stringify(existingReqs));
            } catch (e) {}
            userObj.approval_status = 'pending';
          } else {
            userObj.approval_status = 'approved';
          }
        }

        handleAuthSuccess(data.token || 'session_token', userObj);
      } else {
        if (res.status === 409 || data.status === 'previous_account_pending_deletion' || data.pending_previous_account) {
          setPreviousAccountPendingData({
            email: data.email || formData.email.toLowerCase().trim(),
            days_remaining: data.days_remaining || 7,
            deletion_scheduled_at: data.deletion_scheduled_at,
            message: data.message
          });
          setShowPreviousAccountModal(true);
          return;
        }
        setErrorMsg(data.detail || data.message || 'Registration failed. Please try again.');
      }
    } catch (err) {
      console.warn('Backend offline, completing registration in local store:', err);
      const chosenSchool = (schoolInviteData?.school) || (formData.school || '').trim();
      const isCoachWithSchool = role === 'coach' && chosenSchool && chosenSchool.toLowerCase() !== 'individual / freelance coach';
      const isStudentWithSchool = (role === 'athlete' || role === 'student' || role === 'user') && chosenSchool;
      const initialStatus = (role === 'admin' || role === 'superadmin') ? 'approved' : ((inviteToken || inviteCode) ? 'approved' : ((isCoachWithSchool || isStudentWithSchool) ? 'pending' : 'approved'));

      const userObj = {
        id: Date.now(),
        name: formData.name.trim(),
        email: formData.email.toLowerCase().trim(),
        role: role,
        school: chosenSchool,
        approval_status: initialStatus,
        ...(urlCoach ? { instructor: urlCoach } : {}),
        ...(urlCoachId ? { instructor_id: parseInt(urlCoachId) } : {})
      };

      if (!inviteToken && !inviteCode && ((role === 'athlete' || role === 'student' || role === 'user') || role === 'coach') && chosenSchool && chosenSchool.toLowerCase() !== 'individual / freelance coach') {
        try {
          const existingReqs = JSON.parse(localStorage.getItem('school_join_requests') || '[]');
          const userEmail = formData.email.toLowerCase().trim();
          const existingIdx = existingReqs.findIndex(r => ((r.student_email || r.email || '').toLowerCase().trim() === userEmail));
          const newReq = {
            id: `req_${Date.now()}`,
            student_id: userObj.id,
            instructor_id: userObj.id,
            student_name: formData.name.trim(),
            name: formData.name.trim(),
            student_email: userEmail,
            email: userEmail,
            role: role,
            school_name: chosenSchool,
            start_date: formData.start_date || new Date().toISOString().split('T')[0],
            session_time: formData.session_time || '',
            whatsapp_number: formData.whatsapp_number || formData.phone || 'N/A',
            status: 'pending',
            request_date: new Date().toLocaleDateString(),
            time: new Date().toLocaleTimeString()
          };
          if (existingIdx >= 0) {
            existingReqs[existingIdx] = { ...existingReqs[existingIdx], ...newReq, status: 'pending' };
          } else {
            existingReqs.unshift(newReq);
          }
          localStorage.setItem('school_join_requests', JSON.stringify(existingReqs));
        } catch (e) {}
      }

      handleAuthSuccess('offline_token_' + Date.now(), userObj);
    } finally { setLoading(false); }
  };


  // ── Forgot Password ────────────────────────────────────────────────────────
  const sendForgotOtp = async (isResend = false) => {
    setErrorMsg(''); setSuccessMsg('');
    if (!forgotEmail.trim()) { setErrorMsg('Please enter your registered email address.'); return; }
    setLoading(true);
    try {
      const res = await fetch(`${API}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim(), purpose: 'reset' })
      });
      const data = await safeJson(res);
      if (res.ok) {
        setResendCooldown(60);
        if (!isResend) setForgotStep(2);
        const fallbackOtp = data.otp || data.message?.match(/\b\d{6}\b/)?.[0];
        if (fallbackOtp) {
          setForgotOtp(fallbackOtp);
          setSuccessMsg(`Reset code: ${fallbackOtp}`);
        } else {
          setSuccessMsg(data.message || `Reset code sent to ${forgotEmail}`);
        }
      } else {
        setErrorMsg(data.detail || 'Failed to send reset code.');
      }
    } catch (err) {
      setErrorMsg('Failed to send OTP. Please check your connection and try again.');
    } finally { setLoading(false); }
  };

  const verifyForgotOtp = () => {
    setErrorMsg(''); setSuccessMsg('');
    if (!forgotOtp.trim() || forgotOtp.trim().length < 6) {
      setErrorMsg('Please enter the 6-digit OTP code.'); return;
    }
    setForgotStep(3);
  };

  const resetForgotPassword = async (e) => {
    e && e.preventDefault();
    setErrorMsg(''); setSuccessMsg('');
    if (!newPassword || !confirmNewPassword) { setErrorMsg('Please enter and confirm the new password.'); return; }
    if (newPassword !== confirmNewPassword) { setErrorMsg('Passwords do not match.'); return; }
    if (newPassword.length < 6) { setErrorMsg('Password must be at least 6 characters.'); return; }
    setLoading(true);
    try {
      const res = await fetch(`${API}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim().toLowerCase(), otp: forgotOtp.trim(), new_password: newPassword })
      });
      const data = await safeJson(res);
      if (res.ok) {
        setFormData(prev => ({ ...prev, email: forgotEmail.trim(), password: '' }));
        setForgotStep(0); setForgotOtp(''); setNewPassword(''); setConfirmNewPassword('');
        setSuccessMsg('Password reset successful. Please login with your new password.');
        setIsLogin(true);
      } else {
        setErrorMsg(data.detail || 'Failed to reset password. Please check OTP or try again.');
      }
    } catch (err) {
      setErrorMsg('Failed to reset password. Please try again.');
    } finally { setLoading(false); }
  };

  // ── Google SSO ─────────────────────────────────────────────────────────────
  const executeGoogleLogin = async (email, name, image = '') => {
    setLoading(true); setErrorMsg('');
    try {
      const cleanEmail = email.toLowerCase().trim();
      const cleanName = name || cleanEmail.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      const res = await fetch(`${API}/api/auth/sso`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'google',
          social_id: `google_${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_')}`,
          email: cleanEmail, name: cleanName, role: role || 'athlete',
          image: image || ''
        })
      });
      const data = await safeJson(res);
      if (res.ok) { setShowGoogleModal(false); handleAuthSuccess(data.token, data.user); }
      else setErrorMsg(data.detail || 'Google sign-in failed.');
    } catch (err) {
      setErrorMsg('Error connecting to authentication server.');
    } finally { setLoading(false); }
  };

  const handleSSOLogin = (provider) => {
    if (provider === 'google') {
      const rawClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
      const isConfigured = rawClientId && rawClientId.includes('.apps.googleusercontent.com');
      if (isConfigured && window.google?.accounts?.oauth2) {
        try {
          const tokenClient = window.google.accounts.oauth2.initTokenClient({
            client_id: rawClientId, scope: 'email profile openid',
            callback: async (tokenResponse) => {
              if (tokenResponse.access_token) {
                setLoading(true);
                try {
                  const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${tokenResponse.access_token}` } });
                  const gUser = await userInfoRes.json();
                  executeGoogleLogin(gUser.email, gUser.name, gUser.picture);
                } catch (e) { setErrorMsg('Failed to fetch Google profile.'); setLoading(false); }
              }
            }
          });
          tokenClient.requestAccessToken({ prompt: 'select_account' });
          return;
        } catch (e) {}
      }
      setShowGoogleModal(true);
    }
  };

  const switchToLogin = () => {
    setIsLogin(true); setErrorMsg(''); setSuccessMsg('');
    setOtpSent(false); setOtpVerified(false); setOtpCode('');
    setSignupPassword(''); setSignupConfirmPassword('');
  };

  const switchToRegister = () => {
    setIsLogin(false); setErrorMsg(''); setSuccessMsg('');
    setForgotStep(0);
    setSignupPassword(''); setSignupConfirmPassword('');
    setFormData(prev => ({ ...prev, password: '', confirmPassword: '' }));
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  // Invite loading screen
  if (inviteLoading || schoolInviteLoading) {
    return (
      <div style={{ minHeight: '100vh', background: '#050B1A', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '16px' }}>
        <div style={{ width: '40px', height: '40px', border: '3px solid rgba(255,77,109,0.3)', borderTopColor: '#FF4D6D', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        <p style={{ color: '#94A3B8', fontSize: '15px', fontFamily: 'Inter, sans-serif' }}>Verifying your invite link...</p>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // Full-page Blocked / Expired Screen (Stops user from going inside or registering)
  if (activeInviteError) {
    return (
      <div style={{ minHeight: '100vh', background: '#050B1A', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '20px', padding: '24px', fontFamily: 'Inter, sans-serif' }}>
        <div style={{
          width: '84px',
          height: '84px',
          borderRadius: '50%',
          background: 'rgba(239, 68, 68, 0.12)',
          border: '2px solid rgba(239, 68, 68, 0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '38px',
          boxShadow: '0 8px 30px rgba(239, 68, 68, 0.2)'
        }}>
          ⛔
        </div>

        <div style={{ textAlign: 'center', maxWidth: '440px' }}>
          <h2 style={{ color: '#FFFFFF', fontFamily: 'Outfit, sans-serif', fontSize: '26px', fontWeight: 800, margin: '0 0 12px 0' }}>
            Invite Link Expired / Limit Reached
          </h2>
          <div style={{
            background: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '12px',
            padding: '14px 18px',
            color: '#FCA5A5',
            fontSize: '13.5px',
            lineHeight: '1.6',
            marginBottom: '16px'
          }}>
            {activeInviteError}
          </div>
          {schoolInviteData?.school && (
            <p style={{ color: '#94A3B8', fontSize: '13px', margin: '0 0 4px 0' }}>
              School: <strong style={{ color: '#38BDF8' }}>{schoolInviteData.school}</strong>
            </p>
          )}
          <p style={{ color: '#64748B', fontSize: '13px', margin: 0 }}>
            You cannot register with this link as all spots have been filled.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
          <button
            onClick={() => navigate('/auth')}
            style={{
              background: 'linear-gradient(135deg, #0D9488 0%, #0284C7 100%)',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '12px',
              padding: '12px 28px',
              fontWeight: 800,
              fontSize: '14px',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(13, 148, 136, 0.3)'
            }}
          >
            Go to Login
          </button>
          <button
            onClick={() => navigate('/')}
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              color: '#E2E8F0',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              borderRadius: '12px',
              padding: '12px 22px',
              fontWeight: 700,
              fontSize: '14px',
              cursor: 'pointer'
            }}
          >
            Home
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="auth-page">

      {/* ── LEFT PANEL (Form) ── */}
      <div className="auth-panel-left">
        <div className="auth-brand" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>
          <img
            src="/athnexlive-logo.png"
            alt="athnexlive"
            style={{ height: '45px', width: 'auto', objectFit: 'contain', filter: 'brightness(0) invert(1)' }}
          />
        </div>

        {pendingApprovalUser ? (

          <div style={{ padding: '10px 0' }}>
            <div style={{ fontSize: '48px', marginBottom: '12px', textAlign: 'center' }}>⏳</div>
            <h2 className="auth-title" style={{ textAlign: 'center', marginBottom: '8px' }}>Registration Pending</h2>
            <p className="auth-subtitle" style={{ textAlign: 'center', marginBottom: '24px' }}>
              Your join request to <strong style={{ color: '#00F2FE' }}>{typeof pendingApprovalUser.school === 'string' ? pendingApprovalUser.school : (pendingApprovalUser.school?.name || 'your selected Surf School')}</strong> has been submitted successfully!
            </p>

            <div style={{ background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '12px', padding: '16px', color: '#FCD34D', fontSize: '13px', lineHeight: '1.6', marginBottom: '24px' }}>
              <div style={{ fontWeight: 800, fontSize: '14px', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>🔒</span> Status: Pending School Admin Approval
              </div>
              The School Admin has been notified of your registration. You will be able to access your {pendingApprovalUser.role === 'coach' ? 'coach' : 'student'} dashboard once approved.
            </div>

            {errorMsg && <div className="auth-error" style={{ marginBottom: '16px' }}>{errorMsg}</div>}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button 
                onClick={checkApprovalStatus} 
                className="btn-primary auth-submit"
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                🔄 Check Approval Status
              </button>

              <button 
                onClick={() => setPendingApprovalUser(null)} 
                className="auth-link-btn"
                style={{ textAlign: 'center', marginTop: '6px' }}
              >
                ← Back to Login
              </button>
            </div>
          </div>
        ) : forgotStep > 0 ? (

          <>
            <h2 className="auth-title">Reset Password</h2>
            <p className="auth-subtitle">
              {forgotStep === 1 && 'Enter your registered email to receive a reset code.'}
              {forgotStep === 2 && 'Enter the 6-digit code sent to your email.'}
              {forgotStep === 3 && 'Set your new password.'}
            </p>

            {errorMsg && <div className="auth-error">{errorMsg}</div>}
            {successMsg && <div className="auth-success">{successMsg}</div>}

            {/* Step 1: Email */}
            {forgotStep === 1 && (
              <div className="auth-form">
                <div className="auth-field">
                  <label>Registered Email</label>
                  <input type="email" placeholder="you@example.com" value={forgotEmail}
                    onChange={e => setForgotEmail(e.target.value)} autoFocus />
                </div>
                <button type="button" className="btn-primary auth-submit" disabled={loading || !forgotEmail.trim()} onClick={() => sendForgotOtp()}>
                  {loading ? <span className="auth-spinner" /> : 'Send Reset Code'}
                </button>
                <button type="button" className="auth-link-btn" onClick={() => { setForgotStep(0); setErrorMsg(''); setSuccessMsg(''); }}>
                  ← Back to Login
                </button>
              </div>
            )}

            {/* Step 2: OTP */}
            {forgotStep === 2 && (
              <div className="auth-form">
                <div className="auth-field">
                  <label style={{ color: '#00F2FE' }}>6-Digit Code (sent to {forgotEmail})</label>
                  <input type="text" placeholder="123456" value={forgotOtp}
                    onChange={e => setForgotOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    maxLength={6} style={{ fontSize: '22px', letterSpacing: '6px', textAlign: 'center', fontWeight: 800, color: '#00F2FE' }} autoFocus />
                </div>
                <button type="button" className="btn-primary auth-submit" disabled={loading || forgotOtp.length < 6} onClick={verifyForgotOtp}>
                  Verify Code →
                </button>
                <button type="button" className="auth-link-btn" disabled={resendCooldown > 0} onClick={() => sendForgotOtp(true)}>
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
                </button>
              </div>
            )}

            {/* Step 3: New Password */}
            {forgotStep === 3 && (
              <form className="auth-form" onSubmit={resetForgotPassword}>
                <div className="auth-field">
                  <label>New Password</label>
                  <input type="password" placeholder="••••••••" value={newPassword}
                    onChange={e => setNewPassword(e.target.value)} autoFocus />
                </div>
                <div className="auth-field">
                  <label>Confirm New Password</label>
                  <input type="password" placeholder="••••••••" value={confirmNewPassword}
                    onChange={e => setConfirmNewPassword(e.target.value)} />
                </div>
                <button type="submit" className="btn-primary auth-submit" disabled={loading}>
                  {loading ? <span className="auth-spinner" /> : 'Reset Password'}
                </button>
              </form>
            )}
          </>
        ) : (
          <>
            <h2 className="auth-title">{isLogin ? 'Welcome Back' : 'Join AiSurf'}</h2>
            <p className="auth-subtitle">
              {isLogin ? 'Log in to continue your training' : 'Start your high-performance surf coaching journey'}
            </p>

            {errorMsg && (
              <div className="auth-error" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div>{errorMsg}</div>
                {errorMsg.toLowerCase().includes('already registered') && (
                  <button type="button" onClick={switchToLogin}
                    style={{ background: '#FF4D6D', color: '#fff', border: 'none', borderRadius: '6px', padding: '6px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', alignSelf: 'flex-start' }}>
                    → Switch to Login
                  </button>
                )}
              </div>
            )}
            {successMsg && <div className="auth-success">{successMsg}</div>}

            <div className="auth-tabs">
              <button className={`auth-tab ${isLogin ? 'active' : ''}`} type="button" onClick={switchToLogin}>Login</button>
              <button className={`auth-tab ${!isLogin ? 'active' : ''}`} type="button" onClick={switchToRegister}>Register</button>
            </div>

            {/* ── LOGIN FORM ── */}
            {isLogin && (
              <>
                {/* Saved Accounts Quick-Login */}
                {savedAccounts.length > 0 && (
                  <div className="saved-accounts">
                    <div className="saved-accounts-label">Saved Accounts</div>
                    {savedAccounts.map((acc, idx) => (
                      <div key={idx} className="saved-account-row"
                        onClick={() => {
                          setFormData(p => ({ ...p, email: acc.email, password: '' }));
                          if (acc.role) {
                            const r = acc.role.toLowerCase();
                            if (r.includes('admin')) setLoginRole('admin');
                            else if (r.includes('coach')) setLoginRole('coach');
                            else setLoginRole('athlete');
                          }
                        }}>
                        <div className="saved-account-avatar">
                          {acc.image
                            ? <img src={acc.image} alt={acc.name} />
                            : <span>{(acc.name || acc.email || 'U')[0].toUpperCase()}</span>
                          }
                        </div>
                        <div className="saved-account-info">
                          <div className="saved-account-name">{(!acc.name || acc.name === 'System Admin') ? 'School Admin' : acc.name}</div>
                          <div className="saved-account-email">{acc.email}</div>
                        </div>
                        <span className={`saved-account-badge role-${acc.role}`}>{acc.role === 'admin' ? 'School Admin' : acc.role}</span>
                        <button type="button" className="saved-account-remove"
                          onClick={e => removeSavedAccount(e, acc.email)} title="Remove">×</button>
                      </div>
                    ))}
                  </div>
                )}

                <form className="auth-form" onSubmit={handleLoginSubmit}>
                  <div className="auth-field">
                    <label>Email Address</label>
                    <input type="email" name="email" placeholder="you@example.com"
                      value={formData.email} onChange={handleChange} required />
                  </div>
                  <div className="auth-field">
                    <label>Password</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <input
                        type={showLoginPassword ? 'text' : 'password'}
                        name="login_password"
                        placeholder="••••••••"
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={e => {
                          setLoginPassword(e.target.value);
                          setFormData(prev => ({ ...prev, password: e.target.value }));
                        }}
                        required
                        style={{ paddingRight: '40px', width: '100%' }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword(!showLoginPassword)}
                        style={{
                          position: 'absolute',
                          right: '10px',
                          background: 'none',
                          border: 'none',
                          color: '#94A3B8',
                          cursor: 'pointer',
                          padding: '4px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                        title={showLoginPassword ? 'Hide password' : 'Show password'}
                      >
                        {showLoginPassword ? (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                            <line x1="1" y1="1" x2="23" y2="23"></line>
                          </svg>
                        ) : (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                            <circle cx="12" cy="12" r="3"></circle>
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>
                  <button type="button" className="auth-forgot-btn" onClick={() => { setForgotStep(1); setErrorMsg(''); setSuccessMsg(''); }}>
                    Forgot password?
                  </button>
                  <button type="submit" className="btn-primary auth-submit" disabled={loading}>
                    {loading ? <span className="auth-spinner" /> : 'Log In'}
                  </button>
                </form>
              </>
            )}

            {/* ── REGISTRATION FORM (3-Step) ── */}
            {!isLogin && (
              <>
                {/* School Registration Invite Banner (Shown at top of registration across all steps) */}
                {schoolInviteData && (
                  <div style={{
                    background: (schoolInviteData.valid && schoolInviteData.remaining > 0) ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                    border: `1.5px solid ${(schoolInviteData.valid && schoolInviteData.remaining > 0) ? '#10B981' : '#EF4444'}`,
                    borderRadius: '12px',
                    padding: '14px 16px',
                    marginBottom: '16px',
                    boxShadow: (schoolInviteData.valid && schoolInviteData.remaining > 0) ? '0 0 15px rgba(16, 185, 129, 0.15)' : 'none'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ fontSize: '22px' }}>{(schoolInviteData.valid && schoolInviteData.remaining > 0) ? '🎟️' : '⛔'}</span>
                        <div>
                          <div style={{ fontSize: '15px', fontWeight: 800, color: (schoolInviteData.valid && schoolInviteData.remaining > 0) ? '#FFFFFF' : '#FCA5A5' }}>
                            {schoolInviteData.isPaidBooking
                              ? `Payment Confirmed · ₹${Number(schoolInviteData.total || 0).toFixed(2)} (${schoolInviteData.booking_ref})`
                              : (schoolInviteData.valid && schoolInviteData.remaining > 0)
                                ? 'School Registration Invite'
                                : 'Invite Link Already Used / Expired'}
                          </div>
                          <div style={{ fontSize: '13px', color: '#E2E8F0', marginTop: '3px' }}>
                            🔒 School locked to: <strong style={{ color: '#38BDF8', fontSize: '14px' }}>{schoolInviteData.school}</strong>
                            {schoolInviteData.isPaidBooking && schoolInviteData.serviceName && (
                              <span> · <strong>{schoolInviteData.serviceName}</strong> ({schoolInviteData.start_date}{schoolInviteData.session_time ? ` · ${schoolInviteData.session_time}` : ''})</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div style={{
                        background: (schoolInviteData.valid && schoolInviteData.remaining > 0) ? '#10B981' : '#EF4444',
                        color: '#FFFFFF',
                        fontSize: '11.5px',
                        fontWeight: 800,
                        padding: '4px 12px',
                        borderRadius: '20px',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
                      }}>
                        {(schoolInviteData.valid && schoolInviteData.remaining > 0)
                          ? `Group Capacity: ${schoolInviteData.max_count} (1 Main + ${Math.max(0, schoolInviteData.max_count - 1)} Guests)`
                          : `Link Already Used`}
                      </div>
                    </div>
                    {(schoolInviteData.valid && schoolInviteData.remaining > 0) ? (
                      <div style={{ fontSize: '12px', color: '#A7F3D0', marginTop: '10px', borderTop: '1px dashed rgba(16,185,129,0.3)', paddingTop: '8px' }}>
                        💡 <strong>Capacity:</strong> 1 Main Student Account ({formData.email || 'your email'}) + <strong style={{ color: '#FFFFFF' }}>{Math.max(0, schoolInviteData.max_count - 1)}</strong> Accompanying Guest(s) (Locked). Only one email account can register with this invite link.
                      </div>
                    ) : (
                      <div style={{ fontSize: '12px', color: '#FCA5A5', marginTop: '10px', borderTop: '1px dashed rgba(239,68,68,0.3)', paddingTop: '8px', fontWeight: 600 }}>
                        ⛔ This invite link has already been used. Each invite link is valid for only 1 primary email registration with accompanying guests. Multiple emails cannot register on the same invite link. Please request a new invite link from {schoolInviteData.school}.
                      </div>
                    )}
                  </div>
                )}

                {/* Step indicator */}
                <div className="reg-steps">
                  <div className={`reg-step ${!otpSent && !otpVerified ? 'active' : 'done'}`}>
                    <span className="reg-step-num">{otpVerified ? '✓' : '1'}</span>
                    <span className="reg-step-label">Email</span>
                  </div>
                  <div className="reg-step-line" />
                  <div className={`reg-step ${otpSent && !otpVerified ? 'active' : otpVerified ? 'done' : ''}`}>
                    <span className="reg-step-num">{otpVerified ? '✓' : '2'}</span>
                    <span className="reg-step-label">Verify</span>
                  </div>
                  <div className="reg-step-line" />
                  <div className={`reg-step ${otpVerified ? 'active' : ''}`}>
                    <span className="reg-step-num">3</span>
                    <span className="reg-step-label">Setup</span>
                  </div>
                </div>

                {/* Step 1: Email + Role → Send OTP */}
                {!otpSent && !otpVerified && (
                  <div className="auth-form">
                    <div className="auth-fields-row">
                      <div className="auth-field" style={{ flex: 1.5 }}>
                        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>Email Address</span>
                          {schoolInviteData?.isPaidBooking && formData.email && (
                            <span style={{ color: '#10B981', fontSize: '11px', fontWeight: 800 }}>🔒 Locked</span>
                          )}
                        </label>
                        <input type="email" name="email" placeholder="you@example.com"
                          value={formData.email} onChange={handleChange} readOnly={Boolean(schoolInviteData?.isPaidBooking && formData.email)} required />
                      </div>
                      <div className="auth-field" style={{ flex: 1 }}>
                        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>Register As</span>
                          {isInviteRoleLocked && (
                            <span style={{ color: '#10B981', fontSize: '11px', fontWeight: 800 }}>🔒 Locked</span>
                          )}
                        </label>
                        {isInviteRoleLocked ? (
                          <div style={{
                            padding: '10px 14px',
                            background: 'rgba(16, 185, 129, 0.08)',
                            border: '1.5px solid #10B981',
                            borderRadius: '8px',
                            color: '#FFFFFF',
                            fontWeight: 700,
                            fontSize: '13.5px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            height: '42px',
                            boxSizing: 'border-box',
                            userSelect: 'none'
                          }}>
                            <span>Student (Athlete)</span>
                            <span style={{ fontSize: '10.5px', background: '#10B981', color: '#FFF', padding: '2px 7px', borderRadius: '4px', fontWeight: 800 }}>
                              Locked
                            </span>
                          </div>
                        ) : (
                          <select value={role} onChange={e => {
                            const newRole = e.target.value;
                            setRole(newRole);
                            if (newRole === 'admin') {
                              setFormData(prev => ({ ...prev, school: '' }));
                            }
                          }}>
                            <option value="athlete">Student (Athlete)</option>
                            <option value="coach">Coach (Instructor)</option>
                            <option value="admin">School Admin (Surf School)</option>
                          </select>
                        )}
                      </div>
                    </div>
                    <button type="button" className="btn-primary auth-submit"
                      disabled={loading || !formData.email.trim() || Boolean(activeInviteError)} onClick={() => sendOTP()}>
                      {loading ? <span className="auth-spinner" /> : 'Send Verification Code →'}
                    </button>
                  </div>
                )}

                {/* Step 2: Verify OTP */}
                {otpSent && !otpVerified && (
                  <div className="auth-form">
                    <div className="auth-field">
                      <label style={{ color: '#00F2FE' }}>
                        Enter 6-Digit Code (Sent to {formData.email})
                      </label>
                      <input type="text" placeholder="123456" value={otpCode}
                        onChange={e => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        maxLength={6} autoFocus
                        style={{ fontSize: '22px', letterSpacing: '6px', textAlign: 'center', fontWeight: 800, color: '#00F2FE' }} />
                    </div>
                    <button type="button" className="btn-primary auth-submit"
                      disabled={loading || otpCode.length < 6} onClick={verifyOTP}>
                      {loading ? <span className="auth-spinner" /> : 'Verify Code →'}
                    </button>
                    <button type="button" className="auth-link-btn"
                      disabled={resendCooldown > 0} onClick={() => sendOTP(true)}>
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : '↻ Resend Code'}
                    </button>
                    <button type="button" className="auth-link-btn"
                      onClick={() => { setOtpSent(false); setOtpCode(''); setErrorMsg(''); }}>
                      ← Change Email
                    </button>
                  </div>
                )}

                {/* Step 3: Setup profile + password */}
                {otpVerified && (
                  <form className="auth-form" onSubmit={completeRegistration}>
                    {/* Individual Invite banner OR OTP verified banner */}
                    {inviteData ? (
                      <div style={{ background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.3)', borderRadius: '12px', padding: '12px 16px', display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                        <span style={{ fontSize: '18px', flexShrink: 0 }}>🏄</span>
                        <div>
                          <div style={{ fontSize: '13px', color: '#A5B4FC', fontWeight: 700, marginBottom: '2px' }}>You've been invited to AiSurf!</div>
                          <div style={{ fontSize: '12px', color: '#94A3B8' }}>
                            Registered as <strong style={{ color: '#C7D2FE' }}>{inviteData.name}</strong> · Level: {inviteData.level}
                            {inviteData.session_time && ` · Session: ${inviteData.session_time}`}
                            <br />
                            <span style={{ color: '#10B981', fontWeight: 600 }}>🏫 School: {formData.school} (Auto-Selected)</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '10px', padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                        <span style={{ fontSize: '12.5px', color: '#6EE7B7', fontWeight: 600 }}>
                          ✔ Email Verified: {formData.email} ({role === 'athlete' ? 'Student' : role === 'coach' ? 'Coach' : 'School Admin'})
                        </span>
                        <button type="button" onClick={() => { setOtpVerified(false); setOtpSent(false); setOtpCode(''); }}
                          style={{ background: 'none', border: 'none', color: '#94A3B8', fontSize: '11px', cursor: 'pointer', textDecoration: 'underline' }}>
                          Change
                        </button>
                      </div>
                    )}

                    <div className="auth-field">
                      <label>Full Name <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></label>
                      <input type="text" name="name" placeholder="Your full name"
                        value={formData.name} onChange={handleChange} required />
                    </div>

                    <div className="auth-fields-row">
                      <div className="auth-field">
                        <label>Password <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            type={showPassword ? 'text' : 'password'}
                            name="user_signup_password"
                            placeholder="Enter password"
                            autoComplete="new-password"
                            value={signupPassword}
                            onChange={e => {
                              setSignupPassword(e.target.value);
                              setFormData(prev => ({ ...prev, password: e.target.value }));
                            }}
                            required
                            style={{ paddingRight: '40px', width: '100%' }}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            style={{
                              position: 'absolute',
                              right: '10px',
                              background: 'none',
                              border: 'none',
                              color: '#94A3B8',
                              cursor: 'pointer',
                              padding: '4px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                            title={showPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPassword ? (
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                                <line x1="1" y1="1" x2="23" y2="23"></line>
                              </svg>
                            ) : (
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                <circle cx="12" cy="12" r="3"></circle>
                              </svg>
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="auth-field">
                        <label>Confirm Password <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            type={showConfirmPassword ? 'text' : 'password'}
                            name="user_signup_confirm_password"
                            placeholder="Re-enter password"
                            autoComplete="new-password"
                            value={signupConfirmPassword}
                            onChange={e => {
                              setSignupConfirmPassword(e.target.value);
                              setFormData(prev => ({ ...prev, confirmPassword: e.target.value }));
                            }}
                            required
                            style={{ paddingRight: '40px', width: '100%' }}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            style={{
                              position: 'absolute',
                              right: '10px',
                              background: 'none',
                              border: 'none',
                              color: '#94A3B8',
                              cursor: 'pointer',
                              padding: '4px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                            title={showConfirmPassword ? 'Hide password' : 'Show password'}
                          >
                            {showConfirmPassword ? (
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                                <line x1="1" y1="1" x2="23" y2="23"></line>
                              </svg>
                            ) : (
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                <circle cx="12" cy="12" r="3"></circle>
                              </svg>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>


                    {/* Athlete extra fields */}
                    {role === 'athlete' && (
                      <div className="auth-role-subfields">
                        <h4 className="subfields-title">Student Profile Details</h4>
                        <div className="student-profile-grid">
                          {/* Row 1: DOB & Gender */}
                          <div className="auth-field">
                            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span>DOB</span>
                              {formData.dob && <span style={{ color: '#00F2FE', fontSize: '11px', fontWeight: 700 }}>Age: {calculateAge(formData.dob)} yrs</span>}
                            </label>
                            <input 
                              type="date" 
                              name="dob" 
                              value={formData.dob || ''} 
                              onChange={handleChange}
                              max={new Date().toISOString().split('T')[0]} 
                              style={{ colorScheme: 'dark' }} 
                            />
                          </div>

                          <div className="auth-field">
                            <label>Gender <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></label>
                            <select name="gender" value={formData.gender || ''} onChange={handleChange} required>
                              <option value="">-- Select Gender --</option>
                              <option value="Male">Male</option>
                              <option value="Female">Female</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>

                          {/* Row 2: Surf Level & Swimming Ability */}
                          <div className="auth-field">
                            <label>🏄 Surf Level <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></label>
                            <select name="level" value={formData.level || 'Beginner'} onChange={handleChange} required>
                              <option value="Beginner">Beginner</option>
                              <option value="Advance Beginner">Advance Beginner</option>
                              <option value="Intermediate">Intermediate</option>
                              <option value="Advance Intermediate">Advance Intermediate</option>
                              <option value="Pro">Pro</option>
                            </select>
                          </div>

                          <div className="auth-field">
                            <label>🏊 Swimming Ability <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></label>
                            <select name="swimming_ability" value={formData.swimming_ability || 'Swimmer'} onChange={handleChange} required>
                              <option value="Swimmer">🏊 Swimmer</option>
                              <option value="Non-Swimmer">🤿 Non-Swimmer</option>
                            </select>
                          </div>

                          {/* Row 3: Phone / WhatsApp Number & Accompanying Guests */}
                          <div className="auth-field">
                            <label style={{ display: 'flex', alignItems: 'center', height: '22px', margin: '0 0 6px 0' }}>
                              <span>📱 Phone / WhatsApp Number <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></span>
                            </label>
                            <input 
                              type="tel" 
                              name="whatsapp_number" 
                              placeholder="e.g. 9876543210 (10 digits)"
                              value={formData.whatsapp_number ?? formData.phone ?? ''} 
                              onChange={handleChange} 
                              required
                            />
                          </div>

                          <div className="auth-field">
                            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '22px', margin: '0 0 6px 0' }}>
                              <span style={{ whiteSpace: 'nowrap' }}>👥 Accompanying Guests</span>
                              {Boolean(schoolInviteData) && (
                                <span style={{
                                  fontSize: '10px',
                                  fontWeight: 800,
                                  background: 'rgba(16, 185, 129, 0.15)',
                                  color: '#10B981',
                                  border: '1px solid rgba(16, 185, 129, 0.35)',
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  whiteSpace: 'nowrap'
                                }}>
                                  🔒 Locked ({Math.max(0, (schoolInviteData.max_count || 1) - 1)})
                                </span>
                              )}
                            </label>
                            {Boolean(schoolInviteData) ? (
                              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <input 
                                  type="text" 
                                  name="guests_count" 
                                  value={`${Math.max(0, (schoolInviteData.max_count || 1) - 1)} Accompanying Guest${Math.max(0, (schoolInviteData.max_count || 1) - 1) === 1 ? '' : 's'}`} 
                                  disabled
                                  readOnly
                                  style={{
                                    width: '100%',
                                    background: 'rgba(16, 185, 129, 0.08)',
                                    border: '1.5px solid #10B981',
                                    color: '#A7F3D0',
                                    fontWeight: 700,
                                    fontSize: '13px',
                                    cursor: 'not-allowed',
                                    paddingRight: '36px'
                                  }}
                                />
                                <span style={{ position: 'absolute', right: '12px', fontSize: '14px', opacity: 0.85, pointerEvents: 'none' }}>🔒</span>
                              </div>
                            ) : (
                              <input 
                                type="number" 
                                name="guests_count" 
                                min={0} 
                                max={10} 
                                placeholder="0"
                                value={formData.guests_count === '' || formData.guests_count === undefined ? '' : formData.guests_count} 
                                onChange={handleChange} 
                              />
                            )}
                          </div>

                          {/* Row 4: Course Duration & Start Date */}
                          <div className="auth-field">
                            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '22px', margin: '0 0 6px 0' }}>
                              <span style={{ whiteSpace: 'nowrap' }}>🏄 Course Duration</span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {(schoolInviteData?.course_duration || searchParams.get('course_duration')) ? (
                                  <span style={{
                                    fontSize: '10px',
                                    color: '#10B981',
                                    fontWeight: 800,
                                    background: 'rgba(16, 185, 129, 0.15)',
                                    border: '1px solid rgba(16, 185, 129, 0.35)',
                                    padding: '1px 6px',
                                    borderRadius: '4px',
                                    whiteSpace: 'nowrap'
                                  }}>
                                    🔒 Locked
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setIsManualDuration(prev => !prev)}
                                    style={{
                                      background: isManualDuration ? 'rgba(0, 242, 254, 0.15)' : 'rgba(255, 255, 255, 0.08)',
                                      border: isManualDuration ? '1px solid #00F2FE' : '1px solid rgba(255, 255, 255, 0.2)',
                                      color: isManualDuration ? '#00F2FE' : '#94A3B8',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      padding: '3px 8px',
                                      borderRadius: '6px',
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      transition: 'all 0.15s ease'
                                    }}
                                    title="Toggle between presets dropdown and typing manual days"
                                  >
                                    <span>{isManualDuration ? '📋 Choose Presets' : '✏️ Type Manually'}</span>
                                  </button>
                                )}
                              </div>
                            </label>

                            {!isManualDuration ? (
                              <select 
                                name="course_duration" 
                                value={formData.course_duration || ''} 
                                onChange={(e) => {
                                  if (e.target.value === '__custom_manual__') {
                                    setIsManualDuration(true);
                                  } else {
                                    handleChange(e);
                                  }
                                }}
                                disabled={Boolean(schoolInviteData?.course_duration || searchParams.get('course_duration'))}
                                style={(schoolInviteData?.course_duration || searchParams.get('course_duration')) ? { opacity: 0.9, cursor: 'not-allowed', borderColor: '#10B981', background: 'rgba(16, 185, 129, 0.08)' } : {}}
                              >
                                <option value="">-- Select Course Duration --</option>
                                <option value="1 Day Crash Course">1 Day Crash Course</option>
                                <option value="2 Days Course">2 Days Course</option>
                                <option value="3 Days Course">3 Days Course</option>
                                <option value="4 Days Course">4 Days Course</option>
                                <option value="5 Days Course">5 Days Course</option>
                                <option value="6 Days Course">6 Days Course</option>
                                <option value="7 Days Course">7 Days Course</option>
                                <option value="8 Days Course">8 Days Course</option>
                                <option value="9 Days Course">9 Days Course</option>
                                <option value="10 Days Course">10 Days Course</option>
                                <option value="12 Days Course">12 Days Course</option>
                                <option value="14 Days Course">14 Days Course</option>
                                {formData.course_duration && ![
                                  '1 Day Crash Course', '2 Days Course', '3 Days Course', '4 Days Course',
                                  '5 Days Course', '6 Days Course', '7 Days Course', '8 Days Course',
                                  '9 Days Course', '10 Days Course', '12 Days Course', '14 Days Course'
                                ].includes(formData.course_duration) && (
                                  <option value={formData.course_duration}>{formData.course_duration}</option>
                                )}
                                <option value="__custom_manual__">✏️ Custom / Type Days Manually...</option>
                              </select>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                  <input 
                                    type="number"
                                    min="1"
                                    max="365"
                                    placeholder="Enter days (e.g. 3, 5, 21)"
                                    value={(() => {
                                      const match = (formData.course_duration || '').match(/^(\d+)/);
                                      return match ? match[1] : (formData.course_duration || '');
                                    })()}
                                    onChange={e => {
                                      const val = e.target.value;
                                      const num = parseInt(val, 10);
                                      if (!isNaN(num) && num > 0) {
                                        const formatted = num === 1 ? '1 Day Crash Course' : `${num} Days Course`;
                                        handleChange({ target: { name: 'course_duration', value: formatted } });
                                      } else {
                                        handleChange({ target: { name: 'course_duration', value: val } });
                                      }
                                    }}
                                    disabled={Boolean(schoolInviteData?.course_duration || searchParams.get('course_duration'))}
                                    style={{
                                      paddingRight: '65px',
                                      fontWeight: 600,
                                      fontSize: '13.5px'
                                    }}
                                    autoFocus
                                  />
                                  <span style={{
                                    position: 'absolute',
                                    right: '12px',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    color: '#00F2FE',
                                    pointerEvents: 'none'
                                  }}>
                                    Days
                                  </span>
                                </div>
                                
                                {/* Quick Presets Pill Row */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 600 }}>Quick:</span>
                                  {[1, 3, 5, 7, 10, 14, 21, 30].map(d => {
                                    const label = d === 1 ? '1 Day Crash Course' : `${d} Days Course`;
                                    const isSelected = formData.course_duration === label;
                                    return (
                                      <button
                                        key={d}
                                        type="button"
                                        onClick={() => handleChange({ target: { name: 'course_duration', value: label } })}
                                        style={{
                                          background: isSelected ? '#00F2FE' : 'rgba(255, 255, 255, 0.06)',
                                          color: isSelected ? '#090D1A' : '#CBD5E1',
                                          border: isSelected ? '1px solid #00F2FE' : '1px solid rgba(255, 255, 255, 0.12)',
                                          borderRadius: '6px',
                                          padding: '2px 8px',
                                          fontSize: '11px',
                                          fontWeight: 700,
                                          cursor: 'pointer',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        {d}D
                                      </button>
                                    );
                                  })}
                                  <button
                                    type="button"
                                    onClick={() => setIsManualDuration(false)}
                                    style={{
                                      marginLeft: 'auto',
                                      background: 'transparent',
                                      border: 'none',
                                      color: '#00F2FE',
                                      fontSize: '11px',
                                      cursor: 'pointer',
                                      textDecoration: 'underline'
                                    }}
                                  >
                                    📋 Dropdown View
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="auth-field">
                            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '22px', margin: '0 0 6px 0' }}>
                              <span>Start Date <span style={{ color: '#EF4444' }}>*</span></span>
                              {(schoolInviteData?.start_date || searchParams.get('start_date')) ? (
                                <span style={{
                                  fontSize: '10px',
                                  color: '#10B981',
                                  fontWeight: 800,
                                  background: 'rgba(16, 185, 129, 0.15)',
                                  border: '1px solid rgba(16, 185, 129, 0.35)',
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  whiteSpace: 'nowrap'
                                }}>
                                  Locked
                                </span>
                              ) : (
                                <span style={{
                                  fontSize: '10px',
                                  color: '#EF4444',
                                  fontWeight: 700
                                }}>
                                  Required *
                                </span>
                              )}
                            </label>
                            <input 
                              type="date" 
                              name="start_date" 
                              value={(schoolInviteData?.start_date || searchParams.get('start_date')) || formData.start_date || ''} 
                              onChange={handleChange} 
                              required
                              disabled={Boolean(schoolInviteData?.start_date || searchParams.get('start_date'))}
                              style={{ 
                                colorScheme: 'dark',
                                ...(Boolean(schoolInviteData?.start_date || searchParams.get('start_date')) ? {
                                  opacity: 0.9, 
                                  cursor: 'not-allowed', 
                                  borderColor: '#10B981', 
                                  background: 'rgba(16, 185, 129, 0.08)'
                                } : {})
                              }} 
                            />
                          </div>

                          <div className="auth-field" style={{ marginTop: '12px' }}>
                            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '22px', margin: '0 0 6px 0' }}>
                              <span>Expected Session Slot <span style={{ color: '#EF4444' }}>*</span></span>
                              {(schoolInviteData?.session_time || searchParams.get('session_time')) ? (
                                <span style={{
                                  fontSize: '10px',
                                  color: '#10B981',
                                  fontWeight: 800,
                                  background: 'rgba(16, 185, 129, 0.15)',
                                  border: '1px solid rgba(16, 185, 129, 0.35)',
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  whiteSpace: 'nowrap'
                                }}>
                                  Fixed by School
                                </span>
                              ) : (
                                <span style={{
                                  fontSize: '10px',
                                  color: formData.session_time ? '#10B981' : '#F59E0B',
                                  fontWeight: 700,
                                  background: formData.session_time ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                                  border: formData.session_time ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(245, 158, 11, 0.3)',
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  whiteSpace: 'nowrap'
                                }}>
                                  {loadingSlots ? 'Loading slots...' : (formData.session_time ? 'Selected' : 'Required *')}
                                </span>
                              )}
                            </label>

                            {(schoolInviteData?.session_time || searchParams.get('session_time')) ? (
                              <div style={{
                                padding: '10px 14px',
                                borderRadius: '10px',
                                border: '1.5px solid #10B981',
                                background: 'rgba(16, 185, 129, 0.08)',
                                color: '#34D399',
                                fontWeight: 700,
                                fontSize: '13.5px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between'
                              }}>
                                <span>{schoolInviteData?.session_time || searchParams.get('session_time')}</span>
                                <span style={{ fontSize: '11px', color: '#10B981', fontWeight: 700 }}>Assigned</span>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                {(schoolSlots.length > 0 ? schoolSlots : [
                                  { time: '06:30 AM', duration: '120' },
                                  { time: '09:30 AM', duration: '120' },
                                  { time: '02:00 PM', duration: '120' }
                                ]).map((slot, sIdx) => {
                                  const displaySlot = formatSlotDisplayTime(slot);
                                  const isSelected = formData.session_time === displaySlot || formData.session_time === slot.time;
                                  return (
                                    <button
                                      key={slot.id || sIdx}
                                      type="button"
                                      onClick={() => setFormData(prev => ({ ...prev, session_time: displaySlot }))}
                                      style={{
                                        padding: '7px 14px',
                                        borderRadius: '8px',
                                        border: isSelected ? '1.5px solid #0D9488' : '1px solid rgba(255, 255, 255, 0.15)',
                                        background: isSelected ? 'rgba(13, 148, 136, 0.25)' : 'rgba(255, 255, 255, 0.05)',
                                        color: isSelected ? '#5EEAD4' : '#E2E8F0',
                                        fontWeight: isSelected ? 800 : 600,
                                        fontSize: '12px',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        transition: 'all 0.15s ease'
                                      }}
                                    >
                                      <span>{displaySlot}</span>
                                      {isSelected && <span style={{ color: '#5EEAD4', fontWeight: 900 }}>✓</span>}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>

                        {parseInt(formData.guests_count || 0) > 0 && (
                          <div style={{
                            marginTop: '16px',
                            background: 'rgba(15, 23, 42, 0.65)',
                            border: '1.5px solid rgba(13, 148, 136, 0.35)',
                            borderRadius: '14px',
                            padding: '16px',
                            boxShadow: '0 4px 20px rgba(0, 0, 0, 0.25)'
                          }}>
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '8px',
                              marginBottom: '14px',
                              paddingBottom: '10px',
                              borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
                            }}>
                              <div>
                                <h5 style={{ margin: 0, color: '#38BDF8', fontSize: '13px', fontWeight: 800, letterSpacing: '0.3px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span>👥</span>
                                  <span>Accompanying Guests Details</span>
                                </h5>
                                <div style={{ fontSize: '11.5px', color: '#94A3B8', marginTop: '2px' }}>
                                  Please fill in details for all {parseInt(formData.guests_count)} guest(s) in your group booking
                                </div>
                              </div>
                              <span style={{
                                fontSize: '11px',
                                fontWeight: 800,
                                color: '#10B981',
                                background: 'rgba(16, 185, 129, 0.12)',
                                border: '1px solid rgba(16, 185, 129, 0.3)',
                                padding: '3px 10px',
                                borderRadius: '20px',
                                whiteSpace: 'nowrap'
                              }}>
                                🔒 {parseInt(formData.guests_count)} Guest Slots Reserved
                              </span>
                            </div>

                            {Array.from({ length: parseInt(formData.guests_count) }).map((_, gIdx) => (
                              <div
                                key={gIdx}
                                style={{
                                  background: 'rgba(255, 255, 255, 0.03)',
                                  border: '1px solid rgba(255, 255, 255, 0.08)',
                                  borderRadius: '12px',
                                  padding: '14px 16px',
                                  marginBottom: gIdx < parseInt(formData.guests_count) - 1 ? '12px' : '0'
                                }}
                              >
                                <div style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  marginBottom: '12px',
                                  paddingBottom: '8px',
                                  borderBottom: '1px solid rgba(255, 255, 255, 0.06)'
                                }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{
                                      fontSize: '11px',
                                      fontWeight: 800,
                                      background: 'linear-gradient(135deg, #0D9488, #00F2FE)',
                                      color: '#090D1A',
                                      padding: '2px 8px',
                                      borderRadius: '6px'
                                    }}>
                                      Guest #{gIdx + 1}
                                    </span>
                                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#F1F5F9' }}>
                                      {formData.guests_details?.[gIdx]?.name?.trim() ? formData.guests_details[gIdx].name : `Guest Profile`}
                                    </span>
                                  </div>
                                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 600 }}>
                                    {gIdx + 1} of {parseInt(formData.guests_count)}
                                  </span>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px 14px' }}>
                                  {/* Full Name */}
                                  <div className="auth-field" style={{ minWidth: 0 }}>
                                    <label style={{ fontSize: '11.5px', color: '#94A3B8', fontWeight: 600, height: '18px', display: 'flex', alignItems: 'center' }}>
                                      Full Name <span style={{ color: '#FF4D6D', marginLeft: '3px' }}>*</span>
                                    </label>
                                    <input
                                      type="text"
                                      placeholder="e.g. Guest Name"
                                      value={formData.guests_details?.[gIdx]?.name || ''}
                                      onChange={e => handleGuestChange(gIdx, 'name', e.target.value)}
                                      required
                                    />
                                  </div>

                                  {/* Phone */}
                                  <div className="auth-field" style={{ minWidth: 0 }}>
                                    <label style={{ fontSize: '11.5px', color: '#94A3B8', fontWeight: 600, height: '18px', display: 'flex', alignItems: 'center' }}>
                                      WhatsApp / Phone
                                    </label>
                                    <input
                                      type="tel"
                                      placeholder="e.g. 9876543210"
                                      value={formData.guests_details?.[gIdx]?.whatsapp_number || ''}
                                      onChange={e => handleGuestChange(gIdx, 'whatsapp_number', e.target.value)}
                                    />
                                  </div>

                                  {/* Email */}
                                  <div className="auth-field" style={{ minWidth: 0 }}>
                                    <label style={{ fontSize: '11.5px', color: '#94A3B8', fontWeight: 600, height: '18px', display: 'flex', alignItems: 'center' }}>
                                      Email Address
                                    </label>
                                    <input
                                      type="email"
                                      placeholder="guest@example.com"
                                      value={formData.guests_details?.[gIdx]?.email || ''}
                                      onChange={e => handleGuestChange(gIdx, 'email', e.target.value)}
                                    />
                                  </div>

                                  {/* DOB */}
                                  <div className="auth-field" style={{ minWidth: 0 }}>
                                    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px', color: '#94A3B8', fontWeight: 600, height: '18px' }}>
                                      <span>DOB</span>
                                      {formData.guests_details?.[gIdx]?.dob && (
                                        <span style={{ color: '#00F2FE', fontWeight: 700 }}>
                                          Age: {calculateAge(formData.guests_details[gIdx].dob)} yrs
                                        </span>
                                      )}
                                    </label>
                                    <input
                                      type="date"
                                      value={formData.guests_details?.[gIdx]?.dob || ''}
                                      onChange={e => {
                                        const dobVal = e.target.value;
                                        const computedAge = calculateAge(dobVal);
                                        setFormData(prev => {
                                          const guests = [...(prev.guests_details || [])];
                                          while (guests.length <= gIdx) {
                                            guests.push({ name: '', whatsapp_number: '', email: '', dob: '', age: '', stance: 'regular', level: 'Beginner' });
                                          }
                                          guests[gIdx] = { ...guests[gIdx], dob: dobVal, age: computedAge };
                                          return { ...prev, guests_details: guests };
                                        });
                                      }}
                                      max={new Date().toISOString().split('T')[0]}
                                      style={{ colorScheme: 'dark' }}
                                    />
                                  </div>

                                  {/* Gender */}
                                  <div className="auth-field" style={{ minWidth: 0 }}>
                                    <label style={{ fontSize: '11.5px', color: '#94A3B8', fontWeight: 600, height: '18px', display: 'flex', alignItems: 'center' }}>
                                      Gender <span style={{ color: '#FF4D6D', marginLeft: '3px' }}>*</span>
                                    </label>
                                    <select
                                      value={formData.guests_details?.[gIdx]?.gender || ''}
                                      onChange={e => handleGuestChange(gIdx, 'gender', e.target.value)}
                                      required
                                    >
                                      <option value="">-- Select Gender --</option>
                                      <option value="Male">Male</option>
                                      <option value="Female">Female</option>
                                      <option value="Other">Other</option>
                                    </select>
                                  </div>

                                  {/* Surf Level */}
                                  <div className="auth-field" style={{ minWidth: 0 }}>
                                    <label style={{ fontSize: '11.5px', color: '#94A3B8', fontWeight: 600, height: '18px', display: 'flex', alignItems: 'center' }}>
                                      Surf Level
                                    </label>
                                    <select
                                      value={formData.guests_details?.[gIdx]?.level || 'Beginner'}
                                      onChange={e => handleGuestChange(gIdx, 'level', e.target.value)}
                                    >
                                      <option value="Beginner">Beginner</option>
                                      <option value="Advance Beginner">Advance Beginner</option>
                                      <option value="Intermediate">Intermediate</option>
                                      <option value="Advance Intermediate">Advance Intermediate</option>
                                      <option value="Pro">Pro</option>
                                    </select>
                                  </div>

                                  {/* Swimming Ability */}
                                  <div className="auth-field" style={{ minWidth: 0, gridColumn: 'span 2' }}>
                                    <label style={{ fontSize: '11.5px', color: '#94A3B8', fontWeight: 600, height: '18px', display: 'flex', alignItems: 'center' }}>
                                      Swimming Ability
                                    </label>
                                    <select
                                      value={formData.guests_details?.[gIdx]?.swimming_ability || 'Swimmer'}
                                      onChange={e => handleGuestChange(gIdx, 'swimming_ability', e.target.value)}
                                    >
                                      <option value="Swimmer">🏊 Swimmer</option>
                                      <option value="Non-Swimmer">🤿 Non-Swimmer</option>
                                    </select>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="auth-field" style={{ marginTop: '12px' }}>
                          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Assigned Surf School</span>
                            {(schoolInviteData || inviteData || searchParams.get('school')) && (
                              <span style={{ color: '#10B981', fontSize: '11px', fontWeight: 800 }}>
                                🔒 Locked: {schoolInviteData ? 'School Invite Link' : 'Auto-Selected via Link'}
                              </span>
                            )}
                          </label>
                          {(schoolInviteData || inviteData || searchParams.get('school')) ? (
                            <div style={{
                              padding: '12px 16px',
                              background: 'rgba(16, 185, 129, 0.12)',
                              border: '1.5px solid #10B981',
                              borderRadius: '8px',
                              color: '#FFFFFF',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '10px',
                              boxShadow: '0 0 12px rgba(16, 185, 129, 0.15)'
                            }}>
                              <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <span style={{ fontSize: '20px' }}>🏫</span>
                                <span style={{ color: '#FFFFFF', fontWeight: 800, fontSize: '15px', letterSpacing: '0.3px' }}>
                                  {(schoolInviteData?.school) || formData.school || searchParams.get('school') || 'Surf School'}
                                </span>
                              </span>
                              <span style={{ fontSize: '11px', background: '#10B981', color: '#FFFFFF', padding: '3px 8px', borderRadius: '4px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                Locked
                              </span>
                            </div>
                          ) : (
                            <select 
                              name="school" 
                              value={formData.school || ''} 
                              onChange={handleChange} 
                              style={{ fontWeight: 600 }}
                            >
                              <option value="">-- Select Surf School --</option>
                              {schoolsList.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Coach extra fields */}
                    {role === 'coach' && (
                      <div className="auth-role-subfields">
                        <h4 className="subfields-title">Coach Profile Details</h4>

                        <div className="auth-field" style={{ marginBottom: '12px' }}>
                          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>🏄 Affiliation / Surf School <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></span>
                          </label>
                          <select
                            name="school"
                            value={formData.school || ''}
                            onChange={(e) => {
                              const chosen = e.target.value;
                              const isAffiliated = chosen && chosen !== 'Individual / Freelance Coach';
                              const loc = isAffiliated ? getSchoolLocation(chosen) : '';
                              setFormData(prev => ({
                                ...prev,
                                school: chosen,
                                location: isAffiliated ? (loc || prev.location) : ''
                              }));
                            }}
                            required
                          >
                            <option value="">-- Select Affiliation / Surf School --</option>
                            <option value="Individual / Freelance Coach">👤 Individual / Freelance Coach (Independent)</option>
                            {schoolsList.filter(s => s !== 'Individual / Freelance Coach').map(s => (
                              <option key={s} value={s}>🏫 {s}</option>
                            ))}
                          </select>
                          <small style={{ color: '#94A3B8', fontSize: '11px', marginTop: '4px', display: 'block' }}>
                            Select your affiliated surf school, or choose 'Individual / Freelance Coach' if you coach independently. (Required)
                          </small>
                        </div>

                        {/* Coach Date of Birth & Gender */}
                        <div className="auth-fields-row" style={{ marginBottom: '12px' }}>
                          <div className="auth-field">
                            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span>Date of Birth (DOB) <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></span>
                              {formData.dob && (
                                <span style={{ color: '#00F2FE', fontSize: '11px', fontWeight: 700 }}>
                                  Age: {calculateAge(formData.dob)} yrs
                                </span>
                              )}
                            </label>
                            <input
                              type="date"
                              name="dob"
                              value={formData.dob || ''}
                              onChange={handleChange}
                              max={new Date().toISOString().split('T')[0]}
                              style={{ colorScheme: 'dark' }}
                              required
                            />
                          </div>

                          <div className="auth-field">
                            <label>Gender <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></label>
                            <select name="gender" value={formData.gender || 'Male'} onChange={handleChange} required>
                              <option value="Male">Male</option>
                              <option value="Female">Female</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>
                        </div>

                        {/* Coach Phone Number */}
                        <div className="auth-field" style={{ marginBottom: '12px' }}>
                          <label>Phone / WhatsApp Number <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></label>
                          <input
                            type="tel"
                            name="phone"
                            placeholder="e.g. 9876543210 (10 digits)"
                            value={formData.phone ?? ''}
                            onChange={handleChange}
                            required
                          />
                        </div>

                        <div className="auth-fields-row">
                          <div className="auth-field">
                            <label>Hourly Rate <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></label>
                            <input type="text" name="rates" placeholder="e.g. $75 / hr"
                              value={formData.rates} onChange={handleChange} required />
                          </div>
                          <div className="auth-field" ref={coachLocContainerRef} style={{ position: 'relative' }}>
                            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <span>Location / Region <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></span>
                              {isCoachSchoolAffiliated ? (
                                <span style={{ fontSize: '11px', color: '#0F766E', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                  🔒 Locked to School
                                </span>
                              ) : coachLocSearching && (
                                <span style={{ fontSize: '11px', color: '#00F2FE', display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}>
                                  <span className="auth-spinner" style={{ width: '10px', height: '10px', borderWidth: '1.5px', borderColor: '#00F2FE', borderTopColor: 'transparent' }} />
                                  Searching OSM...
                                </span>
                              )}
                            </label>
                            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                              <input
                                type="text"
                                name="location"
                                placeholder={isCoachSchoolAffiliated ? 'School location...' : 'e.g. North Shore, Oahu or Kovalam'}
                                value={isCoachSchoolAffiliated ? (getSchoolLocation(formData.school) || formData.location) : formData.location}
                                onChange={(e) => {
                                  if (!isCoachSchoolAffiliated) {
                                    handleCoachLocationChange(e.target.value);
                                  } else {
                                    handleChange(e);
                                  }
                                }}
                                onFocus={() => {
                                  if (!isCoachSchoolAffiliated) {
                                    if (coachLocSuggestions.length > 0) {
                                      setShowCoachLocDropdown(true);
                                    } else {
                                      handleCoachLocationChange(formData.location || '');
                                    }
                                  }
                                }}
                                readOnly={isCoachSchoolAffiliated}
                                disabled={isCoachSchoolAffiliated}
                                required={!isCoachSchoolAffiliated}
                                autoComplete="off"
                                style={isCoachSchoolAffiliated ? {
                                  background: '#F1F5F9',
                                  color: '#334155',
                                  borderColor: '#CBD5E1',
                                  fontWeight: 600,
                                  cursor: 'not-allowed',
                                  paddingRight: '36px'
                                } : {
                                  width: '100%',
                                  paddingRight: formData.location ? '38px' : '14px'
                                }}
                              />
                              {isCoachSchoolAffiliated ? (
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
                              ) : formData.location ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFormData(prev => ({ ...prev, location: '' }));
                                    setCoachLocSuggestions(POPULAR_LOCATIONS.slice(0, 6));
                                    setShowCoachLocDropdown(true);
                                  }}
                                  style={{
                                    position: 'absolute',
                                    right: '10px',
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#94A3B8',
                                    fontSize: '14px',
                                    cursor: 'pointer',
                                    padding: '4px 6px',
                                    borderRadius: '4px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    transition: 'color 0.15s'
                                  }}
                                  onMouseEnter={(e) => e.currentTarget.style.color = '#FFFFFF'}
                                  onMouseLeave={(e) => e.currentTarget.style.color = '#94A3B8'}
                                  title="Clear location"
                                >
                                  ✕
                                </button>
                              ) : (
                                <span
                                  style={{
                                    position: 'absolute',
                                    right: '12px',
                                    color: '#64748B',
                                    fontSize: '15px',
                                    pointerEvents: 'none'
                                  }}
                                >
                                  📍
                                </span>
                              )}
                            </div>

                            {!isCoachSchoolAffiliated && showCoachLocDropdown && coachLocSuggestions.length > 0 && (
                              <div
                                style={{
                                  position: 'absolute',
                                  top: '100%',
                                  left: 0,
                                  right: 0,
                                  marginTop: '4px',
                                  zIndex: 100,
                                  background: '#0B192C',
                                  border: '1.5px solid rgba(0, 242, 254, 0.4)',
                                  borderRadius: '10px',
                                  boxShadow: '0 12px 28px rgba(0, 0, 0, 0.8), 0 0 16px rgba(0, 242, 254, 0.15)',
                                  maxHeight: '220px',
                                  overflowY: 'auto',
                                  padding: '6px 0'
                                }}
                              >
                                <div style={{ padding: '6px 14px 4px', fontSize: '10.5px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.07)', marginBottom: '4px' }}>
                                  <span>📍 Location Suggestions</span>
                                  <span style={{ color: '#00F2FE', fontSize: '10px', fontWeight: 600 }}>OpenStreetMap</span>
                                </div>
                                {coachLocSuggestions.map((loc, idx) => (
                                  <div
                                    key={idx}
                                    onClick={() => selectCoachLocation(loc)}
                                    style={{
                                      padding: '9px 14px',
                                      fontSize: '13px',
                                      fontWeight: 600,
                                      color: '#F1F5F9',
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '8px',
                                      transition: 'background 0.15s ease'
                                    }}
                                    onMouseEnter={(e) => {
                                      e.currentTarget.style.background = 'rgba(0, 242, 254, 0.12)';
                                      e.currentTarget.style.color = '#00F2FE';
                                    }}
                                    onMouseLeave={(e) => {
                                      e.currentTarget.style.background = 'transparent';
                                      e.currentTarget.style.color = '#F1F5F9';
                                    }}
                                  >
                                    <span style={{ fontSize: '14px', flexShrink: 0 }}>📍</span>
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{loc}</span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {isCoachSchoolAffiliated ? (
                              <small style={{ color: '#0F766E', fontSize: '11px', marginTop: '4px', display: 'block', fontWeight: 600 }}>
                                🔒 Location locked to <strong>{formData.school}</strong>'s registered school location.
                              </small>
                            ) : (
                              <small style={{ color: '#94A3B8', fontSize: '11px', marginTop: '4px', display: 'block' }}>
                                Enter your primary coaching region or beach location (auto-suggestions will appear as you type via OpenStreetMap).
                              </small>
                            )}
                          </div>
                        </div>
                        <div className="auth-field">
                          <label>Coaching Specializations <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></label>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                            {['S&C', 'Nutrition', 'Video Analysis', 'Competition Strategy', 'Water Safety'].map(spec => (
                              <label key={spec} className="checkbox-label">
                                <input type="checkbox" checked={formData.specializations.includes(spec)}
                                  onChange={() => handleCheckboxChange(spec)} />
                                <span style={{ fontSize: '11px' }}>{spec}</span>
                              </label>
                            ))}
                          </div>
                        </div>

                        {/* Coach Certifications */}
                        <div className="auth-field" style={{ marginTop: '12px' }}>
                          <label>Certifications (comma separated) <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></label>
                          <input
                            type="text"
                            name="certifications"
                            placeholder="e.g. ISA Level 1, Surf Coach Safety, Lifeguard"
                            value={formData.certifications || ''}
                            onChange={handleChange}
                            required
                          />
                          <small style={{ color: '#94A3B8', fontSize: '11px', marginTop: '2px', display: 'block' }}>
                            Enter your coaching certifications or licenses (e.g. ISA, CPR, Lifeguard). (Required)
                          </small>
                        </div>

                        {/* Coach Languages Spoken */}
                        <div className="auth-field" style={{ marginTop: '12px' }}>
                          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Languages Spoken <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></span>
                            <span style={{ fontSize: '11px', color: '#94A3B8', fontWeight: 500 }}>Select tags or type below</span>
                          </label>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '6px' }}>
                            {['English', 'Tamil', 'Hindi', 'Malayalam', 'Kannada', 'Telugu', 'French', 'Spanish', 'German'].map(lang => {
                              const currentList = (formData.languages || '').split(',').map(s => s.trim()).filter(Boolean);
                              const isSelected = currentList.some(l => l.toLowerCase() === lang.toLowerCase());
                              return (
                                <button
                                  key={lang}
                                  type="button"
                                  onClick={() => {
                                    let updated;
                                    if (isSelected) {
                                      updated = currentList.filter(l => l.toLowerCase() !== lang.toLowerCase());
                                    } else {
                                      updated = [...currentList, lang];
                                    }
                                    setFormData(prev => ({ ...prev, languages: updated.join(', ') }));
                                  }}
                                  style={{
                                    background: isSelected ? 'rgba(13, 148, 136, 0.3)' : 'rgba(255, 255, 255, 0.05)',
                                    border: `1px solid ${isSelected ? '#0D9488' : 'rgba(255, 255, 255, 0.15)'}`,
                                    color: isSelected ? '#2DD4BF' : '#CBD5E1',
                                    borderRadius: '16px',
                                    padding: '3px 10px',
                                    fontSize: '11.5px',
                                    fontWeight: isSelected ? 700 : 500,
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease'
                                  }}
                                >
                                  {isSelected ? `✓ ${lang}` : `+ ${lang}`}
                                </button>
                              );
                            })}
                          </div>
                          <input
                            type="text"
                            name="languages"
                            placeholder="e.g. English, Tamil, Hindi"
                            value={formData.languages || ''}
                            onChange={handleChange}
                            required
                          />
                          <small style={{ color: '#94A3B8', fontSize: '11px', marginTop: '2px', display: 'block' }}>
                            Languages you speak and coach in. (Required)
                          </small>
                        </div>

                        {/* Coach Bio / Background */}
                        <div className="auth-field" style={{ marginTop: '12px' }}>
                          <label>Coach Bio / Background <span style={{ color: '#FF4D6D', fontWeight: 700 }}>*</span></label>
                          <textarea
                            name="bio"
                            rows={3}
                            placeholder="Share your surfing background, coaching philosophy, years of experience, or wave expertise..."
                            value={formData.bio || ''}
                            onChange={handleChange}
                            required
                            style={{
                              padding: '10px 14px',
                              background: 'rgba(255, 255, 255, 0.05)',
                              border: '1px solid rgba(255, 255, 255, 0.15)',
                              borderRadius: '10px',
                              fontSize: '13.5px',
                              color: '#FFFFFF',
                              fontFamily: 'inherit',
                              resize: 'vertical',
                              minHeight: '75px',
                              outline: 'none',
                              width: '100%',
                              boxSizing: 'border-box'
                            }}
                          />
                          <small style={{ color: '#94A3B8', fontSize: '11px', marginTop: '2px', display: 'block' }}>
                            Brief biography displayed on your coach profile page and athlete session card. (Required)
                          </small>
                        </div>
                      </div>
                    )}

                    {/* School Admin extra fields */}
                    {role === 'admin' && (
                      <div className="auth-role-subfields">
                        <h4 className="subfields-title">School Admin Details</h4>
                        <div className="auth-field">
                          <label>Your Surf School Name</label>
                          <input type="text" name="school" placeholder="Enter your surf school name"
                            value={formData.school || ''} onChange={handleChange} required />
                          <small style={{ color: '#94A3B8', fontSize: '11px', marginTop: '4px', display: 'block' }}>
                            This name will be saved dynamically as your official school dashboard name.
                          </small>
                        </div>
                        <div className="auth-field">
                          <label>Phone / WhatsApp Number <span style={{ color: '#EF4444', fontWeight: 700 }}>*</span></label>
                          <input
                            type="tel"
                            name="phone"
                            placeholder="e.g. 9876543210 (10 digits)"
                            value={formData.phone ?? ''}
                            onChange={handleChange}
                            required
                          />
                          <small style={{ color: '#94A3B8', fontSize: '11px', marginTop: '4px', display: 'block' }}>
                            Official contact phone number for your surf school.
                          </small>
                        </div>
                        <div className="auth-field" ref={schoolLocContainerRef} style={{ position: 'relative' }}>
                          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span>School Location <span style={{ color: '#EF4444' }}>*</span></span>
                            {schoolLocSearching && (
                              <span style={{ fontSize: '11px', color: '#00F2FE', display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}>
                                <span className="auth-spinner" style={{ width: '10px', height: '10px', borderWidth: '1.5px', borderColor: '#00F2FE', borderTopColor: 'transparent' }} />
                                Searching OpenStreetMap...
                              </span>
                            )}
                          </label>
                          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                            <input
                              type="text"
                              name="schoolLocation"
                              placeholder="e.g. Dapoli, Maharashtra or Kovalam, Chennai"
                              value={formData.schoolLocation || ''}
                              onChange={(e) => handleSchoolLocationChange(e.target.value)}
                              onFocus={() => {
                                if (schoolLocSuggestions.length > 0) {
                                  setShowSchoolLocDropdown(true);
                                } else {
                                  handleSchoolLocationChange(formData.schoolLocation || '');
                                }
                              }}
                              autoComplete="off"
                              required
                              style={{
                                width: '100%',
                                paddingRight: '38px'
                              }}
                            />
                            {formData.schoolLocation ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setFormData(prev => ({ ...prev, schoolLocation: '' }));
                                  setSchoolLocSuggestions(POPULAR_LOCATIONS.slice(0, 6));
                                  setShowSchoolLocDropdown(true);
                                }}
                                style={{
                                  position: 'absolute',
                                  right: '10px',
                                  background: 'transparent',
                                  border: 'none',
                                  color: '#94A3B8',
                                  fontSize: '14px',
                                  cursor: 'pointer',
                                  padding: '4px 6px',
                                  borderRadius: '4px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  transition: 'color 0.15s'
                                }}
                                onMouseEnter={(e) => e.currentTarget.style.color = '#FFFFFF'}
                                onMouseLeave={(e) => e.currentTarget.style.color = '#94A3B8'}
                                title="Clear location"
                              >
                                ✕
                              </button>
                            ) : (
                              <span
                                style={{
                                  position: 'absolute',
                                  right: '12px',
                                  color: '#64748B',
                                  fontSize: '15px',
                                  pointerEvents: 'none'
                                }}
                              >
                                📍
                              </span>
                            )}
                          </div>

                          {showSchoolLocDropdown && schoolLocSuggestions.length > 0 && (
                            <div
                              style={{
                                position: 'absolute',
                                top: '100%',
                                left: 0,
                                right: 0,
                                marginTop: '4px',
                                zIndex: 100,
                                background: '#0B192C',
                                border: '1.5px solid rgba(0, 242, 254, 0.4)',
                                borderRadius: '10px',
                                boxShadow: '0 12px 28px rgba(0, 0, 0, 0.8), 0 0 16px rgba(0, 242, 254, 0.15)',
                                maxHeight: '220px',
                                overflowY: 'auto',
                                padding: '6px 0'
                              }}
                            >
                              <div style={{ padding: '6px 14px 4px', fontSize: '10.5px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.07)', marginBottom: '4px' }}>
                                <span>📍 Location Suggestions</span>
                                <span style={{ color: '#00F2FE', fontSize: '10px', fontWeight: 600 }}>OpenStreetMap</span>
                              </div>
                              {schoolLocSuggestions.map((loc, idx) => (
                                <div
                                  key={idx}
                                  onClick={() => selectSchoolLocation(loc)}
                                  style={{
                                    padding: '9px 14px',
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    color: '#F1F5F9',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    transition: 'background 0.15s ease'
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.background = 'rgba(0, 242, 254, 0.12)';
                                    e.currentTarget.style.color = '#00F2FE';
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.background = 'transparent';
                                    e.currentTarget.style.color = '#F1F5F9';
                                  }}
                                >
                                  <span style={{ fontSize: '14px', flexShrink: 0 }}>📍</span>
                                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{loc}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          <small style={{ color: '#94A3B8', fontSize: '11px', marginTop: '4px', display: 'block' }}>
                            Enter your surf school's city or beach location (auto-suggestions will appear as you type via OpenStreetMap).
                          </small>
                        </div>
                      </div>
                    )}


                    <button 
                      type="submit" 
                      className="btn-primary auth-submit" 
                      disabled={loading || (schoolInviteData && (!schoolInviteData.valid || schoolInviteData.remaining <= 0))}
                      style={{
                        opacity: (schoolInviteData && (!schoolInviteData.valid || schoolInviteData.remaining <= 0)) ? 0.5 : 1,
                        cursor: (schoolInviteData && (!schoolInviteData.valid || schoolInviteData.remaining <= 0)) ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {loading ? <span className="auth-spinner" /> : (schoolInviteData && (!schoolInviteData.valid || schoolInviteData.remaining <= 0)) ? 'Invite Limit Reached' : 'Create Account'}
                    </button>
                  </form>
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* ── RIGHT PANEL (Image - rendered on the Left) ── */}
      <div className="auth-panel-right">
        <div 
          className="auth-image-brand" 
          onClick={() => navigate('/')} 
          style={{ cursor: 'pointer', zIndex: 2, alignSelf: 'flex-start' }}
        >
          <img
            src="/athnexlive-logo.png"
            alt="athnexlive"
            style={{ height: '70px', width: 'auto', objectFit: 'contain' }}
          />
        </div>
        <div style={{ position: 'relative', zIndex: 2, maxWidth: '500px' }}>
          <h1 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '48px', fontWeight: 800, color: '#FFFFFF', lineHeight: 1.1, marginBottom: '16px' }}>
            Master the ocean.
          </h1>
          <p style={{ fontSize: '18px', color: 'rgba(255,255,255,0.7)', lineHeight: 1.5, margin: 0 }}>
            Elevate your technique with high-performance analytics, video review, and professional athletic intelligence tools.
          </p>
        </div>
      </div>

      {/* ── 7-DAY ACCOUNT RETENTION & RESTORE MODAL ── */}
      {showRestoreModal && pendingDeletionData && (

        <div style={{
          position: 'fixed', inset: 0, zIndex: 99999,
          background: 'rgba(5, 11, 26, 0.85)', backdropFilter: 'blur(12px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
        }}>
          <div style={{
            background: '#FFFFFF', color: '#0F172A', borderRadius: '24px',
            width: '100%', maxWidth: '460px', padding: '28px',
            boxShadow: '0 25px 60px -15px rgba(0,0,0,0.5)',
            fontFamily: "'Outfit', 'Inter', -apple-system, sans-serif", position: 'relative'
          }}>
            <button
              type="button"
              onClick={() => {
                setShowRestoreModal(false);
                setPendingDeletionData(null);
                setErrorMsg('Account remains scheduled for deletion.');
              }}
              style={{
                position: 'absolute', top: '18px', right: '18px',
                width: '32px', height: '32px', borderRadius: '50%',
                border: 'none', background: '#F1F5F9', color: '#64748B',
                fontSize: '18px', cursor: 'pointer', display: 'flex',
                alignItems: 'center', justifyContent: 'center'
              }}
            >
              ×
            </button>

            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <div style={{
                width: '56px', height: '56px', borderRadius: '18px',
                background: 'rgba(14, 165, 233, 0.12)', border: '1px solid rgba(14, 165, 233, 0.25)',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '28px', marginBottom: '12px'
              }}>
                ⏳
              </div>
              <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                Account Scheduled for Deletion
              </h3>
              <div style={{ marginTop: '6px' }}>
                <span style={{
                  display: 'inline-block',
                  background: '#FEF3C7',
                  border: '1px solid #FCD34D',
                  color: '#92400E',
                  fontSize: '12px',
                  fontWeight: 700,
                  padding: '3px 10px',
                  borderRadius: '20px'
                }}>
                  {pendingDeletionData.days_remaining} Day(s) Left to Retain
                </span>
              </div>
            </div>

            {restoreError && (
              <div style={{
                background: '#FEF2F2', border: '1px solid #FECACA',
                color: '#DC2626', padding: '10px 14px', borderRadius: '10px',
                fontSize: '12.5px', fontWeight: 600, marginBottom: '16px'
              }}>
                ⚠️ {restoreError}
              </div>
            )}

            <div style={{
              background: '#F8FAFC', border: '1px solid #E2E8F0',
              borderRadius: '14px', padding: '14px 16px', marginBottom: '20px'
            }}>
              <p style={{ margin: '0 0 10px 0', fontSize: '13px', lineHeight: '1.5', color: '#334155' }}>
                Hello <strong>{pendingDeletionData.name || pendingDeletionData.email}</strong>, this account was scheduled for deletion on <strong>{new Date(pendingDeletionData.deletion_scheduled_at).toLocaleDateString()}</strong>.
              </p>
              <div style={{
                fontSize: '12.5px', color: '#0369A1', background: '#F0F9FF',
                border: '1px solid #BAE6FD', padding: '10px 12px', borderRadius: '10px',
                lineHeight: '1.5'
              }}>
                🛡️ <strong>All your data has been retained intact!</strong>
                <div style={{ fontSize: '11.5px', color: '#0284C7', marginTop: '3px' }}>
                  Your sessions, students, coaches, records, and preferences are fully preserved. Click below to cancel deletion and retain your account immediately.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                type="button"
                onClick={handleRestoreAccount}
                disabled={restoreLoading}
                style={{
                  width: '100%',
                  padding: '12px 20px',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #0284C7 0%, #06B6D4 100%)',
                  color: '#FFFFFF',
                  fontSize: '13.5px',
                  fontWeight: 800,
                  cursor: restoreLoading ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 14px rgba(2, 132, 199, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px'
                }}
              >
                {restoreLoading ? 'Restoring Account...' : '✅ Retain & Restore My Account'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowRestoreModal(false);
                  setPendingDeletionData(null);
                  setErrorMsg('Account remains scheduled for deletion.');
                }}
                style={{
                  width: '100%',
                  padding: '10px 16px',
                  borderRadius: '12px',
                  border: '1px solid #E2E8F0',
                  background: '#FFFFFF',
                  color: '#64748B',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Keep Deletion Scheduled (Leave Deactivated)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── NOTIFICATION MODAL: PREVIOUS ACCOUNT PENDING DELETION FOUND ── */}
      {showPreviousAccountModal && previousAccountPendingData && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 999999,
          background: 'rgba(5, 11, 26, 0.85)', backdropFilter: 'blur(12px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
        }}>
          <div style={{
            background: '#FFFFFF', color: '#0F172A', borderRadius: '24px',
            width: '100%', maxWidth: '480px', padding: '28px',
            boxShadow: '0 25px 60px -15px rgba(0,0,0,0.5)',
            fontFamily: "'Outfit', 'Inter', -apple-system, sans-serif", position: 'relative'
          }}>
            <button
              type="button"
              onClick={() => {
                setShowPreviousAccountModal(false);
                setPreviousAccountPendingData(null);
              }}
              style={{
                position: 'absolute', top: '18px', right: '18px',
                width: '32px', height: '32px', borderRadius: '50%',
                border: 'none', background: '#F1F5F9', color: '#64748B',
                fontSize: '18px', cursor: 'pointer', display: 'flex',
                alignItems: 'center', justifyContent: 'center'
              }}
            >
              ×
            </button>

            <div style={{ textAlign: 'center', marginBottom: '18px' }}>
              <div style={{
                width: '58px', height: '58px', borderRadius: '18px',
                background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '28px', marginBottom: '12px'
              }}>
                ⚠️
              </div>
              <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                Previous Account Found
              </h3>
              <div style={{ marginTop: '6px' }}>
                <span style={{
                  display: 'inline-block',
                  background: '#FEF3C7',
                  border: '1px solid #FCD34D',
                  color: '#92400E',
                  fontSize: '12px',
                  fontWeight: 700,
                  padding: '3px 10px',
                  borderRadius: '20px'
                }}>
                  ⏳ {previousAccountPendingData.days_remaining} Day(s) Left in 7-Day Retention Period
                </span>
              </div>
            </div>

            <div style={{
              background: '#F8FAFC', border: '1px solid #E2E8F0',
              borderRadius: '14px', padding: '16px', marginBottom: '20px'
            }}>
              <p style={{ margin: '0 0 10px 0', fontSize: '13px', lineHeight: '1.5', color: '#334155' }}>
                An account associated with <strong>{previousAccountPendingData.email}</strong> was recently scheduled for deletion and is still within the 7-day data retention window.
              </p>
              <div style={{
                fontSize: '12.5px', color: '#B45309', background: '#FFFBEB',
                border: '1px solid #FDE68A', padding: '10px 12px', borderRadius: '10px',
                lineHeight: '1.5'
              }}>
                🔔 <strong>Would you like to permanently delete the previous account and its data to create this new account?</strong>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                type="button"
                disabled={purgeLoading}
                onClick={async () => {
                  setPurgeLoading(true);
                  try {
                    const targetEmail = previousAccountPendingData.email;
                    // Purge the old account from backend
                    await fetch(`${API}/api/auth/purge-pending-account`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ email: targetEmail })
                    });
                    setShowPreviousAccountModal(false);
                    setPreviousAccountPendingData(null);
                    // If user is still on initial OTP step, send OTP now!
                    if (!otpVerified) {
                      await sendOTP(false, true);
                    } else {
                      await completeRegistration(null, true);
                    }
                  } catch (e) {
                    setShowPreviousAccountModal(false);
                    if (!otpVerified) {
                      await sendOTP(false, true);
                    } else {
                      await completeRegistration(null, true);
                    }
                  } finally {
                    setPurgeLoading(false);
                  }
                }}
                style={{
                  width: '100%',
                  padding: '13px 20px',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #EF4444 0%, #DC2626 100%)',
                  color: '#FFFFFF',
                  fontSize: '13.5px',
                  fontWeight: 800,
                  cursor: purgeLoading ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 14px rgba(239, 68, 68, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px'
                }}
              >
                {purgeLoading
                  ? 'Deleting Old Account...'
                  : (!otpVerified
                      ? '🗑️ Yes, Delete Previous Account & Send Verification Code'
                      : '🗑️ Yes, Delete Previous Account & Create New')}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowPreviousAccountModal(false);
                  setIsLogin(true);
                  setPendingDeletionData({
                    email: previousAccountPendingData.email,
                    days_remaining: previousAccountPendingData.days_remaining,
                    deletion_scheduled_at: previousAccountPendingData.deletion_scheduled_at,
                    name: previousAccountPendingData.email,
                    role: role
                  });
                  setShowRestoreModal(true);
                }}
                style={{
                  width: '100%',
                  padding: '11px 16px',
                  borderRadius: '12px',
                  border: '1.5px solid #0284C7',
                  background: '#F0F9FF',
                  color: '#0369A1',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                🔄 No, Restore Previous Account Instead
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowPreviousAccountModal(false);
                  setPreviousAccountPendingData(null);
                }}
                style={{
                  width: '100%',
                  padding: '9px 16px',
                  borderRadius: '12px',
                  border: '1px solid #E2E8F0',
                  background: '#FFFFFF',
                  color: '#64748B',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── IN-APP SOFTWARE UI MODAL: ACCOUNT RESTORED SUCCESS ── */}
      {restoreSuccessModal.isOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 999999,
            background: 'rgba(5, 11, 26, 0.85)',
            backdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            style={{
              background: '#FFFFFF',
              color: '#0F172A',
              borderRadius: '24px',
              width: '100%',
              maxWidth: '460px',
              padding: '34px 28px',
              boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.5)',
              textAlign: 'center',
              fontFamily: "'Outfit', 'Inter', -apple-system, sans-serif",
              position: 'relative'
            }}
          >
            {/* Top Emerald Icon with Glowing Ring */}
            <div
              style={{
                width: '68px',
                height: '68px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.12)',
                border: '2px solid rgba(16, 185, 129, 0.4)',
                boxShadow: '0 0 24px rgba(16, 185, 129, 0.25)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '32px',
                marginBottom: '16px'
              }}
            >
              🎉
            </div>

            <h3 style={{ margin: '0 0 8px 0', fontSize: '22px', fontWeight: 800, color: '#0F172A' }}>
              Welcome Back!
            </h3>
            <div style={{ marginBottom: '16px' }}>
              <span
                style={{
                  display: 'inline-block',
                  background: '#DCFCE7',
                  border: '1px solid #86EFAC',
                  color: '#15803D',
                  fontSize: '12px',
                  fontWeight: 800,
                  padding: '3px 14px',
                  borderRadius: '20px'
                }}
              >
                ✅ Account Retained & Fully Restored
              </span>
            </div>

            <div
              style={{
                background: '#F0FDF4',
                border: '1.5px solid #BBF7D0',
                borderRadius: '16px',
                padding: '16px 18px',
                marginBottom: '22px',
                textAlign: 'left'
              }}
            >
              <p style={{ margin: '0 0 6px 0', fontSize: '13.5px', lineHeight: '1.5', color: '#166534', fontWeight: 700 }}>
                Your account is active again and scheduled deletion is cancelled.
              </p>
              <p style={{ margin: 0, fontSize: '12px', lineHeight: '1.55', color: '#4B5563' }}>
                All your student profiles, coaching sessions, instructors, and reports have been safely preserved intact.
              </p>
            </div>

            <button
              type="button"
              onClick={handleProceedAfterRestore}
              style={{
                width: '100%',
                padding: '13px 20px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                color: '#FFFFFF',
                fontSize: '14px',
                fontWeight: 800,
                cursor: 'pointer',
                boxShadow: '0 4px 16px rgba(16, 185, 129, 0.4)',
                transition: 'all 0.2s ease',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
              onMouseEnter={(e) => (e.currentTarget.style.transform = 'translateY(-1px)')}
              onMouseLeave={(e) => (e.currentTarget.style.transform = 'none')}
            >
              <span>Enter Dashboard</span>
              <span>→</span>
            </button>
          </div>
        </div>
      )}

      {/* ── GOOGLE ACCOUNT SELECTOR MODAL ── */}
      {showGoogleModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(5, 11, 26, 0.85)', backdropFilter: 'blur(12px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
        }}>
          <div style={{
            background: '#FFFFFF', color: '#0F172A', borderRadius: '28px',
            width: '100%', maxWidth: '440px', padding: '32px 28px',
            boxShadow: '0 25px 60px -15px rgba(0,0,0,0.4)',
            fontFamily: "'Inter', -apple-system, sans-serif", position: 'relative'
          }}>
            <button type="button" onClick={() => { setShowGoogleModal(false); setCustomGoogleMode(false); }}
              style={{ position: 'absolute', top: '20px', right: '20px', width: '32px', height: '32px', borderRadius: '50%', border: 'none', background: '#F1F5F9', color: '#64748B', fontSize: '18px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              ×
            </button>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: '24px', marginTop: '4px' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '16px', background: '#F8FAFC', border: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px' }}>
                <svg width="26" height="26" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/>
                </svg>
              </div>
              <h3 style={{ margin: 0, fontSize: '21px', fontWeight: 700, color: '#0F172A' }}>Sign in with Google</h3>
              <p style={{ margin: '4px 0 0', fontSize: '13.5px', color: '#64748B' }}>to continue to <strong style={{ color: '#0F172A' }}>AiSurf Coaching</strong></p>
            </div>

            {savedAccounts.length > 0 && !customGoogleMode ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.8px', padding: '0 4px', marginBottom: '2px' }}>
                  Choose Account ({savedAccounts.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '280px', overflowY: 'auto' }}>
                  {savedAccounts.map((acc, idx) => (
                    <div key={idx} onClick={() => executeGoogleLogin(acc.email, acc.name, acc.image)}
                      style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '12px 14px', borderRadius: '16px', border: '1.5px solid #F1F5F9', background: '#FFFFFF', cursor: 'pointer', transition: 'all 0.2s' }}
                      onMouseEnter={e => { e.currentTarget.style.background = '#F8FAFC'; e.currentTarget.style.borderColor = '#4285F4'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = '#FFFFFF'; e.currentTarget.style.borderColor = '#F1F5F9'; }}>
                      {acc.image
                        ? <img src={acc.image} alt={acc.name} style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover' }} />
                        : <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'linear-gradient(135deg, #4285F4, #2563EB)', color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '16px' }}>
                            {(acc.name || acc.email || 'U')[0].toUpperCase()}
                          </div>
                      }
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '14px', fontWeight: 700, color: '#0F172A', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{acc.name}</div>
                        <div style={{ fontSize: '12px', color: '#64748B', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{acc.email}</div>
                      </div>
                      <button type="button" onClick={e => removeSavedAccount(e, acc.email)}
                        style={{ background: 'transparent', border: 'none', color: '#CBD5E1', fontSize: '18px', cursor: 'pointer', padding: '4px 8px', borderRadius: '8px' }}
                        onMouseEnter={e => { e.currentTarget.style.color = '#EF4444'; e.currentTarget.style.background = '#FEE2E2'; }}
                        onMouseLeave={e => { e.currentTarget.style.color = '#CBD5E1'; e.currentTarget.style.background = 'transparent'; }}>×</button>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => { setCustomGoogleMode(true); setGoogleEmail(''); setGoogleName(''); }}
                  style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '12px 14px', borderRadius: '16px', border: '1.5px dashed #CBD5E1', background: '#F8FAFC', cursor: 'pointer', marginTop: '4px', transition: 'all 0.2s' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#E2E8F0', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', fontWeight: 700 }}>+</div>
                  <div>
                    <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#334155' }}>Use another Google account</div>
                    <div style={{ fontSize: '11.5px', color: '#94A3B8' }}>Sign in with a different email address</div>
                  </div>
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '6px' }}>Google Email Address</label>
                  <input type="email" placeholder="e.g. you@gmail.com" value={googleEmail}
                    onChange={e => setGoogleEmail(e.target.value)} autoFocus className="google-input-box"
                    style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', border: '1.5px solid #CBD5E1', fontSize: '14.5px', boxSizing: 'border-box', color: '#0F172A', background: '#FFFFFF', outline: 'none' }} />
                </div>
                <div>
                  <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '6px' }}>Your Full Name <span style={{ fontWeight: 400, color: '#94A3B8' }}>(Optional)</span></label>
                  <input type="text" placeholder="e.g. Eric Sheldon" value={googleName}
                    onChange={e => setGoogleName(e.target.value)} className="google-input-box"
                    style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', border: '1.5px solid #CBD5E1', fontSize: '14.5px', boxSizing: 'border-box', color: '#0F172A', background: '#FFFFFF', outline: 'none' }} />
                </div>
                <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                  {savedAccounts.length > 0 && (
                    <button type="button" onClick={() => setCustomGoogleMode(false)}
                      style={{ padding: '12px 16px', borderRadius: '12px', border: '1.5px solid #E2E8F0', background: '#FFFFFF', color: '#475569', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}>
                      ← Back
                    </button>
                  )}
                  <button type="button" disabled={!googleEmail || loading} onClick={() => executeGoogleLogin(googleEmail, googleName)}
                    style={{ flex: 1, padding: '12px 20px', borderRadius: '12px', border: 'none', background: googleEmail ? 'linear-gradient(135deg, #4285F4, #2563EB)' : '#E2E8F0', color: googleEmail ? '#FFFFFF' : '#94A3B8', fontSize: '14px', fontWeight: 700, cursor: googleEmail ? 'pointer' : 'not-allowed' }}>
                    {loading ? 'Authenticating...' : 'Continue to AiSurf →'}
                  </button>
                </div>
              </div>
            )}

            <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid #F1F5F9', textAlign: 'center' }}>
              <p style={{ margin: 0, fontSize: '11px', color: '#94A3B8', lineHeight: 1.4 }}>
                To continue, Google will securely share your credentials with AiSurf.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Right Corner Branding */}
      <a
        href="https://rpntechworld.com"
        target="_blank"
        rel="noopener noreferrer"
        className="hero-corner-footer"
        style={{ position: 'fixed', bottom: '22px', right: '28px', zIndex: 999 }}
      >
        <span>Developed by</span>
        <span className="hero-footer-link">rpntechworld</span>
      </a>

      <style>{styles}</style>
    </div>
  );
};

const styles = `
.auth-page {
  display: flex;
  flex-direction: row-reverse;
  height: 100vh;
  min-height: 100vh;
  max-height: 100vh;
  background: #050B1A;
  font-family: 'Inter', sans-serif;
  overflow: hidden;
  position: relative;
  width: 100%;
}

.auth-panel-left {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-start;
  padding: 40px 70px 80px 70px;
  width: 720px;
  height: 100vh;
  max-height: 100vh;
  background: #050B1A;
  border-left: 1px solid rgba(255, 255, 255, 0.1);
  box-sizing: border-box;
  overflow-y: auto;
  overflow-x: hidden;
  flex-shrink: 0;
  -webkit-overflow-scrolling: touch;
}

.auth-panel-left::-webkit-scrollbar {
  width: 6px;
}
.auth-panel-left::-webkit-scrollbar-track {
  background: rgba(5, 11, 26, 0.6);
}
.auth-panel-left::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 4px;
}
.auth-panel-left::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.35);
}

.auth-panel-right {
  flex: 1;
  height: 100vh;
  min-height: 100vh;
  max-height: 100vh;
  position: sticky;
  top: 0;
  align-self: flex-start;
  background-image: linear-gradient(90deg, rgba(5,11,26,0.15) 0%, #050B1A 100%),
    url('https://images.unsplash.com/photo-1502680390469-be75c86b636f?auto=format&fit=crop&q=80&w=1600');
  background-size: cover;
  background-position: center center;
  background-repeat: no-repeat;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 60px 80px;
  box-sizing: border-box;
  overflow: hidden;
}

@media (min-width: 1025px) {
  .auth-panel-left .auth-brand {
    display: none;
  }
}

@media (max-width: 1024px) {
  .auth-page {
    height: auto !important;
    min-height: 100vh !important;
    max-height: none !important;
    overflow-y: auto !important;
  }
  .auth-panel-right { display: none; }
  .auth-panel-left {
    width: 100% !important;
    height: auto !important;
    max-height: none !important;
    padding: 40px 24px 60px 24px !important;
    overflow-y: visible !important;
  }
}

.auth-form, .auth-tabs, .auth-brand, .auth-title, .auth-subtitle,
.auth-error, .auth-success, .saved-accounts, .reg-steps {
  width: 100%;
  max-width: 560px;
}

.auth-brand {
  display: flex; align-items: center; gap: 8px;
  margin-bottom: 20px; align-self: flex-start;
}

.auth-brand-dot {
  width: 12px; height: 12px;
  background-color: #FF4D6D; border-radius: 50%;
}

.auth-brand-name {
  font-family: 'Outfit', sans-serif; font-weight: 800;
  font-size: 24px; color: #FFFFFF; letter-spacing: -0.5px;
}

.auth-title {
  font-family: 'Outfit', sans-serif; font-size: 28px;
  font-weight: 800; color: #FFFFFF; margin: 0 0 4px; text-align: left;
}

.auth-subtitle {
  font-size: 14px; color: #94A3B8; margin: 0 0 20px; line-height: 1.5; text-align: left;
}

.auth-error {
  background: rgba(244, 63, 94, 0.15); border: 1px solid rgba(244, 63, 94, 0.3);
  color: #FB7185; border-radius: 10px; padding: 12px 16px;
  font-size: 14px; font-weight: 500; margin-bottom: 16px;
}

.auth-success {
  background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.3);
  color: #6EE7B7; border-radius: 10px; padding: 12px 16px;
  font-size: 14px; font-weight: 500; margin-bottom: 16px;
}

/* Saved accounts */
.saved-accounts {
  display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px;
}

.saved-accounts-label {
  font-size: 11px; font-weight: 700; color: #64748B;
  text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px;
}

.saved-account-row {
  display: flex; align-items: center; gap: 12px;
  padding: 10px 12px; border-radius: 12px;
  border: 1px solid rgba(255,255,255,0.08);
  background: rgba(255,255,255,0.03); cursor: pointer;
  transition: all 0.2s;
}

.saved-account-row:hover {
  background: rgba(255,255,255,0.07);
  border-color: rgba(255,255,255,0.2);
}

.saved-account-avatar {
  width: 36px; height: 36px; border-radius: 50%;
  background: linear-gradient(135deg, #FF4D6D, #c0153a);
  display: flex; align-items: center; justify-content: center;
  font-weight: 700; font-size: 14px; color: #fff; overflow: hidden; flex-shrink: 0;
}

.saved-account-avatar img { width: 100%; height: 100%; object-fit: cover; }

.saved-account-info { flex: 1; min-width: 0; }

.saved-account-name {
  font-size: 13px; font-weight: 700; color: #FFFFFF;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

.saved-account-email {
  font-size: 11px; color: #64748B;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

.saved-account-badge {
  font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 6px;
  text-transform: capitalize; flex-shrink: 0;
}

.saved-account-badge.role-coach { background: #FEF3C7; color: #D97706; }
.saved-account-badge.role-admin { background: #EDE9FE; color: #7C3AED; }
.saved-account-badge.role-athlete { background: rgba(0,242,254,0.1); color: #00F2FE; }

.saved-account-remove {
  background: transparent; border: none; color: rgba(255,255,255,0.3);
  font-size: 18px; cursor: pointer; padding: 4px 6px; border-radius: 6px;
  line-height: 1; transition: all 0.15s;
}
.saved-account-remove:hover { color: #EF4444; background: rgba(239,68,68,0.1); }

/* Tabs */
.auth-tabs {
  display: flex; border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  margin-bottom: 20px; gap: 0;
}

.auth-tab {
  flex: 1; background: none; border: none;
  border-bottom: 2px solid transparent; color: #64748B;
  padding-bottom: 12px; font-size: 15px; font-weight: 600;
  cursor: pointer; transition: all 0.2s;
}

.auth-tab.active { color: #FF4D6D; border-bottom-color: #FF4D6D; }

/* Registration step indicator */
.reg-steps {
  display: flex; align-items: center; gap: 0;
  margin-bottom: 24px;
}

.reg-step {
  display: flex; flex-direction: column; align-items: center; gap: 4px;
}

.reg-step-num {
  width: 30px; height: 30px; border-radius: 50%;
  border: 2px solid rgba(255,255,255,0.15);
  background: rgba(255,255,255,0.04);
  display: flex; align-items: center; justify-content: center;
  font-size: 13px; font-weight: 700; color: #64748B;
  transition: all 0.3s;
}

.reg-step.active .reg-step-num {
  background: #FF4D6D; border-color: #FF4D6D; color: #FFFFFF;
}

.reg-step.done .reg-step-num {
  background: rgba(16,185,129,0.2); border-color: #10B981; color: #10B981;
}

.reg-step-label {
  font-size: 10px; font-weight: 600; color: #64748B;
  text-transform: uppercase; letter-spacing: 0.5px;
}

.reg-step.active .reg-step-label { color: #FF4D6D; }
.reg-step.done .reg-step-label { color: #10B981; }

.reg-step-line {
  flex: 1; height: 1px; background: rgba(255,255,255,0.1);
  margin: 0 8px; margin-bottom: 14px;
}

/* Form */
.auth-form {
  display: flex; flex-direction: column; gap: 14px;
  width: 100%; max-width: 560px;
}

.auth-field {
  display: flex; flex-direction: column; gap: 6px;
}

.auth-field label {
  font-size: 13px; font-weight: 600; color: #E2E8F0; letter-spacing: 0.2px;
}

.auth-field input,
.auth-field select,
.auth-field textarea {
  padding: 10px 14px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 10px; font-size: 14px; color: #FFFFFF;
  caret-color: #FFFFFF !important;
  outline: none; transition: all 0.2s;
}

.auth-field input[type="password"] {
  font-size: 15px;
  letter-spacing: 3px;
  caret-color: #FFFFFF !important;
}

.auth-field input::placeholder,
.auth-field textarea::placeholder { color: #64748B; }

.auth-field select option { background-color: #0D2040; color: #FFFFFF; }

.auth-field input:focus,
.auth-field select:focus,
.auth-field textarea:focus {
  border-color: #FF4D6D;
  box-shadow: 0 0 0 3px rgba(255, 77, 109, 0.2);
  background: rgba(255, 255, 255, 0.08);
  caret-color: #FFFFFF !important;
}

input:-webkit-autofill, input:-webkit-autofill:hover,
input:-webkit-autofill:focus, input:-webkit-autofill:active {
  transition: background-color 5000s ease-in-out 0s;
  -webkit-text-fill-color: #FFFFFF !important;
}

.auth-fields-row { display: flex; gap: 16px; flex-wrap: wrap; }
.auth-fields-row .auth-field { flex: 1; min-width: 0; }

.auth-submit {
  margin-top: 4px; padding: 12px;
  font-size: 15px; font-weight: 700;
  background: #FF4D6D; color: #FFFFFF;
  border-radius: 10px; border: none;
  cursor: pointer; display: flex; align-items: center;
  justify-content: center; min-height: 46px;
  transition: background 0.2s, transform 0.15s;
}
.auth-submit:hover:not(:disabled) { background: #e8374f; transform: translateY(-1px); }
.auth-submit:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }

.auth-forgot-btn {
  background: none; border: none; color: #64748B;
  font-size: 13px; cursor: pointer; text-align: right;
  padding: 0; margin-top: -6px; transition: color 0.2s;
  align-self: flex-end;
}
.auth-forgot-btn:hover { color: #FF4D6D; }

.auth-link-btn {
  background: none; border: none; color: #64748B;
  font-size: 13px; cursor: pointer; text-align: center;
  padding: 4px; transition: color 0.2s; width: 100%;
}
.auth-link-btn:hover:not(:disabled) { color: #00F2FE; }
.auth-link-btn:disabled { opacity: 0.4; cursor: not-allowed; }

.auth-role-subfields {
  padding: 18px 20px;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 14px;
  display: flex; flex-direction: column; gap: 14px;
}

.subfields-title {
  font-size: 13px; font-weight: 700; color: #FF4D6D;
  text-transform: uppercase; letter-spacing: 0.5px; margin: 0;
}

.student-profile-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 14px;
}

.checkbox-label {
  display: flex; align-items: center; gap: 8px;
  font-size: 13px; color: #E2E8F0; cursor: pointer;
}

.checkbox-label input { cursor: pointer; accent-color: #FF4D6D; }

.auth-spinner {
  width: 20px; height: 20px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: #FFFFFF; border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin { to { transform: rotate(360deg); } }

.auth-divider {
  display: flex; align-items: center; color: #64748B;
  font-size: 13px; gap: 12px; margin: 4px 0;
}
.auth-divider::before, .auth-divider::after {
  content: ''; flex: 1; border-bottom: 1px solid rgba(255,255,255,0.1);
}

.auth-sso-buttons { display: flex; gap: 16px; }

.sso-btn {
  flex: 1; padding: 11px; border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  background: rgba(255, 255, 255, 0.05); color: #FFFFFF;
  font-size: 14px; font-weight: 600; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  gap: 10px; transition: all 0.2s;
}
.sso-btn:hover {
  background: rgba(255,255,255,0.1);
  border-color: rgba(255,255,255,0.3);
}

.google-input-box {
  color: #0F172A !important; background-color: #FFFFFF !important;
  border: 1.5px solid #CBD5E1 !important; box-sizing: border-box !important;
}
.google-input-box:focus {
  color: #0F172A !important; background-color: #FFFFFF !important;
  border-color: #4285F4 !important;
  box-shadow: 0 0 0 3px rgba(66, 133, 244, 0.2) !important;
}

@media (max-width: 640px) {
  .auth-panel-left {
    width: 100% !important;
    padding: 24px 16px !important;
  }
  .auth-title {
    font-size: 24px !important;
  }
  .auth-subtitle {
    font-size: 13px !important;
    margin-bottom: 16px !important;
  }
  .auth-fields-row {
    flex-direction: column !important;
    gap: 12px !important;
  }
  .auth-fields-row .auth-field {
    width: 100% !important;
  }
  .guest-fields-grid {
    grid-template-columns: 1fr !important;
  }
  .student-profile-grid {
    grid-template-columns: 1fr !important;
    gap: 12px !important;
  }
  .auth-role-subfields {
    padding: 14px 12px !important;
  }
  .auth-sso-buttons {
    flex-direction: column !important;
  }
  .sso-btn {
    width: 100% !important;
  }
}
`;

export default AuthPage;
