import { Link } from "react-router";
import { landingPath } from "../auth/landing";
import { useAuth } from "../auth/useAuth";
import { primaryButtonClass } from "./styles";

// One screen for every "no such asset" case: unknown id, bad id, deleted, or hidden from an employee.
export function AssetNotFound() {
  const { state } = useAuth();
  const home = state.status === "authenticated" ? landingPath(state.user.role) : "/";
  return (
    <div role="alert" className="mx-auto max-w-md rounded-lg bg-white p-6 text-center shadow">
      <h1 className="text-lg font-semibold text-gray-900">Asset not found or unavailable</h1>
      <p className="mt-2 text-sm text-gray-600">It may have been deleted, or you may not have access to it.</p>
      <Link to={home} className={`mt-4 inline-block ${primaryButtonClass}`}>
        Go to my home page
      </Link>
    </div>
  );
}
