import { useLayoutEffect, useState } from 'react';
import { useLanguage, useTranslation } from './i18n';
import { Snackbar } from '@mui/material';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { router } from './app/router';
import { AppearanceProvider } from './theme/appearance-provider';
import { FeedbackContext } from './components/feedback';
import { AuthProvider } from './auth/auth-provider';
import { queryClient } from './lib/query-client';
import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';

export function App() {
  const [message, setMessage] = useState('');
  const [locale] = useLanguage();
  const t = useTranslation();

  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.title = t('这是标题');
  }, [locale, t]);

  return (
    <AppearanceProvider>
      <QueryClientProvider client={queryClient}>
        <FeedbackContext.Provider value={setMessage}>
          <AuthProvider>
            <RouterProvider router={router} />
            <Snackbar
              key={message}
              open={Boolean(message)}
              message={message}
              onClose={() => setMessage('')}
              autoHideDuration={4200}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
            />
          </AuthProvider>
        </FeedbackContext.Provider>
      </QueryClientProvider>
    </AppearanceProvider>
  );
}
