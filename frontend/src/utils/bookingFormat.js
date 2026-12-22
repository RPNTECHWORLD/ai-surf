export const toUtcDate = (isoStr) => {
  if (!isoStr) return null;
  const s = String(isoStr).trim();
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s) && !/[Z+-]\d{2}:?\d{2}$/i.test(s) && !s.endsWith('Z')
    ? `${s}Z`
    : s;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const formatBookingDateIST = (isoStr, withYear = true) => {
  const d = toUtcDate(isoStr);
  if (!d) return '';
  return d.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
  });
};

export const formatBookingTimeIST = (isoStr) => {
  const d = toUtcDate(isoStr);
  if (!d) return '';
  return d.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

export const parseBookingAdvanceInfo = (notes) => {
  const txt = String(notes || '');
  const balMatch = txt.match(/Balance Due:\s*₹([0-9.,]+)/i);
  const totMatch = txt.match(/Total:\s*₹([0-9.,]+)/i);
  const advMatch = txt.match(/Advance Paid:\s*₹([0-9.,]+)/i);
  const balanceDue = balMatch ? parseFloat(balMatch[1].replace(/,/g, '')) : 0;
  const totalAmount = totMatch ? parseFloat(totMatch[1].replace(/,/g, '')) : 0;
  const advancePaid = advMatch ? parseFloat(advMatch[1].replace(/,/g, '')) : 0;
  const isBalanceSettled = /Balance Paid in Full/i.test(txt);
  const isAdvance = (!Number.isNaN(balanceDue) && balanceDue > 0) || (!Number.isNaN(advancePaid) && advancePaid > 0);
  return {
    isAdvance,
    isBalanceSettled,
    balanceDue: Number.isNaN(balanceDue) ? 0 : balanceDue,
    totalAmount: Number.isNaN(totalAmount) ? 0 : totalAmount,
    advancePaid: Number.isNaN(advancePaid) ? 0 : advancePaid,
  };
};
