import type { Person } from "@/lib/types";
import { Avatar } from "./avatar";

const MAX_SHOWN = 4;

type Props = { people: Person[]; online: ReadonlySet<string>; userId: string; onClick: () => void };

/** Overlapping initials of everyone with access. People here now come first, with a green ring. */
export function PeopleButton({ people, online, userId, onClick }: Props) {
  if (people.length === 0) return null;
  const sorted = [...people].sort((a, b) => Number(online.has(b.userId)) - Number(online.has(a.userId)));
  const others = people.filter((person) => person.userId !== userId && online.has(person.userId));
  const label =
    `${people.length} ${people.length === 1 ? "person has" : "people have"} access. ` +
    (others.length ? `Here now: ${others.map((person) => person.email).join(", ")}` : "Nobody else is here");
  return (
    <button className="people-button" onClick={onClick} title={label} aria-label={label}>
      {sorted.slice(0, MAX_SHOWN).map((person) => (
        <Avatar key={person.userId} email={person.email} online={online.has(person.userId)} />
      ))}
      {sorted.length > MAX_SHOWN && <span className="avatar more">+{sorted.length - MAX_SHOWN}</span>}
      {others.length > 0 && <span className="here">{others.length} {others.length === 1 ? "other" : "others"} here</span>}
    </button>
  );
}
