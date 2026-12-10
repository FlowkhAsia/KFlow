'use client';

import { Bookmark, Film, Home, Search, Settings, Tv } from 'lucide-react';
import { motion } from 'motion/react';

export type NavSection = 'discover' | 'series' | 'movies' | 'popular' | 'watchlist';

interface TopNavProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  isSettingsOpen?: boolean;
}

export default function TopNav({
  activeSection,
  onNavigate,
  onOpenSearch,
  onOpenSettings,
  isSettingsOpen = false,
}: TopNavProps) {
  const navItems: { id: NavSection; label: string; Icon: typeof Home }[] = [
    { id: 'discover', label: 'Home', Icon: Home },
    { id: 'series', label: 'Series', Icon: Tv },
    { id: 'movies', label: 'Movies', Icon: Film },
    { id: 'watchlist', label: 'My List', Icon: Bookmark },
  ];

  return (
    <header className="pointer-events-none fixed top-0 inset-x-0 z-40">
      <div className="relative mx-auto flex max-w-[1800px] items-center justify-between gap-6 px-4 py-2.5 sm:px-7 md:px-10 md:py-4 lg:gap-8 lg:px-12 xl:px-14 2xl:px-16">
        {/* Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('discover')}
          className="pointer-events-auto font-display text-xl md:text-2xl font-bold tracking-tight text-[#E50914] drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E50914] rounded-sm"
        >
          KFLOW
        </button>

        {/* Apple TV Liquid Glass Centered Capsule */}
        <nav
          aria-label="Primary"
          className="pointer-events-auto hidden md:flex md:absolute md:left-1/2 md:-translate-x-1/2 items-center gap-0.5 rounded-full bg-[#1C1C1E]/65 p-1.5 backdrop-blur-2xl ring-1 ring-inset ring-white/15 shadow-[0_12px_36px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.16)]"
        >
          {navItems.map(({ id, label, Icon }) => {
            const isActive = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative inline-flex items-center justify-center rounded-full px-4 py-1.5 text-[14px] tracking-[-0.01em] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                  isActive
                    ? 'font-semibold text-[#111111]'
                    : 'font-semibold text-white/75 hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="desktop-appletv-nav-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.25)]"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  {isActive && (
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={2.1} aria-hidden="true" />
                  )}
                  <span>{label}</span>
                </span>
              </button>
            );
          })}

          <span
            aria-hidden="true"
            className="mx-1.5 h-5 w-px shrink-0 bg-white/16"
          />

          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search catalog"
            title="Search"
            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-full text-white/80 transition-all duration-150 hover:bg-white/[0.12] hover:text-white active:scale-95 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <Search className="h-[17px] w-[17px]" strokeWidth={1.9} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings"
            aria-expanded={isSettingsOpen}
            className={`inline-flex h-[34px] w-[34px] items-center justify-center rounded-full transition-all duration-150 active:scale-95 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
              isSettingsOpen
                ? 'bg-white text-[#111111] shadow-[0_2px_10px_rgba(0,0,0,0.25)]'
                : 'text-white/80 hover:bg-white/[0.12] hover:text-white'
            }`}
          >
            <Settings className="h-[17px] w-[17px]" strokeWidth={1.9} aria-hidden="true" />
          </button>
        </nav>

        {/* Mobile Top Bar Search & Settings Actions */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0 md:hidden">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search catalog"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#1C1C1E]/65 px-4 text-[13px] font-medium text-white/90 backdrop-blur-2xl ring-1 ring-inset ring-white/15 shadow-[0_12px_36px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-150 hover:bg-white/20 hover:text-white hover:ring-white/28 active:scale-[0.97] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Search className="h-3.5 w-3.5 text-white/85" aria-hidden="true" />
            <span>Search</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings"
            aria-expanded={isSettingsOpen}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-2xl ring-1 ring-inset shadow-[0_12px_36px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-150 active:scale-[0.97] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              isSettingsOpen
                ? 'bg-white text-[#111111] ring-white/40'
                : 'bg-[#1C1C1E]/65 text-white/90 ring-white/15 hover:bg-white/20 hover:text-white hover:ring-white/28'
            }`}
          >
            <Settings className="h-[17px] w-[17px]" strokeWidth={1.9} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
