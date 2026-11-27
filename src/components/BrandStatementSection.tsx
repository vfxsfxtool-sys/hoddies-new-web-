import React from 'react';
import { DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import { StoreSettings } from '../lib/types';
import { SafeImage } from './SafeImage';

interface BrandStatementSectionProps {
  settings?: StoreSettings;
}

export const BrandStatementSection: React.FC<BrandStatementSectionProps> = ({
  settings = DEFAULT_STORE_SETTINGS,
}) => {
  return (
    <section
      aria-label="ZORVIQUE brand philosophy"
      className="w-full bg-[#F7F7F5] py-16 md:py-24 px-5 md:px-10 border-b border-[#E5E5DF]"
    >
      <div className="max-w-[1040px] mx-auto text-center">
        <h2 className="font-display font-semibold text-[#111111] tracking-[-0.025em] leading-[1.22] text-[clamp(1.75rem,3.6vw,3.15rem)] text-balance">
          <span>Designed for </span>
          <span className="inline-block align-middle mx-1.5 w-16 h-9 md:w-24 md:h-12 rounded-full overflow-hidden border border-[#DCDCD5] bg-[#EAEAE4]">
            <SafeImage
              src={settings.brandStatementImage1}
              alt="ZORVIQUE chalk hoodie worn in Lahore"
              className="w-full h-full object-cover object-top"
            />
          </span>
          <span> everyday movement.</span>
          <br className="hidden sm:inline" />
          <span> Made to </span>
          <span className="inline-block align-middle mx-1.5 w-16 h-9 md:w-24 md:h-12 rounded-full overflow-hidden border border-[#DCDCD5] bg-[#EAEAE4]">
            <SafeImage
              src={settings.brandStatementImage2}
              alt="ZORVIQUE olive hoodie worn on plaza walk"
              className="w-full h-full object-cover object-top"
            />
          </span>
          <span> stay timeless.</span>
        </h2>
      </div>
    </section>
  );
};
