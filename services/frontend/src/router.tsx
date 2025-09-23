import { Navigate, createBrowserRouter } from 'react-router-dom';
import { AppLayout } from './layouts';
import { AccountsPage, AnalyticsPage, DashboardPage, SalesPipelinePage } from './pages';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: 'dashboard', element: <DashboardPage /> },
      { path: 'sales-pipeline', element: <SalesPipelinePage /> },
      { path: 'accounts', element: <AccountsPage /> },
      { path: 'analytics', element: <AnalyticsPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/dashboard" replace /> },
]);
