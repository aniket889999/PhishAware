import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './index.css';
import { AuthProvider, useAuth } from './auth';
import { ToastProvider, Spinner } from './components/ui';
import Layout from './components/Layout';
import Login from './pages/Login';
import Landing from './pages/Landing';
import Overview from './pages/admin/Overview';
import Campaigns from './pages/admin/Campaigns';
import CampaignDetail from './pages/admin/CampaignDetail';
import Employees from './pages/admin/Employees';
import EmployeeDetail from './pages/admin/EmployeeDetail';
import Templates from './pages/admin/Templates';
import AdminTraining from './pages/admin/Training';
import Reports from './pages/admin/Reports';
import Comparison from './pages/admin/Comparison';
import Departments from './pages/admin/Departments';
import Evaluation from './pages/admin/Evaluation';
import Dashboard from './pages/employee/Dashboard';
import InboxPage from './pages/employee/Inbox';
import Training from './pages/employee/Training';
import Module from './pages/employee/Module';
import Leaderboard from './pages/employee/Leaderboard';
import Analyzer from './pages/shared/Analyzer';

function Guard({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to={user.role === 'admin' ? '/admin' : '/app'} replace />;
  return children;
}

function Home() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  return <Navigate to={!user ? '/login' : user.role === 'admin' ? '/admin' : '/app'} replace />;
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/l/:token" element={<Landing />} />
            <Route path="/admin" element={<Guard role="admin"><Layout /></Guard>}>
              <Route index element={<Overview />} />
              <Route path="campaigns" element={<Campaigns />} />
              <Route path="campaigns/:id" element={<CampaignDetail />} />
              <Route path="employees" element={<Employees />} />
              <Route path="employees/:id" element={<EmployeeDetail />} />
              <Route path="templates" element={<Templates />} />
              <Route path="training" element={<AdminTraining />} />
              <Route path="reports" element={<Reports />} />
              <Route path="comparison" element={<Comparison />} />
              <Route path="departments" element={<Departments />} />
              <Route path="evaluation" element={<Evaluation />} />
              <Route path="analyzer" element={<Analyzer />} />
            </Route>
            <Route path="/app" element={<Guard role="employee"><Layout /></Guard>}>
              <Route index element={<Dashboard />} />
              <Route path="inbox" element={<InboxPage />} />
              <Route path="training" element={<Training />} />
              <Route path="training/:slug" element={<Module />} />
              <Route path="leaderboard" element={<Leaderboard />} />
              <Route path="analyzer" element={<Analyzer />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
