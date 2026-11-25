/** Entry of the app: data cache, tooltips, router, notifications. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { router } from './app/router.tsx';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    // One retry, no refetch when the window gets the focus back (the demo must stay calm).
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 10_000 },
  },
});

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root introuvable');
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <RouterProvider router={router} />
        <Toaster position="bottom-right" />
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>,
);
