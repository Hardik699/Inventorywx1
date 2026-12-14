export interface ManagedUser {
  id: string;
  userId: string;
  username: string;
  role: string;
  roleLabel: string;
  description: string;
  createdAt?: string;
}

interface UsersTableProps {
  users: ManagedUser[];
  isLoading: boolean;
}

export function UsersTable({ users, isLoading }: UsersTableProps) {
  if (isLoading) {
    return <p className="text-sm text-slate-400">Loading users...</p>;
  }

  if (users.length === 0) {
    return <p className="text-sm text-slate-400">No users created yet.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-700">
      <table className="w-full text-left text-sm text-slate-200">
        <thead className="bg-slate-800/80 text-xs uppercase tracking-wide text-slate-400">
          <tr>
            <th className="px-4 py-3">User ID</th>
            <th className="px-4 py-3">Username</th>
            <th className="px-4 py-3">Role</th>
            <th className="px-4 py-3">Description</th>
            <th className="px-4 py-3">Created</th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <tr key={user.id} className="border-t border-slate-700/70 hover:bg-slate-800/50">
              <td className="px-4 py-3 font-mono text-slate-300">{user.userId || "-"}</td>
              <td className="px-4 py-3 font-medium text-white">{user.username}</td>
              <td className="px-4 py-3">
                <span
                  className={
                    user.role === "admin"
                      ? "rounded-full bg-purple-500/15 px-2.5 py-1 text-xs font-medium text-purple-300"
                      : "rounded-full bg-cyan-500/15 px-2.5 py-1 text-xs font-medium text-cyan-300"
                  }
                >
                  {user.roleLabel}
                </span>
              </td>
              <td className="px-4 py-3 text-slate-400">{user.description || "-"}</td>
              <td className="px-4 py-3 text-slate-400">
                {user.createdAt ? new Date(user.createdAt).toLocaleString("en-IN") : "-"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
