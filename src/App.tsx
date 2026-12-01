import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ShopUpgradeId, WeaponId } from './game/config';
import type { GameEngine, GameMode, HudSnapshot, RunSummary } from './game/engine';
import { generateRandomSeed, getUtcDailyInfo } from './game/rng';
import {
  GameSettings,
  loadSave,
  purchaseShopUpgrade,
  resetSaveStorage,
  SaveData,
  writeSave,
} from './game/save';
import type { UpgradeOption } from './game/systems/upgrades';
import { Title } from './ui/Title';

// Code-split secondary modals, gameplay HUD, and debug overlay for fast initial load
const Hud = lazy(() => import('./ui/Hud').then((m) => ({ default: m.Hud })));
const WeaponSelect = lazy(() =>
  import('./ui/WeaponSelect').then((m) => ({ default: m.WeaponSelect }))
);
const LevelUp = lazy(() => import('./ui/LevelUp').then((m) => ({ default: m.LevelUp })));
const Pause = lazy(() => import('./ui/Pause').then((m) => ({ default: m.Pause })));
const GameOver = lazy(() => import('./ui/GameOver').then((m) => ({ default: m.GameOver })));
const Shop = lazy(() => import('./ui/Shop').then((m) => ({ default: m.Shop })));
const Codex = lazy(() => import('./ui/Codex').then((m) => ({ default: m.Codex })));
const Settings = lazy(() => import('./ui/Settings').then((m) => ({ default: m.Settings })));
const DebugOverlay = lazy(() =>
  import('./dev/DebugOverlay').then((m) => ({ default: m.DebugOverlay }))
);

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
  const enginePromiseRef = useRef<Promise<GameEngine | null> | null>(null);
  const unmountedRef = useRef(false);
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

  const isViewportLocked = screen !== 'title' || subModal !== 'none';

  // Mirror state machine to document.body attributes for accessibility, scroll locking & testing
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
    document.body.dataset.locked = isViewportLocked ? 'true' : 'false';
    if (isViewportLocked && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [screen, isViewportLocked]);

  // Lazily load and mount the isolated Canvas2D engine after first paint
  const ensureEngine = useCallback((): Promise<GameEngine | null> => {
    if (engineRef.current) return Promise.resolve(engineRef.current);
    if (enginePromiseRef.current) return enginePromiseRef.current;

    const promise = import('./game/engine').then(({ GameEngine: EngineCtor }) => {
      if (unmountedRef.current || !canvasRef.current) return null;
      if (engineRef.current) return engineRef.current;

      const engine = new EngineCtor({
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
      engine.mount(canvasRef.current);
      return engine;
    });

    enginePromiseRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    let timerId: number | null = null;
    let started = false;

    const triggerMount = () => {
      if (started || unmountedRef.current) return;
      started = true;
      window.removeEventListener('pointerdown', triggerMount);
      window.removeEventListener('pointermove', triggerMount);
      window.removeEventListener('keydown', triggerMount);
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      void ensureEngine();
    };

    if (queryParams.autostart) {
      started = true;
      void ensureEngine().then((engine) => {
        if (!engine || unmountedRef.current) return;
        setScreen('playing');
        engine.startRun({ mode: 'free', weapon: 'pulse_blaster', fromGesture: false });
      });
    } else {
      window.addEventListener('pointerdown', triggerMount, { passive: true, once: true });
      window.addEventListener('pointermove', triggerMount, { passive: true, once: true });
      window.addEventListener('keydown', triggerMount, { passive: true, once: true });
      timerId = window.setTimeout(triggerMount, 1600);
    }

    return () => {
      unmountedRef.current = true;
      window.removeEventListener('pointerdown', triggerMount);
      window.removeEventListener('pointermove', triggerMount);
      window.removeEventListener('keydown', triggerMount);
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
      engineRef.current?.unmount();
      engineRef.current = null;
      enginePromiseRef.current = null;
      setEngineInstance(null);
    };
  }, [ensureEngine, queryParams.autostart]);

  const daily = getUtcDailyInfo();

  const handleOpenModeSelect = useCallback(
    (mode: GameMode) => {
      void ensureEngine().then((engine) => engine?.audio.unlock());
      setSelectedMode(mode);
      if (mode === 'free') {
        setFreeSeed(generateRandomSeed());
      }
      setSubModal('none');
      setScreen('weapon_select');
    },
    [ensureEngine]
  );

  const handleSelectWeapon = useCallback(
    (weapon: WeaponId) => {
      (document.activeElement as HTMLElement | null)?.blur?.();
      setSummary(null);
      setSubModal('none');
      setScreen('playing');
      void ensureEngine().then((engine) => {
        if (!engine || unmountedRef.current) return;
        engine.startRun({
          mode: selectedMode,
          weapon,
          seed: selectedMode === 'daily' ? daily.seed : freeSeed,
        });
      });
    },
    [ensureEngine, selectedMode, daily.seed, freeSeed]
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
    if (engineRef.current) {
      engineRef.current.toggleMute();
      return;
    }
    setSave((prev) => {
      const next: SaveData = {
        ...prev,
        settings: { ...prev.settings, muted: !prev.settings.muted },
      };
      writeSave(next);
      return next;
    });
  }, []);

  const handleUpdateSettings = useCallback((partial: Partial<GameSettings>) => {
    const engine = engineRef.current;
    if (engine) {
      const next = engine.updateSettings(partial);
      setSave(next);
      return;
    }
    setSave((prev) => {
      const next: SaveData = {
        ...prev,
        settings: { ...prev.settings, ...partial },
      };
      writeSave(next);
      return next;
    });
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
    <main
      id="game-stage"
      aria-label="Detonaut: Chain Reaction Survivors Arena"
      className={
        isViewportLocked
          ? 'fixed inset-0 z-30 w-full h-full overflow-hidden bg-[#280f0f]'
          : 'relative w-full h-full overflow-hidden bg-[#280f0f]'
      }
    >
      {/* Isolated full-viewport game canvas outside React's render loop */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        aria-label="Detonaut: Chain Reaction Survivors game canvas"
        role="img"
        width={1280}
        height={720}
        className="absolute inset-0 w-full h-full block"
      >
        Detonaut: Chain Reaction Survivors interactive HTML5 Canvas arena. Enable JavaScript to play
        this top-down geometric survivor-roguelite.
      </canvas>

      {/* Title Screen (eagerly rendered for instant FCP/LCP) */}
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

      {/* Lazy-loaded Gameplay HUD & Modals */}
      <Suspense fallback={null}>
        {showGameplayHud && (
          <Hud
            hud={hud}
            muted={save.settings.muted}
            onPause={handlePause}
            onToggleMute={handleToggleMute}
          />
        )}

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

        {screen === 'level_up' && hud && (
          <LevelUp
            level={hud.level}
            offers={offers}
            rerollsLeft={rerollsLeft}
            onSelect={handleSelectUpgrade}
            onReroll={handleRerollOffers}
          />
        )}

        {screen === 'paused' && subModal === 'none' && (
          <Pause
            onResume={handleResume}
            onRestart={handleRetry}
            onOpenSettings={() => setSubModal('settings')}
            onQuitToTitle={handleReturnToTitle}
          />
        )}

        {screen === 'gameover' && summary && subModal === 'none' && (
          <GameOver
            summary={summary}
            onRetry={handleRetry}
            onOpenShop={() => setSubModal('shop')}
            onTitle={handleReturnToTitle}
          />
        )}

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

        {queryParams.debug && <DebugOverlay engine={engineInstance} />}
      </Suspense>
    </main>
  );
}
