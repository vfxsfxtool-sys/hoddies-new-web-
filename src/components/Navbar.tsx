import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';

import { DEFAULT_STORE_SETTINGS } from '../lib/catalog';
import { normalizeNavigationMenu, sanitizeSafeUrl } from '../lib/marketing';
import { HoodieCategory, NavMenuItem, StoreSettings } from '../lib/types';
import { AnnouncementTicker } from './AnnouncementTicker';

export type ActivePage = 'home' | 'shop' | 'account';

interface NavbarProps {
  activePage: ActivePage;
  cartCount: number;
  settings?: StoreSettings;
  announcementReady?: boolean;
  onNavigate: (page: ActivePage, sectionId?: string) => void;
  onSelectCategory?: (category: HoodieCategory | 'All') => void;
  onOpenSearch: () => void;
  onOpenBag: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activePage,
  cartCount,
  settings = DEFAULT_STORE_SETTINGS,
  announcementReady = true,
  onNavigate,
  onSelectCategory,
  onOpenSearch,
  onOpenBag,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  const menuItems = useMemo(
    () => normalizeNavigationMenu(settings.navigationMenu).filter((item) => item.enabled),
    [settings.navigationMenu]
  );

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const handleLinkClick = (page: ActivePage, sectionId?: string) => {
    setMenuOpen(false);
    onNavigate(page, sectionId);
  };

  const handleMenuItemClick = (item: NavMenuItem) => {
    setMenuOpen(false);
    if (item.type === 'page') {
      const targetPage: ActivePage =
        item.target === 'shop' || item.target === 'account' ? item.target : 'home';
      if (targetPage === 'shop' && onSelectCategory) {
        onSelectCategory('All');
      } else {
        onNavigate(targetPage);
      }
      return;
    }
    if (item.type === 'category') {
      const cat = (item.target || 'All') as HoodieCategory | 'All';
      if (onSelectCategory) {
        onSelectCategory(cat);
      } else {
        onNavigate('shop');
      }
      return;
    }
    if (item.type === 'url') {
      const safe = sanitizeSafeUrl(item.target);
      if (!safe) return;
      if (safe.startsWith('#')) {
        onNavigate('home', safe.slice(1));
      } else if (/^https?:\/\//i.test(safe)) {
        window.open(safe, '_blank', 'noopener,noreferrer');
      } else {
        window.location.assign(safe);
      }
      return;
    }
    onNavigate('home', item.target || 'new-arrivals');
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-[#FFFFFF] border-b border-[#E5E5E5]">
        <AnnouncementTicker settings={settings} ready={announcementReady} />
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 xl:px-10 h-14 md:h-16 grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-3">
          {/* Left: Hamburger Menu Button */}
          <div className="flex items-center justify-start min-w-0">
            <button
              type="button"
              data-testid="navbar-menu-button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              className="inline-flex items-center justify-center w-9 h-9 text-[#0A0A0A] hover:text-[#6B6B6B] bg-[#FFFFFF] border border-[#E5E5E5] hover:border-[#0A0A0A] rounded-full transition-colors shrink-0"
            >
              {menuOpen ? (
                <X className="w-4 h-4" strokeWidth={2} />
              ) : (
                <Menu className="w-4 h-4" strokeWidth={2} />
              )}
            </button>
          </div>

          {/* Center: Brand Logo (Centered on both mobile 32px & desktop 40px, transparent background) */}
          <div className="flex items-center justify-center shrink-0">
            <button
              type="button"
              onClick={() => handleLinkClick('home')}
              aria-label={`${settings.brandName || 'ZORVIQUE'} Home`}
              className="inline-flex items-center justify-center shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0A0A0A] transition-opacity hover:opacity-75"
            >
              <img
                src="/brand/zorvique-logo-transparent.png"
                alt={settings.brandName || 'ZORVIQUE'}
                className="h-[32px] md:h-[40px] w-auto object-contain block"
              />
            </button>
          </div>

          {/* Right Actions: Search, Account, Shopping Bag */}
          <div className="flex items-center justify-end gap-1 sm:gap-2 xl:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search hoodies"
              className="inline-flex items-center justify-center gap-1.5 text-[12px] xl:text-[13px] font-semibold text-[#0A0A0A] hover:text-[#6B6B6B] bg-[#FFFFFF] border border-[#E5E5E5] hover:border-[#0A0A0A] w-8 h-8 sm:w-9 sm:h-9 lg:w-auto lg:h-auto lg:px-2.5 xl:px-3 lg:py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" strokeWidth={2} />
              <span className="hidden lg:inline">Search</span>
            </button>

            <button
              type="button"
              onClick={() => handleLinkClick('account')}
              aria-label="Account and orders"
              className={`inline-flex items-center justify-center gap-1.5 text-[12px] xl:text-[13px] font-semibold w-8 h-8 sm:w-9 sm:h-9 lg:w-auto lg:h-auto lg:px-2.5 xl:px-3 lg:py-1.5 rounded-full border transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'account'
                  ? 'bg-[#0A0A0A] text-[#FFFFFF] border-[#0A0A0A]'
                  : 'bg-[#FFFFFF] text-[#0A0A0A] border-[#E5E5E5] hover:text-[#6B6B6B] hover:border-[#0A0A0A]'
              }`}
            >
              <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" strokeWidth={2} />
              <span className="hidden lg:inline">Account</span>
            </button>

            <button
              type="button"
              onClick={onOpenBag}
              aria-label={`Shopping bag with ${cartCount} items`}
              className="inline-flex items-center gap-1 sm:gap-1.5 text-[12px] xl:text-[13px] font-semibold text-[#0A0A0A] hover:text-[#6B6B6B] bg-[#FFFFFF] border border-[#E5E5E5] hover:border-[#0A0A0A] px-1.5 py-1 sm:px-2.5 sm:py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" strokeWidth={2} />
              <span className="hidden sm:inline">Bag</span>
              <span className="font-mono text-[11px] sm:text-xs tabular-nums bg-[#0A0A0A] text-[#FFFFFF] px-1.5 py-0.5 rounded-full min-w-[18px] sm:min-w-[20px] text-center leading-none">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Slide-out Navigation Drawer (All Devices: Mobile + Laptop/Desktop) */}
      {menuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Store navigation menu"
          data-testid="navbar-menu-drawer"
          className="fixed inset-0 z-50 flex"
        >
          <div
            onClick={() => setMenuOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity"
          />
          <aside className="relative z-10 w-[min(86vw,340px)] h-full bg-[#FFFFFF] border-r border-[#E5E5E5] shadow-2xl flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
                <button
                  type="button"
                  onClick={() => handleLinkClick('home')}
                  aria-label={`${settings.brandName || 'ZORVIQUE'} Home`}
                  className="inline-flex items-center gap-2.5"
                >
                  <img
                    src="/brand/zorvique-logo-transparent.png"
                    alt={settings.brandName || 'ZORVIQUE'}
                    className="h-7 w-auto object-contain block"
                  />
                  <span className="font-display text-[15px] font-extrabold tracking-[0.14em] text-[#0A0A0A]">
                    {settings.brandName || 'ZORVIQUE'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="w-8 h-8 rounded-full bg-[#FFFFFF] border border-[#E5E5E5] text-[#0A0A0A] hover:text-[#6B6B6B] hover:border-[#0A0A0A] inline-flex items-center justify-center transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <nav aria-label="Main menu" className="px-4 py-4 space-y-1">
                {menuItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMenuItemClick(item)}
                    className="group flex items-center justify-between gap-3 w-full text-left px-3.5 py-3 rounded-xl hover:bg-[#F5F5F5] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-[#0A0A0A] group-hover:text-[#6B6B6B] truncate transition-colors">
                        {item.label}
                      </p>
                      {item.subtitle && (
                        <p className="text-[11.5px] text-[#6B6B6B] truncate mt-0.5">
                          {item.subtitle}
                        </p>
                      )}
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#6B6B6B] group-hover:text-[#0A0A0A] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                ))}
              </nav>
            </div>

            <div className="p-5 border-t border-[#E5E5E5] space-y-2.5 bg-[#FAFAFA]">
              <button
                type="button"
                onClick={() => handleLinkClick('account')}
                className="flex items-center justify-between w-full px-4 py-2.5 rounded-full bg-[#FFFFFF] border border-[#E5E5E5] text-[13px] font-semibold text-[#0A0A0A] hover:border-[#0A0A0A] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <User className="w-4 h-4" />
                  My Account &amp; Orders
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <p className="text-[11px] text-[#6B6B6B] text-center">
                {settings.heroOriginLine1} {settings.heroOriginLine2}
              </p>
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
