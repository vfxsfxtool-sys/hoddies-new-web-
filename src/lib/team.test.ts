import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPublicTeamMemberView,
  canRoleAccessTab,
  canRolePerformAction,
  computeMemberPresence,
  getAllowedTabsForRole,
  isValidManagerInviteEmail,
  ONLINE_TIMEOUT_MS,
} from './team';
import { AdminSessionRecord, AdminTeamMember } from './types';

const OWNER_EMAIL = 'vfxsfxtool@gmail.com';
const BASE_NOW_MS = Date.parse('2026-12-06T12:00:00.000Z');

function makeManager(overrides: Partial<AdminTeamMember> = {}): AdminTeamMember {
  return {
    id: 'mgr-1',
    email: 'tempmails47001@gmail.com',
    name: 'Store Manager',
    role: 'manager',
    status: 'active',
    salt: 'secret-salt',
    passwordHash: 'secret-hash',
    inviteTokenHash: 'secret-invite-hash',
    invitedBy: OWNER_EMAIL,
    invitedAt: '2026-12-06T10:00:00.000Z',
    joinedAt: '2026-12-06T10:15:00.000Z',
    lastActiveAt: '2026-12-06T11:59:45.000Z',
    tokenVersion: 1,
    ...overrides,
  };
}

function makeSession(overrides: Partial<AdminSessionRecord> = {}): AdminSessionRecord {
  return {
    id: 'sess-1',
    memberId: 'mgr-1',
    email: 'tempmails47001@gmail.com',
    role: 'manager',
    tokenVersion: 1,
    createdAt: '2026-12-06T11:30:00.000Z',
    lastActiveAt: '2026-12-06T11:59:50.000Z',
    expiresAt: '2026-12-06T23:30:00.000Z',
    ...overrides,
  };
}

test('RBAC permission matrix restricts Managers strictly to reports, product inventory, and order fulfillment', () => {
  assert.deepEqual(getAllowedTabsForRole('manager'), ['report', 'products', 'orders']);
  assert.equal(getAllowedTabsForRole('owner').includes('team'), true);
  assert.equal(getAllowedTabsForRole('owner').includes('settings'), true);

  assert.equal(canRoleAccessTab('manager', 'report'), true);
  assert.equal(canRoleAccessTab('manager', 'products'), true);
  assert.equal(canRoleAccessTab('manager', 'orders'), true);
  assert.equal(canRoleAccessTab('manager', 'dashboard'), false);
  assert.equal(canRoleAccessTab('manager', 'reviews'), false);
  assert.equal(canRoleAccessTab('manager', 'team'), false);
  assert.equal(canRoleAccessTab('manager', 'settings'), false);

  // Manager permitted actions
  assert.equal(canRolePerformAction('manager', 'products:read'), true);
  assert.equal(canRolePerformAction('manager', 'products:write'), true);
  assert.equal(canRolePerformAction('manager', 'products:delete'), true);
  assert.equal(canRolePerformAction('manager', 'media:upload'), true);
  assert.equal(canRolePerformAction('manager', 'orders:read'), true);
  assert.equal(canRolePerformAction('manager', 'orders:update'), true);

  // Manager forbidden actions
  assert.equal(canRolePerformAction('manager', 'settings:read'), false);
  assert.equal(canRolePerformAction('manager', 'settings:write'), false);
  assert.equal(canRolePerformAction('manager', 'collections:write'), false);
  assert.equal(canRolePerformAction('manager', 'team:manage'), false);
  assert.equal(canRolePerformAction('manager', 'reviews:moderate'), false);
  assert.equal(canRolePerformAction('manager', 'subscribers:read'), false);
  assert.equal(canRolePerformAction('manager', 'analytics:read'), false);

  // Owner full permissions
  assert.equal(canRolePerformAction('owner', 'orders:update'), true);
  assert.equal(canRolePerformAction('owner', 'team:manage'), true);
  assert.equal(canRolePerformAction('owner', 'settings:write'), true);
});

test('isValidManagerInviteEmail validates format and protects the Owner email', () => {
  const valid = isValidManagerInviteEmail('  tempmails47001@gmail.com ', OWNER_EMAIL);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.email, 'tempmails47001@gmail.com');
  }

  const sameAsOwner = isValidManagerInviteEmail('VFXSFXTOOL@gmail.com', OWNER_EMAIL);
  assert.equal(sameAsOwner.ok, false);

  const invalidEmail = isValidManagerInviteEmail('not-an-email', OWNER_EMAIL);
  assert.equal(invalidEmail.ok, false);
});

test('computeMemberPresence tracks genuine Online vs Offline states across heartbeat, disconnect, and revocation', () => {
  const manager = makeManager();
  const liveSession = makeSession();

  // Within ONLINE_TIMEOUT_MS -> Online
  const online = computeMemberPresence(manager, [liveSession], BASE_NOW_MS);
  assert.equal(online.isOnline, true);
  assert.equal(online.presenceLabel, 'Online');
  assert.equal(online.activeSessionsCount, 1);

  // Past ONLINE_TIMEOUT_MS -> Offline with preserved lastActiveAt
  const staleSession = makeSession({
    lastActiveAt: new Date(BASE_NOW_MS - ONLINE_TIMEOUT_MS - 5000).toISOString(),
  });
  const stale = computeMemberPresence(
    makeManager({ lastActiveAt: staleSession.lastActiveAt }),
    [staleSession],
    BASE_NOW_MS
  );
  assert.equal(stale.isOnline, false);
  assert.equal(stale.presenceLabel, 'Offline');
  assert.equal(stale.lastActiveAt, staleSession.lastActiveAt);

  // Disconnected via pagehide/tab close -> Offline immediately
  const disconnectedSession = makeSession({
    disconnectedAt: '2026-12-06T11:59:55.000Z',
  });
  const disconnected = computeMemberPresence(manager, [disconnectedSession], BASE_NOW_MS);
  assert.equal(disconnected.isOnline, false);
  assert.equal(disconnected.presenceLabel, 'Offline');

  // Revoked or tokenVersion bumped -> Offline with 0 active sessions
  const bumpedManager = makeManager({ tokenVersion: 2 });
  const revokedPresence = computeMemberPresence(bumpedManager, [liveSession], BASE_NOW_MS);
  assert.equal(revokedPresence.isOnline, false);
  assert.equal(revokedPresence.presenceLabel, 'Offline');
  assert.equal(revokedPresence.activeSessionsCount, 0);

  // Removed or Deactivated -> never Online
  const removed = computeMemberPresence(makeManager({ status: 'removed' }), [liveSession], BASE_NOW_MS);
  assert.equal(removed.isOnline, false);
  assert.equal(removed.presenceLabel, 'Removed');
});

test('buildPublicTeamMemberView strips all sensitive credential hashes', () => {
  const view = buildPublicTeamMemberView(makeManager(), [makeSession()], BASE_NOW_MS) as unknown as Record<
    string,
    unknown
  >;
  assert.equal(view.email, 'tempmails47001@gmail.com');
  assert.equal(view.isOnline, true);
  assert.equal('passwordHash' in view, false);
  assert.equal('salt' in view, false);
  assert.equal('inviteTokenHash' in view, false);
});
