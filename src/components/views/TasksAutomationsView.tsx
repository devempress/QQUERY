import React, { useMemo, useState } from 'react';
import { CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react';
import { formatRelativeTime, isDueToday, isOverdue } from '../../lib/format';
import type {
  AutomationRule,
  FollowUpTask,
  PriorityLevel,
  WorkspaceState,
} from '../../types';
import { Button, EmptyState, Modal } from '../ui/Primitives';

export function FollowUpsView({
  state,
  onAddTask,
  onToggleTask,
  onDeleteTask,
}: {
  state: WorkspaceState;
  onAddTask: (task: Omit<FollowUpTask, 'id' | 'completed'>) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
}) {
  const { tasks, members, leads, customers, workspace } = state;
  const [filter, setFilter] = useState<'pending' | 'overdue' | 'today' | 'completed'>('pending');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    dueDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 16),
    assignedRepId: members[0]?.uid || '',
    linkedLeadId: '',
    priority: 'medium' as PriorityLevel,
  });

  const filtered = useMemo(() => {
    return tasks
      .filter((t) => {
        if (filter === 'completed') return t.completed;
        if (filter === 'overdue') return !t.completed && isOverdue(t.dueDate);
        if (filter === 'today') return !t.completed && isDueToday(t.dueDate);
        return !t.completed;
      })
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  }, [tasks, filter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const lead = leads.find((l) => l.id === form.linkedLeadId);
    onAddTask({
      title: form.title.trim(),
      description: form.description.trim() || undefined,
      dueDate: new Date(form.dueDate).toISOString(),
      assignedRepId: form.assignedRepId || undefined,
      linkedLeadId: form.linkedLeadId || undefined,
      linkedCustomerId: lead?.customerId,
      linkedCustomerName: lead?.customerName || customers[0]?.fullName,
      origin: 'Manual',
      priority: form.priority,
      isDemo: Boolean(workspace.isDemo),
    });
    setShowAdd(false);
    setForm({
      title: '',
      description: '',
      dueDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 16),
      assignedRepId: members[0]?.uid || '',
      linkedLeadId: '',
      priority: 'medium',
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#101C35]">Follow-ups & Tasks</h1>
          <p className="text-sm text-[#5B677E] mt-0.5">
            Track reminders, quotations awaiting reply, and team assignments.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowAdd(true)}>
          <Plus className="w-3.5 h-3.5" />
          New Follow-up Task
        </Button>
      </div>

      <div className="flex items-center gap-1 p-1 bg-[#F5F8FF] rounded-lg border border-[#EEF2F7] w-fit">
        {(
          [
            ['pending', 'Open'],
            ['overdue', 'Overdue'],
            ['today', 'Due Today'],
            ['completed', 'Completed'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              filter === id ? 'bg-white text-[#101C35] shadow-sm' : 'text-[#5B677E] hover:text-[#101C35]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No follow-up tasks here"
          description="Create a task linked to a lead or customer so no quotation goes cold."
          actionLabel="Create Task"
          onAction={() => setShowAdd(true)}
        />
      ) : (
        <div className="rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#EEF2F7]">
          {filtered.map((t) => {
            const rep = members.find((m) => m.uid === t.assignedRepId);
            const late = !t.completed && isOverdue(t.dueDate);
            return (
              <div key={t.id} className="p-4 flex items-start gap-3 hover:bg-[#F8FAFD] transition-colors">
                <button
                  type="button"
                  onClick={() => onToggleTask(t.id)}
                  className="mt-0.5 text-[#94A3B8] hover:text-emerald-600 cursor-pointer"
                  aria-label="Toggle task completion"
                >
                  {t.completed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Circle className="w-4 h-4" />
                  )}
                </button>
                <div className="flex-1 min-w-0">
                  <div className={`text-sm font-semibold ${t.completed ? 'line-through text-[#5B677E]' : 'text-[#101C35]'}`}>
                    {t.title}
                  </div>
                  {t.description && <p className="text-xs text-[#5B677E] mt-0.5">{t.description}</p>}
                  <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-[#5B677E]">
                    {t.linkedCustomerName && <span className="font-medium text-[#101C35]">{t.linkedCustomerName}</span>}
                    {rep && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Assigned to {rep.fullName}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className={late ? 'text-red-700 font-medium' : ''}>
                      {late ? 'Overdue' : 'Due'} {formatRelativeTime(t.dueDate)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{t.priority} priority</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteTask(t.id)}
                  className="p-1.5 text-[#5B677E] hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                  aria-label="Delete task"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Schedule Follow-up Task">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#101C35] mb-1">Task title *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Follow up on quotation" className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#101C35] mb-1">Description</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg resize-none" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Deadline</label>
              <input type="datetime-local" required value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Priority</label>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as PriorityLevel })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white">
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Assign to</label>
              <select value={form.assignedRepId} onChange={(e) => setForm({ ...form, assignedRepId: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white">
                {members.map((m) => (
                  <option key={m.uid} value={m.uid}>{m.fullName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Link to lead</label>
              <select value={form.linkedLeadId} onChange={(e) => setForm({ ...form, linkedLeadId: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white">
                <option value="">None</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>{l.customerName}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button type="submit">Create Task</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AutomationsView({
  state,
  onToggleRule,
  onAddRule,
  onDeleteRule,
}: {
  state: WorkspaceState;
  onToggleRule: (id: string, field: 'active' | 'requiresApproval') => void;
  onAddRule: (rule: Omit<AutomationRule, 'id' | 'executionsCount'>) => void;
  onDeleteRule: (id: string) => void;
}) {
  const { automations, workspace } = state;
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: '',
    trigger: 'When a new enquiry is received',
    condition: 'High-intent keyword detected',
    action: 'Assign rep and schedule follow-up reminder',
    delay: '1 hour',
    frequency: 'Once per lead',
    channel: 'All Channels',
    requiresApproval: true,
    active: true,
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    onAddRule({ ...form, isDemo: Boolean(workspace.isDemo) });
    setShowCreate(false);
    setForm({
      name: '',
      trigger: 'When a new enquiry is received',
      condition: 'High-intent keyword detected',
      action: 'Assign rep and schedule follow-up reminder',
      delay: '1 hour',
      frequency: 'Once per lead',
      channel: 'All Channels',
      requiresApproval: true,
      active: true,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#101C35]">Follow-up Automation</h1>
          <p className="text-sm text-[#5B677E] mt-0.5">
            Rules respect messaging consent, platform message windows, and never send external messages without approval and authenticated credentials.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowCreate(true)}>
          <Plus className="w-3.5 h-3.5" />
          Create Custom Rule
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {automations.map((rule) => (
          <div
            key={rule.id}
            className="rounded-xl border border-[#E2E8F0] bg-white p-5 flex flex-col gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#101C35]">{rule.name}</h2>
                <div className="text-xs text-[#477BFF] mt-0.5">{rule.trigger}</div>
              </div>
              <button
                type="button"
                onClick={() => onToggleRule(rule.id, 'active')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                  rule.active
                    ? 'bg-[#EAF0FF] border-[#477BFF] text-[#101C35]'
                    : 'bg-[#F8FAFD] border-[#E2E8F0] text-[#5B677E]'
                }`}
              >
                {rule.active ? 'Active' : 'Paused'}
              </button>
            </div>
            <div className="text-xs text-[#5B677E] space-y-1">
              <div><strong className="text-[#101C35]">Condition:</strong> {rule.condition}</div>
              <div><strong className="text-[#101C35]">Action:</strong> {rule.action}</div>
              <div>
                Delay: {rule.delay} · Frequency: {rule.frequency} · Channel: {rule.channel}
              </div>
            </div>
            <div className="flex items-center justify-between pt-3 mt-auto border-t border-[#EEF2F7] text-xs">
              <button
                type="button"
                onClick={() => onToggleRule(rule.id, 'requiresApproval')}
                className="text-[#5B677E] hover:text-[#101C35] cursor-pointer"
              >
                Approval: <strong className={rule.requiresApproval ? 'text-[#101C35]' : 'text-amber-700'}>{rule.requiresApproval ? 'Required' : 'Internal only'}</strong>
              </button>
              <div className="flex items-center gap-3">
                <span className="font-mono tabular-nums text-[#5B677E]">{rule.executionsCount} runs</span>
                <button
                  type="button"
                  onClick={() => onDeleteRule(rule.id)}
                  className="text-[#5B677E] hover:text-red-700 cursor-pointer"
                  aria-label="Delete rule"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Automation Rule">
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#101C35] mb-1">Rule name *</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Weekend WhatsApp SLA reminder" className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#101C35] mb-1">Trigger</label>
            <select value={form.trigger} onChange={(e) => setForm({ ...form, trigger: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white">
              <option>When a new enquiry is received</option>
              <option>When a high-intent comment is captured</option>
              <option>When a quotation is sent</option>
              <option>When a lead receives no response</option>
              <option>When a lead becomes inactive</option>
              <option>When a lead is marked Won</option>
              <option>When a lead is marked Lost</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#101C35] mb-1">Condition</label>
            <input value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#101C35] mb-1">Action</label>
            <textarea rows={2} value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg resize-none" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Delay</label>
              <input value={form.delay} onChange={(e) => setForm({ ...form, delay: e.target.value })} className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Frequency</label>
              <input value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Channel</label>
              <input value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#101C35]">
            <input type="checkbox" checked={form.requiresApproval} onChange={(e) => setForm({ ...form, requiresApproval: e.target.checked })} />
            Require human approval before any outbound action
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button type="submit">Save Rule</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
