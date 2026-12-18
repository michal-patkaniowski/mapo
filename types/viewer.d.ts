// What the page's scripts can see: the model the build wrote into it, the modules the build wrapped as window.MapoXxx (viewer/*.cjs and
// core/style-rules.cjs: the types of what they export are their own, read from the files), the page's context (viewer/app.js) with the
// views and actions registered on it, and the door the graph styles are given. Used by tsconfig.viewer.json only.

declare const MODEL: import("./data.js").Model;

/** The CommonJS the build wraps around a module (lib/render/build.mjs asGlobal). */
declare const module: { exports: any }; // whatever the module exports: its own file is checked, and window.MapoXxx is typed from it

// ── building the page's DOM (viewer/app.js h and s) ──────────────────────────
/** A child of an element: a node, text, a number, nothing (null, undefined, false are skipped), or a list of those. */
type Kid = Node | string | number | boolean | null | undefined | Kid[];
/** The attributes of an element: `class`, `text`, `on<event>` handlers, anything else is set as an attribute (true sets it empty, null or false leaves it out). */
type Attrs = Record<string, string | number | boolean | null | undefined | ((ev: any) => void)> | null; // a handler gets the event its name says (onclick: a MouseEvent, ...)

// ── the context every view reads (viewer/app.js) ─────────────────────────────
type StateIndex = ReturnType<typeof import("../viewer/state.cjs").create>;
type PageState = import("../viewer/state.cjs").PageState;
type Picked = import("../viewer/state.cjs").Selection; // (the DOM already has a Selection)
type Entry = import("../viewer/nav.cjs").Entry;
type Scene = ReturnType<typeof import("../viewer/scene.cjs").buildScene>;
type GraphState = ReturnType<typeof import("../core/style-rules.cjs").resolveGraph>;
type ModelComponent = import("./data.js").ModelComponent;
type ModelEdge = import("./data.js").ModelEdge;

/** What select() takes besides the thing: restore (a stop being shown again), keepFlow, the details tab, the component a commit was opened from. */
interface SelectOptions { restore?: boolean; keepFlow?: boolean; dtab?: string; comp?: string }

/** What the views may ask the page to do; set by viewer/events.js after the views are loaded. */
interface Actions {
  select(type: string | null, id?: string | null, opts?: SelectOptions): void;
  jump(id: string): void;
  record(): void;
  goTrail(delta: number): void;
  detailHead(): HTMLElement;
  closeMenu(): void;
  wrapNote(): void;
}

/** What is lit on the graph for the selection: the thing itself, what rings it, and whether anything is selected at all. */
interface Lit { sel: Set<string>; ring: Set<string>; any: boolean; edgeIds?: Set<string> }

interface Section { id: string; order: number; box: HTMLElement; refresh(): boolean }

/** What the export function is given: the options of core/image.cjs, the colour scheme to draw in, and whether the picture is of the page as it is now or at rest. */
interface ExportMake extends import("../core/image.cjs").ImageOptions { mode: "rest" | "now"; scheme?: "light" | "dark" | "page" }

/** The views: each views/*.js registers what it draws here, and the others look it up when they need it. */
interface Views {
  header: { render(): void };
  flowbar: { bar(): HTMLElement | null; stepFlow(d: number): void };
  tabs: { render(): void; initRail(): void; closeFlyout(): void };
  detail: { render(): void; chip(id: string, cls?: string): HTMLElement; statusChip(c: ModelComponent): HTMLElement; localTag(pushed: boolean | null | undefined): HTMLElement | null; intro(): HTMLElement; markdown(text: string, onCode?: (code: string) => Node | string | null): Kid[] };
  notes: { panel(): HTMLElement[]; open(): void; count(): number; settingsSection(): HTMLElement; serveOn(info: { author: string; file: string; ask?: any }): Promise<void>; reload(): Promise<void>; onRun(event: unknown): void };
  serve: { start(): Promise<void>; threads(): Promise<import("../core/annotations.cjs").Message[]>; saveMessage(m: import("../core/annotations.cjs").Draft, scope: "private" | "shared"): Promise<import("../core/annotations.cjs").Message[]>; ask(o: { thread: string; level: string; described: Record<string, string>; model?: string; effort?: string; dry?: boolean }): Promise<any>; stop(): Promise<any>; undo(run: string): Promise<any>; remove(o: { id?: string; thread?: string }): Promise<import("../core/annotations.cjs").Message[]>; share(thread: string): Promise<import("../core/annotations.cjs").Message[]>; syncState(): Promise<{ available: boolean; pending: boolean }>; syncNow(): Promise<{ lines: string[] }>; readonly info: { author: string; file: string; ask?: any } | null };
  trail: { detailHead(): HTMLElement; openMenu(): void; closeMenu(): void; labelOf(e: Entry): string };
  settings: {
    sections: Section[];
    addSection(id: string, title: string, build: (box: HTMLElement) => Kid, order?: number): Section;
    open(sectionId?: string): void; close(refocus?: boolean): void; fill(): void;
    readingSection(): HTMLElement; directionSection(): HTMLElement; wheelSection(): HTMLElement; keysSection(box: HTMLElement): HTMLElement;
  };
  reading: { setWrap(on: boolean): void; wrapNote(): void };
  help: { open(from?: HTMLElement): void; init(): void };
  placement: { init(): void; update(): void };
  export: {
    init(): void;
    exportImage(o: ExportMake): Promise<{ svg: string; png: Blob | null; width: number; height: number; scale: number; notes: string[] }>;
    answer(request: import("../core/image.cjs").ImageOptions | { error: string }): Promise<void>;
  };
  graph: {
    render(): void; renderToolbar(): void; setZoom(z: number): void; fit(): void; restoreView(): boolean; initView(): void; applyState(): void; scrollToNode(id: string): void;
    /** The reader's choice ("horizontal", "vertical", or "" for the map's own): remembered, and the chart is drawn again when it changes. */
    setDirection(choice: string): void;
    readonly direction: import("../viewer/scene.cjs").Direction;
    readonly directionChoice: string;
    /** True when the plain mouse wheel zooms the chart (the reader's choice, kept in the browser); false when it scrolls it. Ctrl + wheel zooms either way. */
    readonly wheelZooms: boolean;
    setWheelZooms(on: boolean): void;
    highlightSets(): Lit;
    nodeEls: Map<string, SVGGElement>;
    edgeEls: { el: SVGPathElement; e: ModelEdge }[];
    laneEls: { rect: SVGRectElement; title: SVGTextElement }[];
    zoomListeners: (() => void)[];
    readonly pos: Map<string, import("../viewer/scene.cjs").Box>;
    readonly size: { width: number; height: number };
    readonly scene: Scene | null;
  };
}

interface MapoApp extends Omit<StateIndex, "store"> {
  M: import("./data.js").Model;
  NS: string;
  MDP: Window["MapoMarkdown"]; // (these two are in the manifest, so always loaded)
  HL: Window["MapoHighlight"];
  /** A text as nodes, with the ticket and pull request symbols in it as links that open in a new tab (core/tickets.cjs); the text itself when there are none. */
  linkText(text: string): Kid[];
  BG: Window["MapoBadges"];
  /** The element the page's template has for this selector (every id the scripts ask for is in the template, so it is never null). */
  $<E extends HTMLElement = HTMLElement>(selector: string): E;
  h<K extends string>(tag: K, attrs?: Attrs, ...kids: Kid[]): K extends keyof HTMLElementTagNameMap ? HTMLElementTagNameMap[K] : HTMLElement;
  s<K extends string>(tag: K, attrs?: Attrs, ...kids: Kid[]): K extends keyof SVGElementTagNameMap ? SVGElementTagNameMap[K] : SVGElement;
  markIcon(name: string, size?: number, attrs?: Record<string, string | number>): SVGSVGElement;
  markTag(name: string, cls: string, text: string): HTMLElement;
  trunc(t: string, n: number): string;
  fill(tpl: string | null | undefined, vars: Record<string, unknown>): string | null;
  fmtDate(iso: string | null | undefined): string;
  store: { get(k: string): string | null; set(k: string, v: string): void; del(k: string): void };
  trail: ReturnType<typeof import("../viewer/nav.cjs").create>;
  appState: StateIndex["store"];
  S: PageState;
  setState: StateIndex["store"]["set"];
  STATUS_LABEL: Record<string, string>;
  statusVar(actual: string): string;
  dimCss(id: string | undefined): string;
  views: Views;
  actions: Actions;
  events: { select: Actions["select"]; jump: Actions["jump"]; record: Actions["record"]; goTrail: Actions["goTrail"]; start(): void };
}

// ── what the graph styles are given (viewer/boot.js) and what they register (viewer/styles.js) ──
interface StyleApi {
  readonly scene: { width: number; height: number; lanes: import("../viewer/scene.cjs").Lane[]; nodes: Map<string, import("../viewer/scene.cjs").Box> };
  components: ModelComponent[];
  edges: ModelEdge[];
  vocabulary: import("./data.js").Vocabulary;
  nodeElement(id: string): SVGGElement | undefined;
  edgeElement(i: number): SVGPathElement | null;
  edgeVisible(i: number): boolean;
  settings: { section: Views["settings"]["addSection"] };
  graph: SVGSVGElement;
  laneElements(i: number): { rect: SVGRectElement; title: SVGTextElement } | undefined;
}
/** What a style that draws something of its own gives back: told about every change, stopped when the style changes away. */
interface StyleInstance { update(state: GraphState): void; stop(): void }
type StyleFactory = (ctx: { api: StyleApi; readonly state: GraphState }) => StyleInstance;
interface StyleRegistry {
  start(api: StyleApi): {
    readonly state: GraphState;
    setChoice(patch: Record<string, unknown>): void; clearChoice(): void; apply(): void;
    onChange(f: (state: GraphState, before: GraphState | null) => void): void;
    api: StyleApi;
  };
  register(name: string, factory: StyleFactory): void;
}

interface Window {
  MapoAnnotations: typeof import("../core/annotations.cjs");
  MapoBadges: typeof import("../viewer/badges.cjs");
  MapoHighlight: typeof import("../viewer/highlight.cjs");
  MapoImage: typeof import("../core/image.cjs");
  MapoKeys: typeof import("../viewer/keys.cjs");
  MapoLaneOrder: typeof import("../core/lane-order.cjs");
  MapoMarkdown: typeof import("../viewer/markdown.cjs");
  MapoNav: typeof import("../viewer/nav.cjs");
  MapoScene: typeof import("../viewer/scene.cjs");
  MapoPlace: typeof import("../viewer/place.cjs");
  MapoState: typeof import("../viewer/state.cjs");
  MapoStyleRules: typeof import("../core/style-rules.cjs");
  MapoTickets: typeof import("../core/tickets.cjs");
  MapoApp: MapoApp;
  MapoStyles: StyleRegistry; // (set by viewer/styles.js, which is loaded before the styles and the boot)
}
