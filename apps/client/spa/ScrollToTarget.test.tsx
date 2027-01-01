import { act, render, waitFor } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ScrollToTarget } from './ScrollToTarget';

const scrollTo = vi.fn();
const scrollIntoView = vi.fn();
const original = Element.prototype.scrollIntoView;

beforeEach(() => {
  vi.stubGlobal('scrollTo', scrollTo);
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = original;
});

function setup(home = <h2 id="about">About</h2>) {
  const router = createMemoryRouter([{
    element: (
      <>
        <ScrollToTarget />
        <Outlet />
      </>
    ),
    children: [{ path: '/', element: home }, { path: '/product', element: <p>product</p> }],
  }], { initialEntries: ['/product'] });
  render(<RouterProvider router={router} />);
  return router;
}

describe('ScrollToTarget', () => {
  it('starts a new page at the top, but leaves query changes, the first load and going back alone', async () => {
    const router = setup();

    expect(scrollTo).not.toHaveBeenCalled();

    await act(() => router.navigate('/'));

    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0);

    await act(() => router.navigate('/?a=1'));
    await act(() => router.navigate(-2));

    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('goes to the linked section, every time it is clicked', async () => {
    const router = setup();
    await act(() => router.navigate('/#about'));
    await act(() => router.navigate('/#about'));

    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('waits for a section that is still loading', async () => {
    const router = setup(<div data-testid="loading" />);
    await act(() => router.navigate('/#about'));

    expect(scrollIntoView).not.toHaveBeenCalled();

    const late = document.createElement('h2');
    late.id = 'about';
    document.querySelector('[data-testid="loading"]')!.append(late);

    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
  });
});
