import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import GuestOnly from '../components/common/GuestOnly';
import RequireAuth from '../components/common/RequireAuth';
import vi from '../i18n/vi';
import AuthLayout from '../layouts/AuthLayout';
import ErrorLayout from '../layouts/ErrorLayout';
import AdminLayout from '../layouts/AdminLayout';
import EmployerLayout from '../layouts/EmployerLayout';
import PublicLayout from '../layouts/PublicLayout';
import StudentLayout from '../layouts/StudentLayout';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import LoginPage from '../pages/auth/LoginPage';
import RegisterPage from '../pages/auth/RegisterPage';
import ResetPasswordPage from '../pages/auth/ResetPasswordPage';
import VerifyEmailPage from '../pages/auth/VerifyEmailPage';
import ComingSoonPage from '../pages/ComingSoonPage';
import ForbiddenPage from '../pages/errors/ForbiddenPage';
import JobGonePage from '../pages/errors/JobGonePage';
import LockedPage from '../pages/errors/LockedPage';
import NotFoundPage from '../pages/errors/NotFoundPage';
import ServerErrorPage from '../pages/errors/ServerErrorPage';
import HomePage from '../pages/HomePage';
import WelcomePage from '../pages/WelcomePage';
import {
  AccountPage,
  CompanyDetailPage,
  CompanyListPage,
  JobSearchPage,
  JobDetailPage,
  EmployerProfilePage,
  EmployerVerificationPage,
  EmployerJobListPage,
  EmployerJobFormPage,
  EmployerJobDetailPage,
  AdminVerificationListPage,
  AdminVerificationDetailPage,
  AdminJobListPage,
  AdminJobDetailPage,
  AdminDashboardPage,
  AdminStatsPage,
  AdminUserListPage,
  AdminUserDetailPage,
  AdminReportListPage,
  AdminReportDetailPage,
  AdminCategoryPage,
  AdminAuditLogPage,
  EmployerOverviewPage,
  EmployerCandidateListPage,
  EmployerCandidateDetailPage,
  EmployerInterviewPage,
  EmployerOfferPage,
  EmployerStatsPage,
  StudentApplicationsPage,
  NotificationsPage,
} from './lazyPages';

// Chỉ có ở môi trường dev — bị loại khỏi bản build production
const KitchenSinkPage = import.meta.env.DEV ? lazy(() => import('../pages/KitchenSinkPage')) : null;

/** Các trang công khai chưa xây dựng → ComingSoonPage */
const PUBLIC_COMING_SOON = [
  'danh-cho-ntd',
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


const PageFallback = (
  <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
    <span className="spinner-border spinner-border-sm" aria-hidden="true" />
    {vi.common.loading}
  </div>
);
/** Bọc trang tải khi cần trong Suspense */
const page = (element) => <Suspense fallback={PageFallback}>{element}</Suspense>;

const publicPages = [
  { path: 'viec-lam', element: page(<JobSearchPage />) },
  { path: 'viec-lam/:slugId', element: page(<JobDetailPage />) },
  { path: 'nha-tuyen-dung', element: page(<CompanyListPage />) },
  { path: 'nha-tuyen-dung/:slugId', element: page(<CompanyDetailPage />) },
];

/** Các trang đã xây dựng của từng khu vực (đặt cạnh trang chờ '*') */
const employerChildren = [
  { path: 'ho-so-don-vi', element: page(<EmployerProfilePage />) },
  { path: 'xac-minh', element: page(<EmployerVerificationPage />) },
  { path: 'tin-tuyen-dung', element: page(<EmployerJobListPage />) },
  // key: tạo mới → sửa dùng lại cùng component, cần làm mới trạng thái form
  { path: 'tin-tuyen-dung/tao-moi', element: page(<EmployerJobFormPage key="new" />) },
  { path: 'tin-tuyen-dung/:id', element: page(<EmployerJobDetailPage />) },
  { path: 'tin-tuyen-dung/:id/sua', element: page(<EmployerJobFormPage key="edit" />) },
  { path: 'ung-vien', element: page(<EmployerCandidateListPage />) },
  { path: 'ung-vien/:id', element: page(<EmployerCandidateDetailPage />) },
  { path: 'lich-phong-van', element: page(<EmployerInterviewPage />) },
  { path: 'de-nghi', element: page(<EmployerOfferPage />) },
  { path: 'thong-ke', element: page(<EmployerStatsPage />) },
  { path: 'tai-khoan', element: page(<AccountPage />) },
  { index: true, element: page(<EmployerOverviewPage />) },
  { path: '*', element: <ComingSoonPage /> },
];

/** Khu vực quản trị: đủ 8 mục trên menu (trang chủ = Dashboard) */
const adminChildren = [
  { index: true, element: page(<AdminDashboardPage />) },
  { path: 'nguoi-dung', element: page(<AdminUserListPage />) },
  { path: 'nguoi-dung/:id', element: page(<AdminUserDetailPage />) },
  { path: 'duyet-xac-minh', element: page(<AdminVerificationListPage />) },
  { path: 'duyet-xac-minh/:id', element: page(<AdminVerificationDetailPage />) },
  { path: 'kiem-duyet-tin', element: page(<AdminJobListPage />) },
  { path: 'kiem-duyet-tin/:id', element: page(<AdminJobDetailPage />) },
  { path: 'bao-cao-vi-pham', element: page(<AdminReportListPage />) },
  { path: 'bao-cao-vi-pham/:id', element: page(<AdminReportDetailPage />) },
  { path: 'danh-muc', element: page(<AdminCategoryPage />) },
  { path: 'thong-ke', element: page(<AdminStatsPage />) },
  { path: 'nhat-ky', element: page(<AdminAuditLogPage />) },
  { path: 'tai-khoan', element: page(<AccountPage />) },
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
          ...publicPages,
          ...PUBLIC_COMING_SOON.map((path) => ({ path, element: <ComingSoonPage /> })),
          {
            path: 'thong-bao',
            element: (
              <RequireAuth>{page(<NotificationsPage />)}</RequireAuth>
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
        children: [
          {
            element: <StudentLayout />,
            children: [
              { path: 'don-ung-tuyen', element: page(<StudentApplicationsPage />) },
              { path: 'tai-khoan', element: page(<AccountPage />) },
              ...areaChildren,
            ],
          },
        ],
      },
      {
        path: 'ntd',
        element: <RequireAuth roles={['employer']} />,
        children: [
          {
            element: <EmployerLayout />,
            children: employerChildren,
          },
        ],
      },
      {
        path: 'admin',
        element: <RequireAuth roles={['admin']} />,
        children: [
          {
            element: <AdminLayout />,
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
