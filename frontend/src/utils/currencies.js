export const CURRENCY_OPTIONS = [
  { code: 'INR', symbol: '₹', label: 'INR - Indian Rupee (₹)' },
  { code: 'USD', symbol: '$', label: 'USD - US Dollar ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR - Euro (€)' },
  { code: 'GBP', symbol: '£', label: 'GBP - British Pound (£)' },
  { code: 'AUD', symbol: 'A$', label: 'AUD - Australian Dollar (A$)' },
  { code: 'CAD', symbol: 'C$', label: 'CAD - Canadian Dollar (C$)' },
  { code: 'SGD', symbol: 'S$', label: 'SGD - Singapore Dollar (S$)' },
  { code: 'AED', symbol: 'AED ', label: 'AED - UAE Dirham (AED)' },
  { code: 'IDR', symbol: 'Rp ', label: 'IDR - Indonesian Rupiah (Rp)' },
  { code: 'LKR', symbol: 'Rs ', label: 'LKR - Sri Lankan Rupee (Rs)' },
  { code: 'MVR', symbol: 'Rf ', label: 'MVR - Maldivian Rufiyaa (Rf)' },
  { code: 'THB', symbol: '฿', label: 'THB - Thai Baht (฿)' },
  { code: 'MYR', symbol: 'RM ', label: 'MYR - Malaysian Ringgit (RM)' },
  { code: 'PHP', symbol: '₱', label: 'PHP - Philippine Peso (₱)' },
  { code: 'VND', symbol: '₫', label: 'VND - Vietnamese Dong (₫)' },
  { code: 'JPY', symbol: '¥', label: 'JPY - Japanese Yen (¥)' },
  { code: 'CNY', symbol: '¥', label: 'CNY - Chinese Yuan (¥)' },
  { code: 'KRW', symbol: '₩', label: 'KRW - South Korean Won (₩)' },
  { code: 'HKD', symbol: 'HK$', label: 'HKD - Hong Kong Dollar (HK$)' },
  { code: 'TWD', symbol: 'NT$', label: 'TWD - Taiwan Dollar (NT$)' },
  { code: 'NZD', symbol: 'NZ$', label: 'NZD - New Zealand Dollar (NZ$)' },
  { code: 'CHF', symbol: 'CHF ', label: 'CHF - Swiss Franc (CHF)' },
  { code: 'ZAR', symbol: 'R ', label: 'ZAR - South African Rand (R)' },
  { code: 'BRL', symbol: 'R$', label: 'BRL - Brazilian Real (R$)' },
  { code: 'MXN', symbol: 'MX$', label: 'MXN - Mexican Peso (MX$)' },
  { code: 'CRC', symbol: '₡', label: 'CRC - Costa Rican Colón (₡)' },
  { code: 'CLP', symbol: 'CLP$', label: 'CLP - Chilean Peso (CLP$)' },
  { code: 'COP', symbol: 'COL$', label: 'COP - Colombian Peso (COL$)' },
  { code: 'PEN', symbol: 'S/', label: 'PEN - Peruvian Sol (S/)' },
  { code: 'ARS', symbol: 'AR$', label: 'ARS - Argentine Peso (AR$)' },
  { code: 'SAR', symbol: 'SAR ', label: 'SAR - Saudi Riyal (SAR)' },
  { code: 'QAR', symbol: 'QAR ', label: 'QAR - Qatari Riyal (QAR)' },
  { code: 'KWD', symbol: 'KWD ', label: 'KWD - Kuwaiti Dinar (KWD)' },
  { code: 'BHD', symbol: 'BHD ', label: 'BHD - Bahraini Dinar (BHD)' },
  { code: 'OMR', symbol: 'OMR ', label: 'OMR - Omani Rial (OMR)' },
  { code: 'SEK', symbol: 'kr ', label: 'SEK - Swedish Krona (kr)' },
  { code: 'NOK', symbol: 'kr ', label: 'NOK - Norwegian Krone (kr)' },
  { code: 'DKK', symbol: 'kr ', label: 'DKK - Danish Krone (kr)' },
  { code: 'PLN', symbol: 'zł', label: 'PLN - Polish Złoty (zł)' },
  { code: 'CZK', symbol: 'Kč', label: 'CZK - Czech Koruna (Kč)' },
  { code: 'HUF', symbol: 'Ft ', label: 'HUF - Hungarian Forint (Ft)' },
  { code: 'TRY', symbol: '₺', label: 'TRY - Turkish Lira (₺)' },
  { code: 'ILS', symbol: '₪', label: 'ILS - Israeli Shekel (₪)' },
  { code: 'RUB', symbol: '₽', label: 'RUB - Russian Ruble (₽)' },
  { code: 'EGP', symbol: 'E£', label: 'EGP - Egyptian Pound (E£)' },
  { code: 'MAD', symbol: 'MAD ', label: 'MAD - Moroccan Dirham (MAD)' },
  { code: 'NGN', symbol: '₦', label: 'NGN - Nigerian Naira (₦)' },
  { code: 'KES', symbol: 'KSh ', label: 'KES - Kenyan Shilling (KSh)' },
  { code: 'FJD', symbol: 'FJ$', label: 'FJD - Fijian Dollar (FJ$)' },
  { code: 'NPR', symbol: 'रू ', label: 'NPR - Nepalese Rupee (रू)' },
  { code: 'BDT', symbol: '৳', label: 'BDT - Bangladeshi Taka (৳)' },
  { code: 'PKR', symbol: 'Rs ', label: 'PKR - Pakistani Rupee (Rs)' },
];

export const getCurrencySymbol = (code) => {
  const clean = String(code || 'INR').trim().toUpperCase();
  const found = CURRENCY_OPTIONS.find((c) => c.code === clean);
  if (found) return found.symbol;
  try {
    const parts = new Intl.NumberFormat('en', { style: 'currency', currency: clean }).formatToParts(0);
    const sym = parts.find((p) => p.type === 'currency')?.value;
    if (sym) return sym;
  } catch {
    // fallback
  }
  return `${clean} `;
};
