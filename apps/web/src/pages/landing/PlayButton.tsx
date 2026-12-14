import { Pause, Play } from 'lucide-react';

/** Every film on the homepage can be stopped (WCAG 2.2.2). */
export function PlayButton({ playing, onClick }: { playing: boolean; onClick: () => void }) {
  const Icon = playing ? Pause : Play;
  return (
    <button
      type="button"
      className="lp-play"
      data-paused={playing ? undefined : ''}
      aria-label={`${playing ? 'Pause' : 'Play'} the animation`}
      onClick={onClick}
    >
      <Icon fill="currentColor" aria-hidden />
    </button>
  );
}
