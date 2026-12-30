export function Avatar({ email, online }: { email: string; online?: boolean }) {
  return (
    <span className="avatar" data-online={online} title={email} aria-hidden="true">
      {email[0]?.toUpperCase()}
    </span>
  );
}
