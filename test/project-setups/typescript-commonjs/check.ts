import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";

import helmet, { frameguard } from "helmet";
import supertest from "supertest";

const createApp = (
  middleware: (
    req: IncomingMessage,
    res: ServerResponse,
    next: (err?: Error) => void,
  ) => void,
) =>
  createServer((req, res) => {
    middleware(req, res, (err) => {
      if (err) {
        res.statusCode = 500;
        res.end();
      } else {
        res.end("Hello world");
      }
    });
  });

const testTopLevel = async () => {
  const app = createApp(helmet());
  await supertest(app)
    .get("/")
    .expect(200, "Hello world")
    .expect("x-download-options", "noopen");
};

const testImportedMiddleware = async () => {
  const app = createApp(frameguard());
  await supertest(app)
    .get("/")
    .expect(200, "Hello world")
    .expect("x-frame-options", "SAMEORIGIN");
};

const testAttachedMiddleware = async () => {
  const app = createApp(helmet.frameguard());
  await supertest(app)
    .get("/")
    .expect(200, "Hello world")
    .expect("x-frame-options", "SAMEORIGIN");
};

const main = async () => {
  await testTopLevel();
  await testImportedMiddleware();
  await testAttachedMiddleware();
};

// CommonJS doesn't support top-level await.
// oxlint-disable-next-line unicorn/prefer-top-level-await
main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
