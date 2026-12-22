export type CurrencyCode = 'NGN' | 'USD' | 'GBP' | 'EUR';

export type MemberRole = 'owner' | 'admin' | 'sales_manager' | 'sales_rep';

export type InteractionType =
  | 'dm'
  | 'comment'
  | 'email'
  | 'website_form'
  | 'website_chat'
  | 'whatsapp'
  | 'question'
  | 'mention';

export type PlatformSource =
  | 'Instagram'
  | 'WhatsApp'
  | 'Facebook'
  | 'Website'
  | 'Email'
  | 'LinkedIn'
  | 'TikTok'
  | 'X'
  | 'YouTube'
  | 'Telegram'
  | 'Custom Webhook';

export type CommentIntentCategory =
  | 'Purchase Intent'
  | 'Price Enquiry'
  | 'Product Enquiry'
  | 'Service Enquiry'
  | 'Delivery Enquiry'
  | 'Booking Enquiry'
  | 'Complaint'
  | 'General Comment'
  | 'Spam'
  | 'Uncertain';

export type PriorityLevel = 'high' | 'medium' | 'low';

export type ResponseStatus =
  | 'unanswered'
  | 'replied'
  | 'pending_followup'
  | 'archived'
  | 'dismissed';

export type AiTemperature = 'hot' | 'warm' | 'cold';

export type AppView =
  | 'overview'
  | 'inbox'
  | 'leads'
  | 'customers'
  | 'pipeline'
  | 'followups'
  | 'automations'
  | 'analytics'
  | 'integrations'
  | 'team'
  | 'settings';

export interface WorkspaceProfile {
  id: string;
  ownerId: string;
  businessName: string;
  businessEmail: string;
  businessPhone: string;
  industry: string;
  country: string;
  website?: string;
  employeeCount: string;
  mainChannels: string[];
  monthlyEnquiryVolume: string;
  primarySalesChallenge: string;
  currency: CurrencyCode;
  intentKeywords: string[];
  pipelineStages: PipelineStage[];
  onboardingCompleted: boolean;
  isDemo?: boolean;
  aiAutoDraft: boolean;
  aiScoreRecommendations: boolean;
  defaultFollowUpHours: number;
  notificationPrefs: Record<string, boolean>;
  planName: string;
}

export interface PipelineStage {
  id: string;
  name: string;
  color: string;
  isWon?: boolean;
  isLost?: boolean;
}

export interface TeamMember {
  uid: string;
  fullName: string;
  email: string;
  role: MemberRole;
  status: 'active' | 'invited';
  avatarUrl?: string;
  title?: string;
  responseRate?: number;
  avgResponseMins?: number;
}

export interface MessageItem {
  id: string;
  senderType: 'customer' | 'agent' | 'system';
  senderName: string;
  body: string;
  timestamp: string;
  channelNote?: string;
}

export interface SocialPostContext {
  postTitle: string;
  postCaption: string;
  postUrl: string;
  commentUrl: string;
  commentId: string;
  thumbnailUrl?: string;
  commenterHandle?: string;
  publishedAt: string;
}

export interface EnquiryRecord {
  id: string;
  customerId?: string;
  customerName: string;
  customerHandle?: string;
  customerAvatar?: string;
  customerEmail?: string;
  customerPhone?: string;
  platform: PlatformSource;
  interactionType: InteractionType;
  subject?: string;
  content: string;
  receivedAt: string;
  postContext?: SocialPostContext;
  assignedRepId?: string;
  leadId?: string;
  leadStatus?: string;
  priority: PriorityLevel;
  responseStatus: ResponseStatus;
  isUnread: boolean;
  supportsDirectReply: boolean;
  originalPlatformUrl?: string;
  intentCategory?: CommentIntentCategory;
  intentLevel?: 'high' | 'medium' | 'low' | 'none';
  matchedKeywords?: string[];
  aiSuggestedReply?: string;
  aiReasoning?: string;
  recommendPrivateMove?: boolean;
  messages: MessageItem[];
  isDemo?: boolean;
}

export interface CustomerRecord {
  id: string;
  fullName: string;
  phone?: string;
  email?: string;
  company?: string;
  location?: string;
  sourcePlatform: PlatformSource;
  verifiedHandles?: Record<string, string>;
  firstInteractionDate: string;
  lastInteractionDate: string;
  totalInteractions: number;
  leadStatus: string;
  assignedRepId?: string;
  estimatedValue: number;
  tags: string[];
  notes: { id: string; text: string; author: string; createdAt: string }[];
  purchaseHistory: { id: string; item: string; amount: number; date: string }[];
  avatarUrl?: string;
  consentOptIn: boolean;
  isDemo?: boolean;
}

export interface LeadRecord {
  id: string;
  customerId?: string;
  enquiryId?: string;
  customerName: string;
  source: PlatformSource;
  summary: string;
  stage: string;
  stageEnteredAt: string;
  priority: PriorityLevel;
  estimatedValue: number;
  assignedRepId?: string;
  nextFollowUpDate?: string;
  lastInteractionDate: string;
  aiScore: number;
  aiTemperature: AiTemperature;
  aiScoreReason: string;
  scoreOverridden?: boolean;
  lostReason?: string;
  createdAt: string;
  isDemo?: boolean;
}

export interface FollowUpTask {
  id: string;
  title: string;
  description?: string;
  dueDate: string;
  completed: boolean;
  assignedRepId?: string;
  linkedLeadId?: string;
  linkedCustomerId?: string;
  linkedCustomerName?: string;
  origin?: string;
  priority: PriorityLevel;
  isDemo?: boolean;
}

export interface AutomationRule {
  id: string;
  name: string;
  trigger: string;
  condition: string;
  action: string;
  delay: string;
  frequency: string;
  channel: string;
  requiresApproval: boolean;
  active: boolean;
  executionsCount: number;
  isDemo?: boolean;
}

export interface NotificationItem {
  id: string;
  type:
    | 'new_enquiry'
    | 'high_intent_comment'
    | 'unanswered'
    | 'followup_due'
    | 'overdue'
    | 'lead_assigned'
    | 'lead_converted'
    | 'email_enquiry'
    | 'integration_disconnected';
  title: string;
  description: string;
  createdAt: string;
  read: boolean;
  targetView?: AppView;
  targetId?: string;
}

export interface AuditLogItem {
  id: string;
  actor: string;
  action: string;
  target: string;
  createdAt: string;
}

export interface IntegrationAdapter {
  id: string;
  name: string;
  category:
    | 'Social Media'
    | 'Messaging'
    | 'Email'
    | 'Website & E-Commerce'
    | 'Business Tools';
  status: 'Not Connected' | 'Setup Required' | 'Approval Required' | 'Ready';
  authType: string;
  supportsDirectReply: boolean;
  supportsCommentTracking: boolean;
  docsNote: string;
  lastSyncAt?: string;
  configured?: boolean;
}

export interface AiFollowUpAnalysis {
  summary: string;
  customerNeeds: string[];
  buyingIntent: string;
  objections: string[];
  nextAction: string;
  suggestedMessage: string;
  recommendedTiming: string;
  goingCold: boolean;
}

export interface AiSalesInsightsResult {
  headline: string;
  insights: {
    title: string;
    observation: string;
    recommendedAction: string;
    priority: 'high' | 'medium' | 'low';
  }[];
  generatedAt: string;
}

export interface WorkspaceState {
  workspace: WorkspaceProfile;
  members: TeamMember[];
  enquiries: EnquiryRecord[];
  customers: CustomerRecord[];
  leads: LeadRecord[];
  tasks: FollowUpTask[];
  automations: AutomationRule[];
  notifications: NotificationItem[];
  auditLogs: AuditLogItem[];
  demoDataCleared?: boolean;
}
