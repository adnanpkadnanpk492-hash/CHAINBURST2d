import React, { useEffect } from 'react';
import { WEAPON_IDS, WEAPONS, WeaponId } from '../game/config';
import { GameMode } from '../game/engine';
import { WeaponGlyph } from './ElementGlyph';

interface WeaponSelectProps {
  mode: GameMode;
  dailyDate: string;
  freeSeed: number;
  fourthWeaponUnlocked: boolean;
  onRerollSeed: () => void;
  onSelectWeapon: (weapon: WeaponId) => void;
  onBack: () => void;
}

export const WeaponSelect: React.FC<WeaponSelectProps> = ({
  mode,
  dailyDate,
  freeSeed,
  fourthWeaponUnlocked,
  onRerollSeed,
  onSelectWeapon,
  onBack,
}) => {
  const available = WEAPON_IDS.filter(
    (id) => !WEAPONS[id].unlockByShop || fourthWeaponUnlocked
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Escape') {
        onBack();
      } else if (e.code === 'Digit1' && available[0]) {
        onSelectWeapon(available[0]);
      } else if (e.code === 'Digit2' && available[1]) {
        onSelectWeapon(available[1]);
      } else if (e.code === 'Digit3' && available[2]) {
        onSelectWeapon(available[2]);
      } else if (e.code === 'Digit4' && available[3]) {
        onSelectWeapon(available[3]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [available, onBack, onSelectWeapon]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#280f0f]/88 overflow-y-auto">
      <div className="w-full max-w-3xl bg-[#3a1616] border border-[#aa6b3f] rounded-lg p-5 sm:p-7 my-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#f4e6c3] tracking-tight">
              Choose Starting Weapon
            </h2>
            <div className="text-xs sm:text-sm text-[#d8b773]/80 mt-1 flex items-center gap-2 flex-wrap">
              <span className={mode === 'daily' ? 'text-[#f4e6c3] font-semibold' : 'text-[#d8b773] font-semibold'}>
                {mode === 'daily' ? `Daily Challenge · ${dailyDate} UTC` : `Free Run · Seed #${freeSeed}`}
              </span>
              {mode === 'free' && (
                <button
                  type="button"
                  onClick={onRerollSeed}
                  className="text-xs text-[#f4e6c3]/85 hover:text-[#f4e6c3] underline underline-offset-2 cursor-pointer py-1 px-1.5"
                >
                  New Seed
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-4 bg-[#552222] hover:bg-[#692b2b] border border-[#aa6b3f] hover:border-[#d8b773] text-[#f4e6c3] text-sm font-medium rounded-md transition-colors cursor-pointer"
          >
            Back
          </button>
        </div>

        <div className={`grid grid-cols-1 ${available.length === 4 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3.5`}>
          {available.map((id, idx) => {
            const def = WEAPONS[id];
            return (
              <button
                key={id}
                type="button"
                data-start={idx === 0 ? 'true' : undefined}
                onClick={() => onSelectWeapon(id)}
                className="group text-left min-h-[132px] p-4 bg-[#552222] hover:bg-[#692b2b] border border-[#aa6b3f]/75 hover:border-[#f4e6c3] rounded-md transition-all cursor-pointer flex flex-col justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4e6c3]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <WeaponGlyph id={id} size={26} />
                      <div className="min-w-0">
                        <div className="font-bold text-[#f4e6c3] text-base truncate">{def.name}</div>
                        <div className="text-xs text-[#d8b773]/85 truncate">{def.role}</div>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs text-[#d8b773] shrink-0">[{idx + 1}]</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#f4e6c3]/85 leading-snug">{def.description}</p>
                </div>

                <div className="text-xs font-mono-num text-[#d8b773]/85 flex items-center justify-between pt-2 border-t border-[#aa6b3f]/40">
                  <span>DMG {def.damage[0]}</span>
                  <span className="text-[#f4e6c3] group-hover:translate-x-0.5 transition-transform font-sans font-semibold">
                    Deploy →
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
