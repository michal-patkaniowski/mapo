#!/usr/bin/env node
import { main } from "../lib/commands/index.mjs";

try {
  main(process.argv.slice(2));
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
