/**
 * The app's navigation, shared by every screen without passing `go` down: the current path and
 * the function that changes it (`App` provides them).
 */
import { createContext, useContext } from 'react';

export const NavContext = createContext<{ path: string; go: (path: string) => void }>({
  path: '/',
  go: () => {},
});

export function useNavigate(): (path: string) => void {
  return useContext(NavContext).go;
}

export function usePath(): string {
  return useContext(NavContext).path;
}
