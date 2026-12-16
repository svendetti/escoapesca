import { lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AdminGuard } from "./components/AdminGuard";
import { AppLayout } from "./components/AppLayout";
import { AuthGuard } from "./components/AuthGuard";
import { PublicTripRedirect } from "./components/PublicTripRedirect";
import { AuthProvider } from "./contexts/AuthContext";
import { CheckEmailPage } from "./views/CheckEmailPage";
import { ConfirmEmailPage } from "./views/ConfirmEmailPage";
import { DisabledAccountPage } from "./views/DisabledAccountPage";
import { LoginPage } from "./views/LoginPage";
import { ForgotPasswordPage, UpdatePasswordPage } from "./views/PasswordPages";
import { RegisterPage } from "./views/RegisterPage";
import { WelcomePage, ActivityPage } from "./views/WelcomePage";

const AdminPage = lazy(() => import("./views/AdminPage").then(m => ({ default: m.AdminPage })));
const CreateTripPage = lazy(() => import("./views/CreateTripPage").then(m => ({ default: m.CreateTripPage })));
const EditTripPage = lazy(() => import("./views/EditTripPage").then(m => ({ default: m.EditTripPage })));
const MyTripsPage = lazy(() => import("./views/MyTripsPage").then(m => ({ default: m.MyTripsPage })));
const NotificationsPage = lazy(() => import("./views/NotificationsPage").then(m => ({ default: m.NotificationsPage })));
const ProfilePage = lazy(() => import("./views/ProfilePage").then(m => ({ default: m.ProfilePage })));
const TripDetailPage = lazy(() => import("./views/TripDetailPage").then(m => ({ default: m.TripDetailPage })));
const TripInvitationsPage = lazy(() => import("./views/TripInvitationsPage").then(m => ({ default: m.TripInvitationsPage })));
const TripPreviewPage = lazy(() => import("./views/TripPreviewPage").then(m => ({ default: m.TripPreviewPage })));
const TripDiscoveryPage = lazy(() => import("./views/TripDiscoveryPage").then(m => ({ default: m.TripDiscoveryPage })));
const TripFeedbackPage = lazy(() => import("./views/TripFeedbackPage").then(m => ({ default: m.TripFeedbackPage })));

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<WelcomePage />} />
            <Route path="accedi" element={<LoginPage />} />
            <Route path="registrati" element={<RegisterPage />} />
            <Route path="controlla-email" element={<CheckEmailPage />} />
            <Route path="conferma-email" element={<ConfirmEmailPage />} />
            <Route path="password-dimenticata" element={<ForgotPasswordPage />} />
            <Route path="aggiorna-password" element={<UpdatePasswordPage />} />
            <Route path="account-disabilitato" element={<DisabledAccountPage />} />
            <Route path="profilo" element={<AuthGuard><ProfilePage /></AuthGuard>} />
            <Route path="attivita" element={<AuthGuard><ActivityPage /></AuthGuard>} />
            <Route path="crea-uscita" element={<AuthGuard><CreateTripPage /></AuthGuard>} />
            <Route path="trova-uscita" element={<AuthGuard><TripDiscoveryPage /></AuthGuard>} />
            <Route path="mie-uscite" element={<AuthGuard><MyTripsPage /></AuthGuard>} />
            <Route path="notifiche" element={<AuthGuard><NotificationsPage /></AuthGuard>} />
            <Route path="uscite/:tripId" element={<AuthGuard><TripDetailPage /></AuthGuard>} />
            <Route path="uscite/:tripId/modifica" element={<AuthGuard><EditTripPage /></AuthGuard>} />
            <Route path="uscite/:tripId/inviti" element={<AuthGuard><TripInvitationsPage /></AuthGuard>} />
            <Route path="uscite/:tripId/scheda" element={<AuthGuard><TripPreviewPage /></AuthGuard>} />
            <Route path="uscite/:tripId/feedback" element={<AuthGuard><TripFeedbackPage /></AuthGuard>} />
            <Route path="admin" element={<AuthGuard><AdminGuard><AdminPage /></AdminGuard></AuthGuard>} />
            <Route path="u/:tripId" element={<PublicTripRedirect />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
