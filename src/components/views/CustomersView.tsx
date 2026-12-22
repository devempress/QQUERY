import React, { useMemo, useState } from 'react';
import {
  Download,
  GitMerge,
  Plus,
  Search,
  Trash2,
  AlertTriangle,
  Edit3,
} from 'lucide-react';
import {
  exportToCsv,
  formatMoney,
  formatRelativeTime,
  formatShortDate,
} from '../../lib/format';
import type {
  CustomerRecord,
  PlatformSource,
  WorkspaceState,
} from '../../types';
import { Avatar, Button, EmptyState, Modal, PlatformIcon } from '../ui/Primitives';

export function CustomersView({
  state,
  focusedCustomerId,
  onClearFocus,
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onMergeCustomers,
  onAddNote,
  onToast,
}: {
  state: WorkspaceState;
  focusedCustomerId: string | null;
  onClearFocus: () => void;
  onAddCustomer: (c: Omit<CustomerRecord, 'id' | 'firstInteractionDate' | 'lastInteractionDate' | 'totalInteractions' | 'notes' | 'purchaseHistory'>) => void;
  onUpdateCustomer: (id: string, patch: Partial<CustomerRecord>) => void;
  onDeleteCustomer: (id: string) => void;
  onMergeCustomers: (primaryId: string, duplicateId: string) => void;
  onAddNote: (customerId: string, text: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { workspace, customers, members, enquiries, leads } = state;
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(focusedCustomerId);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<CustomerRecord | null>(null);
  const [mergePair, setMergePair] = useState<[CustomerRecord, CustomerRecord] | null>(null);
  const [noteText, setNoteText] = useState('');
  const [tagInput, setTagInput] = useState('');

  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    company: '',
    location: '',
    sourcePlatform: 'Instagram' as PlatformSource,
    leadStatus: 'New',
    assignedRepId: members[0]?.uid || '',
    estimatedValue: 0,
    tags: '',
    consentOptIn: true,
  });

  const activeId = focusedCustomerId || selectedId;
  const activeCustomer = useMemo(
    () => customers.find((c) => c.id === activeId) || null,
    [customers, activeId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.company || '').toLowerCase().includes(q) ||
        (c.location || '').toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [customers, search]);

  // Detect duplicate name groups for human confirmation
  const duplicatePairs = useMemo(() => {
    const pairs: [CustomerRecord, CustomerRecord][] = [];
    for (let i = 0; i < customers.length; i++) {
      for (let j = i + 1; j < customers.length; j++) {
        const a = customers[i];
        const b = customers[j];
        const sameName = a.fullName.trim().toLowerCase() === b.fullName.trim().toLowerCase();
        const sameEmail = Boolean(a.email && b.email && a.email.toLowerCase() === b.email.toLowerCase());
        const samePhone = Boolean(a.phone && b.phone && a.phone === b.phone);
        if (sameName || sameEmail || samePhone) {
          pairs.push([a, b]);
        }
      }
    }
    return pairs;
  }, [customers]);

  const timeline = useMemo(() => {
    if (!activeCustomer) return [];
    const items = [
      ...enquiries
        .filter((e) => e.customerId === activeCustomer.id)
        .map((e) => ({
          id: `enq_${e.id}`,
          date: e.receivedAt,
          label: `${e.platform} · ${e.interactionType}`,
          body: e.content,
        })),
      ...leads
        .filter((l) => l.customerId === activeCustomer.id)
        .map((l) => ({
          id: `lead_${l.id}`,
          date: l.createdAt,
          label: `Pipeline Lead · ${l.stage}`,
          body: `${l.summary} (${formatMoney(l.estimatedValue, workspace.currency)})`,
        })),
      ...activeCustomer.purchaseHistory.map((p) => ({
        id: `pur_${p.id}`,
        date: p.date,
        label: 'Purchase Confirmed',
        body: `${p.item} — ${formatMoney(p.amount, workspace.currency)}`,
      })),
    ];
    return items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [activeCustomer, enquiries, leads, workspace.currency]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      fullName: '',
      phone: '',
      email: '',
      company: '',
      location: '',
      sourcePlatform: 'Instagram',
      leadStatus: 'New',
      assignedRepId: members[0]?.uid || '',
      estimatedValue: 0,
      tags: '',
      consentOptIn: true,
    });
    setShowAdd(true);
  };

  const openEdit = (c: CustomerRecord) => {
    setEditing(c);
    setForm({
      fullName: c.fullName,
      phone: c.phone || '',
      email: c.email || '',
      company: c.company || '',
      location: c.location || '',
      sourcePlatform: c.sourcePlatform,
      leadStatus: c.leadStatus,
      assignedRepId: c.assignedRepId || '',
      estimatedValue: c.estimatedValue,
      tags: c.tags.join(', '),
      consentOptIn: c.consentOptIn,
    });
    setShowAdd(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const tags = form.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (editing) {
      onUpdateCustomer(editing.id, {
        ...form,
        estimatedValue: Number(form.estimatedValue) || 0,
        tags,
      });
    } else {
      onAddCustomer({
        ...form,
        estimatedValue: Number(form.estimatedValue) || 0,
        tags,
        isDemo: Boolean(workspace.isDemo),
      });
    }
    setShowAdd(false);
  };

  const handleExport = () => {
    exportToCsv(
      `qquery-customers-${new Date().toISOString().slice(0, 10)}.csv`,
      filtered.map((c) => ({
        Name: c.fullName,
        Email: c.email || '',
        Phone: c.phone || '',
        Company: c.company || '',
        Location: c.location || '',
        Source: c.sourcePlatform,
        Status: c.leadStatus,
        EstimatedValue: c.estimatedValue,
        Currency: workspace.currency,
        Interactions: c.totalInteractions,
        ConsentOptIn: c.consentOptIn,
      }))
    );
    onToast('Customer records exported to CSV.', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#101C35]">Customers (CRM)</h1>
          <p className="text-sm text-[#5B677E] mt-0.5">
            {customers.length} unified customer profiles · Multi-channel history with explicit duplicate confirmation
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleExport} disabled={filtered.length === 0}>
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </Button>
          <Button size="sm" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" />
            Add Customer
          </Button>
        </div>
      </div>

      {/* Potential Duplicate Review Notice */}
      {duplicatePairs.length > 0 && (
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                {duplicatePairs.length} potential duplicate profile pair(s) need human verification
              </div>
              <div className="text-amber-900/80 mt-0.5">
                Matching name "{duplicatePairs[0][0].fullName}" found across records. Review identifiers before merging.
              </div>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setMergePair(duplicatePairs[0])}>
            <GitMerge className="w-3.5 h-3.5" />
            Review & Merge
          </Button>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#5B677E] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email, phone, company, location, tag..."
          className="w-full pl-9 pr-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No customer records found"
          description="Add your first customer or convert an enquiry from the Unified Inbox to build your CRM timeline."
          actionLabel="Add Customer"
          onAction={openCreate}
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
          {/* Customer Table */}
          <div className={`${activeCustomer ? 'xl:col-span-2' : 'xl:col-span-3'} rounded-xl border border-[#E2E8F0] bg-white overflow-x-auto`}>
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFD] border-b border-[#E2E8F0] text-[#5B677E] font-medium">
                <tr>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-3">Source</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Interactions</th>
                  <th className="py-3 px-3 text-right">Est. Value</th>
                  <th className="py-3 px-4 text-right">Last Seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F7]">
                {filtered.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => {
                      onClearFocus();
                      setSelectedId(c.id);
                    }}
                    className={`cursor-pointer transition-colors ${
                      activeCustomer?.id === c.id ? 'bg-[#EAF0FF]' : 'hover:bg-[#F8FAFD]'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={c.fullName} src={c.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#101C35] truncate">{c.fullName}</div>
                          <div className="text-[11px] text-[#5B677E] truncate">
                            {c.company || c.email || c.phone || c.location || 'No contact verified'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center gap-1.5 text-[#101C35]">
                        <PlatformIcon platform={c.sourcePlatform} className="w-3.5 h-3.5 text-[#5B677E]" />
                        {c.sourcePlatform}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[#101C35]">{c.leadStatus}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#5B677E]">
                      {c.totalInteractions}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#101C35]">
                      {formatMoney(c.estimatedValue, workspace.currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#5B677E]">
                      {formatRelativeTime(c.lastInteractionDate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Customer 360 Profile Inspector */}
          {activeCustomer && (
            <aside className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={activeCustomer.fullName} src={activeCustomer.avatarUrl} size="lg" />
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-[#101C35] truncate">{activeCustomer.fullName}</h2>
                    <div className="text-xs text-[#5B677E] truncate">
                      {activeCustomer.company || activeCustomer.location || activeCustomer.sourcePlatform}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(activeCustomer)}
                    aria-label="Edit customer"
                    className="p-1.5 text-[#5B677E] hover:text-[#101C35] hover:bg-[#F5F8FF] rounded-lg cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteCustomer(activeCustomer.id);
                      setSelectedId(null);
                      onClearFocus();
                    }}
                    aria-label="Delete customer"
                    className="p-1.5 text-[#5B677E] hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs border-y border-[#EEF2F7] py-3">
                <div>
                  <div className="text-[#5B677E]">Email</div>
                  <div className="font-medium text-[#101C35] truncate">{activeCustomer.email || '—'}</div>
                </div>
                <div>
                  <div className="text-[#5B677E]">Phone</div>
                  <div className="font-mono tabular-nums text-[#101C35]">{activeCustomer.phone || '—'}</div>
                </div>
                <div>
                  <div className="text-[#5B677E]">First interaction</div>
                  <div className="font-mono tabular-nums text-[#101C35]">{formatShortDate(activeCustomer.firstInteractionDate)}</div>
                </div>
                <div>
                  <div className="text-[#5B677E]">Estimated value</div>
                  <div className="font-mono tabular-nums font-semibold text-[#101C35]">
                    {formatMoney(activeCustomer.estimatedValue, workspace.currency)}
                  </div>
                </div>
                <div className="col-span-2 flex items-center justify-between pt-1">
                  <span className="text-[#5B677E]">Messaging consent / Opt-in</span>
                  <button
                    type="button"
                    onClick={() => onUpdateCustomer(activeCustomer.id, { consentOptIn: !activeCustomer.consentOptIn })}
                    className={`text-xs font-medium cursor-pointer ${activeCustomer.consentOptIn ? 'text-emerald-700' : 'text-red-700'}`}
                  >
                    {activeCustomer.consentOptIn ? 'Opted in (toggle)' : 'Opted out (toggle)'}
                  </button>
                </div>
              </div>

              {/* Tags */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#101C35]">Tags</div>
                <div className="text-xs text-[#5B677E]">
                  {activeCustomer.tags.length > 0 ? activeCustomer.tags.join(' · ') : 'No tags yet'}
                </div>
                <div className="flex gap-2">
                  <input
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    placeholder="Add tag..."
                    className="flex-1 px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const t = tagInput.trim();
                      if (!t || activeCustomer.tags.includes(t)) return;
                      onUpdateCustomer(activeCustomer.id, { tags: [...activeCustomer.tags, t] });
                      setTagInput('');
                    }}
                  >
                    Add
                  </Button>
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#101C35]">Notes</div>
                <div className="space-y-2 max-h-36 overflow-y-auto q-scroll">
                  {activeCustomer.notes.length === 0 ? (
                    <div className="text-xs text-[#5B677E]">No notes added yet.</div>
                  ) : (
                    activeCustomer.notes.map((n) => (
                      <div key={n.id} className="p-2.5 rounded-lg bg-[#F8FAFD] border border-[#EEF2F7] text-xs">
                        <p className="text-[#101C35]">{n.text}</p>
                        <div className="text-[11px] text-[#5B677E] mt-1">
                          {n.author} · {formatRelativeTime(n.createdAt)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Write an internal note..."
                    className="flex-1 px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                  />
                  <Button
                    size="sm"
                    onClick={() => {
                      if (!noteText.trim()) return;
                      onAddNote(activeCustomer.id, noteText.trim());
                      setNoteText('');
                    }}
                  >
                    Save
                  </Button>
                </div>
              </div>

              {/* Unified Cross-Channel Timeline */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#101C35]">Unified Interaction Timeline</div>
                {timeline.length === 0 ? (
                  <div className="text-xs text-[#5B677E]">No cross-channel events linked yet.</div>
                ) : (
                  <div className="space-y-2.5 max-h-56 overflow-y-auto q-scroll">
                    {timeline.map((ev) => (
                      <div key={ev.id} className="pb-2.5 border-b border-[#EEF2F7] last:border-b-0 text-xs">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[#477BFF]">{ev.label}</span>
                          <span className="font-mono tabular-nums text-[#5B677E]">{formatRelativeTime(ev.date)}</span>
                        </div>
                        <p className="text-[#101C35] mt-0.5 line-clamp-2">{ev.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      <Modal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        title={editing ? 'Edit Customer' : 'Add New Customer'}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-[#101C35] mb-1">Full name *</label>
              <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Email</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Company</label>
              <input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Location</label>
              <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Source platform</label>
              <select value={form.sourcePlatform} onChange={(e) => setForm({ ...form, sourcePlatform: e.target.value as PlatformSource })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white">
                {['Instagram', 'WhatsApp', 'Facebook', 'Website', 'Email', 'LinkedIn', 'TikTok', 'X', 'YouTube'].map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Estimated deal value ({workspace.currency})</label>
              <input type="number" min={0} value={form.estimatedValue} onChange={(e) => setForm({ ...form, estimatedValue: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg font-mono tabular-nums" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-[#101C35] mb-1">Tags (comma separated)</label>
              <input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="VIP, Wholesale, Abuja" className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#101C35]">
            <input type="checkbox" checked={form.consentOptIn} onChange={(e) => setForm({ ...form, consentOptIn: e.target.checked })} />
            Customer has opted in to messaging and follow-ups
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button type="submit">{editing ? 'Save changes' : 'Create customer'}</Button>
          </div>
        </form>
      </Modal>

      {/* Merge Duplicate Customers Confirmation Modal */}
      <Modal
        open={Boolean(mergePair)}
        onClose={() => setMergePair(null)}
        title="Confirm Duplicate Customer Merge"
        subtitle="Compare verified identifiers carefully. Records are never merged automatically by name alone."
        maxWidth="max-w-xl"
      >
        {mergePair && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              {mergePair.map((c, idx) => (
                <div key={c.id} className="p-3.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFD] space-y-1.5">
                  <div className="font-semibold text-[#101C35]">
                    {idx === 0 ? 'Primary Profile' : 'Candidate Duplicate'}
                  </div>
                  <div className="text-sm font-bold text-[#101C35]">{c.fullName}</div>
                  <div>Source: {c.sourcePlatform}</div>
                  <div>Email: {c.email || 'Not verified'}</div>
                  <div className="font-mono">Phone: {c.phone || 'Not verified'}</div>
                  <div>Location: {c.location || '—'}</div>
                  <div className="font-mono">Interactions: {c.totalInteractions}</div>
                  <div className="font-mono font-semibold">{formatMoney(c.estimatedValue, workspace.currency)}</div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" size="sm" onClick={() => setMergePair(null)}>
                Keep Separate
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  onMergeCustomers(mergePair[0].id, mergePair[1].id);
                  setMergePair(null);
                }}
              >
                <GitMerge className="w-3.5 h-3.5" />
                Merge into Primary
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
