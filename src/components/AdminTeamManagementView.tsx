import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  UserX,
} from 'lucide-react';
import { formatRelativeLastSeen } from '../lib/team';
import { AdminActivityLogEntry, PublicTeamMemberView } from '../lib/types';

interface AdminTeamManagementViewProps {
  adminToken: string;
  ownerEmail: string;
  onSessionExpired?: () => void;
}

const DEFAULT_INTENDED_MANAGER_EMAIL = 'tempmails47001@gmail.com';

export const AdminTeamManagementView: React.FC<AdminTeamManagementViewProps> = ({
  adminToken,
  ownerEmail,
  onSessionExpired,
}) => {
  const [members, setMembers] = useState<PublicTeamMemberView[]>([]);
  const [activityLogs, setActivityLogs] = useState<AdminActivityLogEntry[]>([]);
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [setupMode, setSetupMode] = useState<'direct' | 'invite'>('direct');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('Store Manager');
  const [directPassword, setDirectPassword] = useState('');
  const [showDirectPassword, setShowDirectPassword] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [lastDirectManager, setLastDirectManager] = useState<{
    email: string;
    loginUrl: string;
  } | null>(null);
  const [lastInviteResult, setLastInviteResult] = useState<{
    email: string;
    inviteUrl: string;
    deliveryMethod: string;
    supabaseEmailSent: boolean;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [resettingMemberId, setResettingMemberId] = useState<string | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());
  const [activityCategoryFilter, setActivityCategoryFilter] = useState<
    'all' | 'order' | 'product' | 'media' | 'team'
  >('all');

  const loadTeam = useCallback(
    async (silent = false) => {
      if (!adminToken) return;
      if (!silent) setLoading(true);
      try {
        const res = await fetch('/api/admin/team', {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (res.status === 401) {
          onSessionExpired?.();
          return;
        }
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || 'Failed to load team members.');
        }
        setMembers(Array.isArray(json.members) ? json.members : []);
        setActivityLogs(Array.isArray(json.activityLogs) ? json.activityLogs : []);
        setSupabaseConfigured(Boolean(json.supabaseConfigured));
        setNowTickMs(Date.now());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load team.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [adminToken, onSessionExpired]
  );

  useEffect(() => {
    void loadTeam(false);
  }, [loadTeam]);

  // Real-time SSE listener for genuine presence & activity updates + periodic fallback tick
  useEffect(() => {
    if (!adminToken) return;
    const controller = new AbortController();

    const startStream = async () => {
      try {
        const res = await fetch('/api/admin/team/stream', {
          headers: { Authorization: `Bearer ${adminToken}` },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) return;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!controller.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';
          for (const frame of frames) {
            if (frame.includes('event: presence') || frame.includes('event: store_update')) {
              void loadTeam(true);
            }
          }
        }
      } catch {
        // Ignore abort / reconnect errors
      }
    };

    void startStream();

    const pollTimer = window.setInterval(() => {
      setNowTickMs(Date.now());
      void loadTeam(true);
    }, 10_000);

    return () => {
      controller.abort();
      window.clearInterval(pollTimer);
    };
  }, [adminToken, loadTeam]);

  const handleDirectCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (directPassword.length < 8) {
      setError('Manager password must be at least 8 characters long.');
      return;
    }
    setInviting(true);
    try {
      const res = await fetch('/api/admin/team/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          name: inviteName.trim() || 'Store Manager',
          password: directPassword,
        }),
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not configure Manager account.');
      }
      const createdEmail = data.member?.email || inviteEmail.trim().toLowerCase();
      setLastDirectManager({
        email: createdEmail,
        loginUrl: `${window.location.origin}${data.loginPath || '/manager'}`,
      });
      setLastInviteResult(null);
      setInviteEmail('');
      setDirectPassword('');
      setNotice(
        `Manager account activated for ${createdEmail}. They can sign in directly at /manager.`
      );
      await loadTeam(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Manager setup failed.');
    } finally {
      setInviting(false);
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setInviting(true);
    try {
      const res = await fetch('/api/admin/team/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          name: inviteName.trim() || 'Store Manager',
        }),
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not create Manager invitation.');
      }
      const fullInviteUrl = `${window.location.origin}${data.invitePath}`;
      setLastInviteResult({
        email: data.member?.email || inviteEmail.trim().toLowerCase(),
        inviteUrl: fullInviteUrl,
        deliveryMethod: data.deliveryMethod,
        supabaseEmailSent: Boolean(data.supabaseEmailSent),
      });
      setLastDirectManager(null);
      setInviteEmail('');
      setNotice(
        data.supabaseEmailSent
          ? `Invitation email sent to ${data.member?.email}, plus one-time setup link generated.`
          : `One-time Manager invitation link generated for ${data.member?.email}.`
      );
      await loadTeam(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invitation failed.');
    } finally {
      setInviting(false);
    }
  };

  const handleResetMemberPassword = async (member: PublicTeamMemberView) => {
    setError(null);
    setNotice(null);
    if (resetPasswordInput.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    setBusyMemberId(member.id);
    try {
      const res = await fetch(`/api/admin/team/${encodeURIComponent(member.id)}/password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ password: resetPasswordInput }),
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update Manager password.');
      setResettingMemberId(null);
      setResetPasswordInput('');
      setNotice(`Updated password for ${member.email}. Manager can now sign in at /manager.`);
      await loadTeam(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleToggleStatus = async (
    member: PublicTeamMemberView,
    nextStatus: 'active' | 'deactivated'
  ) => {
    setError(null);
    setNotice(null);
    setBusyMemberId(member.id);
    try {
      const res = await fetch(`/api/admin/team/${encodeURIComponent(member.id)}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update Manager status.');
      setNotice(
        nextStatus === 'deactivated'
          ? `${member.email} deactivated and all active sessions revoked immediately.`
          : `${member.email} reactivated.`
      );
      await loadTeam(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleRevokeSessions = async (member: PublicTeamMemberView) => {
    setError(null);
    setNotice(null);
    setBusyMemberId(member.id);
    try {
      const res = await fetch(`/api/admin/team/${encodeURIComponent(member.id)}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to revoke sessions.');
      setNotice(`Forced logout completed for ${member.email}.`);
      await loadTeam(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke sessions.');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleRemoveAccess = async (member: PublicTeamMemberView) => {
    setError(null);
    setNotice(null);
    setBusyMemberId(member.id);
    try {
      const res = await fetch(`/api/admin/team/${encodeURIComponent(member.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to remove Manager access.');
      setNotice(
        `Removed access and kicked ${member.email}. All store products and orders remain preserved.`
      );
      await loadTeam(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove Manager access.');
    } finally {
      setBusyMemberId(null);
    }
  };

  const copyText = async (value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard blocked in some contexts; link remains selectable in input
    }
  };

  return (
    <div className="space-y-8" data-testid="admin-team-management-view">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#FFFFFF]">
            Owner &amp; Manager Team Access
          </h1>
          <p className="text-[13px] text-[#8E8E87] mt-1">
            Invite restricted Store Managers, monitor genuine live Online/Offline presence, audit activity, or revoke access immediately.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadTeam(false)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-medium rounded-full bg-[#161614] text-[#F5F5F2] border border-[#2B2B28] hover:border-[#FF7300] self-start sm:self-auto transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Presence</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-[#3B1816] border border-[#991B1B]/60 text-[12px] text-[#FCA5A5]"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-[#0E3323] border border-[#065F46] text-[12px] text-[#6EE7B7]">
          {notice}
        </div>
      )}

      {/* Primary Owner Card (Protected) */}
      <div className="bg-[#141413] rounded-2xl border border-[#4D3016] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-[#FF7300] text-[#0D0D0C] inline-flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-display text-base font-bold text-[#FFFFFF]">Store Owner</p>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-[#271B10] text-[#FF9D4D] border border-[#FF7300]/40">
                OWNER · FULL PRIVILEGE
              </span>
            </div>
            <p className="text-[13px] font-mono text-[#D4D4CE] mt-0.5">{ownerEmail}</p>
            <p className="text-[11px] text-[#8E8E87] mt-1">
              Highest-privilege account. Cannot be removed, deactivated, or modified by any Manager.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono bg-[#0E3323] text-[#6EE7B7] border border-[#065F46] self-start sm:self-center">
          <span className="w-2 h-2 rounded-full bg-[#34D399]" />
          Protected Owner
        </span>
      </div>

      {/* Invite Manager Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={setupMode === 'direct' ? handleDirectCreate : handleSendInvite}
          className="lg:col-span-5 bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-4 self-start"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                {setupMode === 'direct' ? 'Set Up Store Manager' : 'Invite Store Manager'}
              </h2>
              <p className="text-[12px] text-[#8E8E87]">
                {setupMode === 'direct'
                  ? 'Create an active Manager account immediately for /manager sign-in.'
                  : 'Manager sets their own password via one-time invitation link.'}
              </p>
            </div>
            <UserPlus className="w-4 h-4 text-[#FF7300]" />
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#1A1A18] border border-[#262624]">
            <button
              type="button"
              onClick={() => {
                setSetupMode('direct');
                setError(null);
              }}
              className={`py-1.5 px-3 rounded-lg text-[12px] font-semibold transition-colors ${
                setupMode === 'direct'
                  ? 'bg-[#FF7300] text-[#0D0D0C]'
                  : 'text-[#A1A19A] hover:text-[#FFFFFF]'
              }`}
            >
              Direct Password
            </button>
            <button
              type="button"
              onClick={() => {
                setSetupMode('invite');
                setError(null);
              }}
              className={`py-1.5 px-3 rounded-lg text-[12px] font-semibold transition-colors ${
                setupMode === 'invite'
                  ? 'bg-[#FF7300] text-[#0D0D0C]'
                  : 'text-[#A1A19A] hover:text-[#FFFFFF]'
              }`}
            >
              Invite Link
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="invite-manager-email" className="block text-[12px] font-medium text-[#D4D4CE]">
                Manager Email
              </label>
              <button
                type="button"
                onClick={() => setInviteEmail(DEFAULT_INTENDED_MANAGER_EMAIL)}
                className="text-[10px] font-mono text-[#FF9D4D] hover:text-[#FFFFFF] underline underline-offset-2"
              >
                Use {DEFAULT_INTENDED_MANAGER_EMAIL}
              </button>
            </div>
            <input
              id="invite-manager-email"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="manager@example.com"
              className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] placeholder:text-[#6E6E68] focus:outline-none focus:border-[#FF7300]"
            />
          </div>

          <div>
            <label htmlFor="invite-manager-name" className="block text-[12px] font-medium text-[#D4D4CE] mb-1.5">
              Display Name
            </label>
            <input
              id="invite-manager-name"
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Store Manager"
              className="w-full px-3.5 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] placeholder:text-[#6E6E68] focus:outline-none focus:border-[#FF7300]"
            />
          </div>

          {setupMode === 'direct' && (
            <div>
              <label htmlFor="direct-manager-password" className="block text-[12px] font-medium text-[#D4D4CE] mb-1.5">
                Manager Password (min 8 chars)
              </label>
              <div className="relative">
                <input
                  id="direct-manager-password"
                  type={showDirectPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={directPassword}
                  onChange={(e) => setDirectPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Enter password for /manager login"
                  className="w-full pl-3.5 pr-10 py-2.5 text-[13px] bg-[#1C1C1A] border border-[#2D2D2A] rounded-xl text-[#FFFFFF] placeholder:text-[#6E6E68] focus:outline-none focus:border-[#FF7300]"
                />
                <button
                  type="button"
                  onClick={() => setShowDirectPassword((prev) => !prev)}
                  aria-label={showDirectPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center rounded-lg text-[#A1A19A] hover:text-[#FFFFFF]"
                >
                  {showDirectPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          )}

          <div className="rounded-xl bg-[#1A1A18] border border-[#262624] p-3 space-y-1.5 text-[11px] text-[#A1A19A]">
            <p className="font-semibold text-[#FFFFFF]">Manager Permissions:</p>
            <p className="text-[#6EE7B7]">Allowed: Sales Reports, Products &amp; Inventory CRUD, media uploads, and Order Fulfillment (status updates).</p>
            <p className="text-[#FCA5A5]">Blocked: Customer Analytics Dashboard, Settings, Hero Collections, Discounts/Promos, Reviews moderation, Team Management.</p>
          </div>

          <button
            type="submit"
            disabled={inviting || !inviteEmail.trim() || (setupMode === 'direct' && directPassword.length < 8)}
            className="w-full py-2.5 px-5 rounded-full bg-[#FF7300] text-[#0D0D0C] text-[13px] font-bold hover:bg-[#FF851F] disabled:opacity-50 transition-colors"
          >
            {inviting
              ? setupMode === 'direct'
                ? 'Creating Manager...'
                : 'Sending Invitation...'
              : setupMode === 'direct'
                ? 'Create Active Manager'
                : 'Send Manager Invitation'}
          </button>

          <p className="text-[11px] text-[#8E8E87]">
            {setupMode === 'direct'
              ? 'Activates the Manager immediately with zero email delays. Manager logs in at /manager.'
              : supabaseConfigured
                ? 'Generates a secure 72-hour one-time invite link synced with Supabase.'
                : 'Generates a secure one-time invite link valid for 72 hours.'}
          </p>

          {lastDirectManager && (
            <div
              data-testid="manager-direct-ready-box"
              className="rounded-xl bg-[#1A1A18] border border-[#4D3016] p-3.5 space-y-2"
            >
              <div className="flex items-center gap-2 text-[11px] font-semibold text-[#6EE7B7]">
                <Check className="w-3.5 h-3.5" />
                <span>Active Manager Ready: {lastDirectManager.email}</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  aria-label="Manager portal login URL"
                  value={lastDirectManager.loginUrl}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                  className="flex-1 px-2.5 py-1.5 text-[11px] font-mono bg-[#111110] border border-[#2D2D2A] rounded-lg text-[#F5F5F2]"
                />
                <button
                  type="button"
                  onClick={() => void copyText(lastDirectManager.loginUrl)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-[#271B10] text-[#FF9D4D] border border-[#4D3016] hover:bg-[#332314]"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          )}

          {lastInviteResult && (
            <div
              data-testid="manager-invite-link-box"
              className="rounded-xl bg-[#1A1A18] border border-[#4D3016] p-3.5 space-y-2"
            >
              <div className="flex items-center gap-2 text-[11px] font-semibold text-[#FF9D4D]">
                <Mail className="w-3.5 h-3.5" />
                <span>Invite Ready for {lastInviteResult.email}</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  aria-label="Manager invitation URL"
                  value={lastInviteResult.inviteUrl}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                  className="flex-1 px-2.5 py-1.5 text-[11px] font-mono bg-[#111110] border border-[#2D2D2A] rounded-lg text-[#F5F5F2]"
                />
                <button
                  type="button"
                  onClick={() => void copyText(lastInviteResult.inviteUrl)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-[#271B10] text-[#FF9D4D] border border-[#4D3016] hover:bg-[#332314]"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Managers List & Presence */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                  Manager Accounts &amp; Live Presence
                </h2>
                <p className="text-[12px] text-[#8E8E87]">
                  Real-time heartbeat tracking. Inactive tabs mark Offline automatically within 35s.
                </p>
              </div>
              <span className="font-mono text-[11px] text-[#A1A19A] whitespace-nowrap shrink-0">
                {members.filter((m) => m.isOnline).length} Online / {members.length} Total
              </span>
            </div>

            {members.length === 0 ? (
              <div className="rounded-xl bg-[#1A1A18] border border-[#262624] p-8 text-center space-y-2">
                <UserPlus className="w-6 h-6 text-[#8E8E87] mx-auto" />
                <p className="text-[14px] font-semibold text-[#FFFFFF]">
                  No Manager accounts invited yet
                </p>
                <p className="text-[12px] text-[#8E8E87]">
                  Use the invitation form to invite a Store Manager (e.g. {DEFAULT_INTENDED_MANAGER_EMAIL}).
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {members.map((member) => {
                  const busy = busyMemberId === member.id;
                  const canReactivate = member.status === 'deactivated' || member.status === 'removed';
                  return (
                    <article
                      key={member.id}
                      data-testid={`team-member-card-${member.email}`}
                      className="rounded-xl bg-[#1A1A18] border border-[#262624] p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-display text-[15px] font-bold text-[#FFFFFF] truncate">
                              {member.name}
                            </p>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-[#1C1C1A] text-[#D4D4CE] border border-[#2D2D2A]">
                              Manager
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase border ${
                                member.status === 'active'
                                  ? 'bg-[#0E3323] text-[#6EE7B7] border-[#065F46]'
                                  : member.status === 'pending'
                                    ? 'bg-[#33240C] text-[#FCD34D] border-[#92400E]/60'
                                    : 'bg-[#3B1816] text-[#FCA5A5] border-[#991B1B]/60'
                              }`}
                            >
                              {member.status}
                            </span>
                          </div>
                          <p className="text-[12px] font-mono text-[#A1A19A] truncate">
                            {member.email}
                          </p>
                        </div>

                        {/* Genuine Online / Offline Presence Indicator */}
                        <div className="text-left sm:text-right shrink-0 space-y-0.5">
                          <span
                            data-testid={`presence-badge-${member.email}`}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold border ${
                              member.isOnline
                                ? 'bg-[#0E3323] text-[#6EE7B7] border-[#065F46]'
                                : 'bg-[#141413] text-[#A1A19A] border-[#2B2B28]'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                member.isOnline ? 'bg-[#34D399] animate-pulse' : 'bg-[#6E6E68]'
                              }`}
                            />
                            {member.isOnline ? 'Online' : member.presenceLabel === 'Offline' ? 'Offline' : member.presenceLabel}
                          </span>
                          <p className="text-[11px] text-[#8E8E87] font-mono">
                            {member.isOnline
                              ? `Active session (${member.activeSessionsCount})`
                              : `Last seen: ${formatRelativeLastSeen(member.lastActiveAt, nowTickMs)}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#242422] text-[11px] text-[#8E8E87]">
                        <span className="font-mono">
                          Invited {new Date(member.invitedAt).toLocaleDateString('en-PK')}
                          {member.joinedAt
                            ? ` · Joined ${new Date(member.joinedAt).toLocaleDateString('en-PK')}`
                            : ''}
                          {member.lastActiveAt
                            ? ` · ${new Date(member.lastActiveAt).toLocaleTimeString('en-PK')}`
                            : ''}
                        </span>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setResettingMemberId((prev) => (prev === member.id ? null : member.id));
                              setResetPasswordInput('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#141413] text-[#D4D4CE] border border-[#2D2D2A] hover:border-[#FF7300] disabled:opacity-50"
                          >
                            <Lock className="w-3 h-3" />
                            <span>Set Password</span>
                          </button>

                          {member.status === 'active' && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleRevokeSessions(member)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#141413] text-[#D4D4CE] border border-[#2D2D2A] hover:border-[#FF7300] disabled:opacity-50"
                              >
                                <KeyRound className="w-3 h-3" />
                                <span>Revoke Sessions</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleToggleStatus(member, 'deactivated')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#33240C]/80 text-[#FCD34D] border border-[#92400E]/60 hover:bg-[#33240C] disabled:opacity-50"
                              >
                                <UserMinus className="w-3 h-3" />
                                <span>Deactivate</span>
                              </button>
                            </>
                          )}

                          {canReactivate && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleToggleStatus(member, 'active')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0E3323] text-[#6EE7B7] border border-[#065F46] hover:bg-[#144731] disabled:opacity-50"
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>Reactivate</span>
                            </button>
                          )}

                          {member.status !== 'removed' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRemoveAccess(member)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#3B1816]/80 text-[#FCA5A5] border border-[#991B1B]/60 hover:bg-[#3B1816] disabled:opacity-50"
                            >
                              <UserX className="w-3 h-3" />
                              <span>Remove Access</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {resettingMemberId === member.id && (
                        <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 border-t border-[#242422]">
                          <input
                            type="password"
                            minLength={8}
                            value={resetPasswordInput}
                            onChange={(e) => setResetPasswordInput(e.target.value)}
                            placeholder="New password (min 8 chars)"
                            className="flex-1 px-3 py-1.5 text-[12px] bg-[#141413] border border-[#2D2D2A] rounded-lg text-[#FFFFFF] placeholder:text-[#6E6E68] focus:outline-none focus:border-[#FF7300]"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busy || resetPasswordInput.length < 8}
                              onClick={() => void handleResetMemberPassword(member)}
                              className="px-3 py-1.5 rounded-lg bg-[#FF7300] text-[#0D0D0C] text-[11px] font-bold hover:bg-[#FF851F] disabled:opacity-50"
                            >
                              Save Password
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResettingMemberId(null);
                                setResetPasswordInput('');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#141413] text-[#A1A19A] border border-[#2D2D2A] text-[11px]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Manager Activity Logs */}
          {(() => {
            const filteredLogs = activityLogs.filter((log) => {
              if (activityCategoryFilter === 'all') return true;
              if (activityCategoryFilter === 'team') {
                return (
                  log.targetType === 'team' ||
                  log.targetType === 'session' ||
                  !log.targetType
                );
              }
              return log.targetType === activityCategoryFilter;
            });
            return (
              <div
                data-testid="team-activity-logs"
                className="bg-[#141413] rounded-2xl border border-[#262624] p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#FF7300]" />
                    <h2 className="font-display text-lg font-bold text-[#FFFFFF]">
                      Manager &amp; Access Activity Logs
                    </h2>
                    <span className="font-mono text-[11px] text-[#8E8E87]">
                      ({filteredLogs.length})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'order', label: 'Orders' },
                        { id: 'product', label: 'Products' },
                        { id: 'media', label: 'Media' },
                        { id: 'team', label: 'Team & Auth' },
                      ] as const
                    ).map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setActivityCategoryFilter(chip.id)}
                        className={`px-3 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                          activityCategoryFilter === chip.id
                            ? 'bg-[#FF7300] text-[#0D0D0C] border-[#FF7300] font-bold'
                            : 'bg-[#1A1A18] text-[#A1A19A] border-[#2D2D2A] hover:text-[#FFFFFF]'
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredLogs.length === 0 ? (
                  <p className="text-[12px] text-[#8E8E87] py-4">
                    No activity events match this filter yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {filteredLogs.slice(0, 40).map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#1A1A18] border border-[#242422] text-[12px]"
                      >
                        <div className="min-w-0">
                          <p className="text-[#FFFFFF] font-medium truncate">{log.summary}</p>
                          <p className="text-[11px] font-mono text-[#8E8E87]">
                            {log.actorRole.toUpperCase()} · {log.actorEmail} · {log.action}
                          </p>
                        </div>
                        <span className="font-mono text-[11px] text-[#8E8E87] shrink-0">
                          {new Date(log.createdAt).toLocaleString('en-PK')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2 text-[11px] text-[#8E8E87] pt-1">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#FF9D4D]" />
                  <span>
                    Removing or deactivating a Manager revokes active sessions immediately while keeping all products and orders intact.
                  </span>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
