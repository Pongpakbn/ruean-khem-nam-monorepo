import '@fontsource/ibm-plex-sans-thai-looped/thai-400.css';
import '@fontsource/ibm-plex-sans-thai-looped/latin-400.css';
import '@fontsource/ibm-plex-sans-thai-looped/thai-600.css';
import '@fontsource/ibm-plex-sans-thai-looped/latin-600.css';
import '@fontsource/trirong/thai-500.css';
import '@fontsource/trirong/latin-500.css';
import './styles.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ApiError } from './api';
import { ToastProvider } from './ui';

const client = new QueryClient({
  defaultOptions: {
    queries: {
      // มีคนใช้พร้อมกันหลายเครื่อง ดึงข้อมูลใหม่เป็นระยะและทุกครั้งที่กลับมาเปิดหน้า
      refetchInterval: 30_000,
      staleTime: 5_000,
      retry: (count, error) =>
        count < 2 && !(error instanceof ApiError && error.code !== 'offline'),
    },
  },
});

const root = document.getElementById('root');
if (!root) throw new Error('ไม่พบ #root');
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <ToastProvider>
        <App />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
