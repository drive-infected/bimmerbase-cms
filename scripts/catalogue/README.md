# Engine catalogue pilot

The pilot imports only the source-backed records in engine-pilot.json. Use a local PostgreSQL database or a dedicated staging database with the normal Strapi configuration.

```sh
NODE_ENV=catalogue-import npm run catalogue:engine-pilot -- --dry-run
NODE_ENV=catalogue-import npm run catalogue:engine-pilot -- --apply
NODE_ENV=catalogue-import npm run catalogue:engine-pilot -- --dry-run
```

Both modes boot Strapi, which may initialise or synchronise the database schema. Dry run skips writes to the pilot records. Apply upserts the pilot records in one transaction. The final report should show every row as unchanged. A missing model code is reported and the raw code remains available on the application. Run apply again after the model code is available to add the relation.

The family and engine store a technical designation and a stable catalogue key. An engine can have alternative designations from different documents. Bore, stroke and compression ratio belong to the engine when a source establishes them for that exact execution. Power and torque in the pilot belong to the application. Source links are required on each record. Month precision is preserved.

The pilot creates CMS collections for internal review. Public pages still read the established catalog. The historical types export is outside this manifest because its drive and date fields require re-extraction from the original tables before a production import.
