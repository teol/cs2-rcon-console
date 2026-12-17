# CS2 Web RCON — Agent Guidelines

## Build & run

```bash
corepack enable                                  # activates the bundled Yarn 4
yarn install                                     # install all workspace dependencies
yarn build                                       # build every package (shared → core → server → ui)
yarn dev                                         # start all packages in dev/watch mode
yarn typecheck                                   # type-check all packages
yarn dev:desktop                                 # run the desktop app with hot reloading
yarn start:desktop                               # run the desktop app from the production build
yarn package:desktop                             # package the desktop app for the current platform
yarn test                                        # run tests across all packages
yarn format                                      # format everything with Prettier
yarn format:check                                # check formatting (CI)
```

### Per-workspace commands

```bash
yarn workspace @cs2-rcon/ui dev                  # Vite dev server (HMR)
yarn workspace @cs2-rcon/server dev              # Fastify in watch mode
yarn workspace @cs2-rcon/core dev                # tsc watch for core lib
yarn workspace @cs2-rcon/ui build                # build frontend only
yarn workspace @cs2-rcon/server build            # build server only
yarn workspace @cs2-rcon/core build              # build core lib only
yarn workspace @cs2-rcon/core test               # run core lib tests
yarn workspace @cs2-rcon/server test             # run server tests
```

## Monorepo structure

```
cs2-rcon-console/
├── packages/
│   ├── core/            # @cs2-rcon/core — RCON client, A2S, log receiver, parsers (no HTTP)
│   │   └── src/
│   │       ├── index.ts        # public API
│   │       ├── rcon.ts
│   │       ├── a2s.ts
│   │       ├── parsers.ts
│   │       ├── log-receiver.ts
│   │       ├── log-parser.ts
│   │       └── testing/        # fake RCON server for tests (not built)
│   ├── desktop/         # @cs2-rcon/desktop — Electron app, starts the server internally
│   │   ├── electron-builder.yml # packaging and Windows installer
│   │   ├── vite.config.ts      # bundles the main process, server included
│   │   ├── build/icon.png      # rendered from icon.svg
│   │   ├── scripts/dev.js      # runs the app on top of the Vite dev server
│   │   ├── scripts/smoke-test.ps1 # installs and starts the app in CI
│   │   └── src/
│   │       ├── main.ts         # windows and app lifecycle
│   │       ├── backend.ts      # server startup: local port, token login
│   │       └── navigation.ts   # what the window may open
│   ├── shared/          # @cs2-rcon/shared — types shared by the backend and frontend
│   ├── ui/              # @cs2-rcon/ui — Vite + Svelte frontend
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.css
│   │   │   ├── components/     # Svelte components
│   │   │   ├── lib/            # state and logic, without any markup
│   │   │   └── testing/        # fake WebSocket for tests
│   │   └── index.html
│   └── server/          # @cs2-rcon/server — Fastify WebSocket server
│       └── src/index.ts
├── package.json         # workspace root (global scripts, no app code)
├── tsconfig.base.json   # shared TypeScript compiler options
├── tsconfig.json        # project references (shared, core, server, desktop)
└── .yarnrc.yml          # Yarn 4 config (nodeLinker: node-modules)
```

### Dependency graph

```
ui        → shared (Vite + Svelte — proxies /auth and /ws to server in dev)
desktop   → server
server    → core, shared
core      → shared
```

## Conventions

- Language: TypeScript (strict mode), ESM (`"type": "module"`)
- Runtime: Node.js 22 (≥ 22.22.2), 24 (≥ 24.15) or ≥ 26
- Package manager: Yarn 4 via corepack (`packageManager` field in root package.json)
- Frontend: Vite 8 + Svelte 5 with runes, no SvelteKit (bundler module resolution)
- Frontend state and logic live in `packages/ui/src/lib` (`*.svelte.ts` classes), components only render them
- The server sends a strict Content-Security-Policy: no inline scripts, `data:` URLs or external resources
- Live game logs are disabled for now: the code is kept, and its entry points are commented out and marked `DISABLED(live-logs)`
- The packaged desktop app has no `node_modules`: everything is bundled in `dist/main.js`
- The version of the app is the one of `packages/desktop/package.json`, set from the tag in CI and shown by the interface
- The desktop app has no preload script or IPC: the interface only talks to the server
- WebSocket message types are defined once, in `packages/shared`
- Backend: Fastify 5 (Node16 module resolution)
- Workspaces use `workspace:*` protocol for internal dependencies
- All code, comments, logs, and documentation must be in **English**
