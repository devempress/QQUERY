import React, { useMemo, useState } from 'react';
import { Download, Loader2, Plus, Search, Sparkles } from 'lucide-react';
import { exportToCsv, formatMoney, getDaysInStage } from '../../lib/format';
import { scoreLeadWithAI } from '../../lib/api';
import type {
  AiTemperature,
  LeadRecord,
  PlatformSource,
  PriorityLevel,
  WorkspaceState,
} from '../../types';
import { Button, EmptyState, Modal, PlatformIcon } from '../ui/Primitives';

export function LeadsView({
  state,
  onAddLead,
  onUpdateLead,
  onToast,
}: {
  state: WorkspaceState;
  onAddLead: (lead: Omit<LeadRecord, 'id' | 'createdAt' | 'stageEnteredAt' | 'lastInteractionDate'>) => void;
  onUpdateLead: (id: string, patch: Partial<LeadRecord>) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { workspace, leads, members, enquiries } = state;
  const [search, setSearch] = useState('');
  const [tempFilter, setTempFilter] = useState<string>('all');
  const [scoringId, setScoringId] = useState<string | null>(null);
  const [overrideLead, setOverrideLead] = useState<LeadRecord | null>(null);
  const [overrideScore, setOverrideScore] = useState(50);
  const [overrideNote, setOverrideNote] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const [form, setForm] = useState({
    customerName: '',
    source: 'Instagram' as PlatformSource,
    summary: '',
    stage: 'new',
    priority: 'medium' as PriorityLevel,
    estimatedValue: 150000,
    assignedRepId: members[0]?.uid || '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (tempFilter !== 'all' && l.aiTemperature !== tempFilter) return false;
      if (!q) return true;
      return (
        l.customerName.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        l.source.toLowerCase().includes(q)
      );
    });
  }, [leads, search, tempFilter]);

  const handleScoreWithAI = async (lead: LeadRecord) => {
    setScoringId(lead.id);
    try {
      const relatedMessages = enquiries
        .filter((e) => e.leadId === lead.id || e.customerId === lead.customerId)
        .flatMap((e) => e.messages.map((m) => `${m.senderName}: ${m.body}`))
        .slice(0, 12);
      const res = await scoreLeadWithAI({
        customerName: lead.customerName,
        source: lead.source,
        stage: lead.stage,
        interactionCount: Math.max(1, relatedMessages.length),
        daysSinceLastInteraction: getDaysInStage(lead.lastInteractionDate),
        estimatedValue: lead.estimatedValue,
        currency: workspace.currency,
        recentMessages: relatedMessages.length > 0 ? relatedMessages : [lead.summary],
      });
      onUpdateLead(lead.id, {
        aiScore: res.score,
        aiTemperature: res.temperature,
        aiScoreReason: res.reasoning,
        scoreOverridden: false,
      });
      onToast(`Updated AI lead score for ${lead.customerName}: ${res.score}/100 (${res.temperature})`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to score lead.', 'error');
    } finally {
      setScoringId(null);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customerName.trim() || !form.summary.trim()) return;
    onAddLead({
      ...form,
      estimatedValue: Number(form.estimatedValue) || 0,
      aiScore: 55,
      aiTemperature: 'warm',
      aiScoreReason: 'Initial baseline score — run Gemini scoring to evaluate full conversation signals.',
      isDemo: Boolean(workspace.isDemo),
    });
    setShowAdd(false);
    setForm({
      customerName: '',
      source: 'Instagram',
      summary: '',
      stage: 'new',
      priority: 'medium',
      estimatedValue: 150000,
      assignedRepId: members[0]?.uid || '',
    });
  };

  const handleSaveOverride = (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideLead) return;
    const clamped = Math.max(0, Math.min(100, Number(overrideScore) || 0));
    const temp: AiTemperature = clamped >= 75 ? 'hot' : clamped >= 45 ? 'warm' : 'cold';
    onUpdateLead(overrideLead.id, {
      aiScore: clamped,
      aiTemperature: temp,
      aiScoreReason: overrideNote.trim() || `Manually overridden by sales team (${clamped}/100).`,
      scoreOverridden: true,
    });
    setOverrideLead(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#101C35]">Leads & AI Lead Scoring</h1>
          <p className="text-sm text-[#5B677E] mt-0.5">
            Scores (0–100) are decision-support recommendations derived from interaction signals — sales reps may override anytime.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              exportToCsv(
                `qquery-leads-${new Date().toISOString().slice(0, 10)}.csv`,
                filtered.map((l) => ({
                  Customer: l.customerName,
                  Source: l.source,
                  Summary: l.summary,
                  Stage: l.stage,
                  Value: l.estimatedValue,
                  Currency: workspace.currency,
                  AIScore: l.aiScore,
                  Temperature: l.aiTemperature,
                  Reason: l.aiScoreReason,
                }))
              );
              onToast('Leads exported to CSV.', 'success');
            }}
            disabled={filtered.length === 0}
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </Button>
          <Button size="sm" onClick={() => setShowAdd(true)}>
            <Plus className="w-3.5 h-3.5" />
            New Lead
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-[#5B677E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search leads..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#F5F8FF] rounded-lg border border-[#EEF2F7]">
          {(['all', 'hot', 'warm', 'cold'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTempFilter(t)}
              className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                tempFilter === t ? 'bg-white text-[#101C35] shadow-sm' : 'text-[#5B677E] hover:text-[#101C35]'
              }`}
            >
              {t === 'all' ? `All (${leads.length})` : t}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No leads match your filters"
          description="Create a lead manually or convert a high-intent comment from the Unified Inbox."
          actionLabel="New Lead"
          onAction={() => setShowAdd(true)}
        />
      ) : (
        <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFD] border-b border-[#E2E8F0] text-[#5B677E] font-medium">
              <tr>
                <th className="py-3 px-4">Lead / Summary</th>
                <th className="py-3 px-3">Source</th>
                <th className="py-3 px-3">Stage</th>
                <th className="py-3 px-3">Owner</th>
                <th className="py-3 px-3 text-right">Est. Value</th>
                <th className="py-3 px-3">AI Score (Recommendation)</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F7]">
              {filtered.map((lead) => {
                const tempColor =
                  lead.aiTemperature === 'hot'
                    ? 'text-red-700'
                    : lead.aiTemperature === 'warm'
                    ? 'text-amber-700'
                    : 'text-[#5B677E]';
                return (
                  <tr key={lead.id} className="hover:bg-[#F8FAFD] transition-colors">
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-semibold text-[#101C35]">{lead.customerName}</div>
                      <div className="text-[11px] text-[#5B677E] truncate">{lead.summary}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center gap-1.5 text-[#101C35]">
                        <PlatformIcon platform={lead.source} className="w-3.5 h-3.5 text-[#5B677E]" />
                        {lead.source}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={lead.stage}
                        onChange={(e) => onUpdateLead(lead.id, { stage: e.target.value, stageEnteredAt: new Date().toISOString() })}
                        className="px-2 py-1 text-xs border border-[#E2E8F0] rounded-md bg-white"
                      >
                        {workspace.pipelineStages.map((st) => (
                          <option key={st.id} value={st.id}>{st.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={lead.assignedRepId || ''}
                        onChange={(e) => onUpdateLead(lead.id, { assignedRepId: e.target.value || undefined })}
                        className="px-2 py-1 text-xs border border-[#E2E8F0] rounded-md bg-white"
                      >
                        <option value="">Unassigned</option>
                        {members.map((m) => (
                          <option key={m.uid} value={m.uid}>{m.fullName}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#101C35]">
                      {formatMoney(lead.estimatedValue, workspace.currency)}
                    </td>
                    <td className="py-3 px-3 max-w-[230px]">
                      <div className="flex items-center gap-2">
                        <span className={`font-mono tabular-nums font-bold ${tempColor}`}>
                          {lead.aiScore}/100
                        </span>
                        <span className={`capitalize text-[11px] font-medium ${tempColor}`}>
                          {lead.aiTemperature}
                        </span>
                        {lead.scoreOverridden && (
                          <span className="text-[10px] text-[#5B677E]">(Override)</span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#5B677E] truncate" title={lead.aiScoreReason}>
                        {lead.aiScoreReason}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleScoreWithAI(lead)}
                          disabled={scoringId === lead.id}
                        >
                          {scoringId === lead.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                          Score
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setOverrideLead(lead);
                            setOverrideScore(lead.aiScore);
                            setOverrideNote('');
                          }}
                        >
                          Override
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Create New Lead">
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#101C35] mb-1">Customer name *</label>
            <input required value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#101C35] mb-1">Enquiry summary *</label>
            <textarea required rows={2} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg resize-none" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Source</label>
              <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value as PlatformSource })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white">
                {['Instagram', 'WhatsApp', 'Facebook', 'Website', 'Email', 'LinkedIn', 'TikTok'].map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Estimated value ({workspace.currency})</label>
              <input type="number" min={0} value={form.estimatedValue} onChange={(e) => setForm({ ...form, estimatedValue: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg font-mono tabular-nums" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button type="submit">Create Lead</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(overrideLead)} onClose={() => setOverrideLead(null)} title="Override AI Lead Score">
        {overrideLead && (
          <form onSubmit={handleSaveOverride} className="space-y-3">
            <p className="text-xs text-[#5B677E]">
              Manual override for <strong>{overrideLead.customerName}</strong>.
            </p>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">New score (0–100)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={overrideScore}
                onChange={(e) => setOverrideScore(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Reason</label>
              <textarea
                rows={2}
                value={overrideNote}
                onChange={(e) => setOverrideNote(e.target.value)}
                placeholder="e.g. Verified ready budget during phone call."
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg resize-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setOverrideLead(null)}>Cancel</Button>
              <Button type="submit">Save Override</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
