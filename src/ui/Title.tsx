import React, { useEffect } from 'react';
import { COMBO_IDS } from '../game/config';
import { getUtcDailyInfo } from '../game/rng';
import { SaveData } from '../game/save';

interface TitleProps {
  save: SaveData;
  onStartDaily: () => void;
  onStartFree: () => void;
  onOpenShop: () => void;
  onOpenCodex: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
}

export const Title: React.FC<TitleProps> = ({
  save,
  onStartDaily,
  onStartFree,
  onOpenShop,
  onOpenCodex,
  onOpenSettings,
  onToggleMute,
}) => {
  const daily = getUtcDailyInfo();
  const dailyBest = save.dailyBestScores[daily.dateStr] ?? 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        const active = document.activeElement as HTMLElement | null;
        if (active && (active.tagName === 'BUTTON' || active.tagName === 'A' || active.tagName === 'INPUT')) {
          return;
        }
        if (window.scrollY > 120) return;
        e.preventDefault();
        onStartFree();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStartFree]);

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between p-5 sm:p-10 pointer-events-none">
      {/* Top utility row */}
      <div className="flex items-center justify-between gap-4 pointer-events-auto">
        <div className="text-xs sm:text-sm text-[#d8b773]/80 tabular-nums flex items-center gap-2.5 flex-wrap">
          <span className="text-[#f4e6c3] font-semibold">{save.credits.toLocaleString()} Credits</span>
          <span aria-hidden="true">·</span>
          <span>Codex {save.discoveredCombos.length}/{COMBO_IDS.length}</span>
          {save.totalWins > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#d8b773] font-semibold">{save.totalWins} {save.totalWins === 1 ? 'Win' : 'Wins'}</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={save.settings.muted ? 'Unmute audio' : 'Mute audio'}
          className="min-h-[44px] min-w-[44px] px-3 flex items-center justify-center bg-[#552222]/95 border border-[#aa6b3f] text-[#f4e6c3] hover:border-[#d8b773] hover:bg-[#692b2b] rounded-md transition-colors cursor-pointer"
        >
          {save.settings.muted ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <line x1="22" y1="9" x2="16" y2="15" />
              <line x1="16" y1="9" x2="22" y2="15" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          )}
        </button>
      </div>

      {/* Main asymmetric hero lockup positioned over calm left negative space */}
      <div className="my-auto max-w-lg pointer-events-auto">
        {/* Bespoke inline SVG Title Emblem */}
        <svg
          viewBox="0 0 460 112"
          className="w-full max-w-[430px] h-auto mb-3 overflow-visible"
          role="img"
          aria-label="Detonaut: Chain Reaction Survivors"
        >
          {/* Geometric Detonaut starburst-core emblem */}
          <g transform="translate(6, 12)">
            <polygon
              points="30,2 49,10 58,30 49,50 30,58 11,50 2,30 11,10"
              fill="#552222"
              stroke="#d8b773"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <line x1="30" y1="6" x2="30" y2="14" stroke="#f4e6c3" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="30" y1="46" x2="30" y2="54" stroke="#f4e6c3" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="6" y1="30" x2="14" y2="30" stroke="#f4e6c3" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="46" y1="30" x2="54" y2="30" stroke="#f4e6c3" strokeWidth="2.2" strokeLinecap="round" />
            <polygon
              points="30,12 35,25 48,30 35,35 30,48 25,35 12,30 25,25"
              fill="#d8b773"
              fillOpacity="0.3"
              stroke="#f4e6c3"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="30" cy="30" r="5.2" fill="#aa6b3f" stroke="#f4e6c3" strokeWidth="1.3" />
          </g>
          {/* Crisp geometric wordmark */}
          <text
            x="80"
            y="54"
            fill="#f4e6c3"
            fontSize="48"
            fontWeight="900"
            letterSpacing="4"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
          >
            DETO<tspan fill="#d8b773">NAUT</tspan>
          </text>
          <line x1="82" y1="67" x2="296" y2="67" stroke="#d8b773" strokeWidth="2" strokeOpacity="0.75" />
          <line x1="302" y1="67" x2="348" y2="67" stroke="#f4e6c3" strokeWidth="2" />
          <line x1="354" y1="67" x2="378" y2="67" stroke="#aa6b3f" strokeWidth="2" />
          <text
            x="82"
            y="91"
            fill="#d8b773"
            fontSize="14.5"
            fontWeight="700"
            letterSpacing="3.4"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
          >
            CHAIN REACTION SURVIVORS
          </text>
        </svg>

        <p className="text-sm sm:text-base text-[#f4e6c3]/85 mb-6 max-w-md leading-relaxed">
          Combine elemental upgrades to trigger screen-filling chain reactions. Survive 5 minutes and destroy The Core.
        </p>

        {/* Primary Play Actions */}
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <button
            type="button"
            data-start="true"
            onClick={onStartFree}
            className="min-h-[48px] px-7 py-3 bg-[#d8b773] hover:bg-[#f4e6c3] active:scale-[0.98] text-[#280f0f] font-bold text-base tracking-wide rounded-md transition-all cursor-pointer whitespace-nowrap"
          >
            Play Free Run
          </button>

          <button
            type="button"
            onClick={onStartDaily}
            className="min-h-[48px] px-6 py-3 bg-[#552222]/95 hover:bg-[#692b2b] border border-[#d8b773] text-[#f4e6c3] font-semibold text-base rounded-md transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <span>Daily Challenge</span>
            <span className="text-xs font-mono-num text-[#d8b773]">
              {daily.dateStr.slice(5)}
            </span>
          </button>
        </div>

        {dailyBest > 0 && (
          <div className="text-xs text-[#d8b773] font-mono-num mb-4">
            Today&apos;s Daily Best: {dailyBest.toLocaleString()}
          </div>
        )}

        {/* Secondary Navigation Row */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenShop}
            className="min-h-[44px] px-4 py-2 bg-[#552222]/95 hover:bg-[#692b2b] border border-[#aa6b3f] hover:border-[#d8b773] text-[#f4e6c3] text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            Shop
          </button>
          <button
            type="button"
            onClick={onOpenCodex}
            className="min-h-[44px] px-4 py-2 bg-[#552222]/95 hover:bg-[#692b2b] border border-[#aa6b3f] hover:border-[#d8b773] text-[#f4e6c3] text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            Codex ({save.discoveredCombos.length}/{COMBO_IDS.length})
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[44px] px-4 py-2 bg-[#552222]/95 hover:bg-[#692b2b] border border-[#aa6b3f] hover:border-[#d8b773] text-[#f4e6c3] text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            Settings
          </button>
          <a
            href="#game-guide"
            className="min-h-[44px] px-4 py-2 inline-flex items-center bg-[#3a1616]/90 hover:bg-[#552222] border border-[#aa6b3f]/80 hover:border-[#d8b773] text-[#d8b773] hover:text-[#f4e6c3] text-sm font-medium rounded-md transition-colors whitespace-nowrap"
          >
            Guide &amp; FAQ
          </a>
        </div>
      </div>

      {/* Bottom single-line flat control hint */}
      <div className="text-xs text-[#d8b773]/75 tracking-wide pointer-events-none">
        <span className="hidden sm:inline">
          WASD / Arrows / Touch Stick Move · Auto-Fire Weapons · 1-3 Upgrades · Esc Pause · Enter Start
        </span>
        <span className="sm:hidden">
          Touch left half to move · Auto-fire · Tap upgrades
        </span>
      </div>
    </div>
  );
};
