import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { reachable } from './lib/live.ts'

// After a redeploy, an open tab may request code chunks that no longer exist. Reload once to pick up the new build.
// Without a connection a reload would only lose the page, so check that the site answers; if not, the view says so.
window.addEventListener('vite:preloadError', async () => {
  if (!(await reachable())) return;
  try {
    if (sessionStorage.getItem('deeproots:reloaded') === location.href) return;
    sessionStorage.setItem('deeproots:reloaded', location.href);
  } catch { /* storage unavailable: still try one reload */ }
  location.reload();
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
