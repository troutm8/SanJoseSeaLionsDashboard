import type { Broadcaster } from "@/db/schema";
import { broadcastNames } from "@/lib/views";

export function Broadcasts({ list, className = "" }: { list: Broadcaster[] | null | undefined; className?: string }) {
  const names = broadcastNames(list);
  if (!names.length) return null;
  return <span className={`text-[11px] text-muted ${className}`}>TV: {names.join(", ")}</span>;
}
