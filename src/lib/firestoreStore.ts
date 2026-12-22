import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  getDocs,
  query,
  where,
  limit,
  serverTimestamp,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  CustomerRecord,
  EnquiryRecord,
  FollowUpTask,
  LeadRecord,
  TeamMember,
  WorkspaceProfile,
} from '../types';

export interface UserAccountDoc {
  uid: string;
  fullName: string;
  email: string;
  activeWorkspaceId?: string;
  avatarUrl?: string;
  phone?: string;
}

export async function fetchUserProfile(uid: string): Promise<UserAccountDoc | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserAccountDoc;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function upsertUserProfile(profile: UserAccountDoc): Promise<void> {
  const path = `users/${profile.uid}`;
  try {
    const ref = doc(db, 'users', profile.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: profile.uid,
        fullName: profile.fullName.slice(0, 120),
        email: profile.email.slice(0, 160),
        ...(profile.activeWorkspaceId ? { activeWorkspaceId: profile.activeWorkspaceId } : {}),
        ...(profile.avatarUrl ? { avatarUrl: profile.avatarUrl.slice(0, 500) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        fullName: profile.fullName.slice(0, 120),
        ...(profile.activeWorkspaceId ? { activeWorkspaceId: profile.activeWorkspaceId } : {}),
        ...(profile.avatarUrl ? { avatarUrl: profile.avatarUrl.slice(0, 500) } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createWorkspaceInFirestore(
  uid: string,
  ownerName: string,
  ownerEmail: string,
  data: Omit<WorkspaceProfile, 'id' | 'ownerId' | 'onboardingCompleted'>
): Promise<string> {
  const workspaceId = `ws_${uid.slice(0, 16)}_${Date.now().toString(36)}`;
  const batch = writeBatch(db);
  const wsRef = doc(db, 'workspaces', workspaceId);
  const memberRef = doc(db, 'workspaces', workspaceId, 'members', uid);
  const userRef = doc(db, 'users', uid);

  batch.set(wsRef, {
    ownerId: uid,
    businessName: data.businessName.slice(0, 140),
    businessEmail: data.businessEmail.slice(0, 160),
    businessPhone: (data.businessPhone || '').slice(0, 40),
    industry: data.industry.slice(0, 80),
    country: data.country.slice(0, 80),
    website: (data.website || '').slice(0, 300),
    employeeCount: (data.employeeCount || '').slice(0, 40),
    mainChannels: data.mainChannels.slice(0, 20),
    monthlyEnquiryVolume: (data.monthlyEnquiryVolume || '').slice(0, 60),
    primarySalesChallenge: (data.primarySalesChallenge || '').slice(0, 300),
    currency: data.currency,
    intentKeywords: data.intentKeywords.slice(0, 50),
    onboardingCompleted: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(memberRef, {
    uid,
    fullName: ownerName.slice(0, 120),
    email: ownerEmail.slice(0, 160),
    role: 'owner',
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(
    userRef,
    {
      uid,
      fullName: ownerName.slice(0, 120),
      email: ownerEmail.slice(0, 160),
      activeWorkspaceId: workspaceId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  try {
    await batch.commit();
    return workspaceId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}`);
  }
}

export async function loadWorkspaceBundle(workspaceId: string) {
  try {
    const wsSnap = await getDoc(doc(db, 'workspaces', workspaceId));
    if (!wsSnap.exists()) return null;

    const [membersSnap, customersSnap, enquiriesSnap, leadsSnap, tasksSnap] = await Promise.all([
      getDocs(query(collection(db, 'workspaces', workspaceId, 'members'), limit(50))),
      getDocs(query(collection(db, 'workspaces', workspaceId, 'customers'), where('workspaceId', '==', workspaceId), limit(100))),
      getDocs(query(collection(db, 'workspaces', workspaceId, 'enquiries'), where('workspaceId', '==', workspaceId), limit(100))),
      getDocs(query(collection(db, 'workspaces', workspaceId, 'leads'), where('workspaceId', '==', workspaceId), limit(100))),
      getDocs(query(collection(db, 'workspaces', workspaceId, 'tasks'), where('workspaceId', '==', workspaceId), limit(100))),
    ]);

    return {
      workspace: { id: wsSnap.id, ...(wsSnap.data() as Record<string, unknown>) },
      members: membersSnap.docs.map((d) => d.data() as TeamMember),
      customers: customersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomerRecord, 'id'>) })),
      enquiries: enquiriesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EnquiryRecord, 'id'>), messages: [] })),
      leads: leadsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeadRecord, 'id'>) })),
      tasks: tasksSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FollowUpTask, 'id'>) })),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `workspaces/${workspaceId}`);
  }
}

export async function persistLeadDoc(workspaceId: string, uid: string, lead: LeadRecord) {
  const path = `workspaces/${workspaceId}/leads/${lead.id}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'leads', lead.id), {
      workspaceId,
      ...(lead.customerId ? { customerId: lead.customerId } : {}),
      customerName: lead.customerName.slice(0, 140),
      source: lead.source.slice(0, 60),
      summary: lead.summary.slice(0, 1000),
      stage: lead.stage.slice(0, 80),
      priority: lead.priority,
      estimatedValue: Math.max(0, Number(lead.estimatedValue) || 0),
      aiScore: Math.max(0, Math.min(100, Number(lead.aiScore) || 0)),
      aiTemperature: lead.aiTemperature,
      ...(lead.assignedRepId ? { assignedRepId: lead.assignedRepId } : {}),
      ...(lead.lostReason ? { lostReason: lead.lostReason.slice(0, 500) } : {}),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function persistCustomerDoc(workspaceId: string, uid: string, customer: CustomerRecord) {
  const path = `workspaces/${workspaceId}/customers/${customer.id}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'customers', customer.id), {
      workspaceId,
      fullName: customer.fullName.slice(0, 140),
      phone: (customer.phone || '').slice(0, 40),
      email: (customer.email || '').slice(0, 160),
      company: (customer.company || '').slice(0, 140),
      location: (customer.location || '').slice(0, 120),
      sourcePlatform: customer.sourcePlatform.slice(0, 60),
      leadStatus: customer.leadStatus.slice(0, 60),
      ...(customer.assignedRepId ? { assignedRepId: customer.assignedRepId } : {}),
      estimatedValue: Math.max(0, Number(customer.estimatedValue) || 0),
      tags: (customer.tags || []).slice(0, 20),
      consentOptIn: Boolean(customer.consentOptIn),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function persistEnquiryDoc(workspaceId: string, uid: string, enquiry: EnquiryRecord) {
  const path = `workspaces/${workspaceId}/enquiries/${enquiry.id}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'enquiries', enquiry.id), {
      workspaceId,
      ...(enquiry.customerId ? { customerId: enquiry.customerId } : {}),
      customerName: enquiry.customerName.slice(0, 140),
      platform: enquiry.platform.slice(0, 60),
      interactionType: enquiry.interactionType,
      content: enquiry.content.slice(0, 4000),
      priority: enquiry.priority,
      responseStatus: enquiry.responseStatus,
      isUnread: enquiry.isUnread,
      ...(enquiry.intentCategory ? { intentCategory: enquiry.intentCategory.slice(0, 80) } : {}),
      ...(enquiry.assignedRepId ? { assignedRepId: enquiry.assignedRepId } : {}),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function persistTaskDoc(workspaceId: string, uid: string, task: FollowUpTask) {
  const path = `workspaces/${workspaceId}/tasks/${task.id}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'tasks', task.id), {
      workspaceId,
      title: task.title.slice(0, 200),
      description: (task.description || '').slice(0, 1000),
      completed: Boolean(task.completed),
      dueDate: task.dueDate.slice(0, 64),
      ...(task.assignedRepId ? { assignedRepId: task.assignedRepId } : {}),
      ...(task.linkedLeadId ? { linkedLeadId: task.linkedLeadId } : {}),
      ...(task.linkedCustomerId ? { linkedCustomerId: task.linkedCustomerId } : {}),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteWorkspaceDoc(workspaceId: string, col: string, id: string) {
  const path = `workspaces/${workspaceId}/${col}/${id}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, col, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
