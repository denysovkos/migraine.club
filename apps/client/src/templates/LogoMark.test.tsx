import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MARK_HEAD, TILE_VIEWBOX } from '@/utils/brandMark';

import { Logo } from './Logo';
import { LogoMark } from './LogoMark';

describe('LogoMark', () => {
  it('draws the ringed head with the waves in the accent', () => {
    const { container } = render(<LogoMark accent="red" />);

    expect(container.querySelector('circle')).not.toBeNull();
    expect(container.querySelector('path')).toHaveAttribute('d', MARK_HEAD);
    expect(container.querySelectorAll('path[stroke="red"]')).toHaveLength(2);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('drops the ring and crops to the tile when ring is off', () => {
    const { container } = render(<LogoMark ring={false} />);

    expect(container.querySelector('circle')).toBeNull();
    expect(container.querySelector('svg')).toHaveAttribute('viewBox', TILE_VIEWBOX.tight);
  });
});

describe('Logo', () => {
  it('shows the new mark next to the app name', () => {
    const { container } = render(<Logo />);

    expect(container).toHaveTextContent('Migraine Club');
    expect(container.querySelector('path')).toHaveAttribute('d', MARK_HEAD);
  });

  it('names the logo when the text is hidden', () => {
    const { container } = render(<Logo isTextHidden />);

    expect(container).not.toHaveTextContent('Migraine Club');
    expect(container.firstElementChild).toHaveAttribute('aria-label', 'Migraine Club');
  });
});
