import type { IncomingMessage, ServerResponse } from "node:http";

export type CrossOriginResourcePolicyOptions = {
  policy?: "same-origin" | "same-site" | "cross-origin";
};

const ALLOWED_POLICIES = new Set(["same-origin", "same-site", "cross-origin"]);

const crossOriginResourcePolicy = ({
  policy = "same-origin",
}: Readonly<CrossOriginResourcePolicyOptions> = {}) => {
  if (!ALLOWED_POLICIES.has(policy)) {
    throw new Error(
      `Cross-Origin-Resource-Policy does not support the ${JSON.stringify(
        policy,
      )} policy`,
    );
  }

  return (
    _req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ): void => {
    res.setHeader("Cross-Origin-Resource-Policy", policy);
    next();
  };
};

export default crossOriginResourcePolicy;
