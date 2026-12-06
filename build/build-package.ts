import * as fsOriginal from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pipeline } from "node:stream";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import * as zlib from "node:zlib";

import rollupTypescript from "@rollup/plugin-typescript";
import zopfli from "node-zopfli";
import * as oxfmt from "oxfmt";
import { type RollupBuild, rollup } from "rollup";
import rollupDts from "rollup-plugin-dts";

import { npm } from "./helpers.js";

const fs = fsOriginal.promises;
const pipe = promisify(pipeline);

// This shaves a few bytes off the built files while still keeping them readable.
// When testing on 4f550aab7ccf00a6dfe686d57195268b3ef06b1a, it reduces the tarball size by about 100 bytes.
// This should help installation performance slightly.
const OXFMT_PREPACK_CRUSH_OPTIONS: oxfmt.FormatOptions = {
  arrowParens: "avoid",
  bracketSameLine: true,
  bracketSpacing: false,
  objectWrap: "collapse",
  printWidth: 320,
  proseWrap: "preserve",
  semi: false,
  sortPackageJson: false,
  trailingComma: "none",
  useTabs: true,
};
const EXTENSIONS_TO_PREPACK_CRUSH = new Set([
  ".cjs",
  ".cts",
  ".js",
  ".json",
  ".mjs",
  ".mts",
  ".ts",
]);

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const testFiles = path.join(rootDir, "test", "**");

/**
 * Build a Helmet package into a tarball ready to be published with `npm publish`.
 */
export const buildAndPack = async (
  middlewareToBuild?: string,
): Promise<string> => {
  let entry: string;
  let esm: boolean;
  let packageOverrides: Record<string, unknown>;
  let filesToCopy: readonly string[];

  if (middlewareToBuild) {
    const middlewareDir = path.join(rootDir, "middlewares", middlewareToBuild);
    entry = path.join(middlewareDir, "index.ts");
    esm = false;
    packageOverrides = await readJsonObject(
      path.join(middlewareDir, "package-overrides.json"),
    );
    filesToCopy = [
      path.join(rootDir, "LICENSE"),
      path.join(middlewareDir, "README.md"),
      path.join(middlewareDir, "CHANGELOG.md"),
    ];
  } else {
    entry = path.join(rootDir, "index.ts");
    esm = true;
    packageOverrides = {};
    filesToCopy = [
      path.join(rootDir, "LICENSE"),
      path.join(rootDir, "README.md"),
      path.join(rootDir, "CHANGELOG.md"),
      path.join(rootDir, "SECURITY.md"),
    ];
  }

  const distDir = await temporaryDirectory();

  await Promise.all([
    buildCjs({ entry, distDir }),
    ...(esm ? [buildMjs({ entry, distDir })] : []),
    buildTypes({ esm, entry, distDir }),
    buildPackageJson({ esm, packageOverrides, distDir }),
    copyStaticFiles({ filesToCopy, distDir }),
  ]);

  await prePackCrush(distDir);

  const npmPackedTarball = await pack(distDir);

  const crushedTarball = await postPackCrush(npmPackedTarball);

  return crushedTarball;
};

const temporaryDirectory = (): Promise<string> =>
  fs.mkdtemp(path.join(os.tmpdir(), "helmet"));

const buildCjs = async ({
  entry,
  distDir,
}: Readonly<{ entry: string; distDir: string }>) => {
  const outputPath = path.join(distDir, "index.cjs");

  console.log(`Building ${outputPath}...`);

  const bundle = await rollupForJs({ entry, distDir });

  await bundle.write({
    file: outputPath,
    exports: "named",
    format: "cjs",
    generatedCode: "es2015",
    outro: [
      "module.exports = exports.default;",
      // Some bundlers import with CommonJS but then pull `default` off.
      "module.exports.default = module.exports;",
    ].join("\n"),
  });

  await bundle.close();

  console.log(`Built ${outputPath}.`);
};

const buildMjs = async ({
  entry,
  distDir,
}: Readonly<{ entry: string; distDir: string }>) => {
  const outputPath = path.join(distDir, "index.mjs");

  console.log(`Building ${outputPath}...`);

  const bundle = await rollupForJs({ entry, distDir });

  await bundle.write({
    file: outputPath,
    format: "esm",
    generatedCode: "es2015",
  });

  await bundle.close();

  console.log(`Built ${outputPath}.`);
};

const rollupForJs = ({
  entry,
  distDir,
}: Readonly<{ entry: string; distDir: string }>): Promise<RollupBuild> => {
  return rollup({
    input: entry,
    plugins: [
      rollupTypescript({
        outDir: distDir,
        exclude: [testFiles],
      }),
    ],
  });
};

const buildTypes = async ({
  esm,
  entry,
  distDir,
}: Readonly<{ esm: boolean; entry: string; distDir: string }>) => {
  console.log("Building types...");

  const bundle = await rollup({
    input: entry,
    external: ["node:http"],
    plugins: [rollupDts()],
  });

  await Promise.all([
    (async () => {
      const cjsPath = path.join(distDir, "index.d.cts");
      await bundle.write({
        file: cjsPath,
        format: "commonjs",
      });
      console.log(`Built ${cjsPath}.`);
    })(),
    (async () => {
      if (!esm) {
        return;
      }
      const esmPath = path.join(distDir, "index.d.mts");
      await bundle.write({
        file: esmPath,
        format: "esm",
      });
      console.log(`Built ${esmPath}.`);
    })(),
  ]);

  await bundle.close();
};

const buildPackageJson = async ({
  esm,
  packageOverrides,
  distDir,
}: Readonly<{
  esm: boolean;
  packageOverrides: Readonly<Record<string, unknown>>;
  distDir: string;
}>) => {
  const outputPath = path.join(distDir, "package.json");

  console.log(`Building ${outputPath}...`);

  const devPackageJson = await readJsonObject(
    path.join(rootDir, "package.json"),
  );

  const packageJson = {
    name: "helmet",
    description: "help secure Express/Connect apps with various HTTP headers",
    version: devPackageJson.version,
    author: "Adam Baldwin <adam@npmjs.com> (https://evilpacket.net)",
    contributors: ["Evan Hahn <me@evanhahn.com> (https://evanhahn.com)"],
    homepage: "https://helmet.js.org/",
    bugs: {
      url: "https://github.com/helmetjs/helmet/issues",
      email: "me@evanhahn.com",
    },
    repository: {
      type: "git",
      url: "git://github.com/helmetjs/helmet.git",
    },
    funding: "https://github.com/sponsors/EvanHahn",
    license: "MIT",
    keywords: [
      "express",
      "security",
      "headers",
      "backend",
      "content-security-policy",
      "cross-origin-embedder-policy",
      "cross-origin-opener-policy",
      "cross-origin-resource-policy",
      "origin-agent-cluster",
      "referrer-policy",
      "strict-transport-security",
      "x-content-type-options",
      "x-dns-prefetch-control",
      "x-download-options",
      "x-frame-options",
      "x-permitted-cross-domain-policies",
      "x-powered-by",
      "x-xss-protection",
    ],
    engines: devPackageJson.engines,
    exports: {
      ...(esm ? { import: "./index.mjs" } : {}),
      require: "./index.cjs",
    },
    // All supported versions of Node handle `exports`, but some build tools
    // still use `main`, so we keep it around.
    main: "./index.cjs",

    // Support old TypeScript versions.
    types: "./index.d.cts",

    ...packageOverrides,
  };

  await fs.writeFile(outputPath, JSON.stringify(packageJson));

  console.log(`Built ${outputPath}.`);
};

const readJsonObject = async (
  path: fsOriginal.PathLike,
): Promise<Record<string, unknown>> => {
  const result: unknown = JSON.parse(await fs.readFile(path, "utf8"));
  if (typeof result !== "object" || result === null) {
    throw new Error("Got a non-object from JSON.parse()");
  }
  return result as Record<string, unknown>;
};

const copyStaticFiles = async ({
  filesToCopy,
  distDir,
}: Readonly<{ filesToCopy: readonly string[]; distDir: string }>) => {
  await Promise.all(
    filesToCopy.map(async (source) => {
      const basename = path.basename(source);
      const dest = path.join(distDir, basename);
      console.log(`Copying ${source} to ${dest}...`);
      await fs.copyFile(source, dest);
      console.log(`Copied ${source} to ${dest}.`);
    }),
  );
};

const prePackCrush = async (distDir: string): Promise<void> => {
  const files = (await fs.readdir(distDir))
    .map((file) => path.join(distDir, file))
    .filter((file) => EXTENSIONS_TO_PREPACK_CRUSH.has(path.extname(file)));

  await Promise.all(
    files.map(async (file) => {
      console.log(`Crushing ${file}...`);

      const oldContents = await fs.readFile(file, { encoding: "utf8" });

      const { code, errors } = await oxfmt.format(
        file,
        oldContents,
        OXFMT_PREPACK_CRUSH_OPTIONS,
      );
      const [error] = errors;
      if (error) {
        throw new Error(`Could not format ${file}: ${error.message}`);
      }

      await fs.writeFile(file, code, { encoding: "utf8" });

      console.log(`Crushed ${file}.`);
    }),
  );
};

const pack = async (distDir: string): Promise<string> => {
  await npm(["pack"], { cwd: distDir });

  const tempDirFiles = await fs.readdir(distDir);
  const tarballName = tempDirFiles.find((file) => file.endsWith(".tgz"));
  if (!tarballName) {
    throw new Error(
      "Couldn't find helmet tarball in temp directory. Build is not set up correctly",
    );
  }

  return path.join(distDir, tarballName);
};

const postPackCrush = async (originalTarGz: string): Promise<string> => {
  const originalSize = (await fs.stat(originalTarGz)).size;
  console.log(`Crushing ${originalTarGz} (size: ${originalSize})...`);

  const crushedTarGz = originalTarGz.replace(".tgz", ".crushed.tgz");
  const readOriginal = fsOriginal.createReadStream(originalTarGz);
  const gunzip = zlib.createGunzip();
  const gzip = zopfli.createGzip({ numiterations: 100 });
  const writeCrushed = fsOriginal.createWriteStream(crushedTarGz);

  await pipe(readOriginal, gunzip, gzip, writeCrushed);

  const crushedSize = (await fs.stat(crushedTarGz)).size;
  const savings = originalSize - crushedSize;

  if (savings < 0) {
    console.log("Original tarball was smaller");
    return originalTarGz;
  } else {
    const ratio = crushedSize / originalSize;
    console.log(
      `Crushed into ${crushedTarGz}. Size: ${crushedSize}. Savings: ${savings} bytes (result is ${Math.round(
        ratio * 100,
      )}% the size)`,
    );
    return crushedTarGz;
  }
};

const isMain =
  import.meta.url.startsWith("file:") &&
  process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  if (process.argv.length > 3) {
    throw new Error("Too many arguments");
  }

  const middlewareToBuild = process.argv[2];
  buildAndPack(middlewareToBuild)
    .then((finalTarballPath) => {
      console.log(finalTarballPath);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
