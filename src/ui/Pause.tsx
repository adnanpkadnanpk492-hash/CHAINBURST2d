import React from 'react';

interface PauseProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onQuitToTitle: () => void;
}

export const Pause: React.FC<PauseProps> = ({
  onResume,
  onRestart,
  onOpenSettings,
  onQuitToTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#280f0f]/84">
      <div className="w-full max-w-sm bg-[#3a1616] border border-[#aa6b3f] rounded-lg p-6">
        <h2 className="text-2xl font-bold text-[#f4e6c3] tracking-tight mb-1">Paused</h2>
        <p className="text-xs text-[#d8b773]/85 mb-5">Press Esc or P to resume immediately.</p>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="min-h-[46px] w-full bg-[#d8b773] hover:bg-[#f4e6c3] text-[#280f0f] font-bold text-sm rounded-md transition-colors cursor-pointer"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="min-h-[44px] w-full bg-[#552222] hover:bg-[#692b2b] border border-[#aa6b3f] hover:border-[#d8b773] text-[#f4e6c3] font-semibold text-sm rounded-md transition-colors cursor-pointer"
          >
            Restart Run
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[44px] w-full bg-[#552222] hover:bg-[#692b2b] border border-[#aa6b3f] hover:border-[#d8b773] text-[#f4e6c3] font-medium text-sm rounded-md transition-colors cursor-pointer"
          >
            Settings
          </button>
          <button
            type="button"
            onClick={onQuitToTitle}
            className="min-h-[44px] w-full bg-transparent hover:bg-[#552222]/80 border border-[#aa6b3f]/70 text-[#d8b773] font-medium text-sm rounded-md transition-colors cursor-pointer"
          >
            Quit to Title
          </button>
        </div>
      </div>
    </div>
  );
};
