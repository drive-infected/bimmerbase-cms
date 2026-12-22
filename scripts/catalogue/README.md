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

## Configuring a generation

Archive pages and per-generation rules are defined in archive-sources.json.
In `generations`, list each page slug and its archive execution label, declare
the expected number of distinct type codes, and record any open cases.
The shared dictionaries map source labels for bodies, steering, drivetrain,
destination territories and engine families. An exact engine assignment needs
an expected source index and an existing engine key in the pilot manifest.
Generation order determines the cumulative import scopes.

```sh
python3 scripts/catalogue/extract-vehicle-types.py e46 > scripts/catalogue/e46-types.new.json
diff -u scripts/catalogue/e46-types.json scripts/catalogue/e46-types.new.json
NODE_ENV=catalogue-import npm run catalogue:engine-pilot -- --dry-run --e46
NODE_ENV=catalogue-import npm run catalogue:engine-pilot -- --apply --e46
```

The E46 scope covers 284 codes across nine source pages. Code 9252 is reported
separately as an incomplete archive row. Codes EL51 and EU51 are imported as
vehicle types. Their source engine index, M74D20U0, remains unresolved.

### Vehicle type reference data

- Bodies and destination markets have stable catalogue keys. The importer
  links each type to both, retaining the labels from the archive. A territory
  has a country or region scope. Europe remains a region.
- Steering remains an enum on the type. The archive's left and right values
  mean steering position. Countries and markets do not determine it.
- A production link connects a type to a factory and records its own source
  and period. A factory has its own key and country code for its location.
- A transmission link belongs to an engine application. This preserves the
  engine/gearbox pairing and records the source and period. Transmission keeps
  its manufacturer, model and gear count. Gearbox design is a separate field
  (for example, automated manual), allowing names such as SMG to remain
  designations rather than generic gearbox classes.

The source tables cover body, steering and destination territory. Plant lists
in their page headers refer to whole executions and cannot establish which
plant produced an individual type code. The pilot does not populate factory or
transmission links from those tables.

## Integrity and launch readiness

```sh
NODE_ENV=catalogue-import npm run catalogue:engine-pilot -- --audit --e46
```

The audit reports missing values for each field and dry-run differences for
the selected scope. It exits with an error if a required value is missing or
the current database differs from the selected manifest. Missing optional
values are counted for review. Strapi boots against the configured database,
so run it on the catalogue staging database.

A vehicle application can store a sourced power rating while the engine
identity is unresolved. EL51 and EU51 must each retain 85 kW and the original
index on the type. An unverified engine or family relation stays empty.
A transmission or factory assignment requires both target relations and a
source. Vehicle types require the normalized body and destination market.

Before switching the public catalogue, review these remaining areas:

| Area | Acceptance case |
|---|---|
| Series, generation, body execution, sales model and type | Link the actual entities and verify a model sold across body executions. The pilot still stores some of these labels as strings. |
| Engine identity and powertrain | Verify measurements with sources, an engine variant with market-specific ratings, and a multi-component powertrain. Pilot fields such as bore and stroke have sparse data. |
| Factory and gearbox | Import at least one type-specific source for each. Verify that an assembly plant is independent of the destination market and that an engine/gearbox pairing can be reproduced. |
| Trim, option and package rules | Verify standard and optional equipment, substitutions, exclusions, and region/date scope against a dated order guide. |
| Public API and frontend | Exercise both locales, navigation, search, old URLs, partial specs and errors against the new model. |
| Release | Load the full approved source manifest in staging, verify counts and constraints, check restoration and rehearse switching the public read path. |

### Regression checks

Run `node --test scripts/catalogue/catalogue.test.js` without a database.
The Catalogue integrity workflow also boots Strapi on an empty, disposable
PostgreSQL 16 service. It tests rollback with a temporary SQL constraint,
two concurrent imports, 1,095 unchanged records, decimal comparisons and
editor relations. Its synthetic measurements are test fixtures only.
Never run postgres-check.js against staging or production.

Use the largest imported scope for audit. Extra types or applications fail
the audit, including records from later waves. Missing legacy model codes
are listed separately even for linked types and do not block import.
A compatible editorial engine survives a family-only import. Conflicting
relations appear in dry-run conflicts and abort apply in the transaction.
Resolve conflicts against sources before retrying.

Before staging, back up the target database and verify restoration. Confirm
DATABASE_URL points to a dedicated database before booting Strapi. Refresh
and diff all 16 pages using the three extraction commands above. Check
527 types, 529 applications, seven absent periods and the E46 exceptions.
Inspect public permissions and routes before release. CI uses the checked-in
extracts and does not establish that the live archive is unchanged.
