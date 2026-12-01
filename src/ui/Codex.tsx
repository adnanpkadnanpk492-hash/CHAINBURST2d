import React from 'react';
import { COMBO_IDS, COMBOS, MODIFIERS } from '../game/config';
import { SaveData } from '../game/save';
import { ElementGlyph } from './ElementGlyph';

interface CodexProps {
  save: SaveData;
  onClose: () => void;
}

export const Codex: React.FC<CodexProps> = ({ save, onClose }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#280f0f]/90 overflow-y-auto">
      <div className="w-full max-w-3xl bg-[#3a1616] border border-[#aa6b3f] rounded-lg p-5 sm:p-6 my-auto max-h-[92vh] flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 shrink-0">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#f4e6c3]">Combo Codex</h2>
            <div className="text-xs sm:text-sm text-[#d8b773]/85 mt-0.5 tabular-nums">
              Discovered {save.discoveredCombos.length} / {COMBO_IDS.length} elemental chain reactions
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 bg-[#552222] hover:bg-[#692b2b] border border-[#aa6b3f] hover:border-[#d8b773] text-[#f4e6c3] text-sm font-semibold rounded-md transition-colors cursor-pointer"
          >
            Back
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto pr-1">
          {COMBO_IDS.map((id) => {
            const def = COMBOS[id];
            const unlocked = save.discoveredCombos.includes(id);
            const modA = MODIFIERS[def.pair[0]];
            const modB = MODIFIERS[def.pair[1]];

            return (
              <div
                key={id}
                className="p-4 bg-[#552222] border rounded-md flex flex-col justify-between gap-2.5"
                style={{ borderColor: unlocked ? def.color : 'rgba(170, 107, 63, 0.45)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-base tracking-wide" style={{ color: unlocked ? def.color : '#aa6b3f' }}>
                    {unlocked ? def.name : '???'}
                  </div>

                  {unlocked ? (
                    <div className="flex items-center gap-1.5 text-xs text-[#f4e6c3]/90">
                      <ElementGlyph tag={def.tags[0]} size={15} />
                      <span>{modA.name}</span>
                      <span className="text-[#aa6b3f]">+</span>
                      <ElementGlyph tag={def.tags[1]} size={15} />
                      <span>{modB.name}</span>
                    </div>
                  ) : (
                    <div className="text-xs font-mono-num text-[#aa6b3f]">LOCKED</div>
                  )}
                </div>

                <p className={`text-xs sm:text-sm leading-snug ${unlocked ? 'text-[#f4e6c3]/85' : 'text-[#d8b773]/60'}`}>
                  {unlocked
                    ? def.description
                    : 'Combine two elemental modifiers during a run to discover this chain reaction.'}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
