import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getSession } from "@/lib/supabase";

export default async function LoginPage() {
  const { user } = await getSession();
  if (user) redirect("/");
  return (
    <main className="login">
      <div className="login-art" aria-hidden="true">
        <div className="sheet back" />
        <div className="sheet middle" />
        <div className="sheet front">
          <p>Folio</p>
          <i /><i /><i /><i /><i />
        </div>
      </div>
      <div className="login-card">
        <p className="brand">Folio</p>
        <LoginForm />
      </div>
    </main>
  );
}
