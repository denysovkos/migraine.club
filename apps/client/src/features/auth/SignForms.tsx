'use client';

import { SignIn, SignUp } from '@clerk/nextjs';

import { signupMetadata } from '@/libs/signupSource';

/** Clerk's sign-up form, passing on where the visitor came from. */
export function SignUpForm({ path }: { path: string }) {
  return <SignUp path={path} unsafeMetadata={signupMetadata()} />;
}

/**
 * The same for sign-in, whose "Continue with Google" can create an account too.
 * Google in a popup keeps the tags. A full-page redirect loses them, because
 * Clerk creates that account only after the page has reloaded.
 */
export function SignInForm({ path }: { path: string }) {
  return <SignIn path={path} unsafeMetadata={signupMetadata()} />;
}
