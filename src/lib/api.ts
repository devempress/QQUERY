import type {
  AiFollowUpAnalysis,
  AiSalesInsightsResult,
  CommentIntentCategory,
  IntegrationAdapter,
} from '../types';

export interface CommentClassificationResult {
  category: CommentIntentCategory;
  intentLevel: 'high' | 'medium' | 'low' | 'none';
  shouldCreateLead: boolean;
  recommendPrivateChannel: boolean;
  matchedKeywords: string[];
  suggestedReply: string;
  reasoning: string;
}

export interface LeadScoreResult {
  score: number;
  temperature: 'hot' | 'warm' | 'cold';
  reasoning: string;
  positiveSignals: string[];
  riskFactors: string[];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function classifyCommentWithAI(payload: {
  comment: string;
  platform: string;
  postCaption?: string;
  industry?: string;
  intentKeywords?: string[];
  businessName?: string;
}): Promise<CommentClassificationResult> {
  return postJson<CommentClassificationResult>('/api/ai/classify-comment', payload);
}

export async function scoreLeadWithAI(payload: {
  customerName: string;
  source: string;
  stage: string;
  interactionCount: number;
  daysSinceLastInteraction: number;
  estimatedValue: number;
  currency: string;
  recentMessages: string[];
}): Promise<LeadScoreResult> {
  return postJson<LeadScoreResult>('/api/ai/score-lead', payload);
}

export async function analyzeFollowUpWithAI(payload: {
  customerName: string;
  platform: string;
  stage: string;
  businessName?: string;
  currency: string;
  estimatedValue?: number;
  messages: { sender: string; text: string; timestamp?: string }[];
}): Promise<AiFollowUpAnalysis> {
  return postJson<AiFollowUpAnalysis>('/api/ai/followup-assistant', payload);
}

export async function generateSalesInsightsWithAI(payload: {
  businessName?: string;
  currency: string;
  periodLabel: string;
  metrics: {
    totalLeads: number;
    newLeads: number;
    unansweredEnquiries: number;
    followUpsDue: number;
    followUpsOverdue: number;
    qualifiedLeads: number;
    dealsWon: number;
    dealsLost: number;
    conversionRate: number;
    totalSalesValue: number;
    avgResponseHours?: number;
  };
  channels: { channel: string; enquiries: number; conversions: number }[];
  quotationFollowUpsPending?: number;
}): Promise<Omit<AiSalesInsightsResult, 'generatedAt'>> {
  return postJson<Omit<AiSalesInsightsResult, 'generatedAt'>>('/api/ai/sales-insights', payload);
}

export async function fetchIntegrationCatalog(): Promise<IntegrationAdapter[]> {
  const res = await fetch('/api/integrations/catalog');
  if (!res.ok) throw new Error('Unable to load integration catalog');
  const data = await res.json();
  return data.adapters || [];
}

export async function fetchWebhookLogs(workspaceId: string) {
  const res = await fetch(`/api/webhooks/logs/${encodeURIComponent(workspaceId)}`);
  if (!res.ok) throw new Error('Unable to load webhook logs');
  const data = await res.json();
  return data.logs || [];
}

export async function sendTestWebhook(
  workspaceId: string,
  payload: {
    name: string;
    email?: string;
    phone?: string;
    message: string;
    source: string;
    productInterest?: string;
  }
) {
  return postJson(`/api/webhooks/inbound/${encodeURIComponent(workspaceId)}`, payload);
}
