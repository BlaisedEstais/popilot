/**
 * Routes of the app (React Router, data mode). Each page is loaded on demand (its own chunk),
 * so that a block can grow (charts, editors) without slowing down the others.
 */
import { createBrowserRouter } from 'react-router';
import { AppLayout } from './layout.tsx';
import { RouteError } from './route-error.tsx';

/** The router. */
export const router = createBrowserRouter([
  {
    path: '/',
    Component: AppLayout,
    ErrorBoundary: RouteError,
    children: [
      {
        index: true,
        lazy: async () => ({ Component: (await import('../pages/brief.tsx')).BriefPage }),
      },
      {
        path: 'feedbacks',
        lazy: async () => ({ Component: (await import('../pages/feedbacks.tsx')).FeedbacksPage }),
      },
      {
        path: 'besoins',
        lazy: async () => ({ Component: (await import('../pages/besoins.tsx')).BesoinsPage }),
      },
      {
        path: 'priorisation',
        lazy: async () => ({
          Component: (await import('../pages/priorisation.tsx')).PriorisationPage,
        }),
      },
      {
        path: 'stories',
        lazy: async () => ({ Component: (await import('../pages/stories.tsx')).StoriesPage }),
      },
      {
        path: 'reglages',
        lazy: async () => ({ Component: (await import('../pages/reglages.tsx')).ReglagesPage }),
      },
      {
        path: '*',
        lazy: async () => ({ Component: (await import('../pages/not-found.tsx')).NotFoundPage }),
      },
    ],
  },
]);
