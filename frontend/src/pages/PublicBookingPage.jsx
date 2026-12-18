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

export default function PublicBookingPage() {
  const { schoolSlug, serviceSlug } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [school, setSchool] = useState(null);
  const [services, setServices] = useState([]);
  const [bookingConfig, setBookingConfig] = useState({
    pageTitle: '',
    welcomeMessage: 'Surf, learn and slow down. Build your perfect day with local coaches, nourishing food and time to recharge.',
    visibility: 'Public',
  });
  const [activeFilter, setActiveFilter] = useState('All services');
  const [selectedService, setSelectedService] = useState(null);
  const [showManageModal, setShowManageModal] = useState(false);
  const [lookupRef, setLookupRef] = useState('');
  const [lookupResult, setLookupResult] = useState(null);

  const [bookingForm, setBookingForm] = useState({
    date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    quantity: 1,
    guestName: '',
    guestEmail: '',
    guestPhone: '',
    notes: '',
  });
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  useEffect(() => {
    let active = true;
    const loadPublicPage = async () => {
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
          if (savedCfg) {
            setBookingConfig((prev) => ({
              ...prev,
              pageTitle: savedCfg.pageTitle || matched.name,
              welcomeMessage: savedCfg.welcomeMessage || prev.welcomeMessage,
              visibility: savedCfg.visibility || 'Public',
            }));
          } else {
            setBookingConfig((prev) => ({ ...prev, pageTitle: matched.name }));
          }
        } catch {
          setBookingConfig((prev) => ({ ...prev, pageTitle: matched.name }));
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
            // ignore poster fallback error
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
            if (vis === 'draft' || st === 'draft') return false;
            if (vis === 'unlisted' || st === 'unlisted') return false;
            return true;
          });

        setServices(cleanServices);

        if (serviceSlug) {
          const targetSvc = cleanServices.find((s) => getServiceSlug(s) === slugify(serviceSlug));
          if (targetSvc) {
            setSelectedService(targetSvc);
          }
        }
      } catch {
        if (active) setSchool(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadPublicPage();
    return () => {
      active = false;
    };
  }, [schoolSlug, serviceSlug]);

  const sessionServices = useMemo(
    () => services.filter((svc) => normalizeServiceType(svc) === 'Session'),
    [services]
  );

  const rentalServices = useMemo(
    () => services.filter((svc) => normalizeServiceType(svc) === 'Rental'),
    [services]
  );

  const addonServices = useMemo(
    () => services.filter((svc) => normalizeServiceType(svc) === 'Add-ons'),
    [services]
  );

  const experienceServices = useMemo(() => {
    return services.filter((svc) => {
      const type = normalizeServiceType(svc);
      if (activeFilter === 'All services') return type === 'Session';
      return type === activeFilter;
    });
  }, [services, activeFilter]);

  const mealServices = useMemo(() => {
    return services.filter((svc) => normalizeServiceType(svc) === 'Meals');
  }, [services]);

  const stayServices = useMemo(() => {
    return services.filter((svc) => normalizeServiceType(svc) === 'Stay');
  }, [services]);

  const openBookingModal = (svc) => {
    navigate(`/book/${schoolSlug}/${getServiceSlug(svc)}`);
  };

  const handleConfirmBooking = (e) => {
    e.preventDefault();
    if (!selectedService || !school) return;

    const unitPrice = parsePriceNumber(selectedService.price);
    const total = unitPrice * (Number(bookingForm.quantity) || 1);
    const refCode = `ATH-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

    const record = {
      ref: refCode,
      schoolName: school.name,
      serviceName: getServiceName(selectedService),
      serviceType: normalizeServiceType(selectedService),
      date: bookingForm.date,
      quantity: Number(bookingForm.quantity) || 1,
      unitPrice,
      total,
      guestName: bookingForm.guestName.trim(),
      guestEmail: bookingForm.guestEmail.trim(),
      guestPhone: bookingForm.guestPhone.trim(),
      notes: bookingForm.notes.trim(),
      createdAt: new Date().toISOString(),
    };

    try {
      const key = `athnex_public_bookings_${school.name}`;
      const existing = JSON.parse(localStorage.getItem(key) || '[]');
      localStorage.setItem(key, JSON.stringify([record, ...(Array.isArray(existing) ? existing : [])]));
    } catch {
      // ignore storage quota errors
    }

    setConfirmedBooking(record);
  };

  const handleLookupBooking = (e) => {
    e.preventDefault();
    if (!school || !lookupRef.trim()) return;
    try {
      const existing = JSON.parse(localStorage.getItem(`athnex_public_bookings_${school.name}`) || '[]');
      const found = (Array.isArray(existing) ? existing : []).find(
        (b) => String(b.ref || '').toLowerCase() === lookupRef.trim().toLowerCase()
      );
      setLookupResult(found || 'not_found');
    } catch {
      setLookupResult('not_found');
    }
  };

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div style={{ textAlign: 'center', color: '#475569', fontSize: '14px', fontWeight: 700 }}>
          Loading booking page...
        </div>
      </div>
    );
  }

  if (!school) {
    return (
      <div style={{ minHeight: '100vh', background: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div style={{ maxWidth: '420px', width: '100%', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '18px', padding: '32px', textAlign: 'center', boxShadow: '0 8px 24px rgba(15,23,42,0.06)' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.08em', color: '#0F766E', marginBottom: '8px' }}>ATHNEXLIVE</div>
          <h2 style={{ margin: '0 0 8px 0', fontSize: '24px', fontWeight: 800, color: '#0F172A' }}>Booking page not found</h2>
          <p style={{ margin: '0 0 24px 0', fontSize: '14px', color: '#64748B', lineHeight: 1.5 }}>
            We couldn&apos;t find a published booking page for <code>/{schoolSlug}</code>.
          </p>
          <Link
            to="/"
            style={{ display: 'inline-block', padding: '11px 22px', borderRadius: '10px', background: '#0F766E', color: '#FFFFFF', textDecoration: 'none', fontSize: '14px', fontWeight: 700 }}
          >
            Back to AthnexLive
          </Link>
        </div>
      </div>
    );
  }

  if (bookingConfig.visibility === 'Draft') {
    return (
      <div style={{ minHeight: '100vh', background: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div style={{ maxWidth: '420px', width: '100%', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '18px', padding: '32px', textAlign: 'center', boxShadow: '0 8px 24px rgba(15,23,42,0.06)' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.08em', color: '#D97706', marginBottom: '8px' }}>DRAFT MODE</div>
          <h2 style={{ margin: '0 0 8px 0', fontSize: '24px', fontWeight: 800, color: '#0F172A' }}>{bookingConfig.pageTitle || school.name}</h2>
          <p style={{ margin: '0 0 24px 0', fontSize: '14px', color: '#64748B', lineHeight: 1.5 }}>
            This academy&apos;s public booking page is currently set to Draft and is only visible to the team.
          </p>
          <Link
            to="/auth"
            style={{ display: 'inline-block', padding: '11px 22px', borderRadius: '10px', background: '#0F172A', color: '#FFFFFF', textDecoration: 'none', fontSize: '14px', fontWeight: 700 }}
          >
            Team Sign In
          </Link>
        </div>
      </div>
    );
  }

  const schoolLocation = [school.city, school.country].filter(Boolean).join(', ');
  const heroImage = school.poster_url || '/surf-milestone-bg.jpg';
  const cleanPhone = String(school.phone || '').replace(/[^0-9]/g, '');

  return (
    <div style={{ minHeight: '100vh', background: '#FFFFFF', color: '#0F172A', display: 'flex', flexDirection: 'column', fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}>
      <style>{`
        .pbp-hero-grid {
          display: grid;
          grid-template-columns: 1.05fr 1fr;
          gap: 36px;
          align-items: center;
        }
        .pbp-cards-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 20px;
        }
        @media (max-width: 960px) {
          .pbp-hero-grid {
            grid-template-columns: 1fr;
            gap: 24px;
          }
          .pbp-cards-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 640px) {
          .pbp-cards-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      {/* Top Navigation Bar */}
      <header style={{ position: 'sticky', top: 0, zIndex: 30, background: 'rgba(255,255,255,0.96)', backdropFilter: 'blur(8px)', borderBottom: '1px solid #E2E8F0' }}>
        <div style={{ maxWidth: '1140px', margin: '0 auto', padding: '0 24px', height: '64px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: 0 }}>
            <Link to="/" style={{ fontSize: '20px', fontWeight: 900, letterSpacing: '-0.03em', color: '#0F172A', textDecoration: 'none', flexShrink: 0 }}>
              athnexlive
            </Link>
            <span style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.06em', color: '#0F766E', textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {(bookingConfig.pageTitle || school.name).toUpperCase()} / {schoolLocation.toUpperCase()}
            </span>
          </div>

          <nav style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
            <button
              type="button"
              onClick={() => scrollToSection('experiences')}
              style={{ background: 'none', border: 'none', padding: 0, fontSize: '13.5px', fontWeight: 600, color: '#334155', cursor: 'pointer' }}
            >
              Experiences
            </button>
            {mealServices.length > 0 && (
              <button
                type="button"
                onClick={() => scrollToSection('meals')}
                style={{ background: 'none', border: 'none', padding: 0, fontSize: '13.5px', fontWeight: 600, color: '#334155', cursor: 'pointer' }}
              >
                Meals
              </button>
            )}
            {stayServices.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (activeFilter !== 'All services') {
                    setActiveFilter('All services');
                    setTimeout(() => scrollToSection('stay'), 50);
                  } else {
                    scrollToSection('stay');
                  }
                }}
                style={{ background: 'none', border: 'none', padding: 0, fontSize: '13.5px', fontWeight: 600, color: '#334155', cursor: 'pointer' }}
              >
                Stay
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ flex: 1, maxWidth: '1140px', width: '100%', margin: '0 auto', padding: '32px 24px 48px', display: 'flex', flexDirection: 'column', gap: '32px' }}>
        {/* Hero Banner */}
        <section
          className="pbp-hero-grid"
          style={{
            background: '#F6F3EC',
            border: '1px solid #EAE4D9',
            borderRadius: '18px',
            padding: '40px 44px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '16px' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#0F766E' }}>
              {(bookingConfig.pageTitle || school.name).toUpperCase()} · {schoolLocation.toUpperCase()}
            </div>

            <h1
              style={{
                margin: 0,
                padding: 0,
                fontSize: 'clamp(32px, 4.2vw, 48px)',
                fontWeight: 800,
                lineHeight: 1.08,
                letterSpacing: '-0.025em',
                color: '#0F172A',
                textAlign: 'left',
              }}
            >
              A little ocean.
              <br />
              A lot of possibility.
            </h1>

            <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.6, color: '#475569', maxWidth: '460px' }}>
              {bookingConfig.welcomeMessage}
            </p>

            <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F766E', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span>4.9 / 5 · Verified academy</span>
              <span style={{ color: '#94A3B8' }}>·</span>
              <span>All levels welcome</span>
            </div>

            <button
              type="button"
              onClick={() => scrollToSection('experiences')}
              style={{
                marginTop: '4px',
                padding: '12px 24px',
                borderRadius: '10px',
                border: 'none',
                background: '#0F766E',
                color: '#FFFFFF',
                fontSize: '14px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 12px rgba(15, 118, 110, 0.25)',
              }}
            >
              Explore &amp; book <span>↓</span>
            </button>
          </div>

          <div style={{ borderRadius: '14px', overflow: 'hidden', boxShadow: '0 10px 28px rgba(15, 23, 42, 0.12)', aspectRatio: '16 / 10', background: '#CBD5E1' }}>
            <img
              src={heroImage}
              alt={bookingConfig.pageTitle || school.name}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          </div>
        </section>

        {/* Sub-line + Category Filter Pills */}
        <section id="experiences" style={{ display: 'flex', flexDirection: 'column', gap: '16px', scrollMarginTop: '84px' }}>
          <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F766E' }}>
            Small groups. Experienced coaches. All prices in INR (₹).
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            {['All services', 'Session', 'Rental', 'Meals', 'Add-ons', 'Stay'].map((tab) => {
              const active = activeFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveFilter(tab)}
                  style={{
                    padding: '10px 22px',
                    borderRadius: '10px',
                    fontSize: '13.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: active ? '1px solid #0F766E' : '1px solid #E2E8F0',
                    background: active ? '#0F766E' : '#FFFFFF',
                    color: active ? '#FFFFFF' : '#0F172A',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </section>

        {/* Category-Separated Service Sections */}
        {(() => {
          const renderServiceCard = (svc, idx) => {
            const svcType = normalizeServiceType(svc);
            const categoryLabel = (svc.category || svcType).toUpperCase();
            const durationLabel = (svc.duration || svc.durationOrTime || svc.serving_window || svc.time_slot || (svcType === 'Stay' ? 'NIGHTLY' : 'FLEXIBLE')).toUpperCase();
            const priceNum = parsePriceNumber(svc.price);
            const chargePer = svc.charge_per || svc.unit || (svcType === 'Rental' ? 'item' : svcType === 'Stay' ? 'night' : 'person');
            const ctaLabel =
              svcType === 'Rental'
                ? 'Reserve equipment →'
                : svcType === 'Meals'
                ? 'Choose date & quantity →'
                : svcType === 'Stay'
                ? 'Book a room →'
                : svcType === 'Add-ons'
                ? 'Select add-on →'
                : 'Choose a session →';

            return (
              <div
                key={svc.id || `${getServiceName(svc)}-${idx}`}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: '16px',
                  padding: '24px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '20px',
                  boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '10.5px', fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: svcType === 'Stay' ? '#BE185D' : '#0F766E' }}>
                      {svcType === 'Stay'
                        ? `STAY · ${(svc.availability || durationLabel).toUpperCase()}`
                        : `${svcType.toUpperCase()} · ${categoryLabel} / ${durationLabel}`}
                    </div>
                    <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A', lineHeight: 1.25 }}>
                      {getServiceName(svc)}
                    </h3>
                    <p style={{ margin: 0, fontSize: '13.5px', color: '#64748B', lineHeight: 1.55 }}>
                      {svc.description || 'Guided coastal experience with certified instructors and quality gear.'}
                    </p>
                  </div>
                  {svc.coverUrl && (
                    <img
                      src={svc.coverUrl}
                      alt={getServiceName(svc)}
                      style={{ width: '104px', height: '104px', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: '12px', border: '1px solid #E2E8F0', flexShrink: 0 }}
                    />
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                    {priceNum > 0 ? `₹${priceNum}` : 'Price on request'}{' '}
                    {priceNum > 0 && (
                      <span style={{ fontSize: '14px', fontWeight: 600, color: '#64748B' }}>/ {chargePer}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openBookingModal(svc)}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      borderRadius: '10px',
                      border: 'none',
                      background: '#0F766E',
                      color: '#FFFFFF',
                      fontSize: '13.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {ctaLabel}
                  </button>
                </div>
              </div>
            );
          };

          if (activeFilter !== 'All services') {
            return (
              <section style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                <h2 style={{ margin: 0, fontSize: '26px', fontWeight: 800, letterSpacing: '-0.02em', color: '#0F172A' }}>
                  {activeFilter}
                </h2>
                {experienceServices.length === 0 ? (
                  <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '36px', textAlign: 'center', color: '#64748B', fontSize: '14px', fontWeight: 600 }}>
                    No {activeFilter.toLowerCase()} published yet.
                  </div>
                ) : (
                  <div className="pbp-cards-grid">
                    {experienceServices.map((svc, idx) => renderServiceCard(svc, idx))}
                  </div>
                )}
              </section>
            );
          }

          return (
            <>
              {sessionServices.length > 0 && (
                <section style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  <h2 style={{ margin: 0, fontSize: '26px', fontWeight: 800, letterSpacing: '-0.02em', color: '#0F172A' }}>
                    Sessions
                  </h2>
                  <div className="pbp-cards-grid">
                    {sessionServices.map((svc, idx) => renderServiceCard(svc, idx))}
                  </div>
                </section>
              )}
              {rentalServices.length > 0 && (
                <section style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  <h2 style={{ margin: 0, fontSize: '26px', fontWeight: 800, letterSpacing: '-0.02em', color: '#0F172A' }}>
                    Rentals
                  </h2>
                  <div className="pbp-cards-grid">
                    {rentalServices.map((svc, idx) => renderServiceCard(svc, idx))}
                  </div>
                </section>
              )}
              {addonServices.length > 0 && (
                <section style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  <h2 style={{ margin: 0, fontSize: '26px', fontWeight: 800, letterSpacing: '-0.02em', color: '#0F172A' }}>
                    Add-ons
                  </h2>
                  <div className="pbp-cards-grid">
                    {addonServices.map((svc, idx) => renderServiceCard(svc, idx))}
                  </div>
                </section>
              )}
              {services.length === 0 && (
                <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '36px', textAlign: 'center', color: '#64748B', fontSize: '14px', fontWeight: 600 }}>
                  No services published yet.
                </div>
              )}
            </>
          );
        })()}

        {/* Meals Section */}
        {mealServices.length > 0 && activeFilter === 'All services' && (
          <section id="meals" style={{ display: 'flex', flexDirection: 'column', gap: '18px', scrollMarginTop: '84px' }}>
            <h2 style={{ margin: 0, fontSize: '26px', fontWeight: 800, letterSpacing: '-0.02em', color: '#0F172A' }}>
              Good food, between adventures.
            </h2>

            <div className="pbp-cards-grid">
              {mealServices.map((meal, idx) => {
                const priceNum = parsePriceNumber(meal.price);
                const serving = meal.serving_window || meal.duration || 'Daily serving';
                const dietary = meal.dietary_options || 'Vegetarian options available';

                return (
                  <div
                    key={meal.id || `${getServiceName(meal)}-${idx}`}
                    style={{
                      background: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '16px',
                      padding: '24px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '18px',
                      boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)',
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'flex-start' }}>
                      <span style={{ padding: '4px 10px', borderRadius: '6px', background: '#FEF3C7', color: '#92400E', fontSize: '11px', fontWeight: 700 }}>
                        Meals
                      </span>
                      <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                        {getServiceName(meal)}
                      </h3>
                      <p style={{ margin: 0, fontSize: '13px', color: '#64748B', lineHeight: 1.5 }}>
                        {serving} · {dietary}
                      </p>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      <div style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                        {priceNum > 0 ? `₹${priceNum}` : 'Included'}{' '}
                        {priceNum > 0 && (
                          <span style={{ fontSize: '14px', fontWeight: 600, color: '#64748B' }}>/ person</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openBookingModal(meal)}
                        style={{
                          width: '100%',
                          padding: '11px 16px',
                          borderRadius: '10px',
                          border: '1px solid #CBD5E1',
                          background: '#FFFFFF',
                          color: '#0F172A',
                          fontSize: '13.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Choose date &amp; quantity →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Stay Section (Separate from Experiences) */}
        {stayServices.length > 0 && activeFilter === 'All services' && (
          <section id="stay" style={{ display: 'flex', flexDirection: 'column', gap: '18px', scrollMarginTop: '84px' }}>
            <h2 style={{ margin: 0, fontSize: '26px', fontWeight: 800, letterSpacing: '-0.02em', color: '#0F172A' }}>
              Rest &amp; stay by the ocean.
            </h2>

            <div className="pbp-cards-grid">
              {stayServices.map((stay, idx) => {
                const priceNum = parsePriceNumber(stay.price);
                const availText = stay.availability || 'Rooms available';
                const roomsList = Array.isArray(stay.stayRooms) ? stay.stayRooms.filter(r => r.available !== false) : [];

                return (
                  <div
                    key={stay.id || `${getServiceName(stay)}-${idx}`}
                    style={{
                      background: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '16px',
                      padding: '24px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '18px',
                      boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)',
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'flex-start' }}>
                      {stay.coverUrl && (
                        <img
                          src={stay.coverUrl}
                          alt={getServiceName(stay)}
                          style={{ width: '100%', height: '140px', objectFit: 'cover', borderRadius: '10px', border: '1px solid #E2E8F0' }}
                        />
                      )}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ padding: '4px 10px', borderRadius: '6px', background: '#FCE7F3', color: '#BE185D', fontSize: '11px', fontWeight: 700 }}>
                          Stay
                        </span>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: '#059669' }}>
                          {availText}
                        </span>
                      </div>
                      <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                        {getServiceName(stay)}
                      </h3>
                      <p style={{ margin: 0, fontSize: '13px', color: '#64748B', lineHeight: 1.5 }}>
                        {stay.description || 'Coastal stay with comfortable rooms and ocean-side amenities.'}
                      </p>
                      {roomsList.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {roomsList.map((rm, rIdx) => (
                            <span
                              key={rm.id || rIdx}
                              style={{ fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px', background: '#FDF2F8', color: '#9D174D', border: '1px solid #FBCFE8' }}
                            >
                              {rm.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      <div style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                        {priceNum > 0 ? `₹${priceNum}` : 'Price on request'}{' '}
                        {priceNum > 0 && (
                          <span style={{ fontSize: '14px', fontWeight: 600, color: '#64748B' }}>/ {stay.unit || 'night'}</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openBookingModal(stay)}
                        style={{
                          width: '100%',
                          padding: '11px 16px',
                          borderRadius: '10px',
                          border: 'none',
                          background: '#BE185D',
                          color: '#FFFFFF',
                          fontSize: '13.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Book a room →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Footer Info Banner */}
        <section style={{ background: '#EAF5F2', border: '1px solid #CFE7E0', borderRadius: '16px', padding: '28px 32px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
            Your day, made simple.
          </h3>
          <div style={{ fontSize: '13.5px', color: '#0D4A44', lineHeight: 1.65 }}>
            <div style={{ fontWeight: 600 }}>
              Book as a guest · Instant booking reference · No customer account needed
            </div>
            <div>
              Free session cancellation up to 24 hours before. Meals and rentals have service-specific terms shown before confirmation.
            </div>
            {(school.email || school.phone) && (
              <div style={{ marginTop: '4px', fontWeight: 600 }}>
                Questions? {[school.email, school.phone].filter(Boolean).join(' · ')}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Bottom Footer */}
      <footer style={{ borderTop: '1px solid #E2E8F0', background: '#FFFFFF' }}>
        <div style={{ maxWidth: '1140px', margin: '0 auto', padding: '18px 24px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#64748B' }}>
          <span>POWERED BY ATHNEXLIVE</span>
        </div>
      </footer>

      {/* Booking Modal */}
      {selectedService && (
        <div
          onClick={() => {
            setSelectedService(null);
            setConfirmedBooking(null);
          }}
          style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: '#FFFFFF', borderRadius: '18px', maxWidth: '500px', width: '100%', maxHeight: '90vh', overflowY: 'auto', border: '1px solid #E2E8F0', boxShadow: '0 24px 48px rgba(15, 23, 42, 0.25)', padding: '28px', display: 'flex', flexDirection: 'column', gap: '18px' }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#0F766E' }}>
                  {normalizeServiceType(selectedService)} · {bookingConfig.pageTitle || school.name}
                </div>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '22px', fontWeight: 800, color: '#0F172A' }}>
                  {getServiceName(selectedService)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedService(null);
                  setConfirmedBooking(null);
                }}
                style={{ width: '32px', height: '32px', borderRadius: '8px', border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#64748B', fontWeight: 700, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {confirmedBooking ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ background: '#EAF5F2', border: '1px solid #BEE3D8', borderRadius: '12px', padding: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#0F766E' }}>
                    Booking Request Confirmed
                  </div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>
                    Reference: {confirmedBooking.ref}
                  </div>
                  <div style={{ fontSize: '13.5px', color: '#334155' }}>
                    {confirmedBooking.serviceName} · {confirmedBooking.date} · {confirmedBooking.quantity}x
                  </div>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: '#0F766E' }}>
                    Total: ₹{confirmedBooking.total}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  {cleanPhone && (
                    <a
                      href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                        `Hi ${school.name}, I just submitted a booking (${confirmedBooking.ref}) for ${confirmedBooking.serviceName} on ${confirmedBooking.date} (${confirmedBooking.quantity}x, ₹${confirmedBooking.total}). Name: ${confirmedBooking.guestName}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ flex: 1, textAlign: 'center', padding: '12px 16px', borderRadius: '10px', background: '#0F766E', color: '#FFFFFF', textDecoration: 'none', fontSize: '13.5px', fontWeight: 700 }}
                    >
                      Send via WhatsApp ↗
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedService(null);
                      setConfirmedBooking(null);
                    }}
                    style={{ flex: 1, padding: '12px 16px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#334155', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmBooking} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {selectedService.description && (
                  <p style={{ margin: 0, fontSize: '13.5px', color: '#475569', background: '#F8FAFC', borderRadius: '10px', padding: '12px 14px', border: '1px solid #E2E8F0', lineHeight: 1.5 }}>
                    {selectedService.description}
                  </p>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>Preferred date</label>
                    <input
                      type="date"
                      required
                      value={bookingForm.date}
                      onChange={(e) => setBookingForm({ ...bookingForm, date: e.target.value })}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>Quantity / Guests</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      required
                      value={bookingForm.quantity}
                      onChange={(e) => setBookingForm({ ...bookingForm, quantity: Number(e.target.value) || 1 })}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>Full name *</label>
                  <input
                    type="text"
                    required
                    placeholder="Your name"
                    value={bookingForm.guestName}
                    onChange={(e) => setBookingForm({ ...bookingForm, guestName: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>Email *</label>
                    <input
                      type="email"
                      required
                      placeholder="you@example.com"
                      value={bookingForm.guestEmail}
                      onChange={(e) => setBookingForm({ ...bookingForm, guestEmail: e.target.value })}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>WhatsApp / Phone *</label>
                    <input
                      type="tel"
                      required
                      placeholder="+91 98765 43210"
                      value={bookingForm.guestPhone}
                      onChange={(e) => setBookingForm({ ...bookingForm, guestPhone: e.target.value })}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                    Notes (experience level, dietary preference, etc.)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Optional notes for the team..."
                    value={bookingForm.notes}
                    onChange={(e) => setBookingForm({ ...bookingForm, notes: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', boxSizing: 'border-box', fontFamily: 'inherit' }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '12px', borderTop: '1px solid #E2E8F0' }}>
                  <div>
                    <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#64748B' }}>Estimated total</div>
                    <div style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                      ₹{parsePriceNumber(selectedService.price) * (Number(bookingForm.quantity) || 1)}
                    </div>
                  </div>
                  <button
                    type="submit"
                    style={{ padding: '12px 22px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Confirm booking →
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Manage Booking Modal */}
      {showManageModal && (
        <div
          onClick={() => setShowManageModal(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: '#FFFFFF', borderRadius: '18px', maxWidth: '420px', width: '100%', border: '1px solid #E2E8F0', boxShadow: '0 24px 48px rgba(15, 23, 42, 0.25)', padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>Manage booking</h3>
              <button
                type="button"
                onClick={() => setShowManageModal(false)}
                style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#64748B', fontWeight: 700, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '13.5px', color: '#475569', lineHeight: 1.5 }}>
              Enter your booking reference (e.g. <code>ATH-XXXXX</code>) to view your reservation details.
            </p>
            <form onSubmit={handleLookupBooking} style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                placeholder="ATH-..."
                value={lookupRef}
                onChange={(e) => setLookupRef(e.target.value)}
                style={{ flex: 1, padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px' }}
              />
              <button
                type="submit"
                style={{ padding: '10px 18px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
              >
                Find
              </button>
            </form>

            {lookupResult === 'not_found' && (
              <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#92400E', background: '#FEF3C7', padding: '12px', borderRadius: '10px' }}>
                No booking found for that reference on this device. Contact {school.email || school.phone || 'the academy'} for help.
              </div>
            )}

            {lookupResult && lookupResult !== 'not_found' && (
              <div style={{ background: '#EAF5F2', border: '1px solid #BEE3D8', borderRadius: '12px', padding: '14px', fontSize: '13.5px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ fontWeight: 800, color: '#0F172A' }}>{lookupResult.ref} · {lookupResult.serviceName}</div>
                <div style={{ color: '#334155' }}>Date: {lookupResult.date} · Qty: {lookupResult.quantity}</div>
                <div style={{ fontWeight: 700, color: '#0F766E' }}>Total: ₹{lookupResult.total}</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
