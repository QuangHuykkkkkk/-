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
import ApplicantDetailPage from '../pages/employer/applicants/ApplicantDetailPage';
import JobApplicantsPage from '../pages/employer/applicants/JobApplicantsPage';
import EmployerOverviewPage from '../pages/employer/EmployerOverviewPage';
import EmployerInterviewsPage from '../pages/employer/interviews/EmployerInterviewsPage';
import EmployerOffersPage from '../pages/employer/offers/EmployerOffersPage';
import OfferFormPage from '../pages/employer/offers/OfferFormPage';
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
import ApplicationDetailPage from '../pages/student/ApplicationDetailPage';
import ApplicationsPage from '../pages/student/ApplicationsPage';
import ApplyPage from '../pages/student/ApplyPage';
import AvailabilityPage from '../pages/student/AvailabilityPage';
import StudentInterviewsPage from '../pages/student/InterviewsPage';
import StudentOfferPage from '../pages/student/OfferPage';
import SavedJobsPage from '../pages/student/SavedJobsPage';
import StudentHomePage from '../pages/student/StudentHomePage';
import ProfilePage from '../pages/student/profile/ProfilePage';
import NotificationSettingsPage from '../pages/NotificationSettingsPage';
import NotificationsPage from '../pages/NotificationsPage';
import NotificationsRoot from '../context/NotificationsContext';
import ReportProvider from '../context/ReportContext';
import AccountIndex from '../pages/account/AccountIndex';
import AccountLayout from '../pages/account/AccountLayout';
import ContactPage from '../pages/account/ContactPage';
import PrivacyPage from '../pages/account/PrivacyPage';
import ProfileViewsPage from '../pages/account/ProfileViewsPage';
import SecurityPage from '../pages/account/SecurityPage';
import SessionsPage from '../pages/account/SessionsPage';
import AdminDashboardPage from '../pages/admin/AdminDashboardPage';
import AuditLogPage from '../pages/admin/AuditLogPage';
import ReportQueuePage from '../pages/admin/reports/ReportQueuePage';
import AdminStatsPage from '../pages/admin/stats/AdminStatsPage';
import UserDetailPage from '../pages/admin/users/UserDetailPage';
import UsersPage from '../pages/admin/users/UsersPage';
import EmployerStatsPage from '../pages/employer/stats/EmployerStatsPage';
import MyReportsPage from '../pages/MyReportsPage';

// Chỉ có ở môi trường dev — bị loại khỏi bản build production
const KitchenSinkPage = import.meta.env.DEV ? lazy(() => import('../pages/KitchenSinkPage')) : null;
const EmailPreviewPage = import.meta.env.DEV ? lazy(() => import('../pages/EmailPreviewPage')) : null;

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

/** Các trang tài khoản dùng chung cho sinh viên và NTD (Đợt 5) */
const accountChildren = [
  { index: true, element: <AccountIndex /> },
  { path: 'bao-mat', element: <SecurityPage /> },
  { path: 'lien-he', element: <ContactPage /> },
  { path: 'phien-dang-nhap', element: <SessionsPage /> },
  { path: 'thong-bao', element: <NotificationSettingsPage /> },
];

/** Khu sinh viên (Đợt 2) */
const studentChildren = [
  { index: true, element: <StudentHomePage /> },
  { path: 'ho-so', element: <ProfilePage /> },
  { path: 'lich-ranh', element: <AvailabilityPage /> },
  { path: 'don-ung-tuyen', element: <ApplicationsPage /> },
  { path: 'don-ung-tuyen/:id', element: <ApplicationDetailPage /> },
  { path: 'viec-da-luu', element: <SavedJobsPage /> },
  { path: 'lich-phong-van', element: <StudentInterviewsPage /> },
  {
    path: 'tai-khoan',
    element: <AccountLayout area="student" />,
    children: [...accountChildren, { path: 'rieng-tu', element: <PrivacyPage /> }, { path: 'luot-xem-ho-so', element: <ProfileViewsPage /> }],
  },
  { path: 'bao-cao', element: <MyReportsPage /> },
  { path: 'de-nghi/:offerId', element: <StudentOfferPage /> },
  { path: '*', element: <ComingSoonPage /> },
];

/** Khu Admin: các màn hình đã xây dựng + phần còn lại → ComingSoonPage */
const adminChildren = [
  { index: true, element: <AdminDashboardPage /> },
  { path: 'nguoi-dung', element: <UsersPage /> },
  { path: 'nguoi-dung/:id', element: <UserDetailPage /> },
  { path: 'bao-cao/:id?', element: <ReportQueuePage /> },
  { path: 'nhat-ky', element: <AuditLogPage /> },
  { path: 'thong-ke', element: <AdminStatsPage /> },
  { path: 'tai-khoan', element: <SecurityPage /> },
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
  { path: 'tin/:id/ung-vien', element: <JobApplicantsPage /> },
  { path: 'ung-vien/:applicationId', element: <ApplicantDetailPage /> },
  { path: 'ung-vien/:applicationId/de-nghi', element: <OfferFormPage /> },
  { path: 'de-nghi', element: <EmployerOffersPage /> },
  { path: 'lich-phong-van', element: <EmployerInterviewsPage /> },
  { path: 'cai-dat', element: <AccountLayout area="employer" />, children: accountChildren },
  { path: 'thong-ke', element: <EmployerStatsPage /> },
  { path: 'bao-cao', element: <MyReportsPage /> },
  { path: '*', element: <ComingSoonPage /> },
];

export const routes = [
  {
    // Gốc: hộp thoại báo cáo vi phạm + trạng thái thông báo (chuông, Toast) dùng chung cho mọi layout
    element: (
      <ReportProvider>
        <NotificationsRoot />
      </ReportProvider>
    ),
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
          ...PUBLIC_COMING_SOON.map((path) => ({ path, element: <ComingSoonPage /> })),
          {
            path: 'thong-bao',
            element: (
              <RequireAuth>
                <NotificationsPage />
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
                {
                  path: 'kitchen-sink/email',
                  element: (
                    <Suspense fallback={null}>
                      <EmailPreviewPage />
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

      // Xác nhận ứng tuyển (Đợt 2): trang riêng trong StudentLayout, chỉ sinh viên
      {
        path: 'viec-lam/:slugId/ung-tuyen',
        element: <RequireAuth roles={['student']} />,
        children: [{ element: <StudentLayout />, children: [{ index: true, element: <ApplyPage /> }] }],
      },
      {
        path: 'sinh-vien',
        element: <RequireAuth roles={['student']} />,
        children: [{ element: <StudentLayout />, children: studentChildren }],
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
