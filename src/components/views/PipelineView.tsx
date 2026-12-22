import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  formatCompactMoney,
  formatMoney,
  formatRelativeTime,
  getDaysInStage,
} from '../../lib/format';
import type { LeadRecord, PipelineStage, WorkspaceState } from '../../types';
import { Button, Modal, PlatformIcon } from '../ui/Primitives';

export function PipelineView({
  state,
  onMoveLead,
  onAddStage,
}: {
  state: WorkspaceState;
  onMoveLead: (leadId: string, nextStage: string, lostReason?: string) => void;
  onAddStage: (stage: PipelineStage) => void;
}) {
  const { workspace, leads, members } = state;
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [showAddStage, setShowAddStage] = useState(false);
  const [newStageName, setNewStageName] = useState('');
  const [lostPrompt, setLostPrompt] = useState<{ lead: LeadRecord; stageId: string } | null>(null);
  const [lostReason, setLostReason] = useState('');

  const totalPipelineValue = useMemo(
    () =>
      leads
        .filter((l) => l.stage !== 'lost')
        .reduce((sum, l) => sum + (Number(l.estimatedValue) || 0), 0),
    [leads]
  );

  const handleStageChange = (leadId: string, stageId: string) => {
    const stageObj = workspace.pipelineStages.find((s) => s.id === stageId);
    const leadObj = leads.find((l) => l.id === leadId);
    if (!leadObj || leadObj.stage === stageId) return;
    if (stageObj?.isLost) {
      setLostReason('');
      setLostPrompt({ lead: leadObj, stageId });
      return;
    }
    onMoveLead(leadId, stageId);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#101C35]">Sales Pipeline</h1>
          <p className="text-sm text-[#5B677E] mt-0.5">
            Drag leads between stages or use the stage selector · Active pipeline value:{' '}
            <span className="font-mono tabular-nums font-semibold text-[#101C35]">
              {formatMoney(totalPipelineValue, workspace.currency)}
            </span>
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setShowAddStage(true)}>
          <Plus className="w-3.5 h-3.5" />
          Add Custom Stage
        </Button>
      </div>

      {/* Horizontal Kanban Board */}
      <div className="flex gap-3.5 overflow-x-auto pb-4 q-scroll -mx-1 px-1">
        {workspace.pipelineStages.map((stage) => {
          const cards = leads.filter((l) => l.stage === stage.id);
          const colValue = cards.reduce((s, c) => s + (Number(c.estimatedValue) || 0), 0);
          const isOver = dropTarget === stage.id;
          return (
            <div
              key={stage.id}
              onDragOver={(e) => {
                e.preventDefault();
                setDropTarget(stage.id);
              }}
              onDragLeave={() => setDropTarget(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDropTarget(null);
                const dropped = e.dataTransfer.getData('text/plain') || draggingId;
                if (dropped) handleStageChange(dropped, stage.id);
                setDraggingId(null);
              }}
              className={`w-[272px] shrink-0 rounded-xl border p-3 flex flex-col max-h-[calc(100vh-230px)] min-h-[420px] transition-colors ${
                isOver
                  ? 'border-[#477BFF] bg-[#EAF0FF]/50'
                  : 'border-[#E2E8F0] bg-[#F8FAFD]'
              }`}
            >
              <div className="pb-2.5 mb-2.5 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#101C35] truncate">{stage.name}</div>
                  <div className="text-[11px] font-mono tabular-nums text-[#5B677E] mt-0.5">
                    {cards.length} {cards.length === 1 ? 'lead' : 'leads'} · {formatCompactMoney(colValue, workspace.currency)}
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto q-scroll space-y-2.5 pr-0.5">
                {cards.length === 0 ? (
                  <div className="py-10 text-center text-[11px] text-[#5B677E] border border-dashed border-[#CBD5E1] rounded-lg">
                    Drop leads here
                  </div>
                ) : (
                  cards.map((lead) => {
                    const rep = members.find((m) => m.uid === lead.assignedRepId);
                    const days = getDaysInStage(lead.stageEnteredAt);
                    return (
                      <article
                        key={lead.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggingId(lead.id);
                          e.dataTransfer.setData('text/plain', lead.id);
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDropTarget(null);
                        }}
                        className="p-3 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#477BFF]/60 cursor-grab active:cursor-grabbing space-y-2 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-[#101C35] leading-snug">
                            {lead.customerName}
                          </span>
                          <span
                            className={`text-[10px] font-mono tabular-nums font-semibold shrink-0 ${
                              lead.aiTemperature === 'hot'
                                ? 'text-red-700'
                                : lead.aiTemperature === 'warm'
                                ? 'text-amber-700'
                                : 'text-[#5B677E]'
                            }`}
                          >
                            {lead.aiScore}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5B677E] line-clamp-2 leading-relaxed">
                          {lead.summary}
                        </p>
                        <div className="flex items-center justify-between text-[11px] pt-1">
                          <span className="inline-flex items-center gap-1 text-[#5B677E]">
                            <PlatformIcon platform={lead.source} className="w-3 h-3" />
                            {lead.source}
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-[#101C35]">
                            {formatMoney(lead.estimatedValue, workspace.currency)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-[#5B677E] pt-1.5 border-t border-[#EEF2F7]">
                          <span className="truncate">{rep?.fullName.split(' ')[0] || 'Unassigned'}</span>
                          <span className="font-mono tabular-nums shrink-0">
                            {days}d in stage · {formatRelativeTime(lead.lastInteractionDate)}
                          </span>
                        </div>
                        <select
                          aria-label={`Move ${lead.customerName} to stage`}
                          value={lead.stage}
                          onChange={(e) => handleStageChange(lead.id, e.target.value)}
                          className="w-full px-2 py-1 text-[11px] border border-[#EEF2F7] rounded bg-[#F8FAFD] text-[#101C35]"
                        >
                          {workspace.pipelineStages.map((s) => (
                            <option key={s.id} value={s.id}>Move to: {s.name}</option>
                          ))}
                        </select>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Custom Stage Modal */}
      <Modal open={showAddStage} onClose={() => setShowAddStage(false)} title="Create Custom Pipeline Stage">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newStageName.trim()) return;
            onAddStage({
              id: newStageName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'),
              name: newStageName.trim(),
              color: '#477BFF',
            });
            setNewStageName('');
            setShowAddStage(false);
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-medium text-[#101C35] mb-1">Stage name</label>
            <input
              required
              value={newStageName}
              onChange={(e) => setNewStageName(e.target.value)}
              placeholder="e.g. Awaiting Deposit"
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowAddStage(false)}>Cancel</Button>
            <Button type="submit">Add Stage</Button>
          </div>
        </form>
      </Modal>

      {/* Lost Reason Modal */}
      <Modal
        open={Boolean(lostPrompt)}
        onClose={() => setLostPrompt(null)}
        title="Record Reason for Losing Deal"
        subtitle={lostPrompt ? `Moving ${lostPrompt.lead.customerName} to Lost` : undefined}
      >
        {lostPrompt && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onMoveLead(lostPrompt.lead.id, lostPrompt.stageId, lostReason.trim() || 'No reason provided');
              setLostPrompt(null);
            }}
            className="space-y-3"
          >
            <textarea
              rows={3}
              required
              value={lostReason}
              onChange={(e) => setLostReason(e.target.value)}
              placeholder="e.g. Price above budget, chose competitor, delivery timeline..."
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg resize-none"
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setLostPrompt(null)}>Cancel</Button>
              <Button type="submit">Confirm Lost Deal</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
