// What the page's scripts can see: the model the build wrote into it, and the modules the build wrapped as window.MapoXxx
// (viewer/*.cjs and core/style-rules.cjs: the types of what they export are their own, read from the files).
// Used by tsconfig.viewer.json only.

declare const MODEL: import("./data.js").Model;

/** The CommonJS the build wraps around a module (lib/render/build.mjs asGlobal). */
declare const module: { exports: any };

interface Window {
  MapoBadges: typeof import("../viewer/badges.cjs");
  MapoHighlight: typeof import("../viewer/highlight.cjs");
  MapoKeys: typeof import("../viewer/keys.cjs");
  MapoLayout: typeof import("../viewer/layout.cjs");
  MapoMarkdown: typeof import("../viewer/markdown.cjs");
  MapoNav: typeof import("../viewer/nav.cjs");
  MapoScene: typeof import("../viewer/scene.cjs");
  MapoState: typeof import("../viewer/state.cjs");
  MapoStyleRules: typeof import("../core/style-rules.cjs");
}
