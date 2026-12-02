import assert from "node:assert/strict";
import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, it } from "node:test";

import helmet from "../index.js";
import { audit } from "../extensions/helmet-audit/index.js";

function collect(headers: Record<string, unknown>, options?: Parameters<typeof helmet>[0]) {
  const res = {
    setHeader(name: string, value: unknown) {
      headers[name.toLowerCase()] = Array.isArray(value) ? value.join(", ") : String(value);
    },
    removeHeader(name: string) {
      delete headers[name.toLowerCase()];
    },
  } as unknown as ServerResponse;
  helmet(options)({} as IncomingMessage, res, () => {});
}

function secureHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  collect(headers);
  return headers;
}

describe("helmet audit", () => {
  it("scores a fully configured response 100", () => {
    const result = audit(secureHeaders());
    assert.equal(result.score, 100);
    assert.deepEqual(result.findings, []);
  });

  it("reports every header as missing for an empty response", () => {
    const result = audit({});
    assert.equal(result.score, 0);
    assert.ok(result.findings.length >= 10);
    assert.ok(result.findings.every((f) => f.status === "missing"));
  });

  it("reports a missing header", () => {
    const headers = secureHeaders();
    delete headers["x-content-type-options"];
    const result = audit(headers);
    assert.ok(result.score < 100);
    assert.ok(
      result.findings.some(
        (f) => f.header === "x-content-type-options" && f.status === "missing",
      ),
    );
  });

  it("reports a weakened header value as a mismatch", () => {
    const headers = secureHeaders();
    headers["strict-transport-security"] = "max-age=0";
    const result = audit(headers);
    const finding = result.findings.find((f) => f.header === "strict-transport-security");
    assert.equal(finding?.status, "mismatch");
    assert.match(finding?.expected ?? "", /max-age=31536000/);
  });

  it("flags a leaked x-powered-by header", () => {
    const headers = secureHeaders();
    headers["x-powered-by"] = "Express";
    const result = audit(headers);
    assert.ok(result.findings.some((f) => f.header === "x-powered-by"));
  });

  it("is case-insensitive about header names", () => {
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(secureHeaders())) {
      headers[name.toUpperCase()] = value;
    }
    const result = audit(headers);
    assert.equal(result.score, 100);
  });

  it("respects custom helmet options", () => {
    const headers: Record<string, string> = {};
    collect(headers, { strictTransportSecurity: false });
    const result = audit(headers, { strictTransportSecurity: false });
    assert.equal(result.score, 100);
    assert.ok(!result.findings.some((f) => f.header === "strict-transport-security"));
  });
});
