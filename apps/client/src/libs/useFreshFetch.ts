import { useReverification } from '@clerk/nextjs';

/** The user closed the dialog that asks them to confirm who they are. */
export class NotConfirmedError extends Error {}

type Answer = { response: Response };

/**
 * `fetch` for requests that want a recent sign-in (`auth.RequireFresh` on the
 * server): when the server asks for it, Clerk's dialog confirms the user and
 * the request runs again. Throws NotConfirmedError when they close it.
 */
export function useFreshFetch(): (input: string, init?: RequestInit) => Promise<Response> {
  const send = useReverification(async (input: string, init?: RequestInit): Promise<Answer> => {
    const response = await fetch(input, init);
    if (response.status === 403) {
      const body = await response.clone().json().catch(() => null);
      if (body?.clerk_error) {
        // What useReverification looks for in a result. It comes back as is
        // if the second try is refused as well.
        return { ...body, response };
      }
    }
    return { response };
  });

  return async (input, init) => {
    try {
      return (await send(input, init) as Answer).response;
    } catch (error) {
      if ((error as { code?: string } | null)?.code === 'reverification_cancelled') {
        throw new NotConfirmedError();
      }
      throw error;
    }
  };
}
