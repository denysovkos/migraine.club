'use client';

import { useEffect, useState } from 'react';

/** Whether the signed-in user is an admin; false until known. */
export function useUserRole() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch('/api/moderation/role');
        if (response.ok && !cancelled) {
          setIsAdmin((await response.json()).isAdmin);
        }
      } catch {
        // Not known: treated as not an admin
      }
      if (!cancelled) {
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { isAdmin, loading };
}
