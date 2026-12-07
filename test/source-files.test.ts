import * as childProcess from "node:child_process";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";

const EXTNAMES_THAT_DONT_HAVE_TO_BE_ASCII: ReadonlySet<string> = new Set([
  ".md",
]);
const NEWLINE = "\n".charCodeAt(0);
const SPACE = " ".charCodeAt(0);
const TILDE = "~".charCodeAt(0);

const exec = promisify(childProcess.exec);

const root = path.resolve(import.meta.dirname, "..");

const getSourceFilePaths = async (): Promise<Array<string>> =>
  (await exec("git ls-files", { cwd: root })).stdout
    .split(/\r?\n/gu)
    .filter(
      (file) => !EXTNAMES_THAT_DONT_HAVE_TO_BE_ASCII.has(path.extname(file)),
    )
    .filter(Boolean)
    .map((line) => path.resolve(root, line));

const getSourceFiles = async (): Promise<
  Iterable<{ sourcePath: string; contents: Uint8Array }>
> => {
  const paths = await getSourceFilePaths();
  return Promise.all(
    paths.map(async (sourcePath) => ({
      sourcePath,
      contents: await fs.readFile(sourcePath),
    })),
  );
};

const isNormalAsciiByte = (byte: number): boolean =>
  byte === NEWLINE || (byte >= SPACE && byte <= TILDE);

describe("source files", () => {
  it('only has "normal" ASCII characters in the source files', async () => {
    const sourceFiles = await getSourceFiles();
    for (const { sourcePath, contents } of sourceFiles) {
      const abnormalByteIndex = contents.findIndex(
        (byte) => !isNormalAsciiByte(byte),
      );
      if (abnormalByteIndex !== -1) {
        throw new Error(
          `${sourcePath} must only contain "normal" ASCII characters but contained abnormal byte at ${abnormalByteIndex}`,
        );
      }
    }
  });
});
