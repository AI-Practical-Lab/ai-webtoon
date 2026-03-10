import React from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import HomePage from './pages/HomePage'
import StudioPage from './pages/StudioPage'
import AdminPage from './pages/AdminPage'
import TaskDetail from './pages/TaskDetail'
import AssetsPage from './pages/AssetsPage'
import DocPage from './pages/DocPage'
import ScriptWritingPage from './pages/ScriptWritingPage'
import CoverDesignPage from './pages/CoverDesignPage'
import UserSettingsPage from './pages/UserSettingsPage'
import AutoLogout from './components/AutoLogout'
import { isAuthenticated } from './services/authService'

// Protected Route Component
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  if (!isAuthenticated()) {
    return <Navigate to="/" state={{ from: location }} replace />;
  }
  return <>{children}</>;
};

function App() {
  return (
    <>
      <AutoLogout />
      <Routes>
        <Route path="/doc" element={<DocPage />} />
        <Route path="/" element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="studio" element={
            <ProtectedRoute>
              <StudioPage />
            </ProtectedRoute>
          } />
          <Route path="assets" element={
            <ProtectedRoute>
              <AssetsPage />
            </ProtectedRoute>
          } />
          <Route path="script-writing" element={
            <ProtectedRoute>
              <ScriptWritingPage />
            </ProtectedRoute>
          } />
          <Route path="cover-design" element={
            <ProtectedRoute>
              <CoverDesignPage />
            </ProtectedRoute>
          } />
          <Route path="settings" element={
            <ProtectedRoute>
              <UserSettingsPage />
            </ProtectedRoute>
          } />
          <Route path="admin" element={
            <ProtectedRoute>
              <AdminPage />
            </ProtectedRoute>
          } />
          <Route path="admin/tasks/:projectId" element={
            <ProtectedRoute>
              <TaskDetail />
            </ProtectedRoute>
          } />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}

export default App
