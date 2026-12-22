import { GameMediaCard } from '@/components/media/GameMediaCard';
import type { GameMedia } from '@/types/game';

interface GameScreenshotGridProps {
  screenshots: GameMedia[];
  onSelectIndex: (index: number) => void;
}

export function GameScreenshotGrid({ screenshots, onSelectIndex }: GameScreenshotGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {screenshots.map((shot, idx) => (
        <GameMediaCard
          key={shot.id}
          media={shot}
          onSelect={() => onSelectIndex(idx)}
        />
      ))}
    </div>
  );
}
