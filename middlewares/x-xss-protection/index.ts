import type { IncomingMessage, ServerResponse } from "node:http";

const xXssProtection =
  () =>
  (_req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    res.setHeader("X-XSS-Protection", "0");
    next();
  };

export default xXssProtection;
