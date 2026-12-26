import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Mail, X } from 'lucide-react';
import {
  normalizeNewsletterPopupSettings,
  sanitizeHexColor,
  shouldShowNewsletterPopup,
} from '../lib/marketing';
import { StoreSettings } from '../lib/types';
import { SafeImage } from './SafeImage';

interface NewsletterPopupProps {
  settings: StoreSettings;
  blocked?: boolean;
  onSubscribed?: (email: string) => void;
}

const POPUP_LAST_SHOWN_KEY = 'zorvique_popup_last_shown_v1';
const POPUP_SESSION_SHOWN_KEY = 'zorvique_popup_session_shown_v1';
const POPUP_SUBSCRIBED_KEY = 'zorvique_popup_subscribed_v1';

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768;
}

export const NewsletterPopup: React.FC<NewsletterPopupProps> = ({
  settings,
  blocked = false,
  onSubscribed,
}) => {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successEmail, setSuccessEmail] = useState<string | null>(null);

  const config = useMemo(
    () => normalizeNewsletterPopupSettings(settings.newsletterPopup),
    [settings.newsletterPopup]
  );

  useEffect(() => {
    if (blocked || open) return;
    if (typeof window === 'undefined') return;

    let subscribed = false;
    let dismissedAt: number | undefined;
    let sessionDismissed = false;

    try {
      subscribed = window.localStorage.getItem(POPUP_SUBSCRIBED_KEY) === '1';
      const rawLast = window.localStorage.getItem(POPUP_LAST_SHOWN_KEY);
      if (rawLast) {
        const parsed = Number(rawLast);
        if (Number.isFinite(parsed) && parsed > 0) dismissedAt = parsed;
      }
      sessionDismissed = window.sessionStorage.getItem(POPUP_SESSION_SHOWN_KEY) === '1';
    } catch {
      // Ignore storage errors
    }

    const canShow = shouldShowNewsletterPopup(
      config,
      { subscribed, dismissedAt, sessionDismissed },
      Date.now(),
      detectMobileViewport()
    );

    if (!canShow) return;

    const timer = window.setTimeout(() => {
      setOpen(true);
      try {
        window.localStorage.setItem(POPUP_LAST_SHOWN_KEY, String(Date.now()));
        window.sessionStorage.setItem(POPUP_SESSION_SHOWN_KEY, '1');
      } catch {
        // Ignore storage errors
      }
    }, Math.max(0, config.delaySeconds) * 1000);

    return () => window.clearTimeout(timer);
  }, [blocked, config, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open || blocked) return null;

  const bgColor = sanitizeHexColor(config.backgroundColor, '#F7F7F5');
  const textColor = sanitizeHexColor(config.textColor, '#111111');
  const btnBg = sanitizeHexColor(config.accentColor, '#FF7300');
  const btnText = btnBg === '#111111' || btnBg === '#000000' ? '#F7F7F5' : '#111111';

  const handleClose = () => {
    setOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (!consent) {
      setErrorMsg('Please accept email updates to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmed,
          source: 'popup',
          consentAccepted: consent,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 || data.duplicate) {
        setErrorMsg(data.error || 'This email is already subscribed.');
        try {
          window.localStorage.setItem(POPUP_SUBSCRIBED_KEY, '1');
        } catch {
          // Ignore storage error
        }
        return;
      }
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not complete subscription. Please try again.');
        return;
      }
      const savedEmail = String(data.email || trimmed).toLowerCase();
      setSuccessEmail(savedEmail);
      onSubscribed?.(savedEmail);
      try {
        window.localStorage.setItem(POPUP_SUBSCRIBED_KEY, '1');
      } catch {
        // Ignore storage errors
      }
      window.setTimeout(() => {
        setOpen(false);
      }, 2200);
    } catch {
      setErrorMsg('Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="newsletter-popup-heading"
      data-testid="newsletter-popup"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        className="relative w-full max-w-[440px] rounded-3xl overflow-hidden shadow-2xl border border-black/10"
        style={{ backgroundColor: bgColor, color: textColor }}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label={config.closeLabel || 'Close popup'}
          data-testid="newsletter-popup-close"
          className="absolute top-3.5 right-3.5 z-10 w-8 h-8 rounded-full bg-black/10 hover:bg-black/20 inline-flex items-center justify-center transition-colors"
          style={{ color: textColor }}
        >
          <X className="w-4 h-4" />
        </button>

        {config.imageUrl && (
          <div className="w-full h-40 sm:h-48 overflow-hidden bg-[#1A1A18]">
            <SafeImage
              src={config.imageUrl}
              alt={settings.brandName || 'ZORVIQUE'}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="p-6 sm:p-8 text-center space-y-4">
          {!config.imageUrl && (
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#111111]/8 mx-auto">
              <Mail className="w-5 h-5" style={{ color: textColor }} />
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-[10px] font-mono uppercase tracking-[0.18em] opacity-65">
              {settings.brandName || 'ZORVIQUE'}
            </p>
            <h2
              id="newsletter-popup-heading"
              className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] leading-tight"
            >
              {config.heading}
            </h2>
            <p className="text-[13px] sm:text-[14px] opacity-75 leading-relaxed max-w-sm mx-auto">
              {config.description}
            </p>
          </div>

          {successEmail ? (
            <div
              role="status"
              data-testid="newsletter-popup-success"
              className="py-4 px-4 rounded-2xl bg-[#065F46]/10 border border-[#065F46]/25 text-[#065F46] space-y-1.5"
            >
              <CheckCircle2 className="w-6 h-6 mx-auto" />
              <p className="text-[14px] font-semibold">You&apos;re on the list!</p>
              <p className="text-[12px] opacity-90">
                {successEmail} will receive early access to upcoming ZORVIQUE drops.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-3 text-left">
              <div>
                <label htmlFor="popup-newsletter-email" className="sr-only">
                  Email address
                </label>
                <input
                  id="popup-newsletter-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={config.inputPlaceholder}
                  autoComplete="email"
                  className="w-full px-4 py-3 text-[14px] rounded-xl bg-white border border-black/15 text-[#111111] placeholder:text-[#7A7A72] focus:outline-none focus:border-[#111111]"
                />
              </div>

              <label className="flex items-start gap-2 text-[11px] opacity-75 leading-snug cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 accent-[#111111] shrink-0"
                />
                <span>{config.privacyText}</span>
              </label>

              {errorMsg && (
                <p
                  role="alert"
                  data-testid="newsletter-popup-error"
                  className="text-[12px] font-medium text-[#B91C1C]"
                >
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-6 rounded-full text-[13px] font-semibold tracking-wide transition-opacity hover:opacity-90 disabled:opacity-60"
                style={{ backgroundColor: btnBg, color: btnText }}
              >
                {submitting ? 'Subscribing...' : config.buttonText}
              </button>

              <button
                type="button"
                onClick={handleClose}
                className="w-full text-center text-[12px] opacity-60 hover:opacity-95 pt-0.5 transition-opacity"
              >
                {config.closeLabel || 'No thanks'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
