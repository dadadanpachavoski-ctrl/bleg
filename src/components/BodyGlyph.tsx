import { useId } from 'react';
import { BodyType } from '../sim/types';

interface BodyGlyphProps {
  type: BodyType;
  size?: number;
  className?: string;
}

export function BodyGlyph({ type, size = 22, className = '' }: BodyGlyphProps) {
  const uid = useId();
  const s = size;
  switch (type) {
    case BodyType.Ocean:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-ocean`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="65%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#0c4a6e" />
            </radialGradient>
          </defs>
          <circle cx="12" cy="12" r="9" fill={`url(#${uid}-ocean)`} stroke="#7dd3fc" strokeWidth="0.7" strokeOpacity="0.6" />
          <path d="M8.5 7.5c2-.8 3.6.5 3.2 2.2-.4 1.6-2.4 1.8-2.8 3.4-.3 1.4.8 2.8 2.2 3-.9 1.2-2.8.8-3.8-.5-1.2-1.6-1-5.8 1.2-8.1Z" fill="#22c55e" fillOpacity="0.88" />
          <path d="M14.5 9.2c1.4-.4 3 .8 3.2 2.4.2 1.8-1.4 3.4-2.8 2.8-1-.4-.6-2-.8-3-.2-1-.6-1.9.4-2.2Z" fill="#16a34a" fillOpacity="0.85" />
          <path d="M6.5 10.5c3-1.2 6.8-.8 10.5.6" stroke="#f8fafc" strokeWidth="1.1" strokeLinecap="round" strokeOpacity="0.55" fill="none" />
        </svg>
      );

    case BodyType.Rocky:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-rock`} cx="34%" cy="32%" r="72%">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="55%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#451a03" />
            </radialGradient>
          </defs>
          <circle cx="12" cy="12" r="9" fill={`url(#${uid}-rock)`} />
          <circle cx="9.2" cy="9.5" r="1.8" fill="#78350f" fillOpacity="0.6" stroke="#fbbf24" strokeWidth="0.4" strokeOpacity="0.4" />
          <circle cx="15" cy="13.5" r="2.2" fill="#78350f" fillOpacity="0.55" stroke="#fbbf24" strokeWidth="0.4" strokeOpacity="0.35" />
          <circle cx="10.5" cy="15.5" r="1.1" fill="#451a03" fillOpacity="0.6" />
        </svg>
      );

    case BodyType.Gas:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <defs>
            <clipPath id={`${uid}-gas`}>
              <circle cx="12" cy="12" r="9" />
            </clipPath>
          </defs>
          <circle cx="12" cy="12" r="9" fill="#92400e" />
          <g clipPath={`url(#${uid}-gas)`}>
            <rect x="2" y="4.5" width="20" height="2.8" fill="#fcd34d" fillOpacity="0.85" />
            <rect x="2" y="8.2" width="20" height="3.2" fill="#f97316" fillOpacity="0.85" />
            <rect x="2" y="12.2" width="20" height="2.6" fill="#fde68a" fillOpacity="0.8" />
            <rect x="2" y="15.6" width="20" height="3.2" fill="#b45309" fillOpacity="0.9" />
            <ellipse cx="14.5" cy="13.5" rx="2.3" ry="1.3" fill="#dc2626" fillOpacity="0.85" />
          </g>
          <circle cx="12" cy="12" r="9" fill="none" stroke="#fdba74" strokeWidth="0.6" strokeOpacity="0.45" />
        </svg>
      );

    case BodyType.Ice:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-ice`} cx="35%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#ecfeff" />
              <stop offset="60%" stopColor="#67e8f9" />
              <stop offset="100%" stopColor="#0e7490" />
            </radialGradient>
          </defs>
          <circle cx="12" cy="12" r="9" fill={`url(#${uid}-ice)`} />
          <path d="M6.5 9.5L12 12l4.5-3.5M9 17.5l3-5.5 5 2" stroke="#0891b2" strokeWidth="0.9" strokeLinecap="round" fill="none" />
          <path d="M8 7.5l7.5 6.5" stroke="#9a3412" strokeWidth="0.6" strokeOpacity="0.45" strokeLinecap="round" />
        </svg>
      );

    case BodyType.Molten:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="#1c1917" stroke="#f97316" strokeWidth="0.7" strokeOpacity="0.65" />
          <path d="M6 10l4 2-2 4.5M12 5.5l1.5 5 4.5 1.5M11.5 12l3.5 5" stroke="#fb923c" strokeWidth="1.4" strokeLinecap="round" fill="none" />
          <path d="M7.5 10.5l2.5 1.5M12.5 7l1 3.5" stroke="#fef08a" strokeWidth="0.9" strokeLinecap="round" fill="none" />
        </svg>
      );

    case BodyType.Ringed:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <ellipse cx="12" cy="12" rx="10.8" ry="3.2" transform="rotate(-18 12 12)" fill="none" stroke="#fde68a" strokeWidth="1.6" strokeOpacity="0.6" />
          <circle cx="12" cy="12" r="6" fill="#eab308" />
          <path d="M6.3 10.5h11.4M6.5 13.5h11" stroke="#92400e" strokeWidth="0.9" strokeOpacity="0.45" />
          <path d="M2.2 14.8c2.6 1.9 14.5-1.5 19.6-5.2" fill="none" stroke="#fef3c7" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.88" />
        </svg>
      );

    case BodyType.Crystal:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <polygon points="12,2.5 19.5,7 19.5,17 12,21.5 4.5,17 4.5,7" fill="#7e22ce" stroke="#e879f9" strokeWidth="0.9" />
          <polygon points="12,2.5 19.5,7 12,12 4.5,7" fill="#c084fc" fillOpacity="0.7" />
          <polygon points="12,12 19.5,7 19.5,17 12,21.5" fill="#2dd4bf" fillOpacity="0.55" />
        </svg>
      );

    case BodyType.Moon:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.2" fill="#94a3b8" />
          <circle cx="9.5" cy="9.5" r="2.2" fill="#64748b" />
          <circle cx="14.8" cy="14" r="1.6" fill="#475569" />
          <circle cx="14" cy="8.5" r="1.1" fill="#cbd5e1" fillOpacity="0.6" />
        </svg>
      );

    case BodyType.Asteroid:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <polygon points="7,5 14,4 19.5,8.5 18.5,16 12,20 5.5,16.5 4.5,10" fill="#57534e" stroke="#a8a29e" strokeWidth="0.7" />
          <circle cx="10.5" cy="10.5" r="1.8" fill="#292524" />
          <circle cx="15" cy="14" r="1.2" fill="#292524" />
        </svg>
      );

    case BodyType.Comet:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M15 9L4 20M16 11L7 21M13 8L3 16" stroke="#22d3ee" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.65" />
          <circle cx="15.5" cy="8.5" r="4.2" fill="#67e8f9" fillOpacity="0.35" />
          <circle cx="15.5" cy="8.5" r="2.5" fill="#ecfeff" />
        </svg>
      );

    case BodyType.IronCore:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-iron`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="50%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
          </defs>
          <circle cx="12" cy="12" r="8.5" fill={`url(#${uid}-iron)`} />
          <path d="M6.5 14.5l5-3 6 1.5" stroke="#fb923c" strokeWidth="0.9" fill="none" />
        </svg>
      );

    case BodyType.Star:
    case BodyType.RedGiant:
    case BodyType.BlueGiant:
    case BodyType.WhiteDwarf: {
      const c1 =
        type === BodyType.RedGiant
          ? '#fb923c'
          : type === BodyType.BlueGiant
            ? '#93c5fd'
            : type === BodyType.WhiteDwarf
              ? '#f0f9ff'
              : '#fde047';
      const c2 =
        type === BodyType.RedGiant
          ? '#dc2626'
          : type === BodyType.BlueGiant
            ? '#2563eb'
            : type === BodyType.WhiteDwarf
              ? '#38bdf8'
              : '#f59e0b';
      const r = type === BodyType.WhiteDwarf ? 5.2 : 7.2;
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r={r + 3.2} fill={c2} fillOpacity="0.24" />
          <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3" stroke={c1} strokeWidth="1.2" strokeLinecap="round" strokeOpacity="0.7" />
          <circle cx="12" cy="12" r={r} fill={c1} />
          <circle cx="10.5" cy="10.5" r={r * 0.42} fill="#ffffff" fillOpacity="0.55" />
        </svg>
      );
    }

    case BodyType.NeutronStar:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M4.5 4.5L19.5 19.5" stroke="#2dd4bf" strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.45" />
          <path d="M5.5 5.5L18.5 18.5" stroke="#ccfbf1" strokeWidth="1.1" strokeLinecap="round" />
          <circle cx="12" cy="12" r="5" fill="#14b8a6" fillOpacity="0.35" />
          <circle cx="12" cy="12" r="3" fill="#f0fdfa" />
        </svg>
      );

    case BodyType.BlackHole:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <ellipse cx="12" cy="12" rx="10.5" ry="3.2" transform="rotate(-14 12 12)" fill="none" stroke="#fb923c" strokeWidth="1.6" />
          <circle cx="12" cy="12" r="5.6" fill="none" stroke="#fed7aa" strokeWidth="1.2" />
          <circle cx="12" cy="12" r="4.8" fill="#020617" />
        </svg>
      );

    case BodyType.WhiteHole:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" fill="none" stroke="#38bdf8" strokeWidth="0.9" strokeOpacity="0.5" />
          <circle cx="12" cy="12" r="7" fill="none" stroke="#bae6fd" strokeWidth="1" strokeOpacity="0.7" />
          <circle cx="12" cy="12" r="4.8" fill="#f8fafc" />
        </svg>
      );

    case BodyType.DysonSphere:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.2" fill="#1e293b" stroke="#fbbf24" strokeWidth="1.1" />
          <circle cx="12" cy="12" r="3.2" fill="#fde047" />
          <path d="M5 12h14M12 4v16M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="#d97706" strokeWidth="1.1" />
          <circle cx="12" cy="12" r="2.2" fill="#ffffff" fillOpacity="0.7" />
        </svg>
      );

    case BodyType.Antimatter:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" fill="#4a044e" stroke="#e879f9" strokeWidth="1" />
          <path d="M7 9c3 3 7-3 10 0M7 15c3-3 7 3 10 0" stroke="#f0abfc" strokeWidth="1.2" fill="none" />
          <circle cx="12" cy="12" r="2.6" fill="#fae8ff" />
        </svg>
      );

    case BodyType.Satellite:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="2" y="9.5" width="6.5" height="5" rx="0.6" fill="#0284c7" stroke="#7dd3fc" strokeWidth="0.6" />
          <rect x="15.5" y="9.5" width="6.5" height="5" rx="0.6" fill="#0284c7" stroke="#7dd3fc" strokeWidth="0.6" />
          <line x1="8.5" y1="12" x2="15.5" y2="12" stroke="#cbd5e1" strokeWidth="1.2" />
          <rect x="9.8" y="9" width="4.4" height="6" rx="0.6" fill="#f59e0b" />
          <circle cx="12" cy="5.5" r="2" fill="none" stroke="#e2e8f0" strokeWidth="1" />
        </svg>
      );

    case BodyType.SpaceStation:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <line x1="3" y1="12" x2="21" y2="12" stroke="#cbd5e1" strokeWidth="1.4" />
          <line x1="12" y1="4.5" x2="12" y2="19.5" stroke="#e2e8f0" strokeWidth="2.2" />
          <rect x="4" y="6" width="2.8" height="4.5" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="0.5" />
          <rect x="4" y="13.5" width="2.8" height="4.5" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="0.5" />
          <rect x="17.2" y="6" width="2.8" height="4.5" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="0.5" />
          <rect x="17.2" y="13.5" width="2.8" height="4.5" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="0.5" />
          <circle cx="12" cy="12" r="2.2" fill="#f8fafc" />
        </svg>
      );

    case BodyType.RingColony:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8" fill="none" stroke="#94a3b8" strokeWidth="2.6" />
          <circle cx="12" cy="12" r="7.4" fill="none" stroke="#34d399" strokeWidth="1" strokeDasharray="3 2" />
          <line x1="12" y1="4" x2="12" y2="20" stroke="#cbd5e1" strokeWidth="1.1" />
          <line x1="4" y1="12" x2="20" y2="12" stroke="#cbd5e1" strokeWidth="1.1" />
          <circle cx="12" cy="12" r="2.2" fill="#e2e8f0" />
        </svg>
      );

    case BodyType.KineticImpactor:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M3 12h4" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
          <polygon points="7,7.5 21,12 7,16.5 9.5,12" fill="#64748b" stroke="#f97316" strokeWidth="0.8" />
          <polygon points="15,10 21,12 15,14" fill="#fb923c" />
        </svg>
      );

    default:
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8" fill="#64748b" />
        </svg>
      );
  }
}
