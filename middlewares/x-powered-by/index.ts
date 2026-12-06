import type { IncomingMessage, ServerResponse } from "node:http";

const xPoweredBy =
  () =>
  (_req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    res.removeHeader("X-Powered-By");
    next();
  };

export default xPoweredBy;
