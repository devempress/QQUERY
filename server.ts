import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

// Basic in-memory rate limiter for API routes (per IP)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);
    if (!existing || existing.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (existing.count >= maxRequests) {
      return res.status(429).json({
        error: 'Too many requests. Please pause briefly and try again.',
      });
    }
    existing.count += 1;
    return next();
  };
}

// Shared Gemini client (strictly server-side)
const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

// Simple JSON parser for structured Gemini responses
function parseJsonResponse<T>(raw: string | undefined, fallbackMsg: string): T {
  const trimmed = raw?.trim();
  if (!trimmed) {
    throw new Error(fallbackMsg);
  }
  const cleaned = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

// Validation schemas
const classifyCommentSchema = z.object({
  comment: z.string().min(1).max(2000),
  platform: z.string().max(60).default('Instagram'),
  postCaption: z.string().max(1000).optional(),
  industry: z.string().max(100).optional(),
  intentKeywords: z.array(z.string().max(80)).max(50).optional(),
  businessName: z.string().max(120).optional(),
});

const scoreLeadSchema = z.object({
  customerName: z.string().min(1).max(140),
  source: z.string().max(60),
  stage: z.string().max(80),
  interactionCount: z.number().min(0).max(10000),
  daysSinceLastInteraction: z.number().min(0).max(3650),
  estimatedValue: z.number().min(0),
  currency: z.string().max(10).default('NGN'),
  recentMessages: z.array(z.string().max(1000)).max(20),
});

const followUpSchema = z.object({
  customerName: z.string().min(1).max(140),
  platform: z.string().max(60),
  stage: z.string().max(80),
  businessName: z.string().max(140).optional(),
  currency: z.string().max(10).default('NGN'),
  estimatedValue: z.number().min(0).optional(),
  messages: z
    .array(
      z.object({
        sender: z.string().max(60),
        text: z.string().max(1500),
        timestamp: z.string().max(80).optional(),
      })
    )
    .min(1)
    .max(30),
});

const insightsSchema = z.object({
  businessName: z.string().max(140).optional(),
  currency: z.string().max(10).default('NGN'),
  periodLabel: z.string().max(60).default('Current period'),
  metrics: z.object({
    totalLeads: z.number(),
    newLeads: z.number(),
    unansweredEnquiries: z.number(),
    followUpsDue: z.number(),
    followUpsOverdue: z.number(),
    qualifiedLeads: z.number(),
    dealsWon: z.number(),
    dealsLost: z.number(),
    conversionRate: z.number(),
    totalSalesValue: z.number(),
    avgResponseHours: z.number().optional(),
  }),
  channels: z.array(
    z.object({
      channel: z.string(),
      enquiries: z.number(),
      conversions: z.number(),
    })
  ),
  quotationFollowUpsPending: z.number().optional(),
});

// Modular Integration Adapter Registry (honest statuses, no fabricated OAuth tokens)
const INTEGRATION_ADAPTERS = [
  { id: 'instagram', name: 'Instagram', category: 'Social Media', status: 'Approval Required', authType: 'Meta Graph OAuth 2.0', supportsDirectReply: true, supportsCommentTracking: true, docsNote: 'Requires Meta Business verification and instagram_manage_comments permission.' },
  { id: 'facebook_pages', name: 'Facebook Pages', category: 'Social Media', status: 'Approval Required', authType: 'Meta Graph OAuth 2.0', supportsDirectReply: true, supportsCommentTracking: true, docsNote: 'Requires Meta App Review for pages_read_engagement and pages_manage_engagement.' },
  { id: 'facebook_messenger', name: 'Facebook Messenger', category: 'Social Media', status: 'Approval Required', authType: 'Meta Messenger API', supportsDirectReply: true, supportsCommentTracking: false, docsNote: 'Respects 24-hour standard messaging window.' },
  { id: 'tiktok', name: 'TikTok', category: 'Social Media', status: 'Setup Required', authType: 'TikTok Business API', supportsDirectReply: true, supportsCommentTracking: true, docsNote: 'Requires TikTok for Developers business app approval.' },
  { id: 'linkedin', name: 'LinkedIn', category: 'Social Media', status: 'Setup Required', authType: 'LinkedIn Marketing OAuth', supportsDirectReply: false, supportsCommentTracking: true, docsNote: 'Organization page comment webhooks require Community Management API.' },
  { id: 'x', name: 'X', category: 'Social Media', status: 'Setup Required', authType: 'X API v2 OAuth 2.0', supportsDirectReply: true, supportsCommentTracking: true, docsNote: 'Requires paid X developer tier for filtered mentions stream.' },
  { id: 'youtube', name: 'YouTube', category: 'Social Media', status: 'Not Connected', authType: 'Google YouTube Data API v3', supportsDirectReply: true, supportsCommentTracking: true, docsNote: 'Connect your channel via Google OAuth to ingest video comments.' },
  { id: 'whatsapp', name: 'WhatsApp Business', category: 'Messaging', status: 'Setup Required', authType: 'WhatsApp Cloud API', supportsDirectReply: true, supportsCommentTracking: false, docsNote: 'Requires Meta WhatsApp Business phone ID, template approval, and webhook secret.' },
  { id: 'telegram', name: 'Telegram', category: 'Messaging', status: 'Not Connected', authType: 'Telegram Bot API', supportsDirectReply: true, supportsCommentTracking: false, docsNote: 'Connect a verified Telegram Bot token via webhook.' },
  { id: 'gmail', name: 'Gmail', category: 'Email', status: 'Setup Required', authType: 'Google OAuth 2.0', supportsDirectReply: true, supportsCommentTracking: false, docsNote: 'Configure Google Workspace OAuth scopes (gmail.readonly, gmail.send).' },
  { id: 'outlook', name: 'Outlook', category: 'Email', status: 'Not Connected', authType: 'Microsoft Graph OAuth', supportsDirectReply: true, supportsCommentTracking: false, docsNote: 'Register an Azure Entra app with Mail.ReadWrite permission.' },
  { id: 'website_forms', name: 'Website Forms', category: 'Website & E-Commerce', status: 'Ready', authType: 'Embeddable Snippet / POST', supportsDirectReply: false, supportsCommentTracking: false, docsNote: 'Live inbound endpoint active at /api/webhooks/inbound/:workspaceId.' },
  { id: 'website_chat', name: 'Website Chat Widget', category: 'Website & E-Commerce', status: 'Ready', authType: 'Lightweight JS Embed', supportsDirectReply: true, supportsCommentTracking: false, docsNote: 'Embed script available in the Website Integrations tab.' },
  { id: 'shopify', name: 'Shopify', category: 'Website & E-Commerce', status: 'Not Connected', authType: 'Shopify Admin Webhook', supportsDirectReply: false, supportsCommentTracking: false, docsNote: 'Sync order enquiries and abandoned checkout leads.' },
  { id: 'woocommerce', name: 'WooCommerce', category: 'Website & E-Commerce', status: 'Not Connected', authType: 'REST Webhook + HMAC', supportsDirectReply: false, supportsCommentTracking: false, docsNote: 'Verify payloads with X-WC-Webhook-Signature.' },
  { id: 'custom_api', name: 'Custom APIs', category: 'Website & E-Commerce', status: 'Ready', authType: 'Bearer / HMAC Webhook', supportsDirectReply: false, supportsCommentTracking: false, docsNote: 'Standard JSON ingestion with signature verification.' },
  { id: 'webhooks', name: 'Webhooks', category: 'Website & E-Commerce', status: 'Ready', authType: 'HMAC-SHA256 Signed POST', supportsDirectReply: false, supportsCommentTracking: false, docsNote: 'Inspect delivery and error logs inside Website Integrations.' },
  { id: 'google_forms', name: 'Google Forms', category: 'Business Tools', status: 'Not Connected', authType: 'Apps Script / Webhook', supportsDirectReply: false, supportsCommentTracking: false, docsNote: 'Forward form submissions straight to your QQUERY webhook URL.' },
  { id: 'google_business', name: 'Google Business Profile', category: 'Business Tools', status: 'Approval Required', authType: 'Google Business API', supportsDirectReply: true, supportsCommentTracking: true, docsNote: 'Requires Business Profile API quota approval from Google.' },
  { id: 'calendly', name: 'Calendly', category: 'Business Tools', status: 'Not Connected', authType: 'Calendly OAuth + Webhook', supportsDirectReply: false, supportsCommentTracking: false, docsNote: 'Turn booked discovery calls directly into Qualified leads.' },
  { id: 'zapier', name: 'Zapier', category: 'Business Tools', status: 'Ready', authType: 'Webhook Action', supportsDirectReply: false, supportsCommentTracking: false, docsNote: 'Use Catch Hook / Custom Request to post leads to QQUERY.' },
  { id: 'make', name: 'Make', category: 'Business Tools', status: 'Ready', authType: 'HTTP Webhook Module', supportsDirectReply: false, supportsCommentTracking: false, docsNote: 'Connect multi-step scenarios via signed JSON webhook.' },
  { id: 'n8n', name: 'n8n', category: 'Business Tools', status: 'Ready', authType: 'HTTP Request Node', supportsDirectReply: false, supportsCommentTracking: false, docsNote: 'Self-hosted automation compatibility via REST endpoint.' },
];

// In-memory recent webhook logs for live inspection inside Website Integrations
interface WebhookLogEntry {
  id: string;
  workspaceId: string;
  receivedAt: string;
  source: string;
  status: 'accepted' | 'rejected';
  signatureVerified: boolean;
  summary: string;
  error?: string;
}
const webhookLogs: WebhookLogEntry[] = [];

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'qquery-server',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString(),
  });
});

// Adapter catalog endpoint
app.get('/api/integrations/catalog', (_req, res) => {
  res.json({ adapters: INTEGRATION_ADAPTERS });
});

// 1. AI: Social Media Comment Classification (10 categories)
app.post('/api/ai/classify-comment', rateLimit(30, 60_000), async (req, res) => {
  const parsed = classifyCommentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid comment payload', details: parsed.error.flatten() });
  }
  const { comment, platform, postCaption, industry, intentKeywords = [], businessName } = parsed.data;

  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are QQUERY, an expert sales enquiry triage engine for multi-channel businesses. Classify social media comments into exactly one of the 10 allowed categories. Never invent prices or unverified policies. Never suggest unsolicited bulk DMs—only recommend moving to a private channel when appropriate and permitted by platform norms.',
      input: [
        `Business: ${businessName || 'Business workspace'}`,
        `Industry: ${industry || 'General commerce'}`,
        `Platform: ${platform}`,
        postCaption ? `Original Post Caption: ${postCaption}` : '',
        intentKeywords.length > 0 ? `Configured Buying-Intent Keywords: ${intentKeywords.join(', ')}` : '',
        `Comment to classify: "${comment}"`,
      ]
        .filter(Boolean)
        .join('\n'),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            category: {
              type: 'string',
              enum: [
                'Purchase Intent',
                'Price Enquiry',
                'Product Enquiry',
                'Service Enquiry',
                'Delivery Enquiry',
                'Booking Enquiry',
                'Complaint',
                'General Comment',
                'Spam',
                'Uncertain',
              ],
            },
            intentLevel: { type: 'string', enum: ['high', 'medium', 'low', 'none'] },
            shouldCreateLead: { type: 'boolean' },
            recommendPrivateChannel: { type: 'boolean' },
            matchedKeywords: { type: 'array', items: { type: 'string' } },
            suggestedReply: { type: 'string' },
            reasoning: { type: 'string' },
          },
          required: [
            'category',
            'intentLevel',
            'shouldCreateLead',
            'recommendPrivateChannel',
            'matchedKeywords',
            'suggestedReply',
            'reasoning',
          ],
        },
      },
    });

    const result = parseJsonResponse(interaction.output_text, 'Empty classification response from Gemini.');
    return res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to classify comment.';
    console.error('[AI classify-comment error]', message);
    return res.status(502).json({ error: message });
  }
});

// 2. AI: Lead Scoring (0-100, Hot / Warm / Cold + explanation)
app.post('/api/ai/score-lead', rateLimit(30, 60_000), async (req, res) => {
  const parsed = scoreLeadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid lead scoring payload', details: parsed.error.flatten() });
  }
  const d = parsed.data;

  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are QQUERY Lead Scoring Assistant. Score the lead strictly from 0 to 100 based solely on the provided signals. Classify 75-100 as "hot", 45-74 as "warm", 0-44 as "cold". State clearly that the score is a recommendation based on available signals.',
      input: JSON.stringify(d, null, 2),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            score: { type: 'integer' },
            temperature: { type: 'string', enum: ['hot', 'warm', 'cold'] },
            reasoning: { type: 'string' },
            positiveSignals: { type: 'array', items: { type: 'string' } },
            riskFactors: { type: 'array', items: { type: 'string' } },
          },
          required: ['score', 'temperature', 'reasoning', 'positiveSignals', 'riskFactors'],
        },
      },
    });

    const result = parseJsonResponse(interaction.output_text, 'Empty lead score response from Gemini.');
    return res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to score lead.';
    console.error('[AI score-lead error]', message);
    return res.status(502).json({ error: message });
  }
});

// 3. AI: Follow-Up Assistant (summary, needs, objections, draft message, timing)
app.post('/api/ai/followup-assistant', rateLimit(30, 60_000), async (req, res) => {
  const parsed = followUpSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid follow-up request', details: parsed.error.flatten() });
  }
  const d = parsed.data;

  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are QQUERY AI Follow-Up Assistant. Analyse only the provided conversation history. Produce a concise summary, customer needs, buying intent level, objections, recommended next action, a warm professional personalized draft reply ready for human approval (never promise unverified discounts), recommended follow-up timing, and whether this lead appears to be going cold.',
      input: JSON.stringify(d, null, 2),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            customerNeeds: { type: 'array', items: { type: 'string' } },
            buyingIntent: { type: 'string' },
            objections: { type: 'array', items: { type: 'string' } },
            nextAction: { type: 'string' },
            suggestedMessage: { type: 'string' },
            recommendedTiming: { type: 'string' },
            goingCold: { type: 'boolean' },
          },
          required: [
            'summary',
            'customerNeeds',
            'buyingIntent',
            'objections',
            'nextAction',
            'suggestedMessage',
            'recommendedTiming',
            'goingCold',
          ],
        },
      },
    });

    const result = parseJsonResponse(interaction.output_text, 'Empty follow-up analysis from Gemini.');
    return res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate follow-up recommendation.';
    console.error('[AI followup-assistant error]', message);
    return res.status(502).json({ error: message });
  }
});

// 4. AI: Grounded Sales Insights (strictly derived from supplied workspace metrics)
app.post('/api/ai/sales-insights', rateLimit(20, 60_000), async (req, res) => {
  const parsed = insightsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid metrics payload', details: parsed.error.flatten() });
  }
  const d = parsed.data;

  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are QQUERY Sales Analyst. Write crisp, plain-language observations derived STRICTLY from the numeric metrics supplied. NEVER invent percentages, response times, or statistics that cannot be directly computed from the provided JSON. Format monetary figures in the provided currency.',
      input: JSON.stringify(d, null, 2),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string' },
            insights: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  observation: { type: 'string' },
                  recommendedAction: { type: 'string' },
                  priority: { type: 'string', enum: ['high', 'medium', 'low'] },
                },
                required: ['title', 'observation', 'recommendedAction', 'priority'],
              },
            },
          },
          required: ['headline', 'insights'],
        },
      },
    });

    const result = parseJsonResponse(interaction.output_text, 'Empty insights response from Gemini.');
    return res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate sales insights.';
    console.error('[AI sales-insights error]', message);
    return res.status(502).json({ error: message });
  }
});

// 5. Custom Inbound Webhook Receiver with optional HMAC-SHA256 verification
app.post('/api/webhooks/inbound/:workspaceId', rateLimit(60, 60_000), (req, res) => {
  const { workspaceId } = req.params;
  const safeId = /^[a-zA-Z0-9_-]{1,128}$/.test(workspaceId);
  if (!safeId) {
    return res.status(400).json({ error: 'Invalid workspace identifier.' });
  }

  const webhookSecret = process.env.QQUERY_WEBHOOK_SECRET;
  const providedSig = req.header('x-qquery-signature') || '';
  let signatureVerified = false;

  if (webhookSecret) {
    const expected = crypto
      .createHmac('sha256', webhookSecret)
      .update(JSON.stringify(req.body ?? {}))
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(providedSig, 'utf8');
    signatureVerified = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!signatureVerified) {
      const logEntry: WebhookLogEntry = {
        id: `wh_${Date.now()}`,
        workspaceId,
        receivedAt: new Date().toISOString(),
        source: String(req.body?.source || 'webhook'),
        status: 'rejected',
        signatureVerified: false,
        summary: 'Signature mismatch rejected',
        error: 'Invalid x-qquery-signature HMAC-SHA256 header.',
      };
      webhookLogs.unshift(logEntry);
      if (webhookLogs.length > 50) webhookLogs.pop();
      return res.status(401).json({ error: 'Webhook signature verification failed.' });
    }
  }

  const inboundSchema = z.object({
    name: z.string().min(1).max(140),
    email: z.string().max(160).optional(),
    phone: z.string().max(40).optional(),
    message: z.string().min(1).max(4000),
    source: z.string().max(60).default('Custom Webhook'),
    productInterest: z.string().max(160).optional(),
  });

  const parsed = inboundSchema.safeParse(req.body);
  if (!parsed.success) {
    webhookLogs.unshift({
      id: `wh_${Date.now()}`,
      workspaceId,
      receivedAt: new Date().toISOString(),
      source: String(req.body?.source || 'webhook'),
      status: 'rejected',
      signatureVerified,
      summary: 'Payload validation failed',
      error: 'Missing required fields: name and message.',
    });
    if (webhookLogs.length > 50) webhookLogs.pop();
    return res.status(400).json({ error: 'Invalid webhook payload', details: parsed.error.flatten() });
  }

  const entry: WebhookLogEntry = {
    id: `wh_${Date.now()}`,
    workspaceId,
    receivedAt: new Date().toISOString(),
    source: parsed.data.source,
    status: 'accepted',
    signatureVerified,
    summary: `${parsed.data.name}: ${parsed.data.message.slice(0, 80)}`,
  };
  webhookLogs.unshift(entry);
  if (webhookLogs.length > 50) webhookLogs.pop();

  return res.status(202).json({
    accepted: true,
    eventId: entry.id,
    signatureVerified,
    note: 'Event validated and logged. Add QQUERY_WEBHOOK_SECRET in server environment for strict HMAC enforcement.',
    data: parsed.data,
  });
});

app.get('/api/webhooks/logs/:workspaceId', (req, res) => {
  const { workspaceId } = req.params;
  const filtered = webhookLogs.filter((l) => l.workspaceId === workspaceId);
  return res.json({ logs: filtered });
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`QQUERY server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start QQUERY server:', err);
  process.exit(1);
});
