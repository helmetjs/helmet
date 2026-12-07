import type { IncomingMessage, ServerResponse } from "node:http";

const DAY = 24 * 60 * 60;
const DEFAULT_MAX_AGE = 365 * DAY;
const MAX_MAX_AGE = 36500 * DAY;

export type StrictTransportSecurityOptions = {
  maxAge?: number;
  includeSubDomains?: boolean;
  preload?: boolean;
};

const parseMaxAge = (value: number = DEFAULT_MAX_AGE): number => {
  if (value < 0 || value > MAX_MAX_AGE || !Number.isFinite(value)) {
    throw new Error(
      `Strict-Transport-Security: ${JSON.stringify(
        value,
      )} is not a valid value for maxAge. Choose a positive integer shorter than 36,500 days, in seconds.`,
    );
  }
  return Math.floor(value);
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

const strictTransportSecurity = (
  options: Readonly<StrictTransportSecurityOptions> = {},
) => {
  const headerValue = getHeaderValueFromOptions(options);

  return (
    _req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ): void => {
    res.setHeader("Strict-Transport-Security", headerValue);
    next();
  };
};

export default strictTransportSecurity;
