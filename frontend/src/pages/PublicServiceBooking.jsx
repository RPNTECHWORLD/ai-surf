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

const getTimeSlotsForService = (svc) => {
  if (Array.isArray(svc?.time_slots) && svc.time_slots.length > 0) {
    return svc.time_slots.map((slot, idx) => ({
      id: `slot-${idx}`,
      label: typeof slot === 'string' ? slot : `${slot.time || '09:00'} · ${slot.spots || 6} places left`,
    }));
  }
  if (svc?.serving_window) {
    return [{ id: 'slot-0', label: `${svc.serving_window} · Available` }];
  }
  if (normalizeServiceType(svc) === 'Rental') {
    return [
      { id: 'slot-0', label: '08:00 · Full day pickup' },
      { id: 'slot-1', label: '13:00 · Half day pickup' },
    ];
  }
  return [
    { id: 'slot-0', label: '09:00 · 6 places left' },
    { id: 'slot-1', label: '11:00 · 8 places left' },
  ];
};

export default function PublicServiceBooking() {
  const { schoolSlug, serviceSlug } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [school, setSchool] = useState(null);
  const [services, setServices] = useState([]);
  const [bookingConfig, setBookingConfig] = useState({ pageTitle: '', visibility: 'Public' });

  const [step, setStep] = useState(1); // 1: Choose & personalise, 2: Details & payment, 3: Confirmed
  const [weekOffset, setWeekOffset] = useState(0);
  const days = useMemo(() => buildNextDays(weekOffset, 7), [weekOffset]);
  const [selectedDateIso, setSelectedDateIso] = useState(() => buildNextDays(0, 7)[0].iso);
  const [selectedSlotId, setSelectedSlotId] = useState('slot-0');
  const [participants, setParticipants] = useState(2);
  const [selectedExtras, setSelectedExtras] = useState({});

  const [guestForm, setGuestForm] = useState({
    guestName: '',
    guestEmail: '',
    guestPhone: '',
    notes: '',
  });
  const [confirmedRecord, setConfirmedRecord] = useState(null);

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

  const timeSlots = useMemo(() => getTimeSlotsForService(primaryService), [primaryService]);
  const activeSlot = timeSlots.find((s) => s.id === selectedSlotId) || timeSlots[0];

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
    if (!school || !primaryService) return;

    const refCode = `ATH-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const record = {
      ref: refCode,
      schoolName: school.name,
      serviceName: getServiceName(primaryService),
      serviceType: normalizeServiceType(primaryService),
      date: selectedDayObj.iso,
      dateLabel: selectedDayObj.fullLabel,
      timeSlot: activeSlot?.label || '',
      quantity: participants,
      extras: chosenExtraItems.map((x) => ({ name: x.name, type: x.type, total: x.total })),
      total: grandTotal,
      guestName: guestForm.guestName.trim(),
      guestEmail: guestForm.guestEmail.trim(),
      guestPhone: guestForm.guestPhone.trim(),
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

  const schoolLocation = [school.city, school.country].filter(Boolean).join(', ') || 'Coastal Academy';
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
        {/* Breadcrumb + Heading + Stepper */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#0F766E' }}>
            {(bookingConfig.pageTitle || school.name).toUpperCase()} / YOUR BOOKING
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
            Make it your kind of day.
          </h1>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px', fontSize: '13px', fontWeight: 700, paddingTop: '2px' }}>
            <span style={{ color: step === 1 ? '#0F766E' : '#64748B' }}>1 Choose &amp; personalise</span>
            <span style={{ color: '#94A3B8' }}>→</span>
            <span style={{ color: step === 2 ? '#0F766E' : '#64748B' }}>2 Details &amp; payment</span>
            <span style={{ color: '#94A3B8' }}>→</span>
            <span style={{ color: step === 3 ? '#0F766E' : '#64748B' }}>3 Confirmed</span>
          </div>
        </div>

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

        {/* STEP 2: Details & Payment */}
        {step === 2 && (
          <div className="psb-layout-grid">
            <form
              onSubmit={handleConfirmBooking}
              style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '28px', display: 'flex', flexDirection: 'column', gap: '16px' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h2 style={{ margin: 0, fontSize: '21px', fontWeight: 800, color: '#0F172A' }}>Guest details</h2>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  style={{ background: 'none', border: 'none', fontSize: '13px', fontWeight: 700, color: '#0F766E', cursor: 'pointer' }}
                >
                  ← Edit selection
                </button>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Full name *</label>
                <input
                  type="text"
                  required
                  placeholder="Your full name"
                  value={guestForm.guestName}
                  onChange={(e) => setGuestForm({ ...guestForm, guestName: e.target.value })}
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Email *</label>
                  <input
                    type="email"
                    required
                    placeholder="you@example.com"
                    value={guestForm.guestEmail}
                    onChange={(e) => setGuestForm({ ...guestForm, guestEmail: e.target.value })}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>WhatsApp / Phone *</label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={guestForm.guestPhone}
                    onChange={(e) => setGuestForm({ ...guestForm, guestPhone: e.target.value })}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Experience level / Dietary notes (optional)
                </label>
                <textarea
                  rows={3}
                  placeholder="Any notes for your coach or team..."
                  value={guestForm.notes}
                  onChange={(e) => setGuestForm({ ...guestForm, notes: e.target.value })}
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box', fontFamily: 'inherit' }}
                />
              </div>

              <button
                type="submit"
                style={{ marginTop: '6px', padding: '14px 20px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '14.5px', fontWeight: 700, cursor: 'pointer' }}
              >
                Confirm booking · ₹{grandTotal.toFixed(2)} →
              </button>
            </form>

            <aside style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>Booking summary</h3>
              <div style={{ fontSize: '13.5px', color: '#475569' }}>
                <div>{selectedDayObj.fullLabel}</div>
                <div>{activeSlot?.label}</div>
                <div>{participants} {participants === 1 ? 'person' : 'people'}</div>
              </div>
              <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13.5px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{getServiceName(primaryService)}</span>
                  <strong>₹{primaryTotal.toFixed(2)}</strong>
                </div>
                {chosenExtraItems.map((x) => (
                  <div key={x.key} style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{x.name}</span>
                    <strong>₹{x.total.toFixed(2)}</strong>
                  </div>
                ))}
              </div>
              <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '12px', display: 'flex', justifyContent: 'space-between', fontSize: '18px', fontWeight: 800 }}>
                <span>Total</span>
                <span>₹{grandTotal.toFixed(2)}</span>
              </div>
            </aside>
          </div>
        )}

        {/* STEP 3: Confirmed */}
        {step === 3 && confirmedRecord && (
          <section style={{ maxWidth: '640px', background: '#EAF5F2', border: '1px solid #CFE7E0', borderRadius: '18px', padding: '32px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#0F766E' }}>
              Booking Confirmed
            </div>
            <h2 style={{ margin: 0, fontSize: '28px', fontWeight: 800, color: '#0F172A' }}>
              See you in the water, {confirmedRecord.guestName}!
            </h2>
            <div style={{ background: '#FFFFFF', borderRadius: '12px', padding: '18px', border: '1px solid #D1FAE5', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '14px', color: '#334155' }}>
              <div><strong>Reference:</strong> {confirmedRecord.ref}</div>
              <div><strong>Experience:</strong> {confirmedRecord.serviceName} ({confirmedRecord.quantity}x)</div>
              <div><strong>Date &amp; Slot:</strong> {confirmedRecord.dateLabel} · {confirmedRecord.timeSlot}</div>
              {confirmedRecord.extras.length > 0 && (
                <div><strong>Extras:</strong> {confirmedRecord.extras.map((x) => x.name).join(', ')}</div>
              )}
              <div style={{ fontSize: '16px', fontWeight: 800, color: '#0F766E', paddingTop: '4px' }}>
                Total: ₹{confirmedRecord.total.toFixed(2)}
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', paddingTop: '4px' }}>
              {cleanPhone && (
                <a
                  href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                    `Hi ${school.name}, I just booked (${confirmedRecord.ref}): ${confirmedRecord.serviceName} on ${confirmedRecord.dateLabel} (${confirmedRecord.quantity}x, ₹${confirmedRecord.total.toFixed(2)}). Name: ${confirmedRecord.guestName}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ padding: '12px 22px', borderRadius: '10px', background: '#0F766E', color: '#FFFFFF', textDecoration: 'none', fontSize: '14px', fontWeight: 700 }}
                >
                  Send via WhatsApp ↗
                </a>
              )}
              <button
                type="button"
                onClick={() => navigate(`/book/${schoolSlug}`)}
                style={{ padding: '12px 22px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
              >
                Back to {bookingConfig.pageTitle || school.name}
              </button>
            </div>
          </section>
        )}
      </main>

      {/* Bottom Footer */}
      <footer style={{ borderTop: '1px solid #E2E8F0', background: '#FFFFFF' }}>
        <div style={{ maxWidth: '1140px', margin: '0 auto', padding: '18px 24px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#64748B' }}>
          <span>07 / SELECTION → CHECKOUT</span>
          <span>POWERED BY ATHNEXLIVE</span>
        </div>
      </footer>
    </div>
  );
}
