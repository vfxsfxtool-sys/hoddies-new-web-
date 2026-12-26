import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Phone, X } from 'lucide-react';
import {
  isAnnouncementBarActiveNow,
  normalizeAnnouncementBarSettings,
  resolveVerticalHoldMs,
  sanitizeHexColor,
  sanitizeSafeUrl,
  stepAnnouncementIndex,
} from '../lib/marketing';
import { AnnouncementMessageItem, StoreSettings } from '../lib/types';

interface AnnouncementTickerProps {
  settings: StoreSettings;
  ready?: boolean;
}

const DISMISS_STORAGE_PREFIX = 'zorvique_ticker_dismissed_v1';

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768;
}

function buildTickerSignature(messages: AnnouncementMessageItem[]): string {
  return messages.map((m) => `${m.id}:${m.text}`).join('|').slice(0, 120);
}

export const AnnouncementTicker: React.FC<AnnouncementTickerProps> = ({
  settings,
  ready = true,
}) => {
  const [isMobile, setIsMobile] = useState<boolean>(detectMobileViewport);
  const [isHovered, setIsHovered] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState<number | null>(null);
  const [slideAnim, setSlideAnim] = useState<'up' | 'down'>('up');
  const [transitionKey, setTransitionKey] = useState(0);
  const [dismissedSig, setDismissedSig] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return window.sessionStorage.getItem(DISMISS_STORAGE_PREFIX);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsMobile(detectMobileViewport());
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const config = useMemo(() => {
    const base = normalizeAnnouncementBarSettings(settings.announcementBar);
    // Preserve backward compatibility with legacy announcementActive / announcementText
    if (!settings.announcementBar && settings.announcementActive === false) {
      return { ...base, enabled: false };
    }
    if (!settings.announcementBar && settings.announcementText?.trim()) {
      return {
        ...base,
        enabled: settings.announcementActive !== false,
        messages: [
          {
            id: 'legacy-msg',
            text: settings.announcementText.trim(),
            enabled: true,
          },
        ],
      };
    }
    return base;
  }, [settings.announcementBar, settings.announcementActive, settings.announcementText]);

  const activeMessages = useMemo(
    () => config.messages.filter((m) => m.enabled && m.text.trim().length > 0),
    [config.messages]
  );

  const signature = useMemo(() => buildTickerSignature(activeMessages), [activeMessages]);
  const isVertical = config.direction === 'up' || config.direction === 'down';

  useEffect(() => {
    if (activeIndex >= activeMessages.length) {
      setActiveIndex(0);
      setPrevIndex(null);
    }
  }, [activeIndex, activeMessages.length]);

  const advance = useCallback(
    (delta: 1 | -1) => {
      if (activeMessages.length <= 1) return;
      const dir: 'up' | 'down' =
        config.direction === 'down'
          ? delta === 1
            ? 'down'
            : 'up'
          : delta === 1
            ? 'up'
            : 'down';
      setSlideAnim(dir);
      setActiveIndex((current) => {
        setPrevIndex(current);
        return stepAnnouncementIndex(current, activeMessages.length, delta);
      });
      setTransitionKey((k) => k + 1);
    },
    [activeMessages.length, config.direction]
  );

  useEffect(() => {
    if (prevIndex === null) return;
    const t = window.setTimeout(() => setPrevIndex(null), 460);
    return () => window.clearTimeout(t);
  }, [prevIndex, transitionKey]);

  const shouldRender = useMemo(() => {
    if (!ready) return false;
    if (activeMessages.length === 0) return false;
    if (config.dismissible && dismissedSig === signature) return false;
    return isAnnouncementBarActiveNow(config, Date.now(), isMobile);
  }, [activeMessages.length, config, dismissedSig, isMobile, ready, signature]);

  useEffect(() => {
    if (!shouldRender || !isVertical || isHovered || activeMessages.length <= 1) return;
    const holdMs = resolveVerticalHoldMs(config.speedSeconds);
    const timer = window.setInterval(() => {
      advance(1);
    }, holdMs);
    return () => window.clearInterval(timer);
  }, [shouldRender, isVertical, isHovered, activeMessages.length, config.speedSeconds, advance]);

  if (!shouldRender) return null;

  const rawBgColor = sanitizeHexColor(config.backgroundColor, '#0A0A0A');
  const bgColor = rawBgColor === '#1A1D65' ? '#0A0A0A' : rawBgColor;
  const rawTextColor = sanitizeHexColor(config.textColor, '#FFFFFF');
  const textColor =
    rawBgColor === '#1A1D65' || rawTextColor === '#F7F7F5' ? '#FFFFFF' : rawTextColor;
  const durationSec = Math.max(8, Math.min(90, Math.round(Number(config.speedSeconds) || 28)));
  const animClass = config.direction === 'right' ? 'animate-marquee-right' : 'animate-marquee';

  // Repeat messages so the seamless 50% track always fills even wide desktop screens
  const repeats = activeMessages.length <= 2 ? 4 : 2;
  const trackItems: AnnouncementMessageItem[] = [];
  for (let i = 0; i < repeats; i += 1) {
    trackItems.push(...activeMessages);
  }

  const handleDismiss = () => {
    setDismissedSig(signature);
    try {
      window.sessionStorage.setItem(DISMISS_STORAGE_PREFIX, signature);
    } catch {
      // Ignore storage errors
    }
  };

  const renderMessageIcon = (icon?: string) => {
    if (!icon) return null;
    if (/^(?:📞|☎️|📱|📲)/.test(icon.trim())) {
      return <Phone className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />;
    }
    return (
      <span aria-hidden="true" className="text-[1.05em] leading-none shrink-0">
        {icon}
      </span>
    );
  };

  const renderMessage = (msg: AnnouncementMessageItem, key: string, compact = false) => {
    const safeUrl = sanitizeSafeUrl(msg.linkUrl);
    const content = (
      <span
        className={`inline-flex items-center gap-2 whitespace-nowrap py-0.5 ${
          compact ? 'px-2 max-w-full truncate' : 'px-5 sm:px-7'
        }`}
      >
        {renderMessageIcon(msg.icon)}
        <span className={compact ? 'truncate py-0.5' : 'py-0.5'}>{msg.text}</span>
        {!compact && activeMessages.length > 1 && (
          <span
            aria-hidden="true"
            className="ml-3 sm:ml-5 inline-block w-1 h-1 rounded-full opacity-45 shrink-0"
            style={{ backgroundColor: textColor }}
          />
        )}
      </span>
    );

    if (safeUrl) {
      const isExternal = /^https?:\/\//i.test(safeUrl);
      return (
        <a
          key={key}
          href={safeUrl}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'noopener noreferrer' : undefined}
          className="inline-flex items-center max-w-full hover:opacity-80 transition-opacity focus-visible:outline-1 focus-visible:outline-current"
        >
          {content}
        </a>
      );
    }

    return (
      <span key={key} className="inline-flex items-center max-w-full">
        {content}
      </span>
    );
  };

  const currentMsg = activeMessages[activeIndex % activeMessages.length];
  const outgoingMsg =
    prevIndex !== null && prevIndex < activeMessages.length ? activeMessages[prevIndex] : null;
  const enterClass = slideAnim === 'down' ? 'animate-ticker-in-down' : 'animate-ticker-in-up';
  const exitClass = slideAnim === 'down' ? 'animate-ticker-out-down' : 'animate-ticker-out-up';

  return (
    <div
      role="region"
      aria-label="Store announcements"
      data-testid="announcement-ticker"
      data-direction={config.direction}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative w-full overflow-hidden select-none"
      style={{
        backgroundColor: bgColor,
        color: textColor,
        fontSize: `${config.fontSizePx || 12}px`,
        fontWeight: config.fontWeight || '500',
      }}
    >
      <div className="relative flex items-center justify-center h-[42px] overflow-hidden px-3">
        {activeMessages.length === 1 ? (
          <div className="w-full text-center truncate tracking-[0.03em] leading-[1.35]">
            {renderMessage(activeMessages[0], `single-${activeMessages[0].id}`, true)}
          </div>
        ) : isVertical ? (
          <>
            <button
              type="button"
              onClick={() => advance(-1)}
              aria-label="Previous announcement"
              data-testid="announcement-prev"
              className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center opacity-75 hover:opacity-100 transition-opacity z-10 cursor-pointer"
              style={{ color: textColor }}
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={2} />
            </button>

            <div className="relative w-full h-full mx-8 sm:mx-12 overflow-hidden flex items-center justify-center">
              {outgoingMsg && (
                <div
                  key={`out-${transitionKey}-${outgoingMsg.id}`}
                  aria-hidden="true"
                  className={`absolute inset-0 flex items-center justify-center tracking-[0.02em] leading-[1.35] ${exitClass}`}
                >
                  {renderMessage(outgoingMsg, `out-msg-${outgoingMsg.id}`, true)}
                </div>
              )}
              <div
                key={`in-${transitionKey}-${currentMsg.id}`}
                className={`absolute inset-0 flex items-center justify-center tracking-[0.02em] leading-[1.35] ${
                  prevIndex !== null ? enterClass : ''
                }`}
              >
                {renderMessage(currentMsg, `in-msg-${currentMsg.id}`, true)}
              </div>
            </div>

            <button
              type="button"
              onClick={() => advance(1)}
              aria-label="Next announcement"
              data-testid="announcement-next"
              className={`absolute ${
                config.dismissible ? 'right-8 sm:right-10' : 'right-2 sm:right-4'
              } top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center opacity-75 hover:opacity-100 transition-opacity z-10 cursor-pointer`}
              style={{ color: textColor }}
            >
              <ChevronRight className="w-4 h-4" strokeWidth={2} />
            </button>
          </>
        ) : (
          <div
            className={`${animClass} items-center tracking-[0.04em] uppercase leading-[1.35]`}
            style={{ animationDuration: `${durationSec}s` }}
          >
            <div className="flex items-center shrink-0">
              {trackItems.map((m, idx) => renderMessage(m, `a-${m.id}-${idx}`))}
            </div>
            <div className="flex items-center shrink-0" aria-hidden="true">
              {trackItems.map((m, idx) => renderMessage(m, `b-${m.id}-${idx}`))}
            </div>
          </div>
        )}
      </div>

      {config.dismissible && (
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss announcement bar"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full inline-flex items-center justify-center transition-opacity hover:opacity-100 opacity-75 z-10"
          style={{
            backgroundColor: bgColor,
            color: textColor,
          }}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
