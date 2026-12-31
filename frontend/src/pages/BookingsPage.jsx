import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { formatBookingDateIST, formatBookingTimeIST, parseBookingAdvanceInfo } from '../utils/bookingFormat';
import { getCurrencySymbol, convertFromInr, useInrRates } from '../utils/currencies';

const API = import.meta.env.VITE_API_URL || '';

const slugify = (str = '') =>
  String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const getActiveSchoolName = () => {
  try {
    const activeSch = JSON.parse(sessionStorage.getItem('activeSchool') || 'null');
    if (activeSch?.name) return activeSch.name;
    const user = JSON.parse(sessionStorage.getItem('user') || localStorage.getItem('user') || 'null');
    return user?.school_name || user?.school || '';
  } catch {
    return '';
  }
};

export default function BookingsPage() {
  const { bookingRef } = useParams();
  const navigate = useNavigate();

  const [schoolName, setSchoolName] = useState(() => getActiveSchoolName());
  const [workspaceCurrency, setWorkspaceCurrency] = useState(() => {
    try {
      return localStorage.getItem(`athnex_workspace_currency_${getActiveSchoolName()}`) || 'INR';
    } catch {
      return 'INR';
    }
  });
  const fxRates = useInrRates();
  const sym = getCurrencySymbol(workspaceCurrency);
  const toCurr = (inrAmt) => convertFromInr(Number(inrAmt || 0), workspaceCurrency, fxRates);

  useEffect(() => {
    if (!schoolName) return;
    try {
      const savedCurr = localStorage.getItem(`athnex_workspace_currency_${schoolName}`);
      if (savedCurr) setWorkspaceCurrency(savedCurr);
    } catch {}
    let sid = null;
    try {
      const activeSch = JSON.parse(sessionStorage.getItem('activeSchool') || 'null');
      sid = activeSch?.id || null;
      if (!sid) {
        const u = JSON.parse(sessionStorage.getItem('user') || localStorage.getItem('user') || 'null');
        sid = u?.school_id || null;
      }
    } catch {}
    const qp = new URLSearchParams();
    if (sid) qp.set('school_id', String(sid));
    if (schoolName) qp.set('school_name', schoolName);
    fetch(`${API}/api/school/payment-config?${qp.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.currency) {
          setWorkspaceCurrency(data.currency);
          try {
            localStorage.setItem(`athnex_workspace_currency_${schoolName}`, data.currency);
          } catch {}
        }
      })
      .catch(() => {});
  }, [schoolName]);
  const [schoolSlots, setSchoolSlots] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [toastMsg, setToastMsg] = useState('');

  // Manage panel state in detail view
  const [manageMode, setManageMode] = useState(null); // null | 'reschedule' | 'cancel'
  const [selectedItemId, setSelectedItemId] = useState('primary');
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');

  useEffect(() => {
    const sch = getActiveSchoolName();
    setSchoolName(sch);

    if (!sch) {
      setLoading(false);
      return;
    }
    setLoading(true);
    let localSaved = [];
    try {
      const saved = JSON.parse(localStorage.getItem(`athnex_public_bookings_${sch}`) || '[]');
      localSaved = Array.isArray(saved) ? saved : [];
      setBookings(localSaved);
    } catch {
      setBookings([]);
    }

    fetch(`${API}/api/school/bookings?school_name=${encodeURIComponent(sch)}&include_proof=false`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !Array.isArray(data.bookings)) return;
        const dbRows = data.bookings
          .filter((b) => b.payment_status !== 'rejected')
          .map((b) => ({
            ref: b.booking_ref || b.ref,
            schoolName: b.school_name || sch,
            serviceName: b.serviceName || b.service_name || 'Session',
            serviceType: b.serviceType || b.service_type || 'Session',
            date: b.date || b.date_str || '',
            dateLabel: b.date || b.date_str || '',
            timeSlot: b.time || b.time_str || '',
            quantity: b.people || 1,
            studentId: b.student_id || null,
            participants: Array.isArray(b.participants) ? b.participants : [],
            extras: [],
            total: Number(b.amount || 0),
            guestName: b.customerName || 'Guest',
            guestEmail: b.customerEmail || '',
            guestPhone: b.customerPhone || '',
            emergencyContact: b.emergencyContact || '',
            paymentMethod: b.paymentMethod || 'Razorpay',
            primaryCheckedIn: Boolean(b.checkedIn),
            primaryCancelled: b.status === 'cancelled',
            refundAmount: Number(b.refundAmount || 0),
            refundStatus: b.refundStatus || '',
            notes: b.notes || '',
            activity: Array.isArray(b.activity)
              ? b.activity.map((a) => (typeof a === 'string' ? a : `${a.at ? a.at.slice(0, 16).replace('T', ' ') : ''}  ${a.text || ''}`))
              : [],
            createdAt: b.createdAt,
          }));
        const dbRefs = new Set(dbRows.map((x) => x.ref));
        setBookings([...dbRows, ...localSaved.filter((x) => !dbRefs.has(x.ref))]);
      })
      .catch(() => {})
      .finally(() => setLoading(false));

    fetch(`${API}/api/session-slots?school_name=${encodeURIComponent(sch)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.slots)) {
          setSchoolSlots(data.slots.filter((s) => s.active !== false));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [bookingRef]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const persistBookings = (nextList) => {
    setBookings(nextList);
    if (!schoolName) return;
    try {
      localStorage.setItem(`athnex_public_bookings_${schoolName}`, JSON.stringify(nextList));
    } catch {
      // ignore
    }
    if (bookingRef) {
      const updated = nextList.find((b) => String(b.ref || '').toLowerCase() === String(bookingRef).toLowerCase());
      if (updated) {
        fetch(`${API}/api/school/bookings/${encodeURIComponent(updated.ref)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            date: updated.date,
            time: updated.timeSlot,
            checked_in: Boolean(updated.primaryCheckedIn),
            status: updated.primaryCancelled ? 'cancelled' : 'confirmed',
            refundAmount: updated.refundAmount || 0,
            refundStatus: updated.refundStatus || '',
            activity: updated.activity || [],
          }),
        }).catch(() => {});
      }
    }
  };

  const activeBooking = useMemo(() => {
    if (!bookingRef) return null;
    return bookings.find((b) => String(b.ref || '').toLowerCase() === String(bookingRef).toLowerCase()) || null;
  }, [bookings, bookingRef]);

  const bookingItems = useMemo(() => {
    if (!activeBooking) return [];
    const extrasTotal = Array.isArray(activeBooking.extras)
      ? activeBooking.extras.reduce((s, e) => s + Number(e.total || 0), 0)
      : 0;
    const primaryPrice = Math.max(0, Number(activeBooking.total || 0) - extrasTotal);

    const list = [
      {
        id: 'primary',
        type: activeBooking.serviceType || 'Session',
        name: activeBooking.serviceName || 'Session',
        price: primaryPrice,
        timeLabel: (activeBooking.timeSlot || 'Scheduled').split('·')[0].trim(),
        details: [
          `${activeBooking.quantity || 1} ${Number(activeBooking.quantity) === 1 ? 'person' : 'people'}`,
          activeBooking.primaryCoach || '',
        ]
          .filter(Boolean)
          .join(' · '),
        notes: activeBooking.primaryNotes || '',
        checkedIn: Boolean(activeBooking.primaryCheckedIn),
        cancelled: Boolean(activeBooking.primaryCancelled),
      },
    ];

    if (Array.isArray(activeBooking.extras)) {
      activeBooking.extras.forEach((ex, idx) => {
        list.push({
          id: `extra-${idx}`,
          extraIndex: idx,
          type: ex.type || 'Add-ons',
          name: ex.name,
          price: Number(ex.total || 0),
          timeLabel: ex.timeLabel || 'Flexible',
          details: `${activeBooking.quantity || 1} ${Number(activeBooking.quantity) === 1 ? 'person' : 'people'}`,
          notes: ex.notes || '',
          checkedIn: Boolean(ex.checkedIn),
          cancelled: Boolean(ex.cancelled),
        });
      });
    }
    return list;
  }, [activeBooking]);

  const toggleItemCheckIn = (item) => {
    if (!activeBooking || item.cancelled) return;
    const nowLabel = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const todayLabel = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const nextState = !item.checkedIn;
    const actionLabel =
      item.type === 'Meals'
        ? nextState
          ? `Meals (${item.name}) marked served`
          : `Meals (${item.name}) unmarked`
        : nextState
        ? `Checked in ${activeBooking.quantity || 1} people for ${item.name}`
        : `Check-in reverted for ${item.name}`;

    const nextList = bookings.map((b) => {
      if (b.ref !== activeBooking.ref) return b;
      const prevActivity = Array.isArray(b.activity) ? b.activity : [];
      const newEntry = `${todayLabel} · ${nowLabel}  ${actionLabel}`;
      if (item.id === 'primary') {
        return { ...b, primaryCheckedIn: nextState, activity: [newEntry, ...prevActivity] };
      }
      const nextExtras = (b.extras || []).map((ex, idx) =>
        idx === item.extraIndex ? { ...ex, checkedIn: nextState } : ex
      );
      return { ...b, extras: nextExtras, activity: [newEntry, ...prevActivity] };
    });

    persistBookings(nextList);
    showToast(actionLabel);
  };

  const handleAdminReschedule = async (e) => {
    e.preventDefault();
    if (!activeBooking) return;
    const targetItem = bookingItems.find((i) => i.id === selectedItemId) || bookingItems[0];
    if (!targetItem) return;

    const newDateVal = rescheduleDate || activeBooking.date;
    const newTimeVal = rescheduleTime || activeBooking.timeSlot;
    const formattedNewDate = newDateVal
      ? new Date(`${newDateVal}T00:00:00`).toLocaleDateString('en-GB', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : activeBooking.dateLabel;

    const nowLabel = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const todayLabel = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const logText = `${todayLabel} · ${nowLabel}  Rescheduled ${targetItem.name} to ${formattedNewDate}${newTimeVal ? ` (${newTimeVal})` : ''}`;

    try {
      const res = await fetch(`${API}/api/school/bookings/${encodeURIComponent(activeBooking.ref)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: newDateVal,
          time: newTimeVal,
          activity_note: logText,
        }),
      });
      if (!res.ok) throw new Error('Reschedule failed');
    } catch {
      showToast('Could not save reschedule to server. Please try again.');
      return;
    }

    const nextList = bookings.map((b) => {
      if (b.ref !== activeBooking.ref) return b;
      const prevActivity = Array.isArray(b.activity) ? b.activity : [];
      if (targetItem.id === 'primary') {
        return {
          ...b,
          date: newDateVal,
          dateLabel: formattedNewDate,
          timeSlot: newTimeVal,
          activity: [logText, ...prevActivity],
        };
      }
      const nextExtras = (b.extras || []).map((ex, idx) =>
        idx === targetItem.extraIndex
          ? { ...ex, date: newDateVal, dateLabel: formattedNewDate, timeLabel: newTimeVal }
          : ex
      );
      return { ...b, extras: nextExtras, activity: [logText, ...prevActivity] };
    });

    persistBookings(nextList);
    setManageMode(null);
    showToast(`Rescheduled ${targetItem.name}`);
  };

  const handleAdminCancelItem = () => {
    if (!activeBooking) return;
    const targetItem = bookingItems.find((i) => i.id === selectedItemId) || bookingItems[0];
    if (!targetItem || targetItem.cancelled) return;

    const nowLabel = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const todayLabel = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const logText = `${todayLabel} · ${nowLabel}  Cancelled & refunded ${targetItem.name} (${sym}${toCurr(targetItem.price).toFixed(2)})`;

    const nextList = bookings.map((b) => {
      if (b.ref !== activeBooking.ref) return b;
      const prevActivity = Array.isArray(b.activity) ? b.activity : [];
      if (targetItem.id === 'primary') {
        return { ...b, primaryCancelled: true, activity: [logText, ...prevActivity] };
      }
      const nextExtras = (b.extras || []).map((ex, idx) =>
        idx === targetItem.extraIndex ? { ...ex, cancelled: true } : ex
      );
      return { ...b, extras: nextExtras, activity: [logText, ...prevActivity] };
    });

    persistBookings(nextList);
    setManageMode(null);
    showToast(`Cancelled & issued refund for ${targetItem.name}`);
  };

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      const isAllCancelled =
        Boolean(b.primaryCancelled) &&
        (!Array.isArray(b.extras) || b.extras.every((e) => e.cancelled));
      const isCheckedIn = Boolean(b.primaryCheckedIn) || (Array.isArray(b.extras) && b.extras.some((e) => e.checkedIn));

      if (statusFilter === 'Cancelled' && !isAllCancelled) return false;
      if (statusFilter === 'Checked-in' && !isCheckedIn) return false;
      if (statusFilter === 'Confirmed' && isAllCancelled) return false;

      if (!q) return true;
      return (
        String(b.ref || '').toLowerCase().includes(q) ||
        String(b.guestName || '').toLowerCase().includes(q) ||
        String(b.guestEmail || '').toLowerCase().includes(q) ||
        String(b.serviceName || '').toLowerCase().includes(q)
      );
    });
  }, [bookings, search, statusFilter]);

  const totalPaidSum = bookings.reduce((s, b) => s + Number(b.total || 0), 0);
  const confirmedCount = bookings.filter((b) => !b.primaryCancelled).length;
  const checkedInCount = bookings.filter((b) => b.primaryCheckedIn).length;
  const cancelledCount = bookings.filter(
    (b) => Boolean(b.primaryCancelled) && (!Array.isArray(b.extras) || b.extras.every((e) => e.cancelled))
  ).length;

  const schoolSlug = slugify(schoolName);
  const availableTimeOptions = schoolSlots
    .map((s) => `${s.time || s.startTime || ''}${s.duration ? ` (${s.duration}m)` : ''}`)
    .filter(Boolean);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', background: '#F8FAFC', fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}>
      <Sidebar />

      <style>{`
        .bk-main {
          flex: 1;
          margin-top: 76px;
          padding: 24px 28px 60px 28px;
          max-width: 1380px;
          width: 100%;
          margin-left: auto;
          margin-right: auto;
          box-sizing: border-box;
        }
        .bk-detail-grid {
          display: grid;
          grid-template-columns: 1.55fr 0.95fr;
          gap: 24px;
          align-items: start;
        }
        .bk-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 16px;
        }
        .bk-row:hover {
          background: #F8FAFC;
        }
        @media (max-width: 1024px) {
          .bk-main {
            margin-top: 68px;
            padding: 18px 16px 40px;
          }
          .bk-detail-grid {
            grid-template-columns: 1fr;
          }
          .bk-kpi-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      <main className="bk-main">
        {toastMsg && (
          <div style={{ position: 'fixed', top: '80px', right: '24px', zIndex: 9999, background: '#0F766E', color: '#FFFFFF', padding: '12px 18px', borderRadius: '10px', fontSize: '13.5px', fontWeight: 700, boxShadow: '0 10px 24px rgba(15, 23, 42, 0.2)' }}>
            ✓ {toastMsg}
          </div>
        )}

        {/* VIEW 1: BOOKING DETAILS (12 · Booking details) */}
        {bookingRef ? (
          !activeBooking ? (
            <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '32px', maxWidth: '520px' }}>
              <h2 style={{ margin: '0 0 8px 0', fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>Booking not found</h2>
              <p style={{ margin: '0 0 18px 0', fontSize: '14px', color: '#64748B' }}>
                Reference <code>{bookingRef}</code> was not found for {schoolName || 'this school'}.
              </p>
              <button
                type="button"
                onClick={() => navigate('/bookings')}
                style={{ padding: '10px 18px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
              >
                ← Back to Bookings
              </button>
            </div>
          ) : (() => {
            const totalPaid = Number(activeBooking.total || 0);
            const refundedAmount = bookingItems.filter((i) => i.cancelled).reduce((s, i) => s + i.price, 0);
            const processingFee = Number((totalPaid * 0.03).toFixed(2));
            const netIncome = Math.max(0, totalPaid - refundedAmount - processingFee);
            const checkedCount = bookingItems.filter((i) => i.checkedIn).length;
            const advInfo = parseBookingAdvanceInfo(activeBooking.notes);
            const createdDate = formatBookingDateIST(activeBooking.createdAt, true) || 'Today';
            const createdTime = formatBookingTimeIST(activeBooking.createdAt) || '10:00 AM';
            const createdShort = formatBookingDateIST(activeBooking.createdAt, false) || 'Today';

            const defaultActivity = [
              `${createdShort} · ${createdTime}  Payment of ${sym}${toCurr(totalPaid).toFixed(2)} succeeded`,
              `${createdShort} · ${createdTime}  ${activeBooking.serviceName} confirmed`,
              `${createdShort} · ${createdTime}  Confirmation sent to ${activeBooking.guestName}`,
            ];
            const activityLog = [...(Array.isArray(activeBooking.activity) ? activeBooking.activity : []), ...defaultActivity];
            const participantSummary = Array.isArray(activeBooking.participants) && activeBooking.participants.length > 0
              ? activeBooking.participants.map((p) => `${p.name} (${p.level})`).join(', ')
              : activeBooking.guestName;

            return (
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* Breadcrumb & Header */}
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <button
                        type="button"
                        onClick={() => navigate('/bookings')}
                        style={{ background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', padding: '5px 12px', fontSize: '12px', fontWeight: 700, color: '#0F172A', cursor: 'pointer' }}
                      >
                        ← Bookings
                      </button>
                      <span style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#0F766E' }}>
                        BOOKINGS / {activeBooking.ref}
                      </span>
                    </div>
                    <h1 style={{ margin: '4px 0 0 0', padding: 0, fontSize: 'clamp(26px, 3.2vw, 36px)', fontWeight: 800, color: '#0F172A', textAlign: 'left', lineHeight: 1.15 }}>
                      {(activeBooking.firstName || activeBooking.guestName || 'Guest').split(' ')[0]}&apos;s ocean day.
                    </h1>
                    <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#0F766E' }}>
                      {activeBooking.ref} · {refundedAmount >= totalPaid ? 'Cancelled' : 'Confirmed'} · Paid {sym}{toCurr(totalPaid).toFixed(2)} · Booked {createdDate}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => showToast(`Confirmation resent to ${activeBooking.guestEmail || activeBooking.guestName}`)}
                    style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Resend confirmation
                  </button>
                </div>

                {/* Main 2-Column Grid */}
                <div className="bk-detail-grid">
                  {/* Left Column */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    {/* Guest Card */}
                    <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <h2 style={{ margin: '0 0 4px 0', fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                        {activeBooking.guestName}
                      </h2>
                      <div style={{ fontSize: '13.5px', color: '#64748B', lineHeight: 1.6 }}>
                        <div>{[activeBooking.guestEmail, activeBooking.guestPhone].filter(Boolean).join(' · ')}</div>
                        <div>Participants: {participantSummary}</div>
                        {activeBooking.emergencyContact && (
                          <div>Emergency contact: {activeBooking.emergencyContact}</div>
                        )}
                      </div>
                    </section>

                    {/* Itinerary & Check-In Card */}
                    <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
                      <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                        {activeBooking.dateLabel || activeBooking.date}
                      </h2>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        {bookingItems.map((item) => {
                          const ctaText = item.cancelled
                            ? 'Cancelled'
                            : item.checkedIn
                            ? item.type === 'Meals'
                              ? '✓ Meals served'
                              : '✓ Checked in'
                            : item.type === 'Meals'
                            ? 'Mark meals served'
                            : `Check in ${activeBooking.quantity || 1} ${Number(activeBooking.quantity) === 1 ? 'person' : 'people'}`;

                          return (
                            <div
                              key={item.id}
                              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px', paddingBottom: '12px', borderBottom: '1px solid #F1F5F9' }}
                            >
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                <div style={{ fontSize: '15.5px', fontWeight: 800, color: item.cancelled ? '#94A3B8' : '#0F172A', textDecoration: item.cancelled ? 'line-through' : 'none' }}>
                                  {item.type} · {item.name} · {sym}{toCurr(item.price).toFixed(2)}
                                </div>
                                <div style={{ fontSize: '13px', color: '#64748B' }}>
                                  {item.timeLabel} · {item.details}
                                </div>
                                {item.notes && (
                                  <div style={{ fontSize: '12.5px', color: '#64748B' }}>{item.notes}</div>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={item.cancelled}
                                onClick={() => toggleItemCheckIn(item)}
                                style={{
                                  minWidth: '170px',
                                  padding: '10px 16px',
                                  borderRadius: '10px',
                                  border: item.checkedIn ? '1px solid #99F6E4' : '1px solid #CBD5E1',
                                  background: item.cancelled ? '#F1F5F9' : item.checkedIn ? '#EAF5F2' : '#FFFFFF',
                                  color: item.cancelled ? '#94A3B8' : item.checkedIn ? '#0F766E' : '#0F172A',
                                  fontSize: '13px',
                                  fontWeight: 700,
                                  cursor: item.cancelled ? 'not-allowed' : 'pointer',
                                }}
                              >
                                {ctaText}
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F766E' }}>
                        {checkedCount === 0
                          ? 'No items checked in yet. Attendance is tracked per service.'
                          : `${checkedCount} of ${bookingItems.length} item(s) checked in / served.`}
                      </div>
                    </section>

                    {/* Activity Card */}
                    <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>Activity</h2>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px', color: '#475569', lineHeight: 1.55 }}>
                        {(() => {
                          const rawCreated = activeBooking.createdAt ? new Date(String(activeBooking.createdAt).endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(String(activeBooking.createdAt)) ? activeBooking.createdAt : `${activeBooking.createdAt}Z`).getTime() : 0;
                          const createdMinuteTs = Number.isNaN(rawCreated) ? 0 : Math.floor(rawCreated / 60000) * 60000;
                          const rawBackend = Array.isArray(activeBooking.activity) ? activeBooking.activity : [];
                          const entries = [
                            ...rawBackend.map((line, i) => {
                              const txt = typeof line === 'string' ? line : (line?.text || String(line || ''));
                              const m = txt.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?\s+([\s\S]*)$/);
                              if (!m) {
                                return { ts: createdMinuteTs, idx: i, text: txt };
                              }
                              const isoUtc = `${m[1]}T${m[2]}:${m[3] || '00'}Z`;
                              const parsedTs = Date.parse(isoUtc);
                              const dStr = formatBookingDateIST(isoUtc, false);
                              const tStr = formatBookingTimeIST(isoUtc);
                              return {
                                ts: Number.isNaN(parsedTs) ? createdMinuteTs : Math.floor(parsedTs / 60000) * 60000,
                                idx: i,
                                text: dStr && tStr ? `${dStr} · ${tStr}  ${m[4]}` : txt,
                              };
                            }),
                            ...defaultActivity.map((txt, j) => ({
                              ts: createdMinuteTs,
                              idx: rawBackend.length + j,
                              text: txt,
                            })),
                          ];
                          entries.sort((a, b) => (a.ts - b.ts) || (a.idx - b.idx));
                          return entries.map((entry, i) => (
                            <div key={i} style={{ fontFamily: 'inherit' }}>{entry.text}</div>
                          ));
                        })()}
                      </div>
                    </section>
                  </div>

                  {/* Right Column */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    {/* Dark Teal Payment Breakdown Card */}
                    <section style={{ background: '#0B353B', color: '#FFFFFF', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <h2 style={{ margin: '0 0 4px 0', fontSize: '20px', fontWeight: 800, color: '#FFFFFF' }}>
                        Payment breakdown
                      </h2>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', color: '#E2E8F0' }}>
                        <span>Customer paid</span>
                        <strong>{sym}{toCurr(totalPaid).toFixed(2)}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', color: '#E2E8F0' }}>
                        <span>Refunded</span>
                        <strong>{sym}{toCurr(refundedAmount).toFixed(2)}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', color: '#E2E8F0' }}>
                        <span>Processing fees</span>
                        <strong>{sym}{toCurr(processingFee).toFixed(2)}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '15px', color: '#FFFFFF', paddingTop: '4px', borderTop: '1px solid rgba(255,255,255,0.14)' }}>
                        <strong>Net income</strong>
                        <strong>{sym}{toCurr(netIncome).toFixed(2)}</strong>
                      </div>
                      <div style={{ fontSize: '12px', color: '#CBD5E1', lineHeight: 1.5, paddingTop: '4px' }}>
                        <div style={{ marginBottom: '4px' }}>
                          {advInfo.balanceDue > 0 ? (
                            <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: '999px', background: '#FEF3C7', color: '#92400E', fontSize: '11px', fontWeight: 800 }}>
                              Advance Paid · Balance Due {sym}{toCurr(advInfo.balanceDue).toFixed(2)}
                            </span>
                          ) : (
                            <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: '999px', background: '#ECFDF5', color: '#047857', fontSize: '11px', fontWeight: 800 }}>
                              {advInfo.isBalanceSettled ? 'Full Payment (Balance Paid)' : 'Full Payment'}
                            </span>
                          )}
                        </div>
                        <div>
                          {activeBooking.paymentMethod || 'Card'}
                          {activeBooking.cardLast4 ? ` ending ${activeBooking.cardLast4}` : ''} · Payment {activeBooking.ref}
                        </div>
                        <div>Net amount included in pending payout.</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const receiptText = `RECEIPT ${activeBooking.ref}\nGuest: ${activeBooking.guestName}\nTotal Paid: INR ${totalPaid.toFixed(2)}\nRefunded: INR ${refundedAmount.toFixed(2)}\nNet Income: INR ${netIncome.toFixed(2)}`;
                          const blob = new Blob([receiptText], { type: 'text/plain;charset=utf-8' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `Payment-${activeBooking.ref}.txt`;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        style={{ marginTop: '6px', width: '100%', padding: '12px 16px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        View payment receipt
                      </button>
                    </section>

                    {/* White Manage This Booking Card */}
                    <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                        Manage this booking
                      </h2>

                      <button
                        type="button"
                        onClick={() => {
                          setManageMode((m) => (m === 'reschedule' ? null : 'reschedule'));
                          setRescheduleDate(activeBooking.date || '');
                          setRescheduleTime(activeBooking.timeSlot || availableTimeOptions[0] || '');
                        }}
                        style={{ width: '100%', padding: '11px 16px', borderRadius: '10px', border: '1px solid #CBD5E1', background: manageMode === 'reschedule' ? '#F0FDFA' : '#FFFFFF', color: '#0F172A', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Reschedule an item
                      </button>

                      <button
                        type="button"
                        onClick={() => setManageMode((m) => (m === 'cancel' ? null : 'cancel'))}
                        style={{ width: '100%', padding: '11px 16px', borderRadius: '10px', border: '1px solid #CBD5E1', background: manageMode === 'cancel' ? '#FEF2F2' : '#FFFFFF', color: '#0F172A', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Cancel or refund items
                      </button>

                      {manageMode === 'reschedule' && (
                        <form onSubmit={handleAdminReschedule} style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <select
                            value={selectedItemId}
                            onChange={(e) => setSelectedItemId(e.target.value)}
                            style={{ padding: '9px 10px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '13px', background: '#FFFFFF' }}
                          >
                            {bookingItems.map((it) => (
                              <option key={it.id} value={it.id}>{it.type} · {it.name}</option>
                            ))}
                          </select>
                          <input
                            type="date"
                            required
                            value={rescheduleDate}
                            onChange={(e) => setRescheduleDate(e.target.value)}
                            style={{ padding: '9px 10px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '13px' }}
                          />
                          {availableTimeOptions.length > 0 ? (
                            <select
                              value={rescheduleTime}
                              onChange={(e) => setRescheduleTime(e.target.value)}
                              style={{ padding: '9px 10px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '13px', background: '#FFFFFF' }}
                            >
                              {availableTimeOptions.map((opt) => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              placeholder="New time"
                              value={rescheduleTime}
                              onChange={(e) => setRescheduleTime(e.target.value)}
                              style={{ padding: '9px 10px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '13px' }}
                            />
                          )}
                          <button
                            type="submit"
                            style={{ padding: '10px 14px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                          >
                            Confirm reschedule →
                          </button>
                        </form>
                      )}

                      {manageMode === 'cancel' && (
                        <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '12px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <select
                            value={selectedItemId}
                            onChange={(e) => setSelectedItemId(e.target.value)}
                            style={{ padding: '9px 10px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '13px', background: '#FFFFFF' }}
                          >
                            {bookingItems.filter((i) => !i.cancelled).map((it) => (
                              <option key={it.id} value={it.id}>{it.type} · {it.name} ({sym}{toCurr(it.price).toFixed(2)})</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={handleAdminCancelItem}
                            style={{ padding: '10px 14px', borderRadius: '8px', border: 'none', background: '#B91C1C', color: '#FFFFFF', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                          >
                            Confirm cancel &amp; refund →
                          </button>
                        </div>
                      )}

                      <div style={{ fontSize: '12.5px', color: '#64748B', lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div>Reschedule → choose available date/time → review any price change → confirm and notify customer.</div>
                        <div>Refund → select eligible items → review amount → confirm. Returned funds are tracked as pending, succeeded or failed.</div>
                        <div style={{ fontWeight: 700, color: '#0F766E' }}>
                          Cancelling releases the selected capacity. A refund does not cancel other services in this booking.
                        </div>
                      </div>
                    </section>
                  </div>
                </div>

                {/* Bottom Footer Strip */}
                <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '16px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#64748B' }}>
                  <span>POWERED BY ATHNEXLIVE</span>
                </div>
              </div>
            );
          })()
        ) : (
          /* VIEW 2: BOOKINGS LIST (/bookings) */
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '22px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '26px' }}>📅</span>
                  <h1 style={{ margin: 0, padding: 0, fontSize: '26px', fontWeight: 900, color: '#0F172A', letterSpacing: '-0.02em', textAlign: 'left', lineHeight: 1.2 }}>
                    Bookings
                  </h1>
                  {schoolName && (
                    <span style={{ background: '#CCFBF1', color: '#0F766E', fontSize: '11px', fontWeight: 800, padding: '3px 10px', borderRadius: '999px', border: '1px solid #99F6E4' }}>
                      {schoolName}
                    </span>
                  )}
                </div>
                <p style={{ margin: '6px 0 0 0', fontSize: '13.5px', color: '#64748B' }}>
                  Manage public reservations, check-ins, meal service, reschedules, and refunds.
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => navigate('/services')}
                  style={{ padding: '10px 16px', borderRadius: '10px', border: '1.5px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
                >
                  ← Our Services
                </button>
                {schoolSlug && (
                  <button
                    type="button"
                    onClick={() => window.open(`/book/${schoolSlug}`, '_blank', 'noopener,noreferrer')}
                    style={{ padding: '11px 20px', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg, #0D9488 0%, #059669 100%)', color: '#FFFFFF', fontSize: '13.5px', fontWeight: 800, cursor: 'pointer', boxShadow: '0 4px 12px rgba(13, 148, 136, 0.28)' }}
                  >
                    Open Public Booking Page ↗
                  </button>
                )}
              </div>
            </div>

            {/* KPI Row */}
            <div className="bk-kpi-grid">
              {[
                { label: 'Total Bookings', value: bookings.length, icon: '📋', bg: '#F0FDFA', color: '#0F766E', border: '#99F6E4' },
                { label: 'Confirmed', value: confirmedCount, icon: '✅', bg: '#ECFDF5', color: '#059669', border: '#A7F3D0' },
                { label: 'Paid Revenue', value: `${sym}${toCurr(totalPaidSum).toLocaleString('en-IN', { minimumFractionDigits: workspaceCurrency === 'INR' ? 0 : 2, maximumFractionDigits: 2 })}`, icon: '💰', bg: '#F0F9FF', color: '#0284C7', border: '#BAE6FD' },
                { label: 'Checked In', value: checkedInCount, icon: '🏄', bg: '#FAF5FF', color: '#7C3AED', border: '#DDD6FE' },
              ].map((kpi) => (
                <div key={kpi.label} style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderRadius: '16px', padding: '18px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)' }}>
                  <div>
                    <div style={{ fontSize: '11.5px', fontWeight: 800, letterSpacing: '0.04em', color: '#64748B', textTransform: 'uppercase', marginBottom: '4px' }}>{kpi.label}</div>
                    <div style={{ fontSize: '28px', fontWeight: 900, color: '#0F172A', lineHeight: 1.1 }}>{kpi.value}</div>
                  </div>
                  <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: kpi.bg, border: `1px solid ${kpi.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', flexShrink: 0 }}>
                    {kpi.icon}
                  </div>
                </div>
              ))}
            </div>

            {/* Filter & Search + Table Card */}
            <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderRadius: '18px', overflow: 'hidden', boxShadow: '0 4px 18px rgba(15, 23, 42, 0.04)' }}>
              <div style={{ padding: '16px 22px', borderBottom: '1px solid #E2E8F0', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', background: '#FAFBFD' }}>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {[
                    { key: 'All', count: bookings.length },
                    { key: 'Confirmed', count: confirmedCount },
                    { key: 'Checked-in', count: checkedInCount },
                    { key: 'Cancelled', count: cancelledCount },
                  ].map((tab) => {
                    const active = statusFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setStatusFilter(tab.key)}
                        style={{
                          padding: '8px 14px',
                          borderRadius: '10px',
                          border: active ? '1.5px solid #0D9488' : '1.5px solid #E2E8F0',
                          background: active ? '#0D9488' : '#FFFFFF',
                          color: active ? '#FFFFFF' : '#334155',
                          fontSize: '13px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <span>{tab.key}</span>
                        <span style={{ fontSize: '11px', fontWeight: 800, padding: '1px 7px', borderRadius: '999px', background: active ? 'rgba(255,255,255,0.2)' : '#F1F5F9', color: active ? '#FFFFFF' : '#475569' }}>
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  placeholder="🔍 Search ref, guest, or service..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ minWidth: '260px', padding: '9px 14px', borderRadius: '10px', border: '1.5px solid #CBD5E1', fontSize: '13.5px', background: '#FFFFFF' }}
                />
              </div>

              {filteredBookings.length === 0 ? (
                <div style={{ padding: '56px 24px', textAlign: 'center', color: '#64748B' }}>
                  <div style={{ fontSize: '32px', marginBottom: '8px' }}>📅</div>
                  <div style={{ fontSize: '16px', fontWeight: 800, color: '#0F172A', marginBottom: '6px' }}>
                    {loading ? 'Loading bookings...' : 'No bookings found'}
                  </div>
                  <div style={{ fontSize: '13.5px' }}>
                    Customer bookings from your public booking page will appear here.
                  </div>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
                    <thead>
                      <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', fontSize: '11px', fontWeight: 800, letterSpacing: '0.06em', color: '#64748B', textTransform: 'uppercase' }}>
                        <th style={{ padding: '13px 20px' }}>Reference</th>
                        <th style={{ padding: '13px 20px' }}>Guest</th>
                        <th style={{ padding: '13px 20px' }}>Service</th>
                        <th style={{ padding: '13px 20px' }}>Date &amp; Slot</th>
                        <th style={{ padding: '13px 20px' }}>Paid</th>
                        <th style={{ padding: '13px 20px' }}>Status</th>
                        <th style={{ padding: '13px 20px', textAlign: 'right' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredBookings.map((b) => {
                        const initials = (b.guestName || 'G')
                          .split(' ')
                          .map((w) => w[0])
                          .join('')
                          .toUpperCase()
                          .slice(0, 2);

                        return (
                          <tr
                            key={b.ref}
                            className="bk-row"
                            onClick={() => navigate(`/bookings/${b.ref}`)}
                            style={{ borderBottom: '1px solid #F1F5F9', cursor: 'pointer', transition: 'background 0.15s ease' }}
                          >
                            <td style={{ padding: '15px 20px' }}>
                              <span style={{ padding: '4px 10px', borderRadius: '8px', background: '#F0FDFA', border: '1px solid #CCFBF1', color: '#0F766E', fontWeight: 800, fontSize: '12.5px', fontFamily: 'monospace' }}>
                                {b.ref}
                              </span>
                            </td>
                            <td style={{ padding: '15px 20px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: '#E0F2FE', color: '#0369A1', fontWeight: 800, fontSize: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                  {initials}
                                </div>
                                <div>
                                  <div style={{ fontWeight: 700, color: '#0F172A' }}>{b.guestName}</div>
                                  <div style={{ fontSize: '12px', color: '#64748B' }}>{b.guestEmail || b.guestPhone}</div>
                                </div>
                              </div>
                            </td>
                            <td style={{ padding: '15px 20px' }}>
                              <div style={{ fontWeight: 700, color: '#0F172A' }}>{String(b.serviceName || '').replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3-$2-$1')}</div>
                              <div style={{ fontSize: '12px', color: '#64748B' }}>
                                {b.serviceType || 'Session'} · {b.quantity} {Number(b.quantity) === 1 ? 'person' : 'people'}
                                {Array.isArray(b.extras) && b.extras.length > 0 ? ` + ${b.extras.length} extra(s)` : ''}
                              </div>
                            </td>
                            <td style={{ padding: '15px 20px', color: '#475569' }}>
                              <div style={{ fontWeight: 600, color: '#0F172A', whiteSpace: 'nowrap' }}>{String(b.dateLabel || b.date || '').replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3-$2-$1')}</div>
                              <div style={{ fontSize: '12px', color: '#64748B' }}>{b.timeSlot || 'Scheduled'}</div>
                            </td>
                            <td style={{ padding: '15px 20px', fontWeight: 800, fontSize: '14.5px', color: '#0F172A' }}>
                              <div>{sym}{toCurr(b.total).toFixed(2)}</div>
                              {(() => {
                                const adv = parseBookingAdvanceInfo(b.notes);
                                return adv.balanceDue > 0 ? (
                                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#B45309', marginTop: '2px' }}>
                                    Advance · Due {sym}{toCurr(adv.balanceDue).toFixed(2)}
                                  </div>
                                ) : (
                                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#059669', marginTop: '2px' }}>
                                    {adv.isBalanceSettled ? 'Full (Balance Paid)' : 'Full Payment'}
                                  </div>
                                );
                              })()}
                            </td>
                            <td style={{ padding: '15px 20px' }}>
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                whiteSpace: 'nowrap',
                                padding: '5px 11px',
                                borderRadius: '999px',
                                fontSize: '11.5px',
                                fontWeight: 800,
                                background: b.primaryCancelled ? '#FEE2E2' : b.primaryCheckedIn ? '#DBEAFE' : '#DCFCE7',
                                color: b.primaryCancelled ? '#B91C1C' : b.primaryCheckedIn ? '#1D4ED8' : '#15803D',
                              }}>
                                {b.primaryCancelled ? 'Cancelled' : b.primaryCheckedIn ? 'Checked in' : 'Confirmed'}
                              </span>
                            </td>
                            <td style={{ padding: '15px 20px', textAlign: 'right' }}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/bookings/${b.ref}`);
                                }}
                                style={{ padding: '8px 14px', borderRadius: '9px', border: '1.5px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                              >
                                View details →
                              </button>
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
        )}
      </main>
    </div>
  );
}
