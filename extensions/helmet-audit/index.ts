import type { IncomingMessage, ServerResponse } from "node:http";
import helmet, { type HelmetOptions } from "../../index.js";

export type FindingStatus = "missing" | "mismatch";

export interface Finding {
  header: string;
  status: FindingStatus;
  expected: string;
  actual?: string;
}

export interface AuditResult {
  score: number;
  findings: Finding[];
}

function collectExpected(options?: HelmetOptions): Record<string, string> {
  const headers: Record<string, string> = {};

  const res = {
    setHeader(name: string, value: unknown) {
      headers[name.toLowerCase()] = Array.isArray(value)
        ? value.join(", ")
        : String(value);
    },
    removeHeader(name: string) {
      delete headers[name.toLowerCase()];
    },
  } as unknown as ServerResponse;

  const req = {} as IncomingMessage;

  helmet(options)(req, res, () => {});
  return headers;
}

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Audit a response's security headers against Helmet's defaults.
 *
 * The expected values are produced by running Helmet itself against a stub
 * response, so they cannot drift from the middleware that actually sets them.
 *
 * ```ts
 * const { score, findings } = audit(res.headers)
 * ```
 */
export function audit(
  headers: Record<string, string | string[] | undefined>,
  options?: HelmetOptions,
): AuditResult {
  const expected = collectExpected(options);

  const actual: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    actual[name.toLowerCase()] = Array.isArray(value)
      ? value.join(", ")
      : String(value);
  }

  const findings: Finding[] = [];
  let matched = 0;

  for (const [name, value] of Object.entries(expected)) {
    const got = actual[name];
    if (got === undefined) {
      findings.push({ header: name, status: "missing", expected: value });
    } else if (normalize(got) !== normalize(value)) {
      findings.push({ header: name, status: "mismatch", expected: value, actual: got });
    } else {
      matched += 1;
    }
  }

  // Helmet also removes this header; it must not be present.
  if (actual["x-powered-by"] !== undefined) {
    findings.push({
      header: "x-powered-by",
      status: "mismatch",
      expected: "(removed)",
      actual: actual["x-powered-by"],
    });
  }

  const total = Object.keys(expected).length;
  const score = total === 0 ? 100 : Math.round((matched / total) * 100);
  return { score, findings };
}

export default audit;
