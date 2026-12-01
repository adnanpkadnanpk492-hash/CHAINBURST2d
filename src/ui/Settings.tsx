import React, { useState } from 'react';
import { GameSettings } from '../game/save';

interface SettingsProps {
  settings: GameSettings;
  onUpdate: (partial: Partial<GameSettings>) => void;
  onResetSave: () => void;
  onClose: () => void;
}

export const Settings: React.FC<SettingsProps> = ({
  settings,
  onUpdate,
  onResetSave,
  onClose,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Fullscreen may be disallowed in sandboxed iframes
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#280f0f]/90 overflow-y-auto">
      <div className="w-full max-w-md bg-[#3a1616] border border-[#aa6b3f] rounded-lg p-5 sm:p-6 my-auto">
        <div className="flex items-center justify-between gap-3 mb-5">
          <h2 className="text-xl sm:text-2xl font-bold text-[#f4e6c3]">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 bg-[#552222] hover:bg-[#692b2b] border border-[#aa6b3f] hover:border-[#d8b773] text-[#f4e6c3] text-sm font-semibold rounded-md transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>

        <div className="space-y-4">
          {/* Audio sliders */}
          <label className="block">
            <div className="flex items-center justify-between text-sm text-[#f4e6c3] mb-1.5">
              <span>Master Volume</span>
              <span className="font-mono-num text-xs text-[#d8b773]">
                {Math.round(settings.masterVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.masterVolume * 100)}
              onChange={(e) => onUpdate({ masterVolume: Number(e.target.value) / 100, muted: false })}
              className="w-full accent-[#d8b773] h-2 cursor-pointer"
            />
          </label>

          <label className="block">
            <div className="flex items-center justify-between text-sm text-[#f4e6c3] mb-1.5">
              <span>SFX Volume</span>
              <span className="font-mono-num text-xs text-[#d8b773]">
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.sfxVolume * 100)}
              onChange={(e) => onUpdate({ sfxVolume: Number(e.target.value) / 100 })}
              className="w-full accent-[#d8b773] h-2 cursor-pointer"
            />
          </label>

          <label className="block">
            <div className="flex items-center justify-between text-sm text-[#f4e6c3] mb-1.5">
              <span>Music Volume</span>
              <span className="font-mono-num text-xs text-[#d8b773]">
                {Math.round(settings.musicVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.musicVolume * 100)}
              onChange={(e) => onUpdate({ musicVolume: Number(e.target.value) / 100 })}
              className="w-full accent-[#d8b773] h-2 cursor-pointer"
            />
          </label>

          {/* Toggles */}
          <div className="pt-2 border-t border-[#aa6b3f]/40 space-y-2.5">
            <ToggleRow
              label="Screen Shake"
              checked={settings.screenShake}
              onToggle={() => onUpdate({ screenShake: !settings.screenShake })}
            />
            <ToggleRow
              label="Reduced Flashing"
              checked={settings.reducedFlashing}
              onToggle={() => onUpdate({ reducedFlashing: !settings.reducedFlashing })}
            />
            <ToggleRow
              label="Damage Numbers"
              checked={settings.damageNumbers}
              onToggle={() => onUpdate({ damageNumbers: !settings.damageNumbers })}
            />
          </div>

          {/* Fullscreen & Save reset */}
          <div className="pt-3 border-t border-[#aa6b3f]/40 flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={toggleFullscreen}
              className="min-h-[44px] px-4 bg-[#552222] hover:bg-[#692b2b] border border-[#aa6b3f] hover:border-[#d8b773] text-[#f4e6c3] text-sm font-medium rounded-md transition-colors cursor-pointer"
            >
              Toggle Fullscreen
            </button>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[44px] px-4 bg-transparent hover:bg-[#552222] border border-[#aa6b3f] text-[#d8b773] text-sm font-medium rounded-md transition-colors cursor-pointer"
              >
                Reset Save
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onResetSave();
                  setConfirmReset(false);
                }}
                className="min-h-[44px] px-4 bg-[#aa6b3f] hover:bg-[#d8b773] text-[#280f0f] text-sm font-bold rounded-md transition-colors cursor-pointer"
              >
                Confirm Reset
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onToggle: () => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, checked, onToggle }) => (
  <div className="flex items-center justify-between gap-3">
    <span className="text-sm text-[#f4e6c3]">{label}</span>
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={onToggle}
      className={`min-h-[44px] min-w-[68px] px-3 rounded-md text-xs font-bold border transition-colors cursor-pointer ${
        checked
          ? 'bg-[#d8b773] border-[#f4e6c3] text-[#280f0f]'
          : 'bg-[#552222] border-[#aa6b3f]/70 text-[#d8b773]/80'
      }`}
    >
      {checked ? 'ON' : 'OFF'}
    </button>
  </div>
);
