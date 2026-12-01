import React, { useState } from 'react';
import { COMBOS } from '../game/config';
import { RunSummary } from '../game/engine';
import { ElementGlyph, formatTime } from './ElementGlyph';

interface GameOverProps {
  summary: RunSummary;
  onRetry: () => void;
  onOpenShop: () => void;
  onTitle: () => void;
}

export const GameOver: React.FC<GameOverProps> = ({
  summary,
  onRetry,
  onOpenShop,
  onTitle,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(summary.shareText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = summary.shareText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#280f0f]/88 overflow-y-auto">
      <div
        className={`w-full max-w-lg bg-[#3a1616] border rounded-lg p-5 sm:p-6 my-auto ${
          summary.victory ? 'border-[#f4e6c3]' : 'border-[#aa6b3f]'
        }`}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="text-xs font-mono-num text-[#d8b773]/85">
              {summary.mode === 'daily'
                ? `DAILY CHALLENGE · ${summary.dailyDate} UTC`
                : `FREE RUN · SEED #${summary.seed}`}
            </div>
            <h2
              className={`text-2xl sm:text-3xl font-black tracking-tight mt-0.5 ${
                summary.victory ? 'text-[#f4e6c3]' : 'text-[#d8b773]'
              }`}
            >
              {summary.victory ? 'CORE DESTROYED' : 'RUN ENDED'}
            </h2>
          </div>

          <div className="text-right">
            <div className="text-[11px] text-[#d8b773]/80 uppercase tracking-wider">Score</div>
            <div className="font-mono-num text-2xl font-black text-[#f4e6c3]">
              {summary.score.toLocaleString()}
            </div>
            <div className="text-xs font-mono-num text-[#d8b773]">
              {summary.isNewBest ? 'NEW BEST' : `BEST ${summary.bestScore.toLocaleString()}`}
            </div>
          </div>
        </div>

        {/* Stat tiles */}
        <div className="grid grid-cols-3 gap-2.5 mb-4">
          <div className="bg-[#552222] border border-[#aa6b3f]/65 rounded p-3">
            <div className="text-[11px] text-[#d8b773]/85 uppercase tracking-wider">Time</div>
            <div className="font-mono-num text-lg font-bold text-[#f4e6c3] mt-0.5">
              {formatTime(summary.elapsedSec)}
            </div>
          </div>
          <div className="bg-[#552222] border border-[#aa6b3f]/65 rounded p-3">
            <div className="text-[11px] text-[#d8b773]/85 uppercase tracking-wider">Kills</div>
            <div className="font-mono-num text-lg font-bold text-[#f4e6c3] mt-0.5">
              {summary.kills.toLocaleString()}
            </div>
          </div>
          <div className="bg-[#552222] border border-[#aa6b3f]/65 rounded p-3">
            <div className="text-[11px] text-[#d8b773]/85 uppercase tracking-wider">Credits</div>
            <div className="font-mono-num text-lg font-bold text-[#d8b773] mt-0.5">
              +{summary.creditsEarned}
            </div>
          </div>
        </div>

        {summary.bossHpRemainingPct !== null && (
          <div className="text-xs text-[#d8b773] font-mono-num mb-3">
            Boss &quot;The Core&quot; HP remaining: {summary.bossHpRemainingPct}%
          </div>
        )}

        {/* Active combos breakdown */}
        <div className="mb-4">
          <div className="text-xs text-[#d8b773]/85 mb-2 flex items-center justify-between">
            <span>Combos Triggered ({summary.activeCombos.length}/7)</span>
            {summary.newCombosDiscovered.length > 0 && (
              <span className="text-[#f4e6c3] font-semibold">
                +{summary.newCombosDiscovered.length} New Codex Discovery!
              </span>
            )}
          </div>
          {summary.activeCombos.length === 0 ? (
            <div className="text-xs text-[#d8b773]/70">
              Pair two elemental modifiers (e.g. Ignite + Volatile) next run to unleash a Combo.
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {summary.activeCombos.map((id) => {
                const def = COMBOS[id];
                return (
                  <div
                    key={id}
                    className="flex items-center gap-1.5 px-2.5 py-1 bg-[#552222] border rounded text-xs font-semibold text-[#f4e6c3]"
                    style={{ borderColor: def.color }}
                  >
                    <ElementGlyph tag={def.tags[0]} size={13} />
                    <ElementGlyph tag={def.tags[1]} size={13} />
                    <span>{def.name}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Share result strip */}
        <div className="bg-[#280f0f] border border-[#aa6b3f]/70 rounded p-2.5 mb-5 flex items-center justify-between gap-2">
          <div className="font-mono-num text-xs text-[#f4e6c3]/85 truncate">{summary.shareText}</div>
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[44px] px-3.5 bg-[#552222] hover:bg-[#692b2b] border border-[#aa6b3f] hover:border-[#d8b773] text-[#f4e6c3] text-xs font-semibold rounded shrink-0 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? 'Copied!' : 'Copy Result'}
          </button>
        </div>

        {/* Primary Action Row */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRetry}
            className="min-h-[48px] flex-1 bg-[#d8b773] hover:bg-[#f4e6c3] text-[#280f0f] font-bold text-sm rounded-md transition-colors cursor-pointer"
          >
            Retry Now
          </button>
          <button
            type="button"
            onClick={onOpenShop}
            className="min-h-[44px] px-5 bg-[#552222] hover:bg-[#692b2b] border border-[#d8b773] text-[#f4e6c3] font-semibold text-sm rounded-md transition-colors cursor-pointer"
          >
            Shop
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="min-h-[44px] px-5 bg-transparent hover:bg-[#552222]/80 border border-[#aa6b3f]/75 text-[#d8b773] font-medium text-sm rounded-md transition-colors cursor-pointer"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
};
