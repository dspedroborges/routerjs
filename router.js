(function (global, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory();
  } else {
    global.Router = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {

  function Router(options = {}) {
    const mode = options.mode === "history" ? "history" : "hash";

    const routes    = [];
    let fallbackFn  = null;
    const guards    = [];
    let currentParams = {};
    let currentQuery  = {};
    let listening   = false;
    let _handler    = null; // bound event handler, kept for stop()

    // ─────────────────────────────────────────────────────────────────
    // PARSING
    // ─────────────────────────────────────────────────────────────────

    function parse(path) {
      const keys = [];
      // Build the pattern in one pass to avoid escaping capture group internals
      const patternStr = path
        .split("/")
        .map(segment => {
          if (segment.startsWith(":")) {
            keys.push(segment.slice(1));
            return "([^/]+)";
          }
          // escape special regex chars in literal segments
          return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        })
        .join("\\/");

      return {
        regex: new RegExp("^" + patternStr + "$"),
        keys,
      };
    }

    // ─────────────────────────────────────────────────────────────────
    // CURRENT PATH + QUERY
    // ─────────────────────────────────────────────────────────────────

    function currentPath() {
      if (mode === "history") {
        return location.pathname || "/";
      }
      return location.hash.slice(1) || "/";
    }

    function parseQuery(search) {
      const q = {};
      new URLSearchParams(search).forEach((v, k) => { q[k] = v; });
      return q;
    }

    // ─────────────────────────────────────────────────────────────────
    // MATCHING
    // ─────────────────────────────────────────────────────────────────

    function match(pathname) {
      for (const r of routes) {
        const m = pathname.match(r.regex);
        if (!m) continue;
        const params = {};
        r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
        return { handler: r.handler, params };
      }
      return null;
    }

    // ─────────────────────────────────────────────────────────────────
    // GUARDS
    // ─────────────────────────────────────────────────────────────────

    // Runs all guards in order. Each guard receives { path, params, query }
    // and can return:
    //   - nothing / true  → continue
    //   - false           → cancel navigation silently
    //   - a path string   → redirect to that path
    async function runGuards(path, params, query) {
      for (const guard of guards) {
        const result = await guard({ path, params, query });
        if (result === false) return false;
        if (typeof result === "string") {
          go(result);
          return false;
        }
      }
      return true;
    }

    // ─────────────────────────────────────────────────────────────────
    // RUN
    // ─────────────────────────────────────────────────────────────────

    async function run() {
      const path   = currentPath();
      const query  = mode === "history"
        ? parseQuery(location.search)
        : parseQuery(location.hash.includes("?") ? location.hash.slice(location.hash.indexOf("?")) : "");

      const found  = match(path);
      const params = found ? found.params : {};

      const allowed = await runGuards(path, params, query);
      if (!allowed) return;

      // store for public accessors
      currentParams = params;
      currentQuery  = query;

      if (found) {
        found.handler({ params, query });
      } else if (fallbackFn) {
        fallbackFn({ path, query });
      }
    }

    // ─────────────────────────────────────────────────────────────────
    // PUBLIC API
    // ─────────────────────────────────────────────────────────────────

    // Register a route
    function add(path, handler) {
      const { regex, keys } = parse(path);
      routes.push({ regex, keys, handler });
      return api; // chainable
    }

    // Register a fallback (404) handler
    function fallback(handler) {
      fallbackFn = handler;
      return api;
    }

    // Register a navigation guard
    function before(fn) {
      guards.push(fn);
      return api;
    }

    // Navigate to a path
    function go(path) {
      if (mode === "history") {
        history.pushState(null, "", path);
        run();
      } else {
        location.hash = path;
        // hashchange fires run() automatically
      }
    }

    // Replace current history entry without adding a new one
    function replace(path) {
      if (mode === "history") {
        history.replaceState(null, "", path);
        run();
      } else {
        location.replace("#" + path);
      }
    }

    // Start listening
    function start() {
      if (listening) return api;
      listening = true;
      if (mode === "history") {
        _handler = () => run();
        window.addEventListener("popstate", _handler);
      } else {
        _handler = () => run();
        window.addEventListener("hashchange", _handler);
      }
      run();
      return api;
    }

    // Stop listening and clean up
    function stop() {
      if (!listening) return api;
      listening = false;
      if (mode === "history") {
        window.removeEventListener("popstate", _handler);
      } else {
        window.removeEventListener("hashchange", _handler);
      }
      _handler = null;
      return api;
    }

    // Current params (from the last matched route)
    function params() {
      return { ...currentParams };
    }

    // Current query string as an object
    function query() {
      return { ...currentQuery };
    }

    const api = { add, fallback, before, go, replace, run, start, stop, params, query };
    return api;
  }

  return Router;
});