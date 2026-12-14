import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Sidebar from '../components/Sidebar';

const API = import.meta.env.VITE_API_URL || '';

const getStoredUser = () => {
  try {
    return JSON.parse(sessionStorage.getItem('user') || localStorage.getItem('user') || 'null');
  } catch {
    return null;
  }
};

const formatCurrency = (amount, currency = 'INR') => {
  const num = Number(amount || 0);
  const sym = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : currency === 'AUD' ? 'A$' : '₹';
  return `${sym}${num.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
};

const toIsoDateInput = (rawDate) => {
  if (!rawDate) return '';
  const s = String(rawDate).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
};

const getTodayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const statusBadgeStyle = (status) => {
  const s = (status || '').toLowerCase();
  if (s === 'confirmed' || s === 'paid') {
    return { bg: '#ECFDF5', color: '#047857', border: '#A7F3D0' };
  }
  if (s === 'pending_approval' || s === 'pending_verification' || s === 'pending') {
    return { bg: '#FFFBEB', color: '#B45309', border: '#FDE68A' };
  }
  if (s === 'cancelled' || s === 'rejected') {
    return { bg: '#FEF2F2', color: '#B91C1C', border: '#FECACA' };
  }
  return { bg: '#F1F5F9', color: '#475569', border: '#CBD5E1' };
};

const formatLabel = (val) => {
  const s = (val || '').toLowerCase();
  if (s === 'pending_verification') return 'Pending Verification';
  if (s === 'pending_approval') return 'Pending Approval';
  if (s === 'upi_manual') return 'Direct UPI';
  if (s === 'pending_refund') return 'Refund Processing';
  if (!val) return '—';
  return String(val).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

export default function StudentFinance() {
  const [user, setUser] = useState(getStoredUser);
  const [studentId, setStudentId] = useState(user?.student_id || null);
  const [bookings, setBookings] = useState([]);
  const [schools, setSchools] = useState([]);
  const [slotsBySchool, setSlotsBySchool] = useState({});
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'paid' | 'pending' | 'cancelled'
  const [toast, setToast] = useState(null);

  // Active inline action panel: { ref, mode: 'reschedule' | 'cancel' }
  const [activePanel, setActivePanel] = useState(null);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [submittingRef, setSubmittingRef] = useState('');

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3800);
  };

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const currentUser = getStoredUser();
      setUser(currentUser);
      let sid = currentUser?.student_id || null;

      if (!sid && currentUser?.email) {
        try {
          const meRes = await fetch(`${API}/api/students/me?email=${encodeURIComponent(currentUser.email.trim().toLowerCase())}`);
          if (meRes.ok) {
            const meData = await meRes.json();
            if (meData?.id) sid = meData.id;
          }
        } catch {
          // ignore
        }
      }

      setStudentId(sid);
      if (!sid) {
        setBookings([]);
        return;
      }

      const [bkRes, schRes] = await Promise.all([
        fetch(`${API}/api/students/${encodeURIComponent(sid)}/public-bookings`),
        fetch(`${API}/api/schools`).catch(() => null),
      ]);

      if (bkRes.ok) {
        const bkData = await bkRes.json();
        setBookings(Array.isArray(bkData?.bookings) ? bkData.bookings : []);
      }
      if (schRes && schRes.ok) {
        const schData = await schRes.json();
        setSchools(Array.isArray(schData) ? schData : []);
      }
    } catch (err) {
      console.error('Failed to load student finance bookings:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const loadSchoolSlots = async (booking) => {
    const key = String(booking.school_id || booking.school_name || '');
    if (!key || slotsBySchool[key]) return;

    let schId = booking.school_id;
    let schName = booking.school_name || '';
    if (!schId && schName && schools.length > 0) {
      const matched = schools.find((s) => (s.name || '').toLowerCase().trim() === schName.toLowerCase().trim());
      if (matched) schId = matched.id;
    }

    const params = new URLSearchParams();
    if (schId) params.set('school_id', String(schId));
    if (schName) params.set('school_name', schName);
    if (!params.toString()) return;

    try {
      const res = await fetch(`${API}/api/session-slots?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const activeSlots = Array.isArray(data?.slots)
          ? data.slots.filter((s) => s.active !== false)
          : [];
        setSlotsBySchool((prev) => ({ ...prev, [key]: activeSlots }));
      }
    } catch {
      // ignore
    }
  };

  const openReschedulePanel = (b) => {
    const ref = b.ref || b.booking_ref;
    if (activePanel?.ref === ref && activePanel?.mode === 'reschedule') {
      setActivePanel(null);
      return;
    }
    setActivePanel({ ref, mode: 'reschedule' });
    setNewDate(toIsoDateInput(b.date || b.date_str) || getTodayIso());
    setNewTime(b.time || b.time_str || '');
    loadSchoolSlots(b);
  };

  const openCancelPanel = (b) => {
    const ref = b.ref || b.booking_ref;
    if (activePanel?.ref === ref && activePanel?.mode === 'cancel') {
      setActivePanel(null);
      return;
    }
    setActivePanel({ ref, mode: 'cancel' });
    setCancelReason('');
  };

  const handleConfirmReschedule = async (e, b) => {
    e.preventDefault();
    const ref = b.ref || b.booking_ref;
    if (!newDate) {
      showToast('Please select a new date.', 'error');
      return;
    }
    if (!newTime.trim()) {
      showToast('Please select or enter a time slot.', 'error');
      return;
    }

    setSubmittingRef(ref);
    try {
      const oldDate = b.date || b.date_str || 'N/A';
      const oldTime = b.time || b.time_str || 'N/A';
      const res = await fetch(`${API}/api/school/bookings/${encodeURIComponent(ref)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: newDate,
          time: newTime.trim(),
          activity_note: `Student rescheduled from ${oldDate} (${oldTime}) to ${newDate} (${newTime.trim()})`,
        }),
      });
      if (!res.ok) throw new Error('Update failed');
      const data = await res.json();
      if (data?.booking) {
        setBookings((prev) => prev.map((item) => ((item.ref || item.booking_ref) === ref ? data.booking : item)));
      }
      setActivePanel(null);
      showToast(`Booking ${ref} updated to ${newDate} · ${newTime.trim()}`);
    } catch {
      showToast('Could not update booking date/slot. Please try again.', 'error');
    } finally {
      setSubmittingRef('');
    }
  };

  const handleConfirmCancel = async (b) => {
    const ref = b.ref || b.booking_ref;
    const isPaid = (b.payment_status || '').toLowerCase() === 'paid';
    const refundAmt = isPaid ? Number(b.amount || 0) : 0;

    setSubmittingRef(ref);
    try {
      const res = await fetch(`${API}/api/school/bookings/${encodeURIComponent(ref)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'cancelled',
          refundAmount: refundAmt,
          refundStatus: isPaid ? 'pending_refund' : 'none',
          activity_note: `Cancelled by student${cancelReason.trim() ? `: ${cancelReason.trim()}` : ''}`,
        }),
      });
      if (!res.ok) throw new Error('Cancel failed');
      const data = await res.json();
      if (data?.booking) {
        setBookings((prev) => prev.map((item) => ((item.ref || item.booking_ref) === ref ? data.booking : item)));
      }
      setActivePanel(null);
      showToast(
        isPaid
          ? `Booking ${ref} cancelled. Refund of ${formatCurrency(refundAmt, b.currency)} initiated.`
          : `Booking ${ref} cancelled.`
      );
    } catch {
      showToast('Could not cancel booking. Please try again.', 'error');
    } finally {
      setSubmittingRef('');
    }
  };

  const summary = useMemo(() => {
    let totalPaid = 0;
    let pendingAmount = 0;
    let pendingCount = 0;
    let activeCount = 0;
    let cancelledCount = 0;
    let totalRefund = 0;

    bookings.forEach((b) => {
      const paySt = (b.payment_status || '').toLowerCase();
      const bkSt = (b.status || '').toLowerCase();
      const amt = Number(b.amount || 0);
      if (bkSt === 'cancelled') {
        cancelledCount += 1;
        totalRefund += Number(b.refundAmount || 0);
      } else {
        if (paySt === 'paid') totalPaid += amt;
        if (paySt === 'pending_verification' || bkSt === 'pending_approval') {
          pendingCount += 1;
          pendingAmount += amt;
        }
        if (bkSt === 'confirmed') activeCount += 1;
      }
    });
    return { totalPaid, pendingAmount, pendingCount, activeCount, cancelledCount, totalRefund };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const paySt = (b.payment_status || '').toLowerCase();
      const bkSt = (b.status || '').toLowerCase();
      if (filterTab === 'paid') return paySt === 'paid' && bkSt !== 'cancelled';
      if (filterTab === 'pending') return (paySt === 'pending_verification' || bkSt === 'pending_approval') && bkSt !== 'cancelled';
      if (filterTab === 'cancelled') return bkSt === 'cancelled' || paySt === 'rejected';
      return true;
    });
  }, [bookings, filterTab]);

  return (
    <div style={{ minHeight: '100vh', background: '#F8FAFC', fontFamily: "'Inter', system-ui, sans-serif", color: '#0F172A' }}>
      <Sidebar />

      {toast && (
        <div style={{
          position: 'fixed',
          top: '76px',
          right: '24px',
          zIndex: 9999,
          padding: '12px 18px',
          borderRadius: '10px',
          background: toast.type === 'error' ? '#FEF2F2' : '#ECFDF5',
          color: toast.type === 'error' ? '#B91C1C' : '#047857',
          border: `1px solid ${toast.type === 'error' ? '#FECACA' : '#A7F3D0'}`,
          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
          fontSize: '13.5px',
          fontWeight: 600,
        }}>
          {toast.msg}
        </div>
      )}

      <main style={{ maxWidth: '1160px', margin: '0 auto', padding: '28px 24px 60px' }}>
        {/* Page Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '22px' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: '#0F172A' }}>My Finance &amp; Bookings</h1>
            <p style={{ margin: '4px 0 0', fontSize: '13.5px', color: '#64748B' }}>
              View your payments, reschedule session dates or time slots, and manage cancellations.
            </p>
          </div>
          <button
            type="button"
            onClick={loadBookings}
            style={{
              padding: '9px 16px',
              borderRadius: '10px',
              border: '1px solid #CBD5E1',
              background: '#FFFFFF',
              color: '#0F172A',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            ↻ Refresh
          </button>
        </div>

        {/* Summary Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px', marginBottom: '22px' }}>
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '18px 20px' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Paid</div>
            <div style={{ fontSize: '26px', fontWeight: 800, color: '#0F766E', marginTop: '6px' }}>{formatCurrency(summary.totalPaid)}</div>
            <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>Confirmed &amp; paid bookings</div>
          </div>

          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '18px 20px' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Active Bookings</div>
            <div style={{ fontSize: '26px', fontWeight: 800, color: '#0F172A', marginTop: '6px' }}>{summary.activeCount}</div>
            <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>Upcoming confirmed sessions</div>
          </div>

          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '18px 20px' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Pending Verification</div>
            <div style={{ fontSize: '26px', fontWeight: 800, color: '#B45309', marginTop: '6px' }}>{summary.pendingCount}</div>
            <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>{formatCurrency(summary.pendingAmount)} awaiting approval</div>
          </div>

          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '18px 20px' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Cancelled / Refunds</div>
            <div style={{ fontSize: '26px', fontWeight: 800, color: '#B91C1C', marginTop: '6px' }}>{summary.cancelledCount}</div>
            <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>Eligible refunds: {formatCurrency(summary.totalRefund)}</div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '18px' }}>
          {[
            { id: 'all', label: `All (${bookings.length})` },
            { id: 'paid', label: 'Paid & Active' },
            { id: 'pending', label: `Pending (${summary.pendingCount})` },
            { id: 'cancelled', label: `Cancelled (${summary.cancelledCount})` },
          ].map((tab) => {
            const active = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '999px',
                  border: active ? '1px solid #0F766E' : '1px solid #CBD5E1',
                  background: active ? '#0F766E' : '#FFFFFF',
                  color: active ? '#FFFFFF' : '#334155',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Bookings List */}
        {loading ? (
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '48px', textAlign: 'center', color: '#64748B' }}>
            Loading your payments &amp; bookings...
          </div>
        ) : filteredBookings.length === 0 ? (
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '48px', textAlign: 'center' }}>
            <div style={{ fontSize: '16px', fontWeight: 700, color: '#0F172A', marginBottom: '6px' }}>No bookings or payments found</div>
            <div style={{ fontSize: '13.5px', color: '#64748B' }}>
              {studentId ? 'Your paid sessions, stays, and UPI booking requests will appear here.' : 'Could not resolve your student profile.'}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {filteredBookings.map((b) => {
              const ref = b.ref || b.booking_ref;
              const isCancelled = (b.status || '').toLowerCase() === 'cancelled';
              const payBadge = statusBadgeStyle(b.payment_status);
              const bkBadge = statusBadgeStyle(b.status);
              const schoolKey = String(b.school_id || b.school_name || '');
              const availableSlots = slotsBySchool[schoolKey] || [];
              const slotOptions = availableSlots
                .map((s) => `${s.time || s.startTime || ''}${s.duration ? ` (${s.duration}m)` : ''}`.trim())
                .filter(Boolean);
              const isRescheduling = activePanel?.ref === ref && activePanel?.mode === 'reschedule';
              const isCancelling = activePanel?.ref === ref && activePanel?.mode === 'cancel';

              return (
                <div
                  key={ref || b.id}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '16px',
                    padding: '22px 24px',
                    boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)',
                  }}
                >
                  {/* Top Row */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: '#0F766E', background: '#F0FDFA', border: '1px solid #99F6E4', padding: '3px 9px', borderRadius: '6px', letterSpacing: '0.04em' }}>
                          {ref}
                        </span>
                        <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 9px', borderRadius: '999px', background: payBadge.bg, color: payBadge.color, border: `1px solid ${payBadge.border}` }}>
                          Payment: {formatLabel(b.payment_status)}
                        </span>
                        <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 9px', borderRadius: '999px', background: bkBadge.bg, color: bkBadge.color, border: `1px solid ${bkBadge.border}` }}>
                          Status: {formatLabel(b.status)}
                        </span>
                      </div>
                      <h3 style={{ margin: '0 0 4px', fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>
                        {b.serviceType || b.service_type || 'Session'} · {b.serviceName || b.service_name || 'Surf Booking'}
                      </h3>
                      <div style={{ fontSize: '13px', color: '#64748B' }}>
                        {b.school_name || 'Surf School'} · {formatLabel(b.paymentMethod)}
                        {b.upi_utr ? ` · UTR: ${b.upi_utr}` : ''}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '22px', fontWeight: 800, color: '#0F172A' }}>
                        {formatCurrency(b.amount, b.currency)}
                      </div>
                      <div style={{ fontSize: '12px', color: '#64748B' }}>
                        {b.people || 1} {(b.people || 1) === 1 ? 'person' : 'people'}
                      </div>
                    </div>
                  </div>

                  {/* Schedule & Notes Strip */}
                  <div style={{
                    marginTop: '14px',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}>
                    <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', fontSize: '13.5px' }}>
                      <div>
                        <span style={{ color: '#64748B', fontWeight: 600 }}>Date: </span>
                        <strong style={{ color: '#0F172A' }}>{b.date || b.date_str || 'Not set'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748B', fontWeight: 600 }}>Time Slot: </span>
                        <strong style={{ color: '#0F172A' }}>{b.time || b.time_str || 'Flexible'}</strong>
                      </div>
                    </div>

                    {!isCancelled && (
                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => openReschedulePanel(b)}
                          style={{
                            padding: '8px 14px',
                            borderRadius: '8px',
                            border: '1px solid #0F766E',
                            background: isRescheduling ? '#0F766E' : '#FFFFFF',
                            color: isRescheduling ? '#FFFFFF' : '#0F766E',
                            fontSize: '12.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Change Date / Slot
                        </button>
                        <button
                          type="button"
                          onClick={() => openCancelPanel(b)}
                          style={{
                            padding: '8px 14px',
                            borderRadius: '8px',
                            border: '1px solid #FECACA',
                            background: isCancelling ? '#B91C1C' : '#FEF2F2',
                            color: isCancelling ? '#FFFFFF' : '#B91C1C',
                            fontSize: '12.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Cancel Booking
                        </button>
                      </div>
                    )}
                  </div>

                  {b.notes && (
                    <div style={{ marginTop: '10px', fontSize: '12.5px', color: '#475569' }}>
                      <strong>Details:</strong> {b.notes}
                    </div>
                  )}

                  {isCancelled && Number(b.refundAmount || 0) > 0 && (
                    <div style={{ marginTop: '10px', padding: '10px 14px', borderRadius: '8px', background: '#FEF2F2', border: '1px solid #FECACA', fontSize: '12.5px', color: '#991B1B', fontWeight: 600 }}>
                      Refund Eligible: {formatCurrency(b.refundAmount, b.currency)} · Status: {formatLabel(b.refundStatus || 'pending_refund')}
                    </div>
                  )}

                  {/* Inline Reschedule Panel */}
                  {isRescheduling && (
                    <form
                      onSubmit={(e) => handleConfirmReschedule(e, b)}
                      style={{
                        marginTop: '16px',
                        padding: '18px',
                        borderRadius: '12px',
                        background: '#F0FDFA',
                        border: '1px solid #99F6E4',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '14px',
                      }}
                    >
                      <div style={{ fontSize: '14px', fontWeight: 800, color: '#0F766E' }}>
                        Change Date &amp; Time Slot ({ref})
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                            New Date
                          </label>
                          <input
                            type="date"
                            min={getTodayIso()}
                            value={newDate}
                            onChange={(e) => setNewDate(e.target.value)}
                            required
                            style={{
                              width: '100%',
                              padding: '10px 12px',
                              borderRadius: '8px',
                              border: '1px solid #CBD5E1',
                              background: '#FFFFFF',
                              fontSize: '13.5px',
                            }}
                          />
                        </div>

                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                            New Time Slot
                          </label>
                          {slotOptions.length > 0 ? (
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                              {slotOptions.map((slotStr) => {
                                const selected = newTime === slotStr;
                                return (
                                  <button
                                    key={slotStr}
                                    type="button"
                                    onClick={() => setNewTime(slotStr)}
                                    style={{
                                      padding: '8px 12px',
                                      borderRadius: '8px',
                                      border: selected ? '1px solid #0F766E' : '1px solid #CBD5E1',
                                      background: selected ? '#0F766E' : '#FFFFFF',
                                      color: selected ? '#FFFFFF' : '#0F172A',
                                      fontSize: '12.5px',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    {slotStr}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <input
                              type="text"
                              value={newTime}
                              onChange={(e) => setNewTime(e.target.value)}
                              placeholder="e.g. 06:30 AM (120m)"
                              required
                              style={{
                                width: '100%',
                                padding: '10px 12px',
                                borderRadius: '8px',
                                border: '1px solid #CBD5E1',
                                background: '#FFFFFF',
                                fontSize: '13.5px',
                              }}
                            />
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          onClick={() => setActivePanel(null)}
                          style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#475569', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={submittingRef === ref}
                          style={{ padding: '9px 18px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                        >
                          {submittingRef === ref ? 'Saving...' : 'Confirm Date & Slot'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Inline Cancellation Panel */}
                  {isCancelling && (
                    <div
                      style={{
                        marginTop: '16px',
                        padding: '18px',
                        borderRadius: '12px',
                        background: '#FEF2F2',
                        border: '1px solid #FECACA',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px',
                      }}
                    >
                      <div style={{ fontSize: '14px', fontWeight: 800, color: '#991B1B' }}>
                        Review Cancellation ({ref})
                      </div>
                      <div style={{ fontSize: '13px', color: '#7F1D1D', lineHeight: 1.5 }}>
                        {(b.payment_status || '').toLowerCase() === 'paid'
                          ? `You paid ${formatCurrency(b.amount, b.currency)}. Cancelling this booking will initiate a refund of ${formatCurrency(b.amount, b.currency)} to your original payment method.`
                          : 'This booking is currently pending verification. Cancelling it will release your slot.'}
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#7F1D1D', marginBottom: '6px' }}>
                          Reason for cancellation (optional)
                        </label>
                        <input
                          type="text"
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                          placeholder="e.g. Travel plans changed"
                          style={{
                            width: '100%',
                            padding: '9px 12px',
                            borderRadius: '8px',
                            border: '1px solid #FECACA',
                            background: '#FFFFFF',
                            fontSize: '13px',
                          }}
                        />
                      </div>
                      <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          onClick={() => setActivePanel(null)}
                          style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#475569', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
                        >
                          Keep Booking
                        </button>
                        <button
                          type="button"
                          disabled={submittingRef === ref}
                          onClick={() => handleConfirmCancel(b)}
                          style={{ padding: '9px 18px', borderRadius: '8px', border: 'none', background: '#B91C1C', color: '#FFFFFF', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                        >
                          {submittingRef === ref ? 'Cancelling...' : 'Confirm Cancellation'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Activity Log */}
                  {Array.isArray(b.activity) && b.activity.length > 0 && (
                    <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px dashed #E2E8F0', fontSize: '12px', color: '#64748B' }}>
                      <strong style={{ color: '#475569' }}>History: </strong>
                      {b.activity.map((act, idx) => (
                        <span key={idx}>
                          {idx > 0 ? ' → ' : ''}
                          {act.text || act}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
