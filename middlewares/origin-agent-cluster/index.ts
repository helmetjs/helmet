import type { IncomingMessage, ServerResponse } from "node:http";

const originAgentCluster =
  () =>
  (_req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    res.setHeader("Origin-Agent-Cluster", "?1");
    next();
  };

export default originAgentCluster;
