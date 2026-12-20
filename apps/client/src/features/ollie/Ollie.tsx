import type { GrowthItem } from './growth';
import { useId } from 'react';

/**
 * Ollie, the otter who keeps the diary company on Home. One illustration with
 * a pose per situation; the pose never carries information the text next to it
 * does not, so the drawing is decorative (aria-hidden) unless a label is given.
 */
export type OlliePose = 'ask' | 'good' | 'milestone' | 'missed' | 'headache' | 'migraine' | 'rest';

type EyesKind = 'open' | 'happy' | 'calm' | 'worried';
type MouthKind = 'smile' | 'big' | 'flat' | 'wobble';
type Prop = 'pebble' | 'dashed' | 'glass' | null;

type PoseConfig = {
  eyes: EyesKind;
  mouth: MouthKind;
  prop: Prop;
  arms: 'hold' | 'up' | 'none';
  water: boolean;
  blanket: boolean;
  icepack: boolean;
  bubble: boolean;
  juggle: boolean;
};

const BASE: PoseConfig = { eyes: 'open', mouth: 'smile', prop: 'pebble', arms: 'hold', water: true, blanket: false, icepack: false, bubble: false, juggle: false };

const POSES: Record<OlliePose, PoseConfig> = {
  ask: { ...BASE, bubble: true },
  good: { ...BASE, eyes: 'happy' },
  milestone: { ...BASE, eyes: 'happy', mouth: 'big', prop: null, arms: 'up', water: false, juggle: true },
  missed: { ...BASE, mouth: 'wobble', prop: 'dashed' },
  headache: { ...BASE, eyes: 'worried', mouth: 'wobble', prop: 'glass', water: false },
  migraine: { ...BASE, eyes: 'calm', mouth: 'flat', prop: null, arms: 'none', water: false, blanket: true, icepack: true },
  rest: { ...BASE, eyes: 'calm', mouth: 'flat', prop: null, arms: 'none', water: false, blanket: true },
};

function Eyes({ kind, id }: { kind: EyesKind; id: string }) {
  if (kind === 'happy') {
    return (
      <path d="M42.5 51.5q4.5-5.5 9 0M68.5 51.5q4.5-5.5 9 0" fill="none" stroke="#2a211d" strokeWidth="2.6" strokeLinecap="round" />
    );
  }
  if (kind === 'calm') {
    return (
      <>
        <path d="M42.5 50q4.5 3.6 9 0M68.5 50q4.5 3.6 9 0" fill="none" stroke="#2a211d" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M43 50.6l-1.6 1.6M77 50.6l1.6 1.6" stroke="#2a211d" strokeWidth="1.6" strokeLinecap="round" />
      </>
    );
  }
  if (kind === 'worried') {
    return (
      <>
        <ellipse cx="47" cy="51" rx="4" ry="4.6" fill={`url(#${id}e)`} />
        <ellipse cx="73" cy="51" rx="4" ry="4.6" fill={`url(#${id}e)`} />
        <circle cx="48.4" cy="49.2" r="1.5" fill="#fff" />
        <circle cx="74.4" cy="49.2" r="1.5" fill="#fff" />
        <path d="M42 44.2q4-1 8.5-3.4M78 44.2q-4-1-8.5-3.4" fill="none" stroke="#583c2d" strokeWidth="2" strokeLinecap="round" />
      </>
    );
  }
  return (
    <>
      <ellipse cx="47" cy="50" rx="4.4" ry="5" fill={`url(#${id}e)`} />
      <ellipse cx="73" cy="50" rx="4.4" ry="5" fill={`url(#${id}e)`} />
      <circle cx="48.6" cy="48" r="1.7" fill="#fff" />
      <circle cx="74.6" cy="48" r="1.7" fill="#fff" />
      <circle cx="45.7" cy="52.2" r=".8" fill="#fff" opacity=".8" />
      <circle cx="71.7" cy="52.2" r=".8" fill="#fff" opacity=".8" />
    </>
  );
}

function Mouth({ kind }: { kind: MouthKind }) {
  if (kind === 'big') {
    return (
      <>
        <path d="M54.5 66q5.5 8 11 0q-5.5 1.4-11 0z" fill="#2a211d" />
        <path d="M57 69.6q3 2.2 6 0q-3-1.6-6 0z" fill="#d9786c" />
      </>
    );
  }
  if (kind === 'flat') {
    return (
      <path d="M57 67.5q3 .8 6 0" fill="none" stroke="#2a211d" strokeWidth="1.6" strokeLinecap="round" />
    );
  }
  if (kind === 'wobble') {
    return (
      <path d="M55.5 68q1.5-1.6 3 0t3 0 3 0" fill="none" stroke="#2a211d" strokeWidth="1.5" strokeLinecap="round" />
    );
  }
  return (
    <path d="M55.5 66.5q2.2 2.4 4.5 0q2.3 2.4 4.5 0" fill="none" stroke="#2a211d" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  );
}

function PropShape({ kind, id }: { kind: Prop; id: string }) {
  if (kind === 'pebble') {
    return (
      <>
        <ellipse cx="60" cy="96" rx="12" ry="8.5" fill={`url(#${id}p)`} />
        <path d="M53 92.5q4-2.6 9-2.2" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".7" />
      </>
    );
  }
  if (kind === 'dashed') {
    return (
      <>
        <ellipse cx="60" cy="96" rx="12" ry="8.5" fill="#f4e8d6" fillOpacity=".35" stroke="#7d8a80" strokeWidth="1.6" strokeDasharray="3.2 2.8" />
        <path d="M58.4 94.2q.2-2.4 2.2-2.4t2 1.8c0 1.6-2.2 1.6-2.2 3.4M60.4 99.4v.2" fill="none" stroke="#7d8a80" strokeWidth="1.4" strokeLinecap="round" />
      </>
    );
  }
  if (kind === 'glass') {
    return (
      <>
        <path d="M50.5 82h19l-2.2 22.5a3 3 0 0 1-3 2.7h-8.6a3 3 0 0 1-3-2.7z" fill="#eef5f5" fillOpacity=".85" stroke="#8fb0b4" strokeWidth="1.3" />
        <path d="M51.6 89.5h16.8l-1.5 15a2.2 2.2 0 0 1-2.2 2h-9.4a2.2 2.2 0 0 1-2.2-2z" fill="#a9d0d5" opacity=".9" />
        <path d="M51.6 89.5q8.4 2 16.8 0" fill="none" stroke="#d7ecee" strokeWidth="1.2" />
        <path d="M54 85v17" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".8" />
        <circle cx="63" cy="97" r="1.1" fill="#fff" opacity=".8" />
        <circle cx="60.5" cy="101" r=".8" fill="#fff" opacity=".8" />
      </>
    );
  }
  return null;
}

export function Ollie({ pose, size = 96, label, animate = true, items = [] }: { pose: OlliePose; size?: number; label?: string; animate?: boolean; items?: GrowthItem[] }) {
  const id = `ollie${useId().replace(/:/g, '')}`;
  const p = POSES[pose];
  const has = (item: GrowthItem) => items.includes(item);
  return (
    <svg
      width={size}
      height={Math.round((size * 146) / 120)}
      viewBox="0 -6 120 146"
      className={animate ? 'mc-ollie mc-ollie-bob' : 'mc-ollie'}
      data-pose={pose}
      data-items={items.length ? items.join(' ') : undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      style={{ flexShrink: 0, overflow: 'visible' }}
    >
      <defs>
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a77c5f" />
          <stop offset=".55" stopColor="#8a634b" />
          <stop offset="1" stopColor="#6b4a37" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a634b" />
          <stop offset="1" stopColor="#583c2d" />
        </linearGradient>
        <radialGradient id={`${id}c`} cx=".5" cy=".35" r=".7">
          <stop offset="0" stopColor="#fbf2e4" />
          <stop offset=".7" stopColor="#f4e8d6" />
          <stop offset="1" stopColor="#e3cfb4" />
        </radialGradient>
        <radialGradient id={`${id}e`} cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#4a3a32" />
          <stop offset="1" stopColor="#2a211d" />
        </radialGradient>
        <linearGradient id={`${id}w2`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9fc0c2" />
          <stop offset="1" stopColor="#5f8487" />
        </linearGradient>
        <radialGradient id={`${id}p`} cx=".38" cy=".3" r=".85">
          <stop offset="0" stopColor="#e4e7df" />
          <stop offset=".6" stopColor="#b9c2b6" />
          <stop offset="1" stopColor="#8d9a8f" />
        </radialGradient>
        <linearGradient id={`${id}k`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7f9a9e" />
          <stop offset="1" stopColor="#4f676b" />
        </linearGradient>
        <linearGradient id={`${id}i`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e3f1f3" />
          <stop offset="1" stopColor="#9ec6cc" />
        </linearGradient>
      </defs>
      {!p.water && <ellipse cx="60" cy="133" rx="33" ry="4.2" fill="#000" opacity=".12" />}
      <path d="M80 122c14 2 26-4 27-16c.5-6-3-10-6.5-9.5c-1.6 6-6 12.5-14 15.5c-3.4 1.3-6 2.4-8.5 3z" fill={`url(#${id}b)`} />
      <path d="M100.5 96.5c2 3.2 1.8 8.4-1 12.4" fill="none" stroke="#a77c5f" strokeWidth="1.4" strokeLinecap="round" opacity=".6" />
      <path d="M60 64c-19 0-29 20-29 41c0 17 13 27 29 27s29-10 29-27c0-21-10-41-29-41z" fill={`url(#${id}f)`} />
      <path d="M60 80c-11 0-17.5 11-17.5 24c0 12 7.5 19.5 17.5 19.5s17.5-7.5 17.5-19.5c0-13-6.5-24-17.5-24z" fill={`url(#${id}c)`} />
      <ellipse cx="45" cy="130.5" rx="10" ry="5" fill="#6b4a37" />
      <ellipse cx="75" cy="130.5" rx="10" ry="5" fill="#6b4a37" />
      <path d="M41 129.5v2.6M45 129v3M49 129.5v2.6M71 129.5v2.6M75 129v3M79 129.5v2.6" stroke="#583c2d" strokeWidth="1.1" strokeLinecap="round" />
      <circle cx="32" cy="36" r="6" fill="#8a634b" />
      <circle cx="88" cy="36" r="6" fill="#8a634b" />
      <circle cx="32.8" cy="36.6" r="2.9" fill="#c99a83" />
      <circle cx="87.2" cy="36.6" r="2.9" fill="#c99a83" />
      <ellipse cx="60" cy="50" rx="31" ry="27.5" fill={`url(#${id}f)`} />
      <path d="M40 30q20-10 40 0" fill="none" stroke="#a77c5f" strokeWidth="3" strokeLinecap="round" opacity=".55" />
      <path d="M31.5 55c0-9 6.5-15.5 15-15.5c5 0 8.6 1.8 13.5-2.4c4.9 4.2 8.5 2.4 13.5 2.4c8.5 0 15 6.5 15 15.5c0 13.5-12.5 22.4-28.5 22.4s-28.5-8.9-28.5-22.4z" fill={`url(#${id}c)`} />
      <ellipse cx="38.5" cy="60" rx="4.6" ry="2.8" fill="#e7a493" opacity=".45" />
      <ellipse cx="81.5" cy="60" rx="4.6" ry="2.8" fill="#e7a493" opacity=".45" />
      {has('flower') && (
        <g data-item="flower">
          <circle cx="86" cy="27" r="3.3" fill="#f3dfa0" />
          <circle cx="90.6" cy="29.6" r="3.3" fill="#f3dfa0" />
          <circle cx="89.6" cy="34.6" r="3.3" fill="#f3dfa0" />
          <circle cx="84.6" cy="35.4" r="3.3" fill="#f3dfa0" />
          <circle cx="82.4" cy="30.8" r="3.3" fill="#f3dfa0" />
          <circle cx="86.6" cy="31.4" r="2.7" fill="#e7a493" />
        </g>
      )}
      {has('hat') && !p.icepack && !p.juggle && (
        <g data-item="hat">
          <path d="M44 26q1-13 16-13t16 13z" fill="#c9a46a" />
          <path d="M44.6 22.4q15.4 3.4 30.8 0" fill="none" stroke="#3e6a57" strokeWidth="2.6" />
          <ellipse cx="60" cy="26" rx="23" ry="4.4" fill="#b8925a" />
          <path d="M52 16q4-2 8-2" fill="none" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" opacity=".55" />
        </g>
      )}
      <Eyes kind={p.eyes} id={id} />
      <ellipse cx="54" cy="62.5" rx="7.2" ry="5.6" fill="#fbf3e7" />
      <ellipse cx="66" cy="62.5" rx="7.2" ry="5.6" fill="#fbf3e7" />
      <g fill="#e3cfb4">
        <circle cx="51" cy="62" r=".75" />
        <circle cx="53.6" cy="64.6" r=".75" />
        <circle cx="50.6" cy="65.2" r=".75" />
        <circle cx="69" cy="62" r=".75" />
        <circle cx="66.4" cy="64.6" r=".75" />
        <circle cx="69.4" cy="65.2" r=".75" />
      </g>
      <path d="M47 61.5q-8-2.6-16-1.6M47 64.5q-8-.4-15 2.4M73 61.5q8-2.6 16-1.6M73 64.5q8-.4 15 2.4" fill="none" stroke="#f4e8d6" strokeWidth=".9" strokeLinecap="round" opacity=".95" />
      <path d="M54.6 56.4q5.4-3 10.8 0q-1.4 5-5.4 5.6q-4-.6-5.4-5.6z" fill="#2a211d" />
      <ellipse cx="58.6" cy="56.3" rx="2" ry=".9" fill="#fff" opacity=".45" />
      <Mouth kind={p.mouth} />
      {p.icepack && (
        <>
          <g transform="rotate(-8 60 22)">
            <rect x="40" y="15" width="40" height="14" rx="7" fill={`url(#${id}i)`} />
            <rect x="40" y="15" width="40" height="14" rx="7" fill="none" stroke="#7fb0b7" strokeWidth="1.1" />
            <path d="M45 19.5h12" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".85" />
            <path d="M53 25h0M60 23.5h0M67 25.5h0" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity=".7" />
          </g>
        </>
      )}
      {p.blanket && (
        <>
          <path d="M44 73c5 6 10 9 16 9s11-3 16-9c14 4 22 18 22 36c0 9-2 16-5 21q-1 3-5 3H32q-4 0-5-3c-3-5-5-12-5-21c0-18 8-32 22-36z" fill={`url(#${id}k)`} />
          <path d="M27 126q33 6 66 0" fill="none" stroke="#9fb7ba" strokeWidth="1.6" strokeDasharray="2.4 2.6" strokeLinecap="round" opacity=".8" />
          <path d="M44 74c5 6 10 8 16 8s11-2 16-8" fill="none" stroke="#9fb7ba" strokeWidth="3" strokeLinecap="round" />
          <g fill="none" stroke="#9fb7ba" strokeWidth="1.3" opacity=".55" strokeLinecap="round">
            <path d="M30 100q4 3 8 0t8 0 8 0 8 0 8 0 8 0 8 0" />
            <path d="M27 114q4 3 8 0t8 0 8 0 8 0 8 0 8 0 8 0 8 0" />
            <path d="M36 88q4 3 8 0t8 0 8 0 8 0 8 0 8 0" />
          </g>
          <path d="M60 92c-4 6-5 14-4 22" fill="none" stroke="#3f5659" strokeWidth="1.4" opacity=".5" strokeLinecap="round" />
          <ellipse cx="50" cy="90" rx="6" ry="4.6" fill="#8a634b" />
          <ellipse cx="70" cy="90" rx="6" ry="4.6" fill="#8a634b" />
        </>
      )}
      {!p.blanket && <PropShape kind={p.prop} id={id} />}
      {has('scarf') && !p.blanket && (
        <g data-item="scarf">
          <path d="M37 73q23 11 46 0" fill="none" stroke="#5f8a72" strokeWidth="6.5" strokeLinecap="round" />
          <path d="M37 73q23 11 46 0" fill="none" stroke="#8fb39d" strokeWidth="1.4" strokeDasharray="3 4" strokeLinecap="round" />
          <path d="M42 76q-3 8-1 15l6-1q-1-6 1-12z" fill="#5f8a72" />
          <path d="M41.4 91l6-1M41 87.6l6-.9" stroke="#8fb39d" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      )}
      {has('star') && (
        <path
          data-item="star"
          d="M73 74.5l1.7 3.5 3.8.5-2.8 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8-2.8-2.7 3.8-.5z"
          fill="#e6bf68"
          stroke="#b8925a"
          strokeWidth=".8"
          strokeLinejoin="round"
        />
      )}
      {p.arms === 'hold' && (
        <>
          <path d="M40 84q4 10 12 12" fill="none" stroke="#8a634b" strokeWidth="7" strokeLinecap="round" />
          <path d="M80 84q-4 10-12 12" fill="none" stroke="#8a634b" strokeWidth="7" strokeLinecap="round" />
          <ellipse cx="51.5" cy="96.5" rx="5" ry="4.2" fill="#6b4a37" />
          <ellipse cx="68.5" cy="96.5" rx="5" ry="4.2" fill="#6b4a37" />
        </>
      )}
      {p.arms === 'up' && (
        <>
          <path d="M38 82q-10-8-12-24" fill="none" stroke="#8a634b" strokeWidth="7" strokeLinecap="round" />
          <path d="M82 82q10-8 12-24" fill="none" stroke="#8a634b" strokeWidth="7" strokeLinecap="round" />
          <circle cx="26" cy="56" r="4.6" fill="#6b4a37" />
          <circle cx="94" cy="56" r="4.6" fill="#6b4a37" />
        </>
      )}
      {p.water && (
        <>
          <clipPath id={`${id}pc`}>
            <ellipse cx="60" cy="126" rx="58" ry="17" />
          </clipPath>
          <g clipPath={`url(#${id}pc)`}>
            <path d="M-6 117q8-4.5 16 0t16 0 16 0 16 0 16 0 16 0 16 0 16 0V150H-6z" fill={`url(#${id}w2)`} opacity=".94" />
            <path d="M-6 117q8-4.5 16 0t16 0 16 0 16 0 16 0 16 0 16 0 16 0" fill="none" stroke="#eaf4f3" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M16 127q5-2.6 10 0M84 129q5-2.6 10 0M46 135q4-2.2 8 0" fill="none" stroke="#eaf4f3" strokeWidth="1.3" strokeLinecap="round" opacity=".75" />
          </g>
        </>
      )}
      {p.bubble && (
        <g>
          <rect x="80" y="-4" width="38" height="26" rx="11" fill="#fbfaf6" stroke="#3e6a57" strokeWidth="1.6" />
          <path d="M90 21.5l-5 8 10-7.6" fill="#fbfaf6" stroke="#3e6a57" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M88 21h8" stroke="#fbfaf6" strokeWidth="2.4" />
          <text x="99" y="15" textAnchor="middle" fontFamily="Fraunces, Georgia, serif" fontSize="18" fontWeight="600" fill="#3e6a57">?</text>
        </g>
      )}
      {p.juggle && (
        <g>
          <path d="M24 50q-2-34 36-42q38 8 36 42" fill="none" stroke="#e6bf68" strokeWidth="1.2" strokeDasharray="1.5 4" strokeLinecap="round" opacity=".8" />
          <g>
            <ellipse cx="24" cy="30" rx="8" ry="6" fill="#e6bf68" />
            <path d="M19.5 28q3-2 6.5-1.6" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity=".8" fill="none" />
          </g>
          <g>
            <ellipse cx="60" cy="6" rx="8" ry="6" fill="#d9c08a" />
            <path d="M55.5 4q3-2 6.5-1.6" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity=".8" fill="none" />
          </g>
          <g>
            <ellipse cx="96" cy="30" rx="8" ry="6" fill="#f0cf7e" />
            <path d="M91.5 28q3-2 6.5-1.6" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity=".8" fill="none" />
          </g>
          <path d="M10 12l1.4 3 3 1.4-3 1.4-1.4 3-1.4-3-3-1.4 3-1.4zM108 6l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1z" fill="#f0cf7e" />
        </g>
      )}
    </svg>
  );
}
