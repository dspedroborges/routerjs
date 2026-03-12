# Router

A small client-side router with hash and History API modes. Supports dynamic segments, navigation guards, fallback routes, and query string access.

```html
<script src="router.js"></script>
<script>
  const router = Router()

  router
    .add("/", () => render("Home"))
    .add("/about", () => render("About"))
    .add("/user/:id", ({ params }) => render("User " + params.id))
    .fallback(({ path }) => render("404: " + path))
    .start()
</script>
```

---

## Install

**Browser**
```html
<script src="router.js"></script>
<!-- exposes window.Router -->
```

**Node / bundler**
```js
const Router = require("./router.js")
```

---

## Creating a router

```js
const router = Router()               // hash mode (default)
const router = Router({ mode: "hash" })    // explicit hash
const router = Router({ mode: "history" }) // History API
```

**Hash mode** — URLs look like `/#/about`. Works without any server configuration.

**History mode** — URLs look like `/about`. Requires the server to serve `index.html` for all routes (otherwise a hard refresh returns a 404).

All methods are chainable.

---

## `router.add(path, handler)`

Registers a route. Routes are matched in the order they are added — first match wins.

```js
router.add("/", ({ params, query }) => {
  // params → dynamic segments from the URL
  // query  → parsed query string
})
```

**Static routes:**
```js
router.add("/about", () => { ... })
router.add("/contact", () => { ... })
```

**Dynamic segments** — prefix a segment with `:`:
```js
router.add("/user/:id", ({ params }) => {
  console.log(params.id)  // "42" for /user/42
})

router.add("/user/:id/post/:slug", ({ params }) => {
  console.log(params.id, params.slug)
})
```

Segment values are automatically `decodeURIComponent`'d.

---

## `router.fallback(handler)`

Registers a handler for unmatched routes. Equivalent to a 404 page.

```js
router.fallback(({ path, query }) => {
  document.querySelector("#app").innerHTML = `<h1>Not found: ${path}</h1>`
})
```

If no fallback is registered and no route matches, navigation silently does nothing.

---

## `router.before(fn)`

Registers a navigation guard. Runs before every route change, in the order guards were added. Supports async.

The guard receives `{ path, params, query }` and controls navigation by its return value:

| Return value | Effect |
|---|---|
| nothing / `true` | Allow navigation |
| `false` | Cancel navigation silently |
| a path string | Redirect to that path |

```js
// auth guard
router.before(({ path }) => {
  const publicPaths = ["/", "/login"]
  if (!publicPaths.includes(path) && !isLoggedIn()) {
    return "/login"  // redirect
  }
})

// role guard
router.before(async ({ path }) => {
  if (path.startsWith("/admin")) {
    const allowed = await checkAdminAccess()
    if (!allowed) return false  // cancel, stay where we are
  }
})

// logging
router.before(({ path }) => {
  console.log("navigating to", path)
  // returns nothing → allow
})
```

Multiple guards run in order. If any guard returns `false` or a redirect string, subsequent guards are not run.

---

## `router.go(path)`

Navigates to a path programmatically. Adds an entry to the browser history.

```js
router.go("/dashboard")
router.go("/user/42")
router.go("/search?q=hello")
```

In hash mode this sets `location.hash`. In history mode this calls `history.pushState` and immediately runs the matched route.

---

## `router.replace(path)`

Like `go()`, but replaces the current history entry instead of adding a new one. The back button won't return to the previous URL.

```js
// after login, replace /login so back doesn't return to it
router.replace("/dashboard")
```

---

## `router.run()`

Manually triggers matching and runs the handler for the current URL. Called automatically by `start()` and after every `go()` / `replace()`. Expose it yourself when you need to re-run the current route:

```js
// re-run after a permission change
await refreshPermissions()
router.run()
```

---

## `router.start()`

Starts listening for URL changes and runs the current route immediately. Call once after all routes and guards are registered.

```js
router
  .add("/", homeHandler)
  .add("/about", aboutHandler)
  .before(authGuard)
  .fallback(notFoundHandler)
  .start()
```

Safe to call multiple times — subsequent calls are no-ops.

---

## `router.stop()`

Removes the event listener and stops responding to URL changes. The routes and guards remain registered — `start()` can be called again.

```js
router.stop()
```

---

## `router.params()`

Returns a copy of the params from the most recently matched route.

```js
// current URL: /user/42
router.params()  // { id: "42" }
```

Useful when you need params outside a route handler — e.g. in a component that doesn't have direct access to the handler context.

---

## `router.query()`

Returns a copy of the parsed query string from the current URL.

```js
// current URL: /search?q=hello&page=2
router.query()  // { q: "hello", page: "2" }
```

Values are always strings (as with `URLSearchParams`). Convert explicitly if you need numbers:

```js
const page = Number(router.query().page) || 1
```

---

## Full example

```html
<!DOCTYPE html>
<html>
<body>
  <nav>
    <a href="#/">Home</a>
    <a href="#/about">About</a>
    <a href="#/user/42">User 42</a>
  </nav>
  <div id="app"></div>

  <script src="router.js"></script>
  <script>
    const app = document.querySelector("#app")
    const render = html => { app.innerHTML = html }

    const router = Router()

    // auth guard
    router.before(({ path }) => {
      if (path.startsWith("/admin") && !localStorage.getItem("token")) {
        return "/login"
      }
    })

    router
      .add("/", () => render("<h1>Home</h1>"))

      .add("/about", () => render("<h1>About</h1>"))

      .add("/user/:id", ({ params, query }) => {
        const tab = query.tab || "profile"
        render(`<h1>User ${params.id}</h1><p>Tab: ${tab}</p>`)
      })

      .add("/login", () => {
        render(`
          <h1>Login</h1>
          <button id="btn">Sign in</button>
        `)
        document.querySelector("#btn").addEventListener("click", () => {
          localStorage.setItem("token", "abc123")
          router.replace("/admin")
        })
      })

      .add("/admin", () => render("<h1>Admin</h1>"))

      .fallback(({ path }) => render(`<h1>404 — ${path} not found</h1>`))

      .start()
  </script>
</body>
</html>
```

---

## History mode + server setup

In history mode, the server must return `index.html` for every route. Examples:

**Express:**
```js
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "index.html")))
```

**Nginx:**
```nginx
location / {
  try_files $uri $uri/ /index.html;
}
```

**Vite / dev server:**
```js
// vite.config.js
export default { server: { historyApiFallback: true } }
```

---

## API reference

| Method | Description |
|---|---|
| `Router(options?)` | Create a router. `options.mode`: `"hash"` (default) or `"history"` |
| `.add(path, handler)` | Register a route. Handler receives `{ params, query }` |
| `.fallback(handler)` | Register a 404 handler. Receives `{ path, query }` |
| `.before(fn)` | Register a navigation guard. Return `false` to cancel, a string to redirect |
| `.go(path)` | Navigate to a path, push history entry |
| `.replace(path)` | Navigate to a path, replace history entry |
| `.run()` | Re-run the current route manually |
| `.start()` | Start listening, run current route immediately |
| `.stop()` | Stop listening, remove event listener |
| `.params()` | Current route params as an object |
| `.query()` | Current query string as an object |