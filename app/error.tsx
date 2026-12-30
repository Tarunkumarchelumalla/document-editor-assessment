"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="message">
      <h1>This page didn&apos;t load</h1>
      <p className="muted">Check your connection and try again.</p>
      <button className="button primary" onClick={reset}>Try again</button>
    </main>
  );
}
