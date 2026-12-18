import { useEffect, useRef, useState } from 'react';

/**
 * Accusoft preloader – engraved banknote rosette seal & flying emblem.
 *
 * Sequence (~1.7s + 0.7s flight):
 *  0.15s Halo blooms; guilloche rosette seal engraves itself, coin-milled edge appears
 *  0.3s  Emblem materialises in the seal, wordmark unfolds
 *  1.7s  Emblem flies to the visible [data-brand-logo="true"] element
 */

const FLIGHT_MS = 700;
const EXIT_AT_MS = 1750;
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

        /* ---------- Halo ---------- */
        @keyframes acHalo { 0% { opacity: 0; transform: scale(0.6); } 100% { opacity: 1; transform: scale(1); } }
        .ac-halo {
          opacity: 0;
          background: radial-gradient(circle, rgba(214,179,106,0.2) 0%, rgba(0,112,243,0.09) 42%, transparent 68%);
          animation: acHalo 1.0s var(--ease-out) 0.15s forwards;
        }

        /* ---------- Seal ---------- */
        .ac-rose { animation: acStroke 900ms var(--ease-io) forwards; }
        .ac-ring { animation: acStroke 900ms var(--ease-io) 0.15s forwards; }
        @keyframes acSpin { to { transform: rotate(360deg); } }
        .ac-spin { transform-origin: 100px 100px; animation: acSpin 60s linear infinite; }
        @keyframes acTick { 0% { opacity: 0; } 100% { opacity: 1; } }
        .ac-tick { opacity: 0; animation: acTick 0.5s ease forwards; }

        /* ---------- Emblem ---------- */
        @keyframes acLogoIn {
          0%   { opacity: 0; transform: scale(0.8); filter: blur(6px); }
          100% { opacity: 1; transform: scale(1);   filter: blur(0); }
        }
        .ac-logo-in { opacity: 0; animation: acLogoIn 0.8s var(--ease-out) 0.3s forwards; }

        /* ---------- Wordmark ---------- */
        @keyframes acLetter { 0% { opacity: 0; transform: translateY(105%); } 100% { opacity: 1; transform: translateY(0); } }
        .ac-letter { display: inline-block; opacity: 0; animation: acLetter 0.6s var(--ease-out) forwards; }
        @keyframes acTag { 0% { opacity: 0; letter-spacing: 0.12em; } 100% { opacity: 1; letter-spacing: 0.04em; } }
        .ac-tag { opacity: 0; animation: acTag 0.9s var(--ease-out) 0.85s forwards; }

        @keyframes acHairline { 0% { transform: scaleX(0); } 100% { transform: scaleX(1); } }
        @keyframes acShine { 0% { transform: translateX(-120%); } 100% { transform: translateX(380%); } }
        .ac-hairline { transform-origin: center; transform: scaleX(0); animation: acHairline 1s var(--ease-io) 0.45s forwards; }
        .ac-shine { transform: translateX(-120%); animation: acShine 1s var(--ease-io) 0.85s forwards; }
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
                    style={{ animationDelay: `${0.15 + i * 0.035}s` }}
                  />
                ))}
              </g>

              <circle cx="100" cy="100" r="44" pathLength="1" stroke="rgba(214,179,106,0.5)" strokeWidth="0.7" className="ac-stroke ac-ring" />
              <circle cx="100" cy="100" r="68" pathLength="1" stroke="url(#acSealGold)" strokeWidth="1.1" className="ac-stroke ac-ring" />
              <circle cx="100" cy="100" r="80" pathLength="1" stroke="rgba(214,179,106,0.35)" strokeWidth="0.6" className="ac-stroke ac-ring" style={{ animationDelay: '0.25s' }} />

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
                  style={{ animationDelay: `${0.45 + i * 0.006}s` }}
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
                <span key={i} className="ac-letter" style={{ animationDelay: `${0.45 + i * 0.05}s` }}>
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