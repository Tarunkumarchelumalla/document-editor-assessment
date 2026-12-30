"use client";

import { useSyncExternalStore } from "react";

const noChanges = () => () => {};

/** Shows a time in the reader's zone. Blank in server HTML, because the server can't know it. */
export function LocalTime({ value }: { value: string }) {
  const text = useSyncExternalStore(
    noChanges,
    () => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }),
    () => "",
  );
  return <time dateTime={value}>{text}</time>;
}
