import React, { useState } from 'react';
import { ActivePage } from './Navbar';
import { DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import { formatPKR } from '../lib/commerce';
import { HoodieCategory, StoreSettings } from '../lib/types';

interface FooterProps {
  settings?: StoreSettings;
  onNavigate: (page: ActivePage, sectionId?: string) => void;
  onExploreCategory: (category: HoodieCategory | 'All') => void;
  onOpenSizeGuide: () => void;
  onSubscribed?: (email: string) => void;
}

export const Footer: React.FC<FooterProps> = ({
  settings = DEFAULT_STORE_SETTINGS,
  onNavigate,
  onExploreCategory,
  onOpenSizeGuide,
  onSubscribed,
}) => {
  const [email, setEmail] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    if (!email.trim()) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, source: 'footer', consentAccepted: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage(data.error || 'Please enter a valid email.');
        return;
      }
      setStatusMessage('Subscribed for early access to small-batch drops.');
      onSubscribed?.(String(data.email || email).trim().toLowerCase());
      setEmail('');
    } catch {
      setStatusMessage('Could not subscribe right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="w-full bg-[#0D0D0D] text-[#F7F7F5] border-t border-[#222220]">
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-14 md:py-16">
        {/* Top 4 Service Promises */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 pb-12 border-b border-[#252522]">
          <div>
            <h3 className="text-[14px] font-semibold text-[#FFFFFF]">
              Free shipping over {formatPKR(settings.freeShippingThresholdPkr)}
            </h3>
            <p className="text-[12px] text-[#9A9A92] mt-1">Standard 2–4 working days nationwide</p>
          </div>
          <div>
            <h3 className="text-[14px] font-semibold text-[#FFFFFF]">7-day easy returns</h3>
            <p className="text-[12px] text-[#9A9A92] mt-1">{settings.returnPolicyText}</p>
          </div>
          <div>
            <h3 className="text-[14px] font-semibold text-[#FFFFFF]">Cash on Delivery</h3>
            <p className="text-[12px] text-[#9A9A92] mt-1">Lahore, Karachi, Islamabad &amp; 80+ cities</p>
          </div>
          <div>
            <h3 className="text-[14px] font-semibold text-[#FFFFFF]">Knitted in Faisalabad</h3>
            <p className="text-[12px] text-[#9A9A92] mt-1">480–520 GSM long-staple cotton</p>
          </div>
        </div>

        {/* Middle Columns */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 py-12 border-b border-[#252522]">
          <div className="md:col-span-4 space-y-4">
            <span className="font-display text-xl font-extrabold tracking-[0.14em] text-[#FFFFFF] block">
              {settings.brandName || 'ZORVIQUE'}
            </span>
            <p className="text-[13px] text-[#9A9A92] max-w-xs leading-relaxed">
              {settings.footerTagline}
            </p>
            <div className="text-[12px] text-[#9A9A92] space-y-1 font-mono">
              <p>+{settings.whatsappNumber}</p>
              <p className="font-sans">{settings.supportHours}</p>
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h4 className="text-[11px] font-mono uppercase tracking-wider text-[#787871]">
              Shop
            </h4>
            <ul className="space-y-2 text-[13px] text-[#D4D4CD]">
              <li>
                <button type="button" onClick={() => onExploreCategory('All')} className="hover:text-white">
                  All hoodies
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onExploreCategory('Heavyweight')} className="hover:text-white">
                  Heavyweight
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onExploreCategory('Oversized')} className="hover:text-white">
                  Oversized
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onExploreCategory('Zip-Up')} className="hover:text-white">
                  Zip-Up
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onExploreCategory('Essential')} className="hover:text-white">
                  Essential
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h4 className="text-[11px] font-mono uppercase tracking-wider text-[#787871]">
              Help
            </h4>
            <ul className="space-y-2 text-[13px] text-[#D4D4CD]">
              <li>
                <button type="button" onClick={onOpenSizeGuide} className="hover:text-white">
                  Find your size
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('account')} className="hover:text-white">
                  Track order
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('home', 'craftsmanship')} className="hover:text-white">
                  Faisalabad mills
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h4 className="font-display text-[15px] font-bold uppercase tracking-tight text-[#FFFFFF]">
              BE THE FIRST TO KNOW
            </h4>
            <p className="text-[13px] text-[#9A9A92]">
              One email when a new heavyweight colourway drops in Lahore &amp; nationwide.
            </p>
            <form onSubmit={handleSubscribe} className="flex items-center gap-2 pt-1">
              <label htmlFor="footer-newsletter" className="sr-only">
                Email address
              </label>
              <input
                id="footer-newsletter"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="flex-1 px-4 py-2.5 text-[13px] bg-[#181816] border border-[#2C2C29] rounded-lg text-[#FFFFFF] placeholder:text-[#787871] focus:outline-none focus:border-[#FFFFFF]"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-[13px] font-semibold bg-[#FFFFFF] text-[#111111] rounded-full hover:bg-[#EAEAE4] transition-colors whitespace-nowrap shrink-0"
              >
                {submitting ? 'Saving' : 'Sign up'}
              </button>
            </form>
            {statusMessage && (
              <p className="text-[12px] text-[#D4D4CD]">{statusMessage}</p>
            )}
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[12px] text-[#787871]">
          <p>{settings.footerCopyright}</p>
          <div className="flex items-center gap-5 font-mono text-[11px]">
            <span>Cash on Delivery</span>
            <span>JazzCash &amp; Easypaisa</span>
            <span>Pakistan (PKR)</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
