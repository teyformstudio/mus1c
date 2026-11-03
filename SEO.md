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

## Verified follow-up — 2026-10-07

- Google's live URL inspection fetched `/sitemap.xml` with HTTP **200 OK** and
  content type **application/xml**. Its tested source contains the two correct
  canonical page URLs, not an HTML fallback or challenge page.
- Live inspection fetched `/robots.txt` with `User-agent: *`, `Allow: /` and
  the advertised sitemap. The normal robots.txt report also says **Fetched**,
  with no reported problems.
- The local command environment resolves the Pages hostname to loopback; an
  independent public DNS query returns Cloudflare addresses. Local curl failures
  therefore cannot be treated as evidence of Google's inability to fetch.
- Added `/sitemap-index.xml`, pointing to the validated XML sitemap, and
  advertised it in robots.txt. Sitemap and robots responses now revalidate
  caches. The index was submitted separately as a controlled fresh-entry test.
- Requested a robots.txt recrawl after changing the discovery entry point;
  Search Console confirmed receipt of the request.
- **Still unresolved:** the Sitemaps report retains "Couldn't fetch" for the
  submitted entries. The new manual main-page indexing request returned Google's
  temporary processing error. Successful live fetching is not successful sitemap
  processing or confirmed indexing. Do not report those steps as complete.
- Added a multi-size ICO favicon, 180px Apple touch icon, 192px/512px bookmark
  icons and a browser-display manifest. Added image dimensions, image MIME type
  and X image alternative text. Nine focused build/SEO/security checks pass.

## Search appearance follow-up — 2026-10-07

- Added homepage WebSite structured data naming the site `mus1c`, with its
  canonical root URL. Existing Open Graph site name and visible branding agree.
- Both canonical pages now explicitly link the existing square 192px PNG as a
  favicon; ICO, SVG and Apple touch icons remain available at stable URLs.
- robots.txt permits the homepage and all identity images. The production CSP
  includes the exact hash of the new structured-data block as well as existing
  inline scripts; no JavaScript permissions were broadened.
- Local build and focused SEO/build/public-surface checks validate these changes.
  Live deployment verification is a separate step. Search-result naming and
  favicon display depend on Google's subsequent processing and are not claimed
  as confirmed. Previous Search Console error observations above are historical,
  not a new assessment of the current index status.

## Published assets

- The scene page has a descriptive title, description, canonical URL,
  visible heading, indexable introduction and a link to the guide.
- `/about/` is a static HTML description and guide available without JavaScript,
  with real feature details, audio privacy information and WebApplication data.
- `/robots.txt` permits crawling and advertises `/sitemap-index.xml`.
- `/sitemap-index.xml` references `/sitemap.xml`.
- `/sitemap.xml` lists the scene and guide using their canonical URLs.
- Open Graph and X card tags reference `/social-preview.jpg`.
- `/favicon.ico`, `/icon.svg`, `/apple-touch-icon.png`, `/icon-192.png`,
  `/icon-512.png` and `/site.webmanifest` provide tab and bookmark identity.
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

## Analytics verification — 2026-10-09

Cloudflare Web Analytics initially reported zero visits. A browser console check
confirmed that this was unreliable: CSP blocked the injected beacon script.
The production policy now permits only Cloudflare's exact beacon script URL and
its collection origin, retaining inline-script hashes, no JavaScript eval,
blocked objects and the removed inspection/export surface. Build and nine
focused build/SEO/public-surface checks pass. Historical missed visits cannot
be reconstructed; live collection must be checked after deployment.

The Search Console sitemap report still says Couldn't fetch for the previously
submitted files. Google search performance recorded two impressions and zero
clicks in available data through 6 October; this does not establish current
rankings or a successful sitemap fetch. A fresh Google fetch inspection and
submission outcome must be recorded before claiming the sitemap report repaired.

Live verification after the analytics repair: the CSP violation is gone after
reloading the published page. Brave now reports ERR_BLOCKED_BY_CLIENT for the
beacon, so delivery from that browser is not established; browser protections
were left intact. On 9 October Google smartphone inspection fetched sitemap.xml
as HTTP 200 application/xml with the correct two URLs. The existing XML was
resubmitted once and accepted, but the sitemap report still says Couldn't fetch.
Manual Actions reports no issues; Crawl Stats through 6 October reports all
24 requests HTTP 200 and no host problems. Do not mark the sitemap report fixed
or count validation attempts as confirmed audience visits.

## Search-intent follow-up — 2026-11-03

The homepage title now identifies free 3D music visualization with MP4 export; the guide title describes the video-making workflow. This differentiates the two existing canonical pages without adding duplicate landing pages. Hosted build and the existing SEO/public-surface checks pass.
