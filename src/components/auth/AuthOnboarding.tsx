import React, { useState } from 'react';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
} from 'firebase/auth';
import { ArrowRight, Check, Info } from 'lucide-react';
import { auth, googleProvider } from '../../lib/firebase';
import { Button, Modal, QqueryLogo } from '../ui/Primitives';
import { INDUSTRIES, MAIN_CHANNEL_OPTIONS } from '../../lib/format';
import type { CurrencyCode, WorkspaceProfile } from '../../types';
import { DEFAULT_INTENT_KEYWORDS, DEFAULT_PIPELINE_STAGES } from '../../data/demoData';

export function AuthModal({
  open,
  onClose,
  onAuthenticated,
}: {
  open: boolean;
  onClose: () => void;
  onAuthenticated: () => void;
}) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onAuthenticated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, email.trim());
        setInfo('Password reset link sent. Check your inbox to finish resetting your password.');
      } else if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
        await sendEmailVerification(cred.user).catch(() => {});
        setInfo('Account created! Please verify your email before saving workspace records.');
        onAuthenticated();
        onClose();
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        onAuthenticated();
        onClose();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Email/Password sign-in is not yet enabled in your Firebase Console. Use Google Sign-In now, or enable Email/Password under Firebase Console → Authentication → Sign-in method.'
        );
      } else {
        setError(msg.replace(/^Firebase:\s*/i, ''));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        mode === 'signin'
          ? 'Sign in to QQUERY'
          : mode === 'signup'
          ? 'Create your business account'
          : 'Reset your password'
      }
      subtitle="From Inquiry to Conversion · Isolated multi-tenant workspace"
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex justify-center pb-1">
          <QqueryLogo />
        </div>

        <div className="flex gap-1 p-1 bg-[#F5F8FF] rounded-lg border border-[#EEF2F7]">
          {(
            [
              ['signin', 'Sign In'],
              ['signup', 'Create Account'],
              ['reset', 'Reset'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMode(id);
                setError(null);
                setInfo(null);
              }}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === id
                  ? 'bg-white text-[#101C35] shadow-sm'
                  : 'text-[#5B677E] hover:text-[#101C35]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode !== 'reset' && (
          <>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={handleGoogle}
              disabled={busy}
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Continue with Google
            </Button>
            <div className="flex items-center gap-3 text-xs text-[#5B677E]">
              <span className="h-px flex-1 bg-[#EEF2F7]" />
              <span>or use email</span>
              <span className="h-px flex-1 bg-[#EEF2F7]" />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Full name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Amara Okafor"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white text-[#101C35]"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-[#101C35] mb-1">Work email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white text-[#101C35]"
            />
          </div>
          {mode !== 'reset' && (
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white text-[#101C35]"
              />
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}
          {info && (
            <div className="p-3 rounded-lg bg-[#EAF0FF] border border-[#C7D7FF] text-xs text-[#101C35]">
              {info}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={busy}>
            {busy
              ? 'Processing...'
              : mode === 'signin'
              ? 'Sign in'
              : mode === 'signup'
              ? 'Create account'
              : 'Send reset link'}
          </Button>
        </form>

        <div className="flex items-start gap-2 pt-2 text-[11px] text-[#5B677E]">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#477BFF]" />
          <span>
            Google Sign-In works immediately. To enable Email/Password accounts in production, turn on the Email/Password provider in Firebase Console Authentication settings.
          </span>
        </div>
      </div>
    </Modal>
  );
}

export function OnboardingWizard({
  defaultEmail,
  onComplete,
  onCancel,
}: {
  defaultEmail?: string;
  onComplete: (profile: Omit<WorkspaceProfile, 'id' | 'ownerId' | 'onboardingCompleted'>) => Promise<void>;
  onCancel?: () => void;
}) {
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    businessName: '',
    businessEmail: defaultEmail || '',
    businessPhone: '',
    industry: 'Fashion and retail',
    country: 'Nigeria',
    website: '',
    employeeCount: '2–10 employees',
    mainChannels: ['Instagram', 'WhatsApp', 'Website'],
    monthlyEnquiryVolume: '100–500 enquiries',
    primarySalesChallenge: 'Tracking social comments and following up consistently',
    currency: 'NGN' as CurrencyCode,
  });

  const toggleChannel = (ch: string) => {
    setForm((prev) => ({
      ...prev,
      mainChannels: prev.mainChannels.includes(ch)
        ? prev.mainChannels.filter((c) => c !== ch)
        : [...prev.mainChannels, ch],
    }));
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onComplete({
        ...form,
        intentKeywords: [...DEFAULT_INTENT_KEYWORDS],
        pipelineStages: DEFAULT_PIPELINE_STAGES.map((s) => ({ ...s })),
        aiAutoDraft: true,
        aiScoreRecommendations: true,
        defaultFollowUpHours: 4,
        notificationPrefs: {
          new_enquiry: true,
          high_intent_comment: true,
          unanswered: true,
          followup_due: true,
          overdue: true,
          lead_assigned: true,
          lead_converted: true,
          email_enquiry: true,
          integration_disconnected: true,
        },
        planName: 'Starter Workspace',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFD] flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-8 py-6 border-b border-[#EEF2F7] flex items-center justify-between">
          <QqueryLogo />
          <span className="text-xs font-mono text-[#5B677E] tabular-nums">
            Step {step} of 2
          </span>
        </div>

        <form onSubmit={handleFinish} className="p-8 space-y-6">
          <div>
            <h1 className="text-xl font-bold text-[#101C35]">
              {step === 1 ? 'Tell us about your business' : 'Configure your sales channels'}
            </h1>
            <p className="text-sm text-[#5B677E] mt-1">
              Every QQUERY workspace is strictly isolated so your customers, messages, and revenue stay private.
            </p>
          </div>

          {step === 1 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#101C35] mb-1">1. Business name *</label>
                <input
                  required
                  value={form.businessName}
                  onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                  placeholder="e.g. Zuri & Co. Atelier"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#101C35] mb-1">2. Business email *</label>
                <input
                  required
                  type="email"
                  value={form.businessEmail}
                  onChange={(e) => setForm({ ...form, businessEmail: e.target.value })}
                  placeholder="sales@yourbusiness.com"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#101C35] mb-1">3. Business phone *</label>
                <input
                  required
                  value={form.businessPhone}
                  onChange={(e) => setForm({ ...form, businessPhone: e.target.value })}
                  placeholder="+234 800 000 0000"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#101C35] mb-1">4. Industry *</label>
                <select
                  value={form.industry}
                  onChange={(e) => setForm({ ...form, industry: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                >
                  {INDUSTRIES.map((ind) => (
                    <option key={ind} value={ind}>{ind}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#101C35] mb-1">5. Country *</label>
                <input
                  required
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  placeholder="Nigeria"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#101C35] mb-1">6. Website (optional)</label>
                <input
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  placeholder="https://yourbusiness.com"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#101C35] mb-1">Default currency</label>
                <select
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value as CurrencyCode })}
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                >
                  <option value="NGN">Nigerian Naira (NGN / ₦)</option>
                  <option value="USD">US Dollar (USD / $)</option>
                  <option value="GBP">British Pound (GBP / £)</option>
                  <option value="EUR">Euro (EUR / €)</option>
                </select>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#101C35] mb-1">7. Number of employees</label>
                  <select
                    value={form.employeeCount}
                    onChange={(e) => setForm({ ...form, employeeCount: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                  >
                    <option>Solo founder</option>
                    <option>2–10 employees</option>
                    <option>11–25 employees</option>
                    <option>26–100 employees</option>
                    <option>100+ employees</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101C35] mb-1">9. Monthly enquiry volume</label>
                  <select
                    value={form.monthlyEnquiryVolume}
                    onChange={(e) => setForm({ ...form, monthlyEnquiryVolume: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                  >
                    <option>Under 100 enquiries</option>
                    <option>100–500 enquiries</option>
                    <option>500–1,000 enquiries</option>
                    <option>1,000–5,000 enquiries</option>
                    <option>5,000+ enquiries</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#101C35] mb-2">8. Main communication channels</label>
                <div className="flex flex-wrap gap-2">
                  {MAIN_CHANNEL_OPTIONS.map((ch) => {
                    const active = form.mainChannels.includes(ch);
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => toggleChannel(ch)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#EAF0FF] border-[#477BFF] text-[#101C35]'
                            : 'bg-white border-[#E2E8F0] text-[#5B677E] hover:border-[#CBD5E1]'
                        }`}
                      >
                        {active && <Check className="w-3 h-3 text-[#477BFF]" />}
                        {ch}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#101C35] mb-1">10. Primary sales challenge</label>
                <textarea
                  rows={3}
                  value={form.primarySalesChallenge}
                  onChange={(e) => setForm({ ...form, primarySalesChallenge: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg resize-none"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-[#EEF2F7]">
            {step === 1 ? (
              onCancel ? (
                <Button type="button" variant="ghost" onClick={onCancel}>
                  Back to Demo Preview
                </Button>
              ) : (
                <span />
              )
            ) : (
              <Button type="button" variant="secondary" onClick={() => setStep(1)}>
                Back
              </Button>
            )}

            {step === 1 ? (
              <Button
                type="button"
                onClick={() => {
                  if (!form.businessName.trim() || !form.businessEmail.trim()) return;
                  setStep(2);
                }}
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Creating workspace...' : 'Launch QQUERY Workspace'}
              </Button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
