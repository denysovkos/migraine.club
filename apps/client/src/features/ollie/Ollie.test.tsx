import type { OlliePose } from './Ollie';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Ollie } from './Ollie';

const POSES: OlliePose[] = ['ask', 'good', 'milestone', 'missed', 'headache', 'migraine', 'rest'];

describe('Ollie', () => {
  it.each(POSES)('draws the %s pose', (pose) => {
    const { container } = render(<Ollie pose={pose} />);
    const svg = container.querySelector('svg')!;

    expect(svg).toHaveAttribute('data-pose', pose);
    expect(svg.querySelectorAll('path, ellipse, circle').length).toBeGreaterThan(20);
  });

  it('shows the props that belong to each situation', () => {
    const has = (pose: OlliePose, selector: string) =>
      render(<Ollie pose={pose} />).container.querySelector(selector) !== null;

    // The question bubble only when asking.
    expect(has('ask', 'text')).toBe(true);
    expect(has('good', 'text')).toBe(false);
    // Water around Ollie on calm days, not when Ollie is unwell.
    expect(has('good', 'clipPath')).toBe(true);
    expect(has('headache', 'clipPath')).toBe(false);
    // The dashed, empty pebble for blank days.
    expect(has('missed', '[stroke-dasharray="3.2 2.8"]')).toBe(true);
    // The ice pack only during an attack, the blanket for both migraine poses.
    expect(has('migraine', 'rect[rx="7"]')).toBe(true);
    expect(has('rest', 'rect[rx="7"]')).toBe(false);
  });

  it('is decorative by default and labelled when asked to be', () => {
    const plain = render(<Ollie pose="good" />).container.querySelector('svg')!;

    expect(plain).toHaveAttribute('aria-hidden', 'true');
    expect(plain).not.toHaveAttribute('role');

    const labelled = render(<Ollie pose="good" label="Ollie the otter" />).container.querySelector('svg')!;

    expect(labelled).toHaveAttribute('role', 'img');
    expect(labelled).toHaveAccessibleName('Ollie the otter');
    expect(labelled).not.toHaveAttribute('aria-hidden');
  });

  it('gives each drawing its own gradient ids, so two on a page do not clash', () => {
    const { container } = render(
      <>
        <Ollie pose="good" />
        <Ollie pose="ask" />
      </>,
    );
    const ids = [...container.querySelectorAll('[id]')].map(el => el.id);

    expect(new Set(ids).size).toBe(ids.length);

    // Every url(#…) reference points at a gradient inside the same drawing.
    for (const svg of container.querySelectorAll('svg')) {
      const own = new Set([...svg.querySelectorAll('[id]')].map(el => el.id));
      const refs = [...svg.innerHTML.matchAll(/url\(#([^)]+)\)/g)].map(m => m[1]!);

      expect(refs.length).toBeGreaterThan(0);
      expect(refs.filter(r => !own.has(r))).toEqual([]);
    }
  });

  it('floats unless told not to', () => {
    expect(render(<Ollie pose="good" />).container.querySelector('svg')).toHaveClass('mc-ollie-bob');
    expect(render(<Ollie pose="good" animate={false} />).container.querySelector('svg')).not.toHaveClass('mc-ollie-bob');
  });

  it('wears the items it has earned', () => {
    const { container } = render(<Ollie pose="good" items={['scarf', 'flower', 'hat', 'star']} />);

    for (const item of ['scarf', 'flower', 'hat', 'star']) {
      expect(container.querySelector(`[data-item="${item}"]`)).toBeInTheDocument();
    }
  });

  it('keeps the hat off under the ice pack and the scarf off under the blanket', () => {
    const { container } = render(<Ollie pose="migraine" items={['scarf', 'hat']} />);

    expect(container.querySelector('[data-item="hat"]')).not.toBeInTheDocument();
    expect(container.querySelector('[data-item="scarf"]')).not.toBeInTheDocument();
  });

  it('takes the hat off to juggle', () => {
    const { container } = render(<Ollie pose="milestone" items={['hat']} />);

    expect(container.querySelector('[data-item="hat"]')).not.toBeInTheDocument();
  });

  it('wears nothing before the first week', () => {
    const { container } = render(<Ollie pose="good" />);

    expect(container.querySelector('[data-item]')).not.toBeInTheDocument();
  });
});
