import { memo } from "react";
import { LLMResult } from "../../hooks/useLLMLog";

interface ResultProps {
  result: LLMResult;
}

const Result = memo(function Result({ result }: ResultProps) {
  return <span>{result.chunk}</span>;
});

export default Result;
