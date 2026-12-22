import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  LayoutDashboard,
  Inbox,
  Target,
  Users,
  Kanban,
  CheckSquare,
  Zap,
  BarChart3,
  Plug,
  UserCog,
  Settings,
  Bell,
  Menu,
  X,
  LogIn,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { auth, testConnection } from './lib/firebase';
import {
  createWorkspaceInFirestore,
  fetchUserProfile,
  persistCustomerDoc,
  persistEnquiryDoc,
  persistLeadDoc,
  persistTaskDoc,
  deleteWorkspaceDoc,
  upsertUserProfile,
} from './lib/firestoreStore';
import {
  createDemoWorkspaceState,
  createEmptyWorkspaceState,
} from './data/demoData';
import type {
  AppView,
  AutomationRule,
  CustomerRecord,
  EnquiryRecord,
  FollowUpTask,
  LeadRecord,
  MemberRole,
  PipelineStage,
  WorkspaceProfile,
  WorkspaceState,
} from './types';
import {
  Avatar,
  Button,
  ErrorBoundary,
  QqueryLogo,
  ToastBanner,
} from './components/ui/Primitives';
import { AuthModal, OnboardingWizard } from './components/auth/AuthOnboarding';
import { OverviewView } from './components/views/OverviewView';
import { UnifiedInboxView } from './components/views/UnifiedInboxView';
import { CustomersView } from './components/views/CustomersView';
import { LeadsView } from './components/views/LeadsView';
import { PipelineView } from './components/views/PipelineView';
import {
  AutomationsView,
  FollowUpsView,
} from './components/views/TasksAutomationsView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { IntegrationsView } from './components/views/IntegrationsView';
import { SettingsView, TeamView } from './components/views/TeamSettingsView';
import { formatRelativeTime } from './lib/format';

const DEMO_STORAGE_KEY = 'qquery_demo_state_v1';

function loadInitialDemoState(): WorkspaceState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceState;
      if (parsed?.workspace?.id) return parsed;
    }
  } catch {
    // Fallback to fresh demo seed
  }
  return createDemoWorkspaceState();
}

const NAV_ITEMS: { id: AppView; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'inbox', label: 'Unified Inbox', icon: Inbox },
  { id: 'leads', label: 'Leads', icon: Target },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'pipeline', label: 'Pipeline', icon: Kanban },
  { id: 'followups', label: 'Follow-ups', icon: CheckSquare },
  { id: 'automations', label: 'Automations', icon: Zap },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'integrations', label: 'Integrations', icon: Plug },
  { id: 'team', label: 'Team', icon: UserCog },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [state, setState] = useState<WorkspaceState>(loadInitialDemoState);
  const [view, setView] = useState<AppView>('overview');
  const [selectedEnquiryId, setSelectedEnquiryId] = useState<string | null>('enq_1');
  const [focusedCustomerId, setFocusedCustomerId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [toast, setToast] = useState<{
    id: string;
    message: string;
    tone: 'success' | 'error' | 'info';
  } | null>(null);

  const pushToast = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'info') => {
      const id = String(Date.now());
      setToast({ id, message, tone });
      window.setTimeout(() => {
        setToast((cur) => (cur?.id === id ? null : cur));
      }, 3600);
    },
    []
  );

  // Persist guest preview changes strictly to localStorage (never polluting Firestore)
  useEffect(() => {
    if (state.workspace.isDemo) {
      try {
        localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [state]);

  // Startup Firestore connection check & auth listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user && user.emailVerified) {
        try {
          const existing = await fetchUserProfile(user.uid);
          if (!existing) {
            await upsertUserProfile({
              uid: user.uid,
              fullName: user.displayName || user.email?.split('@')[0] || 'QQUERY User',
              email: user.email || '',
              avatarUrl: user.photoURL || undefined,
            });
          }
          if (!existing?.activeWorkspaceId) {
            setShowOnboarding(true);
          }
        } catch {
          // Stay in preview gracefully if profile read encounters rule setup state
        }
      }
    });
    return unsub;
  }, []);

  const appendAudit = (prev: WorkspaceState, action: string, target: string) => [
    {
      id: `aud_${Date.now()}`,
      actor: authUser?.displayName || prev.members[0]?.fullName || 'Workspace User',
      action,
      target,
      createdAt: new Date().toISOString(),
    },
    ...prev.auditLogs.slice(0, 49),
  ];

  const unreadInboxCount = useMemo(
    () =>
      state.enquiries.filter(
        (e) => e.isUnread && e.responseStatus !== 'archived' && e.responseStatus !== 'dismissed'
      ).length,
    [state.enquiries]
  );
  const unreadNotifCount = useMemo(
    () => state.notifications.filter((n) => !n.read).length,
    [state.notifications]
  );
  const overdueTaskCount = useMemo(
    () =>
      state.tasks.filter(
        (t) => !t.completed && new Date(t.dueDate).getTime() < Date.now()
      ).length,
    [state.tasks]
  );

  // Handlers
  const handleCompleteOnboarding = async (
    profileData: Omit<WorkspaceProfile, 'id' | 'ownerId' | 'onboardingCompleted'>
  ) => {
    const uid = authUser?.uid || `local_${Date.now()}`;
    const ownerName = authUser?.displayName || authUser?.email?.split('@')[0] || 'Business Owner';
    const ownerEmail = authUser?.email || profileData.businessEmail;

    let workspaceId = `ws_${Date.now().toString(36)}`;
    if (authUser && authUser.emailVerified) {
      try {
        workspaceId = await createWorkspaceInFirestore(uid, ownerName, ownerEmail, profileData);
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Created workspace locally (verify email for cloud sync).', 'info');
      }
    }

    const newProfile: WorkspaceProfile = {
      ...profileData,
      id: workspaceId,
      ownerId: uid,
      onboardingCompleted: true,
      isDemo: false,
    };
    const ownerMember = {
      uid,
      fullName: ownerName,
      email: ownerEmail,
      role: 'owner' as MemberRole,
      status: 'active' as const,
      avatarUrl: authUser?.photoURL || undefined,
    };
    setState(createEmptyWorkspaceState(newProfile, ownerMember));
    setShowOnboarding(false);
    setView('overview');
    pushToast(`Welcome to ${profileData.businessName}! Your isolated workspace is ready.`, 'success');
  };

  const handleResetDemo = () => {
    const fresh = createDemoWorkspaceState();
    setState(fresh);
    setSelectedEnquiryId('enq_1');
    pushToast('Demo preview dataset restored.', 'success');
  };

  const handleClearDemo = () => {
    setState((prev) =>
      createEmptyWorkspaceState(
        { ...prev.workspace, isDemo: true },
        prev.members[0]
      )
    );
    setSelectedEnquiryId(null);
    pushToast('Demo records cleared. You can restore them anytime in Settings.', 'info');
  };

  const handleReplyEnquiry = (enquiryId: string, body: string) => {
    const now = new Date().toISOString();
    const senderName = authUser?.displayName || state.members[0]?.fullName || 'Sales Team';
    setState((prev) => ({
      ...prev,
      enquiries: prev.enquiries.map((e) =>
        e.id === enquiryId
          ? {
              ...e,
              isUnread: false,
              responseStatus: 'replied',
              messages: [
                ...e.messages,
                {
                  id: `msg_${Date.now()}`,
                  senderType: 'agent',
                  senderName,
                  body,
                  timestamp: now,
                  channelNote: e.isDemo ? 'Simulated reply (Demo Mode)' : `Replied via ${e.platform}`,
                },
              ],
            }
          : e
      ),
      auditLogs: appendAudit(prev, 'Replied to enquiry', enquiryId),
    }));
    pushToast(state.workspace.isDemo ? 'Reply added to demo thread.' : 'Reply recorded.', 'success');
  };

  const handleUpdateEnquiry = (enquiryId: string, patch: Partial<EnquiryRecord>) => {
    setState((prev) => ({
      ...prev,
      enquiries: prev.enquiries.map((e) => (e.id === enquiryId ? { ...e, ...patch } : e)),
    }));
  };

  const handleConvertToLead = (enquiry: EnquiryRecord, estimatedValue = 150000) => {
    const now = new Date().toISOString();
    const leadId = `lead_${Date.now()}`;
    const newLead: LeadRecord = {
      id: leadId,
      customerId: enquiry.customerId,
      enquiryId: enquiry.id,
      customerName: enquiry.customerName,
      source: enquiry.platform,
      summary: enquiry.content.slice(0, 140),
      stage: 'new',
      stageEnteredAt: now,
      priority: enquiry.priority,
      estimatedValue,
      assignedRepId: enquiry.assignedRepId || state.members[0]?.uid,
      lastInteractionDate: enquiry.receivedAt,
      aiScore: enquiry.intentLevel === 'high' ? 80 : 58,
      aiTemperature: enquiry.intentLevel === 'high' ? 'hot' : 'warm',
      aiScoreReason: enquiry.aiReasoning || `Converted from ${enquiry.platform} ${enquiry.interactionType}.`,
      createdAt: now,
      isDemo: Boolean(state.workspace.isDemo),
    };

    setState((prev) => ({
      ...prev,
      leads: [newLead, ...prev.leads],
      enquiries: prev.enquiries.map((e) =>
        e.id === enquiry.id ? { ...e, leadId, leadStatus: 'New' } : e
      ),
      notifications: [
        {
          id: `ntf_${Date.now()}`,
          type: 'lead_assigned',
          title: `Lead created: ${enquiry.customerName}`,
          description: `Captured from ${enquiry.platform} ${enquiry.interactionType}.`,
          createdAt: now,
          read: false,
          targetView: 'leads',
        },
        ...prev.notifications,
      ],
      auditLogs: appendAudit(prev, 'Converted enquiry to lead', enquiry.customerName),
    }));

    if (!state.workspace.isDemo && authUser?.emailVerified) {
      persistLeadDoc(state.workspace.id, authUser.uid, newLead).catch(() => {});
    }
    pushToast(`Created lead for ${enquiry.customerName}.`, 'success');
  };

  const handleLinkCustomer = (enquiryId: string, customerId: string) => {
    const cust = state.customers.find((c) => c.id === customerId);
    setState((prev) => ({
      ...prev,
      enquiries: prev.enquiries.map((e) => (e.id === enquiryId ? { ...e, customerId } : e)),
      customers: prev.customers.map((c) =>
        c.id === customerId
          ? { ...c, totalInteractions: c.totalInteractions + 1, lastInteractionDate: new Date().toISOString() }
          : c
      ),
      auditLogs: appendAudit(prev, 'Confirmed customer identity link', cust?.fullName || customerId),
    }));
    pushToast(`Enquiry linked to ${cust?.fullName || 'customer'}.`, 'success');
  };

  const handleAddEnquiry = (
    payload: Omit<EnquiryRecord, 'id' | 'receivedAt' | 'messages'>
  ) => {
    const now = new Date().toISOString();
    const id = `enq_${Date.now()}`;
    const newEnq: EnquiryRecord = {
      ...payload,
      id,
      receivedAt: now,
      messages: [
        {
          id: `msg_${Date.now()}`,
          senderType: 'customer',
          senderName: payload.customerHandle || payload.customerName,
          body: payload.content,
          timestamp: now,
          channelNote: `${payload.platform} ${payload.interactionType}`,
        },
      ],
    };
    setState((prev) => ({
      ...prev,
      enquiries: [newEnq, ...prev.enquiries],
      notifications: [
        {
          id: `ntf_${Date.now()}`,
          type: newEnq.intentLevel === 'high' ? 'high_intent_comment' : 'new_enquiry',
          title: `New ${newEnq.platform} enquiry`,
          description: `${newEnq.customerName}: ${newEnq.content.slice(0, 70)}`,
          createdAt: now,
          read: false,
          targetView: 'inbox',
          targetId: id,
        },
        ...prev.notifications,
      ],
      auditLogs: appendAudit(prev, 'Captured inbound enquiry', newEnq.customerName),
    }));
    setSelectedEnquiryId(id);
    if (!state.workspace.isDemo && authUser?.emailVerified) {
      persistEnquiryDoc(state.workspace.id, authUser.uid, newEnq).catch(() => {});
    }
    pushToast('New enquiry captured in Unified Inbox.', 'success');
  };

  const handleAddCustomer = (
    c: Omit<CustomerRecord, 'id' | 'firstInteractionDate' | 'lastInteractionDate' | 'totalInteractions' | 'notes' | 'purchaseHistory'>
  ) => {
    const now = new Date().toISOString();
    const record: CustomerRecord = {
      ...c,
      id: `cust_${Date.now()}`,
      firstInteractionDate: now,
      lastInteractionDate: now,
      totalInteractions: 0,
      notes: [],
      purchaseHistory: [],
    };
    setState((prev) => ({
      ...prev,
      customers: [record, ...prev.customers],
      auditLogs: appendAudit(prev, 'Added customer profile', record.fullName),
    }));
    if (!state.workspace.isDemo && authUser?.emailVerified) {
      persistCustomerDoc(state.workspace.id, authUser.uid, record).catch(() => {});
    }
    pushToast(`Customer ${record.fullName} added.`, 'success');
  };

  const handleMergeCustomers = (primaryId: string, duplicateId: string) => {
    setState((prev) => {
      const primary = prev.customers.find((c) => c.id === primaryId);
      const dup = prev.customers.find((c) => c.id === duplicateId);
      if (!primary || !dup) return prev;
      const merged: CustomerRecord = {
        ...primary,
        phone: primary.phone || dup.phone,
        email: primary.email || dup.email,
        location: primary.location || dup.location,
        totalInteractions: primary.totalInteractions + dup.totalInteractions,
        estimatedValue: primary.estimatedValue + dup.estimatedValue,
        tags: Array.from(new Set([...primary.tags, ...dup.tags])),
        notes: [...primary.notes, ...dup.notes],
        purchaseHistory: [...primary.purchaseHistory, ...dup.purchaseHistory],
      };
      return {
        ...prev,
        customers: prev.customers
          .filter((c) => c.id !== duplicateId)
          .map((c) => (c.id === primaryId ? merged : c)),
        enquiries: prev.enquiries.map((e) =>
          e.customerId === duplicateId ? { ...e, customerId: primaryId } : e
        ),
        leads: prev.leads.map((l) =>
          l.customerId === duplicateId ? { ...l, customerId: primaryId } : l
        ),
        auditLogs: appendAudit(prev, 'Merged duplicate customers', `${dup.fullName} → ${primary.fullName}`),
      };
    });
    pushToast('Duplicate profiles merged cleanly into primary record.', 'success');
  };

  const handleMoveLead = (leadId: string, nextStage: string, lostReason?: string) => {
    const now = new Date().toISOString();
    const lead = state.leads.find((l) => l.id === leadId);
    setState((prev) => ({
      ...prev,
      leads: prev.leads.map((l) =>
        l.id === leadId
          ? { ...l, stage: nextStage, stageEnteredAt: now, ...(lostReason ? { lostReason } : {}) }
          : l
      ),
      auditLogs: appendAudit(prev, `Moved lead to ${nextStage}`, lead?.customerName || leadId),
    }));
    pushToast(
      `Moved ${lead?.customerName || 'lead'} to ${
        state.workspace.pipelineStages.find((s) => s.id === nextStage)?.name || nextStage
      }.`,
      nextStage === 'won' ? 'success' : 'info'
    );
  };

  const handleAddLead = (
    payload: Omit<LeadRecord, 'id' | 'createdAt' | 'stageEnteredAt' | 'lastInteractionDate'>
  ) => {
    const now = new Date().toISOString();
    const newLead: LeadRecord = {
      ...payload,
      id: `lead_${Date.now()}`,
      createdAt: now,
      stageEnteredAt: now,
      lastInteractionDate: now,
    };
    setState((prev) => ({
      ...prev,
      leads: [newLead, ...prev.leads],
      auditLogs: appendAudit(prev, 'Created lead', newLead.customerName),
    }));
    if (!state.workspace.isDemo && authUser?.emailVerified) {
      persistLeadDoc(state.workspace.id, authUser.uid, newLead).catch(() => {});
    }
    pushToast(`Lead created for ${newLead.customerName}.`, 'success');
  };

  const handleAddTask = (payload: Omit<FollowUpTask, 'id' | 'completed'>) => {
    const task: FollowUpTask = {
      ...payload,
      id: `task_${Date.now()}`,
      completed: false,
    };
    setState((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }));
    if (!state.workspace.isDemo && authUser?.emailVerified) {
      persistTaskDoc(state.workspace.id, authUser.uid, task).catch(() => {});
    }
    pushToast('Follow-up task scheduled.', 'success');
  };

  const handleToggleTask = (id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)),
    }));
  };

  if (showOnboarding) {
    return (
      <ErrorBoundary>
        <OnboardingWizard
          defaultEmail={authUser?.email || undefined}
          onComplete={handleCompleteOnboarding}
          onCancel={() => setShowOnboarding(false)}
        />
      </ErrorBoundary>
    );
  }

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === view)?.label || 'Overview';

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex bg-[#F8FAFD] text-[#101C35]">
        {/* Mobile Sidebar Backdrop */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-40 bg-[#101C35]/40 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Fixed 248px Desktop Sidebar */}
        <aside
          className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-[248px] shrink-0 bg-white border-r border-[#E2E8F0] flex flex-col transition-transform duration-200 ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
        >
          <div className="h-14 px-5 flex items-center justify-between border-b border-[#EEF2F7]">
            <QqueryLogo />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1 text-[#5B677E]"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto q-scroll px-3 py-3 space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              const badge =
                item.id === 'inbox' && unreadInboxCount > 0
                  ? unreadInboxCount
                  : item.id === 'followups' && overdueTaskCount > 0
                  ? overdueTaskCount
                  : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#EAF0FF] text-[#101C35]'
                      : 'text-[#5B677E] hover:bg-[#F8FAFD] hover:text-[#101C35]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#477BFF]' : ''}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {badge > 0 && (
                    <span
                      className={`text-[11px] font-mono tabular-nums font-semibold ${
                        item.id === 'followups' ? 'text-red-700' : 'text-[#477BFF]'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-[#EEF2F7] space-y-2">
            <div className="px-2 py-1.5">
              <div className="text-xs font-semibold text-[#101C35] truncate">
                {state.workspace.businessName}
              </div>
              <div className="text-[11px] text-[#5B677E] truncate">
                {state.workspace.isDemo ? 'DEMO DATA · Preview' : state.workspace.planName}
              </div>
            </div>
            {authUser ? (
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={async () => {
                  await signOut(auth);
                  pushToast('Signed out cleanly.', 'info');
                }}
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </Button>
            ) : (
              <Button size="sm" className="w-full" onClick={() => setShowAuth(true)}>
                <LogIn className="w-3.5 h-3.5" />
                Sign in / Create Account
              </Button>
            )}
          </div>
        </aside>

        {/* Main Workspace Area */}
        <div className="flex-1 flex flex-col min-w-0 min-h-screen">
          {/* Top Bar */}
          <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#E2E8F0] px-4 lg:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 rounded-lg text-[#5B677E] hover:bg-[#F5F8FF]"
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="text-[#5B677E] hidden sm:inline truncate">QQUERY</span>
                <span className="text-[#CBD5E1] hidden sm:inline">/</span>
                <span className="font-semibold text-[#101C35] truncate">{activeNavLabel}</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {/* Notification Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowNotifs((v) => !v)}
                  className="relative p-2 rounded-lg text-[#5B677E] hover:text-[#101C35] hover:bg-[#F5F8FF] cursor-pointer"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 text-[10px] font-mono font-bold text-[#477BFF]">
                      {unreadNotifCount}
                    </span>
                  )}
                </button>
                {showNotifs && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-[#E2E8F0] bg-white shadow-xl z-40 overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#EEF2F7] flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#101C35]">Notifications</span>
                      <button
                        type="button"
                        onClick={() => {
                          setState((prev) => ({
                            ...prev,
                            notifications: prev.notifications.map((n) => ({ ...n, read: true })),
                          }));
                        }}
                        className="text-[11px] text-[#477BFF] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto q-scroll divide-y divide-[#EEF2F7]">
                      {state.notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-[#5B677E]">No notifications yet.</div>
                      ) : (
                        state.notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setState((prev) => ({
                                ...prev,
                                notifications: prev.notifications.map((x) =>
                                  x.id === n.id ? { ...x, read: true } : x
                                ),
                              }));
                              if (n.targetView) setView(n.targetView);
                              if (n.targetView === 'inbox' && n.targetId) setSelectedEnquiryId(n.targetId);
                              setShowNotifs(false);
                            }}
                            className={`w-full text-left px-4 py-3 text-xs hover:bg-[#F8FAFD] cursor-pointer ${
                              !n.read ? 'bg-[#F5F8FF]' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#101C35] truncate">{n.title}</span>
                              <span className="font-mono text-[10px] text-[#5B677E] shrink-0">
                                {formatRelativeTime(n.createdAt)}
                              </span>
                            </div>
                            <p className="text-[#5B677E] mt-0.5 line-clamp-2">{n.description}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => (authUser ? setView('settings') : setShowAuth(true))}
                className="flex items-center gap-2 rounded-lg pl-1 pr-2 py-1 hover:bg-[#F5F8FF] transition-colors cursor-pointer"
              >
                <Avatar
                  name={authUser?.displayName || state.members[0]?.fullName || 'Guest'}
                  src={authUser?.photoURL || state.members[0]?.avatarUrl}
                  size="sm"
                />
                <span className="hidden md:inline text-xs font-medium text-[#101C35] whitespace-nowrap">
                  {authReady && authUser ? authUser.displayName || authUser.email : 'Guest Preview'}
                </span>
              </button>
            </div>
          </header>

          {/* Honest DEMO DATA Preview Ribbon */}
          {state.workspace.isDemo && (
            <div className="px-4 lg:px-6 py-2 bg-[#EAF0FF] border-b border-[#C7D7FF] flex flex-wrap items-center justify-between gap-2 text-xs text-[#101C35]">
              <span>
                <strong>DEMO DATA</strong> · You are exploring a sample multi-channel workspace (NGN). Real business records stay strictly isolated once you sign in.
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="inline-flex items-center gap-1 font-medium text-[#101C35] hover:text-[#477BFF] cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3 h-3" />
                  Reset Demo
                </button>
                <button
                  type="button"
                  onClick={() => setShowAuth(true)}
                  className="font-semibold text-[#477BFF] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Sign In / Create Workspace
                </button>
              </div>
            </div>
          )}

          {/* Active View Canvas */}
          <main className="flex-1 p-4 lg:p-6">
            {view === 'overview' && (
              <OverviewView
                state={state}
                onNavigate={setView}
                onOpenInboxItem={(id) => {
                  setSelectedEnquiryId(id);
                  setView('inbox');
                }}
                onCompleteTask={handleToggleTask}
                onToast={pushToast}
              />
            )}

            {view === 'inbox' && (
              <UnifiedInboxView
                state={state}
                selectedId={selectedEnquiryId}
                onSelect={setSelectedEnquiryId}
                onReply={handleReplyEnquiry}
                onUpdateEnquiry={handleUpdateEnquiry}
                onConvertToLead={handleConvertToLead}
                onLinkCustomer={handleLinkCustomer}
                onAddEnquiry={handleAddEnquiry}
                onUpdateKeywords={(kw) => {
                  setState((prev) => ({
                    ...prev,
                    workspace: { ...prev.workspace, intentKeywords: kw },
                    auditLogs: appendAudit(prev, 'Updated buying-intent keywords', `${kw.length} phrases`),
                  }));
                  pushToast('Buying-intent keywords saved.', 'success');
                }}
                onOpenCustomer={(cid) => {
                  setFocusedCustomerId(cid);
                  setView('customers');
                }}
                onToast={pushToast}
              />
            )}

            {view === 'leads' && (
              <LeadsView
                state={state}
                onAddLead={handleAddLead}
                onUpdateLead={(id, patch) => {
                  setState((prev) => ({
                    ...prev,
                    leads: prev.leads.map((l) => (l.id === id ? { ...l, ...patch } : l)),
                  }));
                }}
                onToast={pushToast}
              />
            )}

            {view === 'customers' && (
              <CustomersView
                state={state}
                focusedCustomerId={focusedCustomerId}
                onClearFocus={() => setFocusedCustomerId(null)}
                onAddCustomer={handleAddCustomer}
                onUpdateCustomer={(id, patch) => {
                  setState((prev) => ({
                    ...prev,
                    customers: prev.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
                  }));
                  pushToast('Customer profile updated.', 'success');
                }}
                onDeleteCustomer={(id) => {
                  setState((prev) => ({
                    ...prev,
                    customers: prev.customers.filter((c) => c.id !== id),
                    auditLogs: appendAudit(prev, 'Deleted customer record', id),
                  }));
                  if (!state.workspace.isDemo && authUser?.emailVerified) {
                    deleteWorkspaceDoc(state.workspace.id, 'customers', id).catch(() => {});
                  }
                  pushToast('Customer deleted.', 'info');
                }}
                onMergeCustomers={handleMergeCustomers}
                onAddNote={(customerId, text) => {
                  setState((prev) => ({
                    ...prev,
                    customers: prev.customers.map((c) =>
                      c.id === customerId
                        ? {
                            ...c,
                            notes: [
                              {
                                id: `n_${Date.now()}`,
                                text,
                                author: authUser?.displayName || prev.members[0]?.fullName || 'Agent',
                                createdAt: new Date().toISOString(),
                              },
                              ...c.notes,
                            ],
                          }
                        : c
                    ),
                  }));
                  pushToast('Note saved.', 'success');
                }}
                onToast={pushToast}
              />
            )}

            {view === 'pipeline' && (
              <PipelineView
                state={state}
                onMoveLead={handleMoveLead}
                onAddStage={(stage: PipelineStage) => {
                  setState((prev) => ({
                    ...prev,
                    workspace: {
                      ...prev.workspace,
                      pipelineStages: [...prev.workspace.pipelineStages, stage],
                    },
                  }));
                  pushToast(`Added stage "${stage.name}".`, 'success');
                }}
              />
            )}

            {view === 'followups' && (
              <FollowUpsView
                state={state}
                onAddTask={handleAddTask}
                onToggleTask={handleToggleTask}
                onDeleteTask={(id) => {
                  setState((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== id) }));
                  pushToast('Task removed.', 'info');
                }}
              />
            )}

            {view === 'automations' && (
              <AutomationsView
                state={state}
                onToggleRule={(id, field) => {
                  setState((prev) => ({
                    ...prev,
                    automations: prev.automations.map((a) =>
                      a.id === id ? { ...a, [field]: !a[field] } : a
                    ),
                  }));
                }}
                onAddRule={(rule: Omit<AutomationRule, 'id' | 'executionsCount'>) => {
                  setState((prev) => ({
                    ...prev,
                    automations: [
                      { ...rule, id: `auto_${Date.now()}`, executionsCount: 0 },
                      ...prev.automations,
                    ],
                  }));
                  pushToast(`Automation "${rule.name}" created.`, 'success');
                }}
                onDeleteRule={(id) => {
                  setState((prev) => ({
                    ...prev,
                    automations: prev.automations.filter((a) => a.id !== id),
                  }));
                  pushToast('Automation rule deleted.', 'info');
                }}
              />
            )}

            {view === 'analytics' && (
              <AnalyticsView state={state} onToast={pushToast} />
            )}

            {view === 'integrations' && (
              <IntegrationsView
                state={state}
                onAddEnquiry={(enq) => {
                  handleAddEnquiry(enq);
                  setView('inbox');
                }}
                onToast={pushToast}
              />
            )}

            {view === 'team' && (
              <TeamView
                state={state}
                onInviteMember={(fullName, email, role) => {
                  setState((prev) => ({
                    ...prev,
                    members: [
                      ...prev.members,
                      { uid: `inv_${Date.now()}`, fullName, email, role, status: 'invited' },
                    ],
                    auditLogs: appendAudit(prev, 'Invited team member', `${fullName} (${role})`),
                  }));
                  pushToast(`Invitation queued for ${email}.`, 'success');
                }}
                onUpdateRole={(uid, role) => {
                  setState((prev) => ({
                    ...prev,
                    members: prev.members.map((m) => (m.uid === uid ? { ...m, role } : m)),
                    auditLogs: appendAudit(prev, 'Updated member role', `${uid} → ${role}`),
                  }));
                  pushToast('Role permissions updated.', 'success');
                }}
                onRemoveMember={(uid) => {
                  setState((prev) => ({
                    ...prev,
                    members: prev.members.filter((m) => m.uid !== uid),
                  }));
                  pushToast('Member removed from workspace.', 'info');
                }}
              />
            )}

            {view === 'settings' && (
              <SettingsView
                state={state}
                onUpdateWorkspace={(patch) =>
                  setState((prev) => ({ ...prev, workspace: { ...prev.workspace, ...patch } }))
                }
                onResetDemo={handleResetDemo}
                onClearDemo={handleClearDemo}
                onToast={pushToast}
              />
            )}
          </main>
        </div>

        <AuthModal
          open={showAuth}
          onClose={() => setShowAuth(false)}
          onAuthenticated={() => {
            pushToast('Signed in successfully!', 'success');
          }}
        />
        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      </div>
    </ErrorBoundary>
  );
}
