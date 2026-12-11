import type { Tone } from "@/lib/presentation";

export function StatusDot({ tone }: { tone: Tone }) {
  return <span className={`status-dot status-dot-${tone}`} aria-hidden="true" />;
}
