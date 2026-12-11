---
sidebar_position: 1
sidebar_label: 2.0.0
---

# Rayfin 2.0.0

Rayfin 2.0 introduces explicit application-client composition, data types that reflect the fields actually returned, and clearer package entrypoints.
Existing 1.x applications need a coordinated dependency and source upgrade, not just a version bump.
Start with [How to upgrade to 2.0](./how-to-upgrade.md).

These notes describe the 2.0 migration and feature set.
Check exact package availability before upgrading; prerelease packages are not interchangeable with `2.0.0`.
Fabric features can require separate service enablement, and experimental connector packages do not imply that new connector authoring is available.
Host services are versioned independently from the npm packages.

## Breaking changes

### Compose the application client explicitly

Replace the default client import and constructors with the named `RayfinClient.create(...)` API.
Choose one auth adapter and register only the services your application uses.

| Before | In 2.0 |
| --- | --- |
| Default import and `new RayfinClient(...)` | Named `RayfinClient` import and `RayfinClient.create(...)` |
| `RayfinServerClient` | `RayfinClient.create(...)` with `suppliedToken(...)` |
| `ConnectorsRayfinClient` | Register `connectorsService<Schema>({ configs, runtime })` |
| `ExtendableRayfinClient`, `RayfinClientBase`, or protected-transport subclasses | Synchronous custom service factories |
| Implicit capabilities | Explicit `dataService`, `functionsService`, `connectorsService`, and/or `storageService` registration |
| Top-level browser auth options | Options passed to `browserSession(...)` |
| Capability/schema types imported from the client | Types imported from their owning packages |
| `useProxy: true` and an omitted URL | Remove `useProxy`; use `baseUrl: ''` explicitly for same-origin routing |

Services share one authenticated transport.
Browser sessions use `browserSession()` from `@microsoft/rayfin-auth`; externally managed tokens use `suppliedToken()` from `@microsoft/rayfin-client`.
Supply an explicit string `baseUrl` and a nonblank `publishableKey`.
Keep connector config maps and connector-owned runtimes, including required decoders.
The composed connector adapter defaults to standalone even in Node; local CLI scripts that require CLI middleware must explicitly select `host: { type: 'cli' }`.

`client.dispose()` stops admission of new transport requests and runs registered cleanup.
It is not sign-out, token revocation, or cancellation of every in-flight operation.

Upgrade frontend, shared code, generated wiring, and the Functions worker together.
Updating `@microsoft/rayfin-functions` alone does not upgrade `@microsoft/fabric-user-data-functions`.
Client composition itself does not require a database migration or backend route change.

See the [client SDK reference](/docs/ts-sdk/rayfin-client).
Retrieve the installed package's full migration examples with `npx rayfin docs get --id rayfin-client:migration-v2.md`.

### Data results reflect their selections

GraphQL-backed data and connector results no longer promise complete entities when only selected fields were requested.
Projection types survive filtering, ordering, pagination, and `findFirst`.

- App-data reads without a selection, including `findMany`, `findFirst`, and `findById`, are typed as primary-key-only.
  Connector defaults differ and conservatively expose partial scalar fields.
- Retain the builder returned by `.select(...)`; selecting fields does not mutate an earlier retained alias.
- App-data relationship selections require scalar leaves: `children[].name` for arrays and `parent.name` for objects.
  Do not mechanically apply this syntax to connectors, whose relationship cardinality comes from metadata.
- Dynamic selection arrays can produce optional fields; handle nullability and `Date | string` or boolean wire values where required.
- Create/update results contain only guaranteed returned fields, delete returns the key, and upsert can return different create/update shapes.
  Merge partial update results into existing UI rows or explicitly re-read the fields you need.
- Unknown mutation fields are rejected, relationship references require concrete keys, and relationship arrays are not nested writes.

Do not change entity schemas or weaken TypeScript checks to work around these corrected types.
See the [data SDK reference](/docs/ts-sdk/rayfin-data).

### Supported package imports change

Explicit export maps distinguish supported application APIs from internal tooling.
Undeclared deep imports are not supported contracts.

| Historical import | Replacement |
| --- | --- |
| `@microsoft/rayfin-core/decorators` | `@microsoft/rayfin-core` |
| Core experimental storage exports | Root exports from `@microsoft/rayfin-core` |
| `@microsoft/rayfin-client/experimental` | Root client API and capability-owned factories |
| `@microsoft/rayfin-local-dev/experimental/vite` | `@microsoft/rayfin-local-dev/vite` |

Core analysis/schema entrypoints move to `/_internal/analysis` and `/_internal/schema`; these remain internal tooling, not stable Builder APIs.
Other historical subpaths must be checked against the installed package's export map.
Core supports TypeScript `^5.7.2 || ^6.0.2`.
Keep TC39 decorators; do not switch to legacy `experimentalDecorators`.

### Storage paths and imports

Import `blob`, `StorageObject`, `ContentTypes`, `bytes`, `kb`, `mb`, and `gb` from the root of `@microsoft/rayfin-core`, not its old experimental storage exports.
Register `storageService<Schema>()` on a composed client.

The separate operation `prefix` option is removed.
Use full relative object paths for upload/download/delete and the directory-path list overload.
Preserve ownership fields, policies, metadata, pagination, and cancellation when migrating.

## New capabilities and improvements

### Authentication and dynamic claims

Apps can declare one `udf.authClaims(...)` provider and generate a shared claims declaration and runtime contract.
Providers return at most eight required scalar claims and fail token issuance closed on errors or invalid output.
Use `ctx.denySignIn(...)` to deliberately refuse sign-in.
SDK errors distinguish sign-in denial, unavailable providers, provider failures, and invalid output.

`client.auth.getClaims()` exposes validated claims without exposing the token.
Browser token claims are strings, including claims declared as numbers or booleans; Functions `ctx.getClaims()` uses the declared contract types.
Auth also gains proactive refresh and more reliable multi-tab recovery.
Expired access tokens are no longer reported as authenticated.

Dynamic claims require app configuration and backend enablement.
Provider SQL is separately gated and does not run under `rayfin dev`.
See [Dynamic auth claims](../../auth/dynamic-claims.md) for configuration, errors, and current SQL limitations.

### Application observability

`@microsoft/rayfin-telemetry/browser` provides `initTelemetry(...)`, backed by OpenTelemetry and the application's allocated Application Insights connection string.
The supported integration is the browser initializer and OpenTelemetry, not `client.telemetry.emit`.

Telemetry commands are available without an experimental feature flag.
Collection remains opt-in through `services.telemetry.enabled` and requires service-side enablement.
Queries target the application's Application Insights resource rather than its backing Log Analytics workspace.

Disabling telemetry and deploying deletes the allocated observability resource and its existing data.
Do not disable it as an upgrade workaround.
See [Telemetry](../../cli/telemetry/index.md) and [Observability](/docs/ts-sdk/rayfin-telemetry).

### Functions

Functions gain caller identity through `ctx.user.id`, typed claims through `ctx.getClaims()`, custom connection audiences, and a parameterized SQL capability.
Raw SQL runs as the app and bypasses entity policies; it is not a replacement for caller-scoped `getDataClient()`.
SQL and secret callback capabilities depend on backend support.

Generated metadata and worker runtime versions must be compatible.
Build and check the actual Functions workspace as well as the frontend.
See [Functions](../../functions/index.md), [Connections](../../functions/connections/index.md), and [Secrets](../../functions/secrets.md).

### Connectors

Connection-backed connectors gain typed status/consent/provisioning APIs and errors that retain consent URLs, service codes, and retry guidance.
Authentication and runtime registration remain connector-specific.

Fabric IQ MCP supports delegated, itemless integration through its connector-owned client wrapper, subject to backend availability.
Its `ask` API requires explicit artifact and history arguments; the generated marker is not a direct chat API.

See [Connectors](../../cli/connectors/index.md) for supported authoring workflows.

### Storage, deployment, and development

- `rayfin storage init` adds Storage to a compatible existing npm app without deploying.
  It preserves authored files and supports previewing local changes.
  See [Storage](../../storage/index.md).
- Storage remains remote-only in the default Fabric development flow.
  `rayfin dev` can apply enabled declarations to remote resources; it is not a local-only upgrade check.
- Deployment checks app identity and connector access.
  Taking over an app identity requires explicit `--allow-takeover` consent; `--yes` alone is not consent.
- Unchanged static applications can skip uploading identical content.
- Universal App templates and capability wiring use composed clients and preserve unreturned fields during CRUD updates.
- Schema drift reporting distinguishes repairable, blocking, and out-of-scope differences.
  Repair remains service-controlled, applies to supported SQL Server app data, and is not a general connector migration tool.

### Versioned documentation

Guide and SDK documentation can be discovered through installed packages, the CLI, and MCP.
Use the installed target release's documentation and TypeScript declarations as the authority for an upgrade, rather than assuming the latest website matches your dependencies.

## Upgrade an existing app

Follow [How to upgrade to 2.0](./how-to-upgrade.md) for the coordinated workflow and coding-agent prompt.
Keep existing capabilities, permissions, authentication modes, data, and deployment targets unchanged.
Adopting new 2.0 capabilities is separate from making an existing app compatible.
