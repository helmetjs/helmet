import type { IncomingMessage, ServerResponse } from "node:http";

export type XDnsPrefetchControlOptions = {
  allow?: boolean;
};

const xDnsPrefetchControl = (
  options: Readonly<XDnsPrefetchControlOptions> = {},
) => {
  const headerValue = options.allow ? "on" : "off";

  return (
    _req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ): void => {
    res.setHeader("X-DNS-Prefetch-Control", headerValue);
    next();
  };
};

export default xDnsPrefetchControl;
