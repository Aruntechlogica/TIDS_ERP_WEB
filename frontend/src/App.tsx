import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom'
import Login from './components/Login'
import MainLayout from './components/MainLayout'
import Dashboard from './components/Dashboard'
import UserManagement from './components/UserManagement'
import MenuManagement from './components/MenuManagement'
import Approvals from './components/Approvals'
import { getToken, isSuperAdmin } from './lib/auth'

// Blocks access to app pages until the user has logged in.
function RequireAuth() {
  return getToken() ? <Outlet /> : <Navigate to="/login" replace />
}

// Administration is SUPERADMIN-only, even via a direct URL.
function RequireSuperAdmin() {
  return isSuperAdmin() ? <Outlet /> : <Navigate to="/" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<RequireAuth />}>
          <Route element={<MainLayout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/approvals" element={<Approvals />} />
            <Route element={<RequireSuperAdmin />}>
              <Route path="/users" element={<UserManagement />} />
              <Route path="/menus" element={<MenuManagement />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
