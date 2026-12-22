import React, { useEffect, useState } from 'react';
import { Copy, Check, Send, Settings2, Globe, Webhook, MessageSquare } from 'lucide-react';
import { fetchIntegrationCatalog, fetchWebhookLogs, sendTestWebhook } from '../../lib/api';
import type {
  EnquiryRecord,
  IntegrationAdapter,
  WorkspaceState,
} from '../../types';
import { Button, Modal, PlatformIcon } from '../ui/Primitives';

interface WebhookLog {
  id: string;
  receivedAt: string;
  source: string;
  status: 'accepted' | 'rejected';
  signatureVerified: boolean;
  summary: string;
  error?: string;
}

const CATEGORIES = [
  'All',
  'Social Media',
  'Messaging',
  'Email',
  'Website & E-Commerce',
  'Business Tools',
] as const;

export function IntegrationsView({
  state,
  onAddEnquiry,
  onToast,
}: {
  state: WorkspaceState;
  onAddEnquiry: (e: Omit<EnquiryRecord, 'id' | 'receivedAt' | 'messages'>) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { workspace } = state;
  const [tab, setTab] = useState<'marketplace' | 'website'>('marketplace');
  const [adapters, setAdapters] = useState<IntegrationAdapter[]>([]);
  const [category, setCategory] = useState<string>('All');
  const [activeAdapter, setActiveAdapter] = useState<IntegrationAdapter | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Website Chat Widget Customization state
  const [widgetColor, setWidgetColor] = useState('#477BFF');
  const [widgetWelcome, setWidgetWelcome] = useState(
    `Welcome to ${workspace.businessName}! How can we help you today?`
  );
  const [widgetCaptureEmail, setWidgetCaptureEmail] = useState(true);

  // Live Contact Form simulator
  const [webForm, setWebForm] = useState({
    name: '',
    email: '',
    phone: '',
    product: 'Custom service quotation',
    message: '',
  });

  // Webhooks
  const [webhookLogs, setWebhookLogs] = useState<WebhookLog[]>([]);
  const [testingWebhook, setTestingWebhook] = useState(false);

  const webhookUrl = `${window.location.origin}/api/webhooks/inbound/${workspace.id}`;

  useEffect(() => {
    fetchIntegrationCatalog()
      .then(setAdapters)
      .catch(() => setAdapters([]));
  }, []);

  useEffect(() => {
    if (tab === 'website') {
      fetchWebhookLogs(workspace.id)
        .then(setWebhookLogs)
        .catch(() => setWebhookLogs([]));
    }
  }, [tab, workspace.id]);

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    onToast('Copied to clipboard.', 'success');
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const chatSnippet = `<script>
  window.QQUERY_CONFIG = {
    workspaceId: "${workspace.id}",
    accentColor: "${widgetColor}",
    welcomeMessage: ${JSON.stringify(widgetWelcome)},
    captureEmail: ${widgetCaptureEmail},
    endpoint: "${webhookUrl}"
  };
</script>
<script src="${window.location.origin}/qquery-chat-widget.js" async></script>`;

  const formSnippet = `<form action="${webhookUrl}" method="POST">
  <input name="name" placeholder="Full name" required />
  <input name="email" type="email" placeholder="Email address" />
  <input name="phone" placeholder="Phone / WhatsApp" />
  <input name="productInterest" placeholder="Product or service" />
  <textarea name="message" placeholder="How can we help?" required></textarea>
  <button type="submit">Send Enquiry</button>
</form>`;

  const filtered = adapters.filter(
    (a) => category === 'All' || a.category === category
  );

  const handleSubmitWebForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!webForm.name.trim() || !webForm.message.trim()) return;
    onAddEnquiry({
      customerName: webForm.name.trim(),
      customerEmail: webForm.email.trim() || undefined,
      customerPhone: webForm.phone.trim() || undefined,
      platform: 'Website',
      interactionType: 'website_form',
      subject: webForm.product,
      content: webForm.message.trim(),
      priority: 'high',
      responseStatus: 'unanswered',
      isUnread: true,
      supportsDirectReply: false,
      intentCategory: 'Service Enquiry',
      intentLevel: 'high',
      isDemo: Boolean(workspace.isDemo),
    });
    setWebForm({ name: '', email: '', phone: '', product: 'Custom service quotation', message: '' });
  };

  const handleSendTestWebhook = async () => {
    setTestingWebhook(true);
    try {
      await sendTestWebhook(workspace.id, {
        name: 'Tomiwa Ajibade',
        email: 'tomiwa@sample.ng',
        phone: '+234 809 000 1122',
        source: 'Custom Webhook',
        productInterest: 'Wholesale enquiry',
        message: 'Testing live webhook ingestion from external website form.',
      });
      const updated = await fetchWebhookLogs(workspace.id);
      setWebhookLogs(updated);
      onToast('Webhook event accepted and logged.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Webhook test failed.', 'error');
    } finally {
      setTestingWebhook(false);
    }
  };

  const statusTone = (status: IntegrationAdapter['status']) => {
    if (status === 'Ready') return 'text-emerald-700';
    if (status === 'Approval Required') return 'text-amber-700';
    if (status === 'Setup Required') return 'text-[#477BFF]';
    return 'text-[#5B677E]';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#101C35]">Integrations & Website Capture</h1>
          <p className="text-sm text-[#5B677E] mt-0.5">
            Official API, OAuth, and webhook adapters. Unconfigured external platforms honestly display setup or approval requirements.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#F5F8FF] rounded-lg border border-[#EEF2F7]">
          <button
            type="button"
            onClick={() => setTab('marketplace')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === 'marketplace' ? 'bg-white text-[#101C35] shadow-sm' : 'text-[#5B677E]'
            }`}
          >
            Marketplace ({adapters.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('website')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === 'website' ? 'bg-white text-[#101C35] shadow-sm' : 'text-[#5B677E]'
            }`}
          >
            Website Forms, Chat & Webhooks
          </button>
        </div>
      </div>

      {tab === 'marketplace' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  category === c
                    ? 'bg-[#EAF0FF] border-[#477BFF] text-[#101C35]'
                    : 'bg-white border-[#E2E8F0] text-[#5B677E] hover:text-[#101C35]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((adapter) => (
              <div
                key={adapter.id}
                className="rounded-xl border border-[#E2E8F0] bg-white p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-[#F5F8FF] border border-[#DCE6FF] flex items-center justify-center text-[#101C35]">
                      <PlatformIcon platform={adapter.name.split(' ')[0]} className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-[#101C35]">{adapter.name}</h2>
                      <div className="text-[11px] text-[#5B677E]">{adapter.category}</div>
                    </div>
                  </div>
                  <span className={`text-[11px] font-semibold shrink-0 ${statusTone(adapter.status)}`}>
                    {adapter.status}
                  </span>
                </div>

                <p className="text-xs text-[#5B677E] leading-relaxed">{adapter.docsNote}</p>

                <div className="text-[11px] text-[#5B677E] flex flex-wrap gap-2">
                  <span>{adapter.authType}</span>
                  {adapter.supportsCommentTracking && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Comment tracking</span>
                    </>
                  )}
                  {adapter.supportsDirectReply && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Direct reply</span>
                    </>
                  )}
                </div>

                <div className="pt-3 mt-auto border-t border-[#EEF2F7] flex items-center justify-between gap-2 text-[11px] text-[#5B677E]">
                  <span>Last sync: Not yet synced</span>
                  <div className="flex items-center gap-1.5">
                    {adapter.status === 'Ready' ? (
                      <Button variant="secondary" size="sm" onClick={() => setTab('website')}>
                        Configure
                      </Button>
                    ) : (
                      <Button variant="secondary" size="sm" onClick={() => setActiveAdapter(adapter)}>
                        <Settings2 className="w-3.5 h-3.5" />
                        Setup
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* A. Website Contact Form + Live Test */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#477BFF]" />
              <h2 className="text-sm font-semibold text-[#101C35]">A. Embeddable Website Contact Form</h2>
            </div>
            <p className="text-xs text-[#5B677E]">
              Embed this form on any website to capture enquiries directly into your QQUERY Unified Inbox and create leads automatically.
            </p>
            <div className="relative">
              <pre className="p-3 rounded-lg bg-[#101C35] text-[#EAF0FF] text-[11px] font-mono overflow-x-auto">
                {formSnippet}
              </pre>
              <button
                type="button"
                onClick={() => copyText('form', formSnippet)}
                className="absolute top-2 right-2 p-1.5 rounded bg-white/10 text-white hover:bg-white/20 cursor-pointer"
                aria-label="Copy form snippet"
              >
                {copiedKey === 'form' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>

            <form onSubmit={handleSubmitWebForm} className="pt-3 border-t border-[#EEF2F7] space-y-2.5">
              <div className="text-xs font-semibold text-[#101C35]">Test Form Submission → Unified Inbox</div>
              <div className="grid grid-cols-2 gap-2">
                <input required placeholder="Name" value={webForm.name} onChange={(e) => setWebForm({ ...webForm, name: e.target.value })} className="px-3 py-1.5 text-xs border border-[#E2E8F0] rounded-lg" />
                <input type="email" placeholder="Email" value={webForm.email} onChange={(e) => setWebForm({ ...webForm, email: e.target.value })} className="px-3 py-1.5 text-xs border border-[#E2E8F0] rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Phone" value={webForm.phone} onChange={(e) => setWebForm({ ...webForm, phone: e.target.value })} className="px-3 py-1.5 text-xs border border-[#E2E8F0] rounded-lg" />
                <input placeholder="Product / Service" value={webForm.product} onChange={(e) => setWebForm({ ...webForm, product: e.target.value })} className="px-3 py-1.5 text-xs border border-[#E2E8F0] rounded-lg" />
              </div>
              <textarea required rows={2} placeholder="Customer enquiry message..." value={webForm.message} onChange={(e) => setWebForm({ ...webForm, message: e.target.value })} className="w-full px-3 py-1.5 text-xs border border-[#E2E8F0] rounded-lg resize-none" />
              <Button type="submit" size="sm">
                <Send className="w-3.5 h-3.5" />
                Submit Test Form to Inbox
              </Button>
            </form>
          </section>

          {/* B. Website Live Chat Widget Customizer */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#477BFF]" />
              <h2 className="text-sm font-semibold text-[#101C35]">B. Embeddable Website Chat Widget</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-[#101C35] mb-1">Welcome message</label>
                <input value={widgetWelcome} onChange={(e) => setWidgetWelcome(e.target.value)} className="w-full px-3 py-1.5 border border-[#E2E8F0] rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-[#101C35] mb-1">Accent color</label>
                <div className="flex items-center gap-2">
                  <input type="color" value={widgetColor} onChange={(e) => setWidgetColor(e.target.value)} className="w-9 h-8 rounded border border-[#E2E8F0] cursor-pointer" />
                  <span className="font-mono text-[#5B677E]">{widgetColor}</span>
                </div>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#101C35]">
              <input type="checkbox" checked={widgetCaptureEmail} onChange={(e) => setWidgetCaptureEmail(e.target.checked)} />
              Capture email before starting live chat
            </label>

            {/* Live Widget Preview */}
            <div className="p-4 rounded-xl bg-[#F8FAFD] border border-[#EEF2F7] flex justify-end">
              <div className="w-72 rounded-xl overflow-hidden border border-[#E2E8F0] bg-white shadow-sm">
                <div className="px-4 py-3 text-white text-xs font-semibold" style={{ backgroundColor: widgetColor }}>
                  {workspace.businessName} · Chat Support
                </div>
                <div className="p-3 space-y-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#F5F8FF] text-[#101C35]">
                    {widgetWelcome}
                  </div>
                  {widgetCaptureEmail && (
                    <input readOnly placeholder="Your email address" className="w-full px-2.5 py-1.5 text-[11px] border border-[#E2E8F0] rounded bg-white" />
                  )}
                </div>
              </div>
            </div>

            <div className="relative">
              <pre className="p-3 rounded-lg bg-[#101C35] text-[#EAF0FF] text-[11px] font-mono overflow-x-auto">
                {chatSnippet}
              </pre>
              <button
                type="button"
                onClick={() => copyText('chat', chatSnippet)}
                className="absolute top-2 right-2 p-1.5 rounded bg-white/10 text-white hover:bg-white/20 cursor-pointer"
                aria-label="Copy chat widget snippet"
              >
                {copiedKey === 'chat' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </section>

          {/* C. Custom Webhooks & Live Logs */}
          <section className="lg:col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Webhook className="w-4 h-4 text-[#477BFF]" />
                <h2 className="text-sm font-semibold text-[#101C35]">C. Custom Inbound Webhook Endpoint & Logs</h2>
              </div>
              <Button size="sm" onClick={handleSendTestWebhook} disabled={testingWebhook}>
                {testingWebhook ? 'Sending...' : 'Send Test Webhook Event'}
              </Button>
            </div>
            <div className="flex items-center gap-2 p-3 rounded-lg bg-[#F8FAFD] border border-[#E2E8F0] text-xs">
              <span className="font-semibold text-[#101C35] shrink-0">POST</span>
              <code className="font-mono text-[#477BFF] truncate flex-1">{webhookUrl}</code>
              <button
                type="button"
                onClick={() => copyText('url', webhookUrl)}
                className="text-[#5B677E] hover:text-[#101C35] cursor-pointer"
              >
                {copiedKey === 'url' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="text-xs text-[#5B677E]">
              Authentication: Set <code className="font-mono text-[#101C35]">QQUERY_WEBHOOK_SECRET</code> in server environment variables and pass the HMAC-SHA256 digest in header <code className="font-mono text-[#101C35]">x-qquery-signature</code>.
            </div>
            <div className="border border-[#EEF2F7] rounded-lg overflow-hidden">
              <div className="px-4 py-2 bg-[#F8FAFD] border-b border-[#EEF2F7] text-xs font-semibold text-[#101C35]">
                Webhook Event & Error Logs ({webhookLogs.length})
              </div>
              {webhookLogs.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#5B677E]">
                  No webhook events received yet. Click "Send Test Webhook Event" to verify delivery.
                </div>
              ) : (
                <div className="divide-y divide-[#EEF2F7] text-xs">
                  {webhookLogs.map((l) => (
                    <div key={l.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className={l.status === 'accepted' ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                          {l.status.toUpperCase()}
                        </span>
                        <span className="mx-2 text-[#CBD5E1]">·</span>
                        <span className="text-[#101C35]">{l.summary}</span>
                        {l.error && <span className="ml-2 text-red-700">({l.error})</span>}
                      </div>
                      <span className="font-mono text-[11px] text-[#5B677E]">
                        {new Date(l.receivedAt).toLocaleTimeString()} · sig:{l.signatureVerified ? 'verified' : 'optional'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Adapter Setup Modal — honest about missing OAuth credentials */}
      <Modal
        open={Boolean(activeAdapter)}
        onClose={() => setActiveAdapter(null)}
        title={activeAdapter ? `Connect ${activeAdapter.name}` : 'Setup Integration'}
        subtitle={activeAdapter?.authType}
      >
        {activeAdapter && (
          <div className="space-y-4 text-xs text-[#5B677E]">
            <div className="p-3.5 rounded-lg bg-[#F5F8FF] border border-[#DCE6FF] text-[#101C35]">
              <div className="font-semibold">Status: {activeAdapter.status}</div>
              <p className="mt-1">{activeAdapter.docsNote}</p>
            </div>
            <p>
              QQUERY uses only official APIs, OAuth 2.0, and signed webhooks. Live credentials and platform app review tokens are not configured in this environment, so this adapter remains safely disconnected until verified credentials are provisioned in server environment secrets.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" size="sm" onClick={() => setActiveAdapter(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
