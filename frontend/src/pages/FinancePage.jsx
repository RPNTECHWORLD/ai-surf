import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { CURRENCY_OPTIONS, convertFromInr, useInrRates } from '../utils/currencies';

const API = import.meta.env.VITE_API_URL || '';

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

const getNextMondayLabel = () => {
  const d = new Date();
  const diff = (8 - d.getDay()) % 7 || 7;
  d.setDate(d.getDate() + diff);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};

const parseFinanceAdvanceInfo = (notes) => {
  const txt = String(notes || '');
  const balMatch = txt.match(/Balance Due:\s*₹([0-9.,]+)/i);
  const totMatch = txt.match(/Total:\s*₹([0-9.,]+)/i);
  const advMatch = txt.match(/Advance Paid:\s*₹([0-9.,]+)/i);
  const balanceDue = balMatch ? parseFloat(balMatch[1].replace(/,/g, '')) : 0;
  const totalAmount = totMatch ? parseFloat(totMatch[1].replace(/,/g, '')) : 0;
  const advancePaid = advMatch ? parseFloat(advMatch[1].replace(/,/g, '')) : 0;
  const isBalanceSettled = /Balance Paid in Full/i.test(txt);
  const isBalanceCashPending = /Balance Cash Pending/i.test(txt);
  const isBalanceUpiPending = /Balance (UPI|Cash) Pending/i.test(txt);
  const balUtrMatch = txt.match(/Balance UPI Pending\s*\(UTR:\s*([^)]+)\)/i);
  const safeBalanceDue = Number.isNaN(balanceDue) ? 0 : balanceDue;
  const safeTotalAmount = Number.isNaN(totalAmount) ? 0 : totalAmount;
  const safeAdvancePaid = Number.isNaN(advancePaid) ? 0 : advancePaid;
  const pendingBalanceAmount = isBalanceUpiPending && safeTotalAmount > safeAdvancePaid
    ? Number((safeTotalAmount - safeAdvancePaid).toFixed(2))
    : 0;
  const isAdvance = safeBalanceDue > 0 || safeAdvancePaid > 0 || isBalanceUpiPending;
  return {
    isAdvance,
    isBalanceSettled,
    isBalanceUpiPending,
    isBalanceCashPending,
    balanceUpiUtr: balUtrMatch ? balUtrMatch[1].trim() : '',
    pendingBalanceAmount,
    balanceDue: safeBalanceDue,
    totalAmount: safeTotalAmount,
    advancePaid: safeAdvancePaid,
  };
};

const formatFinanceTimeIST = (isoStr) => {
  if (!isoStr) return '';
  const s = String(isoStr).trim();
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s) && !/[Z+-]\d{2}:?\d{2}$/i.test(s) && !s.endsWith('Z')
    ? `${s}Z`
    : s;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

export default function FinancePage() {
  const navigate = useNavigate();

  const [schoolName, setSchoolName] = useState('');
  const [bookings, setBookings] = useState([]);
  const [currencyCode, setCurrencyCode] = useState('INR');
  const [savedCurrencyCode, setSavedCurrencyCode] = useState('INR');
  const [serviceFilter, setServiceFilter] = useState('All services');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  // Razorpay Gateway Configuration State
  const [rzpKeyId, setRzpKeyId] = useState('');
  const [rzpKeySecret, setRzpKeySecret] = useState('');
  const [rzpHasSecret, setRzpHasSecret] = useState(false);
  const [rzpConfigured, setRzpConfigured] = useState(false);
  const [rzpEnabled, setRzpEnabled] = useState(true);
  const [rzpSaving, setRzpSaving] = useState(false);
  const [rzpShowSecret, setRzpShowSecret] = useState(false);

  // Instamojo Gateway Configuration State
  const [imojoApiKey, setImojoApiKey] = useState('');
  const [imojoAuthToken, setImojoAuthToken] = useState('');
  const [imojoSalt, setImojoSalt] = useState('');
  const [imojoHasToken, setImojoHasToken] = useState(false);
  const [imojoHasSalt, setImojoHasSalt] = useState(false);
  const [imojoConfigured, setImojoConfigured] = useState(false);
  const [imojoEnabled, setImojoEnabled] = useState(true);
  const [imojoTestMode, setImojoTestMode] = useState(false);
  const [imojoSaving, setImojoSaving] = useState(false);
  const [imojoShowToken, setImojoShowToken] = useState(false);
  const [preferredGateway, setPreferredGateway] = useState('auto');
  const [activeGatewayMode, setActiveGatewayMode] = useState('none');

  // Direct UPI / QR Fallback State (used ONLY when Razorpay is not configured)
  const [upiId, setUpiId] = useState('');
  const [upiQrUrl, setUpiQrUrl] = useState('');
  const [upiEnabled, setUpiEnabled] = useState(true);
  const [upiConfigured, setUpiConfigured] = useState(false);
  const [upiSaving, setUpiSaving] = useState(false);
  const [upiActionRef, setUpiActionRef] = useState('');
  const [previewProofImg, setPreviewProofImg] = useState('');

  // Cash at School (Pay in Person) State
  const [cashEnabled, setCashEnabled] = useState(false);
  const [cashSaving, setCashSaving] = useState(false);

  useEffect(() => {
    const sch = getActiveSchoolName();
    setSchoolName(sch);

    if (!sch) return;
    let localSaved = [];
    try {
      const saved = JSON.parse(localStorage.getItem(`athnex_public_bookings_${sch}`) || '[]');
      localSaved = Array.isArray(saved) ? saved : [];
      setBookings(localSaved);
    } catch {
      setBookings([]);
    }

    try {
      const savedCurr = localStorage.getItem(`athnex_workspace_currency_${sch}`);
      if (savedCurr) {
        setCurrencyCode(savedCurr);
        setSavedCurrencyCode(savedCurr);
      }
    } catch {
      // ignore
    }

    // Fetch Razorpay payment config from backend
    fetch(`${API}/api/school/payment-config?school_name=${encodeURIComponent(sch)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setRzpKeyId(data.razorpay_key_id || '');
        setRzpHasSecret(Boolean(data.has_secret));
        setRzpConfigured(Boolean(data.configured));
        setRzpEnabled(data.enabled !== false);
        setImojoApiKey(data.instamojo_api_key || '');
        setImojoHasToken(Boolean(data.has_instamojo_token));
        setImojoHasSalt(Boolean(data.has_instamojo_salt));
        setImojoConfigured(Boolean(data.instamojo_configured));
        setImojoEnabled(data.instamojo_enabled !== false);
        setImojoTestMode(Boolean(data.instamojo_test_mode));
        setPreferredGateway(data.preferred_gateway || 'auto');
        setActiveGatewayMode(data.active_mode || 'none');
        setUpiId(data.upi_id || '');
        setUpiQrUrl(data.upi_qr_url || '');
        setUpiEnabled(data.upi_enabled !== false);
        setUpiConfigured(Boolean(data.upi_configured));
        setCashEnabled(Boolean(data.cash_enabled));
        if (data.currency) {
          setCurrencyCode(data.currency);
          setSavedCurrencyCode(data.currency);
        }
      })
      .catch(() => { });

    // Fetch live DB bookings for this school
    fetch(`${API}/api/school/bookings?school_name=${encodeURIComponent(sch)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !Array.isArray(data.bookings)) return;
        const dbRows = data.bookings.map((b) => ({
          ...b,
          ref: b.booking_ref || b.ref,
          total: Number(b.amount || 0),
          guestName: b.customerName || 'Guest',
        }));
        const dbRefs = new Set(dbRows.map((x) => x.ref));
        const merged = [...dbRows, ...localSaved.filter((x) => !dbRefs.has(x.ref))];
        setBookings(merged);
      })
      .catch(() => { });
  }, []);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const activeCurrency = CURRENCY_OPTIONS.find((c) => c.code === savedCurrencyCode) || CURRENCY_OPTIONS[0];
  const sym = activeCurrency.symbol;
  const fxRates = useInrRates();
  const toCurr = (inrAmt) => convertFromInr(Number(inrAmt || 0), savedCurrencyCode, fxRates);

  const handleSaveCurrency = async () => {
    setSavedCurrencyCode(currencyCode);
    if (schoolName) {
      try {
        localStorage.setItem(`athnex_workspace_currency_${schoolName}`, currencyCode);
      } catch {
        // ignore
      }
      try {
        await fetch(`${API}/api/school/payment-config`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ school_name: schoolName, currency: currencyCode }),
        });
      } catch {
        // ignore network error; local storage saved
      }
    }
    showToast(`Workspace currency saved: ${currencyCode}`);
  };

  const handleSaveRazorpay = async () => {
    if (!schoolName) return;
    if (!rzpKeyId.trim()) {
      showToast('Please enter your Razorpay Key ID.');
      return;
    }
    if (!rzpKeySecret.trim() && !rzpHasSecret) {
      showToast('Please enter your Razorpay Key Secret.');
      return;
    }
    setRzpSaving(true);
    try {
      const res = await fetch(`${API}/api/school/payment-config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_name: schoolName,
          razorpay_key_id: rzpKeyId.trim(),
          razorpay_key_secret: rzpKeySecret.trim() || undefined,
          currency: currencyCode,
          enabled: rzpEnabled,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Failed to save Razorpay config');
      }
      const data = await res.json();
      setRzpKeyId(data.razorpay_key_id || '');
      setRzpHasSecret(Boolean(data.has_secret));
      setRzpConfigured(Boolean(data.configured));
      setActiveGatewayMode(data.active_mode || 'none');
      setRzpKeySecret('');
      showToast('Razorpay keys saved! Online payments are now live.');
    } catch (err) {
      showToast(err.message || 'Could not save Razorpay settings.');
    } finally {
      setRzpSaving(false);
    }
  };

  const handleSaveInstamojo = async () => {
    if (!schoolName) return;
    if (!imojoApiKey.trim()) {
      showToast('Please enter your Instamojo Private API Key.');
      return;
    }
    if (!imojoAuthToken.trim() && !imojoHasToken) {
      showToast('Please enter your Instamojo Private Auth Token.');
      return;
    }
    setImojoSaving(true);
    try {
      const res = await fetch(`${API}/api/school/payment-config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_name: schoolName,
          instamojo_api_key: imojoApiKey.trim(),
          instamojo_auth_token: imojoAuthToken.trim() || undefined,
          instamojo_salt: imojoSalt.trim() || undefined,
          instamojo_enabled: imojoEnabled,
          instamojo_test_mode: imojoTestMode,
          preferred_gateway: preferredGateway,
          currency: currencyCode,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Failed to save Instamojo config');
      }
      const data = await res.json();
      setImojoApiKey(data.instamojo_api_key || '');
      setImojoHasToken(Boolean(data.has_instamojo_token));
      setImojoHasSalt(Boolean(data.has_instamojo_salt));
      setImojoConfigured(Boolean(data.instamojo_configured));
      setActiveGatewayMode(data.active_mode || 'none');
      setImojoAuthToken('');
      setImojoSalt('');
      showToast('Instamojo keys saved! Online payments are ready.');
    } catch (err) {
      showToast(err.message || 'Could not save Instamojo settings.');
    } finally {
      setImojoSaving(false);
    }
  };

  const handleSavePreferredGateway = async (nextPref) => {
    setPreferredGateway(nextPref);
    if (!schoolName) return;
    try {
      const res = await fetch(`${API}/api/school/payment-config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ school_name: schoolName, preferred_gateway: nextPref }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.active_mode) {
        setActiveGatewayMode(data.active_mode);
        showToast(`Active checkout gateway updated: ${data.active_mode.toUpperCase()}`);
      }
    } catch {
      // ignore
    }
  };

  const handleUpiQrUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setUpiQrUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveUpi = async () => {
    if (!schoolName) return;
    if (!upiId.trim() && !upiQrUrl.trim()) {
      showToast('Please enter a UPI ID or upload a QR code image.');
      return;
    }
    setUpiSaving(true);
    try {
      const res = await fetch(`${API}/api/school/payment-config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_name: schoolName,
          upi_id: upiId.trim(),
          upi_qr_url: upiQrUrl.trim(),
          upi_enabled: upiEnabled,
          currency: currencyCode,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Failed to save UPI settings');
      }
      const data = await res.json();
      setUpiId(data.upi_id || '');
      setUpiQrUrl(data.upi_qr_url || '');
      setUpiConfigured(Boolean(data.upi_configured));
      showToast(rzpConfigured ? 'UPI fallback saved (Razorpay remains active primary).' : 'Direct UPI / QR checkout is now live!');
    } catch (err) {
      showToast(err.message || 'Could not save UPI settings.');
    } finally {
      setUpiSaving(false);
    }
  };

  const handleSaveCash = async () => {
    if (!schoolName) return;
    setCashSaving(true);
    try {
      const res = await fetch(`${API}/api/school/payment-config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_name: schoolName,
          cash_enabled: cashEnabled,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Failed to save Cash settings');
      }
      const data = await res.json();
      setCashEnabled(Boolean(data.cash_enabled));
      showToast(data.cash_enabled ? 'Cash at School option enabled on booking page!' : 'Cash at School option disabled.');
    } catch (err) {
      showToast(err.message || 'Could not save Cash settings.');
    } finally {
      setCashSaving(false);
    }
  };

  const handleApproveUpi = async (ref) => {
    if (!ref) return;
    setUpiActionRef(ref);
    try {
      const res = await fetch(`${API}/api/school/bookings/${encodeURIComponent(ref)}/approve-upi`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Failed to approve UPI payment');
      setBookings((prev) =>
        prev.map((b) =>
          (b.ref === ref || b.booking_ref === ref)
            ? (data.booking
                ? { ...b, ...data.booking }
                : {
                    ...b,
                    payment_status: 'paid',
                    status: 'confirmed',
                    notes: String(b.notes || '').replace(
                      /Balance UPI Pending\s*\(UTR:\s*[^)]+\)|Balance Cash Pending/i,
                      'Balance Paid in Full'
                    ),
                  })
            : b
        )
      );
      showToast(`Booking ${ref} approved & confirmed!`);
    } catch (err) {
      showToast(err.message || 'Could not approve UPI payment.');
    } finally {
      setUpiActionRef('');
    }
  };

  const handleRejectUpi = async (ref) => {
    if (!ref) return;
    setUpiActionRef(ref);
    try {
      const res = await fetch(`${API}/api/school/bookings/${encodeURIComponent(ref)}/reject-upi`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Payment not received' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Failed to reject UPI payment');
      setBookings((prev) =>
        prev.map((b) =>
          (b.ref === ref || b.booking_ref === ref)
            ? { ...b, payment_status: 'rejected', status: 'cancelled' }
            : b
        )
      );
      showToast(`Booking ${ref} rejected.`);
    } catch (err) {
      showToast(err.message || 'Could not reject UPI payment.');
    } finally {
      setUpiActionRef('');
    }
  };

  const pendingUpiRequests = useMemo(
    () => bookings.filter((b) => b.payment_status === 'pending_verification' || /Balance (UPI|Cash) Pending/i.test(String(b.notes || ''))),
    [bookings]
  );

  // Compute financial metrics from bookings
  const financeStats = useMemo(() => {
    let grossCollected = 0;
    let totalRefunds = 0;
    let totalFees = 0;
    let paidOutGross = 0;
    let paidOutRefunds = 0;
    let paidOutFees = 0;
    let pendingPayoutGross = 0;
    const byServiceMap = new Map();
    const txRows = [];

    bookings.forEach((b, idx) => {
      const payStatus = String(b.payment_status || '').toLowerCase();
      const advInfo = parseFinanceAdvanceInfo(b.notes);

      // Pending verification bookings (cash/UPI awaiting admin approval) contribute to Pending payout in real time
      if (payStatus === 'pending_verification') {
        const pendingAmt = toCurr(Number(b.total ?? b.amount ?? 0));
        if (pendingAmt > 0) pendingPayoutGross += pendingAmt;
        return;
      }
      if (payStatus && payStatus !== 'paid') return;

      const gross = toCurr(Number(b.total ?? b.amount ?? 0));
      const extrasList = Array.isArray(b.extras) ? b.extras : [];
      const extrasTotal = toCurr(extrasList.reduce((s, e) => s + Number(e.total || 0), 0));
      const primaryAmount = Math.max(0, gross - extrasTotal);

      const isBookingCancelled = String(b.status || '').toLowerCase() === 'cancelled';
      let itemRefund = 0;
      if (b.primaryCancelled) itemRefund += primaryAmount;
      extrasList.forEach((ex) => {
        if (ex.cancelled) itemRefund += toCurr(Number(ex.total || 0));
      });
      const effectiveRefund = Math.min(
        gross,
        Math.max(toCurr(Number(b.refundAmount || 0)), itemRefund, isBookingCancelled ? gross : 0)
      );
      const isFullyRefunded = isBookingCancelled || (gross > 0 && effectiveRefund >= gross);
      const activeAmount = Math.max(0, gross - effectiveRefund);
      const fee = 0;

      grossCollected += gross;
      totalRefunds += effectiveRefund;
      totalFees += fee;

      paidOutGross += gross;
      paidOutRefunds += effectiveRefund;
      paidOutFees += fee;
      if (!isFullyRefunded && advInfo.isBalanceUpiPending && advInfo.pendingBalanceAmount > 0) {
        pendingPayoutGross += toCurr(advInfo.pendingBalanceAmount);
      }

      // Track primary service gross
      const primaryKey = `${b.serviceType || 'Session'} · ${b.serviceName || 'Session'}`;
      byServiceMap.set(primaryKey, (byServiceMap.get(primaryKey) || 0) + primaryAmount);

      // Track extras gross
      extrasList.forEach((ex) => {
        const k = `${ex.type || 'Add-ons'} · ${ex.name}`;
        byServiceMap.set(k, (byServiceMap.get(k) || 0) + toCurr(Number(ex.total || 0)));
      });

      const txCode = `P-${String(b.ref || '').replace(/^ATH-/, '') || idx + 1001}`;
      txRows.push({
        id: `${txCode}-${b.ref}`,
        txLabel: `${txCode} · ${b.ref}`,
        bookingRef: b.ref,
        customer: b.guestName || b.customerName || 'Guest',
        serviceLabel: primaryKey,
        sessionDate: b.date || '',
        sessionTime: b.time || b.time_str || '',
        bookedAtIST: formatFinanceTimeIST(b.createdAt),
        isAdvance: advInfo.isAdvance,
        isBalanceSettled: advInfo.isBalanceSettled,
        isBalanceUpiPending: advInfo.isBalanceUpiPending,
        isCancelled: isFullyRefunded,
        balanceUpiUtr: advInfo.balanceUpiUtr,
        pendingBalanceAmount: toCurr(advInfo.pendingBalanceAmount),
        balanceDue: toCurr(advInfo.balanceDue),
        totalOrderAmount: advInfo.totalAmount ? toCurr(advInfo.totalAmount) : gross,
        gross,
        refund: effectiveRefund > 0 ? -effectiveRefund : 0,
        fee,
        net: Number((activeAmount - fee).toFixed(2)),
        status: isFullyRefunded ? 'Cancelled' : (advInfo.isBalanceUpiPending ? 'Balance Pending' : 'Paid'),
      });
    });

    totalFees = Number(totalFees.toFixed(2));
    paidOutFees = Number(paidOutFees.toFixed(2));
    const netIncome = Number(Math.max(0, grossCollected - totalRefunds - totalFees).toFixed(2));
    const paidOut = Number(Math.max(0, paidOutGross - paidOutRefunds - paidOutFees).toFixed(2));
    const pendingFees = 0;
    const pendingPayout = Number(Math.max(0, pendingPayoutGross - pendingFees).toFixed(2));
    const totalBankNetIncome = Number((paidOut + pendingPayout).toFixed(2));

    const serviceBreakdown = Array.from(byServiceMap.entries())
      .map(([label, amount]) => ({ label, amount }))
      .sort((a, b) => b.amount - a.amount);

    const maxServiceAmount = serviceBreakdown.length > 0 ? Math.max(1, serviceBreakdown[0].amount) : 1;

    return {
      grossCollected,
      totalRefunds,
      totalFees,
      netIncome,
      paidOut,
      pendingPayout,
      totalBankNetIncome,
      serviceBreakdown,
      maxServiceAmount,
      txRows,
    };
  }, [bookings, savedCurrencyCode, fxRates]);

  const serviceFilterOptions = useMemo(() => {
    const names = Array.from(new Set(financeStats.txRows.map((r) => r.serviceLabel)));
    return ['All services', ...names];
  }, [financeStats.txRows]);

  const filteredTx = useMemo(() => {
    return financeStats.txRows.filter((row) => {
      if (serviceFilter !== 'All services' && row.serviceLabel !== serviceFilter) return false;
      if (statusFilter !== 'All statuses' && row.status !== statusFilter) return false;
      return true;
    });
  }, [financeStats.txRows, serviceFilter, statusFilter]);

  const handleExportCsv = () => {
    const headers = ['Transaction / Booking', 'Customer', 'Service', 'Gross', 'Refund', 'Fee', 'Net', 'Status'];
    const lines = [
      headers.join(','),
      ...filteredTx.map((r) =>
        [
          `"${r.txLabel}"`,
          `"${r.customer}"`,
          `"${r.serviceLabel}"`,
          r.gross.toFixed(2),
          r.refund.toFixed(2),
          r.fee.toFixed(2),
          r.net.toFixed(2),
          r.status,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finance-report-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Finance report exported (CSV)');
  };

  const currentMonthYear = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', background: '#FFFFFF', fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}>
      <Sidebar />

      <style>{`
        .fin-main {
          flex: 1;
          margin-top: 76px;
          padding: 28px 28px 60px;
          max-width: 1380px;
          width: 100%;
          margin-left: auto;
          margin-right: auto;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          gap: 22px;
        }
        .fin-kpi-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
        }
        .fin-mid-grid {
          display: grid;
          grid-template-columns: 1.45fr 0.95fr;
          gap: 20px;
          align-items: start;
        }
        @media (max-width: 1024px) {
          .fin-main {
            margin-top: 68px;
            padding: 18px 16px 40px;
          }
          .fin-kpi-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .fin-mid-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      {toastMsg && (
        <div style={{ position: 'fixed', top: '80px', right: '24px', zIndex: 9999, background: '#0F766E', color: '#FFFFFF', padding: '12px 18px', borderRadius: '10px', fontSize: '13.5px', fontWeight: 700, boxShadow: '0 10px 24px rgba(15, 23, 42, 0.2)' }}>
          ✓ {toastMsg}
        </div>
      )}

      <main className="fin-main">
        {/* Header Row */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#0F766E' }}>
              FINANCE / {currentMonthYear}
            </div>
            <h1 style={{ margin: 0, padding: 0, fontSize: 'clamp(26px, 3.4vw, 36px)', fontWeight: 800, color: '#0F172A', textAlign: 'left', lineHeight: 1.15, letterSpacing: '-0.02em' }}>
              A clear view of what you earn.
            </h1>
            <p style={{ margin: 0, fontSize: '13.5px', color: '#64748B' }}>
              Income by service, payment history and bank payouts. All amounts in {savedCurrencyCode}.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => navigate('/bookings')}
              style={{ padding: '10px 18px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
            >
              Bookings →
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
            >
              Export finance report ↓
            </button>
          </div>
        </div>

        {/* Workspace Currency Card */}
        <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>Workspace currency</h2>
          <p style={{ margin: 0, fontSize: '13px', color: '#64748B' }}>
            School admins and independent coaches can choose the currency for their own workspace.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
            <select
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
              style={{ flex: '1 1 320px', maxWidth: '460px', padding: '11px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', background: '#FFFFFF', color: '#0F172A' }}
            >
              {CURRENCY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>{c.label}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleSaveCurrency}
              style={{ padding: '11px 22px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
            >
              Save currency
            </button>
          </div>
          <div style={{ fontSize: '12px', color: '#64748B' }}>
            Applies to new prices and bookings. Existing bookings retain their original currency; amounts are not converted.
          </div>
        </section>

        {/* Razorpay Direct Settlement Setup Card */}
        <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>Razorpay Payment Setup</h2>
              <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748B' }}>
                Connect your school's Razorpay account so customer payments go 100% directly to your bank account.
              </p>
            </div>
            <span
              style={{
                padding: '6px 12px',
                borderRadius: '999px',
                fontSize: '12.5px',
                fontWeight: 700,
                background: rzpConfigured ? '#DCFCE7' : '#FEF3C7',
                color: rzpConfigured ? '#166534' : '#92400E',
                border: rzpConfigured ? '1px solid #BBF7D0' : '1px solid #FDE68A',
              }}
            >
              {rzpConfigured ? '✓ Connected (Live)' : 'Not connected'}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Razorpay Key ID</label>
              <input
                type="text"
                value={rzpKeyId}
                onChange={(e) => setRzpKeyId(e.target.value)}
                placeholder="rzp_test_... or rzp_live_..."
                style={{ padding: '10px 13px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', color: '#0F172A' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Razorpay Key Secret</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type={rzpShowSecret ? 'text' : 'password'}
                  value={rzpKeySecret}
                  onChange={(e) => setRzpKeySecret(e.target.value)}
                  placeholder={rzpHasSecret ? '•••••••• (saved securely on server)' : 'Enter Razorpay Key Secret'}
                  style={{ flex: 1, padding: '10px 13px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', color: '#0F172A' }}
                />
                <button
                  type="button"
                  onClick={() => setRzpShowSecret((s) => !s)}
                  style={{ padding: '0 12px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#F8FAFC', fontSize: '12.5px', fontWeight: 600, color: '#334155', cursor: 'pointer' }}
                >
                  {rzpShowSecret ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', paddingTop: '4px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={rzpEnabled}
                onChange={(e) => setRzpEnabled(e.target.checked)}
                style={{ width: '16px', height: '16px', accentColor: '#0F766E' }}
              />
              Enable online Razorpay checkout on public booking page
            </label>

            <button
              type="button"
              disabled={rzpSaving}
              onClick={handleSaveRazorpay}
              style={{
                padding: '11px 22px',
                borderRadius: '10px',
                border: 'none',
                background: '#0F766E',
                color: '#FFFFFF',
                fontSize: '13.5px',
                fontWeight: 700,
                cursor: rzpSaving ? 'not-allowed' : 'pointer',
                opacity: rzpSaving ? 0.7 : 1,
              }}
            >
              {rzpSaving ? 'Saving...' : 'Save Razorpay Keys'}
            </button>
          </div>
        </section>

        {/* Instamojo Payment Setup Card */}
        <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>Instamojo Payment Setup</h2>
              <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748B' }}>
                Connect your Instamojo account (API Key &amp; Auth Token) to accept UPI, Cards, Wallets &amp; NetBanking directly.
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {(rzpConfigured || imojoConfigured) && (
                <select
                  value={preferredGateway}
                  onChange={(e) => handleSavePreferredGateway(e.target.value)}
                  style={{ padding: '6px 10px', borderRadius: '999px', border: '1px solid #CBD5E1', fontSize: '12px', fontWeight: 700, color: '#0F172A', background: '#F8FAFC' }}
                  title="Choose active online payment gateway"
                >
                  <option value="auto">Gateway: Auto ({activeGatewayMode})</option>
                  <option value="instamojo">Prefer Instamojo</option>
                  <option value="razorpay">Prefer Razorpay</option>
                </select>
              )}
              <span
                style={{
                  padding: '6px 12px',
                  borderRadius: '999px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  background: imojoConfigured ? '#DCFCE7' : '#FEF3C7',
                  color: imojoConfigured ? '#166534' : '#92400E',
                  border: imojoConfigured ? '1px solid #BBF7D0' : '1px solid #FDE68A',
                }}
              >
                {imojoConfigured ? (activeGatewayMode === 'instamojo' ? '✓ Active Checkout' : '✓ Connected (Standby)') : 'Not connected'}
              </span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Instamojo Private API Key</label>
              <input
                type="text"
                value={imojoApiKey}
                onChange={(e) => setImojoApiKey(e.target.value)}
                placeholder="Enter Private API Key"
                style={{ padding: '10px 13px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', color: '#0F172A' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Instamojo Private Auth Token</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type={imojoShowToken ? 'text' : 'password'}
                  value={imojoAuthToken}
                  onChange={(e) => setImojoAuthToken(e.target.value)}
                  placeholder={imojoHasToken ? '•••••••• (saved securely on server)' : 'Enter Private Auth Token'}
                  style={{ flex: 1, padding: '10px 13px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', color: '#0F172A' }}
                />
                <button
                  type="button"
                  onClick={() => setImojoShowToken((s) => !s)}
                  style={{ padding: '0 12px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#F8FAFC', fontSize: '12.5px', fontWeight: 600, color: '#334155', cursor: 'pointer' }}
                >
                  {imojoShowToken ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Private Salt (Optional)</label>
              <input
                type="password"
                value={imojoSalt}
                onChange={(e) => setImojoSalt(e.target.value)}
                placeholder={imojoHasSalt ? '•••••••• (saved)' : 'Optional webhook salt'}
                style={{ padding: '10px 13px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', color: '#0F172A' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', paddingTop: '4px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={imojoEnabled}
                  onChange={(e) => setImojoEnabled(e.target.checked)}
                  style={{ width: '16px', height: '16px', accentColor: '#0F766E' }}
                />
                Enable Instamojo checkout
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, color: '#475569', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={imojoTestMode}
                  onChange={(e) => setImojoTestMode(e.target.checked)}
                  style={{ width: '16px', height: '16px', accentColor: '#0284C7' }}
                />
                Sandbox / Test Mode (test.instamojo.com)
              </label>
            </div>

            <button
              type="button"
              disabled={imojoSaving}
              onClick={handleSaveInstamojo}
              style={{
                padding: '11px 22px',
                borderRadius: '10px',
                border: 'none',
                background: '#0F766E',
                color: '#FFFFFF',
                fontSize: '13.5px',
                fontWeight: 700,
                cursor: imojoSaving ? 'not-allowed' : 'pointer',
                opacity: imojoSaving ? 0.7 : 1,
              }}
            >
              {imojoSaving ? 'Saving...' : 'Save Instamojo Keys'}
            </button>
          </div>
        </section>

        {/* Direct UPI / QR Fallback Setup Card */}
        <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>Direct UPI / QR Code (Fallback)</h2>
              <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748B' }}>
                Used automatically <strong>only if Razorpay is not configured</strong>. Students pay via UPI &amp; submit UTR/screenshot for your approval.
              </p>
            </div>
            <span
              style={{
                padding: '6px 12px',
                borderRadius: '999px',
                fontSize: '12.5px',
                fontWeight: 700,
                background: (rzpConfigured || imojoConfigured) ? '#F1F5F9' : (upiConfigured ? '#DCFCE7' : '#FEF3C7'),
                color: (rzpConfigured || imojoConfigured) ? '#475569' : (upiConfigured ? '#166534' : '#92400E'),
                border: '1px solid #E2E8F0',
              }}
            >
              {(rzpConfigured || imojoConfigured) ? `Standby (${activeGatewayMode} active)` : (upiConfigured ? '✓ Active Checkout Mode' : 'Not configured')}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>School / Coach UPI ID</label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="e.g., surfschool@okicici"
                style={{ padding: '10px 13px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13.5px', color: '#0F172A' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Upload UPI QR Code Image (Optional)</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUpiQrUpload}
                  style={{ fontSize: '12.5px', color: '#334155' }}
                />
                {upiQrUrl && (
                  <img src={upiQrUrl} alt="UPI QR" style={{ width: '48px', height: '48px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', paddingTop: '4px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={upiEnabled}
                onChange={(e) => setUpiEnabled(e.target.checked)}
                style={{ width: '16px', height: '16px', accentColor: '#0F766E' }}
              />
              Enable Direct UPI / QR fallback when Razorpay is unavailable
            </label>

            <button
              type="button"
              disabled={upiSaving}
              onClick={handleSaveUpi}
              style={{
                padding: '11px 22px',
                borderRadius: '10px',
                border: 'none',
                background: '#0F172A',
                color: '#FFFFFF',
                fontSize: '13.5px',
                fontWeight: 700,
                cursor: upiSaving ? 'not-allowed' : 'pointer',
                opacity: upiSaving ? 0.7 : 1,
              }}
            >
              {upiSaving ? 'Saving...' : 'Save UPI Details'}
            </button>
          </div>
        </section>

        {/* Cash at School (Pay in Person) Setup Card */}
        <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>Cash at School (Pay in Person)</h2>
              <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748B' }}>
                Let students book online and pay cash in hand at your school desk. Bookings stay pending until you collect cash and approve them.
              </p>
            </div>
            <span
              style={{
                padding: '6px 12px',
                borderRadius: '999px',
                fontSize: '12.5px',
                fontWeight: 700,
                background: cashEnabled ? '#DCFCE7' : '#F1F5F9',
                color: cashEnabled ? '#166534' : '#475569',
                border: '1px solid #E2E8F0',
              }}
            >
              {cashEnabled ? '✓ Enabled' : 'Disabled'}
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={cashEnabled}
                onChange={(e) => setCashEnabled(e.target.checked)}
                style={{ width: '16px', height: '16px', accentColor: '#0F766E' }}
              />
              Allow students to choose "Pay Cash at School" during checkout
            </label>

            <button
              type="button"
              disabled={cashSaving}
              onClick={handleSaveCash}
              style={{
                padding: '10px 20px',
                borderRadius: '10px',
                border: 'none',
                background: '#0F766E',
                color: '#FFFFFF',
                fontSize: '13.5px',
                fontWeight: 700,
                cursor: cashSaving ? 'not-allowed' : 'pointer',
                opacity: cashSaving ? 0.7 : 1,
              }}
            >
              {cashSaving ? 'Saving...' : 'Save Cash Settings'}
            </button>
          </div>
        </section>

        {/* Pending UPI & Cash Verification Requests */}
        {pendingUpiRequests.length > 0 && (
          <section style={{ background: '#FFFBEB', border: '1.5px solid #FCD34D', borderRadius: '16px', padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#92400E' }}>
                  ⏳ Pending Payment Approvals ({pendingUpiRequests.length})
                </h2>
                <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: '#B45309' }}>
                  Verify the UPI UTR / screenshot or collect Cash in hand before approving the booking &amp; student account.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {pendingUpiRequests.map((req) => (
                <div
                  key={req.ref}
                  style={{
                    background: '#FFFFFF',
                    borderRadius: '12px',
                    border: '1px solid #FDE68A',
                    padding: '14px 16px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {(() => {
                      const adv = parseFinanceAdvanceInfo(req.notes);
                      const paidAmt = Number(req.total || req.amount || 0);
                      const bookedAt = formatFinanceTimeIST(req.createdAt);
                      const extraNotes = String(req.notes || '')
                        .split('·')
                        .map((s) => s.trim())
                        .filter((s) => s && !/^Advance Paid:/i.test(s) && !/^Balance (UPI|Cash) Pending/i.test(s))
                        .join(' · ');
                      return (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '14px', fontWeight: 800, color: '#0F172A' }}>
                            <span>{req.guestName || req.customerName} • {sym}{paidAmt.toLocaleString('en-IN')} ({req.ref})</span>
                            {adv.isBalanceUpiPending ? (
                              <span style={{ fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '999px', background: '#FEF3C7', color: '#92400E', border: '1px solid #FDE68A' }}>
                                {adv.isBalanceCashPending ? 'Balance Cash Pending' : 'Balance UPI Pending'}{adv.pendingBalanceAmount > 0 ? ` · ${sym}${adv.pendingBalanceAmount.toLocaleString('en-IN')}` : ''}
                              </span>
                            ) : adv.isAdvance && adv.balanceDue > 0 ? (
                              <span style={{ fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '999px', background: '#FEF3C7', color: '#92400E', border: '1px solid #FDE68A' }}>
                                Advance Paid · Balance Due {sym}{adv.balanceDue.toLocaleString('en-IN')}
                              </span>
                            ) : (
                              <span style={{ fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '999px', background: '#ECFDF5', color: '#047857', border: '1px solid #A7F3D0' }}>
                                Full Payment
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '12.5px', color: '#475569' }}>
                            {req.serviceType} · {req.serviceName} • {Number(req.people || 1) > 1 ? `${req.people} People • ` : ''}{req.date}{req.time || req.time_str ? ` (${req.time || req.time_str})` : ''} •{' '}
                            {adv.isBalanceCashPending ? (
                              <strong style={{ color: '#B45309' }}>💵 Balance Cash at School (Collect in Hand)</strong>
                            ) : adv.isBalanceUpiPending ? (
                              <>Balance UPI UTR: <strong style={{ color: '#0F766E' }}>{adv.balanceUpiUtr || 'N/A'}</strong></>
                            ) : (req.paymentMethod === 'cash' || req.payment_method === 'cash' || req.upi_utr === 'CASH') ? (
                              <strong style={{ color: '#B45309' }}>💵 Cash at School (Collect in Hand)</strong>
                            ) : (
                              <>UTR: <strong style={{ color: '#0F766E' }}>{req.upi_utr || 'N/A'}</strong></>
                            )}
                          </div>
                          {extraNotes && (
                            <div style={{ fontSize: '12px', color: '#0F766E', fontWeight: 600 }}>
                              {extraNotes}
                            </div>
                          )}
                          <div style={{ fontSize: '12px', color: '#64748B' }}>
                            {req.customerEmail} {req.customerPhone ? `• ${req.customerPhone}` : ''} {bookedAt ? `• Booked: ${bookedAt}` : ''}
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {req.upi_proof_url && (
                      <button
                        type="button"
                        onClick={() => setPreviewProofImg(req.upi_proof_url)}
                        style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#F8FAFC', fontSize: '12.5px', fontWeight: 700, color: '#0F172A', cursor: 'pointer' }}
                      >
                        View Screenshot
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={upiActionRef === req.ref}
                      onClick={() => handleApproveUpi(req.ref)}
                      style={{ padding: '8px 14px', borderRadius: '8px', border: 'none', background: '#059669', color: '#FFFFFF', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      {upiActionRef === req.ref ? 'Processing...' : '✓ Approve & Confirm'}
                    </button>
                    <button
                      type="button"
                      disabled={upiActionRef === req.ref}
                      onClick={() => handleRejectUpi(req.ref)}
                      style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #FECACA', background: '#FEF2F2', color: '#DC2626', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      ✕ Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {previewProofImg && (
          <div
            onClick={() => setPreviewProofImg('')}
            style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '20px' }}
          >
            <div onClick={(e) => e.stopPropagation()} style={{ background: '#FFFFFF', borderRadius: '16px', padding: '16px', maxWidth: '520px', width: '100%', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '15px', color: '#0F172A' }}>UPI Payment Screenshot</strong>
                <button type="button" onClick={() => setPreviewProofImg('')} style={{ border: 'none', background: 'none', fontSize: '20px', cursor: 'pointer' }}>×</button>
              </div>
              <img src={previewProofImg} alt="UPI Proof" style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: '10px' }} />
            </div>
          </div>
        )}

        {/* 4-Column KPI Row */}
        <section className="fin-kpi-grid">
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#64748B' }}>Gross collected</span>
            <span style={{ fontSize: '28px', fontWeight: 800, color: '#0F172A', lineHeight: 1.1 }}>
              {sym}{financeStats.grossCollected.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span style={{ fontSize: '12px', color: '#64748B' }}>Successful customer payments</span>
          </div>

          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#64748B' }}>Refunds</span>
            <span style={{ fontSize: '28px', fontWeight: 800, color: '#0F172A', lineHeight: 1.1 }}>
              −{sym}{financeStats.totalRefunds.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span style={{ fontSize: '12px', color: '#64748B' }}>Returned to customers</span>
          </div>

          <div style={{ background: '#EAF5F2', border: '1px solid #CFE7E0', borderRadius: '14px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#0F766E' }}>Net income</span>
            <span style={{ fontSize: '28px', fontWeight: 800, color: '#0F172A', lineHeight: 1.1 }}>
              {sym}{financeStats.netIncome.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span style={{ fontSize: '12px', color: '#0D4A44' }}>Gross − refunds</span>
          </div>
        </section>

        {/* Middle 2-Column Section: Gross Income by Service + Bank Payout Card */}
        <section className="fin-mid-grid">
          {/* Gross income by service */}
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
              Gross income by service
            </h2>

            {financeStats.serviceBreakdown.length === 0 ? (
              <div style={{ fontSize: '13.5px', color: '#64748B', padding: '12px 0' }}>
                No service revenue recorded yet.
              </div>
            ) : (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                  maxHeight: '134px',
                  overflowY: 'auto',
                  paddingRight: '6px',
                  scrollbarWidth: 'thin',
                  scrollbarColor: '#99F6E4 transparent',
                }}
              >
                {financeStats.serviceBreakdown.map((item) => {
                  const pct = Math.max(4, Math.round((item.amount / financeStats.maxServiceAmount) * 100));
                  return (
                    <div
                      key={item.label}
                      style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 1.2fr) minmax(120px, 1.5fr) auto', alignItems: 'center', gap: '14px', fontSize: '13.5px' }}
                    >
                      <span style={{ fontWeight: 600, color: '#0F172A', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.label}
                      </span>
                      <div style={{ height: '10px', borderRadius: '999px', background: '#EAF5F2', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: '#0F766E', borderRadius: '999px' }} />
                      </div>
                      <strong style={{ color: '#0F172A', minWidth: '72px', textAlign: 'right' }}>
                        {sym}{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </strong>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ fontSize: '12px', color: '#64748B', paddingTop: '4px' }}>
              Gross service totals reconcile to {sym}{financeStats.grossCollected.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.
            </div>
          </div>

          {/* Dark Teal Bank Payout Card */}
          <aside style={{ background: '#0B353B', color: '#FFFFFF', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#FFFFFF' }}>
              From income to your bank
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '14px', color: '#E2E8F0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Paid out</span>
                <strong style={{ color: '#FFFFFF' }}>
                  {sym}{financeStats.paidOut.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Pending payout</span>
                <strong style={{ color: '#FFFFFF' }}>
                  {sym}{financeStats.pendingPayout.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Total net income</span>
                <strong style={{ color: '#FFFFFF' }}>
                  {sym}{financeStats.totalBankNetIncome.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </div>
            </div>

            <div style={{ fontSize: '12.5px', color: '#CBD5E1', lineHeight: 1.5, paddingTop: '2px' }}>
              <div>Next payout: {getNextMondayLabel()}</div>
              <div>{schoolName || 'Workspace'} payout account</div>
            </div>

            <button
              type="button"
              onClick={() => setShowPayoutModal(true)}
              style={{ marginTop: '4px', width: '100%', padding: '12px 16px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
            >
              View payout history →
            </button>

            <div style={{ fontSize: '11.5px', color: '#94A3B8', lineHeight: 1.45 }}>
              Payout timing can change while payments settle. This is not the same as gross sales.
            </div>
          </aside>
        </section>

        {/* Recent Transactions Card */}
        <section style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
              Recent transactions
            </h2>
            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '13px', fontWeight: 700, color: '#0F172A', background: '#FFFFFF' }}
            >
              {serviceFilterOptions.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '13px', fontWeight: 700, color: '#0F172A', background: '#FFFFFF' }}
            >
              {['All statuses', 'Paid', 'Refunded'].map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>

          <div style={{ overflowX: 'auto', borderRadius: '12px', border: '1px solid #F1F5F9' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
              <thead>
                <tr style={{ background: '#F6F3EC', fontSize: '11px', fontWeight: 800, letterSpacing: '0.06em', color: '#64748B', textTransform: 'uppercase' }}>
                  <th style={{ padding: '12px 16px' }}>Transaction / Booking</th>
                  <th style={{ padding: '12px 16px' }}>Customer</th>
                  <th style={{ padding: '12px 16px' }}>Date &amp; Time</th>
                  <th style={{ padding: '12px 16px' }}>Payment Type</th>
                  <th style={{ padding: '12px 16px' }}>Gross</th>
                  <th style={{ padding: '12px 16px' }}>Refund</th>
                  <th style={{ padding: '12px 16px' }}>Net</th>
                  <th style={{ padding: '12px 16px' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredTx.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '28px 16px', textAlign: 'center', color: '#64748B' }}>
                      No transactions match the current filters.
                    </td>
                  </tr>
                ) : (
                  filteredTx.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => navigate(`/bookings/${row.bookingRef}`)}
                      style={{ borderBottom: '1px solid #F1F5F9', cursor: 'pointer' }}
                    >
                      <td style={{ padding: '14px 16px', fontWeight: 800, color: '#0F172A' }}>{row.txLabel}</td>
                      <td style={{ padding: '14px 16px', color: '#334155' }}>{row.customer}</td>
                      <td style={{ padding: '14px 16px', color: '#475569', fontSize: '12.5px' }}>
                        <div>{row.sessionDate || '—'}{row.sessionTime ? ` · ${row.sessionTime}` : ''}</div>
                        {row.bookedAtIST && (
                          <div style={{ fontSize: '11.5px', color: '#64748B' }}>Booked: {row.bookedAtIST}</div>
                        )}
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        {row.isCancelled ? (
                          <span style={{ display: 'inline-block', padding: '3px 8px', borderRadius: '999px', background: '#FEF2F2', color: '#B91C1C', fontSize: '11px', fontWeight: 800 }}>
                            Cancelled / Refunded
                          </span>
                        ) : row.isBalanceUpiPending ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ display: 'inline-block', width: 'fit-content', padding: '3px 8px', borderRadius: '999px', background: '#FEF3C7', color: '#92400E', fontSize: '11px', fontWeight: 800 }}>
                              Advance + Balance Pending
                            </span>
                            <span style={{ fontSize: '11.5px', color: '#B45309', fontWeight: 700 }}>
                              UPI Pending{row.pendingBalanceAmount > 0 ? `: ${sym}${row.pendingBalanceAmount.toFixed(2)}` : ''}{row.balanceUpiUtr ? ` (UTR: ${row.balanceUpiUtr})` : ''} · Total {sym}{row.totalOrderAmount.toFixed(2)}
                            </span>
                          </div>
                        ) : row.balanceDue > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ display: 'inline-block', width: 'fit-content', padding: '3px 8px', borderRadius: '999px', background: '#FEF3C7', color: '#92400E', fontSize: '11px', fontWeight: 800 }}>
                              Advance Paid
                            </span>
                            <span style={{ fontSize: '11.5px', color: '#B45309', fontWeight: 700 }}>
                              Balance Due: {sym}{row.balanceDue.toFixed(2)} (Total {sym}{row.totalOrderAmount.toFixed(2)})
                            </span>
                          </div>
                        ) : (
                          <span style={{ display: 'inline-block', padding: '3px 8px', borderRadius: '999px', background: '#ECFDF5', color: '#047857', fontSize: '11px', fontWeight: 800 }}>
                            {row.isBalanceSettled ? 'Full (Balance Paid)' : 'Full Payment'}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '14px 16px', color: '#0F172A' }}>{sym}{row.gross.toFixed(2)}</td>
                      <td style={{ padding: '14px 16px', color: '#0F172A' }}>
                        {row.refund < 0 ? `−${sym}${Math.abs(row.refund).toFixed(2)}` : `${sym}0.00`}
                      </td>
                      <td style={{ padding: '14px 16px', fontWeight: 700, color: '#0F172A' }}>
                        {row.net < 0 ? `−${sym}${Math.abs(row.net).toFixed(2)}` : `${sym}${row.net.toFixed(2)}`}
                      </td>
                      <td style={{ padding: '14px 16px', fontWeight: 700, color: row.isCancelled ? '#B91C1C' : row.isBalanceUpiPending ? '#B45309' : '#0F766E' }}>{row.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div style={{ fontSize: '12px', color: '#64748B' }}>
            Refund rows show the adjustment only, not the original sale. Export includes service, booking, payment and payout references.
          </div>
        </section>
      </main>

      {/* Payout History Modal */}
      {showPayoutModal && (
        <div
          onClick={() => setShowPayoutModal(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 9990, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: '#FFFFFF', borderRadius: '16px', maxWidth: '480px', width: '100%', padding: '24px', border: '1px solid #E2E8F0', boxShadow: '0 24px 48px rgba(15, 23, 42, 0.25)', display: 'flex', flexDirection: 'column', gap: '14px' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>Payout history</h3>
              <button
                type="button"
                onClick={() => setShowPayoutModal(false)}
                style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#64748B', fontWeight: 700, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            <div style={{ background: '#EAF5F2', borderRadius: '12px', padding: '14px', fontSize: '13.5px', color: '#0F172A', display: 'flex', justifyContent: 'space-between' }}>
              <span>Pending payout ({getNextMondayLabel()})</span>
              <strong>{sym}{financeStats.pendingPayout.toFixed(2)}</strong>
            </div>
            <div style={{ background: '#F8FAFC', borderRadius: '12px', padding: '14px', fontSize: '13.5px', color: '#334155', display: 'flex', justifyContent: 'space-between' }}>
              <span>Settled payouts</span>
              <strong>{sym}{financeStats.paidOut.toFixed(2)}</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
