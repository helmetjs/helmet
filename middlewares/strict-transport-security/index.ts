import type { IncomingMessage, ServerResponse } from "node:http";

const DEFAULT_MAX_AGE = 365 * 24 * 60 * 60;

export type StrictTransportSecurityOptions = {
  maxAge?: number;
  includeSubDomains?: boolean;
  preload?: boolean;
};

const parseMaxAge = (value: number = DEFAULT_MAX_AGE): number => {
  if (value < 0 || !Number.isFinite(value)) {
    throw new Error(
      `Strict-Transport-Security: ${JSON.stringify(
        value,
      )} is not a valid value for maxAge. Please choose a positive integer.`,
    );
  }

  const result = Math.floor(value);

  const isMaxAgeTooBigToStringify = result >= 1e21;
  if (isMaxAgeTooBigToStringify) {
    throw new Error(
      "Strict-Transport-Security can't handle a max-age that large",
    );
  }

  return result;
};

const getHeaderValueFromOptions = (
  options: Readonly<StrictTransportSecurityOptions>,
): string => {
  if (Object.hasOwn(options, "maxage")) {
    throw new Error(
      "Strict-Transport-Security received an unsupported property, `maxage`. Did you mean to pass `maxAge`?",
    );
  }
  if (Object.hasOwn(options, "includeSubdomains")) {
    throw new Error(
      'Strict-Transport-Security middleware should use `includeSubDomains` instead of `includeSubdomains`. (The correct one has an uppercase "D".)',
    );
  }

  const directives: string[] = [`max-age=${parseMaxAge(options.maxAge)}`];

  if (options.includeSubDomains === undefined || options.includeSubDomains) {
    directives.push("includeSubDomains");
  }

  if (options.preload) {
    directives.push("preload");
  }

  return directives.join("; ");
};

function strictTransportSecurity(
  options: Readonly<StrictTransportSecurityOptions> = {},
) {
  const headerValue = getHeaderValueFromOptions(options);

  return function strictTransportSecurityMiddleware(
    _req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ): void {
    res.setHeader("Strict-Transport-Security", headerValue);
    next();
  };
}

export default strictTransportSecurity;
