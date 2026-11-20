import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.min.css';
import 'bootstrap/dist/js/bootstrap.bundle.min.js';
import './styles/theme.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import router from './app/router';
import { ToastProvider } from './components/common/ToastHost';
import { STORAGE_KEYS } from './config';
import { AuthProvider } from './context/AuthContext';
import { StudentProvider } from './context/StudentContext';

// Khôi phục chế độ sáng/tối đã chọn (bật/tắt trên trang /kitchen-sink)
try {
  const savedTheme = window.localStorage.getItem(STORAGE_KEYS.theme);
  if (savedTheme === 'dark' || savedTheme === 'light') {
    document.documentElement.setAttribute('data-bs-theme', savedTheme);
  }
} catch {
  /* trình duyệt chặn localStorage: dùng chế độ sáng */
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider>
      <AuthProvider>
        <StudentProvider>
          <RouterProvider router={router} future={{ v7_startTransition: true }} />
        </StudentProvider>
      </AuthProvider>
    </ToastProvider>
  </StrictMode>,
);
