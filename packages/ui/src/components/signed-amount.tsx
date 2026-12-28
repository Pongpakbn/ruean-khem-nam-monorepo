'use client';
import { format, useWdsI18n } from '../i18n/provider.tsx';
// SignedAmount — an amount with an explicit direction: "+฿1,200.00" / "−฿120.00" on screen,
// "plus 1,200 Thai baht" / "minus 120 Thai baht" (localized) to a screen reader, because readers skip
// or mispronounce "−฿". Uses the true minus sign (U+2212). An amount that rounds to zero is never
// shown as negative. Server-component safe apart from reading the locale.
import { cn } from '../lib/cn.ts';

export type AmountSign = '+' | '-' | 'none' | 'auto';

export interface SignedAmountProps {
  amount: number;
  /**
   * '+' / '-' force the sign and show the absolute value (income / expense lists).
   * 'auto' (default) takes the sign from the number. 'none' shows no sign.
   */
  sign?: AmountSign;
  /** ISO 4217 code. Defaults to WdsProvider's `currency`; with neither, the amount is a plain number ("+1,200.00"). */
  currency?: string;
  /** Default 2. */
  fractionDigits?: number;
  /** Colour by direction: positive success, negative danger. Default false (inherit). */
  colored?: boolean;
  className?: string;
}

const MINUS = '−';
const formatterCache = new Map<string, Intl.NumberFormat>();

function getNumberFormatter(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${options.style ?? ''}|${options.currency ?? ''}|${options.currencyDisplay ?? ''}|${options.minimumFractionDigits ?? ''}|${options.maximumFractionDigits ?? ''}`;
  let cached = formatterCache.get(key);
  if (!cached) {
    cached = new Intl.NumberFormat(locale, options);
    formatterCache.set(key, cached);
  }
  return cached;
}

export function SignedAmount({
  amount,
  sign = 'auto',
  currency: currencyProp,
  fractionDigits = 2,
  colored = false,
  className,
}: SignedAmountProps) {
  const { t, locale, currency: appCurrency } = useWdsI18n();
  // No product-specific default: the app sets its currency once on WdsProvider, or passes it here.
  const currency = currencyProp ?? appCurrency;
  const money = currency
    ? ({ style: 'currency', currency } as const)
    : ({ style: 'decimal' } as const);
  const digits = Math.max(0, Math.floor(fractionDigits));
  const rounded = Math.round(Math.abs(amount) * 10 ** digits) / 10 ** digits;
  const direction = rounded === 0 ? 'none' : sign === 'auto' ? (amount < 0 ? '-' : 'none') : sign;
  const visible = getNumberFormatter(locale, {
    ...money,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(rounded);
  const spokenValue = getNumberFormatter(locale, {
    ...money,
    ...(currency ? { currencyDisplay: 'name' as const } : {}),
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(rounded);
  const spoken =
    direction === '+'
      ? format(t.amountPlus, { amount: spokenValue })
      : direction === '-'
        ? format(t.amountMinus, { amount: spokenValue })
        : spokenValue;
  return (
    <span
      data-slot="signed-amount"
      data-direction={direction}
      className={cn(
        'tabular-nums',
        colored && direction === '+' && 'text-feedback-success-foreground',
        colored && direction === '-' && 'text-feedback-danger-foreground',
        className,
      )}
    >
      <span aria-hidden="true">
        {direction === '+' ? '+' : direction === '-' ? MINUS : ''}
        {visible}
      </span>
      <span className="sr-only">{spoken}</span>
    </span>
  );
}
