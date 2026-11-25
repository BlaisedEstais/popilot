/**
 * Where each tool of the demo is served, behind its fake host. Two sources:
 *
 * - `maquettes` (the default, and `vite preview`): the design chantier's maquettes, same origin
 *   (`maquettes/*.html`, the style guide for the doc);
 * - `gateway`: the real apps, each mounted at `/<id>/` of the demo's single address by the shell's
 *   Worker (docs/v2/architecture.md, « Une adresse, une passerelle »; `@popilot/platform/apps`),
 *   the doc at `/popilot/docs/`. Chosen at build time: `VITE_POPILOT_FRAMES=gateway`.
 *
 * The page's path travels in the hash (`#/a-valider/…`): the apps route on it, and the browser
 * changes it without reloading the frame. The address bar keeps showing the fake URL either way.
 */
import { type ToolId, toolOfHost } from '@popilot/ui/tools';

const MAQUETTES: Record<ToolId, (path: string) => string> = {
  popilot: (path) => `/maquettes/popilot.html#${path}`,
  doc: (path) => `/guide.html#${path}`,
  jalon: (path) => `/maquettes/outil.html?outil=jalon#${path}`,
  support: (path) => `/maquettes/outil.html?outil=support#${path}`,
  inbox: (path) => `/maquettes/outil.html?outil=inbox#${path}`,
  feedback: (path) => `/maquettes/outil.html?outil=feedback#${path}`,
  backoffice: (path) => `/maquettes/outil.html?outil=backoffice#${path}`,
  analytics: (path) => `/maquettes/outil.html?outil=analytics#${path}`,
};

const GATEWAY: Record<ToolId, (path: string) => string> = {
  popilot: (path) => `/popilot/#${path}`,
  doc: (path) => `/popilot/docs/#${path}`,
  jalon: (path) => `/jalon/#${path}`,
  support: (path) => `/support/#${path}`,
  inbox: (path) => `/inbox/#${path}`,
  feedback: (path) => `/feedback/#${path}`,
  backoffice: (path) => `/backoffice/#${path}`,
  analytics: (path) => `/analytics/#${path}`,
};

const FRAMES = import.meta.env.VITE_POPILOT_FRAMES === 'gateway' ? GATEWAY : MAQUETTES;

/** The frame's address for a fake URL's host and path, or null for a host outside the demo. */
export function frameSrc(host: string, path: string): string | null {
  const tool = toolOfHost(host);
  return tool ? FRAMES[tool.id](path) : null;
}
