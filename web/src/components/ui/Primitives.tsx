import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowDownRight,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Inbox,
  Info,
  X,
} from 'lucide-react';
import type { ToastItem } from '@/context/AppContext';

export function AnimatedNumber({
  value,
  formatter,
  duration = 320,
  className = '',
}: {
  value: number;
  formatter?: (n: number) => string;
  duration?: number;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    prevRef.current = value;

    if (!Number.isFinite(startVal) || !Number.isFinite(endVal) || startVal === endVal) {
      setDisplay(endVal);
      return;
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(endVal);
      return;
    }

    let rafId = 0;
    const startTs = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTs;
      const t = Math.min(1, elapsed / duration);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      const current = startVal + (endVal - startVal) * eased;
      setDisplay(current);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(endVal);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration]);

  const text = formatter ? formatter(display) : Math.round(display).toLocaleString();
  return <span className={`tabular-nums ${className}`}>{text}</span>;
}

export function SortableTh<K extends string>({
  label,
  sortKey,
  currentKey,
  direction,
  onSort,
  align = 'right',
  className = '',
}: {
  label: string;
  sortKey: K;
  currentKey: K;
  direction: 'asc' | 'desc';
  onSort: (key: K) => void;
  align?: 'left' | 'right';
  className?: string;
}) {
  const active = currentKey === sortKey;
  return (
    <th className={`whitespace-nowrap ${className} ${align === 'right' ? 'text-right' : 'text-left'}`}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 whitespace-nowrap transition-colors hover:text-[var(--bz-ink)] ${
          active ? 'text-[var(--bz-ink)] font-semibold' : ''
        }`}
      >
        {align === 'right' && (
          <span className="opacity-70">
            {active ? (
              direction === 'desc' ? (
                <ArrowDown className="w-3 h-3 text-[var(--bz-accent)]" />
              ) : (
                <ArrowUp className="w-3 h-3 text-[var(--bz-accent)]" />
              )
            ) : (
              <ArrowUpDown className="w-3 h-3 opacity-40" />
            )}
          </span>
        )}
        <span>{label}</span>
        {align === 'left' && (
          <span className="opacity-70">
            {active ? (
              direction === 'desc' ? (
                <ArrowDown className="w-3 h-3 text-[var(--bz-accent)]" />
              ) : (
                <ArrowUp className="w-3 h-3 text-[var(--bz-accent)]" />
              )
            ) : (
              <ArrowUpDown className="w-3 h-3 opacity-40" />
            )}
          </span>
        )}
      </button>
    </th>
  );
}

export function Card({
  children,
  className = '',
  padding = 'p-4 sm:p-5',
}: {
  children: React.ReactNode;
  className?: string;
  padding?: string;
}) {
  return <section className={`bz-card ${padding} ${className}`}>{children}</section>;
}

/**
 * Typography-led CardHeader (zero colored 32x32 decorative icon boxes).
 */
export function CardHeader({
  title,
  subtitle,
  icon,
  action,
  className = 'mb-3.5',
}: {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {icon && (
            <span className="text-[var(--bz-ink-3)] shrink-0 [&>svg]:w-[15px] [&>svg]:h-[15px]">
              {icon}
            </span>
          )}
          <h2 className="text-[14px] font-semibold tracking-tight text-[var(--bz-ink)] truncate">
            {title}
          </h2>
        </div>
        {subtitle && (
          <p className="text-[11.5px] text-[var(--bz-ink-3)] mt-0.5 truncate">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/**
 * Dub / Vercel / Plausible razor-sharp card-header underline tab bar.
 */
export function UnderlineTabs<T extends string>({
  options,
  value,
  onChange,
  rightSlot,
  className = '',
}: {
  options: Array<{ value: T; label: string; count?: number | string }>;
  value: T;
  onChange: (v: T) => void;
  rightSlot?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-3 border-b border-[var(--bz-border)] px-4 min-h-[41px] ${className}`}
    >
      <div role="tablist" className="flex items-center gap-4 overflow-x-auto overflow-y-hidden no-scrollbar">
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => onChange(opt.value)}
              className={`relative py-2.5 text-[12.5px] whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                active
                  ? 'font-semibold text-[var(--bz-ink)]'
                  : 'font-medium text-[var(--bz-ink-3)] hover:text-[var(--bz-ink-2)]'
              }`}
            >
              <span>{opt.label}</span>
              {opt.count !== undefined && (
                <span className="text-[10.5px] tabular-nums text-[var(--bz-ink-3)]">
                  {opt.count}
                </span>
              )}
              {active && (
                <span
                  className="absolute inset-x-0 bottom-0 h-[2px] rounded-t-xs bg-[var(--bz-ink)]"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
      {rightSlot && <div className="shrink-0 flex items-center gap-2">{rightSlot}</div>}
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'accent' | 'teal' | 'rose' | 'amber';
  className?: string;
}) {
  const styles: Record<string, React.CSSProperties> = {
    neutral: {
      background: 'var(--bz-surface-muted)',
      color: 'var(--bz-ink-2)',
      border: '1px solid var(--bz-border)',
    },
    accent: {
      background: 'var(--bz-accent-soft)',
      color: 'var(--bz-accent)',
      border: '1px solid color-mix(in srgb, var(--bz-accent) 20%, transparent)',
    },
    teal: {
      background: 'var(--bz-teal-soft)',
      color: 'var(--bz-teal)',
      border: '1px solid color-mix(in srgb, var(--bz-teal) 22%, transparent)',
    },
    rose: {
      background: 'var(--bz-rose-soft)',
      color: 'var(--bz-rose)',
      border: '1px solid color-mix(in srgb, var(--bz-rose) 22%, transparent)',
    },
    amber: {
      background: 'var(--bz-amber-soft)',
      color: 'var(--bz-amber)',
      border: '1px solid color-mix(in srgb, var(--bz-amber) 22%, transparent)',
    },
  };
  return (
    <span
      style={styles[tone]}
      className={`inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[10.5px] font-semibold leading-none whitespace-nowrap ${className}`}
    >
      {children}
    </span>
  );
}

export function Sparkline({
  data,
  color = 'var(--bz-accent)',
  height = 22,
  width = 64,
}: {
  data: number[];
  color?: string;
  height?: number;
  width?: number;
}) {
  if (!data.length) return null;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = Math.max(max - min, 1);
  const pts = data.map((v, i) => {
    const x = data.length === 1 ? width : (i / (data.length - 1)) * width;
    const y = height - 2.5 - ((v - min) / range) * (height - 5);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const area = `0,${height} ${pts.join(' ')} ${width},${height}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible shrink-0"
      aria-hidden="true"
    >
      <polygon points={area} fill={color} opacity="0.1" />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts.join(' ')}
      />
    </svg>
  );
}

export function KpiCard({
  label,
  value,
  numericValue,
  valueFormatter,
  delta,
  invertDelta = false,
  sparkline,
  active = false,
  onClick,
  icon,
}: {
  label: string;
  value: string;
  numericValue?: number;
  valueFormatter?: (n: number) => string;
  delta?: number | null;
  invertDelta?: boolean;
  sparkline?: number[];
  active?: boolean;
  onClick?: () => void;
  icon?: React.ReactNode;
}) {
  const hasDelta = delta !== null && delta !== undefined && Number.isFinite(delta);
  const isPositive = hasDelta ? (invertDelta ? delta < 0 : delta > 0) : false;
  const isNegative = hasDelta ? (invertDelta ? delta > 0 : delta < 0) : false;
  const toneColor = isPositive
    ? 'var(--bz-teal)'
    : isNegative
      ? 'var(--bz-rose)'
      : 'var(--bz-ink-3)';

  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group relative bz-card p-3.5 text-left transition-all duration-150 flex flex-col justify-between gap-2 overflow-hidden ${
        onClick ? 'hover:bg-[var(--bz-surface-hover)]' : ''
      } ${active ? 'border-[var(--bz-ink)] dark:border-[var(--bz-accent)]' : ''}`}
    >
      {active && (
        <span
          className="absolute inset-x-0 top-0 h-[2px] bg-[var(--bz-accent)]"
          aria-hidden="true"
        />
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-medium text-[var(--bz-ink-3)] truncate">{label}</span>
        {icon && (
          <span className="text-[var(--bz-ink-3)] opacity-70 [&>svg]:w-3.5 [&>svg]:h-3.5">
            {icon}
          </span>
        )}
      </div>

      <div className="text-[21px] leading-tight font-semibold tracking-tight tabular-nums whitespace-nowrap text-[var(--bz-ink)]">
        {numericValue !== undefined && Number.isFinite(numericValue) ? (
          <AnimatedNumber value={numericValue} formatter={valueFormatter} />
        ) : (
          value
        )}
      </div>

      <div className="flex items-center justify-between gap-2 min-w-0">
        {hasDelta ? (
          <span
            className="inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0"
            style={{ color: toneColor }}
          >
            {delta! >= 0 ? (
              <ArrowUpRight className="w-3 h-3" />
            ) : (
              <ArrowDownRight className="w-3 h-3" />
            )}
            {Math.abs(delta!).toFixed(1)}%
          </span>
        ) : (
          <span className="text-[11px] text-[var(--bz-ink-3)]">—</span>
        )}
        {sparkline && sparkline.length > 1 && (
          <Sparkline
            data={sparkline}
            width={54}
            height={18}
            color={active ? 'var(--bz-accent)' : isNegative ? 'var(--bz-rose)' : 'var(--bz-accent)'}
          />
        )}
      </div>
    </Tag>
  );
}

export interface BreakdownRowItem {
  key: string;
  label: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  mono?: boolean;
  value: number;
  valueText?: string;
  share: number;
  hideShare?: boolean;
  subText?: string;
}

/**
 * Dub / Vercel / Plausible unified monochrome inline bar table.
 */
export function BreakdownBarList({
  items,
  onSelect,
  activeKey,
  emptyText = '暂无记录',
  maxItems = 8,
}: {
  items: BreakdownRowItem[];
  onSelect?: (item: BreakdownRowItem) => void;
  activeKey?: string;
  emptyText?: string;
  barColor?: string;
  maxItems?: number;
}) {
  const sliced = items.slice(0, maxItems);
  if (!sliced.length) {
    return (
      <div className="py-10 text-center text-xs text-[var(--bz-ink-3)]">{emptyText}</div>
    );
  }
  const maxVal = Math.max(...sliced.map((i) => i.value), 1);

  return (
    <div className="flex flex-col gap-1">
      {sliced.map((item) => {
        const widthPct = item.value > 0 ? Math.max(2.5, (item.value / maxVal) * 100) : 0;
        const isSelected = Boolean(activeKey && activeKey === item.key);
        const content = (
          <>
            <div
              className="pointer-events-none absolute inset-y-0 left-0 rounded-[6px] transition-all duration-400 ease-out"
              style={{
                width: `${widthPct}%`,
                background: isSelected ? 'var(--bz-bar-fill-active)' : 'var(--bz-bar-fill)',
              }}
            />
            <div className="relative z-10 flex items-center justify-between gap-3 px-2.5 py-[6.5px] min-h-[32px]">
              <div className="min-w-0 flex items-center gap-2 flex-1">
                {item.icon && <span className="shrink-0 flex items-center">{item.icon}</span>}
                <div className="min-w-0 flex items-baseline gap-1.5 flex-1">
                  <span
                    className={`text-[12.5px] truncate transition-colors ${
                      item.mono ? 'font-mono text-[12px]' : ''
                    } ${
                      isSelected
                        ? 'font-semibold text-[var(--bz-accent)]'
                        : 'font-medium text-[var(--bz-ink)]'
                    }`}
                    title={item.subtitle ? `${item.label} — ${item.subtitle}` : item.label}
                  >
                    {item.label}
                  </span>
                  {item.subtitle && (
                    <span
                      className="text-[11.5px] text-[var(--bz-ink-3)] truncate max-w-[52%] hidden sm:inline"
                      title={item.subtitle}
                    >
                      — {item.subtitle}
                    </span>
                  )}
                  {item.badge && <span className="shrink-0">{item.badge}</span>}
                  {item.subText && !item.subtitle && (
                    <span className="text-[11px] text-[var(--bz-ink-3)] shrink-0">{item.subText}</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 tabular-nums">
                <span className="text-[12.5px] font-semibold text-[var(--bz-ink)]">
                  {item.valueText ?? item.value.toLocaleString()}
                </span>
                {!item.hideShare && (
                  <span className="text-[11.5px] text-[var(--bz-ink-3)] w-11 text-right">
                    {item.share.toFixed(1)}%
                  </span>
                )}
              </div>
            </div>
          </>
        );

        return onSelect ? (
          <button
            key={item.key}
            type="button"
            onClick={() => onSelect(item)}
            className={`group relative w-full text-left rounded-[6px] overflow-hidden transition-colors duration-120 ${
              isSelected
                ? 'ring-1 ring-[var(--bz-accent)]/45'
                : 'hover:bg-[var(--bz-surface-muted)]/65'
            }`}
          >
            {content}
          </button>
        ) : (
          <div key={item.key} className="relative w-full rounded-[6px] overflow-hidden">
            {content}
          </div>
        );
      })}
    </div>
  );
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
}: {
  options: Array<{ value: T; label: string; badge?: string | number }>;
  value: T;
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <div
      role="tablist"
      className="inline-flex flex-wrap items-center gap-0.5 rounded-[8px] p-0.5 border border-[var(--bz-border)]"
      style={{ background: 'var(--bz-surface-muted)' }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`rounded-[6px] font-medium transition-all flex items-center gap-1.5 ${
              size === 'sm' ? 'px-2.5 py-1 text-[11.5px]' : 'px-3 py-1.2 text-[12.5px]'
            } ${
              active
                ? 'bg-[var(--bz-surface)] text-[var(--bz-ink)] font-semibold shadow-2xs'
                : 'text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)]'
            }`}
          >
            <span>{opt.label}</span>
            {opt.badge !== undefined && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-[4px] bg-[var(--bz-surface-muted)] text-[var(--bz-ink-2)] font-semibold tabular-nums">
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-11 px-6">
      <div
        className="w-10 h-10 rounded-[8px] border border-[var(--bz-border)] flex items-center justify-center mb-3"
        style={{ background: 'var(--bz-surface-muted)', color: 'var(--bz-ink-3)' }}
      >
        {icon ?? <Inbox className="w-5 h-5" />}
      </div>
      <h3 className="text-[14px] font-semibold text-[var(--bz-ink)]">{title}</h3>
      {description && (
        <p className="text-[12.5px] text-[var(--bz-ink-2)] mt-1 max-w-md">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-8 rounded-[6px] bz-shimmer"
          style={{ width: `${100 - (i % 3) * 12}%` }}
        />
      ))}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px] bz-backdrop-enter"
      onClick={onClose}
    >
      <div
        className={`bz-card bz-modal-enter w-full ${maxWidth} p-5 max-h-[90vh] overflow-y-auto`}
        style={{ boxShadow: 'var(--bz-shadow-pop)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 mb-4">
          <h3 className="text-[15px] font-semibold text-[var(--bz-ink)]">{title}</h3>
          <button type="button" onClick={onClose} className="bz-btn-ghost p-1.5" aria-label="关闭">
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function FormField({
  label,
  hint,
  children,
  className = '',
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <div className="text-xs font-medium text-[var(--bz-ink-2)]">{label}</div>
      {children}
      {hint && <div className="text-[11.5px] text-[var(--bz-ink-3)] leading-relaxed">{hint}</div>}
    </div>
  );
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
  className = '',
  ariaLabel,
  align = 'left',
}: {
  value: T;
  onChange: (next: T) => void;
  options: Array<{ value: T; label: string }>;
  size?: 'sm' | 'md';
  className?: string;
  ariaLabel?: string;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
        className={`w-full flex items-center justify-between gap-2 rounded-[8px] border bg-[var(--bz-surface)] text-[var(--bz-ink)] text-left transition-all ${
          size === 'sm' ? 'px-2.5 py-[7px] text-xs leading-[1.45]' : 'px-3 py-[7.5px] text-[13px] leading-[1.45]'
        } ${
          open
            ? 'border-[var(--bz-accent)] ring-3 ring-[var(--bz-accent-soft)]'
            : 'border-[var(--bz-border-strong)] hover:bg-[var(--bz-surface-hover)]'
        }`}
      >
        <span className="truncate">{selected?.label ?? value}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-[var(--bz-ink-3)] transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--bz-ink)]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`bz-pop-enter absolute ${
            align === 'right' ? 'right-0' : 'left-0'
          } min-w-full w-max max-w-[min(360px,88vw)] top-[calc(100%+5px)] z-50 bz-card p-1 max-h-64 overflow-y-auto`}
          style={{ boxShadow: 'var(--bz-shadow-pop)' }}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 rounded-[6px] px-2.5 py-1.5 text-left text-xs transition-colors ${
                  active
                    ? 'bg-[var(--bz-surface-muted)] text-[var(--bz-ink)] font-semibold'
                    : 'text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)] hover:bg-[var(--bz-surface-muted)]'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check className="w-3.5 h-3.5 shrink-0 text-[var(--bz-accent)]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none ${
        checked ? 'bg-[var(--bz-ink)] dark:bg-[var(--bz-accent)]' : 'bg-zinc-300 dark:bg-zinc-700'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-2xs transition-transform duration-200 ${
          checked ? 'translate-x-4.5' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function SwitchCard({
  title,
  description,
  checked,
  onChange,
  badge,
}: {
  title: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  badge?: React.ReactNode;
}) {
  return (
    <div
      onClick={() => onChange(!checked)}
      className={`cursor-pointer rounded-[8px] border p-3.5 flex items-center justify-between gap-4 transition-all ${
        checked
          ? 'border-[var(--bz-border-strong)] bg-[var(--bz-surface-hover)]'
          : 'border-[var(--bz-border)] bg-[var(--bz-surface)] hover:bg-[var(--bz-surface-hover)]'
      }`}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[13px] font-semibold text-[var(--bz-ink)]">{title}</span>
          {badge}
        </div>
        {description && (
          <p className="text-xs text-[var(--bz-ink-2)] mt-0.5 leading-relaxed">{description}</p>
        )}
      </div>
      <div onClick={(e) => e.stopPropagation()}>
        <Switch checked={checked} onChange={onChange} label={title} />
      </div>
    </div>
  );
}

export function ChoiceCards<T extends string>({
  options,
  value,
  onChange,
  columns = 'grid-cols-1 sm:grid-cols-2',
}: {
  options: Array<{
    value: T;
    title: string;
    description: string;
    badge?: string;
    icon?: React.ReactNode;
  }>;
  value: T;
  onChange: (next: T) => void;
  columns?: string;
}) {
  return (
    <div className={`grid ${columns} gap-3`}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`relative rounded-[8px] border p-3.5 text-left transition-all flex flex-col justify-between gap-2 ${
              selected
                ? 'border-[var(--bz-ink)] dark:border-[var(--bz-accent)] bg-[var(--bz-surface-hover)]'
                : 'border-[var(--bz-border)] bg-[var(--bz-surface)] hover:border-[var(--bz-border-strong)] hover:bg-[var(--bz-surface-hover)]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                {opt.icon && <span className="text-[var(--bz-ink-2)]">{opt.icon}</span>}
                <span className="text-[13px] font-semibold text-[var(--bz-ink)]">{opt.title}</span>
                {opt.badge && <Badge tone={selected ? 'accent' : 'neutral'}>{opt.badge}</Badge>}
              </div>
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${
                  selected
                    ? 'border-[var(--bz-ink)] bg-[var(--bz-ink)] text-white dark:border-[var(--bz-accent)] dark:bg-[var(--bz-accent)] dark:text-[#09090b]'
                    : 'border-[var(--bz-border-strong)]'
                }`}
              >
                {selected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </span>
            </div>
            <p className="text-xs text-[var(--bz-ink-2)] leading-relaxed">{opt.description}</p>
          </button>
        );
      })}
    </div>
  );
}

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = '确认执行',
  danger = true,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-[8px] flex items-center justify-center shrink-0"
            style={{
              background: danger ? 'var(--bz-rose-soft)' : 'var(--bz-amber-soft)',
              color: danger ? 'var(--bz-rose)' : 'var(--bz-amber)',
            }}
          >
            <AlertTriangle className="w-4.5 h-4.5" />
          </div>
          <p className="text-[13px] text-[var(--bz-ink-2)] leading-relaxed pt-0.5">{description}</p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="bz-btn-secondary text-xs">
            取消
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onConfirm();
            }}
            className="inline-flex items-center justify-center rounded-[8px] px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
            style={{ background: danger ? '#e11d48' : 'var(--bz-primary-btn-bg)', color: danger ? '#fff' : 'var(--bz-primary-btn-fg)' }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss?: (id: string) => void;
}) {
  if (!toasts.length) return null;
  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 pointer-events-none max-w-sm">
      {toasts.map((item) => {
        const icon =
          item.tone === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 text-[var(--bz-rose)]" />
          ) : item.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--bz-teal)]" />
          ) : (
            <Info className="w-4 h-4 shrink-0 text-[var(--bz-accent)]" />
          );
        return (
          <div
            key={item.id}
            role="status"
            className="bz-float-enter pointer-events-auto bz-card px-3.5 py-2.5 flex items-center gap-2.5 text-[12.5px] font-medium text-[var(--bz-ink)]"
            style={{ boxShadow: 'var(--bz-shadow-pop)' }}
          >
            {icon}
            <span className="flex-1 leading-snug">{item.message}</span>
            {onDismiss && (
              <button
                type="button"
                onClick={() => onDismiss(item.id)}
                className="p-0.5 rounded-md text-[var(--bz-ink-3)] hover:text-[var(--bz-ink)] transition-colors"
                aria-label="关闭提示"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
