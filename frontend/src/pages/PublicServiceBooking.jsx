import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { getCurrencySymbol, convertFromInr, useInrRates } from '../utils/currencies';

const API = import.meta.env.VITE_API_URL || '';

const slugify = (str = '') =>
  String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const normalizeServiceType = (svc) => {
  const raw = String(svc?.category || svc?.service_type || svc?.type || '').trim().toLowerCase();
  if (raw.includes('meal') || raw.includes('food') || raw.includes('breakfast') || raw.includes('lunch') || raw.includes('dinner')) {
    return 'Meals';
  }
  if (raw.includes('rent') || raw.includes('gear') || raw.includes('board') || raw.includes('equipment')) {
    return 'Rental';
  }
  if (raw.includes('stay') || raw.includes('lodge') || raw.includes('room') || raw.includes('accommodation')) {
    return 'Stay';
  }
  if (raw.includes('add') || raw.includes('extra') || raw.includes('recovery') || raw.includes('ice')) {
    return 'Add-ons';
  }
  return 'Session';
};

const isStayService = (svc) => {
  const raw = String(svc?.category || svc?.service_type || svc?.type || '').trim().toLowerCase();
  return raw.includes('stay') || raw.includes('lodge') || raw.includes('room') || raw.includes('accommodation');
};

const parsePriceNumber = (val) => {
  if (typeof val === 'number' && !Number.isNaN(val)) return val;
  const num = parseFloat(String(val || '').replace(/[^0-9.]/g, ''));
  return Number.isNaN(num) ? 0 : num;
};

const getServiceName = (svc) => svc?.name || svc?.title || svc?.service_name || 'Surf Experience';
const getServiceSlug = (svc) => slugify(getServiceName(svc));

const toLocalIso = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const buildDayObj = (d) => ({
  iso: toLocalIso(d),
  weekday: d.toLocaleDateString('en-US', { weekday: 'short' }),
  dayNum: d.getDate(),
  monthYear: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase(),
  shortLabel: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
  fullLabel: d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }),
});

const getDefaultDateObj = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 1);
  return d;
};

const buildMonthCalendarCells = (year, month) => {
  const firstDay = new Date(year, month, 1);
  const startWeekday = firstDay.getDay(); // 0 = Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startWeekday; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const d = new Date(year, month, day);
    cells.push(buildDayObj(d));
  }
  return cells;
};

const getTimeSlotsForService = (svc, schoolSlots = [], targetWeekday = '') => {
  if (Array.isArray(svc?.time_slots) && svc.time_slots.length > 0) {
    return svc.time_slots.map((slot, idx) => ({
      id: `slot-${idx}`,
      label: typeof slot === 'string' ? slot : `${slot.time || ''}${slot.spots ? ` · ${slot.spots} places left` : ''}`,
    }));
  }
  if (svc?.serving_window) {
    return [{ id: 'slot-0', label: `${svc.serving_window}` }];
  }
  if (Array.isArray(schoolSlots) && schoolSlots.length > 0) {
    const filtered = targetWeekday
      ? schoolSlots.filter((slot) => !Array.isArray(slot.days) || slot.days.length === 0 || slot.days.includes(targetWeekday))
      : schoolSlots;
    return filtered.map((slot, idx) => ({
      id: `slot-${idx}`,
      label: `${slot.time || slot.startTime || ''}${slot.duration ? ` (${slot.duration}m)` : ''}`,
    }));
  }
  return [];
};

const isoToDmy = (iso) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
};

const dmyToIso = (raw) => {
  const s = String(raw || '').trim();
  const dmy = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (dmy) {
    const [, dd, mm, yyyy] = dmy;
    const dNum = Number(dd);
    const mNum = Number(mm);
    const yNum = Number(yyyy);
    if (yNum >= 1900 && yNum <= 2100 && mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      const test = new Date(yNum, mNum - 1, dNum);
      if (test.getFullYear() === yNum && test.getMonth() === mNum - 1 && test.getDate() === dNum) {
        return `${yyyy}-${mm}-${dd}`;
      }
    }
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const yNum = Number(s.slice(0, 4));
    if (yNum >= 1900 && yNum <= 2100) return s;
  }
  return '';
};

function EditableDateField({ value, min, required, onChange, inputStyle }) {
  const [draft, setDraft] = React.useState(() => isoToDmy(value));
  const [focused, setFocused] = React.useState(false);
  const pickerRef = React.useRef(null);

  React.useEffect(() => {
    if (!focused) {
      setDraft(isoToDmy(value));
    }
  }, [value, focused]);

  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', width: '100%' }}>
      <input
        type="text"
        inputMode="numeric"
        maxLength={10}
        required={required}
        placeholder="DD-MM-YYYY"
        value={draft}
        onFocus={() => setFocused(true)}
        onChange={(e) => {
          const raw = String(e.target.value || '').replace(/[^\d-]/g, '');
          const isAdding = raw.length > draft.length;
          let nextVal = raw;

          if (raw.includes('-')) {
            const parts = raw.split('-');
            const dd = (parts[0] || '').slice(0, 2);
            const mm = (parts[1] || '').slice(0, 2);
            const yyyy = (parts.slice(2).join('') || '').slice(0, 4);
            if (parts.length === 2) {
              nextVal = `${dd}-${mm}`;
              if (isAdding && mm.length === 2 && e.target.selectionStart === nextVal.length) {
                nextVal = `${dd}-${mm}-`;
              }
            } else {
              nextVal = `${dd}-${mm}-${yyyy}`;
            }
          } else {
            const digits = raw.slice(0, 8);
            if (digits.length <= 2) {
              nextVal = digits;
              if (isAdding && digits.length === 2 && e.target.selectionStart === 2) {
                nextVal = `${digits}-`;
              }
            } else if (digits.length <= 4) {
              nextVal = `${digits.slice(0, 2)}-${digits.slice(2)}`;
            } else {
              nextVal = `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
            }
          }

          setDraft(nextVal);
          const iso = dmyToIso(nextVal);
          if (iso) onChange(iso);
        }}
        onBlur={() => {
          setFocused(false);
          const iso = dmyToIso(draft);
          if (iso) {
            onChange(iso);
            setDraft(isoToDmy(iso));
          } else {
            setDraft(isoToDmy(value));
          }
        }}
        style={{
          width: '100%',
          padding: '8px 34px 8px 10px',
          borderRadius: '8px',
          border: '1px solid #CBD5E1',
          fontSize: '13px',
          background: '#FFFFFF',
          color: '#0F172A',
          boxSizing: 'border-box',
          ...inputStyle,
        }}
      />
      <button
        type="button"
        aria-label="Open calendar"
        onClick={() => {
          if (pickerRef.current?.showPicker) {
            try {
              pickerRef.current.showPicker();
            } catch {
              pickerRef.current.focus();
            }
          } else {
            pickerRef.current?.click();
          }
        }}
        style={{
          position: 'absolute',
          right: '6px',
          background: 'none',
          border: 'none',
          padding: '4px',
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#475569',
        }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      </button>
      <input
        ref={pickerRef}
        type="date"
        min={min}
        value={value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const iso = e.target.value;
          if (!iso) return;
          setDraft(isoToDmy(iso));
          onChange(iso);
        }}
        style={{
          position: 'absolute',
          right: '6px',
          width: '1px',
          height: '1px',
          opacity: 0,
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}

export default function PublicServiceBooking() {
  const { schoolSlug, serviceSlug } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [school, setSchool] = useState(null);
  const [services, setServices] = useState([]);
  const [schoolSlots, setSchoolSlots] = useState([]);
  const [bookingConfig, setBookingConfig] = useState({ pageTitle: '', visibility: 'Public' });

  const [step, setStep] = useState(1); // 1: Choose & personalise, 2: Details & payment, 3: Confirmed
  const [selectedDateIso, setSelectedDateIso] = useState(() => toLocalIso(getDefaultDateObj()));
  const [sessionDays, setSessionDays] = useState(1);
  const [dateMode, setDateMode] = useState('single'); // 'single' | 'flexible'
  const [paymentChoice, setPaymentChoice] = useState('full'); // 'full' | 'advance'
  const [flexibleDates, setFlexibleDates] = useState(() => [toLocalIso(getDefaultDateObj())]);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const def = getDefaultDateObj();
    return { year: def.getFullYear(), month: def.getMonth() };
  });
  const [selectedSlotId, setSelectedSlotId] = useState('slot-0');
  const [participants, setParticipants] = useState(2);
  const [selectedExtras, setSelectedExtras] = useState({});
  const [extraDaysMap, setExtraDaysMap] = useState({});
  const [extraSessionDetailsMap, setExtraSessionDetailsMap] = useState({});

  const [guestForm, setGuestForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    dob: '',
    gender: '',
    level: 'Beginner',
    swimmingAbility: 'Swimmer',
    stance: 'regular',
    startDate: '',
    courseDuration: '1 Day Course',
    customCourseDuration: '',
    password: '',
    confirmPassword: '',
    emergencyContact: '',
    notes: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpInput, setEmailOtpInput] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailOtpLoading, setEmailOtpLoading] = useState(false);
  const [emailOtpMsg, setEmailOtpMsg] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [isSubmittingCheckout, setIsSubmittingCheckout] = useState(false);
  const [participantList, setParticipantList] = useState([
    { name: '', level: 'Beginner', gender: 'Male', dob: '', swimming_ability: 'Swimmer', whatsapp_number: '', email: '' },
    { name: '', level: 'Beginner', gender: 'Male', dob: '', swimming_ability: 'Swimmer', whatsapp_number: '', email: '' },
  ]);
  const [paymentMethod, setPaymentMethod] = useState('Razorpay');
  const [cardDetails, setCardDetails] = useState({ number: '', expiry: '', cvv: '' });
  const [agreedTerms, setAgreedTerms] = useState(true);
  const [confirmedRecord, setConfirmedRecord] = useState(null);
  const [paymentConfig, setPaymentConfig] = useState({
    configured: false,
    mode: 'none',
    razorpay_key_id: '',
    upi_id: '',
    upi_qr_url: '',
    cash_enabled: false,
    currency: 'INR',
    loading: true,
  });
  const [checkoutPayChoice, setCheckoutPayChoice] = useState('default'); // 'default' | 'cash'
  const [upiUtr, setUpiUtr] = useState('');
  const [upiProofUrl, setUpiProofUrl] = useState('');
  const [upiCopied, setUpiCopied] = useState(false);
  const [bookingPackageMode, setBookingPackageMode] = useState('surf_only'); // 'surf_only' | 'stay_surf'
  const [selectedStayServiceId, setSelectedStayServiceId] = useState('');
  const [selectedStayRoomName, setSelectedStayRoomName] = useState('');
  const [stayNights, setStayNights] = useState(1);
  const [stayCheckIn, setStayCheckIn] = useState(() => toLocalIso(getDefaultDateObj()));
  const [stayCheckOut, setStayCheckOut] = useState(() => {
    const d = getDefaultDateObj();
    d.setDate(d.getDate() + 1);
    return toLocalIso(d);
  });

  const addDaysIso = (isoStr, daysToAdd) => {
    const [yy, mm, dd] = (isoStr || toLocalIso(getDefaultDateObj())).split('-').map(Number);
    const d = new Date(yy, mm - 1, dd + daysToAdd);
    return toLocalIso(d);
  };

  const diffDaysIso = (startIso, endIso) => {
    if (!startIso || !endIso) return 1;
    const [y1, m1, d1] = startIso.split('-').map(Number);
    const [y2, m2, d2] = endIso.split('-').map(Number);
    const ms = new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1);
    return Math.max(1, Math.round(ms / 86400000));
  };

  useEffect(() => {
    setParticipantList((prev) => {
      const next = [];
      for (let i = 0; i < participants; i += 1) {
        next.push(prev[i] || { name: '', level: 'Beginner', gender: 'Male', dob: '', swimming_ability: 'Swimmer', whatsapp_number: '', email: '' });
      }
      return next;
    });
  }, [participants]);

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      setLoading(true);
      try {
        const res = await fetch(`${API}/api/schools`);
        const schoolsList = res.ok ? await res.json() : [];
        if (!active) return;

        const targetSlug = slugify(schoolSlug || '');
        const matched =
          (Array.isArray(schoolsList) ? schoolsList : []).find((s) => {
            const byName = slugify(s.name || '');
            let bySavedSlug = '';
            try {
              const savedCfg = JSON.parse(localStorage.getItem(`athnex_booking_page_${s.name}`) || '{}');
              bySavedSlug = slugify(savedCfg.slug || savedCfg.pageTitle || '');
            } catch {
              bySavedSlug = '';
            }
            return byName === targetSlug || (bySavedSlug && bySavedSlug === targetSlug);
          }) || null;

        if (!matched) {
          setSchool(null);
          setLoading(false);
          return;
        }

        setSchool(matched);

        try {
          const savedCfg = JSON.parse(localStorage.getItem(`athnex_booking_page_${matched.name}`) || 'null');
          setBookingConfig({
            pageTitle: savedCfg?.pageTitle || matched.name,
            visibility: savedCfg?.visibility || 'Public',
          });
        } catch {
          setBookingConfig({ pageTitle: matched.name, visibility: 'Public' });
        }

        let parsedServices = [];
        if (matched.services_json) {
          try {
            const sj = typeof matched.services_json === 'string' ? JSON.parse(matched.services_json) : matched.services_json;
            if (Array.isArray(sj)) parsedServices = sj;
          } catch {
            parsedServices = [];
          }
        }

        if (parsedServices.length === 0) {
          try {
            const posterRes = await fetch(
              `${API}/api/schools/poster?school=${encodeURIComponent(matched.name)}&school_id=${matched.id}&include_certificate=false`
            );
            if (posterRes.ok) {
              const posterData = await posterRes.json();
              if (Array.isArray(posterData?.services) && posterData.services.length > 0) {
                parsedServices = posterData.services;
              }
            }
          } catch {
            // ignore
          }
        }

        if (parsedServices.length === 0) {
          try {
            const localSvcs = JSON.parse(localStorage.getItem(`athnex_services_${matched.name}`) || '[]');
            if (Array.isArray(localSvcs)) parsedServices = localSvcs;
          } catch {
            parsedServices = [];
          }
        }

        const cleanServices = parsedServices
          .filter((svc) => Boolean(svc))
          .filter((svc) => {
            const vis = String(svc.visibility || '').trim().toLowerCase();
            const st = String(svc.status || '').trim().toLowerCase();
            return vis !== 'draft' && st !== 'draft';
          });

        setServices(cleanServices);

        try {
          const slotsRes = await fetch(
            `${API}/api/session-slots?school_id=${matched.id}&school_name=${encodeURIComponent(matched.name)}`
          );
          if (slotsRes.ok) {
            const slotsData = await slotsRes.json();
            if (active && Array.isArray(slotsData?.slots)) {
              setSchoolSlots(slotsData.slots.filter((s) => s.active !== false));
            }
          }
        } catch {
          // ignore slots fetch error
        }

        try {
          const payRes = await fetch(
            `${API}/api/public/payment-config?school_id=${matched.id}&school_name=${encodeURIComponent(matched.name)}`
          );
          if (payRes.ok) {
            const payData = await payRes.json();
            if (active) {
              setPaymentConfig({
                configured: Boolean(payData.configured),
                mode: payData.mode || (payData.configured ? 'razorpay' : 'none'),
                razorpay_key_id: payData.razorpay_key_id || '',
                upi_id: payData.upi_id || '',
                upi_qr_url: payData.upi_qr_url || '',
                cash_enabled: Boolean(payData.cash_enabled),
                currency: payData.currency || 'INR',
                allow_advance_payment: Boolean(payData.allow_advance_payment),
                advance_type: payData.advance_type || 'percent',
                advance_value: Number(payData.advance_value || 30),
                loading: false,
              });
            }
          } else if (active) {
            setPaymentConfig((prev) => ({ ...prev, loading: false }));
          }
        } catch {
          if (active) setPaymentConfig((prev) => ({ ...prev, loading: false }));
        }
      } catch {
        if (active) setSchool(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadData();
    return () => {
      active = false;
    };
  }, [schoolSlug, serviceSlug]);

  useEffect(() => {
    if (!school?.id || !selectedDateIso) return;
    let active = true;
    fetch(
      `${API}/api/session-slots?school_id=${school.id}&school_name=${encodeURIComponent(school.name)}&date=${encodeURIComponent(selectedDateIso)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((slotsData) => {
        if (active && Array.isArray(slotsData?.slots)) {
          setSchoolSlots(slotsData.slots.filter((s) => s.active !== false));
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [school?.id, school?.name, selectedDateIso]);

  const primaryService = useMemo(() => {
    if (!services.length) return null;
    const found = services.find((s) => getServiceSlug(s) === slugify(serviceSlug || ''));
    return found || services[0];
  }, [services, serviceSlug]);

  const stayServices = useMemo(() => {
    return services.filter((s) => {
      if (normalizeServiceType(s) !== 'Stay') return false;
      const vis = String(s.visibility || '').trim().toLowerCase();
      return vis !== 'unlisted' && vis !== 'draft';
    });
  }, [services]);

  const hasStayOfferings = Boolean(primaryService && stayServices.length > 0 && normalizeServiceType(primaryService) !== 'Stay');

  const activeStayService = useMemo(() => {
    if (!stayServices.length) return null;
    return stayServices.find((s) => String(s.id || getServiceSlug(s)) === String(selectedStayServiceId)) || stayServices[0];
  }, [stayServices, selectedStayServiceId]);

  const activeStayRooms = useMemo(() => {
    const rooms = Array.isArray(activeStayService?.stayRooms) ? activeStayService.stayRooms : [];
    return rooms.filter((r) => r.available !== false);
  }, [activeStayService]);

  const activeStayRoom = useMemo(() => {
    if (!activeStayRooms.length) return null;
    return activeStayRooms.find((r) => r.name === selectedStayRoomName) || activeStayRooms[0];
  }, [activeStayRooms, selectedStayRoomName]);

  const fxRates = useInrRates();
  const currCode = paymentConfig.currency || 'INR';
  const sym = getCurrencySymbol(currCode);
  const toCurr = (inrAmt) => convertFromInr(inrAmt, currCode, fxRates);

  const stayUnitPrice = toCurr(parsePriceNumber(activeStayRoom?.price) || parsePriceNumber(activeStayService?.price));
  const stayAddonItem = useMemo(() => {
    if (!hasStayOfferings || bookingPackageMode !== 'stay_surf' || !activeStayService) return null;
    const roomLabel = activeStayRoom ? `${activeStayRoom.name}${activeStayRoom.roomType ? ` (${activeStayRoom.roomType})` : ''}` : '';
    const dateRangeNote = stayCheckIn && stayCheckOut ? ` · ${stayCheckIn} to ${stayCheckOut}` : '';
    return {
      key: `stay-${activeStayService.id || getServiceSlug(activeStayService)}`,
      svc: activeStayService,
      type: 'Stay',
      name: `${roomLabel ? `${getServiceName(activeStayService)} · ${roomLabel}` : getServiceName(activeStayService)}${dateRangeNote}`,
      unitPrice: stayUnitPrice,
      qty: stayNights,
      total: stayUnitPrice * stayNights,
    };
  }, [hasStayOfferings, bookingPackageMode, activeStayService, activeStayRoom, stayUnitPrice, stayNights, stayCheckIn, stayCheckOut]);

  const extraServices = useMemo(() => {
    if (!primaryService) return [];
    const primarySlug = getServiceSlug(primaryService);
    const primaryTypeVal = normalizeServiceType(primaryService);
    return services.filter((s, idx) => {
      if (getServiceSlug(s) === primarySlug && services.indexOf(primaryService) === idx) return false;
      const sType = normalizeServiceType(s);
      if (primaryTypeVal === 'Session' && sType === 'Session') return false;
      if (hasStayOfferings && sType === 'Stay') return false;
      return true;
    });
  }, [services, primaryService, hasStayOfferings]);

  const todayIso = useMemo(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return toLocalIso(t);
  }, []);

  const calendarCells = useMemo(
    () => buildMonthCalendarCells(calendarMonth.year, calendarMonth.month),
    [calendarMonth.year, calendarMonth.month]
  );

  const calendarHeaderLabel = useMemo(() => {
    return new Date(calendarMonth.year, calendarMonth.month, 1)
      .toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      .toUpperCase();
  }, [calendarMonth.year, calendarMonth.month]);

  const isPrevMonthDisabled = useMemo(() => {
    const now = new Date();
    return calendarMonth.year < now.getFullYear() || (calendarMonth.year === now.getFullYear() && calendarMonth.month <= now.getMonth());
  }, [calendarMonth.year, calendarMonth.month]);

  const selectedDayObj = useMemo(() => {
    if (selectedDateIso && /^\d{4}-\d{2}-\d{2}$/.test(selectedDateIso)) {
      const [y, m, d] = selectedDateIso.split('-').map(Number);
      return buildDayObj(new Date(y, m - 1, d));
    }
    return buildDayObj(getDefaultDateObj());
  }, [selectedDateIso]);

  const timeSlots = useMemo(() => getTimeSlotsForService(primaryService, schoolSlots, selectedDayObj?.weekday), [primaryService, schoolSlots, selectedDayObj?.weekday]);
  const activeSlot = timeSlots.find((s) => s.id === selectedSlotId) || timeSlots[0] || null;

  const isFlexibleEnabled = Boolean(primaryService?.allowFlexibleDates);
  const isFlexibleActive = isFlexibleEnabled && dateMode === 'flexible';
  const effectiveFlexibleDates = useMemo(() => {
    const cleaned = Array.isArray(flexibleDates) ? flexibleDates.filter(Boolean).sort() : [];
    return cleaned.length > 0 ? cleaned : [selectedDateIso];
  }, [flexibleDates, selectedDateIso]);
  const activeDatesCount = isFlexibleActive ? effectiveFlexibleDates.length : Math.max(1, sessionDays);

  const singleRangeIsos = useMemo(() => {
    if (isFlexibleActive || activeDatesCount <= 1 || !selectedDateIso) return new Set();
    const [yy, mm, dd] = selectedDateIso.split('-').map(Number);
    const set = new Set();
    for (let i = 0; i < activeDatesCount; i += 1) {
      const d = new Date(yy, mm - 1, dd + i);
      set.add(toLocalIso(d));
    }
    return set;
  }, [isFlexibleActive, activeDatesCount, selectedDateIso]);

  const handleUpdateSessionDays = (nextDays) => {
    const clamped = Math.max(1, Math.min(30, nextDays));
    setSessionDays(clamped);
    const label = clamped === 1 ? '1 Day Course' : `${clamped} Days Course`;
    const presets = ['1 Day Course', '3 Days Course', '5 Days Course', '7 Days Course', '14 Days Course', '30 Days Course'];
    setGuestForm((prev) => ({
      ...prev,
      courseDuration: presets.includes(label) ? label : 'CUSTOM',
      customCourseDuration: presets.includes(label) ? '' : label,
    }));
  };

  const primaryPrice = toCurr(parsePriceNumber(primaryService?.price));
  const dayPricingTiers = useMemo(() => {
    if (!Array.isArray(primaryService?.dayPricing)) return [];
    return primaryService.dayPricing
      .map((t) => ({ days: Number(t.days), price: toCurr(Number(t.price)) }))
      .filter((t) => t.days > 0 && t.price >= 0 && !Number.isNaN(t.days) && !Number.isNaN(t.price))
      .sort((a, b) => a.days - b.days);
  }, [primaryService?.dayPricing, currCode, fxRates]);

  useEffect(() => {
    if (dayPricingTiers.length > 0 && sessionDays === 1 && !dayPricingTiers.some((t) => t.days === 1)) {
      handleUpdateSessionDays(dayPricingTiers[0].days);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryService?.id, dayPricingTiers.length]);

  const { perPersonPrimaryTotal, primaryUnitDisplay, matchedBaseDays, extraSessionDays } = useMemo(() => {
    if (dayPricingTiers.length === 0) {
      return {
        perPersonPrimaryTotal: primaryPrice * activeDatesCount,
        primaryUnitDisplay: primaryPrice,
        matchedBaseDays: null,
        extraSessionDays: 0,
      };
    }
    const oneDayTier = dayPricingTiers.find((t) => t.days === 1);
    const singleDayRate = oneDayTier
      ? oneDayTier.price
      : (primaryPrice > 0 ? primaryPrice : Math.round((dayPricingTiers[0].price / dayPricingTiers[0].days) * 100) / 100);
    const bestBaseTier = [...dayPricingTiers].reverse().find((t) => t.days <= activeDatesCount) || null;
    if (bestBaseTier) {
      const extraDays = Math.max(0, activeDatesCount - bestBaseTier.days);
      const totalPerPerson = bestBaseTier.price + extraDays * singleDayRate;
      return {
        perPersonPrimaryTotal: totalPerPerson,
        primaryUnitDisplay: totalPerPerson,
        matchedBaseDays: bestBaseTier.days,
        extraSessionDays: extraDays,
      };
    }
    const fallbackTotal = singleDayRate * activeDatesCount;
    return {
      perPersonPrimaryTotal: fallbackTotal,
      primaryUnitDisplay: fallbackTotal,
      matchedBaseDays: null,
      extraSessionDays: 0,
    };
  }, [dayPricingTiers, primaryPrice, activeDatesCount]);

  const primaryTotal = perPersonPrimaryTotal * participants;

  const chosenExtraItems = useMemo(() => {
    const extrasList = extraServices
      .map((svc, idx) => {
        const key = svc.id || `${getServiceSlug(svc)}-${idx}`;
        if (!selectedExtras[key]) return null;
        const unitPrice = toCurr(parsePriceNumber(svc.price));
        const typeStr = normalizeServiceType(svc);
        if (typeStr === 'Session') {
          const det = extraSessionDetailsMap[key] || {};
          const sDate = det.startDate || selectedDateIso;
          const eDate = det.endDate || sDate;
          const sQty = Math.max(1, Number(det.participants ?? participants) || 1);
          let daysCount = 1;
          if (/^\d{4}-\d{2}-\d{2}$/.test(sDate) && /^\d{4}-\d{2}-\d{2}$/.test(eDate) && eDate >= sDate) {
            const [y1, m1, d1] = sDate.split('-').map(Number);
            const [y2, m2, d2] = eDate.split('-').map(Number);
            daysCount = Math.max(1, Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000) + 1);
          }
          const dateLabel = sDate && eDate
            ? (sDate === eDate ? isoToDmy(sDate) : `${isoToDmy(sDate)} to ${isoToDmy(eDate)}`)
            : '';
          return {
            key,
            svc,
            type: typeStr,
            name: dateLabel ? `${getServiceName(svc)} (${dateLabel})` : getServiceName(svc),
            unitPrice,
            qty: sQty,
            days: daysCount,
            startDate: sDate,
            endDate: eDate,
            total: unitPrice * sQty * daysCount,
          };
        }
        const daysCount = (typeStr === 'Rental' || typeStr === 'Add-ons')
          ? Math.max(1, Number(extraDaysMap[key] || 1))
          : 1;
        return {
          key,
          svc,
          type: typeStr,
          name: getServiceName(svc),
          unitPrice,
          qty: participants,
          days: daysCount,
          total: unitPrice * participants * daysCount,
        };
      })
      .filter(Boolean);
    return stayAddonItem ? [stayAddonItem, ...extrasList] : extrasList;
  }, [extraServices, selectedExtras, extraDaysMap, extraSessionDetailsMap, selectedDateIso, participants, stayAddonItem]);

  const grandTotal = primaryTotal + chosenExtraItems.reduce((sum, item) => sum + item.total, 0);

  const isAdvanceEnabled = (Boolean(primaryService?.allowAdvancePayment) || Boolean(paymentConfig?.allow_advance_payment)) && grandTotal > 0;
  const advanceAmount = useMemo(() => {
    if (!isAdvanceEnabled) return grandTotal;
    const useServiceCfg = Boolean(primaryService?.allowAdvancePayment);
    const advType = useServiceCfg ? (primaryService?.advanceType || 'percent') : (paymentConfig?.advance_type || 'percent');
    const advVal = useServiceCfg ? Number(primaryService?.advanceValue || 30) : Number(paymentConfig?.advance_value || 30);
    if (advType === 'fixed') {
      return Math.min(grandTotal, Math.max(1, advVal || 1));
    }
    const pct = Math.min(99, Math.max(1, advVal || 30));
    return Math.round(((grandTotal * pct) / 100) * 100) / 100;
  }, [isAdvanceEnabled, paymentConfig?.allow_advance_payment, paymentConfig?.advance_type, paymentConfig?.advance_value, primaryService?.allowAdvancePayment, primaryService?.advanceType, primaryService?.advanceValue, grandTotal]);
  const isAdvanceSelected = isAdvanceEnabled && paymentChoice === 'advance';
  const payableNow = isAdvanceSelected ? advanceAmount : grandTotal;
  const remainingBalance = isAdvanceSelected ? Math.max(0, Math.round((grandTotal - advanceAmount) * 100) / 100) : 0;

  const effectivePayMode =
    checkoutPayChoice === 'cash' && paymentConfig.cash_enabled
      ? 'cash'
      : (paymentConfig.mode === 'none' || paymentConfig.mode === 'cash') && paymentConfig.cash_enabled
        ? 'cash'
        : paymentConfig.mode;

  const allExtraParticipantsFilled =
    participants <= 1 ||
    participantList.slice(1, participants).every((p) => Boolean((p?.name || '').trim()));

  const isCheckoutReady = Boolean(
    emailVerified &&
    guestForm.firstName.trim() &&
    guestForm.email.trim() &&
    guestForm.phone.replace(/\D/g, '').length >= 10 &&
    guestForm.dob &&
    guestForm.gender &&
    guestForm.password.length >= 6 &&
    guestForm.password === guestForm.confirmPassword &&
    guestForm.emergencyContact.trim() &&
    allExtraParticipantsFilled &&
    agreedTerms &&
    effectivePayMode !== 'none' &&
    (effectivePayMode !== 'upi_manual' || upiUtr.trim())
  );

  const toggleExtra = (key) => {
    setSelectedExtras((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const calculateAgeFromDob = (dobString) => {
    if (!dobString) return null;
    const birthDate = new Date(dobString);
    if (Number.isNaN(birthDate.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age -= 1;
    return age >= 0 ? age : null;
  };

  const loadRazorpayScript = () =>
    new Promise((resolve) => {
      if (window.Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const loadInstamojoScript = () =>
    new Promise((resolve) => {
      if (window.Instamojo) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://js.instamojo.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  // Handle Instamojo redirect-return (?payment_request_id=...&payment_id=...&payment_status=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const prId = params.get('payment_request_id');
    const payId = params.get('payment_id');
    const payStatus = params.get('payment_status');
    if (!prId || !payId) return;

    const rawSnap = sessionStorage.getItem('athnex_pending_instamojo_checkout');
    if (!rawSnap) return;
    let snap = null;
    try {
      snap = JSON.parse(rawSnap);
    } catch {
      return;
    }
    if (!snap || !snap.refCode) return;

    // Clean Instamojo query params from URL
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    window.history.replaceState({}, '', cleanUrl);

    if (payStatus && payStatus.toLowerCase() !== 'credit') {
      sessionStorage.removeItem('athnex_pending_instamojo_checkout');
      setCheckoutError('Instamojo payment was not completed. Please try again.');
      setStep(2);
      return;
    }

    (async () => {
      setStep(2);
      setIsSubmittingCheckout(true);
      try {
        const verifyRes = await fetch(`${API}/api/public/instamojo/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            booking_ref: snap.refCode,
            payment_request_id: prId,
            payment_id: payId,
          }),
        });
        const verifyData = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || verifyData.status !== 'paid') {
          throw new Error(verifyData.detail || 'Instamojo payment verification failed.');
        }

        let createdStudentId = null;
        const signupRes = await fetch(`${API}/api/auth/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(snap.signupBody),
        });
        const signupData = await signupRes.json().catch(() => ({}));
        if (signupRes.ok) {
          if (signupData.access_token || signupData.token) {
            const tok = signupData.access_token || signupData.token;
            sessionStorage.setItem('token', tok);
            localStorage.setItem('token', tok);
          }
          if (signupData.user) {
            const uObj = { ...signupData.user, school: snap.schoolName, school_name: snap.schoolName };
            sessionStorage.setItem('user', JSON.stringify(uObj));
            localStorage.setItem('user', JSON.stringify(uObj));
            createdStudentId = uObj.student_id || signupData.student?.id || null;
          } else if (signupData.student?.id) {
            createdStudentId = signupData.student.id;
          }
          if (createdStudentId) {
            fetch(`${API}/api/school/bookings/${encodeURIComponent(snap.refCode)}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ student_id: createdStudentId }),
            }).catch(() => { });
          }
        }
        sessionStorage.removeItem('athnex_pending_instamojo_checkout');
        const record = { ...snap.recordBase, studentId: createdStudentId, instamojoPaymentId: payId, paymentMethod: 'Instamojo' };
        setConfirmedRecord(record);
        setStep(3);
        setIsSubmittingCheckout(false);
        if (createdStudentId) {
          navigate(`/students/${createdStudentId}`, { replace: true });
        }
      } catch (err) {
        setCheckoutError(err.message || 'Instamojo payment verification failed.');
        setIsSubmittingCheckout(false);
      }
    })();
  }, [navigate]);

  const handleSendEmailOtp = async () => {
    const cleanEmail = guestForm.email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setCheckoutError('Please enter a valid email address first.');
      return;
    }
    setCheckoutError('');
    setEmailOtpMsg('');
    setEmailOtpLoading(true);
    try {
      const res = await fetch(`${API}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, purpose: 'signup', role: 'athlete' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCheckoutError(data.detail || data.message || 'Could not send OTP to this email.');
        return;
      }
      setEmailOtpSent(true);
      setEmailOtpMsg(`OTP sent to ${cleanEmail}. Check your inbox.`);
    } catch {
      setCheckoutError('Network error while sending OTP.');
    } finally {
      setEmailOtpLoading(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    const cleanEmail = guestForm.email.trim().toLowerCase();
    if (!emailOtpInput.trim()) {
      setCheckoutError('Please enter the 6-digit OTP.');
      return;
    }
    setCheckoutError('');
    setEmailOtpLoading(true);
    try {
      const res = await fetch(`${API}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          otp: emailOtpInput.trim(),
          purpose: 'signup',
          role: 'athlete',
          name: `${guestForm.firstName} ${guestForm.lastName}`.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCheckoutError(data.detail || 'Invalid or expired OTP.');
        return;
      }
      setEmailVerified(true);
      setEmailOtpSent(false);
      setEmailOtpMsg('Email verified!');
    } catch {
      setCheckoutError('Network error while verifying OTP.');
    } finally {
      setEmailOtpLoading(false);
    }
  };

  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    if (!school || !primaryService || !agreedTerms) return;
    setCheckoutError('');

    const phoneDigits = guestForm.phone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      setCheckoutError('Please enter a valid 10-digit WhatsApp / phone number.');
      return;
    }
    if (!guestForm.dob) {
      setCheckoutError('Please select your Date of Birth.');
      return;
    }
    if (!guestForm.gender) {
      setCheckoutError('Please select your Gender.');
      return;
    }
    if (!guestForm.password || guestForm.password.length < 6) {
      setCheckoutError('Password must be at least 6 characters.');
      return;
    }
    if (guestForm.password !== guestForm.confirmPassword) {
      setCheckoutError('Passwords do not match.');
      return;
    }
    if (!effectivePayMode || effectivePayMode === 'none') {
      setCheckoutError('Payment is not configured by this school yet. Please contact the school admin.');
      return;
    }
    if (effectivePayMode === 'razorpay' && !paymentConfig.razorpay_key_id) {
      setCheckoutError('Razorpay key is missing for this school. Please contact the school admin.');
      return;
    }
    if (effectivePayMode === 'upi_manual' && !upiUtr.trim()) {
      setCheckoutError('Please enter your UPI UTR / Transaction Reference ID after paying.');
      return;
    }

    const fullGuestName = `${guestForm.firstName} ${guestForm.lastName}`.trim() || 'Guest';
    const firstNameOnly = guestForm.firstName.trim() || fullGuestName.split(' ')[0] || 'Guest';
    const cleanSlotTime = String(activeSlot?.label || '').replace(/\s*\(\d+m\)\s*/i, '').trim();
    const chosenCourseDuration =
      guestForm.courseDuration === 'CUSTOM'
        ? guestForm.customCourseDuration.trim() || primaryService.duration || '1 Day Course'
        : guestForm.courseDuration || primaryService.duration || '1 Day Course';
    const baseServiceName = getServiceName(primaryService);
    const dayPkgSummary =
      matchedBaseDays && extraSessionDays > 0
        ? `${activeDatesCount} Days (${matchedBaseDays}D + ${extraSessionDays} Extra)`
        : activeDatesCount > 1
          ? `${activeDatesCount} Days`
          : '';
    const extrasSummary = chosenExtraItems
      .map((x) => (x.days && x.days > 1 ? `${x.name} (${x.days}d)` : x.name))
      .join(', ');
    const fullBookingServiceName =
      [baseServiceName, dayPkgSummary].filter(Boolean).join(' · ') +
      (extrasSummary ? ` + ${extrasSummary}` : '');
    const bookingNotesText = [
      guestForm.notes.trim(),
      dayPkgSummary ? `Duration: ${dayPkgSummary}` : '',
      extrasSummary ? `Add-ons: ${extrasSummary}` : '',
      isAdvanceSelected
        ? `Advance Paid: ₹${payableNow.toFixed(2)} | Total: ₹${grandTotal.toFixed(2)} | Balance Due: ₹${remainingBalance.toFixed(2)}`
        : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const extraGuestsDetails = participantList.slice(1).map((p, i) => ({
      name: p.name.trim() || `Participant ${i + 1}`,
      level: p.level || 'Beginner',
      gender: p.gender || 'Male',
      dob: p.dob || '',
      swimming_ability: p.swimming_ability || 'Swimmer',
      whatsapp_number: (p.whatsapp_number || '').trim(),
      email: (p.email || '').trim(),
    }));
    const refCode = `ATH-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

    setIsSubmittingCheckout(true);

    // Pre-payment check: if email is already registered, auto-verify via login with their password
    let existingAuthData = null;
    try {
      const chkRes = await fetch(`${API}/api/public/check-email?email=${encodeURIComponent(guestForm.email.trim().toLowerCase())}`);
      if (chkRes.ok) {
        const chkData = await chkRes.json();
        if (chkData && chkData.available === false) {
          const loginRes = await fetch(`${API}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: guestForm.email.trim().toLowerCase(),
              password: guestForm.password,
              role: 'athlete',
            }),
          });
          if (loginRes.ok) {
            existingAuthData = await loginRes.json().catch(() => null);
          } else {
            setCheckoutError('This email is already registered. Enter your existing account password to continue, or use a different email.');
            setIsSubmittingCheckout(false);
            return;
          }
        }
      }
    } catch {
      // ignore check error and proceed
    }

    if (!existingAuthData && !emailVerified) {
      setCheckoutError('Please verify your email with the OTP code before proceeding to payment.');
      setIsSubmittingCheckout(false);
      return;
    }

    // Branch A: Direct UPI / QR OR Cash at School Manual Verification Flow
    if (effectivePayMode === 'upi_manual' || effectivePayMode === 'cash') {
      const isCashMode = effectivePayMode === 'cash';
      try {
        let createdStudentId = null;
        if (existingAuthData) {
          if (existingAuthData.access_token || existingAuthData.token) {
            const tok = existingAuthData.access_token || existingAuthData.token;
            sessionStorage.setItem('token', tok);
            localStorage.setItem('token', tok);
          }
          createdStudentId = existingAuthData.user?.student_id || existingAuthData.student?.id || null;
          if (existingAuthData.user) {
            const uObj = {
              ...existingAuthData.user,
              student_id: createdStudentId,
              school: school.name,
              school_name: school.name,
            };
            sessionStorage.setItem('user', JSON.stringify(uObj));
            localStorage.setItem('user', JSON.stringify(uObj));
            window.dispatchEvent(new Event('user_updated'));
          }
        } else {
          const signupRes = await fetch(`${API}/api/auth/signup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: guestForm.email.trim().toLowerCase(),
              password: guestForm.password,
              role: 'athlete',
              name: fullGuestName,
              dob: guestForm.dob,
              age: calculateAgeFromDob(guestForm.dob),
              gender: guestForm.gender,
              level: guestForm.level || 'Beginner',
              swimming_ability: guestForm.swimmingAbility || 'Swimmer',
              stance: guestForm.stance || 'regular',
              phone: guestForm.phone.trim(),
              whatsapp_number: guestForm.phone.trim(),
              course_duration: chosenCourseDuration,
              start_date: selectedDayObj.iso,
              session_time: cleanSlotTime,
              reminder_preference: 'WhatsApp Text',
              guests_count: Math.max(0, participants - 1),
              guests_details: extraGuestsDetails,
              school: school.name,
            }),
          });
          const signupData = await signupRes.json().catch(() => ({}));
          if (!signupRes.ok) {
            throw new Error(signupData.detail || signupData.message || 'Could not create student profile.');
          }
          if (signupData.access_token || signupData.token) {
            const tok = signupData.access_token || signupData.token;
            sessionStorage.setItem('token', tok);
            localStorage.setItem('token', tok);
          }
          createdStudentId = signupData.user?.student_id || signupData.student?.id || null;
          if (signupData.user) {
            const uObj = {
              ...signupData.user,
              student_id: createdStudentId,
              school: school.name,
              school_name: school.name,
              approval_status:
                normalizeServiceType(primaryService) === 'Session' || chosenExtraItems.some((x) => x.type === 'Session')
                  ? 'pending'
                  : 'approved',
            };
            sessionStorage.setItem('user', JSON.stringify(uObj));
            localStorage.setItem('user', JSON.stringify(uObj));
            window.dispatchEvent(new Event('user_updated'));
          }
        }

        const upiRes = await fetch(`${API}${isCashMode ? '/api/public/cash/submit-request' : '/api/public/upi/submit-request'}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            school_id: school.id,
            school_name: school.name,
            student_id: createdStudentId,
            service_type: normalizeServiceType(primaryService),
            service_name: fullBookingServiceName,
            extras: chosenExtraItems.map((x) => ({ name: x.name, type: x.type, total: x.total })),
            date_str: isFlexibleActive ? effectiveFlexibleDates.join(', ') : selectedDayObj.iso,
            time_str: activeSlot?.label || '',
            duration_mins: Number(primaryService.duration_mins || 120),
            people: participants,
            amount: payableNow,
            currency: paymentConfig.currency || 'INR',
            customer_name: fullGuestName,
            customer_email: guestForm.email.trim().toLowerCase(),
            customer_phone: guestForm.phone.trim(),
            participants: [
              { name: fullGuestName, level: guestForm.level || 'Beginner' },
              ...extraGuestsDetails.map((g) => ({ name: g.name, level: g.level })),
            ],
            emergency_contact: guestForm.emergencyContact.trim(),
            notes: bookingNotesText,
            booking_ref: refCode,
            upi_utr: isCashMode ? 'CASH' : upiUtr.trim(),
            upi_proof_url: isCashMode ? '' : upiProofUrl,
          }),
        });
        const upiData = await upiRes.json().catch(() => ({}));
        if (!upiRes.ok) {
          throw new Error(upiData.detail || (isCashMode ? 'Could not submit cash booking request.' : 'Could not submit UPI payment request.'));
        }

        const record = {
          ref: refCode,
          schoolName: school.name,
          serviceName: fullBookingServiceName,
          serviceType: normalizeServiceType(primaryService),
          primaryNotes: primaryService.description || '',
          primaryCoach: primaryService.coach_name || '',
          date: isFlexibleActive ? effectiveFlexibleDates.join(', ') : selectedDayObj.iso,
          dateLabel: isFlexibleActive ? `Flexible (${effectiveFlexibleDates.length} days): ${effectiveFlexibleDates.join(', ')}` : selectedDayObj.fullLabel,
          timeSlot: activeSlot?.label || '',
          quantity: participants,
          studentId: createdStudentId,
          isPendingUpi: true,
          upiUtr: upiUtr.trim(),
          participants: [
            { name: fullGuestName, level: guestForm.level || 'Beginner' },
            ...extraGuestsDetails.map((g) => ({ name: g.name, level: g.level })),
          ],
          extras: chosenExtraItems.map((x) => ({
            name: x.name,
            type: x.type,
            total: x.total,
            timeLabel: x.svc?.serving_window || x.svc?.duration || 'Flexible',
            notes: x.svc?.description || '',
          })),
          total: grandTotal,
          firstName: firstNameOnly,
          guestName: fullGuestName,
          guestEmail: guestForm.email.trim(),
          guestPhone: guestForm.phone.trim(),
          emergencyContact: guestForm.emergencyContact.trim(),
          paymentMethod: 'UPI (Pending Verification)',
          notes: guestForm.notes.trim(),
          createdAt: new Date().toISOString(),
        };
        try {
          const key = `athnex_public_bookings_${school.name}`;
          const existing = JSON.parse(localStorage.getItem(key) || '[]');
          localStorage.setItem(key, JSON.stringify([record, ...(Array.isArray(existing) ? existing : [])]));
        } catch {
          // ignore
        }
        setIsSubmittingCheckout(false);
        navigate(createdStudentId ? `/students/${createdStudentId}` : '/');
      } catch (err) {
        setCheckoutError(err.message || 'Could not submit UPI payment request.');
        setIsSubmittingCheckout(false);
      }
      return;
    }

    const completePaidSignup = async (paymentId, methodLabel) => {
      let createdStudentId = null;
      const signupRes = await fetch(`${API}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: guestForm.email.trim().toLowerCase(),
          password: guestForm.password,
          role: 'athlete',
          name: fullGuestName,
          dob: guestForm.dob,
          age: calculateAgeFromDob(guestForm.dob),
          gender: guestForm.gender,
          level: guestForm.level || 'Beginner',
          swimming_ability: guestForm.swimmingAbility || 'Swimmer',
          stance: guestForm.stance || 'regular',
          phone: guestForm.phone.trim(),
          whatsapp_number: guestForm.phone.trim(),
          course_duration: chosenCourseDuration,
          start_date: selectedDayObj.iso,
          session_time: cleanSlotTime,
          reminder_preference: 'WhatsApp Text',
          guests_count: Math.max(0, participants - 1),
          guests_details: extraGuestsDetails,
          school: school.name,
        }),
      });

      const signupData = await signupRes.json().catch(() => ({}));
      if (!signupRes.ok) {
        setCheckoutError(
          signupData.detail ||
          signupData.message ||
          `Payment succeeded (${paymentId}), but account creation hit an issue. Reference: ${refCode}`
        );
      } else {
        if (signupData.access_token || signupData.token) {
          const tok = signupData.access_token || signupData.token;
          sessionStorage.setItem('token', tok);
          localStorage.setItem('token', tok);
        }
        if (signupData.user) {
          const uObj = { ...signupData.user, school: school.name, school_name: school.name };
          sessionStorage.setItem('user', JSON.stringify(uObj));
          localStorage.setItem('user', JSON.stringify(uObj));
          createdStudentId = uObj.student_id || signupData.student?.id || null;
        } else if (signupData.student?.id) {
          createdStudentId = signupData.student.id;
        }

        if (createdStudentId) {
          fetch(`${API}/api/school/bookings/${encodeURIComponent(refCode)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ student_id: createdStudentId }),
          }).catch(() => { });
        }
      }

      const record = {
        ref: refCode,
        schoolName: school.name,
        serviceName: getServiceName(primaryService),
        serviceType: normalizeServiceType(primaryService),
        primaryNotes: primaryService.description || '',
        primaryCoach: primaryService.coach_name || '',
        date: isFlexibleActive ? effectiveFlexibleDates.join(', ') : selectedDayObj.iso,
        dateLabel: isFlexibleActive ? `Flexible (${effectiveFlexibleDates.length} days): ${effectiveFlexibleDates.join(', ')}` : selectedDayObj.fullLabel,
        timeSlot: activeSlot?.label || '',
        quantity: participants,
        studentId: createdStudentId,
        razorpayPaymentId: paymentId,
        participants: [
          { name: fullGuestName, level: guestForm.level || 'Beginner' },
          ...extraGuestsDetails.map((g) => ({ name: g.name, level: g.level })),
        ],
        extras: chosenExtraItems.map((x) => ({
          name: x.name,
          type: x.type,
          total: x.total,
          timeLabel: x.svc?.serving_window || x.svc?.duration || 'Flexible',
          notes: x.svc?.description || '',
        })),
        total: grandTotal,
        firstName: firstNameOnly,
        guestName: fullGuestName,
        guestEmail: guestForm.email.trim(),
        guestPhone: guestForm.phone.trim(),
        emergencyContact: guestForm.emergencyContact.trim(),
        paymentMethod: methodLabel,
        cardLast4: '',
        notes: guestForm.notes.trim(),
        createdAt: new Date().toISOString(),
      };

      try {
        const key = `athnex_public_bookings_${school.name}`;
        const existing = JSON.parse(localStorage.getItem(key) || '[]');
        localStorage.setItem(key, JSON.stringify([record, ...(Array.isArray(existing) ? existing : [])]));
      } catch {
        // ignore storage quota errors
      }

      setIsSubmittingCheckout(false);
      setConfirmedRecord(record);
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    // Branch B: Instamojo Checkout Flow
    if (paymentConfig.mode === 'instamojo') {
      let reqData;
      try {
        const redirectTarget = `${window.location.origin}${window.location.pathname}`;
        const reqRes = await fetch(`${API}/api/public/instamojo/create-request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            school_id: school.id,
            school_name: school.name,
            service_type: normalizeServiceType(primaryService),
            service_name: fullBookingServiceName,
            extras: chosenExtraItems.map((x) => ({ name: x.name, type: x.type, total: x.total })),
            date_str: isFlexibleActive ? effectiveFlexibleDates.join(', ') : selectedDayObj.iso,
            time_str: activeSlot?.label || '',
            duration_mins: Number(primaryService.duration_mins || 120),
            people: participants,
            amount: payableNow,
            currency: paymentConfig.currency || 'INR',
            customer_name: fullGuestName,
            customer_email: guestForm.email.trim().toLowerCase(),
            customer_phone: guestForm.phone.trim(),
            participants: [
              { name: fullGuestName, level: guestForm.level || 'Beginner' },
              ...extraGuestsDetails.map((g) => ({ name: g.name, level: g.level })),
            ],
            emergency_contact: guestForm.emergencyContact.trim(),
            notes: bookingNotesText,
            booking_ref: refCode,
            redirect_url: redirectTarget,
          }),
        });
        reqData = await reqRes.json().catch(() => ({}));
        if (!reqRes.ok || !reqData.longurl || !reqData.payment_request_id) {
          throw new Error(reqData.detail || 'Could not initiate Instamojo payment.');
        }
      } catch (err) {
        setCheckoutError(err.message || 'Could not initiate Instamojo payment.');
        setIsSubmittingCheckout(false);
        return;
      }

      // Persist snapshot in case Instamojo performs a full-page redirect
      try {
        sessionStorage.setItem(
          'athnex_pending_instamojo_checkout',
          JSON.stringify({
            refCode,
            schoolName: school.name,
            signupBody: {
              email: guestForm.email.trim().toLowerCase(),
              password: guestForm.password,
              role: 'athlete',
              name: fullGuestName,
              dob: guestForm.dob,
              age: calculateAgeFromDob(guestForm.dob),
              gender: guestForm.gender,
              level: guestForm.level || 'Beginner',
              swimming_ability: guestForm.swimmingAbility || 'Swimmer',
              stance: guestForm.stance || 'regular',
              phone: guestForm.phone.trim(),
              whatsapp_number: guestForm.phone.trim(),
              course_duration: chosenCourseDuration,
              start_date: selectedDayObj.iso,
              session_time: cleanSlotTime,
              reminder_preference: 'WhatsApp Text',
              guests_count: Math.max(0, participants - 1),
              guests_details: extraGuestsDetails,
              school: school.name,
            },
            recordBase: {
              ref: refCode,
              schoolName: school.name,
              serviceName: getServiceName(primaryService),
              serviceType: normalizeServiceType(primaryService),
              date: isFlexibleActive ? effectiveFlexibleDates.join(', ') : selectedDayObj.iso,
              dateLabel: isFlexibleActive ? `Flexible (${effectiveFlexibleDates.length} days): ${effectiveFlexibleDates.join(', ')}` : selectedDayObj.fullLabel,
              timeSlot: activeSlot?.label || '',
              quantity: participants,
              total: grandTotal,
              firstName: firstNameOnly,
              guestName: fullGuestName,
              guestEmail: guestForm.email.trim(),
              guestPhone: guestForm.phone.trim(),
              emergencyContact: guestForm.emergencyContact.trim(),
              notes: guestForm.notes.trim(),
              createdAt: new Date().toISOString(),
            },
          })
        );
      } catch {
        // ignore
      }

      const sdkReady = await loadInstamojoScript();
      if (sdkReady && window.Instamojo) {
        window.Instamojo.configure({
          handlers: {
            onSuccess: async (imResponse) => {
              try {
                const payId = imResponse?.paymentId || imResponse?.payment_id || '';
                const verifyRes = await fetch(`${API}/api/public/instamojo/verify`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    booking_ref: refCode,
                    payment_request_id: reqData.payment_request_id,
                    payment_id: payId,
                  }),
                });
                const verifyData = await verifyRes.json().catch(() => ({}));
                if (!verifyRes.ok || verifyData.status !== 'paid') {
                  throw new Error(verifyData.detail || 'Instamojo payment verification failed.');
                }
                sessionStorage.removeItem('athnex_pending_instamojo_checkout');
                await completePaidSignup(payId, 'Instamojo');
              } catch (err) {
                setCheckoutError(err.message || 'Instamojo verification failed.');
                setIsSubmittingCheckout(false);
              }
            },
            onFailure: () => {
              setIsSubmittingCheckout(false);
              setCheckoutError('Instamojo payment failed. Please try again.');
            },
            onClose: () => {
              setIsSubmittingCheckout(false);
            },
          },
        });
        window.Instamojo.open(reqData.longurl);
      } else {
        window.location.href = reqData.longurl;
      }
      return;
    }

    const sdkReady = await loadRazorpayScript();
    if (!sdkReady || !window.Razorpay) {
      setCheckoutError('Could not load Razorpay Checkout. Please check your internet connection.');
      setIsSubmittingCheckout(false);
      return;
    }

    let orderData;
    try {
      const orderRes = await fetch(`${API}/api/public/razorpay/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_id: school.id,
          school_name: school.name,
          service_type: normalizeServiceType(primaryService),
          service_name: fullBookingServiceName,
          date_str: isFlexibleActive ? effectiveFlexibleDates.join(', ') : selectedDayObj.iso,
          time_str: activeSlot?.label || '',
          duration_mins: Number(primaryService.duration_mins || 120),
          people: participants,
          amount: payableNow,
          currency: paymentConfig.currency || 'INR',
          customer_name: fullGuestName,
          customer_email: guestForm.email.trim().toLowerCase(),
          customer_phone: guestForm.phone.trim(),
          participants: [
            { name: fullGuestName, level: guestForm.level || 'Beginner' },
            ...extraGuestsDetails.map((g) => ({ name: g.name, level: g.level })),
          ],
          emergency_contact: guestForm.emergencyContact.trim(),
          notes: bookingNotesText,
          booking_ref: refCode,
        }),
      });
      orderData = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok || !orderData.order_id) {
        throw new Error(orderData.detail || 'Could not initiate Razorpay order.');
      }
    } catch (err) {
      setCheckoutError(err.message || 'Could not initiate payment. Please try again.');
      setIsSubmittingCheckout(false);
      return;
    }

    const rzp = new window.Razorpay({
      key: orderData.key_id,
      amount: orderData.amount,
      currency: orderData.currency || 'INR',
      name: school.name,
      description: `${getServiceName(primaryService)} (${participants} ${participants === 1 ? 'person' : 'people'})`,
      order_id: orderData.order_id,
      prefill: {
        name: fullGuestName,
        email: guestForm.email.trim().toLowerCase(),
        contact: guestForm.phone.trim(),
      },
      theme: { color: '#0F766E' },
      modal: {
        ondismiss: () => {
          setIsSubmittingCheckout(false);
          setCheckoutError('Payment was cancelled. Your account and booking were not created.');
        },
      },
      handler: async (rzpResponse) => {
        try {
          const verifyRes = await fetch(`${API}/api/public/razorpay/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              booking_ref: refCode,
              razorpay_order_id: rzpResponse.razorpay_order_id,
              razorpay_payment_id: rzpResponse.razorpay_payment_id,
              razorpay_signature: rzpResponse.razorpay_signature,
            }),
          });
          const verifyData = await verifyRes.json().catch(() => ({}));
          if (!verifyRes.ok || verifyData.status !== 'paid') {
            throw new Error(verifyData.detail || 'Payment verification failed.');
          }

          await completePaidSignup(rzpResponse.razorpay_payment_id, 'Razorpay');
        } catch (err) {
          setCheckoutError(err.message || 'Payment verification error. Please contact the school.');
          setIsSubmittingCheckout(false);
        }
      },
    });

    rzp.on('payment.failed', (resp) => {
      setIsSubmittingCheckout(false);
      setCheckoutError(resp?.error?.description || 'Payment failed. Please try again with another payment method.');
    });

    rzp.open();
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <style>{`
          @keyframes athnexLogoPulse {
            0%, 100% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.65; transform: scale(0.97); }
          }
        `}</style>
        <img
          src="/athnexlive-logo.png"
          alt="AthnexLive"
          style={{
            width: '140px',
            maxWidth: '50vw',
            height: 'auto',
            objectFit: 'contain',
            animation: 'athnexLogoPulse 1.4s ease-in-out infinite'
          }}
        />
      </div>
    );
  }

  if (!school || !primaryService) {
    return (
      <div style={{ minHeight: '100vh', background: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div style={{ maxWidth: '420px', width: '100%', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '18px', padding: '32px', textAlign: 'center' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.08em', color: '#0F766E', marginBottom: '8px' }}>ATHNEXLIVE</div>
          <h2 style={{ margin: '0 0 8px 0', fontSize: '22px', fontWeight: 800, color: '#0F172A' }}>Service not found</h2>
          <p style={{ margin: '0 0 20px 0', fontSize: '14px', color: '#64748B' }}>
            This service is unavailable or not yet published.
          </p>
          <Link
            to={`/book/${schoolSlug}`}
            style={{ display: 'inline-block', padding: '11px 22px', borderRadius: '10px', background: '#0F766E', color: '#FFFFFF', textDecoration: 'none', fontSize: '14px', fontWeight: 700 }}
          >
            Back to booking page
          </Link>
        </div>
      </div>
    );
  }

  const schoolLocation = [school.city, school.country].filter(Boolean).join(', ');
  const primaryType = normalizeServiceType(primaryService);
  const cleanPhone = String(school.phone || '').replace(/[^0-9]/g, '');

  return (
    <div style={{ minHeight: '100vh', background: '#FFFFFF', color: '#0F172A', display: 'flex', flexDirection: 'column', fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}>
      <style>{`
        .psb-layout-grid {
          display: grid;
          grid-template-columns: 1.5fr 0.95fr;
          gap: 24px;
          align-items: start;
        }
        .psb-days-grid {
          display: grid;
          grid-template-columns: repeat(7, minmax(0, 1fr));
          gap: 10px;
        }
        @media (min-width: 961px) {
          .psb-left-scroll {
            max-height: calc(100vh - 200px);
            overflow-y: auto;
            padding-right: 8px;
          }
        }
        @media (max-width: 960px) {
          .psb-layout-grid {
            grid-template-columns: 1fr;
          }
        }
        @media (max-width: 640px) {
          .psb-days-grid {
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Top Navigation Bar */}
      <header style={{ position: 'sticky', top: 0, zIndex: 30, background: 'rgba(255,255,255,0.96)', backdropFilter: 'blur(8px)', borderBottom: '1px solid #E2E8F0' }}>
        <div style={{ maxWidth: '1140px', margin: '0 auto', padding: '0 24px', height: '64px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: 0 }}>
            <Link to={`/book/${schoolSlug}`} style={{ fontSize: '20px', fontWeight: 900, letterSpacing: '-0.03em', color: '#0F172A', textDecoration: 'none', flexShrink: 0 }}>
              athnexlive
            </Link>
            <span style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.06em', color: '#0F766E', textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {(bookingConfig.pageTitle || school.name).toUpperCase()} / {schoolLocation.toUpperCase()}
            </span>
          </div>

          <nav style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
            <Link to={`/book/${schoolSlug}`} style={{ fontSize: '13.5px', fontWeight: 600, color: '#334155', textDecoration: 'none' }}>
              Experiences
            </Link>
            <Link to={`/book/${schoolSlug}#meals`} style={{ fontSize: '13.5px', fontWeight: 600, color: '#334155', textDecoration: 'none' }}>
              Meals
            </Link>
            <Link to={`/book/${schoolSlug}`} style={{ fontSize: '13.5px', fontWeight: 600, color: '#334155', textDecoration: 'none' }}>
              Back to school
            </Link>
          </nav>
        </div>
      </header>

      <main style={{ flex: 1, maxWidth: '1140px', width: '100%', margin: '0 auto', padding: '32px 24px 48px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {/* Breadcrumb + Heading + Stepper (Steps 1 & 2) */}
        {step !== 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#0F766E' }}>
              {step === 2 ? 'SECURE CHECKOUT' : `${(bookingConfig.pageTitle || school.name).toUpperCase()} / YOUR BOOKING`}
            </div>
            <h1
              style={{
                margin: 0,
                padding: 0,
                fontSize: 'clamp(28px, 3.6vw, 40px)',
                fontWeight: 800,
                lineHeight: 1.12,
                letterSpacing: '-0.025em',
                color: '#0F172A',
                textAlign: 'left',
              }}
            >
              {step === 2 ? 'One last step to your ocean day.' : 'Make it your kind of day.'}
            </h1>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px', fontSize: '13px', fontWeight: 700, paddingTop: '2px' }}>
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  font: 'inherit',
                  fontWeight: 700,
                  color: step === 1 ? '#0F766E' : '#64748B',
                  cursor: 'pointer',
                  textDecoration: 'none',
                }}
              >
                1 Choose &amp; personalise
              </button>
              <span style={{ color: '#94A3B8' }}>→</span>
              <button
                type="button"
                onClick={() => {
                  setStep(2);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  font: 'inherit',
                  fontWeight: 700,
                  color: step === 2 ? '#0F766E' : '#64748B',
                  cursor: 'pointer',
                  textDecoration: 'none',
                }}
              >
                2 Details &amp; payment
              </button>
              <span style={{ color: '#94A3B8' }}>→</span>
              <button
                type="button"
                disabled={!confirmedRecord}
                onClick={() => {
                  if (!confirmedRecord) return;
                  setStep(3);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                title={confirmedRecord ? 'View booking confirmation' : 'Complete payment to view confirmation'}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  font: 'inherit',
                  fontWeight: 700,
                  color: step === 3 ? '#0F766E' : '#64748B',
                  cursor: confirmedRecord ? 'pointer' : 'not-allowed',
                  opacity: confirmedRecord || step === 3 ? 1 : 0.7,
                  textDecoration: 'none',
                }}
              >
                3 Confirmed
              </button>
            </div>
          </div>
        )}

        {/* STEP 1: Choose & Personalise */}
        {step === 1 && (
          <div className="psb-layout-grid">
            {/* Left Column */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Primary Service Card */}
              <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '18px', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)' }}>
                <div>
                  <h2 style={{ margin: '0 0 6px 0', fontSize: '21px', fontWeight: 800, color: '#0F172A' }}>
                    {primaryType} · {getServiceName(primaryService)}
                  </h2>
                  <p style={{ margin: 0, fontSize: '13.5px', color: '#64748B' }}>
                    {primaryType === 'Stay'
                      ? [
                        primaryService.roomType || primaryService.room_type || 'Room Stay',
                        primaryService.amenities || primaryService.roomAmenities || '',
                      ]
                        .filter(Boolean)
                        .join(' · ')
                      : [primaryService.duration || '120 minutes', primaryService.suitable_for || 'All levels welcome', primaryService.coach_name]
                        .filter(Boolean)
                        .join(' · ')}
                  </p>
                  {primaryType === 'Rental' && (primaryService.requireDeposit || primaryService.require_deposit) && (
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        width: 'fit-content',
                        marginTop: '10px',
                        padding: '6px 12px',
                        borderRadius: '8px',
                        background: '#EFF6FF',
                        border: '1px solid #BFDBFE',
                        color: '#1D4ED8',
                        fontSize: '12px',
                        fontWeight: 700,
                      }}
                    >
                      🪪 Security deposit / ID required at pickup
                    </div>
                  )}
                  {primaryType === 'Stay' && Array.isArray(primaryService.stayRooms) && primaryService.stayRooms.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' }}>
                      {primaryService.stayRooms.map((rm, rIdx) => (
                        <span
                          key={rm.id || rIdx}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '6px 12px',
                            borderRadius: '10px',
                            background: '#FDF2F8',
                            border: '1px solid #FBCFE8',
                            color: '#9D174D',
                            fontSize: '12.5px',
                            fontWeight: 700,
                          }}
                        >
                          {rm.name || `Room ${rIdx + 1}`}
                          {(rm.roomType || rm.guests) && (
                            <span style={{ fontWeight: 600, color: '#BE185D' }}>
                              ({[rm.roomType, rm.guests ? `Max ${rm.guests} guests` : ''].filter(Boolean).join(' · ')})
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Surf Only vs Stay + Surf selector (shown ONLY if school has Stay configured) */}
                {hasStayOfferings && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '14px', borderRadius: '12px', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#0F766E', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Choose package
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <button
                        type="button"
                        onClick={() => setBookingPackageMode('surf_only')}
                        style={{
                          padding: '11px 14px',
                          borderRadius: '10px',
                          border: bookingPackageMode === 'surf_only' ? '1.5px solid #0F766E' : '1px solid #CBD5E1',
                          background: bookingPackageMode === 'surf_only' ? '#0F766E' : '#FFFFFF',
                          color: bookingPackageMode === 'surf_only' ? '#FFFFFF' : '#0F172A',
                          fontSize: '13.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        🏄 Surf Only
                      </button>
                      <button
                        type="button"
                        onClick={() => setBookingPackageMode('stay_surf')}
                        style={{
                          padding: '11px 14px',
                          borderRadius: '10px',
                          border: bookingPackageMode === 'stay_surf' ? '1.5px solid #BE185D' : '1px solid #CBD5E1',
                          background: bookingPackageMode === 'stay_surf' ? '#BE185D' : '#FFFFFF',
                          color: bookingPackageMode === 'stay_surf' ? '#FFFFFF' : '#0F172A',
                          fontSize: '13.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        🛏️ Stay + Surf
                      </button>
                    </div>

                    {bookingPackageMode === 'stay_surf' && activeStayService && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '4px' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 0.8fr', gap: '10px' }}>
                          <div>
                            <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                              Select Stay / Room
                            </label>
                            <select
                              value={activeStayService.id || getServiceSlug(activeStayService)}
                              onChange={(e) => {
                                setSelectedStayServiceId(e.target.value);
                                setSelectedStayRoomName('');
                              }}
                              style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '13px', background: '#FFFFFF' }}
                            >
                              {stayServices.map((st, idx) => (
                                <option key={st.id || idx} value={st.id || getServiceSlug(st)}>
                                  {getServiceName(st)} · {sym}{toCurr(parsePriceNumber(st.price))}/{st.unit || 'night'}
                                </option>
                              ))}
                            </select>
                            {activeStayRooms.length > 0 && (
                              <select
                                value={activeStayRoom?.name || ''}
                                onChange={(e) => setSelectedStayRoomName(e.target.value)}
                                style={{ width: '100%', marginTop: '6px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #FBCFE8', fontSize: '12.5px', background: '#FDF2F8', color: '#9D174D', fontWeight: 600 }}
                              >
                                {activeStayRooms.map((rm, rIdx) => (
                                  <option key={rm.id || rIdx} value={rm.name}>
                                    {rm.name} ({rm.roomType || 'Room'} · Max {rm.guests || 2} guests)
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                              Stay Days / Nights
                            </label>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', border: '1px solid #CBD5E1', borderRadius: '8px', background: '#FFFFFF', padding: '6px 10px' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = Math.max(1, stayNights - 1);
                                  setStayNights(next);
                                  setStayCheckOut(addDaysIso(stayCheckIn, next));
                                }}
                                style={{ border: 'none', background: 'none', fontSize: '16px', fontWeight: 700, cursor: 'pointer', color: '#0F172A' }}
                              >
                                −
                              </button>
                              <span style={{ fontSize: '13px', fontWeight: 700 }}>{stayNights}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = stayNights + 1;
                                  setStayNights(next);
                                  setStayCheckOut(addDaysIso(stayCheckIn, next));
                                }}
                                style={{ border: 'none', background: 'none', fontSize: '16px', fontWeight: 700, cursor: 'pointer', color: '#0F172A' }}
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                          <div>
                            <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                              Stay Check-in Date
                            </label>
                            <EditableDateField
                              min={todayIso}
                              value={stayCheckIn}
                              onChange={(val) => {
                                setStayCheckIn(val);
                                if (!stayCheckOut || stayCheckOut <= val) {
                                  setStayCheckOut(addDaysIso(val, stayNights));
                                } else {
                                  setStayNights(diffDaysIso(val, stayCheckOut));
                                }
                              }}
                            />
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                              Stay Check-out Date
                            </label>
                            <EditableDateField
                              min={stayCheckIn && /^\d{4}-\d{2}-\d{2}$/.test(stayCheckIn) ? addDaysIso(stayCheckIn, 1) : todayIso}
                              value={stayCheckOut}
                              onChange={(val) => {
                                setStayCheckOut(val);
                                if (stayCheckIn && /^\d{4}-\d{2}-\d{2}$/.test(stayCheckIn) && val > stayCheckIn) {
                                  setStayNights(diffDaysIso(stayCheckIn, val));
                                }
                              }}
                            />
                            {stayCheckIn && stayCheckOut && /^\d{4}-\d{2}-\d{2}$/.test(stayCheckIn) && /^\d{4}-\d{2}-\d{2}$/.test(stayCheckOut) && stayCheckOut <= stayCheckIn && (
                              <div style={{ fontSize: '11px', color: '#DC2626', fontWeight: 600, marginTop: '4px' }}>
                                Check-out date must be after check-in date
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Session / Service Schedule Card (Separate Box Below Stay) */}
              <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '18px', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)' }}>
                <div>
                  <h2 style={{ margin: '0 0 4px 0', fontSize: '21px', fontWeight: 800, color: '#0F172A' }}>
                    {primaryType === 'Rental'
                      ? 'Select rental date & duration'
                      : primaryType === 'Stay'
                        ? 'Select stay dates & guests'
                        : primaryType === 'Meals'
                          ? 'Select meal date & serving time'
                          : primaryType === 'Add-ons'
                            ? 'Select date & time'
                            : 'Select session date & time'}
                  </h2>
                  <p style={{ margin: 0, fontSize: '13px', color: '#64748B' }}>
                    {primaryType === 'Rental'
                      ? 'Pick your rental start date, time slot, items, and number of days.'
                      : primaryType === 'Stay'
                        ? 'Choose your check-in date, guests, and number of nights.'
                        : primaryType === 'Meals'
                          ? 'Choose your meal date, serving slot, and guests.'
                          : primaryType === 'Add-ons'
                            ? 'Choose your preferred date, time slot, and participants.'
                            : 'Choose your preferred surf date, time slot, participants, and course days.'}
                  </p>
                </div>

                {/* Flexible Dates Mode Toggle (only shown when enabled by school in Our Services) */}
                {isFlexibleEnabled && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', background: '#F0FDFA', border: '1px solid #99F6E4', borderRadius: '12px', padding: '10px 14px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#0F766E' }}>
                      DATE SELECTION MODE
                    </span>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setDateMode('single')}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '8px',
                          border: !isFlexibleActive ? '1px solid #0F766E' : '1px solid #CBD5E1',
                          background: !isFlexibleActive ? '#0F766E' : '#FFFFFF',
                          color: !isFlexibleActive ? '#FFFFFF' : '#334155',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Continue Dates
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDateMode('flexible');
                          if (!flexibleDates || flexibleDates.length === 0) {
                            setFlexibleDates([selectedDateIso]);
                          }
                        }}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '8px',
                          border: isFlexibleActive ? '1px solid #0F766E' : '1px solid #CBD5E1',
                          background: isFlexibleActive ? '#0F766E' : '#FFFFFF',
                          color: isFlexibleActive ? '#FFFFFF' : '#334155',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Flexible Dates
                      </button>
                    </div>
                  </div>
                )}

                {/* Full Month Calendar Picker */}
                <div style={{ background: '#FBF9F5', border: '1px solid #EAE4D9', borderRadius: '14px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 800, letterSpacing: '0.06em', color: '#0F172A' }}>
                        {calendarHeaderLabel}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => setCalendarMonth((prev) => {
                            const d = new Date(prev.year, prev.month - 1, 1);
                            return { year: d.getFullYear(), month: d.getMonth() };
                          })}
                          disabled={isPrevMonthDisabled}
                          aria-label="Previous month"
                          style={{
                            width: '28px',
                            height: '28px',
                            borderRadius: '8px',
                            border: '1px solid #E2E8F0',
                            background: '#FFFFFF',
                            color: isPrevMonthDisabled ? '#CBD5E1' : '#334155',
                            fontSize: '14px',
                            fontWeight: 700,
                            cursor: isPrevMonthDisabled ? 'default' : 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          ‹
                        </button>
                        <button
                          type="button"
                          onClick={() => setCalendarMonth((prev) => {
                            const d = new Date(prev.year, prev.month + 1, 1);
                            return { year: d.getFullYear(), month: d.getMonth() };
                          })}
                          aria-label="Next month"
                          style={{
                            width: '28px',
                            height: '28px',
                            borderRadius: '8px',
                            border: '1px solid #E2E8F0',
                            background: '#FFFFFF',
                            color: '#334155',
                            fontSize: '14px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          ›
                        </button>
                      </div>
                    </div>
                    <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#64748B' }}>
                      Selected: <strong style={{ color: '#0F766E' }}>{selectedDayObj.shortLabel}</strong> · Local time
                    </span>
                  </div>

                  {/* Weekday Labels */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '6px', textAlign: 'center' }}>
                    {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((wd) => (
                      <div key={wd} style={{ fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.05em', color: '#64748B', padding: '2px 0' }}>
                        {wd}
                      </div>
                    ))}
                  </div>

                  {/* Calendar Days Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '6px' }}>
                    {calendarCells.map((cell, idx) => {
                      if (!cell) {
                        return <div key={`empty-${idx}`} />;
                      }
                      const isPast = cell.iso < todayIso;
                      const isToday = cell.iso === todayIso;
                      const active = isFlexibleActive
                        ? effectiveFlexibleDates.includes(cell.iso)
                        : cell.iso === selectedDayObj.iso;
                      const inRange = !isFlexibleActive && !active && singleRangeIsos.has(cell.iso);
                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          disabled={isPast}
                          onClick={() => {
                            if (isFlexibleActive) {
                              setFlexibleDates((prev) => {
                                const exists = prev.includes(cell.iso);
                                if (exists) {
                                  if (prev.length <= 1) return prev;
                                  const next = prev.filter((d) => d !== cell.iso).sort();
                                  setSelectedDateIso(next[0]);
                                  return next;
                                }
                                const next = [...prev, cell.iso].sort();
                                setSelectedDateIso(next[0]);
                                return next;
                              });
                            } else {
                              setSelectedDateIso(cell.iso);
                            }
                          }}
                          style={{
                            height: '40px',
                            borderRadius: '10px',
                            border: active
                              ? '1px solid #0F766E'
                              : inRange
                                ? '1px solid #5EEAD4'
                                : isToday
                                  ? '1px solid #99F6E4'
                                  : '1px solid #EAE4D9',
                            background: active
                              ? '#0F766E'
                              : inRange
                                ? '#CCFBF1'
                                : isPast
                                  ? '#F1F5F9'
                                  : '#FFFFFF',
                            color: active
                              ? '#FFFFFF'
                              : inRange
                                ? '#0F766E'
                                : isPast
                                  ? '#CBD5E1'
                                  : '#0F172A',
                            fontSize: '13.5px',
                            fontWeight: active ? 800 : 600,
                            cursor: isPast ? 'not-allowed' : 'pointer',
                            boxShadow: active ? '0 4px 10px rgba(15, 118, 110, 0.22)' : 'none',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            position: 'relative',
                          }}
                        >
                          <span>{cell.dayNum}</span>
                          {isToday && (
                            <span style={{
                              width: '4px',
                              height: '4px',
                              borderRadius: '999px',
                              background: active ? '#FFFFFF' : '#0F766E',
                              position: 'absolute',
                              bottom: '4px',
                            }} />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {isFlexibleActive && (
                    <div style={{ paddingTop: '8px', borderTop: '1px dashed #E2E8F0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F766E' }}>
                        Selected Flexible Dates ({effectiveFlexibleDates.length} {effectiveFlexibleDates.length === 1 ? 'day' : 'days'}):
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {effectiveFlexibleDates.map((isoStr) => {
                          const [yy, mm, dd] = isoStr.split('-').map(Number);
                          const lbl = buildDayObj(new Date(yy, mm - 1, dd)).shortLabel;
                          return (
                            <span
                              key={isoStr}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '4px 10px',
                                borderRadius: '999px',
                                background: '#CCFBF1',
                                color: '#0F766E',
                                fontSize: '12px',
                                fontWeight: 700,
                              }}
                            >
                              {lbl}
                              {effectiveFlexibleDates.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setFlexibleDates((prev) => {
                                    const next = prev.filter((d) => d !== isoStr).sort();
                                    if (next.length > 0) setSelectedDateIso(next[0]);
                                    return next;
                                  })}
                                  style={{ background: 'none', border: 'none', color: '#0F766E', fontWeight: 800, cursor: 'pointer', padding: 0, lineHeight: 1 }}
                                >
                                  ×
                                </button>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Time Slots (hidden for Stay) */}
                {primaryType !== 'Stay' && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                    {timeSlots.map((slot) => {
                      const active = slot.id === activeSlot.id;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => setSelectedSlotId(slot.id)}
                          style={{
                            padding: '11px 18px',
                            borderRadius: '10px',
                            border: active ? '1px solid #0F766E' : '1px solid #E2E8F0',
                            background: active ? '#0F766E' : '#FFFFFF',
                            color: active ? '#FFFFFF' : '#0F172A',
                            fontSize: '13px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                          }}
                        >
                          {active && <span style={{ fontSize: '10px' }}>●</span>}
                          {slot.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Participants & Days Counter */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'flex-end' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                      {primaryType === 'Rental' ? 'Quantity / Items' : primaryType === 'Stay' ? 'Guests' : 'Participants'}
                    </label>
                    <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '8px 14px', background: '#FFFFFF', minWidth: '165px' }}>
                      <button
                        type="button"
                        onClick={() => setParticipants((p) => Math.max(1, p - 1))}
                        style={{ background: 'none', border: 'none', fontSize: '17px', fontWeight: 700, color: '#334155', cursor: 'pointer', padding: '0 4px' }}
                      >
                        -
                      </button>
                      <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A', textAlign: 'center' }}>
                        {primaryType === 'Rental' ? `${participants} ${participants === 1 ? 'item' : 'items'}` : participants}
                      </span>
                      <button
                        type="button"
                        onClick={() => setParticipants((p) => Math.min(20, p + 1))}
                        style={{ background: 'none', border: 'none', fontSize: '17px', fontWeight: 700, color: '#334155', cursor: 'pointer', padding: '0 4px' }}
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                      {primaryType === 'Stay' ? 'Number of Nights' : 'Number of Days'}
                    </label>
                    <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '8px 14px', background: isFlexibleActive ? '#F8FAFC' : '#FFFFFF', minWidth: '150px' }}>
                      <button
                        type="button"
                        disabled={isFlexibleActive}
                        onClick={() => handleUpdateSessionDays(sessionDays - 1)}
                        style={{ background: 'none', border: 'none', fontSize: '17px', fontWeight: 700, color: isFlexibleActive ? '#CBD5E1' : '#334155', cursor: isFlexibleActive ? 'not-allowed' : 'pointer', padding: '0 4px' }}
                      >
                        -
                      </button>
                      <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A', textAlign: 'center' }}>
                        {activeDatesCount} {primaryType === 'Stay' ? (activeDatesCount === 1 ? 'night' : 'nights') : (activeDatesCount === 1 ? 'day' : 'days')}
                      </span>
                      <button
                        type="button"
                        disabled={isFlexibleActive}
                        onClick={() => handleUpdateSessionDays(sessionDays + 1)}
                        style={{ background: 'none', border: 'none', fontSize: '17px', fontWeight: 700, color: isFlexibleActive ? '#CBD5E1' : '#334155', cursor: isFlexibleActive ? 'not-allowed' : 'pointer', padding: '0 4px' }}
                      >
                        +
                      </button>
                    </div>
                    {dayPricingTiers.length > 0 && !isFlexibleActive && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                        {dayPricingTiers.map((tier) => {
                          const isSelected = activeDatesCount === tier.days;
                          return (
                            <button
                              key={tier.days}
                              type="button"
                              onClick={() => handleUpdateSessionDays(tier.days)}
                              style={{
                                padding: '5px 10px',
                                borderRadius: '999px',
                                border: isSelected ? '1.5px solid #0F766E' : '1px solid #CBD5E1',
                                background: isSelected ? '#F0FDFA' : '#FFFFFF',
                                color: isSelected ? '#0F766E' : '#334155',
                                fontSize: '12px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {tier.days} {tier.days === 1 ? 'Day' : 'Days'} · {sym}{tier.price.toLocaleString('en-IN')}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ fontSize: '12px', color: '#64748B' }}>
                  {primaryType === 'Stay'
                    ? 'Room availability is confirmed at checkout. No payment is taken until confirmed.'
                    : 'When a session is full, choose another time or contact the school. No payment is taken until confirmed.'}
                </div>
              </section>

              {/* Extras Card: A little more to look forward to */}
              {extraServices.length > 0 && (
                <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)' }}>
                  <h2 style={{ margin: 0, fontSize: '21px', fontWeight: 800, color: '#0F172A' }}>
                    A little more to look forward to
                  </h2>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {extraServices.map((svc, idx) => {
                      const key = svc.id || `${getServiceSlug(svc)}-${idx}`;
                      const checked = !!selectedExtras[key];
                      const type = normalizeServiceType(svc);
                      const price = toCurr(parsePriceNumber(svc.price));
                      const unit = svc.charge_per || (type === 'Rental' ? 'item' : 'person');
                      const showDaysPicker = checked && (type === 'Rental' || type === 'Add-ons');
                      const showSessionDetails = checked && type === 'Session';
                      const extraDays = Math.max(1, Number(extraDaysMap[key] || 1));
                      const sessDet = extraSessionDetailsMap[key] || {};
                      const sessStart = sessDet.startDate || selectedDateIso;
                      const sessEnd = sessDet.endDate || sessStart;
                      const sessParticipants = Math.max(1, Number(sessDet.participants ?? participants) || 1);

                      return (
                        <div
                          key={key}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px',
                            paddingBottom: idx < extraServices.length - 1 ? '12px' : 0,
                            borderBottom: idx < extraServices.length - 1 ? '1px solid #F1F5F9' : 'none',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                            <label
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '12px',
                                cursor: 'pointer',
                                flex: '1 1 220px',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleExtra(key)}
                                style={{ marginTop: '3px', width: '16px', height: '16px', accentColor: '#0F766E', cursor: 'pointer' }}
                              />
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ fontSize: '14.5px', fontWeight: 700, color: '#0F172A' }}>
                                  {type} · {getServiceName(svc)} · {price > 0 ? `${sym}${price} / ${unit}` : 'Included'}
                                </div>
                                <div style={{ fontSize: '12.5px', color: '#64748B' }}>
                                  {showSessionDetails
                                    ? `${isoToDmy(sessStart)}${sessEnd && sessEnd !== sessStart ? ` to ${isoToDmy(sessEnd)}` : ''} · ${sessParticipants} ${sessParticipants === 1 ? 'participant' : 'participants'}`
                                    : `${selectedDayObj.shortLabel} · ${svc.serving_window || svc.duration || 'Flexible'} · ${participants} ${unit === 'item' ? 'items' : 'people'}${showDaysPicker ? ` · ${extraDays} ${extraDays === 1 ? 'day' : 'days'}` : ''}`}
                                </div>
                              </div>
                            </label>

                            {showDaysPicker && (
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', border: '1px solid #CBD5E1', borderRadius: '10px', padding: '5px 10px', background: '#F8FAFC' }}>
                                <button
                                  type="button"
                                  onClick={() => setExtraDaysMap((prev) => ({ ...prev, [key]: Math.max(1, (Number(prev[key] || 1)) - 1) }))}
                                  style={{ background: 'none', border: 'none', fontSize: '15px', fontWeight: 800, color: '#334155', cursor: 'pointer', padding: '0 4px' }}
                                >
                                  -
                                </button>
                                <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F172A', minWidth: '46px', textAlign: 'center' }}>
                                  {extraDays} {extraDays === 1 ? 'day' : 'days'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setExtraDaysMap((prev) => ({ ...prev, [key]: Math.min(30, (Number(prev[key] || 1)) + 1) }))}
                                  style={{ background: 'none', border: 'none', fontSize: '15px', fontWeight: 800, color: '#0F766E', cursor: 'pointer', padding: '0 4px' }}
                                >
                                  +
                                </button>
                              </div>
                            )}
                          </div>

                          {showSessionDetails && (
                            <div
                              style={{
                                marginLeft: '28px',
                                padding: '12px 14px',
                                borderRadius: '12px',
                                background: '#F0FDFA',
                                border: '1px solid #99F6E4',
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                                gap: '10px',
                                alignItems: 'end',
                              }}
                            >
                              <div>
                                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#0F766E', marginBottom: '4px' }}>
                                  Start Date
                                </label>
                                <EditableDateField
                                  min={todayIso}
                                  value={sessStart}
                                  onChange={(val) => {
                                    setExtraSessionDetailsMap((prev) => {
                                      const cur = prev[key] || {};
                                      const nextEnd = !cur.endDate || cur.endDate < val ? val : cur.endDate;
                                      return { ...prev, [key]: { ...cur, startDate: val, endDate: nextEnd, participants: cur.participants ?? participants } };
                                    });
                                  }}
                                />
                              </div>
                              <div>
                                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#0F766E', marginBottom: '4px' }}>
                                  End Date
                                </label>
                                <EditableDateField
                                  min={sessStart}
                                  value={sessEnd}
                                  onChange={(val) => {
                                    setExtraSessionDetailsMap((prev) => {
                                      const cur = prev[key] || {};
                                      return { ...prev, [key]: { ...cur, startDate: cur.startDate || selectedDateIso, endDate: val, participants: cur.participants ?? participants } };
                                    });
                                  }}
                                />
                                {sessStart && sessEnd && /^\d{4}-\d{2}-\d{2}$/.test(sessStart) && /^\d{4}-\d{2}-\d{2}$/.test(sessEnd) && sessEnd < sessStart && (
                                  <div style={{ fontSize: '10.5px', color: '#DC2626', fontWeight: 600, marginTop: '3px' }}>
                                    End date must be on or after start date
                                  </div>
                                )}
                              </div>
                              <div>
                                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#0F766E', marginBottom: '4px' }}>
                                  Participants
                                </label>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', border: '1px solid #CBD5E1', borderRadius: '8px', padding: '5px 10px', background: '#FFFFFF', height: '35px', boxSizing: 'border-box' }}>
                                  <button
                                    type="button"
                                    onClick={() => setExtraSessionDetailsMap((prev) => {
                                      const cur = prev[key] || {};
                                      const curP = Math.max(1, Number(cur.participants ?? participants) || 1);
                                      return { ...prev, [key]: { ...cur, startDate: cur.startDate || selectedDateIso, endDate: cur.endDate || cur.startDate || selectedDateIso, participants: Math.max(1, curP - 1) } };
                                    })}
                                    style={{ border: 'none', background: 'none', fontSize: '16px', fontWeight: 800, color: '#334155', cursor: 'pointer', padding: '0 4px' }}
                                  >
                                    −
                                  </button>
                                  <span style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A' }}>{sessParticipants}</span>
                                  <button
                                    type="button"
                                    onClick={() => setExtraSessionDetailsMap((prev) => {
                                      const cur = prev[key] || {};
                                      const curP = Math.max(1, Number(cur.participants ?? participants) || 1);
                                      return { ...prev, [key]: { ...cur, startDate: cur.startDate || selectedDateIso, endDate: cur.endDate || cur.startDate || selectedDateIso, participants: Math.min(20, curP + 1) } };
                                    })}
                                    style={{ border: 'none', background: 'none', fontSize: '16px', fontWeight: 800, color: '#0F766E', cursor: 'pointer', padding: '0 4px' }}
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>

            {/* Right Column: Your Ocean Day Summary */}
            <aside style={{ position: 'sticky', top: '84px', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '18px', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)' }}>
              <div>
                <h2 style={{ margin: '0 0 6px 0', fontSize: '21px', fontWeight: 800, color: '#0F172A' }}>
                  Your ocean day
                </h2>
                <div style={{ fontSize: '13px', color: '#64748B', lineHeight: 1.5 }}>
                  <div>
                    {isFlexibleActive
                      ? `Flexible Dates (${effectiveFlexibleDates.length} days): ${effectiveFlexibleDates.map((iso) => {
                        const [yy, mm, dd] = iso.split('-').map(Number);
                        return buildDayObj(new Date(yy, mm - 1, dd)).shortLabel;
                      }).join(', ')}`
                      : primaryType === 'Stay' && /^\d{4}-\d{2}-\d{2}$/.test(selectedDateIso)
                        ? (() => {
                          const [yy, mm, dd] = selectedDateIso.split('-').map(Number);
                          const outObj = buildDayObj(new Date(yy, mm - 1, dd + Math.max(1, activeDatesCount)));
                          return `${selectedDayObj.shortLabel} → ${outObj.shortLabel} · ${activeDatesCount} ${activeDatesCount === 1 ? 'night' : 'nights'}`;
                        })()
                        : selectedDayObj.fullLabel}
                  </div>
                  <div>{participants} {participants === 1 ? 'person' : 'people'} · {bookingConfig.pageTitle || school.name}</div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13.5px', color: '#334155', paddingTop: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                  <span>
                    {primaryType} · {getServiceName(primaryService)} · {participants} × {sym}{dayPricingTiers.length > 0 ? primaryUnitDisplay : primaryPrice}
                    {dayPricingTiers.length === 0 && activeDatesCount > 1
                      ? ` × ${activeDatesCount} ${primaryType === 'Stay' ? 'nights' : 'days'}`
                      : (dayPricingTiers.length > 0
                        ? ` (${activeDatesCount} ${primaryType === 'Stay' ? (activeDatesCount === 1 ? 'night' : 'nights') : (activeDatesCount === 1 ? 'day' : 'days')})`
                        : '')}
                  </span>
                  <strong style={{ color: '#0F172A' }}>{sym}{primaryTotal.toFixed(2)}</strong>
                </div>

                {chosenExtraItems.map((item) => (
                  <div key={item.key} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                    <span>{item.type} · {item.name} · {item.qty} × {sym}{item.unitPrice}{item.days > 1 ? ` × ${item.days} days` : ''}</span>
                    <strong style={{ color: '#0F172A' }}>{sym}{item.total.toFixed(2)}</strong>
                  </div>
                ))}
              </div>

              <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '14px', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>Total</span>
                <span style={{ fontSize: '22px', fontWeight: 800, color: '#0F172A' }}>{sym}{grandTotal.toFixed(2)}</span>
              </div>

              <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '-8px' }}>
                {currCode} · Taxes included · No booking fee
              </div>

              <button
                type="button"
                onClick={() => {
                  setStep(2);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                style={{
                  width: '100%',
                  padding: '13px 18px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#0F766E',
                  color: '#FFFFFF',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(15, 118, 110, 0.25)',
                }}
              >
                Continue to checkout →
              </button>

              <div style={{ fontSize: '11.5px', color: '#64748B', lineHeight: 1.5 }}>
                Your places are checked again at checkout.
              </div>
            </aside>
          </div>
        )}

        {/* STEP 2: Checkout and Payment (08 · Checkout and payment) */}
        {step === 2 && (
          <form onSubmit={handleConfirmBooking} className="psb-layout-grid">
            {/* Left Column: Your details + Who's joining? + Payment */}
            <div className="psb-left-scroll" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Card 1: Your details */}
              <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)' }}>
                <div>
                  <h2 style={{ margin: '0 0 4px 0', fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>Your details &amp; student account</h2>
                  <p style={{ margin: 0, fontSize: '13px', color: '#64748B' }}>
                    Complete your profile and password below — your account and session booking are created together on payment.
                  </p>
                </div>

                {checkoutError && (
                  <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', borderRadius: '10px', padding: '12px 14px', fontSize: '13px', fontWeight: 700 }}>
                    ⚠ {checkoutError}
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>First name *</label>
                    <input
                      type="text"
                      name="firstName"
                      autoComplete="given-name"
                      required
                      placeholder="First name"
                      value={guestForm.firstName}
                      onChange={(e) => setGuestForm({ ...guestForm, firstName: e.target.value })}
                      style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Last name (Optional)</label>
                    <input
                      type="text"
                      name="lastName"
                      autoComplete="family-name"
                      placeholder="Last name"
                      value={guestForm.lastName}
                      onChange={(e) => setGuestForm({ ...guestForm, lastName: e.target.value })}
                      style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                      Email * {emailVerified && <span style={{ color: '#0F766E', fontWeight: 800, marginLeft: '6px' }}>✓ Verified</span>}
                    </label>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <input
                        type="email"
                        name="email"
                        id="checkout-email"
                        autoComplete="email"
                        required
                        placeholder="you@example.com"
                        value={guestForm.email}
                        onChange={(e) => {
                          setGuestForm({ ...guestForm, email: e.target.value });
                          if (emailVerified || emailOtpSent) {
                            setEmailVerified(false);
                            setEmailOtpSent(false);
                            setEmailOtpInput('');
                            setEmailOtpMsg('');
                          }
                        }}
                        style={{ flex: '1 1 240px', padding: '11px 14px', borderRadius: '10px', border: emailVerified ? '1.5px solid #0F766E' : '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                      />
                      {!emailVerified && (
                        <button
                          type="button"
                          disabled={emailOtpLoading}
                          onClick={handleSendEmailOtp}
                          style={{ padding: '11px 16px', borderRadius: '10px', border: '1px solid #0F766E', background: '#F0FDFA', color: '#0F766E', fontSize: '13px', fontWeight: 700, cursor: emailOtpLoading ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap' }}
                        >
                          {emailOtpLoading ? 'Sending...' : emailOtpSent ? 'Resend OTP' : 'Verify Email'}
                        </button>
                      )}
                    </div>
                    {emailOtpMsg && (
                      <div style={{ marginTop: '6px', fontSize: '12px', color: '#0F766E', fontWeight: 600 }}>{emailOtpMsg}</div>
                    )}
                    {emailOtpSent && !emailVerified && (
                      <div style={{ display: 'flex', gap: '8px', marginTop: '8px', alignItems: 'center' }}>
                        <input
                          type="text"
                          placeholder="Enter 6-digit OTP"
                          value={emailOtpInput}
                          onChange={(e) => setEmailOtpInput(e.target.value)}
                          style={{ width: '180px', padding: '9px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                        />
                        <button
                          type="button"
                          disabled={emailOtpLoading}
                          onClick={handleVerifyEmailOtp}
                          style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '13px', fontWeight: 700, cursor: emailOtpLoading ? 'not-allowed' : 'pointer' }}
                        >
                          Confirm OTP
                        </button>
                      </div>
                    )}
                  </div>
                  {!emailVerified && (
                    <div style={{ gridColumn: '1 / -1', padding: '10px 14px', borderRadius: '10px', background: '#FFFBEB', border: '1px solid #FDE68A', fontSize: '12.5px', fontWeight: 700, color: '#92400E' }}>
                      🔒 Verify your email above to unlock the remaining details.
                    </div>
                  )}
                  <div
                    style={{
                      gridColumn: '1 / -1',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: '14px',
                      opacity: emailVerified ? 1 : 0.42,
                      pointerEvents: emailVerified ? 'auto' : 'none',
                      userSelect: emailVerified ? 'auto' : 'none',
                      transition: 'opacity 0.2s ease',
                    }}
                  >
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>WhatsApp / Phone *</label>
                      <input
                        type="tel"
                        name="phone"
                        id="checkout-phone"
                        autoComplete="tel"
                        required
                        placeholder="+91 98765 43210"
                        value={guestForm.phone}
                        onChange={(e) => setGuestForm({ ...guestForm, phone: e.target.value })}
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                      />
                    </div>
                    {(primaryType === 'Session' || chosenExtraItems.some((x) => x.type === 'Session')) ? (
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Course Duration *</label>
                        <select
                          value={guestForm.courseDuration}
                          onChange={(e) => setGuestForm({ ...guestForm, courseDuration: e.target.value })}
                          style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', background: '#FFFFFF', boxSizing: 'border-box' }}
                        >
                          <option value="1 Day Course">1 Day Course</option>
                          <option value="3 Days Course">3 Days Course</option>
                          <option value="5 Days Course">5 Days Course</option>
                          <option value="7 Days Course">7 Days Course</option>
                          <option value="14 Days Course">14 Days Course</option>
                          <option value="30 Days Course">30 Days Course</option>
                          <option value="CUSTOM">Type Manually...</option>
                        </select>
                        {guestForm.courseDuration === 'CUSTOM' && (
                          <input
                            type="text"
                            placeholder="e.g. 10 Days Course"
                            value={guestForm.customCourseDuration}
                            onChange={(e) => setGuestForm({ ...guestForm, customCourseDuration: e.target.value })}
                            style={{ width: '100%', marginTop: '8px', padding: '10px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', boxSizing: 'border-box' }}
                          />
                        )}
                      </div>
                    ) : (
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                          {primaryType === 'Stay'
                            ? 'Stay Duration'
                            : primaryType === 'Rental'
                              ? 'Rental Summary'
                              : primaryType === 'Meals'
                                ? 'Meal Date'
                                : 'Booking Date'}
                        </label>
                        <div
                          style={{
                            width: '100%',
                            padding: '11px 14px',
                            borderRadius: '10px',
                            border: '1px solid #99F6E4',
                            background: '#F0FDFA',
                            color: '#0F766E',
                            fontSize: '14px',
                            fontWeight: 700,
                            boxSizing: 'border-box',
                          }}
                        >
                          {(() => {
                            if (primaryType === 'Stay') {
                              if (/^\d{4}-\d{2}-\d{2}$/.test(selectedDateIso)) {
                                const [yy, mm, dd] = selectedDateIso.split('-').map(Number);
                                const outObj = buildDayObj(new Date(yy, mm - 1, dd + Math.max(1, activeDatesCount)));
                                return `${activeDatesCount} ${activeDatesCount === 1 ? 'Night' : 'Nights'} (${selectedDayObj.shortLabel} → ${outObj.shortLabel})`;
                              }
                              return `${activeDatesCount} ${activeDatesCount === 1 ? 'Night' : 'Nights'}`;
                            }
                            if (primaryType === 'Rental') {
                              const days = Math.max(1, activeDatesCount);
                              return `${days} ${days === 1 ? 'Day' : 'Days'}${selectedDayObj?.shortLabel ? ` · ${selectedDayObj.shortLabel}` : ''}`;
                            }
                            return selectedDayObj?.shortLabel || selectedDateIso || 'Selected date';
                          })()}
                        </div>
                      </div>
                    )}
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Date of Birth (DOB) *</label>
                      <EditableDateField
                        required
                        value={guestForm.dob}
                        onChange={(val) => setGuestForm({ ...guestForm, dob: val })}
                        inputStyle={{ padding: '11px 36px 11px 14px', borderRadius: '10px', fontSize: '14px' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Gender *</label>
                      <select
                        required
                        value={guestForm.gender}
                        onChange={(e) => setGuestForm({ ...guestForm, gender: e.target.value })}
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', background: '#FFFFFF', boxSizing: 'border-box' }}
                      >
                        <option value="">-- Select Gender --</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Surf Level *</label>
                      <select
                        required
                        value={guestForm.level}
                        onChange={(e) => setGuestForm({ ...guestForm, level: e.target.value })}
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', background: '#FFFFFF', boxSizing: 'border-box' }}
                      >
                        <option value="Beginner">Beginner</option>
                        <option value="Advance Beginner">Advance Beginner</option>
                        <option value="Intermediate">Intermediate</option>
                        <option value="Advance Intermediate">Advance Intermediate</option>
                        <option value="Pro">Pro</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Swimming Ability *</label>
                      <select
                        required
                        value={guestForm.swimmingAbility}
                        onChange={(e) => setGuestForm({ ...guestForm, swimmingAbility: e.target.value })}
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', background: '#FFFFFF', boxSizing: 'border-box' }}
                      >
                        <option value="Swimmer">Swimmer</option>
                        <option value="Non-Swimmer">Non-Swimmer</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Surf Stance</label>
                      <select
                        value={guestForm.stance}
                        onChange={(e) => setGuestForm({ ...guestForm, stance: e.target.value })}
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', background: '#FFFFFF', boxSizing: 'border-box' }}
                      >
                        <option value="regular">Regular (Left foot forward)</option>
                        <option value="goofy">Goofy (Right foot forward)</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Start Date *</label>
                      <EditableDateField
                        required
                        value={guestForm.startDate || selectedDayObj.iso}
                        onChange={(val) => {
                          setGuestForm({ ...guestForm, startDate: val });
                          if (val) setSelectedDateIso(val);
                        }}
                        inputStyle={{ padding: '11px 36px 11px 14px', borderRadius: '10px', fontSize: '14px' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Password *</label>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          name="new-password"
                          id="checkout-new-password"
                          autoComplete="new-password"
                          required
                          minLength={6}
                          placeholder="Min 6 characters"
                          value={guestForm.password}
                          onChange={(e) => setGuestForm({ ...guestForm, password: e.target.value })}
                          style={{ flex: 1, padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          style={{ padding: '0 12px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#F8FAFC', fontSize: '12px', fontWeight: 600, color: '#334155', cursor: 'pointer' }}
                        >
                          {showPassword ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Confirm Password *</label>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          name="confirm-password"
                          id="checkout-confirm-password"
                          autoComplete="new-password"
                          required
                          minLength={6}
                          placeholder="Re-enter password"
                          value={guestForm.confirmPassword}
                          onChange={(e) => setGuestForm({ ...guestForm, confirmPassword: e.target.value })}
                          style={{ flex: 1, padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((s) => !s)}
                          style={{ padding: '0 12px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#F8FAFC', fontSize: '12px', fontWeight: 600, color: '#334155', cursor: 'pointer' }}
                        >
                          {showConfirmPassword ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Card 2: Who's joining? */}
              <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)', opacity: emailVerified ? 1 : 0.42, pointerEvents: emailVerified ? 'auto' : 'none', transition: 'opacity 0.2s ease' }}>
                <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>Who&apos;s joining?</h2>

                {participants > 1 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                    {participantList.slice(1).map((p, i) => {
                      const actualIdx = i + 1;
                      return (
                        <div key={actualIdx} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <label style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                              Participant {actualIdx} · {p.level}
                            </label>
                            <select
                              value={p.level}
                              onChange={(e) => {
                                const lvl = e.target.value;
                                setParticipantList((prev) => prev.map((item, idx) => (idx === actualIdx ? { ...item, level: lvl } : item)));
                              }}
                              style={{ fontSize: '11.5px', fontWeight: 700, color: '#0F766E', border: '1px solid #CBD5E1', borderRadius: '6px', padding: '2px 6px', background: '#F8FAFC' }}
                            >
                              <option value="Beginner">Beginner</option>
                              <option value="Advance Beginner">Advance Beginner</option>
                              <option value="Intermediate">Intermediate</option>
                              <option value="Advance Intermediate">Advance Intermediate</option>
                              <option value="Pro">Pro</option>
                            </select>
                          </div>
                          <input
                            type="text"
                            required
                            placeholder={`Participant ${actualIdx} full name`}
                            value={p.name}
                            onChange={(e) => {
                              const val = e.target.value;
                              setParticipantList((prev) => prev.map((item, idx) => (idx === actualIdx ? { ...item, name: val } : item)));
                            }}
                            style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                          />
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                            <select
                              value={p.gender || 'Male'}
                              onChange={(e) => {
                                const val = e.target.value;
                                setParticipantList((prev) => prev.map((item, idx) => (idx === actualIdx ? { ...item, gender: val } : item)));
                              }}
                              style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px', background: '#FFFFFF', boxSizing: 'border-box' }}
                            >
                              <option value="Male">Male</option>
                              <option value="Female">Female</option>
                              <option value="Other">Other</option>
                            </select>
                            <select
                              value={p.swimming_ability || 'Swimmer'}
                              onChange={(e) => {
                                const val = e.target.value;
                                setParticipantList((prev) => prev.map((item, idx) => (idx === actualIdx ? { ...item, swimming_ability: val } : item)));
                              }}
                              style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px', background: '#FFFFFF', boxSizing: 'border-box' }}
                            >
                              <option value="Swimmer">Swimmer</option>
                              <option value="Non-Swimmer">Non-Swimmer</option>
                            </select>
                            <input
                              type="date"
                              title="Date of Birth (optional)"
                              max={new Date().toISOString().split('T')[0]}
                              value={p.dob || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setParticipantList((prev) => prev.map((item, idx) => (idx === actualIdx ? { ...item, dob: val } : item)));
                              }}
                              style={{ width: '100%', padding: '8px 10px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '12.5px', boxSizing: 'border-box' }}
                            />
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                            <input
                              type="tel"
                              placeholder="WhatsApp (optional)"
                              value={p.whatsapp_number || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setParticipantList((prev) => prev.map((item, idx) => (idx === actualIdx ? { ...item, whatsapp_number: val } : item)));
                              }}
                              style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px', boxSizing: 'border-box' }}
                            />
                            <input
                              type="email"
                              placeholder="Email (optional)"
                              value={p.email || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setParticipantList((prev) => prev.map((item, idx) => (idx === actualIdx ? { ...item, email: val } : item)));
                              }}
                              style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px', boxSizing: 'border-box' }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Emergency contact *</label>
                  <input
                    type="text"
                    required
                    placeholder="Name · +91 98765 00000"
                    value={guestForm.emergencyContact}
                    onChange={(e) => setGuestForm({ ...guestForm, emergencyContact: e.target.value })}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Dietary / health notes (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Allergies, swim comfort, or notes for the coach..."
                    value={guestForm.notes}
                    onChange={(e) => setGuestForm({ ...guestForm, notes: e.target.value })}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                  />
                </div>
              </section>

              {/* Card 3: Payment */}
              <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                  <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>Payment</h2>
                  {effectivePayMode === 'razorpay' && (
                    <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700, background: '#F0FDFA', color: '#0F766E', border: '1px solid #99F6E4' }}>
                      Secured by Razorpay
                    </span>
                  )}
                  {effectivePayMode === 'instamojo' && (
                    <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700, background: '#F0FDF4', color: '#15803D', border: '1px solid #BBF7D0' }}>
                      Secured by Instamojo
                    </span>
                  )}
                  {effectivePayMode === 'upi_manual' && (
                    <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700, background: '#EFF6FF', color: '#1D4ED8', border: '1px solid #BFDBFE' }}>
                      Direct UPI / QR
                    </span>
                  )}
                  {effectivePayMode === 'cash' && (
                    <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700, background: '#FFFBEB', color: '#B45309', border: '1px solid #FDE68A' }}>
                      💵 Cash at School
                    </span>
                  )}
                </div>

                {paymentConfig.cash_enabled && paymentConfig.mode !== 'none' && paymentConfig.mode !== 'cash' && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <button
                      type="button"
                      onClick={() => setCheckoutPayChoice('default')}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: effectivePayMode !== 'cash' ? '1.5px solid #0F766E' : '1px solid #CBD5E1',
                        background: effectivePayMode !== 'cash' ? '#F0FDFA' : '#FFFFFF',
                        color: effectivePayMode !== 'cash' ? '#0F766E' : '#334155',
                        fontSize: '13px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      💳 {paymentConfig.mode === 'upi_manual' ? 'Direct UPI / QR' : `Pay Online (${paymentConfig.mode === 'instamojo' ? 'Instamojo' : 'Razorpay'})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCheckoutPayChoice('cash')}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: effectivePayMode === 'cash' ? '1.5px solid #B45309' : '1px solid #CBD5E1',
                        background: effectivePayMode === 'cash' ? '#FFFBEB' : '#FFFFFF',
                        color: effectivePayMode === 'cash' ? '#B45309' : '#334155',
                        fontSize: '13px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      💵 Pay Cash at School
                    </button>
                  </div>
                )}

                {effectivePayMode === 'razorpay' && (
                  <div style={{ padding: '16px', borderRadius: '12px', background: '#F8FAFC', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A' }}>
                      UPI · GPay · PhonePe · Cards · NetBanking
                    </div>
                    <div style={{ fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
                      Click <strong>Pay {sym}{payableNow.toFixed(2)} {isAdvanceSelected ? 'advance ' : ''}&amp; create account →</strong> to open Razorpay Checkout. Payment settles directly to <strong>{school?.name}</strong>.
                    </div>
                  </div>
                )}

                {effectivePayMode === 'instamojo' && (
                  <div style={{ padding: '16px', borderRadius: '12px', background: '#F8FAFC', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A' }}>
                      UPI · GPay · PhonePe · Cards · NetBanking · Wallets
                    </div>
                    <div style={{ fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
                      Click <strong>Pay {sym}{payableNow.toFixed(2)} {isAdvanceSelected ? 'advance ' : ''}&amp; create account →</strong> to open Instamojo Checkout. Payment settles directly to <strong>{school?.name}</strong>.
                    </div>
                  </div>
                )}

                {effectivePayMode === 'upi_manual' && (() => {
                  const upiUri = paymentConfig.upi_id
                    ? `upi://pay?pa=${encodeURIComponent(paymentConfig.upi_id)}&pn=${encodeURIComponent(school?.name || 'Surf School')}&am=${payableNow.toFixed(2)}&cu=${paymentConfig.currency || 'INR'}`
                    : '';
                  const qrImgSrc =
                    paymentConfig.upi_qr_url ||
                    (upiUri ? `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiUri)}` : '');

                  return (
                    <div style={{ padding: '18px', borderRadius: '12px', background: '#F8FAFC', border: '1px solid #CBD5E1', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px', alignItems: 'center' }}>
                        {qrImgSrc && (
                          <div style={{ background: '#FFFFFF', padding: '10px', borderRadius: '12px', border: '1px solid #E2E8F0' }}>
                            <img src={qrImgSrc} alt="School UPI QR" style={{ width: '150px', height: '150px', objectFit: 'contain', display: 'block' }} />
                          </div>
                        )}
                        <div style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A' }}>
                            Scan QR or Pay {sym}{payableNow.toFixed(2)} via UPI
                          </div>
                          {paymentConfig.upi_id && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <code style={{ background: '#FFFFFF', padding: '6px 10px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '13px', fontWeight: 700, color: '#0F766E' }}>
                                {paymentConfig.upi_id}
                              </code>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(paymentConfig.upi_id);
                                  setUpiCopied(true);
                                  setTimeout(() => setUpiCopied(false), 2000);
                                }}
                                style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#FFFFFF', fontSize: '12px', fontWeight: 700, cursor: 'pointer', color: '#0F172A' }}
                              >
                                {upiCopied ? '✓ Copied' : 'Copy UPI ID'}
                              </button>
                            </div>
                          )}
                          {upiUri && (
                            <a
                              href={upiUri}
                              style={{ display: 'inline-block', alignSelf: 'flex-start', padding: '7px 14px', borderRadius: '8px', background: '#0F766E', color: '#FFFFFF', fontSize: '12.5px', fontWeight: 700, textDecoration: 'none' }}
                            >
                              Open UPI App (GPay / PhonePe) ↗
                            </a>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', paddingTop: '6px', borderTop: '1px solid #E2E8F0' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                            UPI UTR / Transaction Reference ID *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. 432198765432"
                            value={upiUtr}
                            onChange={(e) => setUpiUtr(e.target.value)}
                            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', boxSizing: 'border-box', background: '#FFFFFF' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                            Payment Screenshot (Optional)
                          </label>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const reader = new FileReader();
                              reader.onload = () => {
                                if (typeof reader.result === 'string') setUpiProofUrl(reader.result);
                              };
                              reader.readAsDataURL(file);
                            }}
                            style={{ fontSize: '12.5px', color: '#334155' }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {effectivePayMode === 'cash' && (
                  <div style={{ padding: '16px', borderRadius: '12px', background: '#FFFBEB', border: '1px solid #FDE68A', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontSize: '14px', fontWeight: 800, color: '#92400E' }}>
                      💵 Pay {sym}{payableNow.toFixed(2)} in Cash at {school?.name}
                    </div>
                    <div style={{ fontSize: '13px', color: '#78350F', lineHeight: 1.5 }}>
                      Your booking &amp; student account will be submitted as <strong>Pending Cash Approval</strong>. Pay cash in hand at the school desk so the admin can confirm your booking.
                    </div>
                  </div>
                )}

                {effectivePayMode === 'none' && (
                  <div style={{ padding: '14px 16px', borderRadius: '12px', background: '#FFFBEB', border: '1px solid #FDE68A', fontSize: '13px', color: '#92400E', lineHeight: 1.5 }}>
                    Online payments are not configured by <strong>{school?.name}</strong> yet. Ask the school admin to add Razorpay, Instamojo, UPI, or Cash details in Finance.
                  </div>
                )}

                <div style={{ fontSize: '12px', color: '#64748B', lineHeight: 1.5 }}>
                  {effectivePayMode === 'cash'
                    ? 'After you submit, pay cash in hand at the school desk — the school admin will approve your booking & student account.'
                    : effectivePayMode === 'upi_manual'
                      ? 'After you submit your UTR, the school admin will verify the payment and approve your booking & student account.'
                      : `Payments are encrypted. Your student account and session booking are created only after ${effectivePayMode === 'instamojo' ? 'Instamojo' : 'Razorpay'} confirms your payment.`}
                </div>
              </section>
            </div>

            {/* Right Column: Your booking */}
            <aside style={{ position: 'sticky', top: '84px', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)' }}>
              <div>
                <h2 style={{ margin: '0 0 6px 0', fontSize: '21px', fontWeight: 800, color: '#0F172A' }}>Your booking</h2>
                <div style={{ fontSize: '13px', color: '#64748B', lineHeight: 1.5 }}>
                  <div>
                    {primaryType === 'Stay' && /^\d{4}-\d{2}-\d{2}$/.test(selectedDateIso)
                      ? (() => {
                        const [yy, mm, dd] = selectedDateIso.split('-').map(Number);
                        const outObj = buildDayObj(new Date(yy, mm - 1, dd + Math.max(1, activeDatesCount)));
                        return `${selectedDayObj.shortLabel} → ${outObj.shortLabel} (${activeDatesCount} ${activeDatesCount === 1 ? 'night' : 'nights'})`;
                      })()
                      : selectedDayObj.fullLabel}
                    {' · '}{participants} {participants === 1 ? 'person' : 'people'}
                  </div>
                  <div>{bookingConfig.pageTitle || school.name}</div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13.5px' }}>
                <div>
                  <div style={{ fontWeight: 800, color: '#0F172A' }}>
                    {primaryType.toUpperCase()} · {primaryType !== 'Stay' && activeSlot?.label ? `${activeSlot.label} ` : ''}{getServiceName(primaryService)}
                  </div>
                  <div style={{ color: '#475569', marginTop: '2px' }}>
                    {participants} × {sym}{dayPricingTiers.length > 0 ? primaryUnitDisplay : primaryPrice}
                    {dayPricingTiers.length > 0
                      ? ` (${activeDatesCount} ${primaryType === 'Stay' ? (activeDatesCount === 1 ? 'night' : 'nights') : (activeDatesCount === 1 ? 'day' : 'days')})`
                      : (activeDatesCount > 1 ? ` × ${activeDatesCount} ${primaryType === 'Stay' ? 'nights' : 'days'}` : '')} = {sym}{primaryTotal.toFixed(2)}
                  </div>
                </div>

                {chosenExtraItems.map((x) => (
                  <div key={x.key}>
                    <div style={{ fontWeight: 800, color: '#0F172A' }}>
                      {x.type.toUpperCase()} · {x.name}
                    </div>
                    <div style={{ color: '#475569', marginTop: '2px' }}>
                      {x.qty} × {sym}{x.unitPrice}{x.days > 1 ? ` × ${x.days} days` : ''} = {sym}{x.total.toFixed(2)}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '14px', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>Total</span>
                <span style={{ fontSize: '22px', fontWeight: 800, color: '#0F172A' }}>{sym}{grandTotal.toFixed(2)}</span>
              </div>

              <div style={{ fontSize: '11.5px', color: '#64748B', lineHeight: 1.5, marginTop: '-8px' }}>
                <div>Tax included: {sym}0.00 · Booking fee: {sym}0.00</div>
                <div>{isAdvanceSelected ? `Paying ${sym}${payableNow.toFixed(2)} advance now · Balance ${sym}${remainingBalance.toFixed(2)} due later.` : `You pay in ${currCode}. No further payment due.`}</div>
              </div>

              {isAdvanceEnabled && (
                <div style={{ padding: '12px', borderRadius: '12px', background: '#F0FDFA', border: '1px solid #99F6E4', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#0F766E' }}>
                    Payment Option
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => setPaymentChoice('full')}
                      style={{
                        padding: '9px 10px',
                        borderRadius: '8px',
                        border: !isAdvanceSelected ? '1.5px solid #0F766E' : '1px solid #CBD5E1',
                        background: !isAdvanceSelected ? '#0F766E' : '#FFFFFF',
                        color: !isAdvanceSelected ? '#FFFFFF' : '#0F172A',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div>Pay Full</div>
                      <div style={{ fontSize: '13px', fontWeight: 800 }}>{sym}{grandTotal.toFixed(2)}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentChoice('advance')}
                      style={{
                        padding: '9px 10px',
                        borderRadius: '8px',
                        border: isAdvanceSelected ? '1.5px solid #0F766E' : '1px solid #CBD5E1',
                        background: isAdvanceSelected ? '#0F766E' : '#FFFFFF',
                        color: isAdvanceSelected ? '#FFFFFF' : '#0F172A',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div>Pay Advance</div>
                      <div style={{ fontSize: '13px', fontWeight: 800 }}>{sym}{advanceAmount.toFixed(2)}</div>
                    </button>
                  </div>
                  {isAdvanceSelected && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700, color: '#0F766E', paddingTop: '2px' }}>
                      <span>Balance due later:</span>
                      <span>{sym}{remainingBalance.toFixed(2)}</span>
                    </div>
                  )}
                </div>
              )}

              <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#0F766E' }}>
                  CANCELLATION TERMS
                </div>
                <div style={{ fontSize: '12px', color: '#64748B', lineHeight: 1.6 }}>
                  {(() => {
                    const hMatch = String(primaryService?.cancellation || '24').match(/\d+/);
                    const hrs = hMatch ? hMatch[0] : '24';
                    return (
                      <>
                        <span style={{ display: 'inline-block', fontWeight: 800, color: '#0F766E', background: '#F0FDFA', border: '1px solid #99F6E4', padding: '2px 8px', borderRadius: '6px', marginRight: '6px' }}>
                          Free cancellation until {hrs} hours before
                        </span>
                        Refunds return to the original payment method.
                      </>
                    );
                  })()}
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '12.5px', fontWeight: 600, color: '#334155', cursor: 'pointer', lineHeight: 1.4 }}>
                <input
                  type="checkbox"
                  required
                  checked={agreedTerms}
                  onChange={(e) => setAgreedTerms(e.target.checked)}
                  style={{ marginTop: '2px', accentColor: '#0F766E', cursor: 'pointer' }}
                />
                <span>I agree to the service terms, cancellation policy and privacy notice.</span>
              </label>

              <button
                type="submit"
                disabled={isSubmittingCheckout || !isCheckoutReady}
                style={{
                  width: '100%',
                  padding: '13px 18px',
                  borderRadius: '10px',
                  border: 'none',
                  background: isSubmittingCheckout ? '#64748B' : '#0F766E',
                  opacity: isCheckoutReady ? 1 : 0.45,
                  color: '#FFFFFF',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: isSubmittingCheckout ? 'wait' : (isCheckoutReady ? 'pointer' : 'not-allowed'),
                  boxShadow: isCheckoutReady ? '0 4px 12px rgba(15, 118, 110, 0.25)' : 'none',
                  transition: 'opacity 0.2s ease',
                }}
              >
                {isSubmittingCheckout
                  ? 'Submitting...'
                  : effectivePayMode === 'cash'
                    ? `Confirm ${sym}${payableNow.toFixed(2)} Cash Booking →`
                    : effectivePayMode === 'upi_manual'
                      ? `Submit ${sym}${payableNow.toFixed(2)} ${isAdvanceSelected ? 'Advance ' : ''}UPI Request →`
                      : `Pay ${sym}${payableNow.toFixed(2)} ${isAdvanceSelected ? 'advance ' : ''}& create account →`}
              </button>

              <div style={{ fontSize: '12px', color: '#0F766E', lineHeight: 1.6 }}>
                <div>Availability rechecked before payment.</div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  style={{ background: 'none', border: 'none', padding: 0, color: '#0F766E', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                >
                  ← Back to your selection
                </button>
              </div>
            </aside>
          </form>
        )}

        {/* STEP 3: Booking Confirmed (09 · Booking confirmed) */}
        {step === 3 && confirmedRecord && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
            {/* Top Mint-Teal / Pending Banner */}
            <section style={{ background: confirmedRecord.isPendingUpi ? '#FFFBEB' : '#EAF5F2', border: confirmedRecord.isPendingUpi ? '1px solid #FCD34D' : '1px solid #CFE7E0', borderRadius: '16px', padding: '28px 32px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: confirmedRecord.isPendingUpi ? '#B45309' : '#0F766E' }}>
                {confirmedRecord.isPendingUpi ? '⏳ PAYMENT REQUEST SUBMITTED · PENDING SCHOOL VERIFICATION' : '✓ PAID & CONFIRMED'}
              </div>
              <h1
                style={{
                  margin: 0,
                  padding: 0,
                  fontSize: 'clamp(26px, 3.4vw, 36px)',
                  fontWeight: 800,
                  lineHeight: 1.15,
                  letterSpacing: '-0.02em',
                  color: '#0F172A',
                  textAlign: 'left',
                }}
              >
                {confirmedRecord.isPendingUpi
                  ? `Request received, ${confirmedRecord.firstName}. Waiting for verification.`
                  : `You're in, ${confirmedRecord.firstName}. See you by the ocean.`}
              </h1>
              <div style={{ fontSize: '13.5px', color: '#475569' }}>
                {confirmedRecord.isPendingUpi
                  ? `Booking ${confirmedRecord.ref} · UTR ${confirmedRecord.upiUtr} sent to ${school?.name} for approval.`
                  : `Booking ${confirmedRecord.ref} · Confirmation and receipt sent to ${confirmedRecord.guestEmail}`}
              </div>
            </section>

            {/* Two-Column Itinerary + Payment Summary */}
            <div className="psb-layout-grid">
              {/* Left Column: Itinerary Card */}
              <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '20px', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)' }}>
                <h2 style={{ margin: 0, fontSize: '21px', fontWeight: 800, color: '#0F172A' }}>
                  {confirmedRecord.dateLabel}
                </h2>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  {/* Primary Service Row */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
                    <div style={{ minWidth: '108px', padding: '8px 12px', borderRadius: '8px', background: '#F6F3EC', color: '#0F766E', fontSize: '12.5px', fontWeight: 800, textAlign: 'center', flexShrink: 0 }}>
                      {(confirmedRecord.timeSlot || 'Scheduled').split('·')[0].trim()}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div style={{ fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>
                        {confirmedRecord.serviceType} · {confirmedRecord.serviceName} · {confirmedRecord.quantity} {confirmedRecord.quantity === 1 ? 'person' : 'people'}
                      </div>
                      <div style={{ fontSize: '13px', color: '#64748B', lineHeight: 1.5 }}>
                        {[confirmedRecord.primaryCoach ? `Coach ${confirmedRecord.primaryCoach}` : '', confirmedRecord.primaryNotes]
                          .filter(Boolean)
                          .join(' · ') || `${bookingConfig.pageTitle || school.name} · Please arrive 15 minutes early.`}
                      </div>
                    </div>
                  </div>

                  {/* Extras Rows */}
                  {confirmedRecord.extras.map((ex, idx) => (
                    <div key={`${ex.name}-${idx}`} style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
                      <div style={{ minWidth: '108px', padding: '8px 12px', borderRadius: '8px', background: '#F6F3EC', color: '#0F766E', fontSize: '12.5px', fontWeight: 800, textAlign: 'center', flexShrink: 0 }}>
                        {ex.timeLabel || 'Flexible'}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>
                          {ex.type} · {ex.name} · {confirmedRecord.quantity} {confirmedRecord.quantity === 1 ? 'person' : 'people'}
                        </div>
                        <div style={{ fontSize: '13px', color: '#64748B', lineHeight: 1.5 }}>
                          {ex.notes || `${bookingConfig.pageTitle || school.name}${confirmedRecord.notes ? ` · ${confirmedRecord.notes}` : ''}`}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Action Buttons: Add to calendar + Download receipt */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', paddingTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      const ymd = String(confirmedRecord.date || '').replace(/-/g, '');
                      const icsContent = [
                        'BEGIN:VCALENDAR',
                        'VERSION:2.0',
                        'PRODID:-//AthnexLive//Booking//EN',
                        'BEGIN:VEVENT',
                        `UID:${confirmedRecord.ref}@athnexlive.com`,
                        `DTSTART;VALUE=DATE:${ymd}`,
                        `SUMMARY:${confirmedRecord.serviceName} - ${school.name}`,
                        `DESCRIPTION:Booking Ref: ${confirmedRecord.ref}\\nSlot: ${confirmedRecord.timeSlot}\\nGuests: ${confirmedRecord.quantity}\\nTotal Paid: INR ${confirmedRecord.total.toFixed(2)}`,
                        `LOCATION:${schoolLocation || school.name}`,
                        'END:VEVENT',
                        'END:VCALENDAR',
                      ].join('\r\n');
                      const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${confirmedRecord.ref}.ics`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    style={{ padding: '11px 20px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Add to calendar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const receiptText = [
                        `ATHNEXLIVE BOOKING RECEIPT`,
                        `==========================`,
                        `Booking Reference: ${confirmedRecord.ref}`,
                        `Academy: ${bookingConfig.pageTitle || school.name}`,
                        `Date: ${confirmedRecord.dateLabel}`,
                        `Time Slot: ${confirmedRecord.timeSlot}`,
                        `Guest: ${confirmedRecord.guestName} (${confirmedRecord.guestEmail})`,
                        `Phone: ${confirmedRecord.guestPhone}`,
                        `Service: ${confirmedRecord.serviceType} - ${confirmedRecord.serviceName} (${confirmedRecord.quantity}x)`,
                        confirmedRecord.extras.length > 0
                          ? `Extras: ${confirmedRecord.extras.map((e) => `${e.name} (INR ${e.total.toFixed(2)})`).join(', ')}`
                          : null,
                        `Payment Method: ${confirmedRecord.paymentMethod}${confirmedRecord.cardLast4 ? ` ending ${confirmedRecord.cardLast4}` : ''}`,
                        `Total Paid: INR ${confirmedRecord.total.toFixed(2)}`,
                        `Balance Due: INR 0.00`,
                      ]
                        .filter(Boolean)
                        .join('\n');
                      const blob = new Blob([receiptText], { type: 'text/plain;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `Receipt-${confirmedRecord.ref}.txt`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    style={{ padding: '11px 20px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Download receipt
                  </button>
                </div>
              </section>

              {/* Right Column: All paid + Plans can change */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                {/* Dark Teal Summary Card */}
                <section style={{ background: '#0B353B', color: '#FFFFFF', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#FFFFFF' }}>All paid. All set.</h2>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', color: '#E2E8F0' }}>
                    <span>Total paid</span>
                    <strong style={{ color: '#FFFFFF' }}>₹{confirmedRecord.total.toFixed(2)}</strong>
                  </div>
                  <div style={{ fontSize: '13px', color: '#CBD5E1' }}>
                    {confirmedRecord.paymentMethod}
                    {confirmedRecord.cardLast4 ? ` ending ${confirmedRecord.cardLast4}` : ''} · INR
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', color: '#E2E8F0' }}>
                    <span>Balance due</span>
                    <strong style={{ color: '#FFFFFF' }}>₹0.00</strong>
                  </div>
                  <div style={{ fontSize: '12px', color: '#94A3B8', paddingTop: '4px' }}>
                    Your place is reserved. No account needed.
                  </div>
                </section>

                {/* White Manage Card */}
                <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)' }}>
                  <h3 style={{ margin: 0, fontSize: '19px', fontWeight: 800, color: '#0F172A' }}>Plans can change.</h3>
                  <p style={{ margin: 0, fontSize: '13px', color: '#64748B', lineHeight: 1.55 }}>
                    Use your booking reference ({confirmedRecord.ref}) to reschedule or cancel eligible items and track any refund.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(`/students/${confirmedRecord.studentId || 'me'}`)}
                    style={{ width: '100%', padding: '12px 18px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Open My Student Profile →
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(confirmedRecord.studentId ? `/students/${confirmedRecord.studentId}` : '/')}
                    style={{ width: '100%', padding: '12px 16px', borderRadius: '10px', border: 'none', background: '#0F172A', color: '#FFFFFF', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Open My Account →
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/book/${schoolSlug}/manage/${confirmedRecord.ref}`)}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Manage booking →
                  </button>
                  {cleanPhone && (
                    <a
                      href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                        `Hi ${school.name}, I just booked (${confirmedRecord.ref}): ${confirmedRecord.serviceName} on ${confirmedRecord.dateLabel} (${confirmedRecord.quantity}x, ₹${confirmedRecord.total.toFixed(2)}). Name: ${confirmedRecord.guestName}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ textAlign: 'center', padding: '10px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', color: '#0F766E', textDecoration: 'none', fontSize: '13px', fontWeight: 700 }}
                    >
                      Share on WhatsApp ↗
                    </a>
                  )}
                  {(school.email || school.phone) && (
                    <div style={{ fontSize: '12px', color: '#64748B', lineHeight: 1.6 }}>
                      <div style={{ fontWeight: 700 }}>Need a hand?</div>
                      {school.email && <div>{school.email}</div>}
                      {school.phone && <div>{school.phone}</div>}
                    </div>
                  )}
                </section>
              </div>
            </div>

            {/* Bottom Management Link Info Card */}
            <section style={{ background: '#F6F3EC', border: '1px solid #EAE4D9', borderRadius: '16px', padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#0F172A' }}>
                From the secure management link
              </h3>
              <p style={{ margin: 0, fontSize: '13px', color: '#475569', lineHeight: 1.6 }}>
                View booking → Select service → Choose a new available time or request cancellation → Review price difference or refund → Confirm. Changes update your itinerary and notify the school. Refund status is visible here until the money reaches your original payment method.
              </p>
            </section>
          </div>
        )}
      </main>

      {/* Bottom Footer */}
      <footer style={{ borderTop: '1px solid #E2E8F0', background: '#FFFFFF' }}>
        <div style={{ maxWidth: '1140px', margin: '0 auto', padding: '18px 24px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#64748B' }}>
          <span>POWERED BY ATHNEXLIVE</span>
        </div>
      </footer>
    </div>
  );
}
