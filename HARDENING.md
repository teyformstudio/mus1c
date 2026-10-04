# Public build and optional support invitation

## Protection boundaries

- Production does not import `src/diagnostics.js`. There is no browser-global
  model exporter, inspection camera, audio capture stream, or transport command.
- The GLTF exporter dependency and its public chunk are removed from the build.
- Browser code is bundled, minified and tree-shaken without source maps or
  preserved function names. Lazy chunks have content-derived filenames.
- The public directory is pruned to an explicit build-file allowlist. Repository
  source, tests, models, development files and stale chunks are not deployed.
- Cloudflare serves a Content Security Policy with an exact hash for the inline
  bootstrap. JavaScript eval, plugin objects and embedding on another origin
  are blocked. Local blob audio, workers, software AAC encoding and MP4 downloads
  remain supported.

The private repository protects editable source and development history.
Browser-rendered geometry, textures and shaders still reach the visitor's device
and cannot be made impossible to extract. Previously obtained copies are not
revoked by this update. These measures raise effort; they are not encryption or
digital rights management. The render loop and scene algorithms are unchanged.

## Optional X invitation

The first menu opening per browser-tab session invites the visitor to follow
`@power_ai_`, using X's standard follow-intent URL. Continuing, pressing Escape,
or resuming the scene dismisses the invitation. Declining retains all functions.
The invitation stores only a dismissal flag in session storage and falls back to
in-memory state if storage is disabled. No external widget scripts are loaded.

There is no X authentication, verified follower database, follower API request,
or claim that the visitor actually followed. Follow confirmation remains on X.
This follows the decision to keep the invitation optional and avoid paid API
usage. Cloudflare Pages hosting remains unchanged.
