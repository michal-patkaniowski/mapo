// Opens a built page for the reader. The browser they named (`--browser`, MAPO_BROWSER, `browser` in config.json) is used, as `mapo image` does;
// with none named, the system's own way of opening an HTML file, so the page opens where the reader's links open.

/**
 * @param {import("../../types/index.js").Ports} ports
 * @param {{ file: string, browser?: string, onError?: (message: string) => void }} input
 * @returns {{ via: string }}  what opened it, for the reader to be told
 */
export function openPage(ports, { file, browser: flag, onError }) {
  const named = flag || process.env.MAPO_BROWSER || /** @type {string | undefined} */ (ports.env.config?.browser);
  const found = named ? ports.browser.find({ flag, config: /** @type {string | undefined} */ (ports.env.config?.browser) }) : null;
  const r = ports.browser.open(file, { browser: found?.path, onError });
  return { via: found ? found.path : r.command };
}
