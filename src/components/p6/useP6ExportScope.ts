'use client';

import {useLayoutEffect,useRef} from 'react';
import {usePathname} from 'next/navigation';

export function useP6ExportScope(scope: string, disabled?: boolean) {
  const pathname = usePathname();
  const request = useRef<AbortController | null>(null);

  useLayoutEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, [pathname, scope, disabled]);

  return {
    key: JSON.stringify([pathname, scope]),
    begin() {
      if (request.current) return null;
      request.current = new AbortController();
      return request.current.signal;
    },
    finish(signal: AbortSignal) {
      if (request.current?.signal === signal) request.current = null;
    },
  };
}
