import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';

const API = import.meta.env.VITE_API_URL || '';

const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AUD: 'A$',
};

const formatMoney = (amount, currency = 'INR') => {
  const sym = CURRENCY_SYMBOLS[String(currency || 'INR').toUpperCase()] || `${String(currency).toUpperCase()} `;
  const num = Number(amount || 0);
  if (Number.isNaN(num)) return `${sym}0`;
  return `${sym}${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

const slugify = (str = '') =>
  String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const getStoredUser = () => {
  try {
    return JSON.parse(sessionStorage.getItem('user') || localStorage.getItem('user') || 'null');
  } catch {
    return null;
  }
};

const getBookingStatusKind = (b) => {
  const st = String(b?.status || '').toLowerCase();
  const pst = String(b?.payment_status || b?.paymentStatus || '').toLowerCase();
  if (st === 'cancelled' || Boolean(b?.primaryCancelled)) return 'cancelled';
  if (pst === 'pending_verification' || pst === 'pending' || st === 'pending_approval' || st === 'pending' || b?.isPendingUpi) {
    return 'pending';
  }
  return 'active';
};

const extractIsoDate = (val = '') => {
  const m = String(val || '').match(/\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : '';
};

export default function StudentPurchases() {
  const navigate = useNavigate();
  const [student, setStudent] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [schoolSlots, setSchoolSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'active' | 'pending' | 'cancelled'
  const [actionMsg, setActionMsg] = useState('');
  const [rescheduleTargetRef, setRescheduleTargetRef] = useState(null);
  const [confirmCancelRef, setConfirmCancelRef] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [submittingRef, setSubmittingRef] = useState(null);

  const loadPurchases = useCallback(async () => {
    setLoading(true);
    try {
      const user = getStoredUser();
      let resolvedStudent = null;
      let sid = user?.student_id;

      if (!sid && (user?.email || user?.id)) {
        const params = new URLSearchParams();
        if (user.email) params.set('email', user.email);
        if (user.id) params.set('user_id', String(user.id));
        try {
          const meRes = await fetch(`${API}/api/students/me?${params.toString()}`);
          if (meRes.ok) {
            resolvedStudent = await meRes.json();
            sid = resolvedStudent?.id;
          }
        } catch {
          // ignore
        }
      } else if (sid) {
        try {
          const sRes = await fetch(`${API}/api/students/${encodeURIComponent(sid)}`);
          if (sRes.ok) {
            resolvedStudent = await sRes.json();
          }
        } catch {
          // ignore
        }
      }

      if (!resolvedStudent && user) {
        resolvedStudent = {
          id: sid || null,
          name: user.name || '',
          email: user.email || '',
          school: user.school || user.school_name || '',
          reschedule_enabled: false,
        };
      }
      setStudent(resolvedStudent);

      const sch = (resolvedStudent?.school || user?.school || user?.school_name || '').trim();
      let localMatched = [];
      if (sch) {
        try {
          const raw = JSON.parse(localStorage.getItem(`athnex_public_bookings_${sch}`) || '[]');
          const em = (resolvedStudent?.email || user?.email || '').trim().toLowerCase();
          localMatched = (Array.isArray(raw) ? raw : []).filter(
            (b) => (sid && b.studentId && String(b.studentId) === String(sid)) || (em && (b.guestEmail || b.customerEmail || '').trim().toLowerCase() === em)
          );
        } catch {
          localMatched = [];
        }
      }

      if (sid) {
        try {
          const bRes = await fetch(`${API}/api/students/${encodeURIComponent(sid)}/bookings`);
          if (bRes.ok) {
            const bData = await bRes.json();
            const apiList = Array.isArray(bData?.bookings) ? bData.bookings : [];
            if (typeof bData?.reschedule_enabled === 'boolean') {
              setStudent((prev) => (prev ? { ...prev, reschedule_enabled: bData.reschedule_enabled } : prev));
            }
            const apiRefs = new Set(apiList.map((b) => String(b.booking_ref || b.ref || '').toLowerCase()));
            setBookings([
              ...apiList,
              ...localMatched.filter((lb) => !apiRefs.has(String(lb.ref || lb.booking_ref || '').toLowerCase())),
            ]);
          } else {
            setBookings(localMatched);
          }
        } catch {
          setBookings(localMatched);
        }
      } else {
        setBookings(localMatched);
      }

      if (sch) {
        fetch(`${API}/api/session-slots?school_name=${encodeURIComponent(sch)}&include_all=true`, { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (Array.isArray(data?.slots)) {
              setSchoolSlots(data.slots.filter((sl) => sl.active !== false));
            }
          })
          .catch(() => {});
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPurchases();
  }, [loadPurchases]);

  const metrics = useMemo(() => {
    let totalPaid = 0;
    let activeCount = 0;
    let pendingCount = 0;
    let pendingAmount = 0;
    let cancelledCount = 0;
    let refundTotal = 0;
    let currency = 'INR';

    bookings.forEach((b) => {
      if (b?.currency) currency = b.currency;
      const amt = Number(b?.paidNow ?? b?.amount ?? b?.total ?? 0) || 0;
      const kind = getBookingStatusKind(b);
      const pst = String(b?.payment_status || b?.paymentStatus || '').toLowerCase();

      if (kind === 'cancelled') {
        cancelledCount += 1;
        refundTotal += Number(b?.refundAmount || 0) || 0;
      } else if (kind === 'pending') {
        pendingCount += 1;
        pendingAmount += amt;
      } else {
        activeCount += 1;
        if (pst === 'paid' || (!pst && !b?.isCashAtSchool)) {
          totalPaid += amt;
        }
      }
    });

    return { totalPaid, activeCount, pendingCount, pendingAmount, cancelledCount, refundTotal, currency };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    if (activeFilter === 'all') return bookings;
    return bookings.filter((b) => getBookingStatusKind(b) === activeFilter);
  }, [bookings, activeFilter]);

  const syncLocalBooking = (bRef, patchObj) => {
    const sch = (student?.school || '').trim();
    if (!sch) return;
    try {
      const raw = JSON.parse(localStorage.getItem(`athnex_public_bookings_${sch}`) || '[]');
      if (Array.isArray(raw)) {
        const nextLocal = raw.map((lb) => (String(lb.ref || lb.booking_ref) === String(bRef) ? { ...lb, ...patchObj } : lb));
        localStorage.setItem(`athnex_public_bookings_${sch}`, JSON.stringify(nextLocal));
      }
    } catch {
      // ignore
    }
  };

  const handleRescheduleSubmit = async (e, bookingItem) => {
    e.preventDefault();
    const bRef = bookingItem?.booking_ref || bookingItem?.ref;
    const allowed = Boolean(student?.reschedule_enabled || bookingItem?.reschedule_enabled);
    if (!bRef || !allowed || submittingRef) return;

    setSubmittingRef(bRef);
    setActionMsg('');
    try {
      const res = await fetch(`${API}/api/school/bookings/${encodeURIComponent(bRef)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: rescheduleDate,
          time: rescheduleTime,
          reschedule_by: 'student',
          activity_note: `Student rescheduled to ${rescheduleDate}${rescheduleTime ? ` (${rescheduleTime})` : ''}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionMsg(data?.detail || 'Rescheduling is disabled. Only your School Admin can enable Reschedule.');
        return;
      }
      const updated = data?.booking || {
        ...bookingItem,
        date: rescheduleDate,
        date_str: rescheduleDate,
        time: rescheduleTime,
        time_str: rescheduleTime,
      };
      setBookings((prev) => prev.map((b) => (String(b.booking_ref || b.ref) === String(bRef) ? { ...b, ...updated } : b)));
      syncLocalBooking(bRef, { date: rescheduleDate, dateLabel: rescheduleDate, timeSlot: rescheduleTime });
      setRescheduleTargetRef(null);
      setActionMsg(`✓ Rescheduled ${bRef} to ${rescheduleDate}${rescheduleTime ? ` (${rescheduleTime})` : ''}.`);
    } catch {
      setActionMsg('Unable to reschedule right now. Please try again.');
    } finally {
      setSubmittingRef(null);
    }
  };

  const handleCancelBooking = async (bookingItem) => {
    const bRef = bookingItem?.booking_ref || bookingItem?.ref;
    if (!bRef || submittingRef) return;

    const pst = String(bookingItem?.payment_status || bookingItem?.paymentStatus || '').toLowerCase();
    const paidAmt = pst === 'paid' ? Number(bookingItem?.amount ?? bookingItem?.total ?? 0) : 0;

    setSubmittingRef(bRef);
    setActionMsg('');
    try {
      const res = await fetch(`${API}/api/school/bookings/${encodeURIComponent(bRef)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'cancelled',
          refundAmount: paidAmt,
          refundStatus: paidAmt > 0 ? 'eligible' : '',
          activity_note: 'Booking cancelled by student from My Purchases & Bookings',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionMsg(data?.detail || 'Could not cancel this booking.');
        return;
      }
      const updated = data?.booking || {
        ...bookingItem,
        status: 'cancelled',
        primaryCancelled: true,
        refundAmount: paidAmt,
        refundStatus: paidAmt > 0 ? 'eligible' : '',
      };
      setBookings((prev) => prev.map((b) => (String(b.booking_ref || b.ref) === String(bRef) ? { ...b, ...updated } : b)));
      syncLocalBooking(bRef, { primaryCancelled: true, status: 'cancelled', refundAmount: paidAmt });
      setConfirmCancelRef(null);
      if (rescheduleTargetRef === bRef) setRescheduleTargetRef(null);
      setActionMsg(`✓ Booking ${bRef} has been cancelled.`);
    } catch {
      setActionMsg('Unable to cancel right now. Please try again.');
    } finally {
      setSubmittingRef(null);
    }
  };

  const slotTimeOptions = useMemo(
    () =>
      schoolSlots
        .map((sl) => `${sl.time || sl.startTime || ''}${sl.duration ? ` (${sl.duration}m)` : ''}`.trim())
        .filter(Boolean),
    [schoolSlots]
  );

  const isAdminRescheduleEnabled = Boolean(
    student?.reschedule_enabled || bookings.some((b) => Boolean(b?.reschedule_enabled))
  );

  return (
    <div style={{ minHeight: '100vh', background: '#F8FAFC' }}>
      <Sidebar />

      <main className="db-main" style={{ background: '#F8FAFC' }}>
        <div style={{ maxWidth: '1220px', margin: '0 auto' }}>
        {/* Header Row */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap', marginBottom: '22px' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '26px', fontWeight: 800, color: '#0F172A', letterSpacing: '-0.4px' }}>
              My Purchases &amp; Bookings
            </h1>
            <p style={{ margin: '6px 0 0', fontSize: '14px', color: '#64748B', fontWeight: 500 }}>
              View your payments, reschedule session dates or time slots, and manage cancellations.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '12px',
                fontWeight: 700,
                padding: '7px 12px',
                borderRadius: '999px',
                background: isAdminRescheduleEnabled ? '#CCFBF1' : '#F1F5F9',
                color: isAdminRescheduleEnabled ? '#0F766E' : '#64748B',
                border: isAdminRescheduleEnabled ? '1px solid #99F6E4' : '1px solid #E2E8F0',
              }}
            >
              {isAdminRescheduleEnabled ? '✓ Reschedule Enabled' : '🔒 Reschedule Disabled (Admin only)'}
            </span>

            <button
              type="button"
              onClick={loadPurchases}
              disabled={loading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '9px 16px',
                borderRadius: '10px',
                border: '1px solid #CBD5E1',
                background: '#FFFFFF',
                color: '#0F172A',
                fontSize: '13.5px',
                fontWeight: 700,
                cursor: loading ? 'wait' : 'pointer',
                boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
              }}
            >
              <span style={{ fontSize: '14px' }}>↻</span>
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>

        {/* 4 Summary KPI Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '16px',
            marginBottom: '22px',
          }}
        >
          <div style={{ background: '#FFFFFF', borderRadius: '16px', padding: '20px 22px', border: '1px solid #E2E8F0', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#64748B', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
              TOTAL PAID
            </div>
            <div style={{ fontSize: '28px', fontWeight: 800, color: '#0D7C73', marginTop: '6px', lineHeight: 1.15 }}>
              {formatMoney(metrics.totalPaid, metrics.currency)}
            </div>
            <div style={{ fontSize: '12.5px', color: '#64748B', marginTop: '6px', fontWeight: 500 }}>
              Confirmed &amp; paid bookings
            </div>
          </div>

          <div style={{ background: '#FFFFFF', borderRadius: '16px', padding: '20px 22px', border: '1px solid #E2E8F0', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#64748B', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
              ACTIVE BOOKINGS
            </div>
            <div style={{ fontSize: '28px', fontWeight: 800, color: '#0F172A', marginTop: '6px', lineHeight: 1.15 }}>
              {metrics.activeCount}
            </div>
            <div style={{ fontSize: '12.5px', color: '#64748B', marginTop: '6px', fontWeight: 500 }}>
              Upcoming confirmed sessions
            </div>
          </div>

          <div style={{ background: '#FFFFFF', borderRadius: '16px', padding: '20px 22px', border: '1px solid #E2E8F0', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#64748B', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
              PENDING VERIFICATION
            </div>
            <div style={{ fontSize: '28px', fontWeight: 800, color: '#D97706', marginTop: '6px', lineHeight: 1.15 }}>
              {metrics.pendingCount}
            </div>
            <div style={{ fontSize: '12.5px', color: '#64748B', marginTop: '6px', fontWeight: 500 }}>
              {formatMoney(metrics.pendingAmount, metrics.currency)} awaiting approval
            </div>
          </div>

          <div style={{ background: '#FFFFFF', borderRadius: '16px', padding: '20px 22px', border: '1px solid #E2E8F0', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#64748B', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
              CANCELLED / REFUNDS
            </div>
            <div style={{ fontSize: '28px', fontWeight: 800, color: '#DC2626', marginTop: '6px', lineHeight: 1.15 }}>
              {metrics.cancelledCount}
            </div>
            <div style={{ fontSize: '12.5px', color: '#64748B', marginTop: '6px', fontWeight: 500 }}>
              Eligible refunds: {formatMoney(metrics.refundTotal, metrics.currency)}
            </div>
          </div>
        </div>

        {/* Filter Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '20px' }}>
          {[
            { id: 'all', label: `All (${bookings.length})` },
            { id: 'active', label: 'Paid & Active' },
            { id: 'pending', label: `Pending (${metrics.pendingCount})` },
            { id: 'cancelled', label: `Cancelled (${metrics.cancelledCount})` },
          ].map((tab) => {
            const isSel = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '999px',
                  border: isSel ? '1px solid #0D7C73' : '1px solid #CBD5E1',
                  background: isSel ? '#0D7C73' : '#FFFFFF',
                  color: isSel ? '#FFFFFF' : '#334155',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {actionMsg && (
          <div
            style={{
              marginBottom: '16px',
              padding: '12px 16px',
              borderRadius: '12px',
              fontSize: '13.5px',
              fontWeight: 700,
              background: actionMsg.startsWith('✓') ? '#ECFDF5' : '#FEF3C7',
              color: actionMsg.startsWith('✓') ? '#047857' : '#92400E',
              border: actionMsg.startsWith('✓') ? '1px solid #A7F3D0' : '1px solid #FDE68A',
            }}
          >
            {actionMsg}
          </div>
        )}

        {/* Bookings List / Empty State */}
        {loading ? (
          <div style={{ background: '#FFFFFF', borderRadius: '16px', padding: '48px 24px', border: '1px solid #E2E8F0', textAlign: 'center', color: '#64748B', fontSize: '14px', fontWeight: 600 }}>
            Loading your bookings &amp; payments...
          </div>
        ) : filteredBookings.length === 0 ? (
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '16px',
              padding: '54px 24px',
              border: '1px solid #E2E8F0',
              textAlign: 'center',
              boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
            }}
          >
            <div style={{ fontSize: '16px', fontWeight: 800, color: '#0F172A' }}>
              No bookings or payments found
            </div>
            <div style={{ fontSize: '13.5px', color: '#64748B', marginTop: '6px' }}>
              Your paid sessions, stays, and UPI booking requests will appear here.
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {filteredBookings.map((b, idx) => {
              const bRef = b.booking_ref || b.ref || `BOOKING-${idx}`;
              const bDate = b.date || b.date_str || '—';
              const bTime = b.time || b.time_str || b.timeSlot || 'Scheduled';
              const bAmount = b.amount ?? b.total ?? 0;
              const kind = getBookingStatusKind(b);
              const isCancelled = kind === 'cancelled';
              const isPending = kind === 'pending';
              const canReschedule = Boolean(student?.reschedule_enabled || b.reschedule_enabled) && !isCancelled;
              const isEditingThis = rescheduleTargetRef === bRef;
              const schSlug = slugify(b.school_name || b.schoolName || student?.school || '');
              const payMethod = b.paymentMethod || b.payment_method || 'Online';
              const payStatus = String(b.payment_status || b.paymentStatus || '').toLowerCase();

              let statusBadge = { text: 'Confirmed', bg: '#CCFBF1', color: '#0F766E' };
              if (isCancelled) {
                statusBadge = { text: 'Cancelled', bg: '#FEE2E2', color: '#B91C1C' };
              } else if (isPending) {
                statusBadge = { text: 'Pending Verification', bg: '#FEF3C7', color: '#B45309' };
              } else if (payStatus === 'pending_cash') {
                statusBadge = { text: 'Cash at School', bg: '#E0F2FE', color: '#0369A1' };
              }

              return (
                <div
                  key={bRef}
                  style={{
                    background: '#FFFFFF',
                    borderRadius: '16px',
                    padding: '20px 22px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '14px', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '16px', color: '#0F172A' }}>
                          {b.serviceName || b.service_name || 'Surf Session'}
                        </strong>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: '#0F766E', background: '#CCFBF1', padding: '2px 8px', borderRadius: '6px' }}>
                          {bRef}
                        </span>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: statusBadge.color, background: statusBadge.bg, padding: '2px 8px', borderRadius: '6px' }}>
                          {statusBadge.text}
                        </span>
                        {b.serviceType || b.service_type ? (
                          <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569', background: '#F1F5F9', padding: '2px 8px', borderRadius: '6px' }}>
                            {b.serviceType || b.service_type}
                          </span>
                        ) : null}
                      </div>

                      <div style={{ fontSize: '13px', color: '#475569', marginTop: '6px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                        <span>📅 {bDate}</span>
                        <span>🕐 {bTime}</span>
                        <span>👥 {b.people || b.quantity || 1} {(b.people || b.quantity || 1) === 1 ? 'person' : 'people'}</span>
                        <span>💳 {payMethod === 'upi_manual' ? 'UPI / QR' : payMethod === 'cash_at_school' ? 'Cash at School' : payMethod}</span>
                        {b.upi_utr ? <span>UTR: {b.upi_utr}</span> : null}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                        {formatMoney(bAmount, b.currency || metrics.currency)}
                      </div>
                      {!isCancelled && (
                        <div style={{ fontSize: '11.5px', fontWeight: 700, color: payStatus === 'paid' ? '#0D7C73' : '#64748B', marginTop: '2px' }}>
                          {payStatus === 'paid'
                            ? 'Paid'
                            : payStatus === 'pending_cash'
                            ? 'Due at school'
                            : payStatus === 'pending_verification'
                            ? 'Awaiting approval'
                            : ''}
                        </div>
                      )}
                      {Number(b.refundAmount || 0) > 0 && (
                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F766E', marginTop: '2px' }}>
                          Refund: {formatMoney(b.refundAmount, b.currency || metrics.currency)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions Row */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingTop: '6px', borderTop: '1px solid #F1F5F9' }}>
                    <button
                      type="button"
                      disabled={!canReschedule}
                      title={
                        canReschedule
                          ? 'Reschedule session date or time slot'
                          : isCancelled
                          ? 'Cancelled booking cannot be rescheduled'
                          : 'Reschedule disabled — School Admin must enable it'
                      }
                      onClick={() => {
                        if (!canReschedule) return;
                        if (isEditingThis) {
                          setRescheduleTargetRef(null);
                        } else {
                          setRescheduleTargetRef(bRef);
                          setConfirmCancelRef(null);
                          setRescheduleDate(extractIsoDate(bDate));
                          setRescheduleTime(b.time || b.time_str || b.timeSlot || slotTimeOptions[0] || '');
                        }
                      }}
                      style={{
                        padding: '7px 14px',
                        borderRadius: '8px',
                        border: canReschedule ? 'none' : '1px solid #CBD5E1',
                        background: canReschedule ? '#0D7C73' : '#E2E8F0',
                        color: canReschedule ? '#FFFFFF' : '#94A3B8',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        cursor: canReschedule ? 'pointer' : 'not-allowed',
                      }}
                    >
                      {isEditingThis ? 'Close' : 'Reschedule'}
                    </button>

                    {!isCancelled && (
                      confirmCancelRef === bRef ? (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 8px', borderRadius: '8px', background: '#FEF2F2', border: '1px solid #FECACA' }}>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: '#991B1B' }}>Cancel this booking?</span>
                          <button
                            type="button"
                            disabled={submittingRef === bRef}
                            onClick={() => handleCancelBooking(b)}
                            style={{
                              padding: '4px 10px',
                              borderRadius: '6px',
                              border: 'none',
                              background: '#DC2626',
                              color: '#FFFFFF',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: submittingRef === bRef ? 'wait' : 'pointer',
                            }}
                          >
                            {submittingRef === bRef ? 'Cancelling...' : 'Yes, Cancel'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelRef(null)}
                            style={{
                              padding: '4px 10px',
                              borderRadius: '6px',
                              border: '1px solid #CBD5E1',
                              background: '#FFFFFF',
                              color: '#334155',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Keep
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={submittingRef === bRef}
                          onClick={() => {
                            setRescheduleTargetRef(null);
                            setConfirmCancelRef(bRef);
                          }}
                          style={{
                            padding: '7px 14px',
                            borderRadius: '8px',
                            border: '1px solid #FECACA',
                            background: '#FEF2F2',
                            color: '#DC2626',
                            fontSize: '12.5px',
                            fontWeight: 700,
                            cursor: submittingRef === bRef ? 'wait' : 'pointer',
                          }}
                        >
                          Cancel Booking
                        </button>
                      )
                    )}

                    {schSlug && bRef && (
                      <button
                        type="button"
                        onClick={() => navigate(`/book/${schSlug}/manage/${bRef}`)}
                        style={{
                          padding: '7px 14px',
                          borderRadius: '8px',
                          border: '1px solid #CBD5E1',
                          background: '#FFFFFF',
                          color: '#334155',
                          fontSize: '12.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Manage Details →
                      </button>
                    )}
                  </div>

                  {/* Inline Reschedule Form */}
                  {isEditingThis && canReschedule && (
                    <form
                      onSubmit={(e) => handleRescheduleSubmit(e, b)}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-end',
                        gap: '10px',
                        flexWrap: 'wrap',
                        padding: '12px 14px',
                        background: '#F8FAFC',
                        borderRadius: '12px',
                        border: '1px solid #CBD5E1',
                      }}
                    >
                      <div style={{ flex: '1 1 160px' }}>
                        <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>
                          New Date
                        </label>
                        <input
                          type="date"
                          required
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          style={{
                            width: '100%',
                            padding: '8px 10px',
                            borderRadius: '8px',
                            border: '1px solid #CBD5E1',
                            fontSize: '13px',
                            background: '#FFFFFF',
                          }}
                        />
                      </div>

                      <div style={{ flex: '1 1 190px' }}>
                        <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>
                          New Time Slot
                        </label>
                        {slotTimeOptions.length > 0 ? (
                          <select
                            value={rescheduleTime}
                            onChange={(e) => setRescheduleTime(e.target.value)}
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              borderRadius: '8px',
                              border: '1px solid #CBD5E1',
                              fontSize: '13px',
                              background: '#FFFFFF',
                            }}
                          >
                            {!slotTimeOptions.includes(rescheduleTime) && rescheduleTime ? (
                              <option value={rescheduleTime}>{rescheduleTime}</option>
                            ) : null}
                            {slotTimeOptions.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            placeholder="e.g. 06:30 AM (120m)"
                            value={rescheduleTime}
                            onChange={(e) => setRescheduleTime(e.target.value)}
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              borderRadius: '8px',
                              border: '1px solid #CBD5E1',
                              fontSize: '13px',
                              background: '#FFFFFF',
                            }}
                          />
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={submittingRef === bRef}
                        style={{
                          padding: '9px 16px',
                          borderRadius: '8px',
                          border: 'none',
                          background: '#0D7C73',
                          color: '#FFFFFF',
                          fontSize: '13px',
                          fontWeight: 700,
                          cursor: submittingRef === bRef ? 'wait' : 'pointer',
                        }}
                      >
                        {submittingRef === bRef ? 'Saving...' : 'Save Reschedule'}
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
        </div>
      </main>
    </div>
  );
}
