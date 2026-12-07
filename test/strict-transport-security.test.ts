import assert from "node:assert/strict";
import { describe, it } from "node:test";

import strictTransportSecurity from "../middlewares/strict-transport-security";
import { check } from "./helpers";

describe("Strict-Transport-Security middleware", () => {
  it('by default, sets max-age to 365 days and adds "includeSubDomains"', async () => {
    assert.equal(31536000, 365 * 24 * 60 * 60);

    const expectedHeaders = {
      "strict-transport-security": "max-age=31536000; includeSubDomains",
    };

    await check(strictTransportSecurity(), expectedHeaders);
    await check(strictTransportSecurity({}), expectedHeaders);
    await check(strictTransportSecurity(Object.create(null)), expectedHeaders);
    await check(
      strictTransportSecurity({ maxAge: undefined }),
      expectedHeaders,
    );
    await check(
      strictTransportSecurity({ includeSubDomains: undefined }),
      expectedHeaders,
    );
  });

  it("sets the max-age to a non-negative integer", async () => {
    await check(strictTransportSecurity({ maxAge: 1234 }), {
      "strict-transport-security": "max-age=1234; includeSubDomains",
    });
    await check(strictTransportSecurity({ maxAge: 0 }), {
      "strict-transport-security": "max-age=0; includeSubDomains",
    });
    await check(strictTransportSecurity({ maxAge: -0 }), {
      "strict-transport-security": "max-age=0; includeSubDomains",
    });
  });

  it("rounds non-integer max-ages down", async () => {
    await check(strictTransportSecurity({ maxAge: 123.4 }), {
      "strict-transport-security": "max-age=123; includeSubDomains",
    });
    await check(strictTransportSecurity({ maxAge: 123.5 }), {
      "strict-transport-security": "max-age=123; includeSubDomains",
    });
  });

  it("disables subdomains with the includeSubDomains option", async () => {
    await check(strictTransportSecurity({ includeSubDomains: false }), {
      "strict-transport-security": "max-age=31536000",
    });
  });

  it("can enable preloading", async () => {
    await check(strictTransportSecurity({ preload: true }), {
      "strict-transport-security":
        "max-age=31536000; includeSubDomains; preload",
    });
  });

  it("can explicitly disable preloading", async () => {
    await check(strictTransportSecurity({ preload: false }), {
      "strict-transport-security": "max-age=31536000; includeSubDomains",
    });
  });

  it("throws an error with invalid parameters", () => {
    assert.throws(() => strictTransportSecurity({ maxAge: -123 }));
    assert.throws(() => strictTransportSecurity({ maxAge: -0.1 }));
    assert.throws(() => strictTransportSecurity({ maxAge: Infinity }));
    assert.throws(() => strictTransportSecurity({ maxAge: -Infinity }));
    assert.throws(() => strictTransportSecurity({ maxAge: Number.NaN }));

    // @ts-expect-error
    assert.throws(() => strictTransportSecurity({ maxAge: "123" }));
    // @ts-expect-error
    assert.throws(() => strictTransportSecurity({ maxAge: BigInt(123) }));
    // @ts-expect-error
    assert.throws(() => strictTransportSecurity({ maxAge: true }));
    // @ts-expect-error
    assert.throws(() => strictTransportSecurity({ maxAge: false }));
    // @ts-expect-error
    assert.throws(() => strictTransportSecurity({ maxAge: {} }));
    // @ts-expect-error
    assert.throws(() => strictTransportSecurity({ maxAge: [] }));
    // @ts-expect-error
    assert.throws(() => strictTransportSecurity({ maxAge: null }));

    // @ts-expect-error
    assert.throws(() => strictTransportSecurity({ maxage: false }));
    // @ts-expect-error
    assert.throws(() => strictTransportSecurity({ maxage: 1234 }));

    // @ts-expect-error
    assert.throws(() => strictTransportSecurity({ includeSubdomains: false }));
  });

  it("throws an error for max-ages that stringify in exponential notation", async () => {
    await check(
      strictTransportSecurity({ maxAge: 999_999_999_999_999_900_000 }),
      {
        "strict-transport-security":
          "max-age=999999999999999900000; includeSubDomains",
      },
    );

    for (const maxAge of [1e21, Number.MAX_VALUE]) {
      assert.throws(() => strictTransportSecurity({ maxAge }), {
        message: "Strict-Transport-Security can't handle a max-age that large",
      });
    }
  });

  it("ignores `maxage` and `includeSubdomains` that are only inherited", async () => {
    const options = Object.create({
      maxage: 1234,
      includeSubdomains: false,
    });

    await check(strictTransportSecurity(options), {
      "strict-transport-security": "max-age=31536000; includeSubDomains",
    });

    options.maxAge = 123;
    options.includeSubDomains = false;
    await check(strictTransportSecurity(options), {
      "strict-transport-security": "max-age=123",
    });
  });
});
