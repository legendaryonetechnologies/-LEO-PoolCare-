import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, parseISO, isValid } from 'date-fns';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe));
  return `${safe < 0 ? '-' : ''}${symbol}${formatted}`;
}

export function formatINRCompact(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (Math.abs(safe) >= 100000) {
    return `${symbol}${(safe / 100000).toFixed(2)}L`;
  }
  if (Math.abs(safe) >= 1000) {
    return `${symbol}${(safe / 1000).toFixed(1)}k`;
  }
  return `${symbol}${safe.toFixed(0)}`;
}

export function formatDate(value?: string, pattern: string = 'dd MMM yyyy'): string {
  if (!value) return '—';
  const parsed = value.includes('T') ? parseISO(value) : parseISO(`${value}T00:00:00`);
  if (!isValid(parsed)) return value;
  return format(parsed, pattern);
}

export function formatDateTime(value?: string): string {
  if (!value) return '—';
  const parsed = parseISO(value);
  if (!isValid(parsed)) return value;
  return format(parsed, 'dd MMM yyyy, HH:mm');
}

export function roundMoney(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

export function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function nextRefCode(prefix: string, existingRefs: string[]): string {
  let max = 0;
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^${escaped}-(\\d+)$`);
  for (const ref of existingRefs) {
    const m = ref.match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > max) max = n;
    }
  }
  return `${prefix}-${String(max + 1).padStart(4, '0')}`;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function nowISO(): string {
  return new Date().toISOString();
}
