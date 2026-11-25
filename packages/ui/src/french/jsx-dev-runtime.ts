/** The development JSX runtime of every POpilot app: React's, with the French spaces (`./spacing.ts`). */
import { jsxDEV as reactJsxDEV } from 'react/jsx-dev-runtime';
import { withFrenchSpacing } from './spacing.ts';

export { Fragment } from 'react/jsx-dev-runtime';

export const jsxDEV: typeof reactJsxDEV = (type, props, key, isStatic, source, self) =>
  reactJsxDEV(type, withFrenchSpacing(type, props), key, isStatic, source, self);
