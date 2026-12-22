export type MediaTabId = 'overview' | 'trailers' | 'screenshots' | 'gameplay';

export interface MediaTabItem {
  id: MediaTabId;
  label: string;
  count?: number;
}

interface GameMediaTabsProps {
  tabs: MediaTabItem[];
  activeTab: MediaTabId;
  onChange: (tab: MediaTabId) => void;
}

export function GameMediaTabs({ tabs, activeTab, onChange }: GameMediaTabsProps) {
  return (
    <nav
      aria-label="Game archive sections"
      className="flex items-center gap-2 overflow-x-auto rounded-2xl border border-[#292930] bg-[#131317]/90 p-1.5 backdrop-blur-md"
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer sm:text-sm ${
              isActive
                ? 'bg-slate-100 text-zinc-950 shadow-sm'
                : 'text-slate-300 hover:bg-[#1b1b21] hover:text-white'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${
                  isActive ? 'bg-zinc-900/15 text-zinc-950' : 'bg-[#1b1b21] text-slate-400'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
