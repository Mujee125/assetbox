import { createBrowserRouter } from "react-router";
import { GuestRoute } from "./auth/GuestRoute";
import { LandingRedirect } from "./auth/LandingRedirect";
import { ProtectedRoute } from "./auth/ProtectedRoute";
import { RoleRoute } from "./auth/RoleRoute";
import { Layout } from "./components/Layout";
import { AssetCreatePage } from "./pages/AssetCreatePage";
import { AssetDetailPage } from "./pages/AssetDetailPage";
import { AssetEditPage } from "./pages/AssetEditPage";
import { AssetListPage } from "./pages/AssetListPage";
import { ChangePasswordPage } from "./pages/ChangePasswordPage";
import { CategoriesPage } from "./pages/CategoriesPage";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";
import { LogoutPage } from "./pages/LogoutPage";
import { MyCheckoutsPage } from "./pages/MyCheckoutsPage";

export const router = createBrowserRouter([
  { element: <GuestRoute />, children: [{ path: "/login", element: <LoginPage /> }] },
  { path: "/logout", element: <LogoutPage /> },
  {
    element: <ProtectedRoute allowPasswordChange />,
    children: [{ path: "/change-password", element: <ChangePasswordPage /> }],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <Layout />,
        children: [
          { index: true, element: <LandingRedirect /> },
          {
            element: <RoleRoute role="ADMIN" />,
            children: [
              { path: "/dashboard", element: <DashboardPage /> },
              { path: "/categories", element: <CategoriesPage /> },
              { path: "/assets/new", element: <AssetCreatePage /> },
              { path: "/assets/:id/edit", element: <AssetEditPage /> },
            ],
          },
          {
            element: <RoleRoute role="EMPLOYEE" />,
            children: [{ path: "/my-checkouts", element: <MyCheckoutsPage /> }],
          },
          // Both roles. The server decides what each role may see.
          { path: "/assets", element: <AssetListPage /> },
          { path: "/assets/:id", element: <AssetDetailPage /> },
          { path: "*", element: <LandingRedirect /> },
        ],
      },
    ],
  },
]);
