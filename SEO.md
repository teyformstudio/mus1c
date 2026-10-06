# Search discovery

Canonical origin: https://mus1c.pages.dev/

Audience: international, English only. Primary search intent: free online music
visualizer, 3D music visualizer, online audio visualizer, and music visualization
video export. Use these phrases naturally in descriptions of actual features.

## Submission status — 2026-10-06

- Google Search Console ownership was verified successfully through the HTML
  meta tag for the requested Google account.
- XML and text sitemaps were submitted. Search Console currently reports
  "Couldn't fetch" for both. Submission is not a successful crawl.
- The main-page manual indexing request failed; the guide request was rejected
  with the daily-quota message. Google instructs retrying the next day.
- IndexNow accepted the scene and guide URLs with HTTP 202. Key validation is
  pending; receipt does not confirm indexing.
- Local build, SEO metadata, canonical-link, sitemap and production-surface
  checks passed. The published guide was verified in the browser.

Retry Google requests after the daily quota resets, inspect any remaining sitemap
fetch error, and confirm the URLs enter the index. No ranking or indexing is
claimed until the search engine reports it.

## Published assets

- The scene page has a descriptive title, description, canonical URL,
  visible heading, indexable introduction and a link to the guide.
- `/about/` is a static HTML description and guide available without JavaScript,
  with real feature details, audio privacy information and WebApplication data.
- `/robots.txt` permits crawling and advertises `/sitemap.xml`.
- `/sitemap.xml` lists the scene and guide using their canonical URLs.
- Open Graph and X card tags reference `/social-preview.jpg`.
- The Google verification meta tag belongs to the selected Search Console
  account. Keep it when editing the template.
- The build copies only the explicit SEO asset list, preserving the production
  source-file restrictions and security headers.

## After updating searchable content

Publish through the existing GitHub → Cloudflare Pages integration. After the
new pages are live, run `npm run submit:indexnow` to notify participating search
engines. A 200 response confirms receipt; 202 means key validation is pending.
Neither response guarantees indexing or ranking. Google is handled separately
through Search Console and sitemap submission.

Keep feature descriptions accurate. Real mentions and links from relevant music,
creative coding and visual-art communities can help discovery. Do not generate
duplicate doorway pages, invented reviews or keyword-stuffed hidden text.
