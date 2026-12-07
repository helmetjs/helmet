import type { IncomingMessage, ServerResponse } from "node:http";

export type CrossOriginOpenerPolicyOptions = {
  policy?:
    | "same-origin"
    | "same-origin-allow-popups"
    | "noopener-allow-popups"
    | "unsafe-none";
};

const ALLOWED_POLICIES = new Set([
  "same-origin",
  "same-origin-allow-popups",
  "noopener-allow-popups",
  "unsafe-none",
]);

function crossOriginOpenerPolicy({
  policy = "same-origin",
}: Readonly<CrossOriginOpenerPolicyOptions> = {}) {
  if (!ALLOWED_POLICIES.has(policy)) {
    throw new Error(
      `Cross-Origin-Opener-Policy does not support the ${JSON.stringify(
        policy,
      )} policy`,
    );
  }

  return function crossOriginOpenerPolicyMiddleware(
    _req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ): void {
    res.setHeader("Cross-Origin-Opener-Policy", policy);
    next();
  };
}

export default crossOriginOpenerPolicy;
