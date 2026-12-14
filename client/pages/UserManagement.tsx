import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppNav from "@/components/Navigation";
import { UserCreateForm } from "@/components/users/UserCreateForm";
import { UsersTable, type ManagedUser } from "@/components/users/UsersTable";
import { inventoryFetch, redirectIfInventorySessionMissing } from "@/lib/inventory-session";

export default function UserManagement() {
  const navigate = useNavigate();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (localStorage.getItem("isAuthenticated") !== "true") {
      navigate("/login");
      return;
    }
    if (localStorage.getItem("userRole") !== "admin") {
      navigate("/");
      return;
    }

    const loadUsers = async () => {
      try {
        const response = await inventoryFetch("/api/users");
        if (redirectIfInventorySessionMissing(response)) return;
        const result = await response.json();
        if (!response.ok || !result.success) {
          setLoadError(result.error ?? "Could not load users.");
          return;
        }
        setUsers(result.data);
      } catch {
        setLoadError("Could not load users.");
      } finally {
        setIsLoadingUsers(false);
      }
    };

    loadUsers();
  }, [navigate]);

  return (
    <div className="min-h-screen bg-slate-900">
      <AppNav />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <div>
          <h1 className="text-2xl font-bold text-white">User Management</h1>
          <p className="text-sm text-slate-400">
            Create Admin or Office Pantry users. Office Pantry users sign in at /login and open Inventory.
          </p>
        </div>

        <UserCreateForm onCreated={(user) => setUsers((current) => [user, ...current])} />

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-white">Users</h2>
          {loadError && <p className="text-sm text-red-400">{loadError}</p>}
          <UsersTable users={users} isLoading={isLoadingUsers} />
        </section>
      </main>
    </div>
  );
}
