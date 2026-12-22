import React, { useMemo, useState } from 'react';
import {
  Archive,
  ExternalLink,
  Link2,
  Loader2,
  Lock,
  Plus,
  Search,
  Send,
  Sparkles,
  Tag,
  Trash2,
  UserPlus,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  COMMENT_CATEGORIES,
  INTERACTION_TYPE_LABELS,
  PLATFORM_TONE,
  formatMoney,
  formatRelativeTime,
} from '../../lib/format';
import {
  analyzeFollowUpWithAI,
  classifyCommentWithAI,
} from '../../lib/api';
import type {
  AiFollowUpAnalysis,
  CommentIntentCategory,
  CustomerRecord,
  EnquiryRecord,
  InteractionType,
  PlatformSource,
  PriorityLevel,
  WorkspaceState,
} from '../../types';
import { Avatar, Button, Modal, PlatformIcon } from '../ui/Primitives';

type InboxCategory =
  | 'all'
  | 'unread'
  | 'unanswered'
  | 'comments'
  | 'dms'
  | 'emails'
  | 'website'
  | 'followup'
  | 'archived';

type SortMode = 'newest' | 'oldest' | 'unread' | 'priority' | 'followup';

export function UnifiedInboxView({
  state,
  selectedId,
  onSelect,
  onReply,
  onUpdateEnquiry,
  onConvertToLead,
  onLinkCustomer,
  onAddEnquiry,
  onUpdateKeywords,
  onOpenCustomer,
  onToast,
}: {
  state: WorkspaceState;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onReply: (enquiryId: string, body: string, markPrivateMove?: boolean) => void;
  onUpdateEnquiry: (enquiryId: string, patch: Partial<EnquiryRecord>) => void;
  onConvertToLead: (enquiry: EnquiryRecord, estimatedValue?: number) => void;
  onLinkCustomer: (enquiryId: string, customerId: string) => void;
  onAddEnquiry: (enquiry: Omit<EnquiryRecord, 'id' | 'receivedAt' | 'messages'>) => void;
  onUpdateKeywords: (keywords: string[]) => void;
  onOpenCustomer: (customerId: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { workspace, enquiries, customers, members, leads } = state;

  const [category, setCategory] = useState<InboxCategory>('all');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [intentFilter, setIntentFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortMode>('newest');
  const [search, setSearch] = useState('');

  const [replyDraft, setReplyDraft] = useState('');
  const [classifying, setClassifying] = useState(false);
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [followUpResult, setFollowUpResult] = useState<Record<string, AiFollowUpAnalysis>>({});
  const [showKeywordsModal, setShowKeywordsModal] = useState(false);
  const [newKeyword, setNewKeyword] = useState('');
  const [showCaptureModal, setShowCaptureModal] = useState(false);
  const [captureForm, setCaptureForm] = useState({
    customerName: '',
    customerHandle: '',
    platform: 'Instagram' as PlatformSource,
    interactionType: 'comment' as InteractionType,
    content: '',
    postCaption: 'Avenue Silk Wrap Midi — ready to ship across Lagos & Abuja.',
    autoClassify: true,
  });

  const categoryCounts = useMemo(() => {
    const active = enquiries.filter((e) => e.responseStatus !== 'archived' && e.responseStatus !== 'dismissed');
    return {
      all: active.length,
      unread: active.filter((e) => e.isUnread).length,
      unanswered: active.filter((e) => e.responseStatus === 'unanswered').length,
      comments: active.filter((e) => e.interactionType === 'comment' || e.interactionType === 'mention').length,
      dms: active.filter((e) => e.interactionType === 'dm' || e.interactionType === 'whatsapp').length,
      emails: active.filter((e) => e.interactionType === 'email').length,
      website: active.filter((e) => e.interactionType === 'website_form' || e.interactionType === 'website_chat').length,
      followup: active.filter((e) => e.responseStatus === 'pending_followup').length,
      archived: enquiries.filter((e) => e.responseStatus === 'archived' || e.responseStatus === 'dismissed').length,
    };
  }, [enquiries]);

  const filtered = useMemo(() => {
    let list = [...enquiries];
    if (category === 'archived') {
      list = list.filter((e) => e.responseStatus === 'archived' || e.responseStatus === 'dismissed');
    } else {
      list = list.filter((e) => e.responseStatus !== 'archived' && e.responseStatus !== 'dismissed');
      if (category === 'unread') list = list.filter((e) => e.isUnread);
      if (category === 'unanswered') list = list.filter((e) => e.responseStatus === 'unanswered');
      if (category === 'comments') list = list.filter((e) => e.interactionType === 'comment' || e.interactionType === 'mention');
      if (category === 'dms') list = list.filter((e) => e.interactionType === 'dm' || e.interactionType === 'whatsapp');
      if (category === 'emails') list = list.filter((e) => e.interactionType === 'email');
      if (category === 'website') list = list.filter((e) => e.interactionType === 'website_form' || e.interactionType === 'website_chat');
      if (category === 'followup') list = list.filter((e) => e.responseStatus === 'pending_followup');
    }

    if (channelFilter !== 'all') list = list.filter((e) => e.platform === channelFilter);
    if (typeFilter !== 'all') list = list.filter((e) => e.interactionType === typeFilter);
    if (intentFilter !== 'all') list = list.filter((e) => e.intentCategory === intentFilter);

    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (e) =>
          e.customerName.toLowerCase().includes(q) ||
          e.content.toLowerCase().includes(q) ||
          e.platform.toLowerCase().includes(q) ||
          (e.intentCategory || '').toLowerCase().includes(q) ||
          (e.customerHandle || '').toLowerCase().includes(q)
      );
    }

    const prioRank: Record<PriorityLevel, number> = { high: 3, medium: 2, low: 1 };
    list.sort((a, b) => {
      if (sortBy === 'oldest') return new Date(a.receivedAt).getTime() - new Date(b.receivedAt).getTime();
      if (sortBy === 'unread') return Number(b.isUnread) - Number(a.isUnread) || new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime();
      if (sortBy === 'priority') return prioRank[b.priority] - prioRank[a.priority];
      if (sortBy === 'followup') {
        const af = a.responseStatus === 'pending_followup' ? 1 : 0;
        const bf = b.responseStatus === 'pending_followup' ? 1 : 0;
        return bf - af || new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime();
      }
      return new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime();
    });
    return list;
  }, [enquiries, category, channelFilter, typeFilter, intentFilter, search, sortBy]);

  const selected = useMemo(
    () => enquiries.find((e) => e.id === selectedId) || filtered[0] || null,
    [enquiries, selectedId, filtered]
  );

  // Detect ambiguous name-only match (never auto-merge!)
  const candidateMatch: CustomerRecord | null = useMemo(() => {
    if (!selected || selected.customerId) return null;
    const match = customers.find(
      (c) =>
        c.fullName.toLowerCase() === selected.customerName.toLowerCase() ||
        (selected.customerEmail && c.email?.toLowerCase() === selected.customerEmail.toLowerCase()) ||
        (selected.customerPhone && c.phone === selected.customerPhone)
    );
    return match || null;
  }, [selected, customers]);

  const isVerifiedMatch = useMemo(() => {
    if (!selected || !candidateMatch) return false;
    return Boolean(
      (selected.customerEmail && candidateMatch.email?.toLowerCase() === selected.customerEmail.toLowerCase()) ||
      (selected.customerPhone && candidateMatch.phone === selected.customerPhone)
    );
  }, [selected, candidateMatch]);

  const activeLead = useMemo(
    () => (selected?.leadId ? leads.find((l) => l.id === selected.leadId) : undefined),
    [selected, leads]
  );

  const localKeywordHits = (text: string) =>
    workspace.intentKeywords.filter((kw) =>
      text.toLowerCase().includes(kw.toLowerCase().replace('?', ''))
    );

  const handleClassifyComment = async (enq: EnquiryRecord) => {
    setClassifying(true);
    try {
      const res = await classifyCommentWithAI({
        comment: enq.content,
        platform: enq.platform,
        postCaption: enq.postContext?.postCaption,
        industry: workspace.industry,
        intentKeywords: workspace.intentKeywords,
        businessName: workspace.businessName,
      });
      onUpdateEnquiry(enq.id, {
        intentCategory: res.category,
        intentLevel: res.intentLevel,
        matchedKeywords: res.matchedKeywords,
        aiSuggestedReply: res.suggestedReply,
        aiReasoning: res.reasoning,
        recommendPrivateMove: res.recommendPrivateChannel,
        priority: res.intentLevel === 'high' ? 'high' : res.intentLevel === 'medium' ? 'medium' : enq.priority,
      });
      onToast(`Classified as ${res.category} (${res.intentLevel} intent)`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Comment classification failed.', 'error');
    } finally {
      setClassifying(false);
    }
  };

  const handleAnalyzeFollowUp = async (enq: EnquiryRecord) => {
    setFollowUpLoading(true);
    try {
      const analysis = await analyzeFollowUpWithAI({
        customerName: enq.customerName,
        platform: enq.platform,
        stage: activeLead?.stage || 'new',
        businessName: workspace.businessName,
        currency: workspace.currency,
        estimatedValue: activeLead?.estimatedValue,
        messages: enq.messages.map((m) => ({
          sender: m.senderType === 'agent' ? `Business (${m.senderName})` : `Customer (${m.senderName})`,
          text: m.body,
          timestamp: m.timestamp,
        })),
      });
      setFollowUpResult((prev) => ({ ...prev, [enq.id]: analysis }));
      onToast('Follow-up recommendation ready for human approval.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to analyze follow-up.', 'error');
    } finally {
      setFollowUpLoading(false);
    }
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !replyDraft.trim()) return;
    onReply(selected.id, replyDraft.trim());
    setReplyDraft('');
  };

  const handleSubmitCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!captureForm.customerName.trim() || !captureForm.content.trim()) return;
    const kwHits = localKeywordHits(captureForm.content);
    let intentCategory: CommentIntentCategory | undefined;
    let intentLevel: 'high' | 'medium' | 'low' | 'none' | undefined;
    let aiSuggestedReply: string | undefined;
    let aiReasoning: string | undefined;
    let recommendPrivateMove = false;

    if (captureForm.autoClassify) {
      try {
        const res = await classifyCommentWithAI({
          comment: captureForm.content,
          platform: captureForm.platform,
          postCaption: captureForm.postCaption,
          industry: workspace.industry,
          intentKeywords: workspace.intentKeywords,
          businessName: workspace.businessName,
        });
        intentCategory = res.category;
        intentLevel = res.intentLevel;
        aiSuggestedReply = res.suggestedReply;
        aiReasoning = res.reasoning;
        recommendPrivateMove = res.recommendPrivateChannel;
      } catch {
        // Still capture the enquiry even if AI key is temporarily unreachable
      }
    }

    onAddEnquiry({
      customerName: captureForm.customerName.trim(),
      customerHandle: captureForm.customerHandle.trim() || undefined,
      platform: captureForm.platform,
      interactionType: captureForm.interactionType,
      content: captureForm.content.trim(),
      priority: kwHits.length > 0 || intentLevel === 'high' ? 'high' : 'medium',
      responseStatus: 'unanswered',
      isUnread: true,
      supportsDirectReply: captureForm.platform !== 'TikTok' && captureForm.platform !== 'LinkedIn',
      intentCategory,
      intentLevel,
      matchedKeywords: kwHits,
      aiSuggestedReply,
      aiReasoning,
      recommendPrivateMove,
      postContext:
        captureForm.interactionType === 'comment'
          ? {
              postTitle: 'Captured Social Post',
              postCaption: captureForm.postCaption,
              postUrl: 'https://instagram.com',
              commentUrl: 'https://instagram.com',
              commentId: `cmt_${Date.now()}`,
              commenterHandle: captureForm.customerHandle || undefined,
              publishedAt: new Date().toISOString(),
            }
          : undefined,
      isDemo: Boolean(workspace.isDemo),
    });

    setShowCaptureModal(false);
    setCaptureForm({
      customerName: '',
      customerHandle: '',
      platform: 'Instagram',
      interactionType: 'comment',
      content: '',
      postCaption: 'Avenue Silk Wrap Midi — ready to ship across Lagos & Abuja.',
      autoClassify: true,
    });
  };

  const queues: { id: InboxCategory; label: string; count: number }[] = [
    { id: 'all', label: 'All Enquiries', count: categoryCounts.all },
    { id: 'unread', label: 'Unread', count: categoryCounts.unread },
    { id: 'unanswered', label: 'Unanswered', count: categoryCounts.unanswered },
    { id: 'comments', label: 'Social Comments', count: categoryCounts.comments },
    { id: 'dms', label: 'Direct & WhatsApp', count: categoryCounts.dms },
    { id: 'emails', label: 'Emails', count: categoryCounts.emails },
    { id: 'website', label: 'Website Enquiries', count: categoryCounts.website },
    { id: 'followup', label: 'Follow-up Required', count: categoryCounts.followup },
    { id: 'archived', label: 'Archived / Dismissed', count: categoryCounts.archived },
  ];

  const channels = ['all', 'Instagram', 'WhatsApp', 'Facebook', 'Website', 'Email', 'TikTok', 'LinkedIn', 'X', 'YouTube'];

  return (
    <div className="flex flex-col h-[calc(100vh-112px)] min-h-[600px] -m-4 lg:-m-6 bg-white">
      {/* Top Inbox Utility Strip */}
      <div className="px-5 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 bg-white">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-base font-bold text-[#101C35] whitespace-nowrap">Unified Inbox</h1>
          <span className="text-xs text-[#5B677E] hidden sm:inline truncate">
            DMs · Social Comments · Emails · WhatsApp · Web Forms & Live Chat
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setShowKeywordsModal(true)}>
            <Tag className="w-3.5 h-3.5" />
            Intent Keywords ({workspace.intentKeywords.length})
          </Button>
          <Button size="sm" onClick={() => setShowCaptureModal(true)}>
            <Plus className="w-3.5 h-3.5" />
            Test Comment / Enquiry
          </Button>
        </div>
      </div>

      {/* 3-Pane Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Pane 1: Categories Queue */}
        <aside className="hidden xl:flex w-52 shrink-0 flex-col border-r border-[#EEF2F7] bg-[#F8FAFD] p-3 overflow-y-auto q-scroll">
          <div className="text-xs font-semibold text-[#5B677E] px-2.5 pb-2">Queues</div>
          <nav className="space-y-0.5">
            {queues.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setCategory(q.id)}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  category === q.id
                    ? 'bg-[#EAF0FF] text-[#101C35]'
                    : 'text-[#5B677E] hover:bg-white hover:text-[#101C35]'
                }`}
              >
                <span className="truncate">{q.label}</span>
                <span className={`font-mono tabular-nums ${category === q.id ? 'text-[#477BFF] font-semibold' : 'text-[#5B677E]'}`}>
                  {q.count}
                </span>
              </button>
            ))}
          </nav>

          <div className="mt-6 pt-4 border-t border-[#E2E8F0] px-2.5">
            <div className="text-xs font-semibold text-[#101C35] mb-1.5">Social Comment Guard</div>
            <p className="text-[11px] text-[#5B677E] leading-relaxed">
              High-intent comments are flagged for human review. QQUERY never sends unsolicited bulk private messages.
            </p>
          </div>
        </aside>

        {/* Pane 2: Filterable Enquiry Stream */}
        <div className="w-full md:w-[340px] lg:w-[370px] shrink-0 flex flex-col border-r border-[#E2E8F0] bg-white min-h-0">
          {/* Search + filters */}
          <div className="p-3 border-b border-[#EEF2F7] space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#5B677E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, comment, keyword..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#E2E8F0] rounded-lg bg-[#F8FAFD] focus:bg-white"
              />
            </div>

            {/* Mobile/compact category switcher */}
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as InboxCategory)}
              className="xl:hidden w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg bg-white"
              aria-label="Inbox queue category"
            >
              {queues.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.label} ({q.count})
                </option>
              ))}
            </select>

            <div className="grid grid-cols-3 gap-1.5">
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className="px-2 py-1 text-[11px] border border-[#E2E8F0] rounded-md bg-white text-[#101C35]"
                aria-label="Filter by channel"
              >
                {channels.map((c) => (
                  <option key={c} value={c}>{c === 'all' ? 'All Channels' : c}</option>
                ))}
              </select>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-2 py-1 text-[11px] border border-[#E2E8F0] rounded-md bg-white text-[#101C35]"
                aria-label="Filter by interaction type"
              >
                <option value="all">All Types</option>
                {Object.entries(INTERACTION_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortMode)}
                className="px-2 py-1 text-[11px] border border-[#E2E8F0] rounded-md bg-white text-[#101C35]"
                aria-label="Sort enquiries"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="unread">Unread</option>
                <option value="priority">Priority</option>
                <option value="followup">Follow-up due</option>
              </select>
            </div>

            {category === 'comments' && (
              <select
                value={intentFilter}
                onChange={(e) => setIntentFilter(e.target.value)}
                className="w-full px-2 py-1 text-[11px] border border-[#E2E8F0] rounded-md bg-[#F5F8FF] text-[#101C35]"
                aria-label="Filter by AI comment intent category"
              >
                <option value="all">All Comment Intents (10 categories)</option>
                {COMMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            )}
          </div>

          {/* Stream list */}
          <div className="flex-1 overflow-y-auto q-scroll divide-y divide-[#EEF2F7]">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5B677E]">
                No enquiries match your current filters.
              </div>
            ) : (
              filtered.map((enq) => {
                const isSelected = selected?.id === enq.id;
                const highIntent = enq.intentLevel === 'high';
                return (
                  <button
                    key={enq.id}
                    type="button"
                    onClick={() => {
                      onSelect(enq.id);
                      if (enq.isUnread) onUpdateEnquiry(enq.id, { isUnread: false });
                    }}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#EAF0FF]'
                        : highIntent && enq.responseStatus === 'unanswered'
                        ? 'bg-[#F5F8FF] hover:bg-[#EAF0FF]/60'
                        : 'bg-white hover:bg-[#F8FAFD]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <Avatar name={enq.customerName} src={enq.customerAvatar} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-xs truncate ${enq.isUnread ? 'font-bold text-[#101C35]' : 'font-semibold text-[#101C35]'}`}>
                            {enq.customerName}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-[#5B677E] shrink-0">
                            {formatRelativeTime(enq.receivedAt)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[#5B677E] truncate">
                          <PlatformIcon platform={enq.platform} className={`w-3 h-3 shrink-0 ${PLATFORM_TONE[enq.platform] || ''}`} />
                          <span>{enq.platform}</span>
                          <span aria-hidden="true">·</span>
                          <span>{INTERACTION_TYPE_LABELS[enq.interactionType]}</span>
                          {enq.isDemo && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[10px]">DEMO</span>
                            </>
                          )}
                        </div>
                        <p className="text-xs text-[#101C35]/90 mt-1.5 line-clamp-2 leading-snug">
                          {enq.content}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1.5 text-[11px]">
                          {enq.intentCategory && (
                            <span className={highIntent ? 'text-[#477BFF] font-semibold' : 'text-[#5B677E] font-medium'}>
                              {enq.intentCategory}
                            </span>
                          )}
                          <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                          <span
                            className={
                              enq.responseStatus === 'unanswered'
                                ? 'text-red-700 font-medium'
                                : enq.responseStatus === 'pending_followup'
                                ? 'text-amber-700 font-medium'
                                : 'text-[#5B677E]'
                            }
                          >
                            {enq.responseStatus === 'unanswered'
                              ? 'Unanswered'
                              : enq.responseStatus === 'pending_followup'
                              ? 'Follow-up due'
                              : enq.responseStatus === 'replied'
                              ? 'Replied'
                              : enq.responseStatus}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Pane 3: Conversation & Comment Tracking Inspector */}
        <section className="flex-1 flex flex-col min-w-0 min-h-0 bg-white overflow-hidden">
          {!selected ? (
            <div className="flex-1 flex items-center justify-center p-8 text-center text-sm text-[#5B677E]">
              Select an enquiry or social comment to view the full context, AI classification, and reply options.
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={selected.customerName} src={selected.customerAvatar} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-[#101C35] truncate">{selected.customerName}</h2>
                      {selected.customerHandle && (
                        <span className="text-xs font-mono text-[#5B677E] truncate">{selected.customerHandle}</span>
                      )}
                    </div>
                    <div className="text-xs text-[#5B677E] flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span>{selected.platform}</span>
                      <span aria-hidden="true">·</span>
                      <span>{INTERACTION_TYPE_LABELS[selected.interactionType]}</span>
                      {selected.customerEmail && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{selected.customerEmail}</span>
                        </>
                      )}
                      {selected.customerPhone && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{selected.customerPhone}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selected.assignedRepId || ''}
                    onChange={(e) => onUpdateEnquiry(selected.id, { assignedRepId: e.target.value || undefined })}
                    className="px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg bg-white text-[#101C35]"
                    aria-label="Assign team member"
                  >
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.uid} value={m.uid}>{m.fullName}</option>
                    ))}
                  </select>
                  <select
                    value={selected.priority}
                    onChange={(e) => onUpdateEnquiry(selected.id, { priority: e.target.value as PriorityLevel })}
                    className="px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg bg-white text-[#101C35]"
                    aria-label="Set priority"
                  >
                    <option value="high">High priority</option>
                    <option value="medium">Medium priority</option>
                    <option value="low">Low priority</option>
                  </select>
                  {selected.customerId ? (
                    <Button variant="secondary" size="sm" onClick={() => onOpenCustomer(selected.customerId!)}>
                      CRM Profile
                    </Button>
                  ) : null}
                  {!selected.leadId ? (
                    <Button size="sm" onClick={() => onConvertToLead(selected)}>
                      <UserPlus className="w-3.5 h-3.5" />
                      Mark as Lead
                    </Button>
                  ) : (
                    <span className="text-xs font-medium text-emerald-700 px-2">
                      Lead active{activeLead ? ` · ${formatMoney(activeLead.estimatedValue, workspace.currency)}` : ''}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onUpdateEnquiry(selected.id, { responseStatus: 'archived' })}
                    title="Archive enquiry"
                    className="p-1.5 text-[#5B677E] hover:text-[#101C35] hover:bg-[#F5F8FF] rounded-lg cursor-pointer"
                  >
                    <Archive className="w-4 h-4" />
                  </button>
                  {selected.interactionType === 'comment' && (
                    <button
                      type="button"
                      onClick={() => onUpdateEnquiry(selected.id, { responseStatus: 'dismissed' })}
                      title="Dismiss irrelevant comment"
                      className="p-1.5 text-[#5B677E] hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Scrollable Inspector Content */}
              <div className="flex-1 overflow-y-auto q-scroll p-5 space-y-5">
                {/* Identity Match Human Confirmation Banner */}
                {candidateMatch && (
                  <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-xs text-amber-950">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">
                          {isVerifiedMatch
                            ? `Verified contact match: ${candidateMatch.fullName}`
                            : `Possible customer match: ${candidateMatch.fullName} (name match only)`}
                        </div>
                        <div className="text-amber-900/80 mt-0.5">
                          {isVerifiedMatch
                            ? 'Matched by verified email or phone number.'
                            : 'QQUERY never auto-merges profiles based on name alone. Please confirm before linking.'}
                        </div>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onLinkCustomer(selected.id, candidateMatch.id)}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      Confirm & Link
                    </Button>
                  </div>
                )}

                {/* Social Media Post Context Card (for Comments & Mentions) */}
                {selected.postContext && (
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFD] p-4 flex flex-col sm:flex-row gap-4">
                    {selected.postContext.thumbnailUrl ? (
                      <img
                        src={selected.postContext.thumbnailUrl}
                        alt={selected.postContext.postTitle}
                        referrerPolicy="no-referrer"
                        className="w-full sm:w-28 h-24 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                      />
                    ) : null}
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#101C35]">
                          {selected.postContext.postTitle}
                        </span>
                        <span className="text-[11px] font-mono text-[#5B677E]">
                          Comment ID: {selected.postContext.commentId}
                        </span>
                      </div>
                      <p className="text-xs text-[#5B677E] line-clamp-2">{selected.postContext.postCaption}</p>
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                        {selected.postContext.commenterHandle && (
                          <span className="text-[#101C35] font-medium">
                            Commenter: {selected.postContext.commenterHandle}
                          </span>
                        )}
                        <a
                          href={selected.postContext.postUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#477BFF] hover:underline"
                        >
                          Original post <ExternalLink className="w-3 h-3" />
                        </a>
                        <a
                          href={selected.postContext.commentUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#477BFF] hover:underline"
                        >
                          Comment link <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                )}

                {/* Gemini Intent Classification & Triage Strip */}
                <div className="rounded-xl border border-[#DCE6FF] bg-[#F5F8FF] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <Sparkles className="w-4 h-4 text-[#477BFF]" />
                      <span className="font-semibold text-[#101C35]">AI Intent Classification</span>
                      {selected.intentCategory && (
                        <span className="text-[#101C35]">
                          · <strong>{selected.intentCategory}</strong>
                          {selected.intentLevel ? ` (${selected.intentLevel} intent)` : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleClassifyComment(selected)}
                        disabled={classifying}
                      >
                        {classifying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        {selected.intentCategory ? 'Re-classify' : 'Classify with AI'}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleAnalyzeFollowUp(selected)}
                        disabled={followUpLoading}
                      >
                        {followUpLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                        AI Follow-up Assistant
                      </Button>
                    </div>
                  </div>

                  {selected.matchedKeywords && selected.matchedKeywords.length > 0 && (
                    <div className="text-xs text-[#5B677E]">
                      Matched buying-intent phrases:{' '}
                      <span className="font-medium text-[#101C35]">
                        {selected.matchedKeywords.join(' · ')}
                      </span>
                    </div>
                  )}

                  {selected.aiReasoning && (
                    <p className="text-xs text-[#5B677E] leading-relaxed">{selected.aiReasoning}</p>
                  )}

                  {selected.aiSuggestedReply && (
                    <div className="p-3 rounded-lg bg-white border border-[#E2E8F0] space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-[#5B677E]">
                        <span className="font-semibold text-[#101C35]">Recommended response (requires approval)</span>
                        <button
                          type="button"
                          onClick={() => setReplyDraft(selected.aiSuggestedReply || '')}
                          className="text-[#477BFF] font-medium hover:underline cursor-pointer"
                        >
                          Use draft
                        </button>
                      </div>
                      <p className="text-xs text-[#101C35] leading-relaxed">{selected.aiSuggestedReply}</p>
                    </div>
                  )}

                  {selected.recommendPrivateMove && (
                    <div className="flex items-center gap-2 text-[11px] text-[#101C35]">
                      <Lock className="w-3.5 h-3.5 text-[#477BFF] shrink-0" />
                      <span>
                        Tip: Offer to continue in a private DM once the customer confirms — QQUERY never auto-sends unsolicited DMs.
                      </span>
                    </div>
                  )}

                  {followUpResult[selected.id] && (
                    <div className="p-3.5 rounded-lg bg-white border border-[#DCE6FF] space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#101C35]">AI Follow-up Brief</span>
                        <span className={followUpResult[selected.id].goingCold ? 'text-red-700 font-medium' : 'text-emerald-700 font-medium'}>
                          {followUpResult[selected.id].goingCold ? 'Risk: Going cold' : 'Active engagement'}
                          {' · '}
                          {followUpResult[selected.id].recommendedTiming}
                        </span>
                      </div>
                      <p className="text-[#5B677E]">{followUpResult[selected.id].summary}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <div>
                          <div className="font-medium text-[#101C35]">Customer needs</div>
                          <div className="text-[#5B677E]">{followUpResult[selected.id].customerNeeds.join(' · ') || '—'}</div>
                        </div>
                        <div>
                          <div className="font-medium text-[#101C35]">Objections / open items</div>
                          <div className="text-[#5B677E]">{followUpResult[selected.id].objections.join(' · ') || 'None detected'}</div>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-[#EEF2F7] flex items-center justify-between gap-2">
                        <span className="text-[#101C35] font-medium">Next: {followUpResult[selected.id].nextAction}</span>
                        <button
                          type="button"
                          onClick={() => setReplyDraft(followUpResult[selected.id].suggestedMessage)}
                          className="text-[#477BFF] font-medium hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Insert follow-up draft
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Conversation Thread */}
                <div className="space-y-3">
                  {selected.subject && (
                    <div className="text-xs font-semibold text-[#101C35] pb-2 border-b border-[#EEF2F7]">
                      Subject: {selected.subject}
                    </div>
                  )}
                  {selected.messages.map((m) => {
                    const isAgent = m.senderType === 'agent';
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isAgent ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-xl px-4 py-3 text-xs leading-relaxed border ${
                            isAgent
                              ? 'bg-[#EAF0FF] border-[#C7D7FF] text-[#101C35]'
                              : 'bg-white border-[#E2E8F0] text-[#101C35]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-4 mb-1 text-[11px] text-[#5B677E]">
                            <span className="font-semibold text-[#101C35]">{m.senderName}</span>
                            <span className="font-mono tabular-nums">{formatRelativeTime(m.timestamp)}</span>
                          </div>
                          <p className="whitespace-pre-wrap">{m.body}</p>
                          {m.channelNote && (
                            <div className="mt-1.5 text-[10px] text-[#5B677E]">{m.channelNote}</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Reply Composer or Honest External Fallback */}
              <div className="p-4 border-t border-[#E2E8F0] bg-[#F8FAFD]">
                {selected.supportsDirectReply ? (
                  <form onSubmit={handleSendReply} className="space-y-2">
                    <textarea
                      rows={2}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder={
                        selected.isDemo
                          ? `Draft a simulated reply to ${selected.customerName} (Demo Workspace — no external message is sent)...`
                          : `Reply to ${selected.customerName} via ${selected.platform}...`
                      }
                      className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white resize-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#5B677E]">
                        {selected.isDemo
                          ? 'Demo mode: replies stay inside QQUERY preview.'
                          : 'Messages require explicit user approval before sending.'}
                      </span>
                      <div className="flex items-center gap-2">
                        {selected.originalPlatformUrl && (
                          <a
                            href={selected.originalPlatformUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#5B677E] hover:text-[#101C35]"
                          >
                            Open {selected.platform}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <Button type="submit" size="sm" disabled={!replyDraft.trim()}>
                          <Send className="w-3.5 h-3.5" />
                          Send reply
                        </Button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 py-1">
                    <div className="text-xs text-[#5B677E]">
                      Direct replies are not yet enabled for <strong>{selected.platform}</strong> (API credentials or platform permission required).
                    </div>
                    {selected.originalPlatformUrl && (
                      <a
                        href={selected.originalPlatformUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#477BFF] text-white hover:bg-[#3567E8]"
                      >
                        Open Original Platform
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Buying-Intent Keywords Modal */}
      <Modal
        open={showKeywordsModal}
        onClose={() => setShowKeywordsModal(false)}
        title="Buying-Intent Keywords & Phrases"
        subtitle="Social media comments matching these phrases are flagged as high-priority sales enquiries."
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={newKeyword}
              onChange={(e) => setNewKeyword(e.target.value)}
              placeholder="Add phrase, e.g. available in Abuja"
              className="flex-1 px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
            />
            <Button
              size="sm"
              onClick={() => {
                const kw = newKeyword.trim().toLowerCase();
                if (!kw || workspace.intentKeywords.includes(kw)) return;
                onUpdateKeywords([...workspace.intentKeywords, kw]);
                setNewKeyword('');
              }}
            >
              Add
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {workspace.intentKeywords.map((kw) => (
              <span
                key={kw}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg bg-[#F5F8FF] border border-[#DCE6FF] text-[#101C35]"
              >
                {kw}
                <button
                  type="button"
                  onClick={() => onUpdateKeywords(workspace.intentKeywords.filter((x) => x !== kw))}
                  aria-label={`Remove ${kw}`}
                  className="text-[#5B677E] hover:text-red-700 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      </Modal>

      {/* Capture / Simulate Social Comment or Enquiry Modal */}
      <Modal
        open={showCaptureModal}
        onClose={() => setShowCaptureModal(false)}
        title="Capture Social Comment or Enquiry"
        subtitle="Simulate an inbound interaction to test Gemini 10-category classification, keyword matching, and CRM capture."
      >
        <form onSubmit={handleSubmitCapture} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Customer name *</label>
              <input
                required
                value={captureForm.customerName}
                onChange={(e) => setCaptureForm({ ...captureForm, customerName: e.target.value })}
                placeholder="e.g. Funke Adebayo"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Handle / Email</label>
              <input
                value={captureForm.customerHandle}
                onChange={(e) => setCaptureForm({ ...captureForm, customerHandle: e.target.value })}
                placeholder="@funke.a"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Channel</label>
              <select
                value={captureForm.platform}
                onChange={(e) => setCaptureForm({ ...captureForm, platform: e.target.value as PlatformSource })}
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
              >
                <option value="Instagram">Instagram</option>
                <option value="Facebook">Facebook</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="TikTok">TikTok</option>
                <option value="Website">Website</option>
                <option value="Email">Email</option>
                <option value="LinkedIn">LinkedIn</option>
                <option value="X">X</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#101C35] mb-1">Interaction type</label>
              <select
                value={captureForm.interactionType}
                onChange={(e) => setCaptureForm({ ...captureForm, interactionType: e.target.value as InteractionType })}
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
              >
                {Object.entries(INTERACTION_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#101C35] mb-1">Message / Comment text *</label>
            <textarea
              required
              rows={3}
              value={captureForm.content}
              onChange={(e) => setCaptureForm({ ...captureForm, content: e.target.value })}
              placeholder='e.g. "How much is this dress? Do you deliver to Abuja?"'
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg resize-none"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-[#101C35]">
            <input
              type="checkbox"
              checked={captureForm.autoClassify}
              onChange={(e) => setCaptureForm({ ...captureForm, autoClassify: e.target.checked })}
            />
            Automatically classify intent with Gemini on capture
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowCaptureModal(false)}>Cancel</Button>
            <Button type="submit">Capture into Inbox</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
