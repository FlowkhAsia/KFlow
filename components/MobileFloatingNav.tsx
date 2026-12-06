'use client';

import { Bookmark, Film, Flame, Home, Tv } from 'lucide-react';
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
    { id: 'popular', label: 'Popular', Icon: Flame },
    { id: 'watchlist', label: 'My List', Icon: Bookmark },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="pointer-events-none fixed inset-x-4 bottom-[max(0.875rem,env(safe-area-inset-bottom))] z-40 flex justify-center md:hidden"
    >
      <div className="pointer-events-auto grid w-full max-w-[460px] grid-cols-5 items-center gap-1 rounded-full bg-[#161618]/82 p-1.5 backdrop-blur-2xl ring-1 ring-inset ring-white/16 shadow-[0_18px_42px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.16)]">
        {tabs.map(({ id, label, Icon }) => {
          const isActive = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-label={label}
              title={label}
              aria-current={isActive ? 'page' : undefined}
              className="relative flex h-11 w-full items-center justify-center rounded-full transition-transform duration-150 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              {isActive && (
                <motion.span
                  layoutId="mobile-floating-nav-pill"
                  transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-white/16 ring-1 ring-inset ring-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                />
              )}
              <Icon
                className={`relative z-10 h-[21px] w-[21px] transition-all duration-150 ${
                  isActive ? 'scale-105 text-white' : 'text-[#8E8E93] hover:text-white/85'
                }`}
                strokeWidth={isActive ? 2.2 : 1.75}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
    </nav>
  );
}
