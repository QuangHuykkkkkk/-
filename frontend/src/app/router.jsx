import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import GuestOnly from '../components/common/GuestOnly';
import RequireAuth from '../components/common/RequireAuth';
import vi from '../i18n/vi';
import AuthLayout from '../layouts/AuthLayout';
import DashboardLayout from '../layouts/DashboardLayout';
import ErrorLayout from '../layouts/ErrorLayout';
import { ADMIN_MENU, EMPLOYER_MENU } from '../layouts/menus';
import PublicLayout from '../layouts/PublicLayout';
import StudentLayout from '../layouts/StudentLayout';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import LoginPage from '../pages/auth/LoginPage';
import RegisterPage from '../pages/auth/RegisterPage';
import ResetPasswordPage from '../pages/auth/ResetPasswordPage';
import VerifyEmailPage from '../pages/auth/VerifyEmailPage';
import CatalogPage from '../pages/admin/catalog/CatalogPage';
import ModerationQueuePage from '../pages/admin/moderation/ModerationQueuePage';
import VerificationQueuePage from '../pages/admin/verifications/VerificationQueuePage';
import EmployerOverviewPage from '../pages/employer/EmployerOverviewPage';
import EmployerProfilePage from '../pages/employer/EmployerProfilePage';
import JobEditorPage from '../pages/employer/jobs/JobEditorPage';
import JobListPage from '../pages/employer/jobs/JobListPage';
import VerificationPage from '../pages/employer/verification/VerificationPage';
import ComingSoonPage from '../pages/ComingSoonPage';
import ForbiddenPage from '../pages/errors/ForbiddenPage';
import JobGonePage from '../pages/errors/JobGonePage';
import LockedPage from '../pages/errors/LockedPage';
import NotFoundPage from '../pages/errors/NotFoundPage';
import ServerErrorPage from '../pages/errors/ServerErrorPage';
import HomePage from '../pages/HomePage';
import EmployerPublicPage from '../pages/public/EmployerPublicPage';
import JobDetailPage from '../pages/public/JobDetailPage';
import JobSearchPage from '../pages/public/JobSearchPage';
import WelcomePage from '../pages/WelcomePage';

// Chỉ có ở môi trường dev — bị loại khỏi bản build production
const KitchenSinkPage = import.meta.env.DEV ? lazy(() => import('../pages/KitchenSinkPage')) : null;

/** Các trang công khai chưa xây dựng (ngoài phạm vi Đợt 0) → ComingSoonPage */
const PUBLIC_COMING_SOON = [
  'nha-tuyen-dung',
  'danh-cho-ntd',
  'danh-cho-nha-tuyen-dung',
  'gioi-thieu',
  'an-toan-tim-viec',
  'dieu-khoan',
  'chinh-sach-rieng-tu',
  'lien-he',
];

/** Khu vực theo vai trò: trang chào ở index, mọi đường dẫn con khác → ComingSoonPage */
const areaChildren = [
  { index: true, element: <WelcomePage /> },
  { path: '*', element: <ComingSoonPage /> },
];

/** Khu Admin: các màn hình đã xây dựng + phần còn lại → ComingSoonPage */
const adminChildren = [
  { index: true, element: <WelcomePage /> },
  { path: 'danh-muc', element: <CatalogPage /> },
  { path: 'xac-minh/:id?', element: <VerificationQueuePage /> },
  { path: 'kiem-duyet-tin/:id?', element: <ModerationQueuePage /> },
  { path: '*', element: <ComingSoonPage /> },
];

/** Khu NTD */
const employerChildren = [
  { index: true, element: <EmployerOverviewPage /> },
  { path: 'ho-so', element: <EmployerProfilePage /> },
  { path: 'xac-minh', element: <VerificationPage /> },
  { path: 'tin', element: <JobListPage /> },
  { path: 'tin/moi', element: <JobEditorPage /> },
  { path: 'tin/:id/sua', element: <JobEditorPage /> },
  { path: '*', element: <ComingSoonPage /> },
];

export const routes = [
  {
    errorElement: (
      <ErrorLayout>
        <ServerErrorPage />
      </ErrorLayout>
    ),
    children: [
      {
        element: <PublicLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'viec-lam', element: <JobSearchPage /> },
          { path: 'viec-lam/:slugId', element: <JobDetailPage /> },
          { path: 'nha-tuyen-dung/:slug', element: <EmployerPublicPage /> },
          // Đợt 1: ứng tuyển / lưu việc chưa làm → trang "Sắp có" (phải đăng nhập)
          ...['viec-lam/:slugId/ung-tuyen', 'viec-lam/:slugId/luu'].map((path) => ({
            path,
            element: (
              <RequireAuth>
                <ComingSoonPage />
              </RequireAuth>
            ),
          })),
          ...PUBLIC_COMING_SOON.map((path) => ({ path, element: <ComingSoonPage /> })),
          {
            path: 'thong-bao',
            element: (
              <RequireAuth>
                <ComingSoonPage />
              </RequireAuth>
            ),
          },
          ...(KitchenSinkPage
            ? [
                {
                  path: 'kitchen-sink',
                  element: (
                    <Suspense fallback={null}>
                      <KitchenSinkPage />
                    </Suspense>
                  ),
                },
              ]
            : []),
        ],
      },

      {
        element: <AuthLayout />,
        children: [
          {
            element: <GuestOnly />,
            children: [
              { path: 'dang-ky', element: <RegisterPage /> },
              { path: 'dang-nhap', element: <LoginPage /> },
              { path: 'quen-mat-khau', element: <ForgotPasswordPage /> },
              { path: 'dat-lai-mat-khau', element: <ResetPasswordPage /> },
            ],
          },
          { path: 'xac-thuc-email', element: <VerifyEmailPage /> },
        ],
      },

      {
        path: 'sinh-vien',
        element: <RequireAuth roles={['student']} />,
        children: [{ element: <StudentLayout />, children: areaChildren }],
      },
      {
        path: 'ntd',
        element: <RequireAuth roles={['employer']} />,
        children: [
          {
            element: <DashboardLayout menu={EMPLOYER_MENU} areaTitle={vi.dashboard.employerArea} homePath="/ntd" />,
            children: employerChildren,
          },
        ],
      },
      {
        path: 'admin',
        element: <RequireAuth roles={['admin']} />,
        children: [
          {
            element: <DashboardLayout menu={ADMIN_MENU} areaTitle={vi.dashboard.adminArea} homePath="/admin" />,
            children: adminChildren,
          },
        ],
      },

      {
        element: <ErrorLayout />,
        children: [
          { path: '403', element: <ForbiddenPage /> },
          { path: '500', element: <ServerErrorPage /> },
          { path: 'tai-khoan-bi-khoa', element: <LockedPage /> },
          { path: 'tin-khong-ton-tai', element: <JobGonePage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes, {
  future: {
    v7_relativeSplatPath: true,
    v7_fetcherPersist: true,
    v7_normalizeFormMethod: true,
    v7_partialHydration: true,
    v7_skipActionErrorRevalidation: true,
  },
});

export default router;
