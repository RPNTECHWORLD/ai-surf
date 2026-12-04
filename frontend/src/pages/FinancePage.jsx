import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';

const CURRENCY_OPTIONS = [
  { code: 'INR', symbol: '₹', label: 'INR - Indian rupee (₹)' },
  { code: 'USD', symbol: '$', label: 'USD - US dollar ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR - Euro (€)' },
  { code: 'GBP', symbol: '£', label: 'GBP - British pound (£)' },
  { code: 'AUD', symbol: 'A$', label: 'AUD - Australian dollar (A$)' },
];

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

  useEffect(() => {
    const sch = getActiveSchoolName();
    setSchoolName(sch);

    if (!sch) return;
    try {
      const saved = JSON.parse(localStorage.getItem(`athnex_public_bookings_${sch}`) || '[]');
      setBookings(Array.isArray(saved) ? saved : []);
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
  }, []);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const activeCurrency = CURRENCY_OPTIONS.find((c) => c.code === savedCurrencyCode) || CURRENCY_OPTIONS[0];
  const sym = activeCurrency.symbol;

  const handleSaveCurrency = () => {
    setSavedCurrencyCode(currencyCode);
    if (schoolName) {
      try {
        localStorage.setItem(`athnex_workspace_currency_${schoolName}`, currencyCode);
      } catch {
        // ignore
      }
    }
    showToast(`Workspace currency saved: ${currencyCode}`);
  };

  // Compute financial metrics from bookings
  const financeStats = useMemo(() => {
    let grossCollected = 0;
    let totalRefunds = 0;
    const byServiceMap = new Map();
    const txRows = [];

    bookings.forEach((b, idx) => {
      const gross = Number(b.total || 0);
      const fee = Number((gross * 0.03).toFixed(2));
      const extrasList = Array.isArray(b.extras) ? b.extras : [];
      const extrasTotal = extrasList.reduce((s, e) => s + Number(e.total || 0), 0);
      const primaryAmount = Math.max(0, gross - extrasTotal);

      grossCollected += gross;

      // Track primary service gross
      const primaryKey = `${b.serviceType || 'Session'} · ${b.serviceName || 'Session'}`;
      byServiceMap.set(primaryKey, (byServiceMap.get(primaryKey) || 0) + primaryAmount);

      // Track extras gross
      extrasList.forEach((ex) => {
        const k = `${ex.type || 'Add-ons'} · ${ex.name}`;
        byServiceMap.set(k, (byServiceMap.get(k) || 0) + Number(ex.total || 0));
      });

      const txCode = `P-${String(b.ref || '').replace(/^ATH-/, '') || idx + 1001}`;
      txRows.push({
        id: `${txCode}-${b.ref}`,
        txLabel: `${txCode} · ${b.ref}`,
        bookingRef: b.ref,
        customer: b.guestName || 'Guest',
        serviceLabel: primaryKey,
        gross,
        refund: 0,
        fee,
        net: Number((gross - fee).toFixed(2)),
        status: 'Paid',
      });

      // Refund rows for cancelled items
      let bookingRefund = 0;
      if (b.primaryCancelled) bookingRefund += primaryAmount;
      extrasList.forEach((ex) => {
        if (ex.cancelled) bookingRefund += Number(ex.total || 0);
      });

      if (bookingRefund > 0) {
        totalRefunds += bookingRefund;
        const rCode = `R-${String(b.ref || '').replace(/^ATH-/, '') || idx + 1001}`;
        txRows.push({
          id: `${rCode}-${b.ref}`,
          txLabel: `${rCode} · ${b.ref}`,
          bookingRef: b.ref,
          customer: b.guestName || 'Guest',
          serviceLabel: primaryKey,
          gross: 0,
          refund: -bookingRefund,
          fee: 0,
          net: -bookingRefund,
          status: 'Refunded',
        });
      }
    });

    const totalFees = Number((grossCollected * 0.03).toFixed(2));
    const netIncome = Number((grossCollected - totalRefunds - totalFees).toFixed(2));
    const paidOut = Number((netIncome * 0.7).toFixed(2));
    const pendingPayout = Number(Math.max(0, netIncome - paidOut).toFixed(2));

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
      serviceBreakdown,
      maxServiceAmount,
      txRows,
    };
  }, [bookings]);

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
          grid-template-columns: repeat(4, minmax(0, 1fr));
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

          <button
            type="button"
            onClick={handleExportCsv}
            style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
          >
            Export finance report ↓
          </button>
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

          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#64748B' }}>Processing fees</span>
            <span style={{ fontSize: '28px', fontWeight: 800, color: '#0F172A', lineHeight: 1.1 }}>
              −{sym}{financeStats.totalFees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span style={{ fontSize: '12px', color: '#64748B' }}>Payment processing charges</span>
          </div>

          <div style={{ background: '#EAF5F2', border: '1px solid #CFE7E0', borderRadius: '14px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#0F766E' }}>Net income</span>
            <span style={{ fontSize: '28px', fontWeight: 800, color: '#0F172A', lineHeight: 1.1 }}>
              {sym}{financeStats.netIncome.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span style={{ fontSize: '12px', color: '#0D4A44' }}>Gross − refunds − fees</span>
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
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
                  {sym}{financeStats.netIncome.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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
                  <th style={{ padding: '12px 16px' }}>Gross</th>
                  <th style={{ padding: '12px 16px' }}>Refund</th>
                  <th style={{ padding: '12px 16px' }}>Fee</th>
                  <th style={{ padding: '12px 16px' }}>Net</th>
                  <th style={{ padding: '12px 16px' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredTx.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '28px 16px', textAlign: 'center', color: '#64748B' }}>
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
                      <td style={{ padding: '14px 16px', color: '#0F172A' }}>{sym}{row.gross.toFixed(2)}</td>
                      <td style={{ padding: '14px 16px', color: '#0F172A' }}>
                        {row.refund < 0 ? `−${sym}${Math.abs(row.refund).toFixed(2)}` : `${sym}0.00`}
                      </td>
                      <td style={{ padding: '14px 16px', color: '#0F172A' }}>{sym}{row.fee.toFixed(2)}</td>
                      <td style={{ padding: '14px 16px', fontWeight: 700, color: '#0F172A' }}>
                        {row.net < 0 ? `−${sym}${Math.abs(row.net).toFixed(2)}` : `${sym}${row.net.toFixed(2)}`}
                      </td>
                      <td style={{ padding: '14px 16px', fontWeight: 700, color: '#0F766E' }}>{row.status}</td>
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

        {/* Bottom Footer */}
        <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '16px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#64748B' }}>
          <span>13 / FINANCE → TRANSACTIONS &amp; PAYOUTS</span>
          <span>POWERED BY ATHNEXLIVE</span>
        </div>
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
