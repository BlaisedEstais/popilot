import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { ApiContext, createApi } from './api.ts';
import './styles.css';

const api = await createApi();
const client = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      retry: (count, error) =>
        count < 2 && !(error instanceof Error && 'status' in error && error.status === 404),
      refetchOnWindowFocus: false,
    },
  },
});

const root = document.getElementById('root');
if (root)
  createRoot(root).render(
    <ApiContext.Provider value={api}>
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>
    </ApiContext.Provider>,
  );
