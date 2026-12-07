export const dashify = (str: string): string =>
  str.replaceAll(
    /[A-Z]/gu,
    (capitalLetter) => "-" + capitalLetter.toLowerCase(),
  );

export const errify = (err: unknown): Error =>
  err instanceof Error ? err : new Error(String(err));

export const isString = (value: unknown): value is string =>
  typeof value === "string";

export const throwErrorIfExists = (err: null | Error): void => {
  if (err) throw err;
};
