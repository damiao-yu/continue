import type { ToolCallDelta } from "../index.js";

/** Parse provider tool-call deltas defensively; retained for provider protocol compatibility. */
export function safeParseToolCallArgs(
  toolCall: ToolCallDelta,
): Record<string, any> {
  const args = toolCall.function?.arguments;
  if (args && typeof args === "object" && !Array.isArray(args)) {
    return args as Record<string, any>;
  }
  try {
    return JSON.parse(typeof args === "string" ? args.trim() || "{}" : "{}");
  } catch {
    return {};
  }
}
