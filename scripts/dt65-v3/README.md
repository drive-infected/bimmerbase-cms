# DT65 · isolated bilingual review

Run from the CMS root on Linux with Node 22 as a non-root user.

```sh
npm ci
npm install --no-save --package-lock=false embedded-postgres@19.0.0-beta.20
cd scripts/dt65-v3
npm install --prefix review
DT65_BUILD="$PWD/review" node run.mjs dt65-report.json
```

Omit DT65_BUILD for just the database and HTTP tests. The build path must refer to a trusted checkout of the review app. Serve review/out as a static directory to inspect the Next.js export. The private review site also carries a PDF summary, static HTML without hydration and an archive of the previous report.

run.mjs creates a temporary project using the CMS dependencies, random credentials, an ephemeral PostgreSQL instance and the repository's database, server and admin config. Do not point this fixture at an existing CMS. The process tears down its test servers and temporary data.

schema.js and fixture.js describe a single model code. The import creates 41 records including 12 sources, five field-level facts and nine citations. See [the audit](../catalogue-audit/README.md). A separate i18n document contains the two language summaries. The Italy reference is deliberately kept outside the Russian specification. The current source snapshot only supports gearbox observation in May 2002, indirect assembly evidence and allocated VIN counts.

verify.js checks the imported graph, idempotence, updates, rejection cases and rollback. edge-tests.js runs synthetic combinations, self-relations and technical updates within a rolled-back transaction. rest.js exposes a read-only loopback route during this test only. It checks RU and EN data parity, differing summaries and 400/404 responses. The optional Next build reads that endpoint while Strapi runs.

This is a pilot. The read route assumes an isolated data set, uses a fixed populate graph and has no production authorisation or publication policy. Do not transplant it into a public app. The review pages currently target this one application only. Before scaling, test intervals, multiple valid applications, missing fields, localisation, source provenance and compatibility with existing URLs.
