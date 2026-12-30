import { redirect } from "next/navigation";
import { DocumentPage } from "@/components/document-page";
import { getSession, supabaseEnv } from "@/lib/supabase";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await getSession();
  if (!user) redirect("/login");
  const { id } = await params;
  return <DocumentPage key={id} id={id} userId={user.id} realtime={supabaseEnv()} />;
}
