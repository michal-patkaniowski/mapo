export const HELP = `mapo - interactive feature map for spec-driven development

Usage: mapo <command> [feature-id] [options]

Commands
  init [id]       set up the data folder (config.json with an ignore list found from the repository, .gitignore),
                  and with an id a starter feature.json
  validate [id]   check feature.json (structure, ids, edge endpoints, vocabulary)
  refresh  [id]   read git + spec files, write derived.json (commits, planned-vs-actual, resolved refs)
  pin      [id]   record the current hash of every spec reference (later edits show as "stale")
  build    [id]   write a self-contained HTML viewer  (default: <dir>/dist/<id>.html)
  all      [id]   validate + refresh + build
  list            list features in the data folder

Options
  --dir <path>    data folder (env MAPO_DIR, default .mapo)
  --repo <path>   git repository the feature describes (env MAPO_REPO)
  --out <file>    output file for build
  --strict        treat validation warnings as errors
  --private       init: keep the whole data folder out of git (.git/info/exclude) and touch no file of the repository
  --dry-run       init: say what would be done, write nothing
`;


/**
 * @param {string[]} argv
 * @returns {{ flags: import("../../types/index.js").Flags, pos: string[] }}
 */
export function parseArgs(argv) {
  /** @type {import("../../types/index.js").Flags} */
  const flags = {};
  /** @type {string[]} */
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      if (key === "strict" || key === "help" || key === "private" || key === "dry-run") flags[key] = true;
      else flags[key] = argv[++i];
    } else pos.push(a);
  }
  return { flags, pos };
}
