import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom'
import Login from './components/Login'
import MainLayout from './components/MainLayout'
import { getToken } from './lib/auth'

// Blocks access to app pages until the user has logged in.
function RequireAuth() {
  return getToken() ? <Outlet /> : <Navigate to="/login" replace />
}

// The login page for guests only. If a valid (non-expired) token already exists —
// e.g. "Remember me" kept it in localStorage — skip the form and go to the app,
// so a remembered session doesn't ask the user to sign in again.
function GuestOnly() {
  return getToken() ? <Navigate to="/" replace /> : <Login />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<GuestOnly />} />
        <Route element={<RequireAuth />}>
          {/* The shell owns every other URL: it opens each module in its own tab and keeps
              the open ones mounted. The screens themselves are in components/ScreenRoutes.tsx. */}
          <Route path="/*" element={<MainLayout />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
