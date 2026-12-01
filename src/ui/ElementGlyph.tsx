import React from 'react';
import { ELEMENTS, ElementTag, WeaponId } from '../game/config';

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

interface ElementGlyphProps {
  tag: ElementTag;
  size?: number;
  className?: string;
}

/**
 * Distinct color AND shape per element tag for color-blind readability:
 * FIRE = orange triangle, FROST = light-blue diamond, SHOCK = yellow bolt,
 * EXPLOSIVE = red circle, SPLIT = white 4-point star.
 */
export const ElementGlyph: React.FC<ElementGlyphProps> = ({ tag, size = 18, className = '' }) => {
  const meta = ELEMENTS[tag];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {tag === 'FIRE' && (
        <polygon
          points="12,3 21,20 3,20"
          fill={meta.color}
          fillOpacity="0.28"
          stroke={meta.color}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      )}
      {tag === 'FROST' && (
        <polygon
          points="12,2 21,12 12,22 3,12"
          fill={meta.color}
          fillOpacity="0.28"
          stroke={meta.color}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      )}
      {tag === 'SHOCK' && (
        <polygon
          points="14,2 5,13 11,13 10,22 19,11 13,11"
          fill={meta.color}
          stroke={meta.color}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      )}
      {tag === 'EXPLOSIVE' && (
        <>
          <circle
            cx="12"
            cy="12"
            r="8.5"
            fill={meta.color}
            fillOpacity="0.26"
            stroke={meta.color}
            strokeWidth="2.2"
          />
          <circle cx="12" cy="12" r="3.2" fill="#f4e6c3" />
        </>
      )}
      {tag === 'SPLIT' && (
        <polygon
          points="12,2 14.8,9.2 22,12 14.8,14.8 12,22 9.2,14.8 2,12 9.2,9.2"
          fill={meta.color}
          fillOpacity="0.32"
          stroke={meta.color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
};

interface WeaponGlyphProps {
  id: WeaponId;
  size?: number;
}

export const WeaponGlyph: React.FC<WeaponGlyphProps> = ({ id, size = 24 }) => {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      {id === 'pulse_blaster' && (
        <>
          <circle cx="12" cy="12" r="9" stroke="#d8b773" strokeWidth="1.8" strokeOpacity="0.55" />
          <polygon points="19,12 8,7 10.5,12 8,17" fill="#f4e6c3" />
        </>
      )}
      {id === 'orbit_blades' && (
        <>
          <circle cx="12" cy="12" r="7.5" stroke="#d8b773" strokeWidth="1.6" strokeDasharray="3 3" />
          <polygon points="12,2 15,6 12,9 9,6" fill="#d8b773" />
          <polygon points="12,22 15,18 12,15 9,18" fill="#d8b773" />
        </>
      )}
      {id === 'arc_caster' && (
        <polyline
          points="4,15 10,8 13,13 20,5"
          stroke="#f4e6c3"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {id === 'nova_lance' && (
        <>
          <line x1="3" y1="21" x2="21" y2="3" stroke="#aa6b3f" strokeWidth="3" strokeLinecap="round" />
          <line x1="7" y1="17" x2="19" y2="5" stroke="#f4e6c3" strokeWidth="1.3" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
};
