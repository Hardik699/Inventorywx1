import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inventoryFetch, redirectIfInventorySessionMissing } from "@/lib/inventory-session";
import type { ManagedUser } from "./UsersTable";

interface UserCreateFormProps {
  onCreated: (user: ManagedUser) => void;
}

const emptyForm = { username: "", password: "", role: "office", description: "" };

const selectClassName =
  "flex h-10 w-full rounded-md border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500";

export function UserCreateForm({ onCreated }: UserCreateFormProps) {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const updateField = (field: keyof typeof emptyForm) => (value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setIsSaving(true);

    try {
      const response = await inventoryFetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (redirectIfInventorySessionMissing(response)) return;

      const result = await response.json();
      if (!response.ok || !result.success) {
        setError(result.error ?? "Could not create user.");
        return;
      }

      onCreated(result.data);
      setForm(emptyForm);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card className="border-slate-700 bg-slate-800/60 text-white">
      <CardHeader>
        <CardTitle className="text-lg">Create User</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="new-user-id">User ID</Label>
            <Input id="new-user-id" value="Auto-generated" disabled />
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-username">Username</Label>
            <Input
              id="new-username"
              value={form.username}
              onChange={(e) => updateField("username")(e.target.value)}
              placeholder="Enter username"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-password">Password</Label>
            <Input
              id="new-password"
              type="password"
              value={form.password}
              onChange={(e) => updateField("password")(e.target.value)}
              placeholder="Enter password"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-role">Role</Label>
            <select
              id="new-role"
              value={form.role}
              onChange={(e) => updateField("role")(e.target.value)}
              className={selectClassName}
            >
              <option value="admin">Admin</option>
              <option value="office">Office Pantry</option>
            </select>
          </div>

          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="new-description">Description</Label>
            <Input
              id="new-description"
              value={form.description}
              onChange={(e) => updateField("description")(e.target.value)}
              placeholder="Short description of this user"
            />
          </div>

          {error && <p className="text-sm text-red-400 md:col-span-2">{error}</p>}

          <div className="md:col-span-2 flex justify-end">
            <Button type="submit" disabled={isSaving} className="bg-blue-500 hover:bg-blue-600 text-white">
              {isSaving ? "Creating..." : "Create User"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
