# Likitha Sports

Node.js serves the public website, service catalogue, private content dashboard and uploaded media. Use Node.js 22 or 24.

## Run and deploy

From the repository root run `npm ci`, `npm run build`, then `npm start`. The server listens on all interfaces using the host's `PORT` (default 8000). For a hosting control panel, select Node.js, use the repository root as the app directory and set the startup file to `server.js`. The health check is `/healthz`.

The Vercel project uses the same request handler through `api/site.js`. The dashboard is at `/dashboard`. Existing published content, private media keys and administrator credential records retain their original formats.

## Dashboard storage

Production uses the existing Supabase storage function when `SUPABASE_CMS_URL` and `SUPABASE_CMS_SECRET` are configured on the server. Keep the private `BLOB_READ_WRITE_TOKEN` available to read older content and photos while they are copied on access. If only the Blob token is configured, the dashboard uses Blob. If the dashboard uses an operator-managed account, configure the existing `CMS_ADMIN_CREDENTIALS` secret on the new host as well. Serve production over HTTPS and set `NODE_ENV=production`. Never put credentials in the repository. Without storage, public pages use the built-in catalogue.

For a separate installation with a persistent volume, set `CMS_DATA_DIR` to a private directory outside the web root. For initial local setup, bind access to a trusted environment, set `CMS_DEV_SETUP=1`, start the app and open `/dashboard/setup`. Turn off local setup before publishing. The filesystem adapter is disabled on Vercel. For first-time setup on a Vercel preview, enable Vercel Authentication for that preview before setting the preview-only variable CMS_PRIVATE_SETUP=1.

## Tests

`npm test` runs the public route, login, image upload, authenticated publish and gallery checks against a temporary directory.

## Blog publishing and SEO

Open `/dashboard/blog` and select **Add blog post**. Keep the post in Draft while writing and select **Publish changes** to save it privately. Choose Published when it is ready, then select **Publish changes** again.

- Supply a descriptive article title, named author, short summary, and body with paragraphs and H2 headings. Start a heading with `## ` and a subheading with `### `.
- Enter a unique lowercase slug with hyphens, a unique SEO title (up to 65 characters), and a unique meta description (up to 160 characters).
- Upload a relevant cover photo, describe it in the alt text, and select a related public page. The editor accepts PNG, JPEG or WebP up to 2 MB and crops the cover to 1200 × 630.
- Confirm that you checked facts, originality, usefulness and cover image rights before publishing.

The public blog is at `/blog`. Published posts have a canonical URL, social sharing metadata, BlogPosting structured data, and an entry in `/sitemap.xml`. Drafts are private. The empty blog landing page stays out of the sitemap and carries a noindex tag until the first post is published. Switch a published post to Draft to take it offline. Its slug remains reserved so it can return at the same address.

After publishing, use Google Search Console with the verified `www.likithasports.in` property to submit `https://www.likithasports.in/sitemap.xml` and inspect or request indexing of important article URLs. Check the Performance report for impressions, clicks and search queries. Publishing checks and sitemap inclusion support discovery. Google decides whether to index and how to rank each page.
