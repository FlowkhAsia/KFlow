'use client';

import { Bookmark, Film, Home, Tv } from 'lucide-react';
import { motion } from 'motion/react';
import type { NavSection } from './TopNav';

interface MobileFloatingNavProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
}

export default function MobileFloatingNav({
  activeSection,
  onNavigate,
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
      className="pointer-events-none fixed inset-x-4 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex justify-center md:hidden"
    >
      <div className="pointer-events-auto grid w-full max-w-[390px] grid-cols-4 items-center gap-1 rounded-full bg-[#1C1C1E]/78 p-1 backdrop-blur-2xl ring-1 ring-inset ring-white/16 shadow-[0_18px_42px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.18)]">
        {tabs.map(({ id, label, Icon }) => {
          const isActive = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-label={label}
              aria-current={isActive ? 'page' : undefined}
              className="relative flex h-[48px] w-full flex-col items-center justify-center gap-0.5 rounded-full px-1 transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              {isActive && (
                <motion.span
                  layoutId="mobile-floating-nav-pill"
                  transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-white/[0.18] ring-1 ring-inset ring-white/24 shadow-[inset_0_1px_0_rgba(255,255,255,0.26)]"
                />
              )}
              <Icon
                className={`relative z-10 h-[18px] w-[18px] transition-colors duration-150 ${
                  isActive ? 'text-white' : 'text-white/60'
                }`}
                strokeWidth={isActive ? 2.2 : 1.75}
                aria-hidden="true"
              />
              <span
                className={`relative z-10 text-[10px] leading-none tracking-[-0.01em] whitespace-nowrap transition-colors duration-150 ${
                  isActive ? 'font-semibold text-white' : 'font-medium text-white/60'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
