import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, MessageCircle, Send, X } from 'lucide-react';

interface WhatsAppHelplineProps {
  whatsappNumber?: string;
}

interface QuickTopic {
  id: string;
  label: string;
  description: string;
  message: string;
}

const QUICK_TOPICS: QuickTopic[] = [
  {
    id: 'order-hoodie',
    label: 'Order a Hoodie',
    description: 'Ask about stock, colours & place an order',
    message: 'Hello ZORVIQUE, I would like to order a hoodie. Please share available colours and sizes.',
  },
  {
    id: 'order-issue',
    label: 'Order Issue / Tracking',
    description: 'Check dispatch status or report a problem',
    message: 'Hello ZORVIQUE, I need help with an issue / tracking update for my hoodie order.',
  },
  {
    id: 'size-help',
    label: 'Size & Fabric Help',
    description: 'Get fit advice & 480–520 GSM details',
    message: 'Hello ZORVIQUE, can you help me choose the right hoodie size and GSM fit?',
  },
  {
    id: 'exchange',
    label: 'Exchange / Return',
    description: '7-day size swap or return support',
    message: 'Hello ZORVIQUE, I would like to request a size exchange or return.',
  },
];

const DEFAULT_CUSTOM_MESSAGE = 'Hello ZORVIQUE, I have a question about your hoodies.';

export const WhatsAppHelpline: React.FC<WhatsAppHelplineProps> = ({
  whatsappNumber = '923084540977',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [customMessage, setCustomMessage] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const cleanDigits = whatsappNumber.replace(/[^\d]/g, '') || '923084540977';

  const buildWaUrl = (text: string): string =>
    `https://wa.me/${cleanDigits}?text=${encodeURIComponent(text)}`;

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const customHref = buildWaUrl(customMessage.trim() || DEFAULT_CUSTOM_MESSAGE);

  return (
    <div
      ref={containerRef}
      className="fixed bottom-3.5 right-3.5 sm:bottom-4 sm:right-4 z-40 flex flex-col items-end gap-2.5"
    >
      {isOpen && (
        <div
          role="dialog"
          aria-label="WhatsApp quick support options"
          className="w-[min(calc(100vw-2rem),316px)] rounded-2xl bg-[#111111] text-[#F7F7F5] border border-white/15 shadow-2xl overflow-hidden"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-[#171715]">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-full bg-[#25D366] text-[#0B1410] inline-flex items-center justify-center shrink-0">
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[12px] font-semibold text-white leading-tight">
                  ZORVIQUE · WhatsApp
                </p>
                <p className="text-[10px] text-[#A8A8A0] leading-tight">
                  Choose a topic or write your message
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close WhatsApp menu"
              className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#A8A8A0] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-2.5 space-y-1.5">
            {QUICK_TOPICS.map((topic) => (
              <a
                key={topic.id}
                href={buildWaUrl(topic.message)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsOpen(false)}
                className="group flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.06] transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-[12px] font-medium text-white truncate">
                    {topic.label}
                  </p>
                  <p className="text-[10px] text-[#A8A8A0] truncate">
                    {topic.description}
                  </p>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#25D366] shrink-0 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </a>
            ))}
          </div>

          <div className="px-2.5 pb-3 pt-1 border-t border-white/10">
            <label htmlFor="whatsapp-custom-message" className="sr-only">
              Write your own WhatsApp message
            </label>
            <div className="flex items-center gap-1.5 mt-1.5">
              <input
                id="whatsapp-custom-message"
                type="text"
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="Write your own message..."
                maxLength={280}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 text-[12px] text-white placeholder:text-[#8E8E86] focus:outline-none focus:border-[#25D366]"
              />
              <a
                href={customHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsOpen(false)}
                aria-label="Send custom message on WhatsApp"
                className="w-9 h-9 rounded-xl bg-[#25D366] text-[#0B1410] hover:bg-[#22C35E] inline-flex items-center justify-center shrink-0 transition-colors"
              >
                <Send className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? 'Close WhatsApp support' : 'Open WhatsApp support'}
        aria-expanded={isOpen}
        className="w-10 h-10 rounded-full bg-[#25D366] text-[#0B1410] border border-black/10 shadow-lg hover:bg-[#22C35E] hover:scale-105 active:scale-95 inline-flex items-center justify-center transition-all cursor-pointer"
      >
        {isOpen ? (
          <X className="w-4 h-4" aria-hidden="true" />
        ) : (
          <svg
            viewBox="0 0 24 24"
            className="w-[18px] h-[18px] fill-current"
            aria-hidden="true"
          >
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.77 14.08c-.24.67-1.42 1.29-1.95 1.37-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.17-4.94-4.36-.14-.19-1.18-1.57-1.18-3s.75-2.13 1.01-2.42c.27-.29.58-.36.77-.36.19 0 .39.01.56.01.18 0 .42-.07.66.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.31-.29.48-.15.17-.3.38-.43.51-.14.15-.29.31-.12.6.17.29.76 1.25 1.63 2.02 1.12.99 2.06 1.3 2.35 1.45.29.15.46.12.63-.07.17-.19.73-.85.92-1.14.19-.29.39-.24.66-.14.27.1 1.7.8 1.99.95.29.15.48.22.55.34.07.12.07.7-.17 1.37z" />
          </svg>
        )}
      </button>
    </div>
  );
};
