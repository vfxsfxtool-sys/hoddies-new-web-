import React, { useState } from 'react';
import {
  Info,
  LayoutGrid,
  Menu,
  Search,
  Shirt,
  ShoppingBag,
  Sparkles,
  User,
  X,
} from 'lucide-react';

import { DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import { StoreSettings } from '../lib/types';

export type ActivePage = 'home' | 'shop' | 'account';

interface NavbarProps {
  activePage: ActivePage;
  cartCount: number;
  settings?: StoreSettings;
  onNavigate: (page: ActivePage, sectionId?: string) => void;
  onOpenSearch: () => void;
  onOpenBag: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activePage,
  cartCount,
  settings = DEFAULT_STORE_SETTINGS,
  onNavigate,
  onOpenSearch,
  onOpenBag,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLinkClick = (page: ActivePage, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigate(page, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-[#F7F7F5]/75 backdrop-blur-md backdrop-saturate-150 border-b border-[#111111]/10">
      {settings.announcementActive && settings.announcementText && (
        <div className="w-full bg-[#111111] text-[#F7F7F5] text-center py-1.5 px-4 text-[11px] font-mono tracking-wide">
          {settings.announcementText}
        </div>
      )}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 xl:px-10 h-14 md:h-16 grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-3 backdrop-blur-[6px]">
        {/* Left Navigation Links (Desktop) + Mobile Toggle */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-8 h-8 text-[#111111] bg-[#FFFFFF]/88 border border-[#111111]/12 hover:bg-[#FFFFFF] rounded-full shadow-xs transition-colors shrink-0"
          >
            {mobileMenuOpen ? (
              <X className="w-4 h-4" strokeWidth={2.2} />
            ) : (
              <Menu className="w-4 h-4" strokeWidth={2.2} />
            )}
          </button>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1.5 xl:gap-2">
            <button
              type="button"
              onClick={() => handleLinkClick('shop')}
              aria-label="Shop"
              className={`inline-flex items-center gap-1 xl:gap-1.5 px-2.5 py-1.5 xl:px-3 text-[12px] xl:text-[13px] font-semibold tracking-tight rounded-full border transition-all whitespace-nowrap shrink-0 shadow-xs ${
                activePage === 'shop'
                  ? 'bg-[#111111] text-[#F7F7F5] border-[#111111]'
                  : 'bg-[#FFFFFF]/88 text-[#111111] border-[#111111]/12 hover:bg-[#FFFFFF] hover:border-[#111111]/30'
              }`}
            >
              <Shirt className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
              <span className="hidden lg:inline">Shop</span>
            </button>
            <button
              type="button"
              onClick={() => handleLinkClick('home', 'collections')}
              aria-label="Collections"
              className="inline-flex items-center gap-1 xl:gap-1.5 px-2.5 py-1.5 xl:px-3 text-[12px] xl:text-[13px] font-semibold tracking-tight rounded-full bg-[#FFFFFF]/88 text-[#111111] border border-[#111111]/12 hover:bg-[#FFFFFF] hover:border-[#111111]/30 transition-all whitespace-nowrap shrink-0 shadow-xs"
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
              <span className="hidden lg:inline">Collections</span>
            </button>
            <button
              type="button"
              onClick={() => handleLinkClick('home', 'new-arrivals')}
              aria-label="New Arrivals"
              className="inline-flex items-center gap-1 xl:gap-1.5 px-2.5 py-1.5 xl:px-3 text-[12px] xl:text-[13px] font-semibold tracking-tight rounded-full bg-[#FFFFFF]/88 text-[#111111] border border-[#111111]/12 hover:bg-[#FFFFFF] hover:border-[#111111]/30 transition-all whitespace-nowrap shrink-0 shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
              <span className="hidden lg:inline">New Arrivals</span>
            </button>
            <button
              type="button"
              onClick={() => handleLinkClick('home', 'craftsmanship')}
              aria-label="About"
              className="inline-flex items-center gap-1 xl:gap-1.5 px-2.5 py-1.5 xl:px-3 text-[12px] xl:text-[13px] font-semibold tracking-tight rounded-full bg-[#FFFFFF]/88 text-[#111111] border border-[#111111]/12 hover:bg-[#FFFFFF] hover:border-[#111111]/30 transition-all whitespace-nowrap shrink-0 shadow-xs"
            >
              <Info className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
              <span className="hidden lg:inline">About</span>
            </button>
          </nav>
        </div>

        {/* Center Brand Wordmark */}
        <div className="flex justify-center shrink-0">
          <button
            type="button"
            onClick={() => handleLinkClick('home')}
            className="font-display text-[14px] sm:text-lg md:text-[21px] font-extrabold tracking-[0.08em] sm:tracking-[0.14em] text-[#111111] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#111111]"
          >
            {settings.brandName || 'ZORVIQUE'}
          </button>
        </div>

        {/* Right Actions: Search, Account, Shopping Bag */}
        <div className="flex items-center justify-end gap-1 sm:gap-2 xl:gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search hoodies"
            className="inline-flex items-center justify-center gap-1.5 text-[12px] xl:text-[13px] font-semibold text-[#111111] bg-[#FFFFFF]/88 border border-[#111111]/12 hover:bg-[#FFFFFF] hover:border-[#111111]/30 w-7 h-7 sm:w-9 sm:h-9 lg:w-auto lg:h-auto lg:px-2.5 xl:px-3 lg:py-1.5 rounded-full shadow-xs transition-all whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" strokeWidth={2.2} />
            <span className="hidden lg:inline">Search</span>
          </button>

          <button
            type="button"
            onClick={() => handleLinkClick('account')}
            aria-label="Account and orders"
            className={`inline-flex items-center justify-center gap-1.5 text-[12px] xl:text-[13px] font-semibold w-7 h-7 sm:w-9 sm:h-9 lg:w-auto lg:h-auto lg:px-2.5 xl:px-3 lg:py-1.5 rounded-full border shadow-xs transition-all whitespace-nowrap shrink-0 ${
              activePage === 'account'
                ? 'bg-[#111111] text-[#F7F7F5] border-[#111111]'
                : 'bg-[#FFFFFF]/88 text-[#111111] border-[#111111]/12 hover:bg-[#FFFFFF] hover:border-[#111111]/30'
            }`}
          >
            <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" strokeWidth={2.2} />
            <span className="hidden lg:inline">Account</span>
          </button>

          <button
            type="button"
            onClick={onOpenBag}
            aria-label={`Shopping bag with ${cartCount} items`}
            className="inline-flex items-center gap-1 sm:gap-1.5 text-[12px] xl:text-[13px] font-semibold text-[#111111] bg-[#FFFFFF]/88 border border-[#111111]/12 hover:bg-[#FFFFFF] hover:border-[#111111]/30 px-1.5 py-1 sm:px-2.5 sm:py-1.5 rounded-full shadow-xs transition-all whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" strokeWidth={2.2} />
            <span className="hidden sm:inline">Bag</span>
            <span className="font-mono text-[11px] sm:text-xs tabular-nums bg-[#111111] text-[#F7F7F5] px-1.5 py-0.5 rounded-full min-w-[18px] sm:min-w-[20px] text-center leading-none">
              {cartCount}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#E5E5DF] bg-[#F7F7F5] px-5 py-4 space-y-1">
          <button
            type="button"
            onClick={() => handleLinkClick('shop')}
            className="block w-full text-left py-2.5 text-sm font-medium text-[#111111] border-b border-[#E5E5DF]/70"
          >
            Shop All Hoodies
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('home', 'collections')}
            className="block w-full text-left py-2.5 text-sm font-medium text-[#111111] border-b border-[#E5E5DF]/70"
          >
            Collections
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('home', 'new-arrivals')}
            className="block w-full text-left py-2.5 text-sm font-medium text-[#111111] border-b border-[#E5E5DF]/70"
          >
            New Arrivals
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('home', 'craftsmanship')}
            className="block w-full text-left py-2.5 text-sm font-medium text-[#111111]"
          >
            About & Faisalabad Mills
          </button>
        </div>
      )}
    </header>
  );
};
