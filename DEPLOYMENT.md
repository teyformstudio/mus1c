# mus1c — local run and Cloudflare Pages

Requires Node.js 22 or newer.

```sh
npm ci
npm run build
npm test
npm start
```

Open http://127.0.0.1:4173. Stop with Ctrl+C.

Cloudflare Pages settings:

- Production branch: `main`
- Framework preset: None
- Build command: `npm run build`
- Build output directory: `dist`
- Environment variable: `NODE_VERSION=22`

Source imported from the original mus1c Site, version 74, commit
`390e5e94daa100bac8a025ea99d3320c4b623533`.
Audio files are processed locally in the browser.
