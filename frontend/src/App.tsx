import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './routes/ProtectedRoute'
import AuthPage               from './pages/AuthPage'
import LoginPage              from './pages/LoginPage'
import RegisterPage           from './pages/RegisterPage'
import DashboardPage          from './pages/DashboardPage'
import LibrarianDashboardPage from './pages/LibrarianDashboardPage'
import CataloguePage          from './pages/CataloguePage'
import BookDetailsPage        from './pages/BookDetailsPage'
import BranchesPage           from './pages/BranchesPage'
import MyIssuesPage           from './pages/MyIssuesPage'
import ReturnsPage            from './pages/ReturnsPage'
import DeliveriesPage         from './pages/DeliveriesPage'
import FinesPage              from './pages/FinesPage'
import ProfilePage            from './pages/ProfilePage'
import OrderSuccessPage       from './pages/OrderSuccessPage'
import OrderFailedPage        from './pages/OrderFailedPage'
import OrderSuspiciousPage    from './pages/OrderSuspiciousPage'
import OrderExpiredPage       from './pages/OrderExpiredPage'
import OrderCancelledPage     from './pages/OrderCancelledPage'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/auth"     element={<AuthPage />} />
          <Route path="/login"    element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route path="/order-success"    element={<OrderSuccessPage />} />
          <Route path="/order-failed"     element={<OrderFailedPage />} />
          <Route path="/order-suspicious" element={<OrderSuspiciousPage />} />
          <Route path="/order-expired"    element={<OrderExpiredPage />} />
          <Route path="/order-cancelled"  element={<OrderCancelledPage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/catalogue" element={<CataloguePage />} />
            <Route path="/books/:id" element={<BookDetailsPage />} />
            <Route path="/branches"  element={<BranchesPage />} />
          </Route>

          <Route element={<ProtectedRoute role="CUSTOMER" />}>
            <Route path="/dashboard"  element={<DashboardPage />} />
            <Route path="/issues"     element={<MyIssuesPage />} />
            <Route path="/returns"    element={<ReturnsPage />} />
            <Route path="/deliveries" element={<DeliveriesPage />} />
            <Route path="/fines"      element={<FinesPage />} />
            <Route path="/profile"    element={<ProfilePage />} />
          </Route>

          <Route element={<ProtectedRoute role="LIBRARIAN" />}>
            <Route path="/librarian" element={<LibrarianDashboardPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
