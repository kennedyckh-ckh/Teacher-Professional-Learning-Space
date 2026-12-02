"use client";
import { useCallback, useEffect, useState } from "react";
import { api, errText } from "@/lib/client/api";
import { Card, Button, Alert, Badge, linkButtonCls } from "@/components/ui";
import type { Detail, Act } from "./types";

interface Contact { participantId: string; name: string; email: string; displayName: string; groupName: string | null }
interface Listing { enabled: boolean; contacts: Contact[]; participants: number }

/**
 * Emails that participants chose to share with the facilitators ("Share my email" on their session page), so the
 * facilitator can send the files after the session. The list can be copied or downloaded as a spreadsheet (CSV).
 */
export function EmailsCard({ d, act }: { d: Detail; act: Act }) {
  const sid = d.session.id;
  const archived = d.session.status === "archived";
  const [data, setData] = useState<Listing | null>(null);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState("");
  const load = useCallback(() => api<Listing>("GET", `/sessions/${sid}/contacts`).then((r) => { setData(r); setErr(""); }).catch((e) => setErr(errText(e))), [sid]);
  useEffect(() => { void load(); const t = setInterval(load, 6000); return () => clearInterval(t); }, [load]);

  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); setCopied(`${what} copied.`); } catch { setCopied("Your browser did not allow copying. Download the spreadsheet instead."); }
    setTimeout(() => setCopied(""), 4000);
  }

  return (
    <Card className="mb-6">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h2 className="text-xl font-semibold">Emails for sending the files</h2>
        {data && <Badge tone={data.contacts.length ? "green" : "gray"}>{data.contacts.length} of {data.participants} {data.participants === 1 ? "person" : "people"} shared one</Badge>}
        {data && <Badge tone={data.enabled ? "blue" : "gray"}>{data.enabled ? "Button shown to participants" : "Button hidden"}</Badge>}
      </div>
      <p className="mb-3 text-sm text-muted">Participants see a “Share my email” button on their session page. They choose to type a name and email, and can change or remove it. Only you and your co-facilitators can see this list. It is not included in session exports or sent to the AI.</p>
      {err && <Alert kind="error">{err}</Alert>}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <a className={`${linkButtonCls} ${data && data.contacts.length === 0 ? "pointer-events-none opacity-50" : ""}`} aria-disabled={!!data && data.contacts.length === 0} href={`/api/sessions/${sid}/contacts/export`}>Download list (spreadsheet)</a>
        <Button variant="secondary" disabled={!data || data.contacts.length === 0} onClick={() => void copy(data!.contacts.map((c) => c.email).join(", "), "All email addresses")}>Copy all emails</Button>
        <Button variant="secondary" disabled={archived || !data} onClick={() => void act(async () => { await api("POST", `/sessions/${sid}/contacts/setting`, { enabled: !data!.enabled }); await load(); }, data?.enabled ? "The button is hidden. Emails already shared are kept." : "Participants can now share their email.")}>{data?.enabled ? "Hide the button from participants" : "Show the button to participants"}</Button>
        {copied && <span role="status" className="text-sm font-semibold text-brand-strong">{copied}</span>}
      </div>
      {!data ? <p role="status">Loading…</p> : data.contacts.length === 0 ? (
        <p className="text-sm">{data.enabled ? "Nobody has shared an email yet. Remind participants to press “Share my email” on their session page." : "The button is hidden, so participants cannot share an email."}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Names and emails that participants shared</caption>
            <thead><tr className="border-b border-line"><th scope="col" className="p-2">Name</th><th scope="col" className="p-2">Email</th><th scope="col" className="p-2">Group</th></tr></thead>
            <tbody>
              {data.contacts.map((c) => (
                <tr key={c.participantId} className="border-b border-line">
                  <th scope="row" className="p-2 font-semibold">{c.name}{c.displayName !== c.name && <span className="block text-xs font-normal text-muted">joined as {c.displayName}</span>}</th>
                  <td className="p-2 break-all">{c.email}</td>
                  <td className="p-2">{c.groupName ?? "No group yet"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-sm text-muted">When you email the group, put the addresses in the Bcc box so people do not see each other's emails. Downloads are recorded in the History tab.</p>
    </Card>
  );
}
