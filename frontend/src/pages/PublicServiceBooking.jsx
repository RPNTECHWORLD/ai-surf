import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';

const API = import.meta.env.VITE_API_URL || '';

const slugify = (str = '') =>
  String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const normalizeServiceType = (svc) => {
  const raw = String(svc?.service_type || svc?.type || svc?.category || '').trim().toLowerCase();
  if (raw.includes('meal') || raw.includes('food') || raw.includes('breakfast') || raw.includes('lunch') || raw.includes('dinner')) {
    return 'Meals';
  }
  if (raw.includes('rent') || raw.includes('gear') || raw.includes('board') || raw.includes('equipment')) {
    return 'Rental';
  }
  if (raw.includes('add') || raw.includes('extra') || raw.includes('recovery') || raw.includes('ice')) {
    return 'Add-ons';
  }
  return 'Session';
};

const isStayService = (svc) => {
  const raw = String(svc?.service_type || svc?.type || svc?.category || '').trim().toLowerCase();
  return raw.includes('stay') || raw.includes('lodge') || raw.includes('room') || raw.includes('accommodation');
};

const parsePriceNumber = (val) => {
  if (typeof val === 'number' && !Number.isNaN(val)) return val;
  const num = parseFloat(String(val || '').replace(/[^0-9.]/g, ''));
  return Number.isNaN(num) ? 0 : num;
};

const getServiceName = (svc) => svc?.title || svc?.name || svc?.service_name || 'Surf Experience';
const getServiceSlug = (svc) => slugify(getServiceName(svc));

const buildNextDays = (startOffset = 0, count = 7) => {
  const days = [];
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  base.setDate(base.getDate() + 1 + startOffset);
  for (let i = 0; i < count; i += 1) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    days.push({
      iso: d.toISOString().split('T')[0],
      weekday: d.toLocaleDateString('en-US', { weekday: 'short' }),
      dayNum: d.getDate(),
      monthYear: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase(),
      shortLabel: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
      fullLabel: d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }),
    });
  }
  return days;
};

const getTimeSlotsForService = (svc, schoolSlots = []) => {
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
    return schoolSlots.map((slot, idx) => ({
      id: `slot-${idx}`,
      label: `${slot.time || slot.startTime || ''}${slot.duration ? ` (${slot.duration}m)` : ''}`,
    }));
  }
  return [];
};

export default function PublicServiceBooking() {
  const { schoolSlug, serviceSlug } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [school, setSchool] = useState(null);
  const [services, setServices] = useState([]);
  const [schoolSlots, setSchoolSlots] = useState([]);
  const [bookingConfig, setBookingConfig] = useState({ pageTitle: '', visibility: 'Public' });

  const [step, setStep] = useState(1); // 1: Choose & personalise, 2: Details & payment, 3: Confirmed
  const [weekOffset, setWeekOffset] = useState(0);
  const days = useMemo(() => buildNextDays(weekOffset, 7), [weekOffset]);
  const [selectedDateIso, setSelectedDateIso] = useState(() => buildNextDays(0, 7)[0].iso);
  const [selectedSlotId, setSelectedSlotId] = useState('slot-0');
  const [participants, setParticipants] = useState(2);
  const [selectedExtras, setSelectedExtras] = useState({});

  const [guestForm, setGuestForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    emergencyContact: '',
    notes: '',
  });
  const [participantList, setParticipantList] = useState([
    { name: '', level: 'Beginner' },
    { name: '', level: 'Beginner' },
  ]);
  const [paymentMethod, setPaymentMethod] = useState('Card');
  const [cardDetails, setCardDetails] = useState({ number: '', expiry: '', cvv: '' });
  const [agreedTerms, setAgreedTerms] = useState(true);
  const [confirmedRecord, setConfirmedRecord] = useState(null);

  useEffect(() => {
    setParticipantList((prev) => {
      const next = [];
      for (let i = 0; i < participants; i += 1) {
        next.push(prev[i] || { name: '', level: 'Beginner' });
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
              `${API}/api/schools/poster?school=${encodeURIComponent(matched.name)}&school_id=${matched.id}`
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
          .filter((svc) => svc && !isStayService(svc))
          .filter((svc) => String(svc.status || 'Published').toLowerCase() !== 'draft');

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

  const primaryService = useMemo(() => {
    if (!services.length) return null;
    const found = services.find((s) => getServiceSlug(s) === slugify(serviceSlug || ''));
    return found || services[0];
  }, [services, serviceSlug]);

  const extraServices = useMemo(() => {
    if (!primaryService) return [];
    const primarySlug = getServiceSlug(primaryService);
    return services.filter((s, idx) => getServiceSlug(s) !== primarySlug || services.indexOf(primaryService) !== idx);
  }, [services, primaryService]);

  const selectedDayObj = useMemo(() => {
    return days.find((d) => d.iso === selectedDateIso) || days[0];
  }, [days, selectedDateIso]);

  const timeSlots = useMemo(() => getTimeSlotsForService(primaryService, schoolSlots), [primaryService, schoolSlots]);
  const activeSlot = timeSlots.find((s) => s.id === selectedSlotId) || timeSlots[0] || null;

  const primaryPrice = parsePriceNumber(primaryService?.price);
  const primaryTotal = primaryPrice * participants;

  const chosenExtraItems = useMemo(() => {
    return extraServices
      .map((svc, idx) => {
        const key = svc.id || `${getServiceSlug(svc)}-${idx}`;
        if (!selectedExtras[key]) return null;
        const unitPrice = parsePriceNumber(svc.price);
        return {
          key,
          svc,
          type: normalizeServiceType(svc),
          name: getServiceName(svc),
          unitPrice,
          qty: participants,
          total: unitPrice * participants,
        };
      })
      .filter(Boolean);
  }, [extraServices, selectedExtras, participants]);

  const grandTotal = primaryTotal + chosenExtraItems.reduce((sum, item) => sum + item.total, 0);

  const toggleExtra = (key) => {
    setSelectedExtras((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleConfirmBooking = (e) => {
    e.preventDefault();
    if (!school || !primaryService || !agreedTerms) return;

    const fullGuestName = `${guestForm.firstName} ${guestForm.lastName}`.trim() || 'Guest';
    const firstNameOnly = guestForm.firstName.trim() || fullGuestName.split(' ')[0] || 'Guest';
    const digitsOnly = cardDetails.number.replace(/[^0-9]/g, '');
    const cardLast4 = digitsOnly.length >= 4 ? digitsOnly.slice(-4) : '';
    const refCode = `ATH-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const record = {
      ref: refCode,
      schoolName: school.name,
      serviceName: getServiceName(primaryService),
      serviceType: normalizeServiceType(primaryService),
      primaryNotes: primaryService.description || '',
      primaryCoach: primaryService.coach_name || '',
      date: selectedDayObj.iso,
      dateLabel: selectedDayObj.fullLabel,
      timeSlot: activeSlot?.label || '',
      quantity: participants,
      participants: participantList.map((p, i) => ({
        name: p.name.trim() || (i === 0 ? fullGuestName : `Participant ${i + 1}`),
        level: p.level,
      })),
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
      paymentMethod,
      cardLast4,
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

    setConfirmedRecord(record);
    setStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div style={{ fontSize: '14px', fontWeight: 700, color: '#475569' }}>Loading session &amp; extras...</div>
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
              <span style={{ color: step === 1 ? '#0F766E' : '#64748B' }}>1 Choose &amp; personalise</span>
              <span style={{ color: '#94A3B8' }}>→</span>
              <span style={{ color: step === 2 ? '#0F766E' : '#64748B' }}>2 Details &amp; payment</span>
              <span style={{ color: '#94A3B8' }}>→</span>
              <span style={{ color: step === 3 ? '#0F766E' : '#64748B' }}>3 Confirmed</span>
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
                    {[primaryService.duration || '120 minutes', primaryService.suitable_for || 'All levels welcome', primaryService.coach_name]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>

                {/* Month & Timezone Header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', paddingTop: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.06em', color: '#0F172A' }}>
                      {selectedDayObj.monthYear}
                    </span>
                    <button
                      type="button"
                      onClick={() => setWeekOffset((w) => Math.max(0, w - 7))}
                      disabled={weekOffset === 0}
                      style={{ padding: '3px 8px', borderRadius: '6px', border: '1px solid #E2E8F0', background: '#FFFFFF', color: weekOffset === 0 ? '#CBD5E1' : '#334155', fontSize: '12px', fontWeight: 700, cursor: weekOffset === 0 ? 'default' : 'pointer' }}
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      onClick={() => setWeekOffset((w) => w + 7)}
                      style={{ padding: '3px 8px', borderRadius: '6px', border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#334155', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      ›
                    </button>
                  </div>
                  <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#64748B' }}>
                    All times: Local time
                  </span>
                </div>

                {/* 7-Day Date Pills */}
                <div className="psb-days-grid">
                  {days.map((d) => {
                    const active = d.iso === selectedDayObj.iso;
                    return (
                      <button
                        key={d.iso}
                        type="button"
                        onClick={() => setSelectedDateIso(d.iso)}
                        style={{
                          padding: '12px 6px',
                          borderRadius: '10px',
                          border: active ? '1px solid #0F766E' : '1px solid #EAE4D9',
                          background: active ? '#0F766E' : '#F6F3EC',
                          color: active ? '#FFFFFF' : '#0F172A',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '4px',
                          cursor: 'pointer',
                        }}
                      >
                        <span style={{ fontSize: '11px', fontWeight: 600, opacity: active ? 0.9 : 0.7 }}>{d.weekday}</span>
                        <span style={{ fontSize: '17px', fontWeight: 800 }}>{d.dayNum}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Time Slots */}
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

                {/* Participants Counter */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                    {primaryType === 'Rental' ? 'Quantity / Items' : 'Participants'}
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '20px', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '10px 16px', background: '#FFFFFF' }}>
                    <button
                      type="button"
                      onClick={() => setParticipants((p) => Math.max(1, p - 1))}
                      style={{ background: 'none', border: 'none', fontSize: '18px', fontWeight: 700, color: '#334155', cursor: 'pointer', padding: '0 6px' }}
                    >
                      -
                    </button>
                    <span style={{ fontSize: '14px', fontWeight: 700, color: '#0F172A', minWidth: '80px', textAlign: 'center' }}>
                      {participants} {primaryType === 'Rental' ? (participants === 1 ? 'item' : 'items') : (participants === 1 ? 'adult' : 'adults')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setParticipants((p) => Math.min(20, p + 1))}
                      style={{ background: 'none', border: 'none', fontSize: '18px', fontWeight: 700, color: '#334155', cursor: 'pointer', padding: '0 6px' }}
                    >
                      +
                    </button>
                  </div>
                </div>

                <div style={{ fontSize: '12px', color: '#64748B' }}>
                  When a session is full, choose another time or contact the school. No payment is taken until confirmed.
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
                      const price = parsePriceNumber(svc.price);
                      const unit = svc.charge_per || (type === 'Rental' ? 'item' : 'person');

                      return (
                        <label
                          key={key}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '12px',
                            cursor: 'pointer',
                            paddingBottom: idx < extraServices.length - 1 ? '12px' : 0,
                            borderBottom: idx < extraServices.length - 1 ? '1px solid #F1F5F9' : 'none',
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
                              {type} · {getServiceName(svc)} · {price > 0 ? `₹${price} / ${unit}` : 'Included'}
                            </div>
                            <div style={{ fontSize: '12.5px', color: '#64748B' }}>
                              {selectedDayObj.shortLabel} · {svc.serving_window || svc.duration || 'Flexible'} · {participants} {unit === 'item' ? 'items' : 'people'}
                            </div>
                          </div>
                        </label>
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
                  <div>{selectedDayObj.fullLabel}</div>
                  <div>{participants} {participants === 1 ? 'person' : 'people'} · {bookingConfig.pageTitle || school.name}</div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13.5px', color: '#334155', paddingTop: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                  <span>{primaryType} · {getServiceName(primaryService)} · {participants} × ₹{primaryPrice}</span>
                  <strong style={{ color: '#0F172A' }}>₹{primaryTotal.toFixed(2)}</strong>
                </div>

                {chosenExtraItems.map((item) => (
                  <div key={item.key} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                    <span>{item.type} · {item.name} · {item.qty} × ₹{item.unitPrice}</span>
                    <strong style={{ color: '#0F172A' }}>₹{item.total.toFixed(2)}</strong>
                  </div>
                ))}
              </div>

              <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '14px', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>Total</span>
                <span style={{ fontSize: '22px', fontWeight: 800, color: '#0F172A' }}>₹{grandTotal.toFixed(2)}</span>
              </div>

              <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '-8px' }}>
                INR · Taxes included · No booking fee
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Card 1: Your details */}
              <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)' }}>
                <div>
                  <h2 style={{ margin: '0 0 4px 0', fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>Your details</h2>
                  <p style={{ margin: 0, fontSize: '13px', color: '#64748B' }}>
                    Book as a guest. Your confirmation and management link arrive by email.
                  </p>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>First name *</label>
                    <input
                      type="text"
                      required
                      placeholder="First name"
                      value={guestForm.firstName}
                      onChange={(e) => setGuestForm({ ...guestForm, firstName: e.target.value })}
                      style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Last name *</label>
                    <input
                      type="text"
                      required
                      placeholder="Last name"
                      value={guestForm.lastName}
                      onChange={(e) => setGuestForm({ ...guestForm, lastName: e.target.value })}
                      style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Email *</label>
                    <input
                      type="email"
                      required
                      placeholder="you@example.com"
                      value={guestForm.email}
                      onChange={(e) => setGuestForm({ ...guestForm, email: e.target.value })}
                      style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Phone *</label>
                    <input
                      type="tel"
                      required
                      placeholder="+91 98765 43210"
                      value={guestForm.phone}
                      onChange={(e) => setGuestForm({ ...guestForm, phone: e.target.value })}
                      style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
              </section>

              {/* Card 2: Who's joining? */}
              <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)' }}>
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
                              <option value="Intermediate">Intermediate</option>
                              <option value="Advanced">Advanced</option>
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
                <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>Payment</h2>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px' }}>
                  {['Card', 'Apple Pay', 'Google Pay'].map((method) => {
                    const active = paymentMethod === method;
                    return (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        style={{
                          padding: '12px 14px',
                          borderRadius: '10px',
                          border: active ? '1.5px solid #0F766E' : '1px solid #CBD5E1',
                          background: active ? '#F0FDFA' : '#FFFFFF',
                          color: '#0F172A',
                          fontSize: '13.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                        }}
                      >
                        {active && <span style={{ color: '#0F766E', fontSize: '10px' }}>●</span>}
                        {method}
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === 'Card' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Card number</label>
                      <input
                        type="text"
                        placeholder="4242  4242  4242  4242"
                        value={cardDetails.number}
                        onChange={(e) => setCardDetails({ ...cardDetails, number: e.target.value })}
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Expiry</label>
                        <input
                          type="text"
                          placeholder="MM / YY"
                          value={cardDetails.expiry}
                          onChange={(e) => setCardDetails({ ...cardDetails, expiry: e.target.value })}
                          style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Security code</label>
                        <input
                          type="password"
                          maxLength={4}
                          placeholder="•••"
                          value={cardDetails.cvv}
                          onChange={(e) => setCardDetails({ ...cardDetails, cvv: e.target.value })}
                          style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: '14px', borderRadius: '10px', background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: '13.5px', color: '#475569' }}>
                    {paymentMethod} selected. Click <strong>Pay ₹{grandTotal.toFixed(2)} &amp; book →</strong> to confirm your reservation.
                  </div>
                )}

                <div style={{ fontSize: '12px', color: '#64748B', lineHeight: 1.5 }}>
                  Payments are encrypted. If a payment is declined, retry with another card; your booking is only confirmed after successful payment.
                </div>
              </section>
            </div>

            {/* Right Column: Your booking */}
            <aside style={{ position: 'sticky', top: '84px', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)' }}>
              <div>
                <h2 style={{ margin: '0 0 6px 0', fontSize: '21px', fontWeight: 800, color: '#0F172A' }}>Your booking</h2>
                <div style={{ fontSize: '13px', color: '#64748B', lineHeight: 1.5 }}>
                  <div>{selectedDayObj.fullLabel} · {participants} {participants === 1 ? 'person' : 'people'}</div>
                  <div>{bookingConfig.pageTitle || school.name}</div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13.5px' }}>
                <div>
                  <div style={{ fontWeight: 800, color: '#0F172A' }}>
                    {primaryType.toUpperCase()} · {activeSlot?.label ? `${activeSlot.label} ` : ''}{getServiceName(primaryService)}
                  </div>
                  <div style={{ color: '#475569', marginTop: '2px' }}>
                    {participants} × ₹{primaryPrice} = ₹{primaryTotal.toFixed(2)}
                  </div>
                </div>

                {chosenExtraItems.map((x) => (
                  <div key={x.key}>
                    <div style={{ fontWeight: 800, color: '#0F172A' }}>
                      {x.type.toUpperCase()} · {x.name}
                    </div>
                    <div style={{ color: '#475569', marginTop: '2px' }}>
                      {x.qty} × ₹{x.unitPrice} = ₹{x.total.toFixed(2)}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '14px', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>Total</span>
                <span style={{ fontSize: '22px', fontWeight: 800, color: '#0F172A' }}>₹{grandTotal.toFixed(2)}</span>
              </div>

              <div style={{ fontSize: '11.5px', color: '#64748B', lineHeight: 1.5, marginTop: '-8px' }}>
                <div>Tax included: ₹0.00 · Booking fee: ₹0.00</div>
                <div>You pay in INR. No further payment due.</div>
              </div>

              <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#0F766E' }}>
                  CANCELLATION TERMS
                </div>
                <div style={{ fontSize: '12px', color: '#64748B', lineHeight: 1.5 }}>
                  Free cancellation up to 24h before. Refunds return to the original payment method.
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
                Pay ₹{grandTotal.toFixed(2)} &amp; book →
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
            {/* Top Mint-Teal Banner */}
            <section style={{ background: '#EAF5F2', border: '1px solid #CFE7E0', borderRadius: '16px', padding: '28px 32px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#0F766E' }}>
                ✓ PAID &amp; CONFIRMED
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
                You&apos;re in, {confirmedRecord.firstName}. See you by the ocean.
              </h1>
              <div style={{ fontSize: '13.5px', color: '#475569' }}>
                Booking {confirmedRecord.ref} · Confirmation and receipt sent to {confirmedRecord.guestEmail}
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
                    onClick={() => navigate(`/book/${schoolSlug}/manage/${confirmedRecord.ref}`)}
                    style={{ width: '100%', padding: '12px 18px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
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
          <span>{step === 3 ? '09 / CONFIRMED → MANAGE YOUR BOOKING' : step === 2 ? '08 / CHECKOUT → CONFIRMATION' : '07 / SELECTION → CHECKOUT'}</span>
          <span>POWERED BY ATHNEXLIVE</span>
        </div>
      </footer>
    </div>
  );
}
