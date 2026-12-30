import { redirect } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { Dashboard } from "@/components/dashboard";
import { listDocuments } from "@/lib/documents";
import { getSession } from "@/lib/supabase";
import { signOut } from "./login/actions";

export default async function HomePage() {
  const { supabase, user } = await getSession();
  if (!user) redirect("/login");
  const documents = await listDocuments(supabase, user.id);
  return (
    <>
      <header className="topbar">
        <span className="brand">Folio</span>
        <span className="spacer" />
        <Avatar email={user.email ?? "?"} />
        <span className="muted account">{user.email}</span>
        <form action={signOut}>
          <button className="button quiet">Sign out</button>
        </form>
      </header>
      <Dashboard documents={documents} />
    </>
  );
}
