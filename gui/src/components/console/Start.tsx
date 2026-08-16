import { LLMInteractionStartFim } from "core";
import Expander from "./Expander";

export interface StartProps {
  item: LLMInteractionStartFim;
}

export default function Start({ item }: StartProps) {
  return (
    <div className="border-0 border-b-2 border-solid border-[color:var(--vscode-panel-border)] p-1">
      <Expander label="Prefix">
        <pre className="m-0">{item.prefix}</pre>
      </Expander>
      <Expander label="Suffix">
        <pre className="m-0">{item.suffix}</pre>
      </Expander>
      <Expander label="Options">
        <pre className="m-0">{JSON.stringify(item.options, undefined, 2)}</pre>
      </Expander>
    </div>
  );
}
