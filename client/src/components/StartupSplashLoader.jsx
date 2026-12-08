import { useEffect, useRef, useState } from 'react';

/**
 * Accusoft preloader – "the ledger balances".
 *
 * Concept: a double-entry expense ledger writes itself, the debits and credits
 * count up to the same total, the page is stamped "Balanced", and the brand
 * emblem is then sealed inside an engraved banknote rosette before it glides
 * into the element marked data-brand-logo="true".
 *
 * Sequence (~3.5s + 0.7s flight):
 *  0.1s  Ledger sheet outline draws in gold hairline over a faint accounting grid
 *  0.5s  Heading rule, column heads and the Dr / Cr divider draw
 *  0.7s  Debit entries are written one by one, amounts counting up
 *  1.2s  Credit entries follow
 *  1.6s  Totals count up, double rules draw under both columns
 *  2.1s  "Balanced" is stamped; totals warm to gold
 *  2.2s  Ledger recedes; guilloche seal engraves itself, coin-milled edge appears
 *  2.35s Emblem materialises in the seal, wordmark unfolds
 *  3.5s  Emblem flies to the visible [data-brand-logo="true"] element
 */

// 320 x 220 ledger drawing space
const PAGE = 'M 16 10 L 304 10 Q 312 10 312 18 L 312 204 Q 312 212 304 212 L 16 212 Q 8 212 8 204 L 8 18 Q 8 10 16 10 Z';

const DEBITS = [
  { label: 'Rent', amount: 1200, y: 80, delay: 0.7 },
  { label: 'Software', amount: 349, y: 100, delay: 0.85 },
  { label: 'Travel', amount: 612.5, y: 120, delay: 1.0 },
  { label: 'Supplies', amount: 88.5, y: 140, delay: 1.15 },
];

const CREDITS = [
  { label: 'Bank account', amount: 1800, y: 80, delay: 1.2 },
  { label: 'Company card', amount: 450, y: 100, delay: 1.35 },
];

const TOTAL = 2250;

const FLIGHT_MS = 700;
const EXIT_AT_MS = 3500;
const WORD = 'Accusoft';

const SPECKS = [
  { l: '12%', t: '70%', s: 2, d: 0.0, dur: 5.2 },
  { l: '24%', t: '84%', s: 1.5, d: 1.2, dur: 6.0 },
  { l: '38%', t: '78%', s: 1.5, d: 0.6, dur: 5.6 },
  { l: '63%', t: '82%', s: 2, d: 1.8, dur: 6.4 },
  { l: '78%', t: '74%', s: 1.5, d: 0.3, dur: 5.8 },
  { l: '88%', t: '86%', s: 2, d: 1.0, dur: 6.2 },
];

/* ---------- Guilloche rosette (banknote engraving) ---------- */
const rosette = (cx, cy, base, amp, k, phase, steps = 260) => {
  let d = '';
  for (let i = 0; i <= steps; i += 1) {
    const th = (i / steps) * Math.PI * 2;
    const r = base + amp * Math.sin(k * th + phase);
    const x = cx + r * Math.cos(th);
    const y = cy + r * Math.sin(th);
    d += `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)} `;
  }
  return `${d}Z`;
};

const ROSETTE_PATHS = Array.from({ length: 12 }, (_, i) =>
  rosette(100, 100, 54, 8, 14, (i * Math.PI) / 12)
);

const MILLING = Array.from({ length: 84 }, (_, i) => {
  const a = (i / 84) * Math.PI * 2;
  const long = i % 6 === 0;
  const r1 = 72;
  const r2 = long ? 78 : 75.5;
  return {
    x1: 100 + r1 * Math.cos(a),
    y1: 100 + r1 * Math.sin(a),
    x2: 100 + r2 * Math.cos(a),
    y2: 100 + r2 * Math.sin(a),
    long,
  };
});

const fmt = (n) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* Counts an SVG <text> up from 0.00 without re-rendering the tree */
const Amount = ({ to, delay = 0, duration = 750, x, y, anchor = 'end', className = '' }) => {
  const ref = useRef(null);

  useEffect(() => {
    let raf;
    let start = 0;
    const tick = (now) => {
      if (!start) start = now;
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      if (ref.current) ref.current.textContent = fmt(to * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    const t = setTimeout(() => {
      raf = requestAnimationFrame(tick);
    }, delay * 1000);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, [to, delay, duration]);

  return (
    <text ref={ref} x={x} y={y} textAnchor={anchor} className={`ac-num ${className}`}>
      0.00
    </text>
  );
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const StartupSplashLoader = ({ onComplete }) => {
  const [exiting, setExiting] = useState(false);
  const [unmounted, setUnmounted] = useState(prefersReducedMotion);
  const [flightStyle, setFlightStyle] = useState(null);

  const logoRef = useRef(null);
  const targetLogoRef = useRef(null);
  const hasTriggeredExit = useRef(false);
  const timers = useRef([]);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const restoreTarget = () => {
    if (targetLogoRef.current) targetLogoRef.current.style.opacity = '1';
  };

  const triggerExit = () => {
    if (hasTriggeredExit.current) return;
    hasTriggeredExit.current = true;

    const logoEl = logoRef.current;
    const candidates = Array.from(document.querySelectorAll('[data-brand-logo="true"]'));
    const targetEl = candidates.find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0;
    });

    if (logoEl) {
      const startRect = logoEl.getBoundingClientRect();
      const targetRect = targetEl?.getBoundingClientRect();

      if (targetEl && targetRect && targetRect.width > 0 && targetRect.height > 0) {
        targetLogoRef.current = targetEl;
        targetEl.style.transition = 'opacity 150ms ease';
        targetEl.style.opacity = '0';

        const dx = targetRect.left + targetRect.width / 2 - (startRect.left + startRect.width / 2);
        const dy = targetRect.top + targetRect.height / 2 - (startRect.top + startRect.height / 2);
        const scale = targetRect.width / startRect.width;

        setFlightStyle({
          transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`,
          opacity: 1,
        });
      } else {
        const dx = 36 - (startRect.left + startRect.width / 2);
        const dy = 36 - (startRect.top + startRect.height / 2);
        setFlightStyle({
          transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.42)`,
          opacity: 0,
        });
      }
    }

    setExiting(true);

    timers.current.push(
      setTimeout(() => {
        restoreTarget();
        setUnmounted(true);
        onCompleteRef.current?.();
      }, FLIGHT_MS + 20)
    );
  };

  useEffect(() => {
    if (prefersReducedMotion()) {
      onCompleteRef.current?.();
      return undefined;
    }

    timers.current.push(setTimeout(triggerExit, EXIT_AT_MS));

    return () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      restoreTarget();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (unmounted) return null;

  const fade = exiting ? 'opacity-0' : 'opacity-100';

  return (
    <div
      aria-label="Loading Accusoft"
      role="status"
      className="fixed inset-0 flex flex-col items-center justify-center overflow-hidden select-none pointer-events-none"
      style={{ zIndex: 9999 }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,400;1,500&display=swap');

        .ac-root {
          --ink: #070b14;
          --gold: #d6b36a;
          --gold-hi: #f3e0a6;
          --ivory: #ece5d3;
          --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
          --ease-io: cubic-bezier(0.65, 0, 0.35, 1);
          font-family: 'Cormorant Garamond', 'Iowan Old Style', Georgia, serif;
        }

        /* ---------- Atmosphere ---------- */
        @keyframes acGridIn { 0% { opacity: 0; transform: scale(1.06); } 100% { opacity: 1; transform: scale(1); } }
        .ac-grid {
          opacity: 0;
          background-image:
            linear-gradient(rgba(214,179,106,0.05) 1px, transparent 1px),
            linear-gradient(90deg, rgba(214,179,106,0.05) 1px, transparent 1px);
          background-size: 36px 36px;
          background-position: center;
          -webkit-mask-image: radial-gradient(circle at 50% 46%, #000 0%, transparent 64%);
                  mask-image: radial-gradient(circle at 50% 46%, #000 0%, transparent 64%);
          animation: acGridIn 1.4s var(--ease-out) forwards;
        }
        @keyframes acRise {
          0%   { opacity: 0; transform: translateY(0); }
          25%  { opacity: 0.75; }
          100% { opacity: 0; transform: translateY(-90px); }
        }
        .ac-speck {
          position: absolute; border-radius: 9999px; background: var(--gold-hi);
          box-shadow: 0 0 6px rgba(214,179,106,0.8);
          opacity: 0; animation: acRise 5.5s ease-out infinite;
        }

        /* ---------- Drawn strokes (pathLength = 1) ---------- */
        @keyframes acStroke { to { stroke-dashoffset: 0; } }
        .ac-stroke { stroke-dasharray: 1; stroke-dashoffset: 1; }
        .ac-page-line  { animation: acStroke 1000ms var(--ease-io) 0.1s forwards; }
        .ac-head-rule  { animation: acStroke 600ms var(--ease-io) 0.5s forwards; }
        .ac-divider    { animation: acStroke 700ms var(--ease-io) 0.6s forwards; }
        .ac-total-rule { animation: acStroke 450ms var(--ease-io) 1.55s forwards; }
        .ac-dbl-a      { animation: acStroke 450ms var(--ease-io) 1.85s forwards; }
        .ac-dbl-b      { animation: acStroke 450ms var(--ease-io) 1.97s forwards; }

        @keyframes acPaperIn { 0% { opacity: 0; } 100% { opacity: 1; } }
        .ac-paper { opacity: 0; animation: acPaperIn 0.9s var(--ease-out) 0.2s forwards; }

        /* ---------- Ledger text ---------- */
        .ac-ledger text {
          font-family: 'Cormorant Garamond', 'Iowan Old Style', Georgia, serif;
          fill: var(--ivory);
        }
        .ac-title { font-size: 15px; font-style: italic; font-weight: 500; letter-spacing: 0.04em; }
        .ac-colhead { font-size: 11px; font-style: italic; fill: rgba(214,179,106,0.85) !important; letter-spacing: 0.08em; }
        .ac-label { font-size: 12.5px; font-weight: 500; fill: rgba(236,229,211,0.82) !important; }
        .ac-num { font-size: 13px; font-weight: 600; font-variant-numeric: lining-nums tabular-nums; }
        .ac-totlabel { font-size: 12px; font-style: italic; fill: rgba(214,179,106,0.9) !important; }

        @keyframes acFadeIn { 0% { opacity: 0; } 100% { opacity: 1; } }
        .ac-fadein { opacity: 0; animation: acFadeIn 0.6s var(--ease-out) forwards; }

        @keyframes acWrite {
          0%   { opacity: 0; transform: translateX(-6px); clip-path: inset(0 100% 0 0); }
          100% { opacity: 1; transform: translateX(0);    clip-path: inset(0 0 0 0); }
        }
        .ac-row { opacity: 0; animation: acWrite 0.55s var(--ease-out) forwards; }

        @keyframes acWarm { 0% { fill: var(--ivory); } 100% { fill: var(--gold-hi); } }
        .ac-total-num { animation: acWarm 0.6s ease 2.15s forwards; }

        /* Balanced stamp */
        @keyframes acStamp {
          0%   { opacity: 0; transform: scale(1.5) rotate(-4deg); }
          60%  { opacity: 1; transform: scale(0.96) rotate(-4deg); }
          100% { opacity: 1; transform: scale(1) rotate(-4deg); }
        }
        .ac-stamp {
          opacity: 0;
          transform-box: fill-box; transform-origin: center;
          animation: acStamp 0.5s var(--ease-out) 2.1s forwards;
        }

        /* Ledger recedes behind the seal */
        @keyframes acPageDim {
          0%   { opacity: 1; filter: blur(0); transform: scale(1); }
          100% { opacity: 0.1; filter: blur(1.5px); transform: scale(0.94); }
        }
        .ac-page-wrap { animation: acPageDim 0.9s var(--ease-io) 2.25s forwards; }

        /* ---------- Halo ---------- */
        @keyframes acHalo { 0% { opacity: 0; transform: scale(0.6); } 100% { opacity: 1; transform: scale(1); } }
        .ac-halo {
          opacity: 0;
          background: radial-gradient(circle, rgba(214,179,106,0.2) 0%, rgba(0,112,243,0.09) 42%, transparent 68%);
          animation: acHalo 1.1s var(--ease-out) 2.2s forwards;
        }

        /* ---------- Seal ---------- */
        .ac-rose { animation: acStroke 900ms var(--ease-io) forwards; }
        .ac-ring { animation: acStroke 900ms var(--ease-io) 2.2s forwards; }
        @keyframes acSpin { to { transform: rotate(360deg); } }
        .ac-spin { transform-origin: 100px 100px; animation: acSpin 60s linear infinite; }
        @keyframes acTick { 0% { opacity: 0; } 100% { opacity: 1; } }
        .ac-tick { opacity: 0; animation: acTick 0.5s ease forwards; }

        /* ---------- Emblem ---------- */
        @keyframes acLogoIn {
          0%   { opacity: 0; transform: scale(0.8); filter: blur(6px); }
          100% { opacity: 1; transform: scale(1);   filter: blur(0); }
        }
        .ac-logo-in { opacity: 0; animation: acLogoIn 0.8s var(--ease-out) 2.35s forwards; }

        /* ---------- Wordmark ---------- */
        @keyframes acLetter { 0% { opacity: 0; transform: translateY(105%); } 100% { opacity: 1; transform: translateY(0); } }
        .ac-letter { display: inline-block; opacity: 0; animation: acLetter 0.6s var(--ease-out) forwards; }
        @keyframes acTag { 0% { opacity: 0; letter-spacing: 0.12em; } 100% { opacity: 1; letter-spacing: 0.04em; } }
        .ac-tag { opacity: 0; animation: acTag 0.9s var(--ease-out) 2.9s forwards; }

        @keyframes acHairline { 0% { transform: scaleX(0); } 100% { transform: scaleX(1); } }
        @keyframes acShine { 0% { transform: translateX(-120%); } 100% { transform: translateX(380%); } }
        .ac-hairline { transform-origin: center; transform: scaleX(0); animation: acHairline 1s var(--ease-io) 2.5s forwards; }
        .ac-shine { transform: translateX(-120%); animation: acShine 1s var(--ease-io) 2.9s forwards; }
      `}</style>

      {/* Backdrop */}
      <div
        className={`ac-root absolute inset-0 transition-opacity duration-[650ms] ${exiting ? 'opacity-0' : 'opacity-100 pointer-events-auto'
          }`}
        style={{
          backgroundColor: '#070b14',
          backgroundImage:
            'radial-gradient(circle at 50% 46%, rgba(0,112,243,0.10) 0%, rgba(7,11,20,1) 66%)',
          transitionTimingFunction: 'cubic-bezier(0.65,0,0.35,1)',
        }}
      >
        <div className="ac-grid absolute inset-0" />
        {SPECKS.map((n, i) => (
          <span
            key={i}
            className="ac-speck"
            style={{
              left: n.l,
              top: n.t,
              width: n.s,
              height: n.s,
              animationDelay: `${n.d}s`,
              animationDuration: `${n.dur}s`,
            }}
          />
        ))}
        <div
          className="absolute inset-0"
          style={{
            background: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.6) 100%)',
          }}
        />
      </div>

      {/* Centerpiece */}
      <div className="ac-root relative flex flex-col items-center" style={{ zIndex: 10 }}>
        <div className="relative" style={{ width: 320, height: 220 }}>
          {/* Halo behind seal */}
          <div
            className={`absolute rounded-full transition-opacity duration-300 ${fade}`}
            style={{ left: '50%', top: '50%', width: 340, height: 340, margin: '-170px 0 0 -170px' }}
          >
            <div className="ac-halo absolute inset-0 rounded-full" />
          </div>

          {/* Ledger page */}
          <div className={`absolute inset-0 transition-opacity duration-300 ${fade}`}>
            <div className="ac-page-wrap absolute inset-0">
              <svg
                viewBox="0 0 320 220"
                className="ac-ledger absolute inset-0 w-full h-full overflow-visible"
                fill="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="acPaperGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgba(243,224,166,0.07)" />
                    <stop offset="100%" stopColor="rgba(243,224,166,0.015)" />
                  </linearGradient>
                  <linearGradient id="acGoldStroke" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#f3e0a6" />
                    <stop offset="55%" stopColor="#d6b36a" />
                    <stop offset="100%" stopColor="#8f7440" />
                  </linearGradient>
                </defs>

                <path d={PAGE} fill="url(#acPaperGrad)" className="ac-paper" />
                <path
                  d={PAGE}
                  pathLength="1"
                  stroke="url(#acGoldStroke)"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                  className="ac-stroke ac-page-line"
                />

                {/* Title + column structure */}
                <text x="160" y="31" textAnchor="middle" className="ac-title ac-fadein" style={{ animationDelay: '0.45s' }}>
                  Expense ledger
                </text>
                <path d="M 24 40 L 296 40" pathLength="1" stroke="rgba(214,179,106,0.7)" strokeWidth="0.9" className="ac-stroke ac-head-rule" />
                <text x="22" y="56" className="ac-colhead ac-fadein" style={{ animationDelay: '0.6s' }}>Debit</text>
                <text x="172" y="56" className="ac-colhead ac-fadein" style={{ animationDelay: '0.65s' }}>Credit</text>
                <path d="M 24 62 L 296 62" pathLength="1" stroke="rgba(214,179,106,0.35)" strokeWidth="0.7" className="ac-stroke ac-head-rule" />
                <path d="M 160 40 L 160 188" pathLength="1" stroke="rgba(214,179,106,0.45)" strokeWidth="0.8" className="ac-stroke ac-divider" />

                {/* Debit entries */}
                {DEBITS.map((r) => (
                  <g key={r.label} className="ac-row" style={{ animationDelay: `${r.delay}s` }}>
                    <text x="22" y={r.y} className="ac-label">{r.label}</text>
                    <Amount to={r.amount} delay={r.delay + 0.1} x={148} y={r.y} />
                    <path d={`M 22 ${r.y + 6} L 148 ${r.y + 6}`} stroke="rgba(214,179,106,0.14)" strokeWidth="0.6" />
                  </g>
                ))}

                {/* Credit entries */}
                {CREDITS.map((r) => (
                  <g key={r.label} className="ac-row" style={{ animationDelay: `${r.delay}s` }}>
                    <text x="172" y={r.y} className="ac-label">{r.label}</text>
                    <Amount to={r.amount} delay={r.delay + 0.1} x={298} y={r.y} />
                    <path d={`M 172 ${r.y + 6} L 298 ${r.y + 6}`} stroke="rgba(214,179,106,0.14)" strokeWidth="0.6" />
                  </g>
                ))}

                {/* Totals */}
                <path d="M 22 152 L 148 152" pathLength="1" stroke="rgba(214,179,106,0.7)" strokeWidth="0.9" className="ac-stroke ac-total-rule" />
                <path d="M 172 152 L 298 152" pathLength="1" stroke="rgba(214,179,106,0.7)" strokeWidth="0.9" className="ac-stroke ac-total-rule" />

                <g className="ac-fadein" style={{ animationDelay: '1.55s' }}>
                  <text x="22" y="170" className="ac-totlabel">Total</text>
                  <text x="172" y="170" className="ac-totlabel">Total</text>
                </g>
                <g className="ac-fadein" style={{ animationDelay: '1.6s' }}>
                  <Amount to={TOTAL} delay={1.6} duration={600} x={148} y={170} className="ac-total-num" />
                  <Amount to={TOTAL} delay={1.6} duration={600} x={298} y={170} className="ac-total-num" />
                </g>

                {/* Double rules */}
                {[22, 172].map((x) => (
                  <g key={x}>
                    <path d={`M ${x} 177 L ${x + 126} 177`} pathLength="1" stroke="url(#acGoldStroke)" strokeWidth="0.9" className="ac-stroke ac-dbl-a" />
                    <path d={`M ${x} 181 L ${x + 126} 181`} pathLength="1" stroke="url(#acGoldStroke)" strokeWidth="0.9" className="ac-stroke ac-dbl-b" />
                  </g>
                ))}

                {/* Balanced stamp */}
                <g className="ac-stamp">
                  <rect x="118" y="188" width="84" height="20" rx="3" stroke="rgba(243,224,166,0.85)" strokeWidth="1" />
                  <path d="M 128 198 L 132 202 L 139 194" stroke="#f3e0a6" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  <text x="172" y="202" textAnchor="middle" style={{ fill: '#f3e0a6', fontSize: 13, fontStyle: 'italic', fontWeight: 600 }}>
                    Balanced
                  </text>
                </g>
              </svg>
            </div>
          </div>

          {/* Engraved seal */}
          <div
            className={`absolute transition-opacity duration-300 ${fade}`}
            style={{ left: '50%', top: '50%', width: 200, height: 200, margin: '-100px 0 0 -100px' }}
          >
            <svg viewBox="0 0 200 200" className="absolute inset-0 w-full h-full overflow-visible" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="acSealGold" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#f3e0a6" />
                  <stop offset="50%" stopColor="#d6b36a" />
                  <stop offset="100%" stopColor="#a8864a" />
                </linearGradient>
              </defs>

              <g className="ac-spin" style={{ filter: 'drop-shadow(0 0 4px rgba(214,179,106,0.35))' }}>
                {ROSETTE_PATHS.map((d, i) => (
                  <path
                    key={i}
                    d={d}
                    pathLength="1"
                    stroke="url(#acSealGold)"
                    strokeWidth="0.55"
                    strokeOpacity="0.75"
                    className="ac-stroke ac-rose"
                    style={{ animationDelay: `${2.2 + i * 0.035}s` }}
                  />
                ))}
              </g>

              <circle cx="100" cy="100" r="44" pathLength="1" stroke="rgba(214,179,106,0.5)" strokeWidth="0.7" className="ac-stroke ac-ring" />
              <circle cx="100" cy="100" r="68" pathLength="1" stroke="url(#acSealGold)" strokeWidth="1.1" className="ac-stroke ac-ring" />
              <circle cx="100" cy="100" r="80" pathLength="1" stroke="rgba(214,179,106,0.35)" strokeWidth="0.6" className="ac-stroke ac-ring" style={{ animationDelay: '2.3s' }} />

              {MILLING.map((t, i) => (
                <line
                  key={i}
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  stroke={t.long ? 'rgba(243,224,166,0.85)' : 'rgba(214,179,106,0.5)'}
                  strokeWidth={t.long ? 0.9 : 0.6}
                  strokeLinecap="round"
                  className="ac-tick"
                  style={{ animationDelay: `${2.5 + i * 0.006}s` }}
                />
              ))}
            </svg>
          </div>

          {/* Flying brand emblem */}
          <div
            ref={logoRef}
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: 68,
              height: 68,
              margin: '-34px 0 0 -34px',
              zIndex: 20,
              ...(flightStyle || {}),
              transition: `transform ${FLIGHT_MS - 40}ms cubic-bezier(0.76, 0, 0.24, 1), opacity ${FLIGHT_MS - 40}ms ease`,
              willChange: 'transform, opacity',
            }}
            className="flex items-center justify-center"
          >
            <img
              src="/logo.webp"
              alt="Accusoft"
              className="w-full h-full object-contain ac-logo-in"
              onError={(e) => {
                if (e.currentTarget.dataset.fallback) return;
                e.currentTarget.dataset.fallback = '1';
                e.currentTarget.src = '/favicon.png';
              }}
            />
          </div>
        </div>

        {/* Wordmark */}
        <div
          className={`flex flex-col items-center transition-all duration-300 ${exiting ? 'opacity-0 translate-y-1.5' : 'opacity-100 translate-y-0'
            }`}
        >
          <div className="mt-3 overflow-hidden" aria-hidden="true">
            <span
              className="flex"
              style={{
                fontSize: 26,
                fontWeight: 600,
                letterSpacing: '0.26em',
                color: '#ece5d3',
                paddingLeft: '0.26em',
              }}
            >
              {WORD.split('').map((ch, i) => (
                <span key={i} className="ac-letter" style={{ animationDelay: `${2.5 + i * 0.05}s` }}>
                  {ch}
                </span>
              ))}
            </span>
          </div>

          <div className="relative mt-3 overflow-hidden" style={{ width: 120, height: 1, background: 'rgba(214,179,106,0.12)' }}>
            <div className="absolute inset-0 ac-hairline" style={{ background: 'rgba(214,179,106,0.85)' }} />
            <div
              className="absolute inset-y-0 left-0 ac-shine"
              style={{
                width: 36,
                background: 'linear-gradient(90deg, transparent, rgba(255,246,214,0.95), transparent)',
              }}
            />
          </div>

          <p
            className="ac-tag mt-3 italic"
            style={{ fontSize: 14, color: 'rgba(236,229,211,0.6)' }}
          >
            Every entry, accounted for.
          </p>
        </div>
      </div>
    </div>
  );
};

export default StartupSplashLoader;