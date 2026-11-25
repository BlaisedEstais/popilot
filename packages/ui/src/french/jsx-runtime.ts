/**
 * The JSX runtime of every POpilot app (`jsxImportSource: '@popilot/ui/french'` in the app's
 * Vite config): React's, with the French spaces of `./spacing.ts` put into the texts of the
 * elements it creates. Taken from the V1 (`src/web/lib/french/`), unchanged.
 */
import { jsx as reactJsx, jsxs as reactJsxs } from 'react/jsx-runtime';
import { withFrenchSpacing } from './spacing.ts';

export { Fragment } from 'react/jsx-runtime';

export const jsx: typeof reactJsx = (type, props, key) =>
  reactJsx(type, withFrenchSpacing(type, props), key);

export const jsxs: typeof reactJsxs = (type, props, key) =>
  reactJsxs(type, withFrenchSpacing(type, props), key);
