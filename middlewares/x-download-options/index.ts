import type { IncomingMessage, ServerResponse } from "node:http";

const xDownloadOptions =
  () =>
  (_req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    res.setHeader("X-Download-Options", "noopen");
    next();
  };

export default xDownloadOptions;
