import type { IncomingMessage, ServerResponse } from "node:http";

export type XPermittedCrossDomainPoliciesOptions = {
  permittedPolicies?: "none" | "master-only" | "by-content-type" | "all";
};

const ALLOWED_PERMITTED_POLICIES = new Set([
  "none",
  "master-only",
  "by-content-type",
  "all",
]);

function xPermittedCrossDomainPolicies({
  permittedPolicies = "none",
}: Readonly<XPermittedCrossDomainPoliciesOptions> = {}) {
  if (!ALLOWED_PERMITTED_POLICIES.has(permittedPolicies)) {
    throw new Error(
      `X-Permitted-Cross-Domain-Policies does not support ${JSON.stringify(
        permittedPolicies,
      )}`,
    );
  }

  return function xPermittedCrossDomainPoliciesMiddleware(
    _req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ): void {
    res.setHeader("X-Permitted-Cross-Domain-Policies", permittedPolicies);
    next();
  };
}

export default xPermittedCrossDomainPolicies;
