# DT65 · isolated catalogue pilot

Run from the CMS root on Linux as a non-root user with Node 22 and npm.

```sh
npm ci
npm install --no-save --package-lock=false embedded-postgres@19.0.0-beta.20
node scripts/dt65-v2/run.mjs dt65-result.json
```

The runner creates a temporary Strapi project using the CMS dependencies and server, admin and database configs. It generates its own schemas, runs an ephemeral PostgreSQL cluster on loopback and deletes the disposable project after the run. No HTTP endpoints, credentials or cloud uploads are required. DT65_EMBEDDED_POSTGRES optionally points to an installed module entry point.

- schema.js describes the pilot content types, inverse relations and components.
- fixture.js contains a single vehicle code with evidence links. A catalogue observation in May 2002 does not establish full production coverage. The plant assignment is indirect. VIN allocations are distinct from official production totals.
- verify.js imports in dependency order via the Strapi document service, reads the graph, checks reverse links, repeats the import and exercises transaction rollback.
- validate.js checks fixture integrity and consistency. Geometry and power tolerances are pilot settings.
- edge-tests.js checks synthetic combinations, engine variants, TU and unknown gearboxes inside a transaction that always rolls back.

The JSON contains the data read back and the run results. This is an isolated spike. It does not change the production schema or implement a production migration. Source links document editorial evidence, not automatic historical verification. The fixture importer expects dependency order, updates supplied fields and does not remove missing records. Before scaling, resolve validity intervals, partial evidence, field-level provenance, localisation and legacy frontend compatibility. Leave existing engine_versions reads intact until the replacement API is tested.
