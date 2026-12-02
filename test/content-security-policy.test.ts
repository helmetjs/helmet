import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { IncomingMessage, ServerResponse, createServer } from "node:http";
import { describe, it } from "node:test";
import { runInNewContext } from "node:vm";

import supertest from "supertest";

import contentSecurityPolicy, {
  dangerouslyDisableDefaultSrc,
  getDefaultDirectives,
} from "../middlewares/content-security-policy";
import { check } from "./helpers";

const shouldBeQuoted = [
  "none",
  "self",
  "strict-dynamic",
  "report-sample",
  "inline-speculation-rules",
  "unsafe-inline",
  "unsafe-eval",
  "unsafe-hashes",
  "wasm-unsafe-eval",
  "nonce-abc123",
  "sha256-abc123",
  "sha384-abc123",
  "sha512-abc123",
];

const getOwn = <T extends object, K extends keyof T>(
  obj: T,
  key: K,
): T[K] | undefined => (Object.hasOwn(obj, key) ? obj[key] : undefined);

const checkCsp = async ({
  middlewareArgs,
  expectedHeader = "content-security-policy",
  expectedDirectives,
}: Readonly<{
  middlewareArgs: Parameters<typeof contentSecurityPolicy>;
  expectedHeader?: string;
  expectedDirectives: Set<string>;
}>): Promise<void> => {
  const { header } = await check(contentSecurityPolicy(...middlewareArgs), {});
  const headerValue = getOwn(header, expectedHeader);
  assert(
    typeof headerValue === "string",
    `${expectedHeader} header should be set`,
  );
  const actualDirectives = new Set(headerValue.split(";"));
  assert.deepEqual(actualDirectives, expectedDirectives);
};

describe("Content-Security-Policy middleware", () => {
  it("sets a default policy when passed no directives", async () => {
    const expectedDirectives = new Set([
      "default-src 'self'",
      "base-uri 'self'",
      "font-src 'self' https: data:",
      "form-action 'self'",
      "frame-ancestors 'self'",
      "img-src 'self' data:",
      "object-src 'none'",
      "script-src 'self'",
      "script-src-attr 'none'",
      "style-src 'self' https: 'unsafe-inline'",
      "upgrade-insecure-requests",
    ]);
    await checkCsp({
      middlewareArgs: [],
      expectedDirectives,
    });
    await checkCsp({
      middlewareArgs: [{}],
      expectedDirectives,
    });
    await checkCsp({
      middlewareArgs: [Object.create(null)],
      expectedDirectives,
    });
    await checkCsp({
      middlewareArgs: [{ directives: undefined }],
      expectedDirectives,
    });
    await checkCsp({
      middlewareArgs: [{ useDefaults: true }],
      expectedDirectives,
    });
  });

  it("sets directives when named with snake-case", async () => {
    await checkCsp({
      middlewareArgs: [
        {
          useDefaults: false,
          directives: {
            "default-src": ["'self'"],
            "script-src": ["example.com"],
            "style-src": ["'none'"],
          },
        },
      ],
      expectedDirectives: new Set([
        "default-src 'self'",
        "script-src example.com",
        "style-src 'none'",
      ]),
    });
  });

  it("sets directives when named with camelCase", async () => {
    await checkCsp({
      middlewareArgs: [
        {
          useDefaults: false,
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["example.com"],
            styleSrc: ["'none'"],
          },
        },
      ],
      expectedDirectives: new Set([
        "default-src 'self'",
        "script-src example.com",
        "style-src 'none'",
      ]),
    });
  });

  it("accepts a mix of snake-case and camelCase directive names", async () => {
    await checkCsp({
      middlewareArgs: [
        {
          useDefaults: false,
          directives: {
            "default-src": ["'self'"],
            "script-src": ["example.com"],
            styleSrc: ["'none'"],
            objectSrc: ["'none'"],
          },
        },
      ],
      expectedDirectives: new Set([
        "default-src 'self'",
        "script-src example.com",
        "style-src 'none'",
        "object-src 'none'",
      ]),
    });
  });

  it("accepts an empty list of directive values", async () => {
    await checkCsp({
      middlewareArgs: [
        {
          useDefaults: false,
          directives: {
            "default-src": ["'self'"],
            sandbox: [],
          },
        },
      ],
      expectedDirectives: new Set(["default-src 'self'", "sandbox"]),
    });
  });

  it("accepts Sets for directive values", async () => {
    await checkCsp({
      middlewareArgs: [
        {
          useDefaults: false,
          directives: {
            "default-src": new Set(["'self'"]),
            sandbox: new Set(),
          },
        },
      ],
      expectedDirectives: new Set(["default-src 'self'", "sandbox"]),
    });
  });

  it("accepts Sets from another realm", async () => {
    const context = { sources: new Set<string>() };
    runInNewContext("sources = new Set([\"'self'\"])", context);

    await checkCsp({
      middlewareArgs: [
        { useDefaults: false, directives: { defaultSrc: context.sources } },
      ],
      expectedDirectives: new Set(["default-src 'self'"]),
    });
  });

  it("accepts strings as directive values", async () => {
    await checkCsp({
      middlewareArgs: [
        {
          useDefaults: false,
          directives: {
            "default-src": "'self'  example.com",
            scriptSrc: "'none'",
            sandbox: "",
          },
        },
      ],
      expectedDirectives: new Set([
        "default-src 'self'  example.com",
        "script-src 'none'",
        "sandbox",
      ]),
    });
  });

  it("treats null directive values as nothing, as if they weren't set", async () => {
    await checkCsp({
      middlewareArgs: [
        {
          useDefaults: false,
          directives: {
            "default-src": "'self'",
            scriptSrc: null,
          },
        },
      ],
      expectedDirectives: new Set(["default-src 'self'"]),
    });
  });

  it("ignores inherited directive properties", async () => {
    const directives = Object.create({ scriptSrc: ["ignored.example"] });
    directives.defaultSrc = ["'self'"];

    await checkCsp({
      middlewareArgs: [{ useDefaults: false, directives }],
      expectedDirectives: new Set(["default-src 'self'"]),
    });
  });

  it("allows functions in directive values to generate dynamic directives", async () => {
    const dynamicResult = randomUUID() + ".example";
    await checkCsp({
      middlewareArgs: [
        {
          useDefaults: false,
          directives: {
            "default-src": [
              "'self'",
              (req: IncomingMessage, res: ServerResponse) => {
                assert(
                  req instanceof IncomingMessage,
                  "req should be a request",
                );
                assert(
                  res instanceof ServerResponse,
                  "res should be a response",
                );
                return dynamicResult;
              },
              "bar.example.com",
            ],
          },
        },
      ],
      expectedDirectives: new Set([
        `default-src 'self' ${dynamicResult} bar.example.com`,
      ]),
    });
  });

  it("errors if a dynamic function throws and does not continue", async () => {
    const errToThrow = new Error("test error");
    let wasSecondFunctionCalled = false;

    const middleware = contentSecurityPolicy({
      useDefaults: false,
      directives: {
        defaultSrc: [
          "'self'",
          () => {
            throw errToThrow;
          },
          () => {
            wasSecondFunctionCalled = true;
            return "ignored.example";
          },
        ],
      },
    });
    const app = createServer((req, res) => {
      middleware(req, res, (err) => {
        res.end(String(err === errToThrow));
      });
    });

    const response = await supertest(app).get("/").expect(200, "true");
    assert(!("content-security-policy" in response.header));
    assert(!wasSecondFunctionCalled);
  });

  it("can override the default options", async () => {
    const expectedDirectives = new Set([
      "default-src 'self' example.com",
      "font-src 'self' https: data:",
      "form-action 'self'",
      "frame-ancestors 'self'",
      "img-src 'self' data:",
      "object-src 'none'",
      "script-src example.com",
      "script-src-attr 'none'",
      "style-src 'self' https: 'unsafe-inline'",
      "upgrade-insecure-requests",
    ]);

    await checkCsp({
      middlewareArgs: [
        {
          useDefaults: true,
          directives: {
            "default-src": ["'self'", "example.com"],
            "base-uri": null,
            scriptSrc: ["example.com"],
          },
        },
      ],
      expectedDirectives,
    });

    await checkCsp({
      middlewareArgs: [
        {
          directives: {
            "default-src": ["'self'", "example.com"],
            "base-uri": null,
            scriptSrc: ["example.com"],
          },
        },
      ],
      expectedDirectives,
    });
  });

  it('can set the "report only" version of the header instead', async () => {
    await check(
      contentSecurityPolicy({
        useDefaults: false,
        directives: {
          "default-src": "'self'",
        },
        reportOnly: true,
      }),
      {
        "content-security-policy": null,
        "content-security-policy-report-only": "default-src 'self'",
      },
    );
  });

  it("sets normal header when reportOnly is false", async () => {
    await check(
      contentSecurityPolicy({
        useDefaults: false,
        directives: {
          "default-src": "'self'",
        },
        reportOnly: false,
      }),
      {
        "content-security-policy": "default-src 'self'",
        "content-security-policy-report-only": null,
      },
    );
  });

  it("throws if any directive names are invalid", () => {
    const invalidNames = [
      "",
      ";",
      "\u00E1",
      "default src",
      " default-src",
      "default-src ",
      "default;src",
      "default,src",
      "default!src",
      "default_src",
      "def\u00E1ult-src",
      "default_src",
      "DefaultSrc",
      "Default-Src",
      "-default-src",
      "default-src-",
      "_default_src",
      "__proto__",
    ];
    for (const name of invalidNames) {
      assert.throws(
        () => {
          contentSecurityPolicy({
            useDefaults: true,
            directives: {
              [name]: ["value"],
            },
          });
        },
        {
          message:
            /^Content-Security-Policy received an invalid directive name "/u,
        },
      );
    }
  });

  it("throws if duplicate directive names are found", () => {
    assert.throws(
      () => {
        contentSecurityPolicy({
          useDefaults: false,
          directives: {
            defaultSrc: ["foo"],
            "default-src": ["foo"],
          },
        });
      },
      {
        message:
          /^Content-Security-Policy received a duplicate directive "default-src"$/u,
      },
    );

    assert.throws(
      () => {
        contentSecurityPolicy({
          useDefaults: false,
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["foo"],
            "script-src": ["foo"],
          },
        });
      },
      {
        message:
          /^Content-Security-Policy received a duplicate directive "script-src"$/u,
      },
    );
  });

  it("throws if any directive values are invalid", () => {
    const invalidValues = [";", ",", "hello;world", "hello,world"];
    for (const invalidValue of invalidValues) {
      assert.throws(
        () => {
          contentSecurityPolicy({
            useDefaults: false,
            directives: {
              "default-src": "'self'",
              "something-else": [invalidValue],
            },
          });
        },
        {
          message:
            /^Content-Security-Policy received an invalid directive value for "something-else"$/u,
        },
      );
    }

    const customIterable = {
      [Symbol.iterator]: () => ({
        next: () => ({ done: true, value: undefined }),
      }),
    };
    assert.throws(
      () => {
        contentSecurityPolicy({
          useDefaults: false,
          directives: {
            "default-src": "'self'",
            // @ts-expect-error
            "something-else": customIterable,
          },
        });
      },
      {
        message:
          /^Content-Security-Policy received an invalid directive value for "something-else"$/u,
      },
    );

    assert.throws(
      () => {
        contentSecurityPolicy({
          useDefaults: false,
          directives: {
            "default-src": "foo;bar",
          },
        });
      },
      {
        message:
          /^Content-Security-Policy received an invalid directive value for "default-src"$/u,
      },
    );

    for (const invalidDirectiveEntry of shouldBeQuoted) {
      assert.throws(
        () => {
          contentSecurityPolicy({
            useDefaults: false,
            directives: {
              "default-src": "'self'",
              "something-else": [invalidDirectiveEntry],
            },
          });
        },
        {
          message: `Content-Security-Policy received an invalid directive value for "something-else". "${invalidDirectiveEntry}" should be quoted`,
        },
      );
    }
  });

  it("throws if directive values are falsy but not null", () => {
    for (const invalidValue of [undefined, false, 0]) {
      assert.throws(
        () => {
          contentSecurityPolicy({
            directives: {
              // @ts-expect-error
              defaultSrc: invalidValue,
            },
          });
        },
        {
          message:
            /^Content-Security-Policy received an invalid directive value for "default-src"$/u,
        },
      );
    }
  });

  it("errors if any directive values are invalid when a function returns", async () => {
    const badDirectiveValueEntries = [
      "bad;value",
      "bad,value",
      ...shouldBeQuoted,
    ];

    await Promise.all(
      badDirectiveValueEntries.map(async (directiveValueEntry) => {
        const middleware = contentSecurityPolicy({
          useDefaults: false,
          directives: {
            defaultSrc: ["'self'", () => directiveValueEntry],
          },
        });
        const app = createServer((req, res) => {
          middleware(req, res, (err) => {
            const isOk = err?.message.startsWith(
              'Content-Security-Policy received an invalid directive value for "default-src"',
            );
            res.end(JSON.stringify(isOk));
          });
        });

        const response = await supertest(app).get("/").expect(200, "true");
        assert(!("content-security-policy" in response.header));
      }),
    );
  });

  it("throws if default-src is missing", () => {
    assert.throws(
      () => {
        contentSecurityPolicy({
          useDefaults: false,
          directives: {},
        });
      },
      {
        message:
          /^Content-Security-Policy has no directives. Either set some or disable the header$/u,
      },
    );
    assert.throws(
      () => {
        // @ts-expect-error
        contentSecurityPolicy({ useDefaults: false });
      },
      {
        message:
          /^Content-Security-Policy has no directives. Either set some or disable the header$/u,
      },
    );
    assert.throws(
      () => {
        contentSecurityPolicy({
          useDefaults: false,
          directives: {
            scriptSrc: ["example.com"],
          },
        });
      },
      {
        message:
          /^Content-Security-Policy needs a default-src but none was provided. If you really want to disable it, set it to `contentSecurityPolicy.dangerouslyDisableDefaultSrc`.$/u,
      },
    );
    assert.throws(
      () => {
        contentSecurityPolicy({
          directives: { defaultSrc: null },
        });
      },
      {
        message:
          /^Content-Security-Policy needs a default-src but it was set to `null`. If you really want to disable it, set it to `contentSecurityPolicy.dangerouslyDisableDefaultSrc`.$/u,
      },
    );

    // These should not throw.
    contentSecurityPolicy({
      useDefaults: false,
      directives: {
        defaultSrc: ["foo"],
      },
    });
    contentSecurityPolicy({
      useDefaults: false,
      directives: {
        "default-src": ["foo"],
      },
    });
    contentSecurityPolicy({
      useDefaults: false,
      directives: {
        defaultSrc: [],
      },
    });
    contentSecurityPolicy({
      useDefaults: false,
      directives: {
        defaultSrc: "",
      },
    });
  });

  it("allows default-src to be explicitly disabled", async () => {
    await checkCsp({
      middlewareArgs: [
        {
          useDefaults: false,
          directives: {
            defaultSrc: dangerouslyDisableDefaultSrc,
            scriptSrc: ["example.com"],
          },
        },
      ],
      expectedDirectives: new Set(["script-src example.com"]),
    });

    await checkCsp({
      middlewareArgs: [
        {
          useDefaults: false,
          directives: {
            "default-src": dangerouslyDisableDefaultSrc,
            "script-src": ["example.com"],
          },
        },
      ],
      expectedDirectives: new Set(["script-src example.com"]),
    });

    await checkCsp({
      middlewareArgs: [
        {
          useDefaults: true,
          directives: {
            "default-src": dangerouslyDisableDefaultSrc,
          },
        },
      ],
      expectedDirectives: new Set([
        "base-uri 'self'",
        "font-src 'self' https: data:",
        "form-action 'self'",
        "frame-ancestors 'self'",
        "img-src 'self' data:",
        "object-src 'none'",
        "script-src 'self'",
        "script-src-attr 'none'",
        "style-src 'self' https: 'unsafe-inline'",
        "upgrade-insecure-requests",
      ]),
    });
  });

  it("throws an error if default-src is disabled and there are no other directives", () => {
    assert.throws(
      () => {
        contentSecurityPolicy({
          useDefaults: false,
          directives: {
            defaultSrc: dangerouslyDisableDefaultSrc,
          },
        });
      },
      {
        message:
          /^Content-Security-Policy has no directives. Either set some or disable the header$/u,
      },
    );

    assert.throws(
      () => {
        contentSecurityPolicy({
          useDefaults: false,
          directives: {
            "default-src": dangerouslyDisableDefaultSrc,
          },
        });
      },
      {
        message:
          /^Content-Security-Policy has no directives. Either set some or disable the header$/u,
      },
    );
  });

  it("throws an error if directives other than default-src are `dangerouslyDisableDefaultSrc`", () => {
    assert.throws(
      () => {
        contentSecurityPolicy({
          directives: {
            "default-src": "'self'",
            "script-src": dangerouslyDisableDefaultSrc,
          },
        });
      },
      {
        message:
          /^Content-Security-Policy: tried to disable "script-src" as if it were default-src; simply omit the key$/u,
      },
    );
  });
});

describe("getDefaultDirectives", () => {
  it("returns the middleware's default directives", () => {
    assert.deepEqual(getDefaultDirectives(), {
      "base-uri": ["'self'"],
      "default-src": ["'self'"],
      "font-src": ["'self'", "https:", "data:"],
      "form-action": ["'self'"],
      "frame-ancestors": ["'self'"],
      "img-src": ["'self'", "data:"],
      "object-src": ["'none'"],
      "script-src": ["'self'"],
      "script-src-attr": ["'none'"],
      "style-src": ["'self'", "https:", "'unsafe-inline'"],
      "upgrade-insecure-requests": [],
    });
  });

  it("attaches itself to the top-level function", () => {
    assert.equal(
      getDefaultDirectives,
      contentSecurityPolicy.getDefaultDirectives,
    );
  });

  it("attaches dangerouslyDisableDefaultSrc to the top-level function", () => {
    assert.equal(
      dangerouslyDisableDefaultSrc,
      contentSecurityPolicy.dangerouslyDisableDefaultSrc,
    );
  });

  it("returns a new copy each time", () => {
    const one = getDefaultDirectives();
    one["worker-src"] = ["ignored.example"];
    assert(Array.isArray(one["img-src"]));
    one["img-src"].push("ignored.example");

    const two = getDefaultDirectives();
    assert(!("worker-src" in two));
    assert(
      two["img-src"] && !Array.from(two["img-src"]).includes("ignored.example"),
    );
  });
});
