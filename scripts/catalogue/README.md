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

## E38 source import

The E38 extension contains only the 70 vehicle types on the five named archive pages.
The month fields stay empty when the archive period is missing. The German values
and the exact variant page are retained for review.

Refresh the extract and inspect the diff before applying it:

```sh
python3 scripts/catalogue/extract-vehicle-types.py e38 > scripts/catalogue/e38-types.new.json
diff -u scripts/catalogue/e38-types.json scripts/catalogue/e38-types.new.json
NODE_ENV=catalogue-import npm run catalogue:engine-pilot -- --dry-run --e38
NODE_ENV=catalogue-import npm run catalogue:engine-pilot -- --apply --e38
```

The E38 run includes the initial pilot. It adds a vehicle-type relation to each
E38 application. The records for GE01 and GE91 use the exact engine from the
archive. The remaining E38 applications carry a verified family mapping and
the original index. The importer retains an engine relation already verified by
an editor when the manifest carries a family only.

## E39 source import

The E39 scope imports both documented body styles and includes E38. The three
M5 type codes use S62B50, identified by BMW Classic. Other E39 applications
retain the family and source index until their exact execution is confirmed.

```sh
python3 scripts/catalogue/extract-vehicle-types.py e39 > scripts/catalogue/e39-types.new.json
diff -u scripts/catalogue/e39-types.json scripts/catalogue/e39-types.new.json
NODE_ENV=catalogue-import npm run catalogue:engine-pilot -- --dry-run --e39
NODE_ENV=catalogue-import npm run catalogue:engine-pilot -- --apply --e39
```
