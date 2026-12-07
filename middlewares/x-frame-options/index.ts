import type { IncomingMessage, ServerResponse } from "node:http";

export type XFrameOptionsOptions = {
  action?: "deny" | "sameorigin";
};

const getHeaderValueFromOptions = ({
  action = "sameorigin",
}: Readonly<XFrameOptionsOptions>): string => {
  const normalizedAction =
    typeof action === "string" ? action.toUpperCase() : action;

  switch (normalizedAction) {
    case "DENY":
      return "DENY";
    case "SAME-ORIGIN":
    case "SAMEORIGIN":
      return "SAMEORIGIN";
    default:
      throw new Error(
        `X-Frame-Options received an invalid action ${JSON.stringify(action)}`,
      );
  }
};

function xFrameOptions(options: Readonly<XFrameOptionsOptions> = {}) {
  const headerValue = getHeaderValueFromOptions(options);

  return function xFrameOptionsMiddleware(
    _req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ): void {
    res.setHeader("X-Frame-Options", headerValue);
    next();
  };
}

export default xFrameOptions;
