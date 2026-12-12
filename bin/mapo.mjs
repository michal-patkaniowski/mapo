#!/usr/bin/env node
import { main } from "../lib/commands/index.mjs";

try {
  main(process.argv.slice(2));
} catch (e) {
  console.error(/** @type {Error} */ (e).message);
  process.exitCode = 1;
}
