import * as fs from "node:fs";
import * as path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { buildAndPack } from "../build/build-package.js";
import { npm } from "../build/helpers.js";

const projectSetupsFolder = fileURLToPath(
  new URL("./project-setups", import.meta.url),
);
const projectSetups = fs
  .readdirSync(projectSetupsFolder, { withFileTypes: true })
  .filter((dirent) => dirent.isDirectory())
  .map((dirent) => dirent.name);

const helmetTarball = await buildAndPack();

for (const projectSetupName of projectSetups) {
  test(`${projectSetupName} project setup`, { timeout: 60_000 }, async () => {
    const projectFolder = path.join(projectSetupsFolder, projectSetupName);
    const nodeModulesFolder = path.join(projectFolder, "node_modules");

    await fs.promises.rm(nodeModulesFolder, { recursive: true, force: true });

    await npm(["install", "--no-save", "--no-audit", helmetTarball], {
      cwd: projectFolder,
    });

    await npm(["run", "helmet:test"], { cwd: projectFolder });
  });
}
