import { MARK_HEAD, MARK_RING, MARK_STROKE, MARK_WAVES, TILE_VIEWBOX } from '@/utils/brandMark';

/**
 * The Migraine Club mark (utils/brandMark). The head takes currentColor and
 * the waves take `accent`. Without `ring` it is cropped to fill a tile, as in
 * the app's navigation rail.
 */
export const LogoMark = (props: { className?: string; accent?: string; ring?: boolean }) => {
  const ring = props.ring ?? true;
  return (
    <svg
      className={props.className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={ring ? '0 0 32 32' : TILE_VIEWBOX.tight}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ring && <circle {...MARK_RING} stroke="currentColor" strokeWidth={MARK_STROKE.ring} />}
      <path d={MARK_HEAD} stroke="currentColor" strokeWidth={MARK_STROKE.head} />
      {MARK_WAVES.map(d => (
        <path key={d} d={d} stroke={props.accent ?? 'currentColor'} strokeWidth={MARK_STROKE.waves} />
      ))}
    </svg>
  );
};
