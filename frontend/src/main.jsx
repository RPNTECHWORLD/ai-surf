// import './mockFetch'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Global fetch interceptor: attach JWT Authorization header on all /api/ requests
if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    try {
      const urlStr = typeof input === 'string' ? input : (input && input.url ? input.url : '');
      const apiBase = import.meta.env.VITE_API_URL || '';
      const isApiCall = urlStr.includes('/api/') && (!apiBase || urlStr.startsWith(apiBase) || urlStr.startsWith('/api/'));
      if (isApiCall) {
        const pathname = (typeof window !== 'undefined' && window.location?.pathname || '').toLowerCase();
        const isSuperAdminPage = pathname.startsWith('/rpnsa') || pathname.startsWith('/srpnsa') || pathname.startsWith('/superadmin') || pathname.startsWith('/rpnsuperadmin');
        const isSuperAdminCall = isSuperAdminPage || urlStr.includes('/api/superadmin/');
        const rawToken = isSuperAdminCall
          ? (sessionStorage.getItem('superadmin_token') || sessionStorage.getItem('token') || localStorage.getItem('token'))
          : (sessionStorage.getItem('token') || localStorage.getItem('token') || sessionStorage.getItem('superadmin_token'));

        // Only attach real signed JWT tokens (payload.sig format)
        if (rawToken && rawToken.includes('.')) {
          const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
          if (!headers.has('Authorization')) {
            headers.set('Authorization', `Bearer ${rawToken}`);
          }
          init = { ...init, headers };
        }
      }
    } catch (_) {
      // Fall back to original fetch if header inspection fails
    }
    return originalFetch(input, init);
  };
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
