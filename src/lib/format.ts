import type { CurrencyCode, MemberRole, PlatformSource } from '../types';

export const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; locale: string; label: string }
> = {
  NGN: { symbol: '₦', locale: 'en-NG', label: 'Nigerian Naira (NGN)' },
  USD: { symbol: '$', locale: 'en-US', label: 'US Dollar (USD)' },
  GBP: { symbol: '£', locale: 'en-GB', label: 'British Pound (GBP)' },
  EUR: { symbol: '€', locale: 'de-DE', label: 'Euro (EUR)' },
};

export function formatMoney(amount: number, currency: CurrencyCode = 'NGN'): string {
  const meta = CURRENCY_META[currency] || CURRENCY_META.NGN;
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(safe);
  } catch {
    return `${meta.symbol}${Math.round(safe).toLocaleString()}`;
  }
}

export function formatCompactMoney(amount: number, currency: CurrencyCode = 'NGN'): string {
  const sym = CURRENCY_META[currency]?.symbol || '₦';
  if (amount >= 1_000_000) return `${sym}${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `${sym}${(amount / 1_000).toFixed(0)}k`;
  return `${sym}${Math.round(amount)}`;
}

export function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatShortDate(isoDate?: string): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function isOverdue(isoDate?: string): boolean {
  if (!isoDate) return false;
  const target = new Date(isoDate).getTime();
  return Number.isFinite(target) && target < Date.now();
}

export function isDueToday(isoDate?: string): boolean {
  if (!isoDate) return false;
  const d = new Date(isoDate);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function getDaysInStage(stageEnteredAt: string): number {
  const diff = Date.now() - new Date(stageEnteredAt).getTime();
  return Math.max(0, Math.floor(diff / 86_400_000));
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export const ROLE_LABELS: Record<MemberRole, string> = {
  owner: 'Business Owner',
  admin: 'Administrator',
  sales_manager: 'Sales Manager',
  sales_rep: 'Sales Representative',
};

export const ROLE_PERMISSIONS: Record<MemberRole, string[]> = {
  owner: [
    'Full workspace & billing access',
    'Manage team roles & invitations',
    'Connect & disconnect integrations',
    'Delete customers, leads & audit logs view',
    'Edit automation rules & pipeline stages',
  ],
  admin: [
    'Manage workspace settings & team members',
    'Connect & disconnect integrations',
    'Delete customers & leads',
    'View security audit logs',
    'Edit automation rules & pipeline stages',
  ],
  sales_manager: [
    'Assign leads & monitor team analytics',
    'Manage pipeline stages & automations',
    'Merge duplicate customer records',
    'Reply to all enquiries & comments',
    'Delete leads & export reports',
  ],
  sales_rep: [
    'View & reply to assigned/shared enquiries',
    'Create & update leads and follow-up tasks',
    'Add customer notes & tags',
    'Request AI follow-up drafts & scores',
    'Export assigned customer records',
  ],
};

export const INTERACTION_TYPE_LABELS: Record<string, string> = {
  dm: 'Direct Message',
  comment: 'Social Comment',
  email: 'Email',
  website_form: 'Website Form',
  website_chat: 'Website Chat',
  whatsapp: 'WhatsApp',
  question: 'Customer Question',
  mention: 'Social Mention',
};

export const PLATFORM_TONE: Record<PlatformSource, string> = {
  Instagram: 'text-pink-700',
  WhatsApp: 'text-emerald-700',
  Facebook: 'text-blue-700',
  Website: 'text-slate-700',
  Email: 'text-indigo-700',
  LinkedIn: 'text-sky-700',
  TikTok: 'text-slate-900',
  X: 'text-slate-800',
  YouTube: 'text-red-700',
  Telegram: 'text-sky-600',
  'Custom Webhook': 'text-amber-700',
};

export const INDUSTRIES = [
  'Fashion and retail',
  'Real estate',
  'Beauty and wellness',
  'Food and catering',
  'Education and training',
  'Logistics',
  'Professional services',
  'Hospitality',
  'Technology',
  'Other',
];

export const MAIN_CHANNEL_OPTIONS = [
  'Instagram',
  'WhatsApp',
  'Facebook',
  'Website',
  'Email',
  'TikTok',
  'LinkedIn',
  'X',
  'YouTube',
  'Telegram',
];

export const COMMENT_CATEGORIES = [
  'Purchase Intent',
  'Price Enquiry',
  'Product Enquiry',
  'Service Enquiry',
  'Delivery Enquiry',
  'Booking Enquiry',
  'Complaint',
  'General Comment',
  'Spam',
  'Uncertain',
] as const;

export function exportToCsv(filename: string, rows: Record<string, string | number | boolean | undefined>[]): void {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const str = String(val ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const csv = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
