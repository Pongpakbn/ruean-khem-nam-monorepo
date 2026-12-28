'use client';
// AmountInput — contract: docs/architecture/05 §AmountInput. Generic quantity entry, no domain rules.
// Value is a DECIMAL STRING ("1234.50"), never a float. inputmode="decimal" (not type=number).
// Grouping is shown on blur and ignored on paste. The currency name joins the accessible description.
import { useId, useMemo, useState } from 'react';
import { useWdsI18n } from '../i18n/provider.tsx';
import { cn } from '../lib/cn.ts';
import { Input, type InputProps } from './input.tsx';

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';
const asciiDigits = (s: string) => s.replace(/[๐-๙]/g, (c) => String(THAI_DIGITS.indexOf(c)));
const isIncomplete = (s: string) => s === '' || s === '-' || s === '.' || s === '-.';

export interface AmountInputProps
  extends Omit<
    InputProps,
    'value' | 'defaultValue' | 'onChange' | 'type' | 'inputMode' | 'prefix'
  > {
  value: string;
  onValueChange: (change: { value: string; formatted: string }) => void;
  /** ISO 4217 code, e.g. "THB". Shows the narrow symbol as a prefix. Defaults to WdsProvider's currency when no unit is given. */
  currency?: string;
  /** Unit suffix when not a currency, e.g. "kg". */
  unit?: string;
  /** Decimal places allowed (default 2). */
  decimalScale?: number;
  allowNegative?: boolean;
}

export function AmountInput({
  value,
  onValueChange,
  currency: currencyProp,
  unit,
  decimalScale = 2,
  allowNegative = false,
  onFocus,
  onBlur,
  describedBy,
  className,
  ...props
}: AmountInputProps) {
  const { locale, currency: appCurrency } = useWdsI18n();
  const [focused, setFocused] = useState(false);
  const currencyId = useId();
  const currency = currencyProp ?? (!unit ? appCurrency : undefined);
  const scale = Math.max(0, Math.floor(decimalScale));

  const fmt = useMemo(
    () =>
      new Intl.NumberFormat(locale, { minimumFractionDigits: scale, maximumFractionDigits: scale }),
    [locale, scale],
  );
  const symbol = useMemo(() => {
    if (!currency) return undefined;
    const parts = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value;
  }, [currency, locale]);
  const currencyName = useMemo(
    () =>
      currency ? new Intl.DisplayNames([locale], { type: 'currency' }).of(currency) : undefined,
    [currency, locale],
  );

  // Intl.NumberFormat accepts numeric strings (no float rounding for typical amounts), except bare ".", "-.", "-".
  const safeFormat = (s: string) => (isIncomplete(s) ? s : fmt.format(s as unknown as number));
  const formatted = safeFormat(value);
  const pattern = new RegExp(
    `^${allowNegative ? '-?' : ''}\\d*${scale > 0 ? `(\\.\\d{0,${scale}})?` : ''}$`,
  );
  const mergedDescribedBy =
    [describedBy, currencyName ? currencyId : undefined].filter(Boolean).join(' ') || undefined;

  return (
    <>
      <Input
        {...props}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        prefix={symbol && <span aria-hidden="true">{symbol}</span>}
        suffix={unit}
        describedBy={mergedDescribedBy}
        className={cn('tabular-nums', className)}
        value={focused ? value : formatted}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        onChange={(e) => {
          // Normalize Thai digits and strip grouping separators/spaces (paste "1,234.50"), keep digits, one dot, optional minus.
          const raw = asciiDigits(e.target.value).replace(/[,\s\u00a0]/g, '');
          if (!pattern.test(raw)) return;
          onValueChange({ value: raw, formatted: safeFormat(raw) });
        }}
      />
      {currencyName && (
        <span id={currencyId} className="sr-only">
          {currencyName}
        </span>
      )}
    </>
  );
}
