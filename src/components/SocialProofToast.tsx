import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, X } from 'lucide-react';
import {
  DEFAULT_SOCIAL_PROOF_TIME_MINUTES,
  formatCityWithCountry,
  formatMinutesAgoLabel,
  formatSocialProofTimeAgo,
  isVisibilityMatch,
  normalizeSocialProofSettings,
  pickNextSequentialEventIndex,
  pickRandomItemAvoidPrev,
  resolveSocialProofDelayMs,
  sanitizeHexColor,
} from '../lib/marketing';
import { HoodieProduct, PublicSocialProofEvent, StoreSettings } from '../lib/types';
import { SafeImage } from './SafeImage';

interface SocialProofToastProps {
  settings: StoreSettings;
  hoodies: HoodieProduct[];
  paused?: boolean;
  onSelectProduct: (product: HoodieProduct) => void;
}

interface ActiveToastState {
  event: PublicSocialProofEvent;
  displayTimeAgo: string;
  displayCity: string;
}

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768;
}

export const SocialProofToast: React.FC<SocialProofToastProps> = ({
  settings,
  hoodies,
  paused = false,
  onSelectProduct,
}) => {
  const [events, setEvents] = useState<PublicSocialProofEvent[]>([]);
  const [activeToast, setActiveToast] = useState<ActiveToastState | null>(null);
  const [dismissedPermanently, setDismissedPermanently] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isMobile, setIsMobile] = useState<boolean>(detectMobileViewport);
  const lastEventIdRef = useRef<string | null>(null);
  const lastMinuteRef = useRef<number | null>(null);
  const lastCityRef = useRef<string | null>(null);
  const nextIndexRef = useRef<number>(-1);
  const isHoveredRef = useRef(false);

  useEffect(() => {
    isHoveredRef.current = isHovered;
  }, [isHovered]);

  const config = useMemo(
    () => normalizeSocialProofSettings(settings.socialProof),
    [settings.socialProof]
  );

  const displayMinutesKey = useMemo(
    () => (config.displayTimeMinutes || DEFAULT_SOCIAL_PROOF_TIME_MINUTES).join(','),
    [config.displayTimeMinutes]
  );

  const approvedCitiesKey = useMemo(
    () => config.approvedCities.join('|'),
    [config.approvedCities]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsMobile(detectMobileViewport());
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const enabledForDevice =
    config.enabled && !dismissedPermanently && isVisibilityMatch(config.visibility, isMobile);

  useEffect(() => {
    if (!enabledForDevice) {
      setEvents([]);
      setActiveToast(null);
      return;
    }

    const controller = new AbortController();
    fetch('/api/social-proof', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!controller.signal.aborted && Array.isArray(data?.events)) {
          const filtered = (data.events as PublicSocialProofEvent[]).filter(
            (ev) => config.mode !== 'verified_only' || ev.kind === 'verified_purchase'
          );
          setEvents(filtered);
        }
      })
      .catch(() => {
        // Ignore offline errors — never fabricate fake purchases on error
      });

    return () => controller.abort();
  }, [
    enabledForDevice,
    config.mode,
    config.maxOrderAgeHours,
    approvedCitiesKey,
    displayMinutesKey,
    config.promoTemplates.length,
  ]);

  useEffect(() => {
    if (!enabledForDevice || paused || events.length === 0) {
      setActiveToast(null);
      return;
    }

    let cancelled = false;
    let showTimer: number | null = null;
    let hideTimer: number | null = null;

    const pickNextEvent = (): PublicSocialProofEvent => {
      if (events.length === 1) return events[0];
      if (config.sequentialRotation !== false) {
        const nextIdx = pickNextSequentialEventIndex(nextIndexRef.current, events.length);
        nextIndexRef.current = nextIdx;
        return events[nextIdx];
      }
      const candidates = events.filter((e) => e.id !== lastEventIdRef.current);
      const pool = candidates.length > 0 ? candidates : events;
      return pool[Math.floor(Math.random() * pool.length)];
    };

    const buildActiveToast = (ev: PublicSocialProofEvent): ActiveToastState => {
      let displayTimeAgo = '';
      if (config.timeAgoMode === 'order_timestamp') {
        displayTimeAgo =
          ev.kind === 'verified_purchase' && ev.timestampIso
            ? formatSocialProofTimeAgo(ev.timestampIso)
            : ev.timeAgoLabel || '';
      } else {
        const minutesPool =
          config.displayTimeMinutes && config.displayTimeMinutes.length > 0
            ? config.displayTimeMinutes
            : DEFAULT_SOCIAL_PROOF_TIME_MINUTES;
        const pickedMin = pickRandomItemAvoidPrev(minutesPool, lastMinuteRef.current);
        lastMinuteRef.current = pickedMin;
        displayTimeAgo = pickedMin !== null ? formatMinutesAgoLabel(pickedMin) : '3 minutes ago';
      }

      let displayCity = formatCityWithCountry(ev.city);
      if (config.rotateCitiesRandomly !== false && config.approvedCities.length > 0) {
        const pickedCity = pickRandomItemAvoidPrev(config.approvedCities, lastCityRef.current);
        if (pickedCity) {
          lastCityRef.current = pickedCity;
          displayCity = formatCityWithCountry(pickedCity);
        }
      }

      return { event: ev, displayTimeAgo, displayCity };
    };

    const scheduleHide = () => {
      const displayMs = Math.max(1, config.displayDurationSeconds) * 1000;
      hideTimer = window.setTimeout(() => {
        if (cancelled) return;
        // Keep visible while user hovers to read or click the Eye icon
        if (isHoveredRef.current) {
          scheduleHide();
          return;
        }
        setActiveToast(null);
        const nextDelay = resolveSocialProofDelayMs(config);
        scheduleNext(nextDelay);
      }, displayMs);
    };

    const scheduleNext = (delayMs: number) => {
      showTimer = window.setTimeout(() => {
        if (cancelled) return;
        const next = pickNextEvent();
        lastEventIdRef.current = next.id;
        setActiveToast(buildActiveToast(next));
        scheduleHide();
      }, delayMs);
    };

    const firstDelay = Math.min(3000, resolveSocialProofDelayMs(config));
    scheduleNext(firstDelay);

    return () => {
      cancelled = true;
      if (showTimer !== null) window.clearTimeout(showTimer);
      if (hideTimer !== null) window.clearTimeout(hideTimer);
    };
  }, [
    enabledForDevice,
    paused,
    events,
    config.intervalSeconds,
    config.minIntervalSeconds,
    config.maxIntervalSeconds,
    config.intervalMinutes,
    config.sequentialRotation,
    config.displayDurationSeconds,
    config.timeAgoMode,
    config.rotateCitiesRandomly,
    displayMinutesKey,
    approvedCitiesKey,
  ]);

  if (!enabledForDevice || paused || !activeToast) return null;

  const { event: activeEvent, displayTimeAgo, displayCity } = activeToast;

  const isBottomRight = config.position === 'bottom-right';
  const positionClass = isBottomRight
    ? 'bottom-20 right-3 sm:bottom-24 sm:right-6'
    : 'bottom-4 left-3 sm:bottom-6 sm:left-6';

  const animClass =
    config.animation === 'fade'
      ? 'animate-sp-fade'
      : config.animation === 'rise'
        ? 'animate-sp-rise'
        : 'animate-sp-slide';

  const bgColor = sanitizeHexColor(config.backgroundColor, '#FFFFFF');
  const titleColor = sanitizeHexColor(config.textColor, '#111111');
  const metaColor = sanitizeHexColor(config.accentColor, '#6E6E68');
  const showEyeIcon = config.showEyeIcon !== false;
  const showTimeAndCity = config.showTimeAndCity !== false;

  const handleOpenProduct = () => {
    const target = hoodies.find((p) => p.id === activeEvent.productId);
    if (target) {
      onSelectProduct(target);
      setActiveToast(null);
    }
  };

  const prefixText =
    activeEvent.kind === 'verified_purchase'
      ? config.verifiedPrefix || 'Someone purchased a'
      : config.promoPrefix || config.verifiedPrefix || 'Someone purchased a';

  const subtitleText = displayTimeAgo
    ? `${displayTimeAgo} from ${displayCity}`
    : `from ${displayCity}`;

  return (
    <aside
      aria-live="polite"
      data-testid="social-proof-toast"
      data-event-kind={activeEvent.kind}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`fixed z-30 ${positionClass} w-[min(calc(100vw-88px),320px)] sm:w-[348px] ${animClass}`}
    >
      <div
        className="relative flex items-center overflow-hidden rounded-[6px] border border-black/10 shadow-[0_14px_38px_-10px_rgba(0,0,0,0.20)] transition-shadow hover:shadow-[0_18px_42px_-10px_rgba(0,0,0,0.26)]"
        style={{ backgroundColor: bgColor }}
      >
        {/* Left: Full-bleed natural ratio product photo */}
        <button
          type="button"
          onClick={handleOpenProduct}
          aria-label={`View ${activeEvent.productName}`}
          className="relative w-[82px] sm:w-[92px] shrink-0 overflow-hidden block focus-visible:outline-2 focus-visible:outline-[#111111]"
        >
          <SafeImage
            src={activeEvent.productImageUrl}
            alt={activeEvent.productName}
            className="w-full h-auto max-h-[140px] object-contain block transition-transform duration-300 hover:scale-105"
          />
        </button>

        {/* Right: Exact reference hierarchy — prefix + close, bold product title, italic time/city + Eye */}
        <div className="flex-1 min-w-0 flex flex-col justify-between px-3 py-2.5 sm:px-4 sm:py-3">
          <div>
            <div className="flex items-start justify-between gap-2">
              <p
                className="text-[11px] sm:text-[12px] leading-tight truncate"
                style={{ color: metaColor }}
              >
                {prefixText}
              </p>
              <button
                type="button"
                onClick={() => setDismissedPermanently(true)}
                aria-label="Hide activity notifications"
                className="-mt-0.5 -mr-1 w-5 h-5 rounded-full inline-flex items-center justify-center opacity-75 hover:opacity-100 hover:bg-black/5 transition-all shrink-0"
                style={{ color: titleColor }}
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>
            </div>

            <button
              type="button"
              onClick={handleOpenProduct}
              className="mt-0.5 block w-full text-left focus-visible:outline-2 focus-visible:outline-[#111111]"
            >
              <p
                className="text-[13.5px] sm:text-[15.5px] font-medium leading-[1.28] line-clamp-2 hover:underline underline-offset-2"
                style={{ color: titleColor }}
              >
                {activeEvent.productName}
              </p>
            </button>
          </div>

          <div className="mt-2 flex items-end justify-between gap-2">
            {showTimeAndCity ? (
              <p
                className="text-[10.5px] sm:text-[11.5px] italic leading-[1.35] line-clamp-2 flex-1 min-w-0"
                style={{ color: metaColor }}
              >
                {subtitleText}
              </p>
            ) : (
              <span className="flex-1" />
            )}

            {showEyeIcon && (
              <button
                type="button"
                onClick={handleOpenProduct}
                data-testid="social-proof-eye-button"
                aria-label={`Quick view ${activeEvent.productName}`}
                title={`Quick view ${activeEvent.productName}`}
                className="-mb-0.5 -mr-0.5 w-7 h-7 rounded-full inline-flex items-center justify-center opacity-85 hover:opacity-100 hover:bg-black/8 hover:scale-110 transition-all shrink-0"
                style={{ color: titleColor }}
              >
                <Eye className="w-[18px] h-[18px]" strokeWidth={1.6} />
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
};
