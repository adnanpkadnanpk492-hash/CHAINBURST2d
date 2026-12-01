import React from 'react';
import {
  COMBOS,
  ComboId,
  MODIFIERS,
  ModifierId,
  WEAPONS,
  WeaponId,
} from '../game/config';
import { HudSnapshot } from '../game/engine';
import { ElementGlyph, formatTime, WeaponGlyph } from './ElementGlyph';

interface HudProps {
  hud: HudSnapshot;
  muted: boolean;
  onPause: () => void;
  onToggleMute: () => void;
}

export const Hud: React.FC<HudProps> = ({ hud, muted, onPause, onToggleMute }) => {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (hud.displayHp / Math.max(1, hud.maxHp)) * 100));
  const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpNeeded)) * 100));
  const lowHp = hpPct <= 30;

  const activeWeapons = Object.entries(hud.weapons) as [WeaponId, number][];
  const activeModifiers = Object.entries(hud.modifiers) as [ModifierId, number][];
  const activeCombos = Object.entries(hud.activeCombos) as [ComboId, number][];

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none flex flex-col justify-between p-3 sm:p-4">
      {/* TOP BAR: HP/XP left, Timer/Boss center, Kills & Controls right */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: Vitality & XP */}
        <div className="w-40 sm:w-56 space-y-1.5">
          {/* HP Bar with delayed trailing ghost damage bar */}
          <div className="bg-[#3a1616]/92 border border-[#aa6b3f]/80 rounded px-2.5 py-1.5">
            <div className="flex items-baseline justify-between text-xs mb-1">
              <span className={`font-bold tracking-wider ${lowHp ? 'text-[#aa6b3f]' : 'text-[#d8b773]'}`}>
                HP
              </span>
              <span className="font-mono-num text-sm font-bold text-[#f4e6c3] hud-text-shadow">
                {hud.hp}/{hud.maxHp}
              </span>
            </div>
            <div className="relative h-2.5 bg-[#280f0f] rounded-sm overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#f4e6c3]/65 transition-all duration-150"
                style={{ width: `${ghostPct}%` }}
              />
              <div
                className={`absolute inset-y-0 left-0 transition-all duration-75 ${
                  lowHp ? 'bg-[#aa6b3f]' : 'bg-[#d8b773]'
                }`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          {/* XP Bar + Level */}
          <div className="bg-[#3a1616]/92 border border-[#aa6b3f]/80 rounded px-2.5 py-1">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-[#d8b773] font-bold tracking-wide">LV {hud.level}</span>
              <span className="font-mono-num text-[#f4e6c3]/80">
                {Math.floor(hud.xp)}/{hud.xpNeeded} XP
              </span>
            </div>
            <div className="h-1.5 bg-[#280f0f] rounded-sm overflow-hidden">
              <div
                className="h-full bg-[#f4e6c3] transition-all duration-100"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Top-Center: Timer & Boss HP */}
        <div className="flex flex-col items-center min-w-0">
          <div
            data-testid="hud-timer"
            className="font-mono-num text-2xl sm:text-3xl font-black text-[#f4e6c3] tracking-wider hud-text-shadow leading-none"
          >
            {formatTime(hud.elapsedSec)}
          </div>
          <div className="text-[11px] text-[#d8b773]/80 font-mono-num mt-0.5">
            {hud.mode === 'daily' ? `DAILY ${hud.dailyDate.slice(5)}` : `SEED #${hud.seed}`}
          </div>

          {hud.boss && hud.boss.active && (
            <div className="mt-2 w-48 sm:w-80 bg-[#552222]/95 border border-[#d8b773] rounded px-3 py-1.5">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-black text-[#f4e6c3] tracking-wider">THE CORE</span>
                <span className="font-mono-num text-[#d8b773]">
                  PHASE {hud.boss.phase}/3 · {Math.round((hud.boss.hp / hud.boss.maxHp) * 100)}%
                </span>
              </div>
              <div className="h-2.5 bg-[#280f0f] rounded-sm overflow-hidden">
                <div
                  className="h-full bg-[#aa6b3f] transition-all duration-75"
                  style={{ width: `${Math.max(0, (hud.boss.hp / hud.boss.maxHp) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {hud.eliteWarningActive && !hud.boss && (
            <div className="mt-1.5 text-xs font-bold tracking-wider text-[#f4e6c3] hud-text-shadow">
              ELITE APPROACHING
            </div>
          )}
        </div>

        {/* Top-Right: Kills + Compact Utility Buttons */}
        <div className="flex items-start gap-1.5 sm:gap-2 pointer-events-auto">
          <div className="bg-[#3a1616]/92 border border-[#aa6b3f]/80 rounded px-2.5 py-1.5 text-right pointer-events-none">
            <div className="text-[10px] text-[#d8b773]/85 tracking-wider uppercase leading-none">KILLS</div>
            <div
              data-testid="hud-kills"
              className="font-mono-num text-base sm:text-lg font-bold text-[#f4e6c3] leading-tight"
            >
              {hud.kills}
            </div>
          </div>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#3a1616]/92 border border-[#aa6b3f]/80 hover:border-[#f4e6c3] text-[#f4e6c3] rounded transition-colors cursor-pointer"
          >
            {muted ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="22" y1="9" x2="16" y2="15" />
                <line x1="16" y1="9" x2="22" y2="15" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause game"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#3a1616]/92 border border-[#aa6b3f]/80 hover:border-[#f4e6c3] text-[#f4e6c3] rounded transition-colors cursor-pointer"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* COMBO BANNER (Big cinematic trigger moment!) */}
      {hud.comboBanner && (
        <div
          key={`${hud.comboBanner.id}-${hud.comboBanner.isFirstDiscovery}`}
          className="fixed left-1/2 top-20 sm:top-24 z-20 w-max max-w-[92vw] animate-combo-banner pointer-events-none"
        >
          <div
            className="px-4 sm:px-5 py-2 sm:py-2.5 bg-[#3a1616]/96 border-2 rounded-md text-center shadow-lg"
            style={{ borderColor: hud.comboBanner.color }}
          >
            <div
              className="text-base sm:text-2xl font-black tracking-wider"
              style={{ color: hud.comboBanner.color }}
            >
              COMBO: {hud.comboBanner.name}
            </div>
            <div className="text-xs sm:text-sm text-[#f4e6c3]/90 mt-0.5 leading-snug">
              {hud.comboBanner.shortDesc}
              {hud.comboBanner.isFirstDiscovery ? ' · NEW CODEX ENTRY' : ''}
            </div>
          </div>
        </div>
      )}

      {/* FIRST-RUN 10s TUTORIAL HINT OVERLAY */}
      {hud.tutorialSecLeft > 0 && (
        <div className="fixed left-1/2 bottom-12 sm:bottom-16 -translate-x-1/2 z-15 max-w-md w-[90%] pointer-events-none">
          <div className="bg-[#3a1616]/95 border border-[#d8b773]/80 rounded-md px-3.5 py-2 text-center">
            <div className="text-xs sm:text-sm font-semibold text-[#f4e6c3]">
              Move with WASD / Arrows or touch left side. Weapons fire automatically.
            </div>
            <div className="text-[11px] sm:text-xs text-[#d8b773] mt-0.5">
              Collect XP gems to level up. Pair elemental modifiers to trigger Combos!
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM BAR: Compact Active Build Strip (Weapons, Modifiers, Active Combos) */}
      <div className="flex items-end justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 max-w-[78%]">
          {/* Weapons */}
          {activeWeapons.map(([id, lv]) => (
            <div
              key={id}
              className="flex items-center gap-1.5 bg-[#3a1616]/92 border border-[#aa6b3f]/80 rounded px-2 py-1"
              title={`${WEAPONS[id].name} Lv ${lv}`}
            >
              <WeaponGlyph id={id} size={16} />
              <span className="font-mono-num text-xs font-bold text-[#f4e6c3]">{lv}</span>
            </div>
          ))}

          {/* Modifiers (color-blind geometric icons) */}
          {activeModifiers.map(([id, lv]) => (
            <div
              key={id}
              className="flex items-center gap-1.5 bg-[#3a1616]/92 border border-[#aa6b3f]/80 rounded px-2 py-1"
              title={`${MODIFIERS[id].name} Lv ${lv}`}
            >
              <ElementGlyph tag={MODIFIERS[id].tag} size={15} />
              <span className="font-mono-num text-xs font-bold text-[#f4e6c3]">{lv}</span>
            </div>
          ))}
        </div>

        {/* Active Combos right corner */}
        {activeCombos.length > 0 && (
          <div className="flex flex-wrap justify-end gap-1.5 max-w-[48%]">
            {activeCombos.map(([id, lv]) => {
              const def = COMBOS[id];
              return (
                <div
                  key={id}
                  className="flex items-center gap-1.5 bg-[#552222]/95 border rounded px-2 py-1"
                  style={{ borderColor: def.color }}
                  title={`${def.name} Lv ${lv}: ${def.shortDesc}`}
                >
                  <ElementGlyph tag={def.tags[0]} size={13} />
                  <ElementGlyph tag={def.tags[1]} size={13} />
                  <span className="text-[11px] font-bold tracking-wide text-[#f4e6c3] hidden sm:inline">
                    {def.name}
                  </span>
                  <span className="font-mono-num text-[11px] font-bold" style={{ color: def.color }}>
                    {lv}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
