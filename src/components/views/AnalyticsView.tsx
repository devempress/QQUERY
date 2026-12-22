import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Download, Loader2, Sparkles } from 'lucide-react';
import { exportToCsv, formatCompactMoney, formatMoney } from '../../lib/format';
import { generateSalesInsightsWithAI } from '../../lib/api';
import type { AiSalesInsightsResult, WorkspaceState } from '../../types';
import { Button } from '../ui/Primitives';

const CHART_COLORS = ['#477BFF', '#101C35', '#16A34A', '#D97706', '#0284C7', '#7C3AED', '#64748B'];

export function AnalyticsView({
  state,
  onToast,
}: {
  state: WorkspaceState;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { workspace, leads, enquiries, tasks, members } = state;
  const [periodDays, setPeriodDays] = useState<number>(30);
  const [summary, setSummary] = useState<AiSalesInsightsResult | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);

  const cutoff = useMemo(() => Date.now() - periodDays * 86_400_000, [periodDays]);

  const scopedLeads = useMemo(
    () => leads.filter((l) => new Date(l.createdAt).getTime() >= cutoff),
    [leads, cutoff]
  );
  const scopedEnquiries = useMemo(
    () => enquiries.filter((e) => new Date(e.receivedAt).getTime() >= cutoff),
    [enquiries, cutoff]
  );

  const stats = useMemo(() => {
    const wonLeads = scopedLeads.filter((l) => l.stage === 'won');
    const lostLeads = scopedLeads.filter((l) => l.stage === 'lost');
    const qualified = scopedLeads.filter((l) =>
      ['qualified', 'proposal', 'negotiation', 'followup_due', 'won'].includes(l.stage)
    ).length;
    const revenue = wonLeads.reduce((s, l) => s + l.estimatedValue, 0);
    const conv = scopedLeads.length ? Math.round((wonLeads.length / scopedLeads.length) * 1000) / 10 : 0;
    const missed = scopedEnquiries.filter((e) => e.responseStatus === 'unanswered').length;
    const completedTasks = tasks.filter((t) => t.completed).length;
    const taskRate = tasks.length ? Math.round((completedTasks / tasks.length) * 100) : 0;
    const overdueCount = tasks.filter((t) => !t.completed && new Date(t.dueDate).getTime() < Date.now()).length;

    const repsWithTime = members.filter((m) => (m.avgResponseMins || 0) > 0);
    const avgRespMins = repsWithTime.length
      ? Math.round(repsWithTime.reduce((s, m) => s + (m.avgResponseMins || 0), 0) / repsWithTime.length)
      : 0;

    return {
      totalEnquiries: scopedEnquiries.length,
      leadsGenerated: scopedLeads.length,
      qualified,
      won: wonLeads.length,
      lost: lostLeads.length,
      conversionRate: conv,
      revenue,
      missed,
      taskRate,
      overdueCount,
      avgRespMins,
    };
  }, [scopedLeads, scopedEnquiries, tasks, members]);

  const channelBreakdown = useMemo(() => {
    const map = new Map<string, { channel: string; enquiries: number; leads: number; conversions: number; revenue: number }>();
    scopedEnquiries.forEach((e) => {
      const c = map.get(e.platform) || { channel: e.platform, enquiries: 0, leads: 0, conversions: 0, revenue: 0 };
      c.enquiries += 1;
      map.set(e.platform, c);
    });
    scopedLeads.forEach((l) => {
      const c = map.get(l.source) || { channel: l.source, enquiries: 0, leads: 0, conversions: 0, revenue: 0 };
      c.leads += 1;
      if (l.stage === 'won') {
        c.conversions += 1;
        c.revenue += l.estimatedValue;
      }
      map.set(l.source, c);
    });
    return Array.from(map.values()).sort((a, b) => b.enquiries - a.enquiries);
  }, [scopedEnquiries, scopedLeads]);

  const repBreakdown = useMemo(() => {
    return members.map((m) => {
      const owned = scopedLeads.filter((l) => l.assignedRepId === m.uid);
      const won = owned.filter((l) => l.stage === 'won');
      const rev = won.reduce((s, l) => s + l.estimatedValue, 0);
      return {
        name: m.fullName,
        leads: owned.length,
        won: won.length,
        revenue: rev,
        responseRate: m.responseRate || 0,
        avgMins: m.avgResponseMins || 0,
      };
    });
  }, [members, scopedLeads]);

  const handleGenerateSummary = async () => {
    setLoadingAi(true);
    try {
      const res = await generateSalesInsightsWithAI({
        businessName: workspace.businessName,
        currency: workspace.currency,
        periodLabel: `Last ${periodDays} days`,
        metrics: {
          totalLeads: stats.leadsGenerated,
          newLeads: scopedLeads.filter((l) => l.stage === 'new').length,
          unansweredEnquiries: stats.missed,
          followUpsDue: tasks.filter((t) => !t.completed).length,
          followUpsOverdue: stats.overdueCount,
          qualifiedLeads: stats.qualified,
          dealsWon: stats.won,
          dealsLost: stats.lost,
          conversionRate: stats.conversionRate,
          totalSalesValue: stats.revenue,
          avgResponseHours: Math.round((stats.avgRespMins / 60) * 10) / 10,
        },
        channels: channelBreakdown.map((c) => ({
          channel: c.channel,
          enquiries: c.enquiries,
          conversions: c.conversions,
        })),
      });
      setSummary({ ...res, generatedAt: new Date().toISOString() });
      onToast('AI analytics explanation generated.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to generate summary.', 'error');
    } finally {
      setLoadingAi(false);
    }
  };

  const handleExport = () => {
    exportToCsv(
      `qquery-analytics-${periodDays}d.csv`,
      channelBreakdown.map((c) => ({
        Channel: c.channel,
        Enquiries: c.enquiries,
        Leads: c.leads,
        DealsWon: c.conversions,
        Revenue: c.revenue,
        Currency: workspace.currency,
      }))
    );
    onToast('Analytics report exported.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#101C35]">Analytics & Reporting</h1>
          <p className="text-sm text-[#5B677E] mt-0.5">
            Channel, conversion, response time, and team sales performance · Currency {workspace.currency}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#F5F8FF] rounded-lg border border-[#EEF2F7]">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setPeriodDays(d)}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  periodDays === d ? 'bg-white text-[#101C35] shadow-sm' : 'text-[#5B677E] hover:text-[#101C35]'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
          <Button variant="secondary" size="sm" onClick={handleExport}>
            <Download className="w-3.5 h-3.5" />
            Export Report
          </Button>
          <Button size="sm" onClick={handleGenerateSummary} disabled={loadingAi}>
            {loadingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Explain with AI
          </Button>
        </div>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Enquiries', val: String(stats.totalEnquiries) },
          { label: 'Leads Generated', val: String(stats.leadsGenerated) },
          { label: 'Qualified', val: String(stats.qualified) },
          { label: 'Conversion Rate', val: `${stats.conversionRate}%` },
          { label: 'Revenue Generated', val: formatCompactMoney(stats.revenue, workspace.currency) },
          { label: 'Follow-up Completion', val: `${stats.taskRate}%` },
          { label: 'Deals Won', val: String(stats.won) },
          { label: 'Deals Lost', val: String(stats.lost) },
          { label: 'Missed Enquiries', val: String(stats.missed) },
          { label: 'Overdue Follow-ups', val: String(stats.overdueCount) },
          { label: 'Avg Response Time', val: stats.avgRespMins > 0 ? `${stats.avgRespMins}m` : '—' },
          { label: 'Active Channels', val: String(channelBreakdown.length) },
        ].map((item) => (
          <div key={item.label} className="p-3.5 rounded-xl bg-white border border-[#E2E8F0]">
            <div className="text-[11px] font-medium text-[#5B677E] truncate">{item.label}</div>
            <div className="mt-1.5 text-base font-bold font-mono tabular-nums text-[#101C35]">{item.val}</div>
          </div>
        ))}
      </div>

      {summary && (
        <section className="rounded-xl border border-[#DCE6FF] bg-[#F5F8FF] p-5 space-y-3">
          <div className="text-sm font-semibold text-[#101C35]">{summary.headline}</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {summary.insights.map((ins, i) => (
              <div key={i} className="p-3 rounded-lg bg-white border border-[#E2E8F0] text-xs space-y-1">
                <div className="font-semibold text-[#101C35]">{ins.title}</div>
                <p className="text-[#5B677E]">{ins.observation}</p>
                <div className="text-[#477BFF] font-medium">{ins.recommendedAction}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#101C35]">Channel Enquiries & Leads</h2>
          <p className="text-xs text-[#5B677E] mb-4">Comparing lead capture across every connected source</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channelBreakdown} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F7" vertical={false} />
                <XAxis dataKey="channel" tick={{ fontSize: 11, fill: '#5B677E' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5B677E' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Bar dataKey="enquiries" name="Enquiries" fill="#477BFF" radius={[4, 4, 0, 0]} />
                <Bar dataKey="leads" name="Leads" fill="#101C35" radius={[4, 4, 0, 0]} />
                <Bar dataKey="conversions" name="Won" fill="#16A34A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#101C35]">Enquiry Share by Source</h2>
          <p className="text-xs text-[#5B677E] mb-4">Distribution across inbound platforms</p>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={channelBreakdown}
                  dataKey="enquiries"
                  nameKey="channel"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={2}
                >
                  {channelBreakdown.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-1.5 mt-2 text-xs">
            {channelBreakdown.slice(0, 6).map((c, idx) => (
              <div key={c.channel} className="flex items-center gap-1.5 truncate">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                <span className="truncate text-[#101C35]">{c.channel}</span>
                <span className="font-mono tabular-nums text-[#5B677E] ml-auto">{c.enquiries}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sales Representative Performance Table */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-x-auto">
        <div className="px-5 py-4 border-b border-[#EEF2F7]">
          <h2 className="text-sm font-semibold text-[#101C35]">Team & Sales Representative Performance</h2>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F8FAFD] border-b border-[#E2E8F0] text-[#5B677E]">
            <tr>
              <th className="py-3 px-5">Representative</th>
              <th className="py-3 px-4 text-right">Assigned Leads</th>
              <th className="py-3 px-4 text-right">Deals Won</th>
              <th className="py-3 px-4 text-right">Revenue</th>
              <th className="py-3 px-4 text-right">Response Rate</th>
              <th className="py-3 px-5 text-right">Avg Response</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF2F7]">
            {repBreakdown.map((rep) => (
              <tr key={rep.name} className="hover:bg-[#F8FAFD]">
                <td className="py-3 px-5 font-semibold text-[#101C35]">{rep.name}</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">{rep.leads}</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">{rep.won}</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#101C35]">
                  {formatMoney(rep.revenue, workspace.currency)}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">{rep.responseRate ? `${rep.responseRate}%` : '—'}</td>
                <td className="py-3 px-5 text-right font-mono tabular-nums">{rep.avgMins ? `${rep.avgMins}m` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
