# Local trip slab and performance update

- Local packages: 4, 6, 8, 10 hours. Existing 12-hour prices and included kilometres migrate to 10-hour fields, only when new fields are missing. Existing bookings/invoices are not rewritten. Review migrated prices in Admin > Rate Card before accepting new bookings. Unconfigured prices remain on request.
- Original PNGs, uploads, environment and repository metadata retained. 22 bundled photographic WebP variants: 50.57 MB to 2.91 MB combined for equivalent asset requests. This is not a measured page-load timing.
- Lazy loading, asynchronous image decoding, font preconnect, shared in-flight site-content request, lean fleet reads and throttled fleet maintenance.
- Run `npm ci` and `npm run build` using your normal environment, then deploy. First fleet request migrates the database fields. Back up the database before deployment.

Validation: 106 JS/JSX/MJS source files parsed without syntax errors; git diff --check passed. Dependency installation could not complete in this environment, so production build and live database migration were not tested. The original archive contains a private .env.local; keep this archive private.
