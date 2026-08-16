import { afterEach, describe, expect, it, vi } from "vitest";

import {
  avoidEmptyComments,
  avoidPathLine,
  lineIsRepeated,
  LINES_TO_STOP_AT,
  noDoubleNewLine,
  PREFIXES_TO_SKIP,
  showWhateverWeHaveAtXMs,
  skipPrefixes,
  stopAtLines,
  stopAtLinesExact,
  stopAtRepeatingLines,
  stopAtSimilarLine,
  streamWithNewLines,
} from "./lineStream.js";

async function* lines(values: string[]) {
  yield* values;
}

async function collect(stream: AsyncGenerator<string>): Promise<string[]> {
  const output: string[] = [];
  for await (const line of stream) output.push(line);
  return output;
}

describe("active line stream filters", () => {
  afterEach(() => vi.restoreAllMocks());

  it("removes repository path markers", async () => {
    expect(
      await collect(
        avoidPathLine(lines(["// Path: src/index.ts", "const x = 5;"]), "//"),
      ),
    ).toEqual(["const x = 5;"]);
  });

  it("removes empty comment lines", async () => {
    expect(
      await collect(avoidEmptyComments(lines(["//", "const x = 5;"]), "//")),
    ).toEqual(["const x = 5;"]);
  });

  it("adds newlines between streamed lines", async () => {
    expect(await collect(streamWithNewLines(lines(["one", "two"])))).toEqual([
      "one",
      "\n",
      "two",
    ]);
  });

  it("detects repeated code but rejects short or unrelated lines", () => {
    expect(lineIsRepeated("const value = 1;", "const value = 2;")).toBe(true);
    expect(lineIsRepeated("x=1", "x=2")).toBe(false);
    expect(lineIsRepeated("const value = 1;", "return other;")).toBe(false);
  });

  it("stops before a line already present below the cursor", async () => {
    const stop = vi.fn();
    expect(
      await collect(
        stopAtSimilarLine(
          lines(["const first = 1;", "const duplicate = value"]),
          "const duplicate = value",
          stop,
        ),
      ),
    ).toEqual(["const first = 1;"]);
    expect(stop).toHaveBeenCalledOnce();
  });

  it("keeps matching bracket-only lines", async () => {
    const stop = vi.fn();
    expect(await collect(stopAtSimilarLine(lines(["}"]), "}", stop))).toEqual([
      "}",
    ]);
    expect(stop).not.toHaveBeenCalled();
  });

  it("stops at configured sentinel lines", async () => {
    const stop = vi.fn();
    expect(
      await collect(
        stopAtLines(
          lines(["const value = 1;", LINES_TO_STOP_AT[0], "unreachable"]),
          stop,
        ),
      ),
    ).toEqual(["const value = 1;"]);
    expect(stop).toHaveBeenCalledOnce();
  });

  it("does not treat quoted stop text as a sentinel", async () => {
    const stop = vi.fn();
    const input = ['console.log("# End of file. not really");', "return true;"];
    expect(await collect(stopAtLines(lines(input), stop))).toEqual(input);
    expect(stop).not.toHaveBeenCalled();
  });

  it("stops only on an exact suffix line", async () => {
    const stop = vi.fn();
    expect(
      await collect(
        stopAtLinesExact(lines(["value", "}", "unreachable"]), stop, ["}"]),
      ),
    ).toEqual(["value"]);
    expect(stop).toHaveBeenCalledOnce();
  });

  it("removes the completion wrapper from the first line", async () => {
    expect(
      await collect(
        skipPrefixes(lines([`${PREFIXES_TO_SKIP[0]}const value = 1;`, "next"])),
      ),
    ).toEqual(["const value = 1;", "next"]);
  });

  it("stops pathological repeated output", async () => {
    const stop = vi.fn();
    expect(
      await collect(
        stopAtRepeatingLines(lines(["same", "same", "same", "same"]), stop),
      ),
    ).toEqual(["same"]);
    expect(stop).toHaveBeenCalledOnce();
  });

  it("returns after a delayed useful line", async () => {
    vi.spyOn(Date, "now")
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20);
    expect(
      await collect(
        showWhateverWeHaveAtXMs(lines(["code", "late", "unreachable"]), 10),
      ),
    ).toEqual(["code", "late"]);
  });

  it("stops at the first extra blank line", async () => {
    expect(
      await collect(noDoubleNewLine(lines(["const value = 1;", "", "later"]))),
    ).toEqual(["const value = 1;"]);
  });
});
