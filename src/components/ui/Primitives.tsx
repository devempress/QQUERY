import React, { useState } from 'react';
import {
  Instagram,
  MessageCircle,
  Globe,
  Mail,
  Linkedin,
  Share2,
  X,
  AlertCircle,
  CheckCircle2,
  Info,
  Webhook,
  Play,
  Send,
} from 'lucide-react';
import { getInitials } from '../../lib/format';
import type { PlatformSource } from '../../types';

export function QqueryLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width="28"
        height="28"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="8" fill="#101C35" />
        <circle cx="15" cy="15" r="7.5" stroke="#FFFFFF" strokeWidth="2.8" />
        <path
          d="M19.8 19.8L25 25"
          stroke="#477BFF"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="15" cy="15" r="2.2" fill="#477BFF" />
      </svg>
      {!compact && (
        <span className="font-[family-name:var(--font-display)] text-[17px] font-bold tracking-tight text-[#101C35] whitespace-nowrap">
          QQUERY
        </span>
      )}
    </div>
  );
}

export function Avatar({
  name,
  src,
  size = 'md',
}: {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const [failed, setFailed] = useState(false);
  const dims = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-9 h-9 text-xs',
    lg: 'w-12 h-12 text-sm',
  }[size];

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dims} rounded-full object-cover shrink-0 border border-[#E2E8F0]`}
      />
    );
  }
  return (
    <div
      aria-label={name}
      className={`${dims} rounded-full shrink-0 flex items-center justify-center font-semibold bg-[#EAF0FF] text-[#101C35] border border-[#DCE6FF]`}
    >
      {getInitials(name || '?')}
    </div>
  );
}

export function PlatformIcon({
  platform,
  className = 'w-3.5 h-3.5',
}: {
  platform: PlatformSource | string;
  className?: string;
}) {
  switch (platform) {
    case 'Instagram':
      return <Instagram className={className} />;
    case 'WhatsApp':
      return <MessageCircle className={className} />;
    case 'Email':
      return <Mail className={className} />;
    case 'LinkedIn':
      return <Linkedin className={className} />;
    case 'Website':
      return <Globe className={className} />;
    case 'YouTube':
      return <Play className={className} />;
    case 'Telegram':
      return <Send className={className} />;
    case 'Custom Webhook':
      return <Webhook className={className} />;
    default:
      return <Share2 className={className} />;
  }
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary: 'bg-[#477BFF] text-white hover:bg-[#3567E8] border border-transparent',
    secondary: 'bg-white text-[#101C35] border border-[#E2E8F0] hover:bg-[#F5F8FF] hover:border-[#CBD5E1]',
    ghost: 'bg-transparent text-[#5B677E] hover:text-[#101C35] hover:bg-[#F5F8FF] border border-transparent',
    danger: 'bg-white text-red-700 border border-red-200 hover:bg-red-50',
  }[variant];

  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-sm',
  }[size];

  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variants} ${sizes} ${className}`}
    >
      {children}
    </button>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101C35]/40 p-4 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col bg-white rounded-xl border border-[#E2E8F0] shadow-xl overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#EEF2F7]">
          <div>
            <h2 className="text-base font-semibold text-[#101C35]">{title}</h2>
            {subtitle && <p className="text-xs text-[#5B677E] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-[#5B677E] hover:text-[#101C35] hover:bg-[#F5F8FF] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto q-scroll">{children}</div>
      </div>
    </div>
  );
}

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: { id: string; message: string; tone: 'success' | 'error' | 'info' } | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  const Icon =
    toast.tone === 'success'
      ? CheckCircle2
      : toast.tone === 'error'
      ? AlertCircle
      : Info;
  const toneCls =
    toast.tone === 'success'
      ? 'text-emerald-700 bg-white border-emerald-200'
      : toast.tone === 'error'
      ? 'text-red-700 bg-white border-red-200'
      : 'text-[#101C35] bg-white border-[#CBD5E1]';
  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-sm">
      <div
        className={`flex items-center gap-2.5 px-4 py-3 rounded-lg border shadow-md text-sm font-medium ${toneCls}`}
        role="status"
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span className="flex-1">{toast.message}</span>
        <button
          type="button"
          onClick={onDismiss}
          className="text-current opacity-60 hover:opacity-100 cursor-pointer"
          aria-label="Dismiss message"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 border border-dashed border-[#CBD5E1] rounded-xl bg-[#F8FAFD]">
      <h3 className="text-sm font-semibold text-[#101C35]">{title}</h3>
      <p className="text-sm text-[#5B677E] mt-1 max-w-md">{description}</p>
      {actionLabel && onAction && (
        <Button onClick={onAction} size="sm" className="mt-4">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFD] p-6">
          <div className="max-w-md w-full bg-white border border-[#E2E8F0] rounded-xl p-6 text-center">
            <h1 className="text-base font-semibold text-[#101C35]">Something went wrong</h1>
            <p className="text-sm text-[#5B677E] mt-2">
              {this.state.error.message || 'An unexpected error occurred.'}
            </p>
            <Button
              className="mt-5"
              onClick={() => {
                this.setState({ error: null });
                window.location.reload();
              }}
            >
              Reload QQUERY
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
