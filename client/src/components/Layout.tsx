import { Link, NavLink, Outlet } from "react-router";
import { useAuth } from "../auth/useAuth";

function navClass({ isActive }: { isActive: boolean }) {
  const base = "rounded px-3 py-2 text-sm font-medium";
  return isActive
    ? `${base} bg-blue-100 text-blue-800`
    : `${base} text-gray-700 hover:bg-gray-100`;
}

export function Layout() {
  const { state } = useAuth();
  if (state.status !== "authenticated") return null;

  const { user } = state;

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <span className="text-lg font-bold text-blue-600">AssetBox</span>

          <nav aria-label="Main" className="flex flex-wrap gap-1">
            {user.role === "ADMIN" ? (
              <>
                <NavLink to="/dashboard" className={navClass}>
                  Dashboard
                </NavLink>
                <NavLink to="/assets" className={navClass}>
                  Assets
                </NavLink>
                <NavLink to="/categories" className={navClass}>
                  Categories
                </NavLink>
              </>
            ) : (
              <>
                <NavLink to="/assets" className={navClass}>
                  Assets
                </NavLink>
                <NavLink to="/my-checkouts" className={navClass}>
                  My checkouts
                </NavLink>
              </>
            )}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <span className="max-w-40 truncate text-sm text-gray-600">{user.name}</span>
            <Link
              to="/logout"
              className="rounded border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
            >
              Log out
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
