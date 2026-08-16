import { TextDecoder, TextEncoder } from "node:util";

import fetch, { Request, Response } from "node-fetch";
import { beforeAll } from "vitest";

beforeAll(() => {
  globalThis.fetch = fetch as unknown as typeof globalThis.fetch;
  globalThis.Request = Request as unknown as typeof globalThis.Request;
  globalThis.Response = Response as unknown as typeof globalThis.Response;
  globalThis.TextEncoder = TextEncoder;
  globalThis.TextDecoder = TextDecoder as typeof globalThis.TextDecoder;
});
