import { useCallback, useEffect, useState } from "react";
import { Plus, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inventoryFetch, redirectIfInventorySessionMissing } from "@/lib/inventory-session";

type InventoryUser = {
  userId: string;
  name: string;
  username: string;
  description: string;
  role: "admin" | "office";
  createdAt: string;
};

const fieldClass = "border-slate-600 bg-slate-950/60 text-white placeholder:text-slate-500";

export default function InventoryUsers() {
  const [users, setUsers] = useState<InventoryUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({ userId: "", name: "", username: "", password: "", description: "", role: "office" as "admin" | "office" });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await inventoryFetch("/api/inventory/users");
      if (redirectIfInventorySessionMissing(response)) return;
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not load users.");
      setUsers(result.data as InventoryUser[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const toggleForm = async () => {
    if (showForm) {
      setShowForm(false);
      setError("");
      return;
    }
    setShowForm(true);
    setError("");
    try {
      const response = await inventoryFetch("/api/inventory/users/next-id");
      if (redirectIfInventorySessionMissing(response)) return;
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not reserve a user ID.");
      setForm((current) => ({ ...current, userId: result.data.userId }));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not reserve a user ID.");
    }
  };

  const createUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await inventoryFetch("/api/inventory/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (redirectIfInventorySessionMissing(response)) return;
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not create user.");
      setUsers((current) => [result.data as InventoryUser, ...current]);
      setNotice(`${result.data.userId} created successfully.`);
      setForm({ userId: "", name: "", username: "", password: "", description: "", role: "office" });
      setShowForm(false);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not create user.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Users</h1>
          <p className="mt-1 text-sm text-slate-400">Manage accounts for the Inventory dashboard</p>
        </div>
        <Button onClick={() => void toggleForm()} className="bg-cyan-500 text-slate-950 hover:bg-cyan-400">
          {showForm ? <X className="mr-2 h-4 w-4" /> : <Plus className="mr-2 h-4 w-4" />}
          {showForm ? "Close form" : "Add User"}
        </Button>
      </div>

      {notice && <p role="status" className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">{notice}</p>}
      {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

      {showForm && (
        <form onSubmit={createUser} className="mb-5 rounded-xl border border-slate-700 bg-slate-900/70 p-4 shadow-xl sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">Create inventory user</h2>
              <p className="mt-1 text-sm text-slate-400">This ID is reserved for the new account.</p>
            </div>
            <span className="rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 font-mono text-sm text-cyan-300">{form.userId || "Loading ID..."}</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium text-slate-300">User ID<Input readOnly value={form.userId} className={`${fieldClass} font-mono text-cyan-300`} placeholder="Reserving ID..." /></label>
            <label className="space-y-2 text-sm font-medium text-slate-300">Name<Input required maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={fieldClass} placeholder="Full name" /></label>
            <label className="space-y-2 text-sm font-medium text-slate-300">Username<Input required maxLength={50} autoComplete="username" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} className={fieldClass} placeholder="Login username" /></label>
            <label className="space-y-2 text-sm font-medium text-slate-300">Password<Input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className={fieldClass} placeholder="At least 8 characters" /></label>
            <label className="space-y-2 text-sm font-medium text-slate-300">Role<select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as "admin" | "office" })} className="h-10 w-full rounded-md border border-slate-600 bg-slate-950/60 px-3 text-sm text-white outline-none focus:border-cyan-500"><option value="admin">Admin</option><option value="office">Office</option></select></label>
            <label className="space-y-2 text-sm font-medium text-slate-300 sm:col-span-2">Description<Input maxLength={500} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className={fieldClass} placeholder="Optional details about this user" /></label>
          </div>
          <div className="mt-5 flex justify-end">
            <Button type="submit" disabled={saving || !form.userId} className="bg-cyan-500 text-slate-950 hover:bg-cyan-400">{saving ? "Creating..." : "Create User"}</Button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900/50 shadow-xl">
        <div className="flex items-center gap-2 border-b border-slate-700 px-4 py-3 text-sm font-medium text-slate-300"><Users className="h-4 w-4 text-cyan-300" />All users <span className="text-slate-500">({users.length})</span></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-slate-700 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3 font-medium">User ID</th><th className="px-4 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Username</th><th className="px-4 py-3 font-medium">Description</th><th className="px-4 py-3 font-medium">Role</th><th className="px-4 py-3 font-medium">Created</th></tr></thead>
            <tbody className="divide-y divide-slate-700/80">
              {users.map((user) => <tr key={user.userId} className="text-slate-300"><td className="whitespace-nowrap px-4 py-3 font-mono text-cyan-300">{user.userId}</td><td className="px-4 py-3 font-medium text-white">{user.name}</td><td className="px-4 py-3">{user.username}</td><td className="max-w-xs px-4 py-3 text-slate-400">{user.description || "—"}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${user.role === "admin" ? "bg-cyan-500/15 text-cyan-300" : "bg-indigo-500/15 text-indigo-300"}`}>{user.role === "admin" ? "Admin" : "Office"}</span></td><td className="whitespace-nowrap px-4 py-3 text-slate-400">{new Date(user.createdAt).toLocaleDateString("en-IN")}</td></tr>)}
              {!loading && users.length === 0 && <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">No users yet. Add a user to get started.</td></tr>}
              {loading && <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">Loading users...</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
