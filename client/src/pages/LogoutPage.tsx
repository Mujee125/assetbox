import { useEffect } from "react";
import { Navigate } from "react-router";
import { useAuth } from "../auth/useAuth";
import { LoadingScreen } from "../components/StatusScreens";

// Outside ProtectedRoute on purpose: an explicit logout must not create a return path.
export function LogoutPage() {
  const { state, signOut } = useAuth();

  useEffect(() => {
    signOut();
  }, [signOut]);

  if (state.status === "anonymous") return <Navigate to="/login" replace />;
  return <LoadingScreen />;
}
