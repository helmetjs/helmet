import type { IncomingMessage, ServerResponse } from "node:http";

export type CrossOriginEmbedderPolicyOptions = {
  policy?: "require-corp" | "credentialless" | "unsafe-none";
};

const ALLOWED_POLICIES = new Set([
  "require-corp",
  "credentialless",
  "unsafe-none",
]);

function crossOriginEmbedderPolicy({
  policy = "require-corp",
}: Readonly<CrossOriginEmbedderPolicyOptions> = {}) {
  if (!ALLOWED_POLICIES.has(policy)) {
    throw new Error(
      `Cross-Origin-Embedder-Policy does not support the ${JSON.stringify(
        policy,
      )} policy`,
    );
  }

  return function crossOriginEmbedderPolicyMiddleware(
    _req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ): void {
    res.setHeader("Cross-Origin-Embedder-Policy", policy);
    next();
  };
}

export default crossOriginEmbedderPolicy;
