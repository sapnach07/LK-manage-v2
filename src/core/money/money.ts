import type { CurrencyCode, CurrencyDefinition, ExchangeRateRecord } from '../types';

export const DEFAULT_CURRENCIES: CurrencyDefinition[] = [
  { code: 'USD', name: 'Dollar américain', symbol: '$', decimals: 2, isDefault: true },
  { code: 'CDF', name: 'Franc congolais', symbol: 'FC', decimals: 0, isDefault: true },
  { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2 },
];

export function getCurrencyMeta(code: CurrencyCode, currencies: CurrencyDefinition[] = DEFAULT_CURRENCIES): CurrencyDefinition {
  return (
    currencies.find((c) => c.code === code) ?? {
      code,
      name: code,
      symbol: code,
      decimals: code === 'CDF' || code === 'XAF' || code === 'XOF' || code === 'JPY' ? 0 : 2,
    }
  );
}

/**
 * Parses a human decimal string (accepting ',' or '.') into exact integer minor units.
 * Avoids floating-point rounding drift entirely.
 */
export function parseToMinor(input: string | number, decimals: number): number {
  const raw = typeof input === 'number' ? String(input) : input.trim().replace(/\s/g, '').replace(/,/g, '.');
  if (!raw || raw === '-') return 0;
  const match = raw.match(/^(-)?(\d+)(?:\.(\d+))?$/);
  if (!match) {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return 0;
    return Math.round(parsed * Math.pow(10, decimals));
  }
  const sign = match[1] ? -1 : 1;
  const intPart = match[2];
  const fracRaw = match[3] ?? '';
  if (decimals === 0) {
    // Round half up based on first fractional digit
    const roundUp = fracRaw.length > 0 && Number(fracRaw[0]) >= 5 ? 1 : 0;
    return sign * (parseInt(intPart, 10) + roundUp);
  }
  const padded = fracRaw.padEnd(decimals + 1, '0');
  const mainFrac = padded.slice(0, decimals);
  const nextDigit = Number(padded[decimals] ?? '0');
  let minor = parseInt(intPart + mainFrac, 10);
  if (nextDigit >= 5) minor += 1;
  return sign * minor;
}

export function minorToDecimalNumber(amountMinor: number, decimals: number): number {
  if (!Number.isFinite(amountMinor)) return 0;
  return amountMinor / Math.pow(10, decimals);
}

export function formatMoney(
  amountMinor: number,
  code: CurrencyCode,
  currencies: CurrencyDefinition[] = DEFAULT_CURRENCIES,
  options?: { signed?: boolean; compact?: boolean; masked?: boolean }
): string {
  if (options?.masked) {
    const meta = getCurrencyMeta(code, currencies);
    return `•••• ${meta.symbol}`;
  }
  const meta = getCurrencyMeta(code, currencies);
  const safeMinor = Math.round(Number.isFinite(amountMinor) ? amountMinor : 0);
  const isNeg = safeMinor < 0;
  const absMinor = Math.abs(safeMinor);

  const scale = Math.pow(10, meta.decimals);
  const intPart = Math.floor(absMinor / scale);
  const fracPart = meta.decimals > 0 ? String(absMinor % scale).padStart(meta.decimals, '0') : '';

  const formattedInt = intPart.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  let numStr = meta.decimals > 0 ? `${formattedInt},${fracPart}` : formattedInt;

  if (options?.compact) {
    const val = absMinor / scale;
    if (val >= 1_000_000) numStr = `${(val / 1_000_000).toFixed(1).replace('.', ',')} M`;
    else if (val >= 10_000 && meta.decimals === 0) numStr = `${Math.round(val / 1000)} k`;
  }

  const sign = isNeg ? '−' : options?.signed && absMinor > 0 ? '+' : '';
  if (meta.code === 'USD') return `${sign}${numStr} $`;
  if (meta.code === 'CDF') return `${sign}${numStr} FC`;
  return `${sign}${numStr} ${meta.symbol}`;
}

export function convertMinorExplicit(
  amountMinor: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rates: ExchangeRateRecord[],
  currencies: CurrencyDefinition[] = DEFAULT_CURRENCIES
): { convertedMinor: number; rateUsed: number; effectiveDate: string } | null {
  if (from === to) {
    return { convertedMinor: amountMinor, rateUsed: 1, effectiveDate: new Date().toISOString().slice(0, 10) };
  }
  const direct = rates
    .filter((r) => r.from === from && r.to === to && r.rate > 0)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0];

  const fromMeta = getCurrencyMeta(from, currencies);
  const toMeta = getCurrencyMeta(to, currencies);

  if (direct) {
    const fromVal = minorToDecimalNumber(amountMinor, fromMeta.decimals);
    const toVal = fromVal * direct.rate;
    return {
      convertedMinor: Math.round(toVal * Math.pow(10, toMeta.decimals)),
      rateUsed: direct.rate,
      effectiveDate: direct.effectiveDate,
    };
  }

  const inverse = rates
    .filter((r) => r.from === to && r.to === from && r.rate > 0)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0];

  if (inverse) {
    const effRate = 1 / inverse.rate;
    const fromVal = minorToDecimalNumber(amountMinor, fromMeta.decimals);
    const toVal = fromVal * effRate;
    return {
      convertedMinor: Math.round(toVal * Math.pow(10, toMeta.decimals)),
      rateUsed: effRate,
      effectiveDate: inverse.effectiveDate,
    };
  }

  return null;
}

export function sumMinorByCurrency(items: { amountMinor: number; currency: CurrencyCode }[]): Record<CurrencyCode, number> {
  const result: Record<CurrencyCode, number> = {};
  for (const item of items) {
    const cur = item.currency;
    result[cur] = (result[cur] ?? 0) + Math.round(item.amountMinor);
  }
  return result;
}
