import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';

const API = import.meta.env.VITE_API_URL || '';

const slugify = (str = '') =>
  String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export default function PublicManageBooking() {
  const { schoolSlug, bookingRef } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [school, setSchool] = useState(null);
  const [schoolSlots, setSchoolSlots] = useState([]);
  const [bookingConfig, setBookingConfig] = useState({ pageTitle: '' });

  const [allBookings, setAllBookings] = useState([]);
  const [activeBooking, setActiveBooking] = useState(null);
  const [lookupInput, setLookupInput] = useState(bookingRef || '');
  const [lookupError, setLookupError] = useState('');

  const [selectedItemIdx, setSelectedItemIdx] = useState(0);
  const [panelMode, setPanelMode] = useState('reschedule'); // 'reschedule' | 'cancel'
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('');
  const [actionBanner, setActionBanner] = useState('');

  useEffect(() => {
    if (!bookingRef) {
      navigate(`/book/${schoolSlug}`, { replace: true });
      return;
    }
    let active = true;
    const loadManageData = async () => {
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
          setBookingConfig({ pageTitle: savedCfg?.pageTitle || matched.name });
        } catch {
          setBookingConfig({ pageTitle: matched.name });
        }

        // Load school's real configured slots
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
          // ignore
        }

        // Load saved bookings for this school from DB + localStorage
        try {
          const saved = JSON.parse(localStorage.getItem(`athnex_public_bookings_${matched.name}`) || '[]');
          const list = Array.isArray(saved) ? saved : [];
          setAllBookings(list);

          let found = null;
          if (bookingRef) {
            try {
              const dbRes = await fetch(`${API}/api/public/bookings/${encodeURIComponent(bookingRef)}`);
              if (dbRes.ok) {
                const dbJson = await dbRes.json();
                const b = dbJson?.booking;
                if (b && active) {
                  found = {
                    ref: b.booking_ref || b.ref,
                    schoolName: b.school_name || matched.name,
                    serviceName: b.serviceName || b.service_name || 'Session',
                    serviceType: b.serviceType || b.service_type || 'Session',
                    date: b.date || b.date_str || '',
                    dateLabel: b.date || b.date_str || '',
                    timeSlot: b.time || b.time_str || '',
                    quantity: b.people || 1,
                    participants: Array.isArray(b.participants) ? b.participants : [],
                    extras: [],
                    total: Number(b.amount || 0),
                    guestName: b.customerName || 'Guest',
                    guestEmail: b.customerEmail || '',
                    guestPhone: b.customerPhone || '',
                    emergencyContact: b.emergencyContact || '',
                    paymentMethod: b.paymentMethod || 'Razorpay',
                    primaryCancelled: b.status === 'cancelled',
                    refundAmount: Number(b.refundAmount || 0),
                    refundStatus: b.refundStatus || '',
                    activity: Array.isArray(b.activity)
                      ? b.activity.map((a) => (typeof a === 'string' ? a : `${a.at ? a.at.slice(0, 16).replace('T', ' ') : ''}  ${a.text || ''}`))
                      : [],
                  };
                }
              }
            } catch {
              // fallback to localStorage
            }

            if (!found) {
              found = list.find((b) => String(b.ref || '').toLowerCase() === String(bookingRef).toLowerCase()) || null;
            }
            if (found) {
              setActiveBooking(found);
              setNewDate(found.date || '');
              setNewTime(found.timeSlot || '');
            } else {
              setLookupError(`No booking found for reference ${bookingRef}.`);
            }
          } else if (list.length === 1) {
            setActiveBooking(list[0]);
            setNewDate(list[0].date || '');
            setNewTime(list[0].timeSlot || '');
          }
        } catch {
          setAllBookings([]);
        }
      } catch {
        if (active) setSchool(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadManageData();
    return () => {
      active = false;
    };
  }, [schoolSlug, bookingRef]);

  const itineraryItems = useMemo(() => {
    if (!activeBooking) return [];
    const primaryTotal =
      Number(activeBooking.total || 0) -
      (Array.isArray(activeBooking.extras) ? activeBooking.extras.reduce((s, e) => s + Number(e.total || 0), 0) : 0);

    const items = [
      {
        id: 'primary',
        type: activeBooking.serviceType || 'Session',
        name: activeBooking.serviceName || 'Session',
        date: activeBooking.date,
        dateLabel: activeBooking.dateLabel || activeBooking.date,
        timeLabel: activeBooking.timeSlot || 'Scheduled',
        details: [activeBooking.primaryCoach ? `Coach ${activeBooking.primaryCoach}` : '', `${activeBooking.quantity || 1} participants`]
          .filter(Boolean)
          .join(' · '),
        total: Math.max(0, primaryTotal),
        cancelled: Boolean(activeBooking.primaryCancelled),
      },
    ];

    if (Array.isArray(activeBooking.extras)) {
      activeBooking.extras.forEach((ex, idx) => {
        items.push({
          id: `extra-${idx}`,
          extraIndex: idx,
          type: ex.type || 'Add-ons',
          name: ex.name,
          date: ex.date || activeBooking.date,
          dateLabel: ex.dateLabel || activeBooking.dateLabel || activeBooking.date,
          timeLabel: ex.timeLabel || 'Flexible',
          details: `${activeBooking.quantity || 1} participants`,
          total: Number(ex.total || 0),
          cancelled: Boolean(ex.cancelled),
        });
      });
    }
    return items;
  }, [activeBooking]);

  const selectedItem = itineraryItems[selectedItemIdx] || itineraryItems[0] || null;

  useEffect(() => {
    if (selectedItem) {
      setNewDate(selectedItem.date || activeBooking?.date || '');
      setNewTime(selectedItem.timeLabel || '');
    }
  }, [selectedItemIdx, activeBooking?.ref]);

  const persistUpdatedBooking = (updated) => {
    if (!school) return;
    setActiveBooking(updated);
    const nextList = allBookings.map((b) => (b.ref === updated.ref ? updated : b));
    setAllBookings(nextList);
    try {
      localStorage.setItem(`athnex_public_bookings_${school.name}`, JSON.stringify(nextList));
    } catch {
      // ignore
    }
    if (updated?.ref) {
      fetch(`${API}/api/school/bookings/${encodeURIComponent(updated.ref)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: updated.date,
          time: updated.timeSlot,
          status: updated.primaryCancelled ? 'cancelled' : 'confirmed',
          refundAmount: updated.refundAmount || 0,
          refundStatus: updated.refundStatus || '',
          activity: updated.activity || [],
        }),
      }).catch(() => {});
    }
  };

  const handleConfirmReschedule = (e) => {
    e.preventDefault();
    if (!activeBooking || !selectedItem) return;

    const formattedNewDate = newDate
      ? new Date(`${newDate}T00:00:00`).toLocaleDateString('en-GB', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : selectedItem.dateLabel;

    let updated = { ...activeBooking };
    if (selectedItem.id === 'primary') {
      updated = {
        ...updated,
        date: newDate || updated.date,
        dateLabel: formattedNewDate,
        timeSlot: newTime || updated.timeSlot,
      };
    } else if (Array.isArray(updated.extras)) {
      const nextExtras = updated.extras.map((ex, i) =>
        i === selectedItem.extraIndex
          ? { ...ex, date: newDate || ex.date, dateLabel: formattedNewDate, timeLabel: newTime || ex.timeLabel }
          : ex
      );
      updated = { ...updated, extras: nextExtras };
    }

    persistUpdatedBooking(updated);
    setActionBanner(`Updated ${selectedItem.name} to ${formattedNewDate}${newTime ? ` (${newTime})` : ''}.`);
  };

  const handleConfirmCancel = () => {
    if (!activeBooking || !selectedItem) return;
    let updated = { ...activeBooking };
    if (selectedItem.id === 'primary') {
      updated = { ...updated, primaryCancelled: true };
    } else if (Array.isArray(updated.extras)) {
      const nextExtras = updated.extras.map((ex, i) =>
        i === selectedItem.extraIndex ? { ...ex, cancelled: true } : ex
      );
      updated = { ...updated, extras: nextExtras };
    }
    persistUpdatedBooking(updated);
    setPanelMode('reschedule');
    setActionBanner(`Cancelled ${selectedItem.name}. Refund of ₹${selectedItem.total.toFixed(2)} will be returned to your original payment method.`);
  };

  const handleFindBooking = (e) => {
    e.preventDefault();
    setLookupError('');
    const clean = lookupInput.trim().toLowerCase();
    if (!clean) return;
    const found = allBookings.find((b) => String(b.ref || '').toLowerCase() === clean);
    if (found) {
      setActiveBooking(found);
      setActionBanner('');
      navigate(`/book/${schoolSlug}/manage/${found.ref}`, { replace: true });
    } else {
      setLookupError(`No booking found for "${lookupInput.trim()}" on this device.`);
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div style={{ fontSize: '14px', fontWeight: 700, color: '#475569' }}>Loading booking management...</div>
      </div>
    );
  }

  if (!school) {
    return (
      <div style={{ minHeight: '100vh', background: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div style={{ maxWidth: '420px', width: '100%', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '18px', padding: '32px', textAlign: 'center' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.08em', color: '#0F766E', marginBottom: '8px' }}>ATHNEXLIVE</div>
          <h2 style={{ margin: '0 0 8px 0', fontSize: '22px', fontWeight: 800, color: '#0F172A' }}>Academy not found</h2>
          <Link to="/" style={{ display: 'inline-block', marginTop: '12px', padding: '11px 22px', borderRadius: '10px', background: '#0F766E', color: '#FFFFFF', textDecoration: 'none', fontSize: '14px', fontWeight: 700 }}>
            Back to AthnexLive
          </Link>
        </div>
      </div>
    );
  }

  const schoolLocation = [school.city, school.country].filter(Boolean).join(', ');
  const availableTimeOptions = schoolSlots.map((s) => `${s.time || s.startTime || ''}${s.duration ? ` (${s.duration}m)` : ''}`).filter(Boolean);

  return (
    <div style={{ minHeight: '100vh', background: '#FFFFFF', color: '#0F172A', display: 'flex', flexDirection: 'column', fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}>
      <style>{`
        .pmb-layout-grid {
          display: grid;
          grid-template-columns: 1.45fr 0.95fr;
          gap: 24px;
          align-items: start;
        }
        @media (max-width: 960px) {
          .pmb-layout-grid {
            grid-template-columns: 1fr;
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
              {(bookingConfig.pageTitle || school.name).toUpperCase()}{schoolLocation ? ` / ${schoolLocation.toUpperCase()}` : ''}
            </span>
          </div>

          <nav style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
            <Link to={`/book/${schoolSlug}`} style={{ fontSize: '13.5px', fontWeight: 600, color: '#334155', textDecoration: 'none' }}>
              Experiences
            </Link>
            <Link to={`/book/${schoolSlug}#meals`} style={{ fontSize: '13.5px', fontWeight: 600, color: '#334155', textDecoration: 'none' }}>
              Meals
            </Link>
          </nav>
        </div>
      </header>

      <main style={{ flex: 1, maxWidth: '1140px', width: '100%', margin: '0 auto', padding: '32px 24px 48px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {!activeBooking ? (
          <section style={{ maxWidth: '520px', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '28px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#0F766E' }}>
              MANAGE BOOKING
            </div>
            <h1 style={{ margin: 0, padding: 0, fontSize: '28px', fontWeight: 800, color: '#0F172A', textAlign: 'left', lineHeight: 1.15 }}>
              Find your booking.
            </h1>
            <p style={{ margin: 0, fontSize: '13.5px', color: '#64748B', lineHeight: 1.55 }}>
              Enter your booking reference (e.g. <code>ATH-XXXXX</code>) to reschedule or cancel an item.
            </p>
            <form onSubmit={handleFindBooking} style={{ display: 'flex', gap: '10px' }}>
              <input
                type="text"
                required
                placeholder="ATH-XXXXX"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                style={{ flex: 1, padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px' }}
              />
              <button
                type="submit"
                style={{ padding: '11px 20px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
              >
                Open →
              </button>
            </form>
            {lookupError && (
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#92400E', background: '#FEF3C7', padding: '12px', borderRadius: '10px' }}>
                {lookupError}
              </div>
            )}
            {allBookings.length > 0 && (
              <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>Recent bookings on this device</div>
                {allBookings.slice(0, 4).map((b) => (
                  <button
                    key={b.ref}
                    type="button"
                    onClick={() => {
                      setActiveBooking(b);
                      setLookupError('');
                      navigate(`/book/${schoolSlug}/manage/${b.ref}`, { replace: true });
                    }}
                    style={{ textAlign: 'left', padding: '10px 14px', borderRadius: '10px', border: '1px solid #E2E8F0', background: '#F8FAFC', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13.5px' }}
                  >
                    <span><strong>{b.ref}</strong> · {b.serviceName}</span>
                    <span style={{ color: '#0F766E', fontWeight: 700 }}>Open →</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
            {/* Header */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#0F766E' }}>
                YOUR BOOKING / {activeBooking.ref}
              </div>
              <h1 style={{ margin: 0, padding: 0, fontSize: 'clamp(28px, 3.6vw, 40px)', fontWeight: 800, lineHeight: 1.12, letterSpacing: '-0.025em', color: '#0F172A', textAlign: 'left' }}>
                Your plans, with a little flexibility.
              </h1>
              <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#0F766E' }}>
                Secure access for {activeBooking.guestName} · Confirmed · ₹{Number(activeBooking.total || 0).toFixed(2)} paid
              </div>
            </div>

            {actionBanner && (
              <div style={{ background: '#EAF5F2', border: '1px solid #99F6E4', borderRadius: '12px', padding: '14px 18px', fontSize: '13.5px', fontWeight: 700, color: '#0F766E' }}>
                ✓ {actionBanner}
              </div>
            )}

            {/* Two-Column Self-Service Layout */}
            <div className="pmb-layout-grid">
              {/* Left Column */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* Card 1: Your current itinerary */}
                <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)' }}>
                  <div>
                    <h2 style={{ margin: '0 0 4px 0', fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                      Your current itinerary
                    </h2>
                    <div style={{ fontSize: '13px', color: '#64748B' }}>
                      {activeBooking.dateLabel} · {activeBooking.quantity} {activeBooking.quantity === 1 ? 'person' : 'people'}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {itineraryItems.map((item, idx) => {
                      const isSelected = idx === selectedItemIdx;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSelectedItemIdx(idx);
                            setPanelMode('reschedule');
                          }}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '18px 20px',
                            borderRadius: '12px',
                            border: isSelected ? '1.5px solid #99F6E4' : '1px solid #EAE4D9',
                            background: isSelected ? '#EAF5F2' : '#F6F3EC',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '5px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>
                              <span style={{ color: isSelected ? '#0F766E' : '#64748B', fontSize: '15px' }}>
                                {isSelected ? '●' : '○'}
                              </span>
                              <span>
                                {item.type} · {item.name} · ₹{item.total.toFixed(2)}
                              </span>
                            </div>
                            {item.cancelled && (
                              <span style={{ fontSize: '11px', fontWeight: 800, padding: '3px 8px', borderRadius: '6px', background: '#FEE2E2', color: '#B91C1C' }}>
                                Cancelled
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '12.5px', color: '#64748B', paddingLeft: '24px' }}>
                            {item.timeLabel} · {item.dateLabel} · {item.details}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Card 2: Before you make a change */}
                <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '14px', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)' }}>
                  <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                    Before you make a change
                  </h2>
                  <div style={{ fontSize: '13px', color: '#64748B', lineHeight: 1.65 }}>
                    {itineraryItems.map((item) => (
                      <div key={item.id}>
                        {item.name}: free changes or cancellation up to 24 hours before start time.
                      </div>
                    ))}
                  </div>
                  <div style={{ fontSize: '13px', color: '#64748B', lineHeight: 1.55 }}>
                    After these cutoffs, contact the school. Availability and any price difference are checked before you confirm a change.
                  </div>
                  {selectedItem && !selectedItem.cancelled && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setPanelMode((m) => (m === 'cancel' ? 'reschedule' : 'cancel'))}
                        style={{ padding: '11px 20px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        {panelMode === 'cancel' ? `Reschedule ${selectedItem.name} instead` : 'Cancel selected item instead'}
                      </button>
                    </div>
                  )}
                  <div style={{ fontSize: '12px', color: '#64748B', lineHeight: 1.5 }}>
                    A cancellation review shows the eligible refund before you confirm. Refunds go to {activeBooking.paymentMethod || 'your original payment method'}{activeBooking.cardLast4 ? ` ending ${activeBooking.cardLast4}` : ''}; status appears on this page.
                  </div>
                </section>
              </div>

              {/* Right Column: Reschedule or Cancel Selected Item */}
              {selectedItem && (
                <aside style={{ position: 'sticky', top: '84px', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)' }}>
                  {panelMode === 'cancel' ? (
                    <>
                      <div>
                        <h2 style={{ margin: '0 0 4px 0', fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                          Cancel {selectedItem.name}
                        </h2>
                        <div style={{ fontSize: '10.5px', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#B91C1C' }}>
                          REVIEW CANCELLATION · NOT YET CONFIRMED
                        </div>
                      </div>
                      <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', padding: '14px', fontSize: '13.5px', color: '#7F1D1D', lineHeight: 1.5 }}>
                        Eligible refund for <strong>{selectedItem.name}</strong>: <strong>₹{selectedItem.total.toFixed(2)}</strong>
                      </div>
                      <button
                        type="button"
                        onClick={handleConfirmCancel}
                        style={{ width: '100%', padding: '13px 18px', borderRadius: '10px', border: 'none', background: '#B91C1C', color: '#FFFFFF', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Confirm cancellation →
                      </button>
                      <button
                        type="button"
                        onClick={() => setPanelMode('reschedule')}
                        style={{ width: '100%', padding: '12px 18px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Keep my original booking
                      </button>
                    </>
                  ) : (
                    <form onSubmit={handleConfirmReschedule} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      <div>
                        <h2 style={{ margin: '0 0 4px 0', fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                          Reschedule {selectedItem.name}
                        </h2>
                        <div style={{ fontSize: '10.5px', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#0F766E' }}>
                          REVIEW A CHANGE · NOT YET CONFIRMED
                        </div>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '5px' }}>
                          Current {selectedItem.type.toLowerCase()}
                        </label>
                        <div style={{ padding: '11px 14px', borderRadius: '10px', border: '1px solid #E2E8F0', background: '#F8FAFC', fontSize: '13.5px', color: '#334155' }}>
                          {selectedItem.dateLabel} · {selectedItem.timeLabel}
                        </div>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '5px' }}>
                          New date
                        </label>
                        <input
                          type="date"
                          required
                          value={newDate}
                          onChange={(e) => setNewDate(e.target.value)}
                          style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', boxSizing: 'border-box' }}
                        />
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '5px' }}>
                          New time
                        </label>
                        {availableTimeOptions.length > 0 ? (
                          <select
                            value={newTime}
                            onChange={(e) => setNewTime(e.target.value)}
                            style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', background: '#FFFFFF', boxSizing: 'border-box' }}
                          >
                            {availableTimeOptions.map((opt) => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            placeholder="Preferred time"
                            value={newTime}
                            onChange={(e) => setNewTime(e.target.value)}
                            style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', boxSizing: 'border-box' }}
                          />
                        )}
                      </div>

                      <div style={{ fontSize: '13px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '4px', paddingTop: '4px' }}>
                        <div style={{ color: '#64748B' }}>{activeBooking.quantity} participants · Same coach &amp; equipment</div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Price difference</span>
                          <strong>₹0.00</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Change fee</span>
                          <strong>₹0.00</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <strong>New booking total</strong>
                          <strong>₹{Number(activeBooking.total || 0).toFixed(2)}</strong>
                        </div>
                      </div>

                      <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F766E', lineHeight: 1.45 }}>
                        Only the selected {selectedItem.name} will move.
                      </div>

                      <button
                        type="submit"
                        disabled={selectedItem.cancelled}
                        style={{
                          width: '100%',
                          padding: '13px 18px',
                          borderRadius: '10px',
                          border: 'none',
                          background: selectedItem.cancelled ? '#CBD5E1' : '#0F766E',
                          color: '#FFFFFF',
                          fontSize: '14px',
                          fontWeight: 700,
                          cursor: selectedItem.cancelled ? 'not-allowed' : 'pointer',
                        }}
                      >
                        Confirm {selectedItem.type.toLowerCase()} change →
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate(`/book/${schoolSlug}`)}
                        style={{ width: '100%', padding: '12px 18px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Keep my original booking
                      </button>

                      <div style={{ fontSize: '11.5px', color: '#64748B', lineHeight: 1.5 }}>
                        After confirmation, your updated itinerary is emailed to you and the school is notified.
                      </div>
                    </form>
                  )}
                </aside>
              )}
            </div>
          </>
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