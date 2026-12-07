const { createServer } = require("node:http");
const supertest = require("supertest");
const { default: helmet, frameguard } = require("helmet");

const createApp = (middleware) =>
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

const testMiddleware = async () => {
  const app = createApp(frameguard());
  await supertest(app)
    .get("/")
    .expect(200, "Hello world")
    .expect("x-frame-options", "SAMEORIGIN");
};

const main = async () => {
  await testTopLevel();
  await testMiddleware();
};

// CommonJS doesn't support top-level await.
// oxlint-disable-next-line unicorn/prefer-top-level-await
main().catch(
  /** @param {unknown} err */
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
