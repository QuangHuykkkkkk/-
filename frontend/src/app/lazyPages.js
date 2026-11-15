import { lazy } from 'react';

/**
 * Các trang nghiệp vụ tải khi cần (code-splitting): người không vào trang nào thì không phải tải code trang đó.
 * Tách riêng khỏi router.jsx để Fast Refresh hoạt động khi phát triển.
 */
export const JobSearchPage = lazy(() => import('../pages/public/JobSearchPage'));
export const JobDetailPage = lazy(() => import('../pages/public/JobDetailPage'));
export const CompanyListPage = lazy(() => import('../pages/public/CompanyListPage'));
export const CompanyDetailPage = lazy(() => import('../pages/public/CompanyDetailPage'));
export const AccountPage = lazy(() => import('../pages/AccountPage'));
export const EmployerProfilePage = lazy(() => import('../pages/employer/EmployerProfilePage'));
export const EmployerVerificationPage = lazy(() => import('../pages/employer/EmployerVerificationPage'));
export const EmployerJobListPage = lazy(() => import('../pages/employer/jobs/EmployerJobListPage'));
export const EmployerJobFormPage = lazy(() => import('../pages/employer/jobs/EmployerJobFormPage'));
export const EmployerJobDetailPage = lazy(() => import('../pages/employer/jobs/EmployerJobDetailPage'));
export const AdminVerificationListPage = lazy(() => import('../pages/admin/AdminVerificationListPage'));
export const AdminVerificationDetailPage = lazy(() => import('../pages/admin/AdminVerificationDetailPage'));
export const AdminJobListPage = lazy(() => import('../pages/admin/AdminJobListPage'));
export const AdminJobDetailPage = lazy(() => import('../pages/admin/AdminJobDetailPage'));
export const AdminDashboardPage = lazy(() => import('../pages/admin/AdminDashboardPage'));
export const AdminStatsPage = lazy(() => import('../pages/admin/AdminStatsPage'));
export const AdminUserListPage = lazy(() => import('../pages/admin/users/AdminUserListPage'));
export const AdminUserDetailPage = lazy(() => import('../pages/admin/users/AdminUserDetailPage'));
export const AdminReportListPage = lazy(() => import('../pages/admin/reports/AdminReportListPage'));
export const AdminReportDetailPage = lazy(() => import('../pages/admin/reports/AdminReportDetailPage'));
export const AdminCategoryPage = lazy(() => import('../pages/admin/AdminCategoryPage'));
export const AdminAuditLogPage = lazy(() => import('../pages/admin/AdminAuditLogPage'));
export const EmployerOverviewPage = lazy(() => import('../pages/employer/EmployerOverviewPage'));
export const EmployerCandidateListPage = lazy(() => import('../pages/employer/candidates/EmployerCandidateListPage'));
export const EmployerCandidateDetailPage = lazy(() => import('../pages/employer/candidates/EmployerCandidateDetailPage'));
export const EmployerInterviewPage = lazy(() => import('../pages/employer/EmployerInterviewPage'));
export const EmployerOfferPage = lazy(() => import('../pages/employer/EmployerOfferPage'));
export const EmployerStatsPage = lazy(() => import('../pages/employer/EmployerStatsPage'));
export const StudentApplicationsPage = lazy(() => import('../pages/student/StudentApplicationsPage'));
export const NotificationsPage = lazy(() => import('../pages/NotificationsPage'));
