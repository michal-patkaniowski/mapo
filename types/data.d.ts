// The data Mapo works with, as types. The file formats themselves are defined by schema/*.json; test/types.test.mjs checks that the
// properties named here exist in the schema, so the two cannot drift apart. Used by the JSDoc of core/, lib/adapters and lib/services
// (`npm run typecheck`). Nothing here refers to Node, so the page can use it too (types/viewer.d.ts).

// ── configuration and where things are ───────────────────────────────────────
export interface LinkTemplates { blob?: string | null; commit?: string | null }

/** `links.tickets` of config.json: the address of each system; GitHub and GitLab are found from `origin` when not given, `false` turns the links off. */
export interface TicketsConfig { jira?: string | { url: string; keys?: string[] }; github?: string; gitlab?: string }

/** config.json of the data folder. */
export interface Config {
  repo?: string;
  ignore?: string[];
  historyLimit?: number;
  maxDiffLinesPerFile?: number;
  maxCommitDiffLines?: number;
  maxHistoryDiffLines?: number;
  maxSourceLines?: number;
  /** Where a source line and a commit are on the hosting service (from `origin` by default), and where the tickets and pull requests quoted in text point (core/tickets.cjs). */
  links?: LinkTemplates & { tickets?: false | TicketsConfig };
  theme?: ThemeInput;
  /** How the folder's maps are laid out (core/lane-order.cjs); a map's own `layout` wins key by key. */
  layout?: Partial<Layout>;
  /** The browser `mapo image` uses: a path, or chrome, edge or chromium (MAPO_BROWSER and --browser win). */
  browser?: string;
  /** Conversations on a map: `author` names the reader when MAPO_AUTHOR does not (else the git user of the data folder); `embed: false` keeps the thread files out of the built page. */
  threads?: { author?: string; embed?: boolean; limits?: Record<string, { usd?: number; minutes?: number }> };
}

/** A picture a map keeps (`exports` in feature.json): the options of core/image.cjs and where it goes. */
export interface ExportSpec {
  file: string; format?: "png" | "svg"; scale?: 1 | 2 | 3; theme?: "light" | "dark";
  transparent?: boolean; footer?: boolean; legend?: boolean; select?: string; flow?: string; edges?: string[];
}

/** Where the data folder and the repository are, and the config (see resolveEnv). */
export interface Env {
  cwd: string;
  dir: string;
  repo: string;
  config: Config;
  featuresDir: string;
}

export interface FeaturePaths { dir: string; feature: string; derived: string; threads: string }

// ── feature.json: what is authored ───────────────────────────────────────────
export interface Ref { doc: string; heading?: string; quote?: string; lines?: [number, number]; hash?: string; label?: string }

export type Planned = "new" | "modified" | "untouched" | "unplanned";

export interface Component {
  id: string;
  name: string;
  kind?: string;
  group?: string;
  path?: string;
  symbol?: string;
  region?: [number, number];
  anchor?: string;
  planned?: Planned | string;
  deferred?: boolean;
  role?: string;
  note?: string;
  /** What the author advises about the shape: this tile should be merged with others, split, moved to another lane, or kept as it is (core/structure.cjs). */
  restructure?: Restructure;
  refs?: Ref[];
}
/** The authored advice on a component's shape. */
export interface Restructure { action: "merge" | "split" | "move" | "keep" | string; with?: string[]; to?: string; why?: string }
/** One piece of advice on a component, authored or derived from the edges (core/structure.cjs). */
export interface Advice { action: string; with: string[]; to?: string; why: string; source: "authored" | "derived" }
/** How many tiles each lane has, and how much advice there is of each action. */
export interface StructureSummary { laneMax: number; lanes: { id: string; label: string; tiles: number; crowded: boolean }[]; advice: Record<string, number> }
export interface Edge { from: string; to: string; type: string; note?: string; source?: string }
export interface Requirement { id: string; text: string; refs?: Ref[]; satisfiedBy?: string[]; verifiedBy?: string[] }
export interface Question { id: string; text: string; status?: string; owner?: string; affects?: string[]; resolvedBy?: string; refs?: Ref[] }
export interface Risk { id: string; text: string; status?: string; severity?: string; mitigation?: string; affects?: string[]; mitigatedBy?: string[]; refs?: Ref[] }
export interface Decision { id: string; text: string; rationale?: string; date?: string; resolves?: string[]; refs?: Ref[] }
export interface FlowStep { id: string; component: string; label?: string; data?: string; refs?: Ref[] }
export interface Flow { id: string; title: string; summary?: string; steps: FlowStep[] }
export interface Group { id: string; label: string }
/** What decides where the boxes are, as opposed to how they look (a theme). */
export interface Layout { orderByFlow: boolean; direction: "horizontal" | "vertical" }
export interface CommitRule { range?: string; match?: string; exclude?: string[]; limit?: number }
export interface CommitItem { sha: string; note?: string }
export interface CommitsSpec { head?: string; rule?: CommitRule; items?: CommitItem[] }

export interface Feature {
  schemaVersion?: string;
  id: string;
  title: string;
  summary?: string;
  status?: string;
  spec?: { tool?: string; root?: string };
  commits?: CommitsSpec;
  groups?: Group[];
  components?: Component[];
  edges?: Edge[];
  requirements?: Requirement[];
  questions?: Question[];
  risks?: Risk[];
  decisions?: Decision[];
  flows?: Flow[];
  theme?: ThemeInput;
  layout?: Partial<Layout>;
  /** The pictures this map keeps (core/image.cjs): `mapo image` and `mapo all` make them again. */
  exports?: ExportSpec[];
}

export interface Vocabulary {
  dimensions: { id: string; label?: string; color?: string }[];
  edgeTypes: { id: string; dimension?: string; label?: string; description?: string; orders?: "down" | "up" }[];
  nodeTypes?: { id: string }[];
  componentKinds: { id: string; glyph?: string }[];
  [key: string]: unknown;
}

// ── what git says ────────────────────────────────────────────────────────────
export interface CommitFile { status: string; path: string; add: number; del: number }
export interface CommitHeader { sha: string; short: string; date: string; author: string; subject: string }
export interface CommitInfo extends CommitHeader { files: CommitFile[] }
export interface FilePatch { path: string; add: number; del: number; diff: string }
export interface HistoryEntry extends CommitHeader { diff?: string }
export interface BlameLine { sha: string; line: number }
export interface Region { start: number; end: number }

// ── derived.json: what is read from git ──────────────────────────────────────
export interface EmbeddedFile { path: string; status: string; add: number; del: number; diff?: string; omitted?: number; ignored?: boolean }
export interface FeatureCommit extends CommitInfo { note?: string; body: string; pushed: boolean | null; patch: EmbeddedFile[] }
export interface ShaInfo { sha: string; short: string; subject: string; date: string; author: string; inFeature: boolean; pushed: boolean | null }
export interface DerivedSource {
  start: number; end: number; shown: number; total: number; truncated: boolean;
  lines: string[]; blame: number[]; shas: ShaInfo[];
}
export interface DerivedHistory extends ShaInfo { diff: string; diffOmitted: number }
export interface DerivedComponent {
  actual: string;
  exists?: boolean;
  region?: Region | null;
  symbolFound?: boolean | null;
  lines?: number;
  history?: DerivedHistory[];
  historyTotal?: number;
  featureCommits?: string[];
  source?: DerivedSource;
  add?: number;
  del?: number;
}
export interface UnmappedFile { path: string; status: string; commits: string[]; add: number; del: number }
export interface RefResolution {
  doc: string; external: boolean; file: string; label: string;
  status: "ok" | "fallback" | "broken"; reason?: string; how?: string | null;
  line?: number; endLine?: number; excerpt?: string; truncated?: boolean; hash?: string; stale?: boolean;
}
export interface Derived {
  schemaVersion: string;
  generatedAt: string;
  repo: { head: string; headShort: string; remote: string | null; hasRemoteRefs: boolean; name: string; links: LinkTemplates };
  commits: FeatureCommit[];
  components: Record<string, DerivedComponent>;
  unmapped: UnmappedFile[];
  refs: Record<string, RefResolution>;
  warnings: string[];
}

// ── the model the page is built from ─────────────────────────────────────────
export interface ModelComponent extends Component { derived: DerivedComponent; drift: string; structure?: Advice[] }
/** What the model counts for the page (buildModel). */
export interface ModelCounts {
  components: number; byActual: Record<string, number>; byDrift: Record<string, number>;
  questionsOpen: number; questionsTotal: number; risksOpen: number; risksTotal: number; unmapped: number; commits: number;
}
export type ModelEdge = Edge & { dimension?: string; color?: string; known: boolean };
export interface Model {
  feature: Feature; // without its components and edges, which are the model's own
  vocabulary: Vocabulary;
  components: ModelComponent[];
  edges: ModelEdge[];
  requirements: Requirement[];
  questions: Question[];
  risks: Risk[];
  decisions: Decision[];
  flows: Flow[];
  groups: Group[];
  structure: StructureSummary;
  layout: Layout;
  derived: Partial<Pick<Derived, "commits" | "unmapped" | "refs" | "warnings" | "repo" | "generatedAt">>;
  counts: ModelCounts;
  /** Where the map's data is, for the notes a reader copies to an assistant: the file (from where mapo ran) and the `--dir` flag the commands need ("" for the default folder). */
  source?: { id: string; featureFile: string; dirFlag: string; threadsDir?: string };
  /** The messages of every file in the feature's `threads/` folder (core/annotations.cjs), and the name the reader is written under unless they change it in Settings. */
  threads?: import("../core/annotations.cjs").Message[];
  author?: string;
  /** Where `#55`, `!12` and `PROJ-123` in the text point; absent when there is nowhere to point. */
  tickets?: import("../core/tickets.cjs").TicketAddresses;
}

// ── themes ───────────────────────────────────────────────────────────────────
/** A theme as written (before it is checked); every field is optional and untrusted. */
export type ThemeInput = Record<string, unknown>;
export type Mode = "light" | "dark";
export type Palette = Record<string, string> & { dimensions?: Record<string, string> };
/** A theme after it was checked and merged: only valid values are in it. */
export interface Theme {
  preset?: string;
  mode?: string;
  fonts?: { ui?: string; mono?: string };
  colors?: Partial<Record<Mode, Palette>>;
  syntax?: Partial<Record<Mode, Record<string, string>>>;
  graph?: { style?: string; look?: string; motion?: string; depth?: number /* ignored: the 3D camera is gone */; picker?: boolean; effects?: Record<string, boolean> };
  brand?: { name?: string; logo?: { image?: string; glyph?: string }; favicon?: string; helpUrl?: string; helpLabel?: string };
}
/** Reports something wrong with a theme: level is error, warn or info; path says where. */
export type AddIssue = (level: string, path: string, message: string) => void;
/** One layer of a resolved theme: the folder's or the feature's. */
export interface ThemeLayer { name: string; theme: Theme; css: string }
export interface ResolvedTheme { layers: ThemeLayer[]; merged: Theme; issues: Issue[]; presets: string[] }
export interface ThemeContext { baseDir: string; add: AddIssue; vocabIds: Set<string> | null }
/** What the page template takes from a resolved theme (renderTheme). */
export interface RenderedTheme { head: string; attrs: string; logo: string; brandName: string; powered: string; title(featureTitle: string): string }
export interface Manifest { styles: string[]; scripts: string[] }
export interface Issue { level: string; path: string; message: string } // level: error, warn or info

// ── what the services pass between them ──────────────────────────────────────
/** What the config says about caps, history and ignore, with the defaults filled in (core/derive.cjs settingsOf). */
export interface Settings {
  historyLimit: number;
  ignore: RegExp[];
  caps: { fileDiff: number; commitDiff: number; historyDiff: number; source: number };
}
export interface RuleCommit { sha: string; short: string; subject: string }
export interface RuleResult { added: RuleCommit[]; warnings: string[] }
export interface ApplyRuleResult extends RuleResult { couldNotWrite: boolean; pending?: RuleCommit[] }

// ── mapo init ────────────────────────────────────────────────────────────────
export interface IgnoreFound { pattern: string; reason: string; count: number }
export interface InitFile { path: string; text: string; exists: boolean }
export interface InitAppend { file: string; line: string; present: boolean }
/** Everything init will do, decided but not done (lib/services/init.mjs planInit). */
export interface InitPlan {
  top: string;
  dataDir: string | null;
  config: { repo: string; ignore: string[] };
  ignore: IgnoreFound[];
  missing: IgnoreFound[];
  files: InitFile[];
  appendLines: InitAppend[];
  notes: string[];
  branch: { base: string | null; current: string | null } | null;
}
