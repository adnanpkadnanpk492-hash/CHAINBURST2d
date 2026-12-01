import React from 'react';
import { SHOP_UPGRADE_IDS, SHOP_UPGRADES, ShopUpgradeId } from '../game/config';
import { SaveData } from '../game/save';

interface ShopProps {
  save: SaveData;
  onBuy: (id: ShopUpgradeId) => void;
  onClose: () => void;
}

export const Shop: React.FC<ShopProps> = ({ save, onBuy, onClose }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#280f0f]/90 overflow-y-auto">
      <div className="w-full max-w-3xl bg-[#3a1616] border border-[#aa6b3f] rounded-lg p-5 sm:p-6 my-auto max-h-[92vh] flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 shrink-0">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#f4e6c3]">Meta Upgrade Shop</h2>
            <div className="text-sm font-mono-num text-[#d8b773] font-semibold mt-0.5">
              Balance: {save.credits.toLocaleString()} Credits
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
          {SHOP_UPGRADE_IDS.map((id) => {
            const def = SHOP_UPGRADES[id];
            const rank = save.shopRanks[id] ?? 0;
            const maxed = rank >= def.maxRank;
            const cost = maxed ? 0 : def.costs[rank];
            const canAfford = !maxed && save.credits >= cost;

            return (
              <div
                key={id}
                className="p-4 bg-[#552222] border border-[#aa6b3f]/70 rounded-md flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="font-bold text-[#f4e6c3] text-base">{def.name}</h3>
                    <span className="font-mono-num text-xs text-[#d8b773]">
                      Rank {rank}/{def.maxRank}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#f4e6c3]/85 leading-snug mb-2">
                    {def.description}
                  </p>
                  <div className="flex items-center gap-1.5">
                    {Array.from({ length: def.maxRank }).map((_, idx) => (
                      <div
                        key={idx}
                        className={`h-1.5 flex-1 rounded-sm ${
                          idx < rank ? 'bg-[#d8b773]' : 'bg-[#280f0f]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#aa6b3f]/40">
                  <span className="text-xs font-mono-num text-[#d8b773]/85">
                    {def.bonusLabel(rank)}
                  </span>

                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuy(id)}
                    className={`min-h-[44px] px-4 rounded text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                      maxed
                        ? 'bg-[#3a1616] border border-[#d8b773]/60 text-[#f4e6c3] cursor-default'
                        : canAfford
                          ? 'bg-[#d8b773] hover:bg-[#f4e6c3] text-[#280f0f] cursor-pointer'
                          : 'bg-[#3a1616] border border-[#aa6b3f]/40 text-[#d8b773]/45 cursor-not-allowed'
                    }`}
                  >
                    {maxed ? 'MAXED' : `Buy · ${cost}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
