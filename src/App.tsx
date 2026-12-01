import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DebugOverlay } from './dev/DebugOverlay';
import { ShopUpgradeId, WeaponId } from './game/config';
import { GameEngine, GameMode, HudSnapshot, RunSummary } from './game/engine';
import { generateRandomSeed, getUtcDailyInfo } from './game/rng';
import {
  GameSettings,
  loadSave,
  purchaseShopUpgrade,
  resetSaveStorage,
  SaveData,
} from './game/save';
import { UpgradeOption } from './game/systems/upgrades';
import { Codex } from './ui/Codex';
import { GameOver } from './ui/GameOver';
import { Hud } from './ui/Hud';
import { LevelUp } from './ui/LevelUp';
import { Pause } from './ui/Pause';
import { Settings } from './ui/Settings';
import { Shop } from './ui/Shop';
import { Title } from './ui/Title';
import { WeaponSelect } from './ui/WeaponSelect';

type Screen =
  | 'title'
  | 'weapon_select'
  | 'playing'
  | 'level_up'
  | 'paused'
  | 'gameover';

type SubModal = 'none' | 'shop' | 'codex' | 'settings';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [engineInstance, setEngineInstance] = useState<GameEngine | null>(null);

  const queryParams = useMemo(() => {
    if (typeof window === 'undefined') return { debug: false, autostart: false };
    const sp = new URLSearchParams(window.location.search);
    return {
      debug: sp.get('debug') === '1',
      autostart: sp.get('autostart') === '1',
    };
  }, []);

  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [screen, setScreen] = useState<Screen>('title');
  const [subModal, setSubModal] = useState<SubModal>('none');
  const [selectedMode, setSelectedMode] = useState<GameMode>('free');
  const [freeSeed, setFreeSeed] = useState<number>(() => generateRandomSeed());

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [offers, setOffers] = useState<UpgradeOption[]>([]);
  const [rerollsLeft, setRerollsLeft] = useState<number>(0);
  const [summary, setSummary] = useState<RunSummary | null>(null);

  // Mirror state machine to document.body.dataset.state for accessibility & testing
  useEffect(() => {
    const bodyState =
      screen === 'playing'
        ? 'playing'
        : screen === 'paused' || screen === 'level_up'
          ? 'paused'
          : screen === 'gameover'
            ? 'gameover'
            : 'title';
    document.body.dataset.state = bodyState;
  }, [screen]);

  // Mount isolated Canvas2D engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine({
      onHudUpdate: (nextHud) => setHud(nextHud),
      onLevelUpOffers: (nextOffers, nextRerolls) => {
        setOffers(nextOffers);
        setRerollsLeft(nextRerolls);
        setScreen('level_up');
      },
      onPauseChanged: (paused) => {
        setScreen(paused ? 'paused' : 'playing');
        if (!paused) setSubModal('none');
      },
      onRunFinished: (runSummary, updatedSave) => {
        setSave(updatedSave);
        setSummary(runSummary);
        setScreen('gameover');
      },
      onSaveChanged: (updatedSave) => {
        setSave(updatedSave);
      },
    });

    engineRef.current = engine;
    setEngineInstance(engine);
    engine.mount(canvas);

    if (queryParams.autostart) {
      setScreen('playing');
      engine.startRun({ mode: 'free', weapon: 'pulse_blaster', fromGesture: false });
    }

    return () => {
      engine.unmount();
      engineRef.current = null;
      setEngineInstance(null);
    };
  }, [queryParams.autostart]);

  const daily = getUtcDailyInfo();

  const handleOpenModeSelect = useCallback((mode: GameMode) => {
    engineRef.current?.audio.unlock();
    setSelectedMode(mode);
    if (mode === 'free') {
      setFreeSeed(generateRandomSeed());
    }
    setSubModal('none');
    setScreen('weapon_select');
  }, []);

  const handleSelectWeapon = useCallback(
    (weapon: WeaponId) => {
      const engine = engineRef.current;
      if (!engine) return;
      (document.activeElement as HTMLElement | null)?.blur?.();
      setSummary(null);
      setSubModal('none');
      setScreen('playing');
      engine.startRun({
        mode: selectedMode,
        weapon,
        seed: selectedMode === 'daily' ? daily.seed : freeSeed,
      });
    },
    [selectedMode, daily.seed, freeSeed]
  );

  const handleSelectUpgrade = useCallback((index: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    setScreen('playing');
    engine.selectUpgrade(index);
  }, []);

  const handleRerollOffers = useCallback(() => {
    engineRef.current?.rerollOffers();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleResume = useCallback(() => {
    setSubModal('none');
    engineRef.current?.resumeGame();
  }, []);

  const handleRetry = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    setSummary(null);
    setSubModal('none');
    setScreen('playing');
    engine.retryRun();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
    setSummary(null);
    setSubModal('none');
    setScreen('title');
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleUpdateSettings = useCallback((partial: Partial<GameSettings>) => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = engine.updateSettings(partial);
    setSave(next);
  }, []);

  const handleBuyUpgrade = useCallback((id: ShopUpgradeId) => {
    setSave((prev) => {
      const updated = purchaseShopUpgrade(prev, id);
      if (!updated) return prev;
      engineRef.current?.syncSave(updated);
      return updated;
    });
  }, []);

  const handleResetSave = useCallback(() => {
    const fresh = resetSaveStorage();
    setSave(fresh);
    engineRef.current?.syncSave(fresh);
  }, []);

  const showGameplayHud =
    hud !== null &&
    (screen === 'playing' || screen === 'level_up' || screen === 'paused');

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#280f0f]">
      {/* Isolated full-viewport game canvas outside React's render loop */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        className="fixed inset-0 w-full h-full block"
      />

      {/* Active Gameplay HUD */}
      {showGameplayHud && (
        <Hud
          hud={hud}
          muted={save.settings.muted}
          onPause={handlePause}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Title Screen */}
      {screen === 'title' && subModal === 'none' && (
        <Title
          save={save}
          onStartDaily={() => handleOpenModeSelect('daily')}
          onStartFree={() => handleOpenModeSelect('free')}
          onOpenShop={() => setSubModal('shop')}
          onOpenCodex={() => setSubModal('codex')}
          onOpenSettings={() => setSubModal('settings')}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Starting Weapon Select */}
      {screen === 'weapon_select' && (
        <WeaponSelect
          mode={selectedMode}
          dailyDate={daily.dateStr}
          freeSeed={freeSeed}
          fourthWeaponUnlocked={(save.shopRanks.fourth_weapon ?? 0) > 0}
          onRerollSeed={() => setFreeSeed(generateRandomSeed())}
          onSelectWeapon={handleSelectWeapon}
          onBack={() => setScreen('title')}
        />
      )}

      {/* Level-Up Choice Modal */}
      {screen === 'level_up' && hud && (
        <LevelUp
          level={hud.level}
          offers={offers}
          rerollsLeft={rerollsLeft}
          onSelect={handleSelectUpgrade}
          onReroll={handleRerollOffers}
        />
      )}

      {/* Pause Modal */}
      {screen === 'paused' && subModal === 'none' && (
        <Pause
          onResume={handleResume}
          onRestart={handleRetry}
          onOpenSettings={() => setSubModal('settings')}
          onQuitToTitle={handleReturnToTitle}
        />
      )}

      {/* Game Over / Victory Screen */}
      {screen === 'gameover' && summary && subModal === 'none' && (
        <GameOver
          summary={summary}
          onRetry={handleRetry}
          onOpenShop={() => setSubModal('shop')}
          onTitle={handleReturnToTitle}
        />
      )}

      {/* Meta Overlays: Shop, Codex, Settings */}
      {subModal === 'shop' && (
        <Shop
          save={save}
          onBuy={handleBuyUpgrade}
          onClose={() => setSubModal('none')}
        />
      )}

      {subModal === 'codex' && (
        <Codex save={save} onClose={() => setSubModal('none')} />
      )}

      {subModal === 'settings' && (
        <Settings
          settings={save.settings}
          onUpdate={handleUpdateSettings}
          onResetSave={handleResetSave}
          onClose={() => setSubModal('none')}
        />
      )}

      {/* Optional ?debug=1 developer overlay */}
      {queryParams.debug && <DebugOverlay engine={engineInstance} />}
    </main>
  );
}
