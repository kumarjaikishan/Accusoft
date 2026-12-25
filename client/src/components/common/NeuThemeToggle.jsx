import React from "react";
import { Sun, Moon } from "lucide-react";

const NeuThemeToggle = ({ isDark, onToggle, className = "" }) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={onToggle}
      className={`neu-theme-track relative inline-flex items-center w-[58px] h-[30px] p-[3px] rounded-full cursor-pointer shrink-0 select-none transition-all duration-300 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/70 focus-visible:ring-offset-1 ${className}`}
    >
      <span
        className={`neu-theme-thumb relative flex items-center justify-center w-6 h-6 rounded-full transition-transform duration-300 ${
          isDark ? "translate-x-[28px]" : "translate-x-0"
        }`}
      >
        {isDark ? (
          <Moon className="w-3.5 h-3.5 text-slate-100" strokeWidth={2.1} />
        ) : (
          <Sun className="w-3.5 h-3.5 text-slate-800" strokeWidth={2.1} />
        )}
      </span>
    </button>
  );
};

export default NeuThemeToggle;
