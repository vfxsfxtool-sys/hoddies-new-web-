import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Gift, Percent, Sparkles, Tag, Truck } from 'lucide-react';
import { DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import {
  evaluateCartRewards,
  formatMilestoneUnlockedMessage,
  formatPKR,
  formatRewardShortLabel,
  getThresholdDiscountOptions,
} from '../lib/commerce';
import { CartRewardMilestone, StoreSettings } from '../lib/types';

interface CartRewardsProgressProps {
  subtotalPkr: number;
  settings?: StoreSettings;
  previewMode?: boolean;
}

// Tracks last subtotal across drawer open/close mounts so newly unlocked tiers still celebrate on mount
let lastObservedStorefrontSubtotal: number | null = null;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return reduced;
}

function AnimatedPkrAmount({
  value,
  reducedMotion,
  className = '',
}: {
  value: number;
  reducedMotion: boolean;
  className?: string;
}) {
  const [displayValue, setDisplayValue] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') {
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startVal = currentRef.current;
    const endVal = value;
    if (startVal === endVal) return;

    let rafId = 0;
    const duration = 300;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + (endVal - startVal) * eased);
      currentRef.current = next;
      setDisplayValue(next);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        currentRef.current = endVal;
        setDisplayValue(endVal);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [value, reducedMotion]);

  return <span className={`font-mono tabular-nums ${className}`}>{formatPKR(displayValue)}</span>;
}

function formatCompactTarget(amount: number): string {
  if (amount >= 1000 && amount % 1000 === 0) {
    return `PKR ${amount / 1000}k`;
  }
  return `PKR ${amount.toLocaleString('en-PK')}`;
}

function getRewardTypeLabel(rewardType: CartRewardMilestone['rewardType']): string {
  switch (rewardType) {
    case 'free_shipping':
      return 'Shipping';
    case 'percentage_discount':
      return '% Discount';
    case 'fixed_discount':
      return 'PKR Discount';
  }
}

export const CartRewardsProgress: React.FC<CartRewardsProgressProps> = ({
  subtotalPkr,
  settings = DEFAULT_STORE_SETTINGS,
  previewMode = false,
}) => {
  const reducedMotion = usePrefersReducedMotion();
  const [barEntered, setBarEntered] = useState(reducedMotion);

  const rewards = useMemo(
    () =>
      evaluateCartRewards(subtotalPkr, {
        freeShippingThresholdPkr: settings.freeShippingThresholdPkr,
        standardShippingPkr: settings.standardShippingPkr,
        thresholdOptions: getThresholdDiscountOptions(settings),
      }),
    [subtotalPkr, settings]
  );

  useEffect(() => {
    if (reducedMotion) {
      setBarEntered(true);
      return;
    }
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setBarEntered(true);
      });
    });
    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [reducedMotion]);

  const unlockedKey = useMemo(
    () => rewards.unlockedMilestones.map((m) => m.id).join('|'),
    [rewards.unlockedMilestones]
  );

  const prevUnlockedIdsRef = useRef<Set<string> | null>(null);
  const [celebratingMilestoneId, setCelebratingMilestoneId] = useState<string | null>(null);
  const [celebrationMsg, setCelebrationMsg] = useState<string | null>(null);

  useEffect(() => {
    const currentIds = new Set(rewards.unlockedMilestones.map((m) => m.id));
    if (prevUnlockedIdsRef.current === null) {
      if (!previewMode && lastObservedStorefrontSubtotal !== null && subtotalPkr > lastObservedStorefrontSubtotal) {
        const crossed = rewards.unlockedMilestones.filter(
          (m) => lastObservedStorefrontSubtotal! < m.targetSubtotalPkr
        );
        if (crossed.length > 0) {
          const topCrossed = crossed[crossed.length - 1];
          prevUnlockedIdsRef.current = currentIds;
          lastObservedStorefrontSubtotal = subtotalPkr;
          setCelebratingMilestoneId(topCrossed.id);
          setCelebrationMsg(formatMilestoneUnlockedMessage(topCrossed));
          const timer = window.setTimeout(() => {
            setCelebratingMilestoneId(null);
            setCelebrationMsg(null);
          }, 2800);
          return () => window.clearTimeout(timer);
        }
      }
      prevUnlockedIdsRef.current = currentIds;
      if (!previewMode) lastObservedStorefrontSubtotal = subtotalPkr;
      return;
    }

    const newlyUnlocked = rewards.unlockedMilestones.filter(
      (m) => !prevUnlockedIdsRef.current!.has(m.id)
    );
    prevUnlockedIdsRef.current = currentIds;
    if (!previewMode) lastObservedStorefrontSubtotal = subtotalPkr;

    if (newlyUnlocked.length > 0) {
      const topNewlyUnlocked = newlyUnlocked[newlyUnlocked.length - 1];
      setCelebratingMilestoneId(topNewlyUnlocked.id);
      setCelebrationMsg(formatMilestoneUnlockedMessage(topNewlyUnlocked));
      const timer = window.setTimeout(() => {
        setCelebratingMilestoneId(null);
        setCelebrationMsg(null);
      }, 2800);
      return () => window.clearTimeout(timer);
    } else if (currentIds.size === 0) {
      setCelebratingMilestoneId(null);
      setCelebrationMsg(null);
    }
  }, [unlockedKey, rewards.unlockedMilestones, subtotalPkr, previewMode]);

  const rotatingMessages = useMemo(() => {
    if (!rewards.rewardsEnabled || rewards.enabledMilestones.length === 0) return [];
    const list: string[] = [];
    const topUnlocked =
      rewards.unlockedMilestones[rewards.unlockedMilestones.length - 1] || null;
    const headlineUnlockText =
      !rewards.nextMilestone && topUnlocked
        ? formatMilestoneUnlockedMessage(topUnlocked)
        : null;

    if (topUnlocked && rewards.nextMilestone) {
      list.push(formatMilestoneUnlockedMessage(topUnlocked));
    }

    if (rewards.nextMilestone) {
      const nextReward = formatRewardShortLabel(rewards.nextMilestone);
      list.push(
        `Spend ${formatPKR(rewards.nextRemainingPkr)} more to unlock ${nextReward} (at ${formatPKR(
          rewards.nextMilestone.targetSubtotalPkr
        )})`
      );
    } else if (rewards.unlockedMilestones.length > 0) {
      list.push('All active cart rewards are unlocked and applied automatically.');
    }

    if (rewards.freeShippingUnlocked && rewards.discountPkr > 0) {
      list.push(
        `Free shipping + ${rewards.discountTitle} (${formatPKR(rewards.discountPkr)} saved) active together.`
      );
    } else if (rewards.enabledMilestones.length > 1) {
      list.push('Rewards update automatically as you adjust your bag.');
    }

    return Array.from(new Set(list)).filter((msg) => msg !== headlineUnlockText);
  }, [rewards]);

  const [msgIndex, setMsgIndex] = useState(0);
  const allowRotate =
    settings.cartRewardsRotatingMessagesEnabled !== false &&
    !reducedMotion &&
    !celebrationMsg &&
    rotatingMessages.length > 1;

  useEffect(() => {
    setMsgIndex(0);
  }, [unlockedKey, rewards.nextMilestone?.id, rotatingMessages.length]);

  useEffect(() => {
    if (!allowRotate) return;
    const timer = window.setInterval(() => {
      setMsgIndex((prev) => (prev + 1) % rotatingMessages.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [allowRotate, rotatingMessages.length]);

  if (!rewards.rewardsEnabled || rewards.enabledMilestones.length === 0) {
    if (!previewMode) return null;
    return (
      <div className="px-5 py-4 rounded-2xl bg-[#EFEFEA] border border-[#DCDCD5] text-[12px] text-[#52524E]">
        Cart Rewards bar is currently paused or has no active milestones enabled.
      </div>
    );
  }

  const allUnlocked =
    rewards.unlockedMilestones.length === rewards.enabledMilestones.length &&
    rewards.enabledMilestones.length > 0;
  const highestUnlocked =
    rewards.unlockedMilestones[rewards.unlockedMilestones.length - 1] || null;

  const activeHeadline =
    subtotalPkr <= 0 ? (
      <span className="text-[#3D3D38]">
        Start adding items to unlock{' '}
        <strong className="font-semibold text-[#111111]">
          {formatRewardShortLabel(rewards.enabledMilestones[0])}
        </strong>{' '}
        at{' '}
        <span className="font-mono font-semibold text-[#111111] tabular-nums">
          {formatPKR(rewards.enabledMilestones[0].targetSubtotalPkr)}
        </span>
      </span>
    ) : rewards.nextMilestone ? (
      <span className="text-[#3D3D38]">
        Spend{' '}
        <AnimatedPkrAmount
          value={rewards.nextRemainingPkr}
          reducedMotion={reducedMotion}
          className="font-bold text-[#111111]"
        />{' '}
        more for{' '}
        <strong className="font-semibold text-[#E84A27]">
          {formatRewardShortLabel(rewards.nextMilestone)}
        </strong>
      </span>
    ) : highestUnlocked ? (
      <span className="font-semibold text-[#2B6E44]">
        {formatMilestoneUnlockedMessage(highestUnlocked)}
      </span>
    ) : null;

  const activeBenefitsSummary = (() => {
    if (rewards.discountPkr > 0 && rewards.freeShippingUnlocked) {
      return `Free Ship + −${formatPKR(rewards.discountPkr)}`;
    }
    if (rewards.discountPkr > 0) {
      return `−${formatPKR(rewards.discountPkr)} Saved`;
    }
    if (rewards.freeShippingUnlocked) {
      return 'Free Shipping Active';
    }
    return '';
  })();

  const activeBottomText =
    celebrationMsg || rotatingMessages[msgIndex % Math.max(1, rotatingMessages.length)] || '';

  const targetScaleX = barEntered
    ? Math.max(0, Math.min(1, rewards.overallProgressPct / 100))
    : 0;
  const desktopCols = Math.min(3, Math.max(1, rewards.enabledMilestones.length));

  return (
    <div
      data-testid="cart-rewards-progress"
      data-unlock-celebration={celebratingMilestoneId ? 'true' : 'false'}
      className={`px-4 sm:px-6 py-3.5 border-b border-[#E5E5DF] transition-colors duration-300 ${
        celebratingMilestoneId
          ? 'bg-[#EAF5EE]'
          : allUnlocked
            ? 'bg-[#F0F7F2]'
            : 'bg-[#EFEFEA]'
      }`}
    >
      {/* Top Headline & Active Savings Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span
            className={`w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 transition-colors duration-300 ${
              allUnlocked || rewards.discountPkr > 0
                ? 'bg-[#2B6E44] text-[#FFFFFF]'
                : rewards.freeShippingUnlocked
                  ? 'bg-[#111111] text-[#FF7300]'
                  : 'bg-[#111111] text-[#F7F7F5]'
            } ${celebratingMilestoneId && !reducedMotion ? 'animate-reward-pop' : ''}`}
          >
            {allUnlocked ? (
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            ) : rewards.nextMilestone?.rewardType === 'free_shipping' ? (
              <Truck className="w-3.5 h-3.5" />
            ) : rewards.unlockedMilestones.length > 0 ? (
              <Sparkles className="w-3.5 h-3.5" />
            ) : (
              <Gift className="w-3.5 h-3.5" />
            )}
          </span>
          <p className="text-[12px] sm:text-[12.5px] leading-snug min-w-0">{activeHeadline}</p>
        </div>

        {activeBenefitsSummary && (
          <span
            data-testid="cart-rewards-active-badge"
            className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FFFFFF] border border-[#2B6E44]/30 text-[#2B6E44] whitespace-nowrap shrink-0 tabular-nums ${
              celebratingMilestoneId && !reducedMotion ? 'animate-reward-pop' : ''
            }`}
          >
            {activeBenefitsSummary}
          </span>
        )}
      </div>

      {/* Multi-Milestone Animated Track */}
      <div className="mt-3 pt-1">
        <div className="relative h-2.5 w-full rounded-full bg-[#DCDCD5]">
          {/* Animated GPU Fill */}
          <div className="absolute inset-0 rounded-full overflow-hidden">
            <div
              data-testid="cart-rewards-bar-fill"
              className={`h-full w-full origin-left ${
                reducedMotion ? '' : 'transition-transform duration-500 ease-out'
              } ${
                allUnlocked || rewards.discountPkr > 0
                  ? 'bg-gradient-to-r from-[#111111] via-[#2B6E44] to-[#2B6E44]'
                  : rewards.freeShippingUnlocked
                    ? 'bg-gradient-to-r from-[#111111] to-[#E84A27]'
                    : 'bg-[#111111]'
              }`}
              style={{
                transform: `scaleX(${targetScaleX})`,
              }}
            />
            {!reducedMotion &&
              rewards.overallProgressPct > 0 &&
              rewards.overallProgressPct < 100 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-reward-sheen"
                />
              )}
          </div>

          {/* Milestone Nodes on Track */}
          {rewards.enabledMilestones.map((milestone, idx) => {
            const posPct = rewards.markerPositionsPct[idx] ?? 100;
            const unlocked = subtotalPkr > 0 && subtotalPkr >= milestone.targetSubtotalPkr;
            const isNext = rewards.nextMilestone?.id === milestone.id;
            const isCelebrating = celebratingMilestoneId === milestone.id;
            const isRightEdge = posPct >= 99;

            return (
              <div
                key={milestone.id}
                data-testid={`reward-node-${milestone.id}`}
                data-unlocked={unlocked ? 'true' : 'false'}
                style={{ left: `${posPct}%` }}
                className={`absolute top-1/2 -translate-y-1/2 ${
                  isRightEdge ? '-translate-x-full' : '-translate-x-1/2'
                }`}
              >
                <span
                  title={`${formatRewardShortLabel(milestone)} at ${formatPKR(
                    milestone.targetSubtotalPkr
                  )}`}
                  className={`w-4 h-4 rounded-full inline-flex items-center justify-center border transition-all duration-300 ${
                    unlocked
                      ? 'bg-[#2B6E44] border-[#FFFFFF] text-[#FFFFFF] shadow-xs'
                      : isNext
                        ? 'bg-[#FFFFFF] border-[#E84A27] ring-2 ring-[#E84A27]/25'
                        : 'bg-[#F7F7F5] border-[#BDBDB5]'
                  } ${isCelebrating && !reducedMotion ? 'animate-reward-pop' : ''}`}
                >
                  {unlocked ? (
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  ) : isNext ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E84A27]" />
                  ) : null}
                </span>
              </div>
            );
          })}
        </div>

        {/* Unified Responsive Milestone Tiers:
            Mobile (< sm): full-width readable tier rows showing reward, type, target, remaining spend & unlocked state
            Desktop (sm+): balanced responsive grid showing every active tier cleanly */}
        <div
          className="mt-2.5 grid grid-cols-1 sm:grid-cols-[var(--tier-cols)] gap-1.5"
          style={
            {
              '--tier-cols': `repeat(${desktopCols}, minmax(0, 1fr))`,
            } as React.CSSProperties
          }
        >
          {rewards.enabledMilestones.map((milestone) => {
            const unlocked = subtotalPkr > 0 && subtotalPkr >= milestone.targetSubtotalPkr;
            const isNext = rewards.nextMilestone?.id === milestone.id;
            const isCelebrating = celebratingMilestoneId === milestone.id;
            const remainingPkr = Math.max(0, milestone.targetSubtotalPkr - subtotalPkr);
            const label = formatRewardShortLabel(milestone);
            const typeLabel = getRewardTypeLabel(milestone.rewardType);

            return (
              <div
                key={milestone.id}
                data-testid={`reward-tier-${milestone.id}`}
                data-unlocked={unlocked ? 'true' : 'false'}
                className={`rounded-xl px-2.5 py-1.5 border transition-colors duration-300 flex sm:flex-col items-center sm:items-stretch justify-between gap-2 sm:gap-1 sm:text-center min-w-0 ${
                  unlocked
                    ? 'bg-[#FFFFFF] border-[#2B6E44]/40 text-[#2B6E44]'
                    : isNext
                      ? 'bg-[#FFFFFF] border-[#E84A27]/50 text-[#111111]'
                      : 'bg-[#F7F7F5]/85 border-[#E2E2DA] text-[#6E6E68]'
                } ${
                  isCelebrating && !reducedMotion ? 'animate-reward-tier-unlock' : ''
                }`}
              >
                <div className="flex items-center sm:justify-center gap-1.5 min-w-0">
                  <span
                    className={`w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 ${
                      unlocked
                        ? 'bg-[#2B6E44]/12 text-[#2B6E44]'
                        : isNext
                          ? 'bg-[#E84A27]/12 text-[#E84A27]'
                          : 'bg-[#E5E5DF] text-[#6E6E68]'
                    }`}
                  >
                    {unlocked ? (
                      <Check className="w-2.5 h-2.5 stroke-[2.5]" />
                    ) : milestone.rewardType === 'free_shipping' ? (
                      <Truck className="w-2.5 h-2.5" />
                    ) : milestone.rewardType === 'percentage_discount' ? (
                      <Percent className="w-2.5 h-2.5" />
                    ) : (
                      <Tag className="w-2.5 h-2.5" />
                    )}
                  </span>
                  <div className="min-w-0 text-left sm:text-center">
                    <p className="font-mono text-[10.5px] font-bold leading-tight break-words sm:truncate">
                      {label}
                    </p>
                    <p className="text-[9.5px] opacity-75 leading-tight sm:hidden">
                      {typeLabel} · Target {formatPKR(milestone.targetSubtotalPkr)}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 text-right sm:text-center font-mono tabular-nums">
                  {unlocked ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-[#EAF5EE] text-[#2B6E44] border border-[#2B6E44]/25 whitespace-nowrap">
                      Unlocked
                    </span>
                  ) : (
                    <>
                      <span className="hidden sm:block text-[9.5px] opacity-85 whitespace-nowrap">
                        {formatCompactTarget(milestone.targetSubtotalPkr)}
                      </span>
                      <span
                        className={`block text-[9.5px] font-semibold whitespace-nowrap ${
                          isNext ? 'text-[#E84A27]' : 'text-[#6E6E68]'
                        }`}
                      >
                        {subtotalPkr > 0
                          ? `Add ${formatPKR(remainingPkr)}`
                          : formatCompactTarget(milestone.targetSubtotalPkr)}
                      </span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Calm Contextual / Celebration Message */}
      {activeBottomText && (
        <div className="mt-2 min-h-[16px] flex items-center justify-between gap-2">
          <p
            key={activeBottomText}
            className={`text-[11px] leading-snug break-words sm:truncate ${
              reducedMotion ? '' : 'animate-reward-msg'
            } ${celebrationMsg ? 'font-semibold text-[#2B6E44]' : 'text-[#52524E]'}`}
          >
            {activeBottomText}
          </p>
        </div>
      )}
    </div>
  );
};

export const RewardProgress = CartRewardsProgress;
