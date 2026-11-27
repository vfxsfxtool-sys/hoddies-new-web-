import React from 'react';

interface WhatsAppHelplineProps {
  whatsappNumber?: string;
}

const DEFAULT_MESSAGE = encodeURIComponent(
  'Hello ZORVIQUE, I need assistance with my hoodie order.'
);

export const WhatsAppHelpline: React.FC<WhatsAppHelplineProps> = ({
  whatsappNumber = '923084540977',
}) => {
  const cleanDigits = whatsappNumber.replace(/[^\d]/g, '') || '923084540977';
  const href = `https://wa.me/${cleanDigits}?text=${DEFAULT_MESSAGE}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="WhatsApp Helpline"
      className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-full bg-[#111111] text-[#F7F7F5] border border-white/15 shadow-xl hover:bg-[#1E1E1B] hover:scale-[1.02] active:scale-[0.98] transition-all"
    >
      <span className="w-8 h-8 rounded-full bg-[#25D366] text-[#0B1410] inline-flex items-center justify-center shrink-0">
        <svg
          viewBox="0 0 24 24"
          className="w-4 h-4 fill-current"
          aria-hidden="true"
        >
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.77 14.08c-.24.67-1.42 1.29-1.95 1.37-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.17-4.94-4.36-.14-.19-1.18-1.57-1.18-3s.75-2.13 1.01-2.42c.27-.29.58-.36.77-.36.19 0 .39.01.56.01.18 0 .42-.07.66.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.31-.29.48-.15.17-.3.38-.43.51-.14.15-.29.31-.12.6.17.29.76 1.25 1.63 2.02 1.12.99 2.06 1.3 2.35 1.45.29.15.46.12.63-.07.17-.19.73-.85.92-1.14.19-.29.39-.24.66-.14.27.1 1.7.8 1.99.95.29.15.48.22.55.34.07.12.07.7-.17 1.37z" />
        </svg>
      </span>
      <span className="text-[12px] font-semibold tracking-tight text-[#FFFFFF] whitespace-nowrap">
        WhatsApp Helpline
      </span>
    </a>
  );
};
