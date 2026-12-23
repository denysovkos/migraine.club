import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { captureSignupSource } from '@/libs/signupSource';

import { SignInForm, SignUpForm } from './SignForms';

const props = vi.hoisted(() => vi.fn());
vi.mock('@clerk/nextjs', () => ({
  SignUp: (p: unknown) => {
    props('up', p);
    return null;
  },
  SignIn: (p: unknown) => {
    props('in', p);
    return null;
  },
}));

afterEach(() => {
  props.mockClear();
  captureSignupSource('');
});

describe('sign forms', () => {
  it.each([
    ['up', SignUpForm],
    ['in', SignInForm],
  ])('hand the sign-up source to Clerk (%s)', (kind, Form) => {
    captureSignupSource('?utm_source=reddit');
    render(<Form path="/de/x" />);

    expect(props).toHaveBeenCalledWith(kind, { path: '/de/x', unsafeMetadata: { signup: { source: 'reddit' } } });
  });

  it('send no metadata without tags', () => {
    render(<SignUpForm path="/sign-up" />);

    expect(props).toHaveBeenCalledWith('up', { path: '/sign-up', unsafeMetadata: undefined });
  });
});
