import React from 'react';
import { useSelector } from 'react-redux';

const Preloader = () => {
  const themeMode = useSelector((state) => state.theme?.mode) || localStorage.getItem('theme') || 'light';
  const isDark = themeMode === 'dark';

  // Never overlap or flash over the active startup splash screen
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('splash-active')) {
    return null;
  }

  return (
    <div className={`preloader-overlay ${isDark ? 'dark bg-[#0f172a]' : 'bg-[#f1f5f9]'}`}>
      <div className="preloader-container px-4">
        <div className="flex flex-col items-center gap-3.5">
          {/* Floating Brand Logo - Clean, No Circular Background Glow */}
          <div className="relative flex items-center justify-center w-20 h-20 sm:w-24 sm:h-24 animate-accu-float">
            <img
              src="/logo.webp"
              alt="Accusoft Logo"
              width="84"
              height="84"
              className="w-full h-full object-contain select-none"
            />
            <div className="absolute inset-0 w-full h-full bg-linear-to-r from-transparent via-white/35 dark:via-white/15 to-transparent pointer-events-none animate-accu-shimmer" />
          </div>

          {/* Animated 4-Column Ledger Equalizer Bars */}
          <div aria-hidden="true" className="flex items-end gap-1.5 h-6 px-1">
            {[
              { delay: '0s', darkClass: 'bg-[#0B1B3D] dark:bg-slate-400' },
              { delay: '0.15s', darkClass: 'bg-[#0070F3] dark:bg-[#2E90FA]' },
              { delay: '0.3s', darkClass: 'bg-[#0B1B3D] dark:bg-slate-400' },
              { delay: '0.45s', darkClass: 'bg-[#0070F3] dark:bg-[#2E90FA]' }
            ].map((bar, i) => (
              <span
                key={i}
                style={{ animationDelay: bar.delay }}
                className={`w-1 h-full rounded-xs animate-accu-ledger-bar ${bar.darkClass}`}
              />
            ))}
          </div>

          {/* Brand Wordmark & Pillars */}
          <div className="text-center space-y-1.5 flex flex-col items-center">
            <div className="text-2xl sm:text-3xl font-bold tracking-tight leading-none">
              <span className="text-[#0B1B3D] dark:text-white">Accu</span>
              <span className="text-[#0070F3] dark:text-[#2E90FA]">soft</span>
            </div>

            <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] uppercase text-slate-500 dark:text-slate-400 select-none">
              <span>ACCOUNTS</span>
              <span className="text-[#0070F3] dark:text-[#2E90FA]">•</span>
              <span>EXPENSES</span>
              <span className="text-[#0070F3] dark:text-[#2E90FA]">•</span>
              <span>LEDGER</span>
              <span className="text-[#0070F3] dark:text-[#2E90FA]">•</span>
              <span>REPORTS</span>
            </div>

            {/* Minimalist Thin Progress Bar (2px height) */}
            <div className="w-40 h-0.5 bg-slate-300 dark:bg-slate-800 rounded-full overflow-hidden mt-2 relative">
              <div className="absolute top-0 bottom-0 w-16 rounded-full bg-linear-to-r from-[#0070F3] via-sky-400 to-[#0070F3] animate-accu-indeterminate" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Preloader;
