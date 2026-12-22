import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from 'recharts';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  formatCompactMoney,
  formatMoney,
  formatRelativeTime,
  isDueToday,
  isOverdue,
} from '../../lib/format';
import { generateSalesInsightsWithAI } from '../../lib/api';
import type {
  AiSalesInsightsResult,
  AppView,
  WorkspaceState,
} from '../../types';
import { Button, PlatformIcon } from '../ui/Primitives';

type DateRange = 'today' | '7d' | '30d' | '90d' | 'custom';

export function OverviewView({
  state,
  onNavigate,
  onOpenInboxItem,
  onCompleteTask,
  onToast,
}: {
  state: WorkspaceState;
  onNavigate: (view: AppView) => void;
  onOpenInboxItem: (enquiryId: string) => void;
  onCompleteTask: (taskId: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { workspace, leads, enquiries, tasks, customers } = state;
  const currency = workspace.currency;

  const [range, setRange] = useState<DateRange>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [aiInsights, setAiInsights] = useState<AiSalesInsightsResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const totalLeads = leads.length;
    const newLeads = leads.filter((l) => l.stage === 'new').length;
    const unansweredEnquiries = enquiries.filter(
      (e) => e.responseStatus === 'unanswered'
    ).length;
    const followUpsDue = tasks.filter(
      (t) => !t.completed && (isDueToday(t.dueDate) || isOverdue(t.dueDate))
    ).length;
    const followUpsOverdue = tasks.filter(
      (t) => !t.completed && isOverdue(t.dueDate)
    ).length;
    const qualifiedLeads = leads.filter((l) =>
      ['qualified', 'proposal', 'negotiation', 'followup_due'].includes(l.stage)
    ).length;
    const dealsWon = leads.filter((l) => l.stage === 'won').length;
    const dealsLost = leads.filter((l) => l.stage === 'lost').length;
    const conversionRate =
      totalLeads > 0 ? Math.round((dealsWon / totalLeads) * 1000) / 10 : 0;
    const totalSalesValue = leads
      .filter((l) => l.stage === 'won')
      .reduce((sum, l) => sum + (Number(l.estimatedValue) || 0), 0);
    const quotationFollowUpsPending = leads.filter(
      (l) => l.stage === 'proposal' && l.nextFollowUpDate && isOverdue(l.nextFollowUpDate)
    ).length;
    return {
      totalLeads,
      newLeads,
      unansweredEnquiries,
      followUpsDue,
      followUpsOverdue,
      qualifiedLeads,
      dealsWon,
      dealsLost,
      conversionRate,
      totalSalesValue,
      quotationFollowUpsPending,
    };
  }, [leads, enquiries, tasks]);

  // Build real time-series buckets from actual leads & enquiries
  const chartData = useMemo(() => {
    const daysCount =
      range === 'today' ? 1 : range === '7d' ? 7 : range === '90d' ? 12 : 10;
    const now = new Date();
    const startCustom = customFrom ? new Date(customFrom).getTime() : 0;
    const endCustom = customTo ? new Date(customTo).getTime() + 86_400_000 : Infinity;

    if (range === 'custom' && (customFrom || customTo)) {
      const bucketMap = new Map<string, { label: string; leads: number; won: number }>();
      leads.forEach((l) => {
        const t = new Date(l.createdAt).getTime();
        if (t < startCustom || t > endCustom) return;
        const label = new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
        const cur = bucketMap.get(label) || { label, leads: 0, won: 0 };
        cur.leads += 1;
        if (l.stage === 'won') cur.won += 1;
        bucketMap.set(label, cur);
      });
      return Array.from(bucketMap.values());
    }

    const totalSpanDays = range === 'today' ? 1 : range === '7d' ? 7 : range === '30d' ? 30 : 90;
    const stepDays = totalSpanDays / daysCount;
    const buckets: { label: string; leads: number; won: number; start: number; end: number }[] = [];

    for (let i = daysCount - 1; i >= 0; i--) {
      const end = now.getTime() - i * stepDays * 86_400_000;
      const start = end - stepDays * 86_400_000;
      const label =
        range === 'today'
          ? 'Today'
          : new Date(end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      buckets.push({ label, leads: 0, won: 0, start, end });
    }

    leads.forEach((l) => {
      const t = new Date(l.createdAt).getTime();
      const b = buckets.find((x) => t >= x.start && t <= x.end);
      if (b) {
        b.leads += 1;
        if (l.stage === 'won') b.won += 1;
      }
    });
    return buckets.map(({ label, leads: count, won }) => ({ label, leads: count, won }));
  }, [leads, range, customFrom, customTo]);

  const channelData = useMemo(() => {
    const map = new Map<string, { channel: string; enquiries: number; conversions: number }>();
    enquiries.forEach((e) => {
      const cur = map.get(e.platform) || { channel: e.platform, enquiries: 0, conversions: 0 };
      cur.enquiries += 1;
      map.set(e.platform, cur);
    });
    leads.forEach((l) => {
      const cur = map.get(l.source) || { channel: l.source, enquiries: 0, conversions: 0 };
      if (!enquiries.some((e) => e.leadId === l.id)) {
        cur.enquiries += 1;
      }
      if (l.stage === 'won') cur.conversions += 1;
      map.set(l.source, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.enquiries - a.enquiries);
  }, [enquiries, leads]);

  const pipelineSummary = useMemo(() => {
    return workspace.pipelineStages.map((s) => {
      const items = leads.filter((l) => l.stage === s.id);
      return {
        ...s,
        count: items.length,
        value: items.reduce((acc, i) => acc + i.estimatedValue, 0),
      };
    });
  }, [workspace.pipelineStages, leads]);

  const attentionTasks = useMemo(
    () =>
      tasks
        .filter((t) => !t.completed)
        .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
        .slice(0, 5),
    [tasks]
  );

  const recentActivity = useMemo(() => {
    const items = [
      ...enquiries.slice(0, 4).map((e) => ({
        id: e.id,
        time: e.receivedAt,
        title: `${e.customerName} via ${e.platform}`,
        detail: e.content,
        kind: e.interactionType === 'comment' ? 'Comment' : 'Enquiry',
        onClick: () => onOpenInboxItem(e.id),
      })),
      ...leads.slice(0, 3).map((l) => ({
        id: l.id,
        time: l.lastInteractionDate,
        title: `${l.customerName} · ${formatCompactMoney(l.estimatedValue, currency)}`,
        detail: l.summary,
        kind: l.stage === 'won' ? 'Deal Won' : 'Lead',
        onClick: () => onNavigate('pipeline'),
      })),
    ];
    return items
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
      .slice(0, 6);
  }, [enquiries, leads, currency, onNavigate, onOpenInboxItem]);

  // Grounded deterministic summary observations computed purely from live workspace arrays
  const localObservations = useMemo(() => {
    if (leads.length === 0 && enquiries.length === 0) return [];
    const obs: string[] = [];
    if (metrics.unansweredEnquiries > 0) {
      obs.push(
        `You have ${enquiries.length} captured enquiries, and ${metrics.unansweredEnquiries} have not received a response yet.`
      );
    }
    if (channelData.length > 0) {
      obs.push(
        `${channelData[0].channel} generated the highest volume with ${channelData[0].enquiries} enquiries and ${channelData[0].conversions} closed conversions.`
      );
    }
    if (metrics.quotationFollowUpsPending > 0) {
      obs.push(
        `${metrics.quotationFollowUpsPending} customer(s) who received quotations have overdue follow-ups.`
      );
    }
    if (metrics.followUpsOverdue > 0) {
      obs.push(
        `${metrics.followUpsOverdue} follow-up task(s) are currently overdue across your team.`
      );
    }
    return obs;
  }, [enquiries.length, leads.length, metrics, channelData]);

  const handleGenerateAiInsights = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const result = await generateSalesInsightsWithAI({
        businessName: workspace.businessName,
        currency,
        periodLabel: range === 'today' ? 'Today' : range === '7d' ? 'Last 7 days' : range === '30d' ? 'Last 30 days' : range === '90d' ? 'Last 90 days' : 'Custom range',
        metrics: {
          totalLeads: metrics.totalLeads,
          newLeads: metrics.newLeads,
          unansweredEnquiries: metrics.unansweredEnquiries,
          followUpsDue: metrics.followUpsDue,
          followUpsOverdue: metrics.followUpsOverdue,
          qualifiedLeads: metrics.qualifiedLeads,
          dealsWon: metrics.dealsWon,
          dealsLost: metrics.dealsLost,
          conversionRate: metrics.conversionRate,
          totalSalesValue: metrics.totalSalesValue,
        },
        channels: channelData,
        quotationFollowUpsPending: metrics.quotationFollowUpsPending,
      });
      setAiInsights({ ...result, generatedAt: new Date().toISOString() });
      onToast('AI sales insights generated from live workspace metrics.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate AI insights.';
      setAiError(msg);
      onToast(msg, 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const kpiCards = [
    { label: 'Total Leads', value: String(metrics.totalLeads), sub: `${customers.length} customers`, onClick: () => onNavigate('leads') },
    { label: 'New Leads', value: String(metrics.newLeads), sub: 'Stage: New', onClick: () => onNavigate('leads') },
    { label: 'Unanswered Enquiries', value: String(metrics.unansweredEnquiries), sub: 'Needs reply', alert: metrics.unansweredEnquiries > 0, onClick: () => onNavigate('inbox') },
    { label: 'Follow-ups Due', value: String(metrics.followUpsDue), sub: 'Today or overdue', onClick: () => onNavigate('followups') },
    { label: 'Follow-ups Overdue', value: String(metrics.followUpsOverdue), sub: 'Past deadline', alert: metrics.followUpsOverdue > 0, onClick: () => onNavigate('followups') },
    { label: 'Qualified Leads', value: String(metrics.qualifiedLeads), sub: 'Active pipeline', onClick: () => onNavigate('pipeline') },
    { label: 'Deals Won', value: String(metrics.dealsWon), sub: 'Closed won', positive: metrics.dealsWon > 0, onClick: () => onNavigate('pipeline') },
    { label: 'Deals Lost', value: String(metrics.dealsLost), sub: 'Closed lost', onClick: () => onNavigate('pipeline') },
    { label: 'Conversion Rate', value: `${metrics.conversionRate}%`, sub: 'Won ÷ Total leads', onClick: () => onNavigate('analytics') },
    { label: 'Total Sales Value', value: formatMoney(metrics.totalSalesValue, currency), sub: 'Confirmed revenue', positive: metrics.totalSalesValue > 0, onClick: () => onNavigate('analytics') },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#101C35]">Sales & Engagement Overview</h1>
          <p className="text-sm text-[#5B677E] mt-0.5">
            {workspace.businessName} · Currency {currency} · Real-time metrics from captured enquiries and pipeline records
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => onNavigate('inbox')}>
            Open Unified Inbox
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* 10 KPI cards grid — clean single-elevation hairline borders */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {kpiCards.map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={k.onClick}
            className="text-left p-4 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#477BFF]/60 hover:bg-[#F8FAFD] transition-colors cursor-pointer"
          >
            <div className="text-xs font-medium text-[#5B677E] truncate">{k.label}</div>
            <div
              className={`mt-2 text-lg font-bold font-mono tabular-nums tracking-tight ${
                k.alert
                  ? 'text-red-700'
                  : k.positive
                  ? 'text-emerald-700'
                  : 'text-[#101C35]'
              }`}
            >
              {k.value}
            </div>
            <div className="mt-1 text-[11px] text-[#5B677E] truncate">{k.sub}</div>
          </button>
        ))}
      </div>

      {/* AI Sales Insights Banner */}
      <section className="rounded-xl border border-[#DCE6FF] bg-[#F5F8FF] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#477BFF]" />
              <h2 className="text-sm font-semibold text-[#101C35]">AI Sales Insights</h2>
              <span className="text-xs text-[#5B677E]">· Grounded solely in workspace records</span>
            </div>
            <p className="text-xs text-[#5B677E]">
              {aiInsights
                ? `${aiInsights.headline} · Generated ${formatRelativeTime(aiInsights.generatedAt)}`
                : 'Live observations from your active enquiries, quotations, and follow-up queue.'}
            </p>
          </div>
          <Button
            size="sm"
            onClick={handleGenerateAiInsights}
            disabled={aiLoading || (leads.length === 0 && enquiries.length === 0)}
          >
            {aiLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            {aiInsights ? 'Refresh AI Insights' : 'Analyze with Gemini'}
          </Button>
        </div>

        {aiError && (
          <div className="mt-3 p-3 rounded-lg bg-white border border-red-200 text-xs text-red-700">
            {aiError}
          </div>
        )}

        {aiInsights ? (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {aiInsights.insights.map((ins, i) => (
              <div
                key={i}
                className="p-3.5 rounded-lg bg-white border border-[#E2E8F0] flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#101C35]">{ins.title}</span>
                  <span className={ins.priority === 'high' ? 'text-red-700 font-medium' : ins.priority === 'medium' ? 'text-amber-700 font-medium' : 'text-[#5B677E]'}>
                    {ins.priority}
                  </span>
                </div>
                <p className="text-xs text-[#5B677E] leading-relaxed">{ins.observation}</p>
                <p className="text-xs font-medium text-[#477BFF] mt-auto pt-1">
                  Next: {ins.recommendedAction}
                </p>
              </div>
            ))}
          </div>
        ) : localObservations.length > 0 ? (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1.5 text-xs text-[#101C35]">
            {localObservations.map((line, i) => (
              <div key={i} className="py-1 border-b border-[#E2E8F0]/70 last:border-b-0">
                {line}
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-xs text-[#5B677E]">
            Add enquiries or leads to surface grounded performance insights.
          </p>
        )}
      </section>

      {/* Main Chart Row: Lead Performance + Channel Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#101C35]">Lead Performance</h2>
              <p className="text-xs text-[#5B677E]">Leads captured and won over selected period</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F5F8FF] rounded-lg border border-[#EEF2F7]">
              {(
                [
                  ['today', 'Today'],
                  ['7d', '7d'],
                  ['30d', '30d'],
                  ['90d', '90d'],
                  ['custom', 'Custom'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRange(id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    range === id
                      ? 'bg-white text-[#101C35] shadow-sm'
                      : 'text-[#5B677E] hover:text-[#101C35]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {range === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 mb-4 text-xs">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="px-2.5 py-1.5 border border-[#E2E8F0] rounded-md"
              />
              <span className="text-[#5B677E]">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="px-2.5 py-1.5 border border-[#E2E8F0] rounded-md"
              />
            </div>
          )}

          <div className="h-64 w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="qqLeadFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#477BFF" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#477BFF" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F7" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5B677E' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5B677E' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #E2E8F0',
                      fontSize: 12,
                      boxShadow: '0 4px 12px rgba(16,28,53,0.06)',
                    }}
                  />
                  <Area type="monotone" dataKey="leads" name="Leads received" stroke="#477BFF" strokeWidth={2} fill="url(#qqLeadFill)" />
                  <Area type="monotone" dataKey="won" name="Deals won" stroke="#16A34A" strokeWidth={2} fill="transparent" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#5B677E]">
                No lead records found for the selected date range.
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-[#101C35]">Channel Performance</h2>
          <p className="text-xs text-[#5B677E] mb-4">Enquiries vs conversions by source</p>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channelData.slice(0, 6)} layout="vertical" margin={{ top: 0, right: 8, left: 4, bottom: 0 }}>
                <XAxis type="number" hide />
                <YAxis dataKey="channel" type="category" width={72} tick={{ fontSize: 11, fill: '#101C35' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Bar dataKey="enquiries" name="Enquiries" fill="#477BFF" radius={[0, 4, 4, 0]} barSize={12} />
                <Bar dataKey="conversions" name="Won" fill="#16A34A" radius={[0, 4, 4, 0]} barSize={8} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 divide-y divide-[#EEF2F7] text-xs">
            {channelData.slice(0, 5).map((ch) => (
              <div key={ch.channel} className="flex items-center justify-between py-2">
                <span className="flex items-center gap-2 text-[#101C35] font-medium">
                  <PlatformIcon platform={ch.channel} className="w-3.5 h-3.5 text-[#5B677E]" />
                  {ch.channel}
                </span>
                <span className="font-mono tabular-nums text-[#5B677E]">
                  {ch.enquiries} inq · {ch.conversions} won
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sales Pipeline Overview Strip */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-semibold text-[#101C35]">Sales Pipeline Overview</h2>
            <p className="text-xs text-[#5B677E]">Lead distribution and estimated value across stages</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onNavigate('pipeline')}>
            Open Kanban
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2">
          {pipelineSummary.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => onNavigate('pipeline')}
              className="text-left p-3 rounded-lg bg-[#F8FAFD] hover:bg-[#EAF0FF] border border-[#EEF2F7] transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-medium text-[#5B677E] truncate" title={st.name}>
                {st.name}
              </div>
              <div className="mt-1.5 text-base font-bold font-mono tabular-nums text-[#101C35]">
                {st.count}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#5B677E] truncate">
                {formatCompactMoney(st.value, currency)}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Bottom Row: Follow-up Reminders + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#101C35]">Follow-up Reminders</h2>
              <p className="text-xs text-[#5B677E]">Customers needing attention today</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('followups')}>
              View all
            </Button>
          </div>
          {attentionTasks.length === 0 ? (
            <p className="text-xs text-[#5B677E] py-6 text-center">All caught up — no pending follow-ups.</p>
          ) : (
            <div className="divide-y divide-[#EEF2F7]">
              {attentionTasks.map((t) => {
                const late = isOverdue(t.dueDate);
                return (
                  <div key={t.id} className="flex items-start gap-3 py-3">
                    <button
                      type="button"
                      onClick={() => onCompleteTask(t.id)}
                      aria-label={`Mark ${t.title} complete`}
                      className="mt-0.5 text-[#94A3B8] hover:text-emerald-600 transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-[#101C35] truncate">{t.title}</div>
                      <div className="text-xs text-[#5B677E] mt-0.5 flex flex-wrap items-center gap-1.5">
                        {t.linkedCustomerName && <span>{t.linkedCustomerName}</span>}
                        <span aria-hidden="true">·</span>
                        <span className={late ? 'text-red-700 font-medium' : 'text-amber-700 font-medium'}>
                          {late ? 'Overdue' : 'Due'} {formatRelativeTime(t.dueDate)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#101C35]">Recent Activity</h2>
              <p className="text-xs text-[#5B677E]">Latest comments, messages, and deal updates</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('inbox')}>
              Inbox
            </Button>
          </div>
          {recentActivity.length === 0 ? (
            <p className="text-xs text-[#5B677E] py-6 text-center">No activity logged yet.</p>
          ) : (
            <div className="divide-y divide-[#EEF2F7]">
              {recentActivity.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className="w-full text-left py-3 hover:bg-[#F8FAFD] -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#101C35] truncate">{item.title}</span>
                    <span className="text-[#5B677E] shrink-0 font-mono tabular-nums">
                      {item.kind} · {formatRelativeTime(item.time)}
                    </span>
                  </div>
                  <p className="text-xs text-[#5B677E] mt-1 line-clamp-1">{item.detail}</p>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
