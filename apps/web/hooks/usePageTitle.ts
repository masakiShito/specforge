import { useEffect } from 'react';

/** Names the browser tab. Every page sets its own, so the last page's name never lingers. */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} | SpecForge` : 'SpecForge';
  }, [title]);
}
