import { ReactNode, useState } from "react";

export interface ExpanderProps {
  label: string;
  children: ReactNode;
}

export default function Expander({ label, children }: ExpanderProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div>
      <div className="text-base" onClick={() => setExpanded(!expanded)}>
        <span aria-hidden>{expanded ? "▾" : "▸"}</span>{" "}
        <span className="align-top text-sm font-bold">{label}</span>
      </div>
      {expanded && <div>{children}</div>}
    </div>
  );
}
