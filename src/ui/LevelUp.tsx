import React, { useEffect } from 'react';
import { ELEMENTS, WeaponId } from '../game/config';
import { getComboHintText, UpgradeOption } from '../game/systems/upgrades';
import { ElementGlyph, WeaponGlyph } from './ElementGlyph';

interface LevelUpProps {
  level: number;
  offers: UpgradeOption[];
  rerollsLeft: number;
  onSelect: (index: number) => void;
  onReroll: () => void;
}

export const LevelUp: React.FC<LevelUpProps> = ({
  level,
  offers,
  rerollsLeft,
  onSelect,
  onReroll,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Digit1' && offers[0]) onSelect(0);
      else if (e.code === 'Digit2' && offers[1]) onSelect(1);
      else if (e.code === 'Digit3' && offers[2]) onSelect(2);
      else if (e.code === 'Digit4' && offers[3]) onSelect(3);
      else if (e.code === 'KeyR' && rerollsLeft > 0) onReroll();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [offers, rerollsLeft, onSelect, onReroll]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#280f0f]/86 overflow-y-auto">
      <div className="w-full max-w-3xl bg-[#3a1616] border border-[#d8b773] rounded-lg p-5 sm:p-6 my-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <div className="text-xs font-mono-num text-[#d8b773] tracking-wider">LEVEL {level} REACHED</div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#f4e6c3]">Choose an Upgrade</h2>
          </div>

          {rerollsLeft > 0 && (
            <button
              type="button"
              onClick={onReroll}
              className="min-h-[44px] px-4 bg-[#552222] hover:bg-[#692b2b] border border-[#d8b773] text-[#f4e6c3] text-sm font-semibold rounded-md transition-colors cursor-pointer"
            >
              Reroll [R] ({rerollsLeft})
            </button>
          )}
        </div>

        <div className={`grid grid-cols-1 ${offers.length >= 4 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3`}>
          {offers.map((opt, idx) => {
            const hasCombo = opt.completesCombos.length > 0;
            const accentColor = opt.tag ? ELEMENTS[opt.tag].color : opt.color;

            return (
              <button
                key={`${opt.kind}-${opt.id}`}
                type="button"
                onClick={() => onSelect(idx)}
                className={`text-left min-h-[144px] p-4 bg-[#552222] hover:bg-[#692b2b] border rounded-md transition-all cursor-pointer flex flex-col justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4e6c3] ${
                  hasCombo
                    ? 'border-[#f4e6c3] hover:border-[#f4e6c3]'
                    : 'border-[#aa6b3f]/80 hover:border-[#d8b773]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {opt.kind === 'weapon' && <WeaponGlyph id={opt.id as WeaponId} size={22} />}
                      {opt.kind === 'modifier' && opt.tag && <ElementGlyph tag={opt.tag} size={20} />}
                      {opt.kind === 'passive' && (
                        <span
                          className="w-3.5 h-3.5 rounded-sm shrink-0"
                          style={{ backgroundColor: opt.color }}
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-[#f4e6c3] text-base truncate">{opt.name}</div>
                        <div className="text-xs text-[#d8b773]/85 flex items-center gap-1.5">
                          <span className="capitalize">{opt.kind}</span>
                          {opt.tag && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span style={{ color: accentColor }}>{opt.tag}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-[#d8b773] shrink-0">
                      [{idx + 1}]
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-[#f4e6c3]/85 leading-snug">{opt.description}</p>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-[#aa6b3f]/40">
                  {hasCombo && (
                    <div className="text-xs font-bold text-[#f4e6c3] tracking-wide">
                      UNLOCKS COMBO: {getComboHintText(opt.completesCombos)}
                    </div>
                  )}
                  <div className="text-xs font-mono-num text-[#d8b773]/85 flex items-center justify-between">
                    <span>
                      {opt.currentLevel === 0 ? 'NEW · LV 1' : `LV ${opt.currentLevel} → LV ${opt.nextLevel}`}
                    </span>
                    <span className="text-[#f4e6c3] font-sans font-semibold">Select</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
