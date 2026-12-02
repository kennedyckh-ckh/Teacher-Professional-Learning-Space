import { all, get, run, now, audit } from "../db";
import { newId, hashSecret, randomCode } from "../crypto";
import { route, notFound, conflict, badRequest } from "../router";
import { requireAdmin } from "../authz";
import { revokeUserSessions } from "../auth";
import { obj, text, emailAddr, bool, oneOf } from "../validate";

/** Facilitator accounts are created by an administrator; there is no open sign-up. */
const tempPassword = () => `${randomCode(4)}-${randomCode(4)}-${randomCode(4)}`.toLowerCase();

route("GET", "/admin/users", (ctx) => {
  requireAdmin(ctx);
  return {
    users: all("SELECT id,email,name,is_admin,is_educator,must_change_password,disabled_at,created_at FROM users ORDER BY created_at").map((u) => ({
      id: u.id, email: u.email, name: u.name, isAdmin: !!u.is_admin, isEducator: !!u.is_educator, mustChangePassword: !!u.must_change_password, disabled: !!u.disabled_at, createdAt: u.created_at,
    })),
  };
});

route("POST", "/admin/users", (ctx) => {
  const admin = requireAdmin(ctx);
  const b = obj(ctx.req.body);
  const email = emailAddr(b.email);
  const name = text(b.name, "Name", { max: 80 });
  if (get("SELECT 1 AS x FROM users WHERE email=?", email)) throw conflict("An account with that email already exists.", "email_taken");
  // "teacher_educator" accounts can share template tasks with facilitators. They can also run sessions like any facilitator.
  const role = b.role === undefined ? "facilitator" : oneOf(b.role, "Role", ["facilitator", "teacher_educator"] as const);
  const id = newId("usr");
  const pw = tempPassword();
  run("INSERT INTO users(id,email,name,password_hash,is_admin,is_educator,must_change_password,created_at) VALUES(?,?,?,?,0,?,1,?)", id, email, name, hashSecret(pw), role === "teacher_educator" ? 1 : 0, now());
  audit("admin", admin.id, role === "teacher_educator" ? "teacher_educator_created" : "facilitator_created", { target: id });
  // The temporary password is shown once and is not stored in readable form.
  return { user: { id, email, name, isEducator: role === "teacher_educator" }, temporaryPassword: pw };
});

route("POST", "/admin/users/:id/reset-password", (ctx) => {
  const admin = requireAdmin(ctx);
  const u = get("SELECT id FROM users WHERE id=?", ctx.params.id);
  if (!u) throw notFound("User not found");
  const pw = tempPassword();
  run("UPDATE users SET password_hash=?, must_change_password=1 WHERE id=?", hashSecret(pw), ctx.params.id);
  revokeUserSessions(ctx.params.id);
  audit("admin", admin.id, "password_reset", { target: ctx.params.id });
  return { temporaryPassword: pw };
});

route("POST", "/admin/users/:id/disabled", (ctx) => {
  const admin = requireAdmin(ctx);
  const b = obj(ctx.req.body);
  const disabled = bool(b.disabled, "disabled");
  if (ctx.params.id === admin.id) throw badRequest("You cannot disable your own account.");
  const r = run("UPDATE users SET disabled_at=? WHERE id=?", disabled ? now() : null, ctx.params.id);
  if (!r.changes) throw notFound("User not found");
  if (disabled) revokeUserSessions(ctx.params.id);
  audit("admin", admin.id, disabled ? "facilitator_disabled" : "facilitator_enabled", { target: ctx.params.id });
  return { ok: true };
});

/** Switch the Teacher Educator role on or off for an account. Several accounts can have it. It gives no access to anyone's sessions. */
route("POST", "/admin/users/:id/educator", (ctx) => {
  const admin = requireAdmin(ctx);
  const educator = bool(obj(ctx.req.body).educator, "educator");
  const r = run("UPDATE users SET is_educator=? WHERE id=?", educator ? 1 : 0, ctx.params.id);
  if (!r.changes) throw notFound("User not found");
  audit("admin", admin.id, educator ? "teacher_educator_enabled" : "teacher_educator_disabled", { target: ctx.params.id });
  return { ok: true };
});
