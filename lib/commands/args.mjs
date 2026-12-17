export const HELP = `mapo - interactive feature map for spec-driven development

Usage: mapo <command> [feature-id] [options]

Commands
  init [id]       set up the data folder (config.json with an ignore list found from the repository, .gitignore),
                  and with an id a starter feature.json
  validate [id]   check feature.json (structure, ids, edge endpoints, vocabulary)
  refresh  [id]   read git + spec files, write derived.json (commits, planned-vs-actual, resolved refs)
  pin      [id]   record the current hash of every spec reference (later edits show as "stale")
  build    [id]   write a self-contained HTML viewer  (default: <dir>/dist/<id>.html)
  image    [id]   write the map as a picture, PNG or SVG (default: <dir>/dist/<id>.png), or every picture the map lists in "exports";
                  made by the page itself in a headless Chrome or Edge (MAPO_BROWSER, or --browser, picks it)
  open     [id]   build the page and open it in the browser (the built page is not committed in a maps repository, so this is how a checkout is read)
  sync     [id]   share your own thread file through git: commit it, pull what the others pushed, push; refuses when anything else is changed
  serve    [id]   the page from a process on this machine (127.0.0.1 only, behind a secret in its address): your messages are saved to your own
                  thread file as you write them, and the page reads the thread files again when they change; Ctrl+C stops it
  agents   install  copy the agent definitions Mapo ships (mapo-quick, mapo-answer, mapo-change) to your own Claude Code agents folder, never over a file there
  all      [id]   validate + refresh + build + the pictures the map lists
  list            list features in the data folder

Options
  --dir <path>    data folder (env MAPO_DIR, default .mapo)
  --repo <path>   git repository the feature describes (env MAPO_REPO)
  --out <file>    output file for build and image
  --format <f>    image: png or svg (default: the file's extension, else png)
  --scale <n>     image: 1, 2 or 3 (default 2)
  --theme <t>     image: light (default) or dark
  --transparent   image: no background
  --no-footer     image: leave out the line under the chart
  --no-legend     image: leave out the legend (edges, colours, marks) under the chart
  --edges <list>  image: only these kinds of edge, as a reader switches the others off (e.g. data_flow,control_flow)
  --select <id>   image: with this component selected
  --flow <id>     image: with this flow's steps numbered
  --check         image: say which listed pictures are missing or older than the map, and make none
  --browser <p>   image, open: the browser to use (a path, or chrome, edge, chromium)
  --port <n>      serve: the port (default: a free one)
  --claude <p>    serve: the Claude Code command (else MAPO_CLAUDE, else claude on the PATH); never read from config.json
  --model <m>     serve: the model of every level (else MAPO_CLAUDE_MODEL, or _QUICK / _ANSWER / _CHANGE; else the agent's or the command's own)
  --to <folder>   agents install: where to copy the definitions
  --no-open       open, serve: build the page and say where it is, open nothing
  --author <n>    sync: the name your threads are written under (default: config.json threads.author, MAPO_AUTHOR, git user.name)
  --trace         print every git call with its time and size, and the slowest at the end (env MAPO_TRACE=1), to see where a slow run goes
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
      if (key === "strict" || key === "trace" || key === "help" || key === "private" || key === "dry-run" || key === "transparent" || key === "check" || key === "no-footer" || key === "no-legend" || key === "no-open") flags[key] = true;
      else flags[key] = argv[++i];
    } else pos.push(a);
  }
  return { flags, pos };
}
