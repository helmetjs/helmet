import type { IncomingMessage, ServerResponse } from "node:http";

const xContentTypeOptions =
  () =>
  (_req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    next();
  };

export default xContentTypeOptions;
