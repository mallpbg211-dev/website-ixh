import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

interface NavigateOptions {
  preserveScroll?: boolean;
  replace?: boolean;
}

interface RouterContextValue {
  pathname: string;
  search: string;
  navigate: (to: string, options?: NavigateOptions) => void;
}

const RouterContext = createContext<RouterContextValue>({
  pathname: '/',
  search: '',
  navigate: () => {},
});

export function normalizePath(rawPath: string): string {
  if (!rawPath || rawPath === '/') return '/';
  const cleaned = rawPath.replace(/\/+$/, '');
  return cleaned || '/';
}

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [locationState, setLocationState] = useState(() => ({
    pathname: normalizePath(window.location.pathname),
    search: window.location.search,
  }));

  useEffect(() => {
    const onPopState = () => {
      setLocationState({
        pathname: normalizePath(window.location.pathname),
        search: window.location.search,
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, options: NavigateOptions = {}) => {
    const url = new URL(to, window.location.origin);
    const prevPath = normalizePath(window.location.pathname);
    const nextPath = normalizePath(url.pathname);
    const nextSearch = url.search;
    const targetHref = `${nextPath}${nextSearch}`;

    if (nextPath !== window.location.pathname || nextSearch !== window.location.search) {
      if (options.replace) {
        window.history.replaceState({}, '', targetHref);
      } else {
        window.history.pushState({}, '', targetHref);
      }
    }

    const applyUpdate = () => {
      setLocationState({ pathname: nextPath, search: nextSearch });
      if (!options.preserveScroll) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    };

    const isRouteChange = nextPath !== prevPath;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (isRouteChange && !prefersReduced && typeof doc.startViewTransition === 'function') {
      doc.startViewTransition(applyUpdate);
    } else {
      applyUpdate();
    }
  }, []);

  return (
    <RouterContext.Provider value={{ ...locationState, navigate }}>
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter() {
  return useContext(RouterContext);
}

interface LinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
}

export function AppLink({ href, onClick, children, ...rest }: LinkProps) {
  const { navigate } = useRouter();
  const isExternal = href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:') || href.startsWith('tel:');

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (onClick) onClick(e);
    if (
      e.defaultPrevented ||
      isExternal ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      rest.target === '_blank'
    ) {
      return;
    }
    e.preventDefault();
    navigate(href);
  };

  return (
    <a href={href} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
