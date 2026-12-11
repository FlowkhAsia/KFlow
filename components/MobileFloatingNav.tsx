'use client';

import { Bookmark, Film, Home, Search, Tv } from 'lucide-react';
import { motion } from 'motion/react';
import type { NavSection } from './TopNav';

interface MobileFloatingNavProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onPrefetchSection?: (section: NavSection) => void;
  onOpenSearch: () => void;
}

export default function MobileFloatingNav({
  activeSection,
  onNavigate,
  onPrefetchSection,
  onOpenSearch,
}: MobileFloatingNavProps) {
  const tabs: {
    id: NavSection;
    label: string;
    Icon: typeof Home;
  }[] = [
    { id: 'discover', label: 'Home', Icon: Home },
    { id: 'series', label: 'Series', Icon: Tv },
    { id: 'movies', label: 'Movies', Icon: Film },
    { id: 'watchlist', label: 'My List', Icon: Bookmark },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="pointer-events-none fixed inset-x-4 bottom-[max(0.85rem,env(safe-area-inset-bottom))] z-40 flex justify-center sm:inset-x-7 md:hidden"
    >
      {/* Full-Width Apple TV Liquid-Glass Floating Capsule */}
      <div className="pointer-events-auto flex w-full max-w-[460px] items-center rounded-full bg-[#1C1C1E]/82 p-1.5 backdrop-blur-2xl ring-1 ring-inset ring-white/16 shadow-[0_18px_42px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.18)]">
        <div className="grid min-w-0 flex-1 grid-cols-4 items-center gap-1">
          {tabs.map(({ id, label, Icon }) => {
            const isActive = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                onTouchStart={() => onPrefetchSection?.(id)}
                onMouseEnter={() => onPrefetchSection?.(id)}
                onFocus={() => onPrefetchSection?.(id)}
                aria-label={label}
                title={label}
                aria-current={isActive ? 'page' : undefined}
                className="relative inline-flex h-[42px] w-full items-center justify-center rounded-full transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
              >
                {isActive && (
                  <motion.span
                    layoutId="mobile-floating-nav-pill"
                    transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white/[0.2] ring-1 ring-inset ring-white/26 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]"
                  />
                )}
                <Icon
                  className={`relative z-10 h-5 w-5 transition-colors duration-150 ${
                    isActive ? 'text-white' : 'text-white/60 hover:text-white/90'
                  }`}
                  strokeWidth={isActive ? 2.2 : 1.85}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>

        <span
          aria-hidden="true"
          className="mx-1 h-5 w-px shrink-0 bg-white/15"
        />

        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search catalog"
          title="Search"
          className="inline-flex h-[42px] w-14 shrink-0 items-center justify-center rounded-full text-white/75 transition-all duration-150 hover:bg-white/[0.12] hover:text-white active:scale-95 sm:w-16 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          <Search className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
