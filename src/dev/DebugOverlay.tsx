import React, { useEffect, useState } from 'react';
import { DebugStats, GameEngine } from '../game/engine';
import { formatTime } from '../ui/ElementGlyph';

interface DebugOverlayProps {
  engine: GameEngine | null;
}

/**
 * Developer debug overlay strictly enabled via `?debug=1`.
 * Displays FPS, entity pool counts, and boss/level-up test controls.
 */
export const DebugOverlay: React.FC<DebugOverlayProps> = ({ engine }) => {
  const [stats, setStats] = useState<DebugStats | null>(null);

  useEffect(() => {
    if (!engine) return;
    const id = window.setInterval(() => {
      setStats(engine.getDebugStats());
    }, 200);
    return () => window.clearInterval(id);
  }, [engine]);

  if (!engine || !stats) return null;

  return (
    <div
      data-testid="debug-overlay"
      className="fixed left-3 top-28 z-50 w-56 bg-[#3a1616]/94 border border-[#d8b773] rounded p-2.5 text-[11px] font-mono-num text-[#f4e6c3] pointer-events-auto"
    >
      <div className="flex items-center justify-between text-[#d8b773] font-bold mb-1.5">
        <span>DEBUG (?debug=1)</span>
        <span>{stats.fps} FPS</span>
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[#f4e6c3]/85 mb-2">
        <span>Time: {formatTime(stats.elapsedSec)}</span>
        <span>Phase: {stats.phase}</span>
        <span>Enemies: {stats.enemies}</span>
        <span>Proj: {stats.projectiles}</span>
        <span>EProj: {stats.enemyProjectiles}</span>
        <span>Gems: {stats.gems}</span>
        <span>Parts: {stats.particles}</span>
        <span>Arcs: {stats.arcs}</span>
      </div>

      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => engine.debugJumpTo430()}
          className="min-h-[36px] px-2.5 bg-[#552222] hover:bg-[#692b2b] border border-[#d8b773] text-[#f4e6c3] rounded text-xs font-semibold cursor-pointer text-left"
        >
          Jump to 4:30 (Boss Test)
        </button>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => engine.debugTriggerLevelUp()}
            className="min-h-[34px] flex-1 px-2 bg-[#552222] hover:bg-[#692b2b] border border-[#aa6b3f] text-[#f4e6c3] rounded text-xs font-semibold cursor-pointer"
          >
            +Level
          </button>
          <button
            type="button"
            onClick={() => engine.debugSpawnBossNow()}
            className="min-h-[34px] flex-1 px-2 bg-[#aa6b3f]/40 hover:bg-[#aa6b3f]/65 border border-[#d8b773] text-[#f4e6c3] rounded text-xs font-semibold cursor-pointer"
          >
            5:00 Boss
          </button>
        </div>
      </div>
    </div>
  );
};
