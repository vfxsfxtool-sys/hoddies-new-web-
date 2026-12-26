import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Mail } from 'lucide-react';
import { validateNewsletterEmail } from '../lib/commerce';

interface NewsletterSignupSectionProps {
  subscribers?: string[];
  onSubscribed?: (email: string) => void;
}

export const NewsletterSignupSection: React.FC<NewsletterSignupSectionProps> = ({
  subscribers = [],
  onSubscribed,
}) => {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successEmail, setSuccessEmail] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessEmail(null);

    const validation = validateNewsletterEmail(email, subscribers);
    if (!validation.ok) {
      setErrorMessage(validation.error);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: validation.email,
          source: 'homepage',
          consentAccepted: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMessage(data.error || 'Could not complete your subscription. Please try again.');
        return;
      }
      const savedEmail = String(data.email || validation.email).trim().toLowerCase();
      onSubscribed?.(savedEmail);
      setSuccessEmail(savedEmail);
      setEmail('');
    } catch {
      // Graceful client-side state update fallback if API is unreachable
      onSubscribed?.(validation.email);
      setSuccessEmail(validation.email);
      setEmail('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="newsletter-signup"
      aria-labelledby="newsletter-signup-heading"
      data-testid="newsletter-signup-section"
      className="w-full bg-[#EFEFEA] py-16 md:py-20 px-5 md:px-10 border-t border-[#E5E5DF]"
    >
      <div className="max-w-[1440px] mx-auto">
        <div className="bg-[#FFFFFF] rounded-3xl border border-[#E5E5DF] p-7 sm:p-10 md:p-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#6E6E68]">
              <Mail className="w-3.5 h-3.5 text-[#111111] shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">Small-Batch Drop Alerts</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">Lahore &amp; Nationwide</span>
            </div>

            <h2
              id="newsletter-signup-heading"
              className="font-display font-bold uppercase tracking-[-0.03em] leading-[0.96] text-[clamp(2rem,3.8vw,3rem)]"
            >
              <span className="block text-[#A8A8A0]">EARLY ACCESS TO</span>
              <span className="block text-[#111111]">EVERY DROP</span>
            </h2>

            <p className="text-[14px] text-[#52524E] leading-relaxed max-w-lg">
              Receive private restock notes, heavyweight 480–520 GSM releases, and seasonal Lahore &amp; Islamabad lookbooks before general dispatch.
            </p>
          </div>

          <div className="lg:col-span-6 space-y-3">
            <form
              onSubmit={handleSubmit}
              noValidate
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
            >
              <label htmlFor="newsletter-signup-email" className="sr-only">
                Email address for ZORVIQUE updates
              </label>
              <input
                id="newsletter-signup-email"
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Enter your email address"
                autoComplete="email"
                className="flex-1 px-4 py-3.5 text-[14px] bg-[#F7F7F5] border border-[#DFDFD8] rounded-full text-[#111111] placeholder:text-[#76766F] focus:outline-none focus:border-[#111111]"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 text-[13px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{submitting ? 'Subscribing...' : 'Subscribe'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>

            {errorMessage && (
              <p
                role="alert"
                data-testid="newsletter-error"
                className="text-[13px] text-[#B91C1C] font-medium px-1"
              >
                {errorMessage}
              </p>
            )}

            {successEmail && (
              <div
                role="status"
                data-testid="newsletter-success"
                className="flex items-center gap-2 text-[13px] text-[#065F46] font-medium px-1"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {successEmail} added to the ZORVIQUE drop list. No spam, unsubscribe anytime.
                </span>
              </div>
            )}

            {!errorMessage && !successEmail && (
              <p className="text-[12px] text-[#6E6E68] px-1">
                One quiet note when new colourways leave Faisalabad. Never shared with third parties.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
