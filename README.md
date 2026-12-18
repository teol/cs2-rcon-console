# CS2 Web RCON Console

Web-based RCON console for Counter-Strike 2 servers, inspired by [rcon.srcds.pro](https://rcon.srcds.pro/).

## Architecture

```
┌─────────────┐     WebSocket     ┌──────────────┐     TCP (RCON)     ┌─────────────┐
│   Browser    │ ◄──────────────► │   Node.js    │ ◄───────────────► │  CS2 Server │
│  (Svelte)    │                  │  (Fastify)   │                    │    :27015   │
└─────────────┘                   └──────────────┘                    └─────────────┘
```

- **Frontend** — Vite + Svelte 5 SPA with interactive console, command library, server history
- **Backend** — Fastify + `@fastify/websocket` acting as a TCP proxy
- **RCON** — Pure TypeScript implementation of the [Source RCON protocol](https://developer.valvesoftware.com/wiki/Source_RCON_Protocol)

Browsers cannot open raw TCP connections. The Node.js backend bridges the browser's WebSocket to the game server's TCP RCON port.

## Features

- Connect to any CS2 server via RCON
- Interactive console with command history (↑/↓ arrow keys) and suggestions while typing
- Searchable command library: match control, round settings, bots, map changes, with pinned
  commands and your own multi-line commands
- Confirmation before commands that end the match (map change, restart)
- Player list with kick, ban (preset or custom duration), SteamID copy and Steam profile link
- Server health: FPS and CPU history, adjustable refresh interval
- Recent servers persisted in localStorage (passwords are never stored)
- Automatic WebSocket reconnection

## Prerequisites

- **Node.js** 22 (≥ 22.22.2), 24 (≥ 24.15) or ≥ 26
- **Corepack** enabled (`corepack enable`) — provides Yarn 4

## Setup (local development)

```bash
corepack enable
yarn install
yarn dev
```

This starts all packages in watch/dev mode:

- Backend (Fastify) on <http://localhost:3000>
- Frontend (Vite HMR) on <http://localhost:5173> — proxies `/ws` to the backend

To run only one package at a time:

```bash
# Terminal 1 — Fastify backend
yarn workspace @cs2-rcon/server dev

# Terminal 2 — Vite frontend
yarn workspace @cs2-rcon/ui dev
```

> **Note** — `yarn workspace @cs2-rcon/server start` runs the compiled output directly
> and requires a prior `yarn build`. Use `yarn dev` for local development to avoid this.

## Desktop app

The desktop app is an Electron shell around the same server and interface. It starts the server on
a free port, reachable from this computer only, and logs in automatically. Windows is the target
platform; macOS works for development.

```bash
yarn dev:desktop    # hot reloads the interface, restart it after changing the backend
yarn start:desktop  # runs the production build
```

The Electron binary is downloaded the first time you run one of these commands.

### Windows installer

CI builds the installer, installs it and starts the app for every pull request. The result is the
`windows-installer` artifact of the "Desktop app" workflow.

To prepare a release, push a tag such as `v2.1.0`: the installer gets this version and is attached
to a draft GitHub release, which is published by hand.

The installer is not signed, so Windows SmartScreen shows a warning the first time it runs.

`yarn package:desktop` builds the app locally, for the current platform.

## Project structure

```
cs2-rcon-console/
├── packages/
│   ├── core/            # @cs2-rcon/core — RCON client, A2S queries, log receiver, parsers
│   ├── desktop/         # @cs2-rcon/desktop — Electron app
│   ├── server/          # @cs2-rcon/server — Fastify WebSocket server
│   ├── shared/          # @cs2-rcon/shared — types shared by the backend and frontend
│   └── ui/              # @cs2-rcon/ui — Vite + Svelte frontend
├── package.json         # Yarn workspaces root
├── tsconfig.base.json   # Shared TypeScript config
├── .yarnrc.yml          # Yarn 4 (nodeLinker: node-modules)
└── .yarn/releases/      # Yarn 4 binary (committed)
```

## Configuration

| Environment variable | Default     | Description                                                                    |
| -------------------- | ----------- | ------------------------------------------------------------------------------ |
| `AUTH_PASSWORD`      | _generated_ | Password required to use the console (8 characters or more)                    |
| `HOST`               | `127.0.0.1` | Address to listen on. Use `0.0.0.0` to accept connections from other machines  |
| `PORT`               | `3000`      | Web server port                                                                |
| `ALLOWED_ORIGINS`    | _none_      | Comma-separated extra origins, if the proxy does not forward the original host |

When `AUTH_PASSWORD` is not set, a random password is generated and printed at every start.
Set it during development to stay logged in across restarts:

```bash
AUTH_PASSWORD=dev-password yarn dev
```

## Production deployment with Nginx

### 1. Build the application

```bash
corepack enable
yarn install
yarn build
```

### 2. Run with a process manager

Use **systemd** or **pm2** to keep the server running:

```bash
# With pm2
AUTH_PASSWORD=your-password pm2 start packages/server/dist/index.js --name cs2-rcon

# Or with systemd (create /etc/systemd/system/cs2-rcon.service)
```

Example systemd unit:

```ini
[Unit]
Description=CS2 Web RCON Console
After=network.target

[Service]
Type=simple
User=cs2rcon
WorkingDirectory=/opt/cs2-rcon-console
ExecStart=/usr/bin/node packages/server/dist/index.js
Restart=on-failure
Environment=PORT=3000
# Contains AUTH_PASSWORD=... (chmod 600)
EnvironmentFile=/etc/cs2-rcon.env

[Install]
WantedBy=multi-user.target
```

### 3. Nginx reverse proxy

```nginx
server {
    listen 80;
    server_name rcon.example.com;

    # Redirect to HTTPS
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name rcon.example.com;

    ssl_certificate     /etc/letsencrypt/live/rcon.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/rcon.example.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # WebSocket support
    location /ws {
        proxy_pass http://127.0.0.1:3000/ws;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 86400;
    }
}
```

### 4. HTTPS with Let's Encrypt

```bash
sudo certbot --nginx -d rcon.example.com
```

## RCON Protocol

The Source RCON protocol uses TCP packets with the following structure:

| Field   | Size     | Description                                 |
| ------- | -------- | ------------------------------------------- |
| Size    | 4 bytes  | Packet size (excluding this field)          |
| ID      | 4 bytes  | Request ID                                  |
| Type    | 4 bytes  | 3 = Auth, 2 = Command, 0 = Response         |
| Body    | Variable | Command or response (null-terminated UTF-8) |
| Padding | 1 byte   | Empty string terminator                     |

Reference: <https://developer.valvesoftware.com/wiki/Source_RCON_Protocol>

## Security

- **Access** — every user needs the `AUTH_PASSWORD`. It opens a 7-day session stored in an `HttpOnly`, `SameSite=Strict` cookie. Changing the password ends all sessions at the next restart.
- **Brute force** — login is limited to 10 attempts per minute and per client address.
- **Other websites** — login and WebSocket requests are only accepted from the page's own origin.
- **Network** — the server only listens on `127.0.0.1` by default. To expose it, prefer an HTTPS reverse proxy on the same machine, as described above: over plain HTTP, the access and RCON passwords travel unencrypted.

`X-Forwarded-*` headers are only trusted from a proxy running on the same machine.

Anyone who can log in can make this server open connections to any host and port, so only share the password with people you trust.

## License

[MIT](LICENSE)
