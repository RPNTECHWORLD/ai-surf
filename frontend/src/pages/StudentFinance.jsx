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

const parseAdvanceInfo = (notes) => {
  const txt = String(notes || '');
  const balMatch = txt.match(/Balance Due:\s*₹([0-9.,]+)/i);
  const totMatch = txt.match(/Total:\s*₹([0-9.,]+)/i);
  const advMatch = txt.match(/Advance Paid:\s*₹([0-9.,]+)/i);
  const balanceDue = balMatch ? parseFloat(balMatch[1].replace(/,/g, '')) : 0;
  const totalAmount = totMatch ? parseFloat(totMatch[1].replace(/,/g, '')) : 0;
  const advancePaid = advMatch ? parseFloat(advMatch[1].replace(/,/g, '')) : 0;
  return {
    balanceDue: Number.isNaN(balanceDue) ? 0 : balanceDue,
    totalAmount: Number.isNaN(totalAmount) ? 0 : totalAmount,
    advancePaid: Number.isNaN(advancePaid) ? 0 : advancePaid,
    isBalanceUpiPending: /Balance (UPI|Cash) Pending/i.test(txt),
    isBalanceCashPending: /Balance Cash Pending/i.test(txt),
  };
};

const loadRazorpayScript = () =>
  new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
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
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

const parseCutoffHours = (cutoffText, fallbackHours = 2) => {
  const s = String(cutoffText || '').toLowerCase();
  const m = s.match(/(\d+(?:\.\d+)?)\s*(min|minute|minutes|hr|hrs|hour|hours|h|day|days|d)\b/);
  if (!m) return fallbackHours;
  const val = parseFloat(m[1]);
  if (Number.isNaN(val) || val < 0) return fallbackHours;
  if (m[2].startsWith('min')) return val / 60;
  if (m[2].startsWith('d')) return val * 24;
  return val;
};

const getBookingStartTimestamp = (dateRaw, timeRaw) => {
  const dStr = String(dateRaw || '').trim();
  let y, mo, d;
  const isoMatch = dStr.match(/(\d{4})-(\d{2})-(\d{2})/);
  const dmyMatch = dStr.match(/(\d{2})-(\d{2})-(\d{4})/);
  if (isoMatch) {
    y = Number(isoMatch[1]); mo = Number(isoMatch[2]); d = Number(isoMatch[3]);
  } else if (dmyMatch) {
    d = Number(dmyMatch[1]); mo = Number(dmyMatch[2]); y = Number(dmyMatch[3]);
  } else {
    return null;
  }

  let hours = 6;
  let minutes = 30;
  const tStr = String(timeRaw || '').trim();
  const tMatch = tStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (tMatch) {
    hours = Number(tMatch[1]);
    minutes = Number(tMatch[2]);
    const med = tMatch[3] ? tMatch[3].toUpperCase() : '';
    if (med === 'PM' && hours < 12) hours += 12;
    if (med === 'AM' && hours === 12) hours = 0;
  }
  const dt = new Date(y, mo - 1, d, hours, minutes, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt.getTime();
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

const downloadBookingReceipt = (b, advInfo, currentUser) => {
  const ref = b.ref || b.booking_ref || 'BOOKING';
  const peopleCount = b.people || 1;
  const studentName = b.guestName || b.guest_name || currentUser?.name || currentUser?.full_name || 'Student';
  const studentEmail = b.guestEmail || b.guest_email || currentUser?.email || '';
  const balanceDue = advInfo?.balanceDue > 0 ? advInfo.balanceDue : 0;

  const receiptText = [
    `ATHNEXLIVE BOOKING RECEIPT`,
    `==========================`,
    `Booking Reference: ${ref}`,
    `Academy: ${b.school_name || 'Surf School'}`,
    `Date: ${b.date || b.date_str || 'Not set'}`,
    `Time Slot: ${b.time || b.time_str || 'Flexible'}`,
    `Student: ${studentName}${studentEmail ? ` (${studentEmail})` : ''}`,
    `Service: ${b.serviceType || b.service_type || 'Session'} - ${b.serviceName || b.service_name || 'Surf Booking'} (${peopleCount}x)`,
    `Payment Method: ${formatLabel(b.paymentMethod)}`,
    b.upi_utr ? `UTR / Ref: ${b.upi_utr}` : null,
    `Payment Status: ${formatLabel(b.payment_status)}`,
    `Booking Status: ${formatLabel(b.status)}`,
    `Amount Paid: ${formatCurrency(b.amount, b.currency)}`,
    `Balance Due: ${formatCurrency(balanceDue, b.currency)}`,
    b.notes ? `Details: ${b.notes}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const blob = new Blob([receiptText], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Receipt-${ref}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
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

  // Active inline action panel: { ref, mode: 'reschedule' | 'cancel' | 'pay_balance' }
  const [activePanel, setActivePanel] = useState(null);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [submittingRef, setSubmittingRef] = useState('');
  const [balancePayConfig, setBalancePayConfig] = useState(null);
  const [balancePayMethod, setBalancePayMethod] = useState('upi'); // 'upi' | 'cash'
  const [balanceUpiUtr, setBalanceUpiUtr] = useState('');

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3800);
  };

  const handleDownloadReceipt = (booking) => {
    const rRef = booking.ref || booking.booking_ref || 'RECEIPT';
    const rGuest = booking.guestName || booking.guest_name || booking.student_name || user?.name || user?.full_name || 'Guest';
    const rCurrency = (booking.currency || 'INR').toUpperCase();
    const totalPaid = Number(booking.amount ?? booking.total ?? 0);
    const refundedAmount = Number(booking.refundAmount ?? booking.refund_amount ?? 0);
    const processingFee = Number((totalPaid * 0.03).toFixed(2));
    const netIncome = Math.max(0, totalPaid - refundedAmount - processingFee);
    const receiptText = `RECEIPT ${rRef}\nGuest: ${rGuest}\nTotal Paid: ${rCurrency} ${totalPaid.toFixed(2)}\nRefunded: ${rCurrency} ${refundedAmount.toFixed(2)}\nNet Income: ${rCurrency} ${netIncome.toFixed(2)}`;
    const blob = new Blob([receiptText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Payment-${rRef}.txt`;
    a.click();
    URL.revokeObjectURL(url);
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

  const handlePayBalanceNow = async (b, balanceDue) => {
    const ref = b.ref || b.booking_ref;
    if (!balanceDue || balanceDue <= 0) return;

    setSubmittingRef(ref);
    try {
      const cfgParams = new URLSearchParams();
      if (b.school_id) cfgParams.set('school_id', String(b.school_id));
      if (b.school_name) cfgParams.set('school_name', b.school_name);
      const cfgRes = await fetch(`${API}/api/public/payment-config?${cfgParams.toString()}`);
      const cfg = cfgRes.ok ? await cfgRes.json() : null;

      if (!cfg || !cfg.configured || cfg.mode === 'none') {
        showToast('School payment gateway is not configured yet. Please pay at the school desk.', 'error');
        setSubmittingRef('');
        return;
      }

      if (cfg.mode === 'upi_manual' || cfg.mode === 'cash') {
        setBalancePayConfig(cfg);
        setBalancePayMethod(cfg.mode === 'upi_manual' ? 'upi' : 'cash');
        setBalanceUpiUtr('');
        setActivePanel({ ref, mode: 'pay_balance' });
        setSubmittingRef('');
        return;
      }

      if (cfg.mode === 'instamojo') {
        const reqRes = await fetch(`${API}/api/public/instamojo/create-request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            school_id: b.school_id || null,
            school_name: b.school_name || '',
            service_name: `Balance ${ref}`,
            amount: balanceDue,
            currency: b.currency || 'INR',
            customer_name: b.customerName || user?.name || '',
            customer_email: b.customerEmail || user?.email || '',
            customer_phone: b.customerPhone || '',
            booking_ref: ref,
            for_balance: true,
            redirect_url: `${window.location.origin}${window.location.pathname}`,
          }),
        });
        const reqData = await reqRes.json().catch(() => ({}));
        if (!reqRes.ok || !reqData?.longurl || !reqData?.payment_request_id) {
          throw new Error(reqData?.detail || 'Could not initiate Instamojo balance payment');
        }
        const loadedIm = await loadInstamojoScript();
        if (loadedIm && window.Instamojo) {
          window.Instamojo.configure({
            handlers: {
              onSuccess: async (imResp) => {
                try {
                  const payId = imResp?.paymentId || imResp?.payment_id || '';
                  const verifyRes = await fetch(`${API}/api/public/bookings/${encodeURIComponent(ref)}/pay-balance`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      payment_method: 'instamojo',
                      amount: balanceDue,
                      payment_request_id: reqData.payment_request_id,
                      payment_id: payId,
                    }),
                  });
                  const verifyData = await verifyRes.json().catch(() => ({}));
                  if (!verifyRes.ok) throw new Error(verifyData?.detail || 'Verification failed');
                  if (verifyData?.booking) {
                    setBookings((prev) => prev.map((item) => ((item.ref || item.booking_ref) === ref ? verifyData.booking : item)));
                  }
                  setActivePanel(null);
                  showToast(`Balance of ${formatCurrency(balanceDue, b.currency)} paid via Instamojo!`);
                } catch (err) {
                  showToast(err.message || 'Instamojo balance verification failed.', 'error');
                } finally {
                  setSubmittingRef('');
                }
              },
              onFailure: () => {
                showToast('Instamojo payment failed.', 'error');
                setSubmittingRef('');
              },
              onClose: () => setSubmittingRef(''),
            },
          });
          window.Instamojo.open(reqData.longurl);
        } else {
          window.location.href = reqData.longurl;
        }
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        showToast('Could not load Razorpay checkout. Please try again.', 'error');
        setSubmittingRef('');
        return;
      }

      const orderRes = await fetch(`${API}/api/public/razorpay/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_id: b.school_id || null,
          school_name: b.school_name || '',
          amount: balanceDue,
          currency: b.currency || 'INR',
          booking_ref: `${ref}-BAL`,
        }),
      });
      const orderData = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok || !orderData?.order_id) {
        throw new Error(orderData?.detail || 'Could not create Razorpay order');
      }

      const rzp = new window.Razorpay({
        key: orderData.key_id || cfg.razorpay_key_id,
        amount: orderData.amount,
        currency: orderData.currency || b.currency || 'INR',
        name: b.school_name || 'Surf School',
        description: `Balance payment for ${ref}`,
        order_id: orderData.order_id,
        prefill: {
          name: b.customerName || user?.name || '',
          email: b.customerEmail || user?.email || '',
          contact: b.customerPhone || '',
        },
        theme: { color: '#0F766E' },
        modal: {
          ondismiss: () => setSubmittingRef(''),
        },
        handler: async (response) => {
          try {
            const verifyRes = await fetch(`${API}/api/public/bookings/${encodeURIComponent(ref)}/pay-balance`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                payment_method: 'razorpay',
                amount: balanceDue,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes.json().catch(() => ({}));
            if (!verifyRes.ok) throw new Error(verifyData?.detail || 'Verification failed');
            if (verifyData?.booking) {
              setBookings((prev) => prev.map((item) => ((item.ref || item.booking_ref) === ref ? verifyData.booking : item)));
            }
            setActivePanel(null);
            showToast(`Balance of ${formatCurrency(balanceDue, b.currency)} paid successfully!`);
          } catch (err) {
            showToast(err.message || 'Balance payment verification failed.', 'error');
          } finally {
            setSubmittingRef('');
          }
        },
      });
      rzp.open();
    } catch (err) {
      showToast(err.message || 'Could not initiate balance payment.', 'error');
      setSubmittingRef('');
    }
  };

  const handleSubmitBalanceCash = async (e, b, balanceDue) => {
    e.preventDefault();
    const ref = b.ref || b.booking_ref;
    setSubmittingRef(ref);
    try {
      const res = await fetch(`${API}/api/public/bookings/${encodeURIComponent(ref)}/pay-balance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payment_method: 'cash',
          amount: balanceDue,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.detail || 'Could not submit Cash at school request.');
      if (data?.booking) {
        setBookings((prev) => prev.map((item) => ((item.ref || item.booking_ref) === ref ? data.booking : item)));
      }
      setActivePanel(null);
      setBalanceUpiUtr('');
      showToast('Cash at school balance request submitted! Awaiting school approval.');
    } catch (err) {
      showToast(err.message || 'Failed to submit Cash at school request.', 'error');
    } finally {
      setSubmittingRef('');
    }
  };

  const handleSubmitBalanceUpi = async (e, b, balanceDue) => {
    e.preventDefault();
    const ref = b.ref || b.booking_ref;
    if (!balanceUpiUtr.trim()) {
      showToast('Please enter the UPI UTR / Reference ID.', 'error');
      return;
    }
    setSubmittingRef(ref);
    try {
      const res = await fetch(`${API}/api/public/bookings/${encodeURIComponent(ref)}/pay-balance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payment_method: 'upi_manual',
          amount: balanceDue,
          upi_utr: balanceUpiUtr.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.detail || 'Could not submit UPI balance request.');
      if (data?.booking) {
        setBookings((prev) => prev.map((item) => ((item.ref || item.booking_ref) === ref ? data.booking : item)));
      }
      setActivePanel(null);
      setBalanceUpiUtr('');
      showToast('Balance UPI payment submitted! Awaiting school verification.');
    } catch (err) {
      showToast(err.message || 'Failed to submit UPI balance.', 'error');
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

      <main style={{ maxWidth: '1160px', margin: '0 auto', padding: '92px 24px 60px' }}>
        {/* Page Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '22px' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: '#0F172A' }}>My Purchases &amp; Bookings</h1>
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

          <div
            onClick={() => setFilterTab('paid')}
            style={{
              background: '#FFFFFF',
              border: filterTab === 'paid' ? '1.5px solid #0F766E' : '1px solid #E2E8F0',
              borderRadius: '14px',
              padding: '18px 20px',
              cursor: 'pointer',
              transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
              boxShadow: filterTab === 'paid' ? '0 0 0 3px rgba(15, 118, 110, 0.1)' : 'none',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Active Bookings</div>
            <div style={{ fontSize: '26px', fontWeight: 800, color: '#0F172A', marginTop: '6px' }}>{summary.activeCount}</div>
            <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>Upcoming confirmed sessions</div>
          </div>

          <div
            onClick={() => setFilterTab('pending')}
            style={{
              background: '#FFFFFF',
              border: filterTab === 'pending' ? '1.5px solid #B45309' : '1px solid #E2E8F0',
              borderRadius: '14px',
              padding: '18px 20px',
              cursor: 'pointer',
              transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
              boxShadow: filterTab === 'pending' ? '0 0 0 3px rgba(180, 83, 9, 0.1)' : 'none',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Pending Verification</div>
            <div style={{ fontSize: '26px', fontWeight: 800, color: '#B45309', marginTop: '6px' }}>{summary.pendingCount}</div>
            <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>{formatCurrency(summary.pendingAmount)} awaiting approval</div>
          </div>

          <div
            onClick={() => setFilterTab('cancelled')}
            style={{
              background: '#FFFFFF',
              border: filterTab === 'cancelled' ? '1.5px solid #B91C1C' : '1px solid #E2E8F0',
              borderRadius: '14px',
              padding: '18px 20px',
              cursor: 'pointer',
              transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
              boxShadow: filterTab === 'cancelled' ? '0 0 0 3px rgba(185, 28, 28, 0.1)' : 'none',
            }}
          >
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
              const isPayingBalance = activePanel?.ref === ref && activePanel?.mode === 'pay_balance';
              const advInfo = parseAdvanceInfo(b.notes);
              const hasBalanceDue = !isCancelled && advInfo.balanceDue > 0;
              const matchedSchool = schools.find(
                (sc) => (b.school_id && String(sc.id) === String(b.school_id)) ||
                  (b.school_name && String(sc.name || '').trim().toLowerCase() === String(b.school_name).trim().toLowerCase())
              );
              const svcList = Array.isArray(matchedSchool?.services)
                ? matchedSchool.services
                : (() => {
                    try {
                      const raw = matchedSchool?.services_json || matchedSchool?.booking_services_json;
                      const parsed = raw ? JSON.parse(raw) : [];
                      return Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.services) ? parsed.services : []);
                    } catch {
                      return [];
                    }
                  })();
              const bSvcName = String(b.serviceName || b.service_name || '').toLowerCase();
              const matchedSvc = svcList.find((sv) => {
                const svName = String(sv?.name || sv?.title || '').trim().toLowerCase();
                return svName && bSvcName.includes(svName);
              });
              const cutoffLabel = matchedSvc?.bookingCutoff || matchedSvc?.booking_cutoff || '2 hours before start';
              const cutoffHours = parseCutoffHours(cutoffLabel, 2);
              const cancellationLabel = matchedSvc?.cancellation || 'Free until 24h before';
              const cancelHours = parseCutoffHours(cancellationLabel, 24);
              const sessionStartTs = getBookingStartTimestamp(b.date || b.date_str, b.time || b.time_str);
              const isPastCutoff = !isCancelled && sessionStartTs !== null && Date.now() >= sessionStartTs - cutoffHours * 3600000;
              const isPastCancellation = !isCancelled && sessionStartTs !== null && Date.now() >= sessionStartTs - cancelHours * 3600000;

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
                        {!isCancelled && advInfo.isBalanceUpiPending && (
                          <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 9px', borderRadius: '999px', background: '#FFFBEB', color: '#B45309', border: '1px solid #FDE68A' }}>
                            Balance: Pending Verification
                          </span>
                        )}
                      </div>
                      <h3 style={{ margin: '0 0 4px', fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>
                        {b.serviceType || b.service_type || 'Session'} · {String(b.serviceName || b.service_name || 'Surf Booking').replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3-$2-$1')}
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
                        <strong style={{ color: '#0F172A' }}>{String(b.date || b.date_str || 'Not set').replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3-$2-$1')}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748B', fontWeight: 600 }}>Time Slot: </span>
                        <strong style={{ color: '#0F172A' }}>{b.time || b.time_str || 'Flexible'}</strong>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => handleDownloadReceipt(b)}
                        style={{
                          padding: '8px 14px',
                          borderRadius: '8px',
                          border: '1px solid #CBD5E1',
                          background: '#FFFFFF',
                          color: '#0F172A',
                          fontSize: '12.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Download Receipt
                      </button>
                      {!isCancelled && (
                        <>
                          {hasBalanceDue && (
                            <button
                              type="button"
                              disabled={submittingRef === ref}
                              onClick={() => handlePayBalanceNow(b, advInfo.balanceDue)}
                              style={{
                                padding: '8px 16px',
                                borderRadius: '8px',
                                border: 'none',
                                background: '#0F766E',
                                color: '#FFFFFF',
                                fontSize: '12.5px',
                                fontWeight: 700,
                                cursor: submittingRef === ref ? 'wait' : 'pointer',
                                boxShadow: '0 2px 6px rgba(15, 118, 110, 0.25)',
                              }}
                            >
                              {submittingRef === ref ? 'Processing...' : `Pay Now (${formatCurrency(advInfo.balanceDue, b.currency)})`}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isPastCutoff}
                            title={isPastCutoff ? `Slot change closed (${cutoffLabel})` : 'Change date or time slot'}
                            onClick={() => {
                              if (isPastCutoff) return;
                              openReschedulePanel(b);
                            }}
                            style={{
                              padding: '8px 14px',
                              borderRadius: '8px',
                              border: isPastCutoff ? '1px solid #CBD5E1' : '1px solid #0F766E',
                              background: isPastCutoff ? '#F1F5F9' : (isRescheduling ? '#0F766E' : '#FFFFFF'),
                              color: isPastCutoff ? '#94A3B8' : (isRescheduling ? '#FFFFFF' : '#0F766E'),
                              fontSize: '12.5px',
                              fontWeight: 700,
                              cursor: isPastCutoff ? 'not-allowed' : 'pointer',
                            }}
                          >
                            Change Date / Slot
                          </button>
                          <button
                            type="button"
                            disabled={isPastCancellation}
                            title={isPastCancellation ? `Cancellation closed (${cancellationLabel})` : 'Cancel this booking'}
                            onClick={() => {
                              if (isPastCancellation) return;
                              openCancelPanel(b);
                            }}
                            style={{
                              padding: '8px 14px',
                              borderRadius: '8px',
                              border: isPastCancellation ? '1px solid #CBD5E1' : '1px solid #FECACA',
                              background: isPastCancellation ? '#F1F5F9' : (isCancelling ? '#B91C1C' : '#FEF2F2'),
                              color: isPastCancellation ? '#94A3B8' : (isCancelling ? '#FFFFFF' : '#B91C1C'),
                              fontSize: '12.5px',
                              fontWeight: 700,
                              cursor: isPastCancellation ? 'not-allowed' : 'pointer',
                            }}
                          >
                            Cancel Booking
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {b.notes && (
                    <div style={{ marginTop: '10px', fontSize: '12.5px', color: '#475569' }}>
                      <strong>Details:</strong> {String(b.notes).replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3-$2-$1')}
                    </div>
                  )}

                  {!isCancelled && advInfo.isBalanceUpiPending && (
                    <div style={{ marginTop: '10px', padding: '10px 14px', borderRadius: '8px', background: '#FFFBEB', border: '1px solid #FDE68A', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '13px', color: '#92400E', fontWeight: 700 }}>
                      <span>
                        Balance payment submitted via UPI — awaiting school verification.
                      </span>
                      <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#B45309', background: '#FEF3C7', border: '1px solid #FDE68A', padding: '3px 10px', borderRadius: '999px' }}>
                        Pending Approval
                      </span>
                    </div>
                  )}

                  {hasBalanceDue && (
                    <div style={{ marginTop: '10px', padding: '10px 14px', borderRadius: '8px', background: '#FFFBEB', border: '1px solid #FDE68A', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '13px', color: '#92400E', fontWeight: 700 }}>
                      <span>
                        Advance Paid: {formatCurrency(b.amount, b.currency)} · Remaining Balance Due: {formatCurrency(advInfo.balanceDue, b.currency)}
                      </span>
                      <button
                        type="button"
                        disabled={submittingRef === ref}
                        onClick={() => handlePayBalanceNow(b, advInfo.balanceDue)}
                        style={{ padding: '6px 14px', borderRadius: '7px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        {submittingRef === ref ? 'Processing...' : `Pay Now (${formatCurrency(advInfo.balanceDue, b.currency)}) →`}
                      </button>
                    </div>
                  )}

                  {isPayingBalance && balancePayConfig && (
                    <form
                      onSubmit={(e) =>
                        balancePayMethod === 'cash'
                          ? handleSubmitBalanceCash(e, b, advInfo.balanceDue)
                          : handleSubmitBalanceUpi(e, b, advInfo.balanceDue)
                      }
                      style={{
                        marginTop: '14px',
                        padding: '16px',
                        borderRadius: '12px',
                        background: '#FFFBEB',
                        border: '1px solid #FDE68A',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{ fontSize: '14px', fontWeight: 800, color: '#92400E' }}>
                          {balancePayMethod === 'cash'
                            ? `Pay Remaining Balance in Cash at School (${formatCurrency(advInfo.balanceDue, b.currency)})`
                            : `Pay Remaining Balance via UPI (${formatCurrency(advInfo.balanceDue, b.currency)})`}
                        </div>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {balancePayConfig.mode === 'upi_manual' && (
                            <button
                              type="button"
                              onClick={() => setBalancePayMethod('upi')}
                              style={{
                                padding: '5px 12px',
                                borderRadius: '999px',
                                border: balancePayMethod === 'upi' ? '1.5px solid #0F766E' : '1px solid #CBD5E1',
                                background: balancePayMethod === 'upi' ? '#ECFDF5' : '#FFFFFF',
                                color: balancePayMethod === 'upi' ? '#0F766E' : '#475569',
                                fontSize: '12px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              UPI QR
                            </button>
                          )}
                          {(balancePayConfig.cash_enabled || balancePayConfig.mode === 'cash') && (
                            <button
                              type="button"
                              onClick={() => setBalancePayMethod('cash')}
                              style={{
                                padding: '5px 12px',
                                borderRadius: '999px',
                                border: balancePayMethod === 'cash' ? '1.5px solid #0F766E' : '1px solid #CBD5E1',
                                background: balancePayMethod === 'cash' ? '#ECFDF5' : '#FFFFFF',
                                color: balancePayMethod === 'cash' ? '#0F766E' : '#475569',
                                fontSize: '12px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              💵 Cash at School
                            </button>
                          )}
                        </div>
                      </div>

                      {balancePayMethod === 'cash' ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <div style={{ fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
                            Please pay the remaining balance of <strong>{formatCurrency(advInfo.balanceDue, b.currency)}</strong> in cash at the school desk. Your request will be sent to the school for approval.
                          </div>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                              type="submit"
                              disabled={submittingRef === ref}
                              style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                            >
                              {submittingRef === ref ? 'Submitting...' : 'Submit Cash at School →'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setActivePanel(null)}
                              style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#475569', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                          {(balancePayConfig.upi_qr_url || balancePayConfig.upi_id) && (
                            <img
                              src={
                                balancePayConfig.upi_qr_url ||
                                `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(`upi://pay?pa=${balancePayConfig.upi_id}&pn=${b.school_name || 'Surf School'}&am=${advInfo.balanceDue.toFixed(2)}&cu=${b.currency || 'INR'}`)}`
                              }
                              alt="School UPI QR"
                              style={{ width: '120px', height: '120px', borderRadius: '10px', border: '1px solid #FDE68A', background: '#FFFFFF', objectFit: 'contain' }}
                            />
                          )}
                          <div style={{ flex: 1, minWidth: '200px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {balancePayConfig.upi_id && (
                              <div style={{ fontSize: '13px', color: '#0F172A' }}>
                                UPI ID: <strong style={{ color: '#0F766E' }}>{balancePayConfig.upi_id}</strong>
                              </div>
                            )}
                            <input
                              type="text"
                              value={balanceUpiUtr}
                              onChange={(e) => setBalanceUpiUtr(e.target.value)}
                              placeholder="Enter 12-digit UPI UTR / Reference ID"
                              required
                              style={{ padding: '9px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#FFFFFF', fontSize: '13px' }}
                            />
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button
                                type="submit"
                                disabled={submittingRef === ref}
                                style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                              >
                                {submittingRef === ref ? 'Submitting...' : 'Submit Balance UPI →'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setActivePanel(null)}
                                style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#475569', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </form>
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

                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
