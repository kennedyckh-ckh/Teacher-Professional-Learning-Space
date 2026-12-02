"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, errText } from "@/lib/client/api";
import { Shell, Card, Button, TextField, Alert, Badge, SignOutButton } from "@/components/ui";

interface U { id: string; email: string; name: string; isAdmin: boolean; isEducator: boolean; mustChangePassword: boolean; disabled: boolean }

export default function AdminPage() {
  const [users, setUsers] = useState<U[]>([]);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"facilitator" | "teacher_educator">("facilitator");
  const [temp, setTemp] = useState<{ who: string; pw: string } | null>(null);
  const load = useCallback(() => api<{ users: U[] }>("GET", "/admin/users").then((r) => setUsers(r.users)).catch((e) => setError(errText(e))), []);
  useEffect(() => { void load(); }, [load]);

  return (
    <Shell wide title="Administration" right={<SignOutButton />}>
      <p className="mb-4 text-sm"><Link href="/facilitator" className="font-semibold text-muted hover:text-brand-strong">← Your sessions</Link></p>
      {error && <Alert kind="error">{error}</Alert>}
      {temp && <Alert kind="warning">Temporary password for {temp.who}: <span className="select-all font-mono font-bold">{temp.pw}</span>. It is shown only once. Give it to them privately; they must choose their own at first sign-in.</Alert>}
      <Card className="mb-6">
        <h2 className="mb-1 text-xl font-semibold">Add an account</h2>
        <p className="mb-3 text-sm text-muted">Facilitators run sessions. Teacher Educators can also share ready-made template tasks with facilitators. You can have several of each, and change the role later in the list below.</p>
        <form onSubmit={async (e) => { e.preventDefault(); setError(""); try { const r = await api<{ temporaryPassword: string }>("POST", "/admin/users", { email, name, role }); setTemp({ who: email, pw: r.temporaryPassword }); setEmail(""); setName(""); void load(); } catch (err) { setError(errText(err)); } }}>
          <TextField label="Name" value={name} onChange={setName} required />
          <TextField label="Email" type="email" value={email} onChange={setEmail} required />
          <fieldset className="mb-4">
            <legend className="mb-1 text-sm font-semibold">Role</legend>
            <div className="flex flex-wrap gap-x-6">
              <label className="flex min-h-11 items-center gap-2"><input type="radio" name="role" checked={role === "facilitator"} onChange={() => setRole("facilitator")} /> Facilitator</label>
              <label className="flex min-h-11 items-center gap-2"><input type="radio" name="role" checked={role === "teacher_educator"} onChange={() => setRole("teacher_educator")} /> Teacher Educator</label>
            </div>
          </fieldset>
          <Button type="submit">Create account</Button>
        </form>
      </Card>
      <Card>
        <h2 className="mb-3 text-xl font-semibold">Accounts</h2>
        <ul className="divide-y divide-line">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span><strong>{u.name}</strong> · {u.email} {u.isAdmin && <Badge tone="blue">Administrator</Badge>} {u.isEducator && <Badge tone="blue">Teacher Educator</Badge>} {u.disabled && <Badge tone="red">Disabled</Badge>} {u.mustChangePassword && <Badge tone="amber">Temporary password</Badge>}</span>
              <span className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={async () => { try { await api("POST", `/admin/users/${u.id}/educator`, { educator: !u.isEducator }); void load(); } catch (e) { setError(errText(e)); } }}>{u.isEducator ? "Remove Teacher Educator role" : "Make Teacher Educator"}</Button>
                <Button variant="secondary" onClick={async () => { if (confirm(`Create a new temporary password for ${u.email}? They will be signed out.`)) { try { const r = await api<{ temporaryPassword: string }>("POST", `/admin/users/${u.id}/reset-password`, {}); setTemp({ who: u.email, pw: r.temporaryPassword }); void load(); } catch (e) { setError(errText(e)); } } }}>Reset password</Button>
                <Button variant={u.disabled ? "secondary" : "danger"} onClick={async () => { if (confirm(u.disabled ? `Re-enable ${u.email}?` : `Disable ${u.email}? They will be signed out.`)) { try { await api("POST", `/admin/users/${u.id}/disabled`, { disabled: !u.disabled }); void load(); } catch (e) { setError(errText(e)); } } }}>{u.disabled ? "Enable" : "Disable"}</Button>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </Shell>
  );
}
