import { LLMInteraction } from "../../hooks/useLLMLog";

export interface StatusIconProps {
  interaction: LLMInteraction;
}

export default function StatusIcon({ interaction }: StatusIconProps) {
  const kind = interaction.end?.kind;
  const symbol = kind === "success" ? "✓" : kind === "cancel" ? "■" : kind === "error" ? "×" : "…";
  const color =
    kind === "success"
      ? "var(--vscode-charts-green)"
      : kind === "error"
        ? "var(--vscode-list-errorForeground)"
        : kind === "cancel"
          ? "var(--vscode-list-warningForeground)"
          : "inherit";
  return <span style={{ color }}>{symbol}</span>;
}
