import {
  AdminActivityLogEntry,
  AdminRole,
  AdminSessionRecord,
  AdminTeamMember,
  PublicTeamMemberView,
} from './types';

export const ONLINE_TIMEOUT_MS = 35_000;

export type AdminPortalTab =
  | 'report'
  | 'dashboard'
  | 'products'
  | 'orders'
  | 'reviews'
  | 'marketing'
  | 'team'
  | 'settings';

export type AdminPermissionAction =
  | 'products:read'
  | 'products:write'
  | 'products:delete'
  | 'media:upload'
  | 'orders:read'
  | 'orders:update'
  | 'settings:read'
  | 'settings:write'
  | 'collections:write'
  | 'team:manage'
  | 'reviews:moderate'
  | 'subscribers:read'
  | 'marketing:manage'
  | 'campaigns:send'
  | 'analytics:read';

export const OWNER_TABS: readonly AdminPortalTab[] = [
  'report',
  'dashboard',
  'products',
  'orders',
  'reviews',
  'marketing',
  'team',
  'settings',
];

export const MANAGER_TABS: readonly AdminPortalTab[] = ['report', 'products', 'orders'];

const MANAGER_ALLOWED_ACTIONS = new Set<AdminPermissionAction>([
  'products:read',
  'products:write',
  'products:delete',
  'media:upload',
  'orders:read',
  'orders:update',
]);

export function getAllowedTabsForRole(role: AdminRole): AdminPortalTab[] {
  return role === 'owner' ? [...OWNER_TABS] : [...MANAGER_TABS];
}

export function canRoleAccessTab(role: AdminRole, tab: AdminPortalTab): boolean {
  if (role === 'owner') return true;
  return MANAGER_TABS.includes(tab);
}

export function canRolePerformAction(
  role: AdminRole,
  action: AdminPermissionAction
): boolean {
  if (role === 'owner') return true;
  return MANAGER_ALLOWED_ACTIONS.has(action);
}

export function normalizeAdminEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

export function isValidManagerInviteEmail(
  candidateEmail: string,
  ownerEmail: string
): { ok: true; email: string } | { ok: false; error: string } {
  const email = normalizeAdminEmail(candidateEmail);
  const normalizedOwner = normalizeAdminEmail(ownerEmail);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Enter a valid email address for the Manager invitation.' };
  }
  if (email.length > 140) {
    return { ok: false, error: 'Email address is too long.' };
  }
  if (email === normalizedOwner) {
    return {
      ok: false,
      error: 'The primary Owner email cannot be invited or downgraded to a Manager.',
    };
  }
  return { ok: true, email };
}

export interface ComputedMemberPresence {
  isOnline: boolean;
  presenceLabel: PublicTeamMemberView['presenceLabel'];
  activeSessionsCount: number;
  lastActiveAt?: string;
  activeSessionInfo?: PublicTeamMemberView['activeSessionInfo'];
}

export function computeMemberPresence(
  member: Pick<
    AdminTeamMember,
    'id' | 'status' | 'tokenVersion' | 'lastActiveAt'
  >,
  sessions: AdminSessionRecord[],
  nowMs: number = Date.now(),
  timeoutMs: number = ONLINE_TIMEOUT_MS
): ComputedMemberPresence {
  const memberSessions = sessions.filter((s) => s.memberId === member.id);

  // Latest observed activity timestamp across member record and sessions
  let latestMs = member.lastActiveAt ? Date.parse(member.lastActiveAt) : NaN;
  for (const s of memberSessions) {
    const sMs = Date.parse(s.lastActiveAt || s.createdAt);
    if (Number.isFinite(sMs) && (!Number.isFinite(latestMs) || sMs > latestMs)) {
      latestMs = sMs;
    }
  }
  const resolvedLastActiveAt = Number.isFinite(latestMs)
    ? new Date(latestMs).toISOString()
    : member.lastActiveAt;

  if (member.status === 'pending') {
    return {
      isOnline: false,
      presenceLabel: 'Invite Pending',
      activeSessionsCount: 0,
      ...(resolvedLastActiveAt ? { lastActiveAt: resolvedLastActiveAt } : {}),
    };
  }

  if (member.status === 'deactivated') {
    return {
      isOnline: false,
      presenceLabel: 'Deactivated',
      activeSessionsCount: 0,
      ...(resolvedLastActiveAt ? { lastActiveAt: resolvedLastActiveAt } : {}),
    };
  }

  if (member.status === 'removed') {
    return {
      isOnline: false,
      presenceLabel: 'Removed',
      activeSessionsCount: 0,
      ...(resolvedLastActiveAt ? { lastActiveAt: resolvedLastActiveAt } : {}),
    };
  }

  // Active manager: valid non-revoked, non-expired sessions matching current tokenVersion
  const validSessions = memberSessions
    .filter((s) => {
      if (s.revokedAt) return false;
      if (s.tokenVersion !== member.tokenVersion) return false;
      const expMs = Date.parse(s.expiresAt);
      return Number.isFinite(expMs) && expMs > nowMs;
    })
    .sort((a, b) => Date.parse(b.lastActiveAt) - Date.parse(a.lastActiveAt));

  // Online requires at least one valid, non-disconnected session with fresh heartbeat inside timeoutMs
  const liveSessions = validSessions.filter((s) => {
    if (s.disconnectedAt) return false;
    const hbMs = Date.parse(s.lastActiveAt);
    return Number.isFinite(hbMs) && nowMs - hbMs <= timeoutMs;
  });

  const freshestLive = liveSessions[0];
  const isOnline = Boolean(freshestLive);

  return {
    isOnline,
    presenceLabel: isOnline ? 'Online' : 'Offline',
    activeSessionsCount: validSessions.length,
    ...(resolvedLastActiveAt ? { lastActiveAt: resolvedLastActiveAt } : {}),
    ...(freshestLive
      ? {
          activeSessionInfo: {
            sessionId: freshestLive.id,
            lastActiveAt: freshestLive.lastActiveAt,
            createdAt: freshestLive.createdAt,
            ...(freshestLive.userAgent ? { userAgent: freshestLive.userAgent } : {}),
          },
        }
      : {}),
  };
}

export function buildPublicTeamMemberView(
  member: AdminTeamMember,
  sessions: AdminSessionRecord[],
  nowMs: number = Date.now(),
  timeoutMs: number = ONLINE_TIMEOUT_MS
): PublicTeamMemberView {
  const presence = computeMemberPresence(member, sessions, nowMs, timeoutMs);
  return {
    id: member.id,
    email: member.email,
    name: member.name,
    role: 'manager',
    status: member.status,
    invitedBy: member.invitedBy,
    invitedAt: member.invitedAt,
    ...(member.joinedAt ? { joinedAt: member.joinedAt } : {}),
    ...(presence.lastActiveAt ? { lastActiveAt: presence.lastActiveAt } : {}),
    ...(member.revokedAt ? { revokedAt: member.revokedAt } : {}),
    ...(member.revokedBy ? { revokedBy: member.revokedBy } : {}),
    isOnline: presence.isOnline,
    presenceLabel: presence.presenceLabel,
    activeSessionsCount: presence.activeSessionsCount,
    ...(presence.activeSessionInfo ? { activeSessionInfo: presence.activeSessionInfo } : {}),
    ...(member.status === 'pending' && member.inviteExpiresAt
      ? { inviteExpiresAt: member.inviteExpiresAt }
      : {}),
  };
}

export function buildPublicTeamMembers(
  members: AdminTeamMember[],
  sessions: AdminSessionRecord[],
  nowMs: number = Date.now(),
  timeoutMs: number = ONLINE_TIMEOUT_MS
): PublicTeamMemberView[] {
  return [...members]
    .sort((a, b) => Date.parse(b.invitedAt) - Date.parse(a.invitedAt))
    .map((m) => buildPublicTeamMemberView(m, sessions, nowMs, timeoutMs));
}

export function formatRelativeLastSeen(isoTimestamp?: string, nowMs: number = Date.now()): string {
  if (!isoTimestamp) return 'Never signed in';
  const ts = Date.parse(isoTimestamp);
  if (!Number.isFinite(ts)) return 'Unknown';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString('en-PK');
}

export function createActivityLogEntry(params: {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: AdminRole;
  action: string;
  targetType?: AdminActivityLogEntry['targetType'];
  targetId?: string;
  summary: string;
  createdAt?: string;
}): AdminActivityLogEntry {
  return {
    id: params.id,
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    action: params.action,
    ...(params.targetType ? { targetType: params.targetType } : {}),
    ...(params.targetId ? { targetId: params.targetId } : {}),
    summary: params.summary.slice(0, 280),
    createdAt: params.createdAt || new Date().toISOString(),
  };
}
