# Family Tree

Maintain the existing Polish family-tree application and stable genealogy IDs.

- UI/domain code is in `app/`; server code is in `server/`.
- Build with `npm ci && npm run build`; validate with `npm test && npm run check`.
- Never commit real family records, photographs, exports, private research,
  credentials or `private/` files. Tests must use synthetic records.
- Preserve the DB binding and authentication configuration of existing sites.
- Production is released through the tagged GitHub Release workflow and its
  configured environment controls. A normal main push is not a production release.
- Keep code rollback separate from D1 recovery. Never replay `db/legacy` against
  an existing database; new forward migrations belong in `db/migrations`.
- Version comes from package.json. Generated build files and generated modules
  are ignored and must not be edited or committed as source.
- Follow docs/CLOUDFLARE.md and docs/RELEASING.md for cutover and operations.
