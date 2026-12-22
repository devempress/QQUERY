import React, { useState } from 'react';
import { Download, Plus, RefreshCw, Shield, Trash2 } from 'lucide-react';
import {
  CURRENCY_META,
  INDUSTRIES,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  exportToCsv,
  formatRelativeTime,
} from '../../lib/format';
import type {
  CurrencyCode,
  MemberRole,
  WorkspaceProfile,
  WorkspaceState,
} from '../../types';
import { Avatar, Button, Modal } from '../ui/Primitives';

export function TeamView({
  state,
  onInviteMember,
  onUpdateRole,
  onRemoveMember,
}: {
  state: WorkspaceState;
  onInviteMember: (fullName: string, email: string, role: MemberRole) => void;
  onUpdateRole: (uid: string, role: MemberRole) => void;
  onRemoveMember: (uid: string) => void;
}) {
  const { members } = state;
  const [showInvite, setShowInvite] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', role: 'sales_rep' as MemberRole });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.email.trim()) return;
    onInviteMember(form.fullName.trim(), form.email.trim(), form.role);
    setShowInvite(false);
    setForm({ fullName: '', email: '', role: 'sales_rep' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#101C35]">Team & Role Permissions</h1>
          <p className="text-sm text-[#5B677E] mt-0.5">
            Invite team members and manage least-privilege access across your isolated workspace.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowInvite(true)}>
          <Plus className="w-3.5 h-3.5" />
          Invite Member
        </Button>
      </div>

      <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F8FAFD] border-b border-[#E2E8F0] text-[#5B677E]">
            <tr>
              <th className="py-3 px-5">Member</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Response Rate</th>
              <th className="py-3 px-5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF2F7]">
            {members.map((m) => (
              <tr key={m.uid} className="hover:bg-[#F8FAFD]">
                <td className="py-3 px-5">
                  <div className="flex items-center gap-3">
                    <Avatar name={m.fullName} src={m.avatarUrl} size="sm" />
                    <div>
                      <div className="font-semibold text-[#101C35]">{m.fullName}</div>
                      <div className="text-[11px] text-[#5B677E]">{m.email}</div>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-4">
                  <select
                    disabled={m.role === 'owner'}
                    value={m.role}
                    onChange={(e) => onUpdateRole(m.uid, e.target.value as MemberRole)}
                    className="px-2.5 py-1 text-xs border border-[#E2E8F0] rounded-md bg-white disabled:opacity-60"
                  >
                    {(Object.keys(ROLE_LABELS) as MemberRole[]).map((r) => (
                      <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                    ))}
                  </select>
                </td>
                <td className="py-3 px-4">
                  <span className={m.status === 'active' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                    {m.status === 'active' ? 'Active' : 'Invited'}
                  </span>
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">
                  {m.responseRate ? `${m.responseRate}%` : '—'}
                </td>
                <td className="py-3 px-5 text-right">
                  {m.role !== 'owner' && (
                    <button
                      type="button"
                      onClick={() => onRemoveMember(m.uid)}
                      className="p-1.5 text-[#5B677E] hover:text-red-700 rounded cursor-pointer"
                      aria-label={`Remove ${m.fullName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Role Permissions Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {(Object.keys(ROLE_LABELS) as MemberRole[]).map((role) => (
          <div key={role} className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
            <h2 className="text-sm font-semibold text-[#101C35]">{ROLE_LABELS[role]}</h2>
            <ul className="space-y-1.5 text-xs text-[#5B677E]">
              {ROLE_PERMISSIONS[role].map((p) => (
                <li key={p} className="leading-snug">· {p}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <Modal open={showInvite} onClose={() => setShowInvite(false)} title="Invite Team Member">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#101C35] mb-1">Full name *</label>
            <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#101C35] mb-1">Work email *</label>
            <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#101C35] mb-1">Role</label>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as MemberRole })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white">
              <option value="admin">Administrator</option>
              <option value="sales_manager">Sales Manager</option>
              <option value="sales_rep">Sales Representative</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowInvite(false)}>Cancel</Button>
            <Button type="submit">Send Invite</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

const SETTINGS_SECTIONS = [
  ['business', 'Business Profile'],
  ['notifications', 'Notifications'],
  ['ai', 'AI & Follow-up'],
  ['pipeline', 'Pipeline Stages'],
  ['security', 'Security & Audit Logs'],
  ['data', 'Data Export & Demo'],
  ['billing', 'Billing & Subscription'],
] as const;

export function SettingsView({
  state,
  onUpdateWorkspace,
  onResetDemo,
  onClearDemo,
  onToast,
}: {
  state: WorkspaceState;
  onUpdateWorkspace: (patch: Partial<WorkspaceProfile>) => void;
  onResetDemo: () => void;
  onClearDemo: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { workspace, auditLogs, customers, leads, enquiries } = state;
  const [section, setSection] = useState<(typeof SETTINGS_SECTIONS)[number][0]>('business');
  const [bizForm, setBizForm] = useState({
    businessName: workspace.businessName,
    businessEmail: workspace.businessEmail,
    businessPhone: workspace.businessPhone,
    industry: workspace.industry,
    country: workspace.country,
    website: workspace.website || '',
    currency: workspace.currency,
  });

  const handleSaveBiz = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateWorkspace(bizForm);
    onToast('Business profile saved.', 'success');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[#101C35]">Settings</h1>
        <p className="text-sm text-[#5B677E] mt-0.5">
          Manage your business profile, currency, AI preferences, notifications, security audit logs, and data controls.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <aside className="space-y-0.5">
          {SETTINGS_SECTIONS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                section === id
                  ? 'bg-[#EAF0FF] text-[#101C35]'
                  : 'text-[#5B677E] hover:bg-[#F8FAFD] hover:text-[#101C35]'
              }`}
            >
              {label}
            </button>
          ))}
        </aside>

        <div className="lg:col-span-3 rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5">
          {section === 'business' && (
            <form onSubmit={handleSaveBiz} className="space-y-4">
              <h2 className="text-base font-semibold text-[#101C35]">Business Profile</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#101C35] mb-1">Business name</label>
                  <input value={bizForm.businessName} onChange={(e) => setBizForm({ ...bizForm, businessName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101C35] mb-1">Business email</label>
                  <input type="email" value={bizForm.businessEmail} onChange={(e) => setBizForm({ ...bizForm, businessEmail: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101C35] mb-1">Phone number</label>
                  <input value={bizForm.businessPhone} onChange={(e) => setBizForm({ ...bizForm, businessPhone: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101C35] mb-1">Industry</label>
                  <select value={bizForm.industry} onChange={(e) => setBizForm({ ...bizForm, industry: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white">
                    {INDUSTRIES.map((i) => <option key={i} value={i}>{i}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101C35] mb-1">Country</label>
                  <input value={bizForm.country} onChange={(e) => setBizForm({ ...bizForm, country: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101C35] mb-1">Default Currency</label>
                  <select
                    value={bizForm.currency}
                    onChange={(e) => setBizForm({ ...bizForm, currency: e.target.value as CurrencyCode })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                  >
                    {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((c) => (
                      <option key={c} value={c}>{CURRENCY_META[c].label}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#101C35] mb-1">Website</label>
                  <input value={bizForm.website} onChange={(e) => setBizForm({ ...bizForm, website: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
                </div>
              </div>
              <Button type="submit" size="sm">Save Business Profile</Button>
            </form>
          )}

          {section === 'notifications' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-[#101C35]">Notification Preferences</h2>
              <div className="divide-y divide-[#EEF2F7]">
                {[
                  ['new_enquiry', 'New enquiry received'],
                  ['high_intent_comment', 'New high-intent social comment'],
                  ['unanswered', 'Unanswered message escalation'],
                  ['followup_due', 'Follow-up due reminder'],
                  ['overdue', 'Overdue follow-up alert'],
                  ['lead_assigned', 'Lead assigned to me'],
                  ['lead_converted', 'Lead converted (Deal Won)'],
                  ['email_enquiry', 'New email enquiry'],
                  ['integration_disconnected', 'Integration disconnected or approval required'],
                ].map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between py-3 text-sm text-[#101C35] cursor-pointer">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(workspace.notificationPrefs[key])}
                      onChange={(e) =>
                        onUpdateWorkspace({
                          notificationPrefs: { ...workspace.notificationPrefs, [key]: e.target.checked },
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {section === 'ai' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-[#101C35]">AI & Follow-up Settings</h2>
              <label className="flex items-center justify-between py-2 text-sm text-[#101C35]">
                <div>
                  <div className="font-medium">Generate AI reply drafts for human approval</div>
                  <div className="text-xs text-[#5B677E]">Drafts are never sent automatically without explicit approval.</div>
                </div>
                <input
                  type="checkbox"
                  checked={workspace.aiAutoDraft}
                  onChange={(e) => onUpdateWorkspace({ aiAutoDraft: e.target.checked })}
                />
              </label>
              <label className="flex items-center justify-between py-2 text-sm text-[#101C35]">
                <div>
                  <div className="font-medium">Show AI lead scoring recommendations</div>
                  <div className="text-xs text-[#5B677E]">Sales reps can override scores on any lead at any time.</div>
                </div>
                <input
                  type="checkbox"
                  checked={workspace.aiScoreRecommendations}
                  onChange={(e) => onUpdateWorkspace({ aiScoreRecommendations: e.target.checked })}
                />
              </label>
              <div>
                <label className="block text-xs font-medium text-[#101C35] mb-1">Default follow-up SLA (hours)</label>
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={workspace.defaultFollowUpHours}
                  onChange={(e) => onUpdateWorkspace({ defaultFollowUpHours: Number(e.target.value) || 4 })}
                  className="w-32 px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg font-mono tabular-nums"
                />
              </div>
            </div>
          )}

          {section === 'pipeline' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-[#101C35]">Pipeline Stages ({workspace.pipelineStages.length})</h2>
              <div className="divide-y divide-[#EEF2F7] text-sm">
                {workspace.pipelineStages.map((s, idx) => (
                  <div key={s.id} className="flex items-center justify-between py-2.5">
                    <span className="text-[#101C35]">
                      <span className="font-mono text-xs text-[#5B677E] mr-2">{idx + 1}.</span>
                      {s.name}
                    </span>
                    <span className="text-xs text-[#5B677E]">
                      {s.isWon ? 'Won outcome' : s.isLost ? 'Lost outcome' : 'Active stage'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'security' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#477BFF]" />
                <h2 className="text-base font-semibold text-[#101C35]">Security & Audit Logs</h2>
              </div>
              <p className="text-xs text-[#5B677E]">
                Multi-tenant Firestore rules enforce workspace isolation, verified accounts, role checks, and immutable append-only audit logs.
              </p>
              <div className="divide-y divide-[#EEF2F7] border border-[#EEF2F7] rounded-lg text-xs">
                {auditLogs.map((a) => (
                  <div key={a.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <strong className="text-[#101C35]">{a.actor}</strong>{' '}
                      <span className="text-[#5B677E]">{a.action}</span>{' '}
                      <span className="text-[#101C35]">({a.target})</span>
                    </div>
                    <span className="font-mono text-[11px] text-[#5B677E] shrink-0">{formatRelativeTime(a.createdAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'data' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-[#101C35]">Data Export & Demo Controls</h2>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    exportToCsv('qquery-customers.csv', customers.map((c) => ({ Name: c.fullName, Email: c.email, Phone: c.phone, Source: c.sourcePlatform, Value: c.estimatedValue })));
                    onToast('Exported customers CSV.', 'success');
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Customers ({customers.length})
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    exportToCsv('qquery-leads.csv', leads.map((l) => ({ Customer: l.customerName, Source: l.source, Stage: l.stage, Value: l.estimatedValue, Score: l.aiScore })));
                    onToast('Exported leads CSV.', 'success');
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Leads ({leads.length})
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    exportToCsv('qquery-enquiries.csv', enquiries.map((e) => ({ Customer: e.customerName, Platform: e.platform, Type: e.interactionType, Content: e.content, Status: e.responseStatus })));
                    onToast('Exported enquiries CSV.', 'success');
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Enquiries ({enquiries.length})
                </Button>
              </div>
              {workspace.isDemo && (
                <div className="pt-4 border-t border-[#EEF2F7] space-y-2">
                  <div className="text-sm font-semibold text-[#101C35]">Demo Preview Dataset</div>
                  <p className="text-xs text-[#5B677E]">
                    Demo records are isolated from real customer accounts. You can reset or clear demo records anytime.
                  </p>
                  <div className="flex gap-2">
                    <Button variant="secondary" size="sm" onClick={onResetDemo}>
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reset Demo Data
                    </Button>
                    <Button variant="danger" size="sm" onClick={onClearDemo}>
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear Demo Data
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {section === 'billing' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-[#101C35]">Billing & Subscription</h2>
              <div className="p-4 rounded-xl bg-[#F5F8FF] border border-[#DCE6FF] space-y-1">
                <div className="text-sm font-semibold text-[#101C35]">{workspace.planName}</div>
                <p className="text-xs text-[#5B677E]">
                  No payment method is connected in preview mode. Connect your preferred billing provider before commercial rollout.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {[
                  { name: 'Starter', desc: 'For solo founders', price: '₦18,000 / mo', limit: '2 seats · 500 enquiries/mo' },
                  { name: 'Growth', desc: 'For growing sales teams', price: '₦48,000 / mo', limit: '10 seats · 5,000 enquiries/mo' },
                  { name: 'Scale', desc: 'For multi-branch operations', price: '₦120,000 / mo', limit: 'Unlimited seats & webhooks' },
                ].map((p) => (
                  <div key={p.name} className="p-4 rounded-lg border border-[#E2E8F0] space-y-1.5">
                    <div className="font-semibold text-[#101C35]">{p.name}</div>
                    <div className="text-[#5B677E]">{p.desc}</div>
                    <div className="font-mono font-bold text-sm text-[#101C35] pt-1">{p.price}</div>
                    <div className="text-[#5B677E]">{p.limit}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
