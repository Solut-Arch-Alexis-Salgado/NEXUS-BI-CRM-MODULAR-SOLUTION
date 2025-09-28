import { Navigate, Outlet, createBrowserRouter, useLocation } from 'react-router-dom';
import { AppLayout } from './layouts';
import {
  ContactsPage,
  CustomerDetailPage,
  DashboardPage,
  DealsBoardPage,
  ReportsPage,
  LoginPage,
  QuickOrderPage,
} from './pages';
import { useAuth } from './context/AuthContext';

const ProtectedRoute = () => {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  return <Outlet />;
};

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: '/',
        element: <AppLayout />,
        children: [
          { index: true, element: <Navigate to="/dashboard" replace /> },
          { path: 'dashboard', element: <DashboardPage /> },
          { path: 'contacts', element: <ContactsPage /> },
          { path: 'customers/:contactId', element: <CustomerDetailPage /> },
          { path: 'deals', element: <DealsBoardPage /> },
          { path: 'reports', element: <ReportsPage /> },
          { path: 'quick-order', element: <QuickOrderPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/dashboard" replace /> },
]);
