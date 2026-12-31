import { useEffect, useState } from 'react';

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

// Built-in fallback rates relative to 1 INR (used immediately & if offline)
export const DEFAULT_INR_RATES = {
  INR: 1,
  USD: 0.0119,
  EUR: 0.011,
  GBP: 0.0094,
  AUD: 0.0182,
  CAD: 0.0165,
  SGD: 0.016,
  AED: 0.0437,
  IDR: 188,
  LKR: 3.55,
  MVR: 0.183,
  THB: 0.41,
  MYR: 0.0525,
  PHP: 0.69,
  VND: 302,
  JPY: 1.82,
  CNY: 0.086,
  KRW: 16.5,
  HKD: 0.0926,
  TWD: 0.382,
  NZD: 0.0198,
  CHF: 0.0105,
  ZAR: 0.214,
  BRL: 0.068,
  MXN: 0.238,
  CRC: 6.1,
  CLP: 11.4,
  COP: 51.5,
  PEN: 0.0445,
  ARS: 12.1,
  SAR: 0.0446,
  QAR: 0.0433,
  KWD: 0.00366,
  BHD: 0.00449,
  OMR: 0.00458,
  SEK: 0.128,
  NOK: 0.131,
  DKK: 0.082,
  PLN: 0.0475,
  CZK: 0.278,
  HUF: 4.48,
  TRY: 0.41,
  ILS: 0.044,
  RUB: 1.15,
  EGP: 0.59,
  MAD: 0.118,
  NGN: 19.2,
  KES: 1.54,
  FJD: 0.027,
  NPR: 1.6,
  BDT: 1.42,
  PKR: 3.31,
};

const ZERO_DECIMAL_CURRENCIES = new Set(['JPY', 'KRW', 'VND', 'IDR', 'CLP', 'HUF', 'COP', 'NGN']);
const FX_CACHE_KEY = 'athnex_inr_fx_rates_v1';
const FX_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

let cachedRatesMemory = null;
let inflightRatesPromise = null;

const readCachedRates = () => {
  if (cachedRatesMemory) return cachedRatesMemory;
  try {
    const raw = localStorage.getItem(FX_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.rates && typeof parsed.rates === 'object' && Date.now() - Number(parsed.ts || 0) < FX_CACHE_TTL_MS) {
      cachedRatesMemory = { ...DEFAULT_INR_RATES, ...parsed.rates, INR: 1 };
      return cachedRatesMemory;
    }
  } catch {
    // ignore storage errors
  }
  return null;
};

export const fetchInrExchangeRates = async () => {
  const cached = readCachedRates();
  if (cached) return cached;
  if (inflightRatesPromise) return inflightRatesPromise;

  inflightRatesPromise = fetch('https://open.er-api.com/v6/latest/INR')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data && data.result === 'success' && data.rates && typeof data.rates === 'object') {
        const merged = { ...DEFAULT_INR_RATES, ...data.rates, INR: 1 };
        cachedRatesMemory = merged;
        try {
          localStorage.setItem(FX_CACHE_KEY, JSON.stringify({ ts: Date.now(), rates: merged }));
        } catch {
          // ignore
        }
        return merged;
      }
      return DEFAULT_INR_RATES;
    })
    .catch(() => DEFAULT_INR_RATES)
    .finally(() => {
      inflightRatesPromise = null;
    });

  return inflightRatesPromise;
};

export const convertFromInr = (amountInr, toCurrency = 'INR', ratesMap = null) => {
  const num = Number(amountInr || 0);
  if (Number.isNaN(num) || num === 0) return 0;
  const code = String(toCurrency || 'INR').trim().toUpperCase();
  if (code === 'INR') return num;
  const map = ratesMap || readCachedRates() || DEFAULT_INR_RATES;
  const rate = Number(map[code] || DEFAULT_INR_RATES[code] || 1);
  const converted = num * rate;
  if (ZERO_DECIMAL_CURRENCIES.has(code)) {
    return Math.round(converted);
  }
  return Number(converted.toFixed(2));
};

export const formatConvertedPrice = (amountInr, toCurrency = 'INR', ratesMap = null, forceDecimals = false) => {
  const code = String(toCurrency || 'INR').trim().toUpperCase();
  const sym = getCurrencySymbol(code);
  const val = convertFromInr(amountInr, code, ratesMap);
  if (ZERO_DECIMAL_CURRENCIES.has(code)) {
    return `${sym}${Math.round(val).toLocaleString('en-IN')}`;
  }
  const hasDecimals = forceDecimals || (code !== 'INR' && Math.abs(val - Math.round(val)) > 0.001);
  return `${sym}${val.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  })}`;
};

export const useInrRates = () => {
  const [rates, setRates] = useState(() => readCachedRates() || DEFAULT_INR_RATES);
  useEffect(() => {
    let active = true;
    fetchInrExchangeRates().then((next) => {
      if (active && next) setRates(next);
    });
    return () => {
      active = false;
    };
  }, []);
  return rates;
};
