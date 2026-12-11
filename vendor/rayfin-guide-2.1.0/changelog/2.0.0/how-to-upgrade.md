---
sidebar_position: 2
---

# How to upgrade to 2.0

Upgrade an existing Rayfin 1.x application by changing its dependencies, client wiring, and affected call sites together.
This guide targets the exact release `2.0.0`.

Read the [2.0.0 changelog](./index.md) before starting.
Use the installed target packages' documentation and `.d.ts` files as the final API authority.

## Before you start

Work on an isolated branch and record the results of your existing local checks.
Inventory all frontend, shared, server, Functions, and embedded-host workspaces, including generated client wiring, scripts, mocks, and agent configuration.
Preserve unrelated work and use your application's existing package manager and lockfile.
The npm commands here are for npm applications, not instructions to change package managers.

Confirm the exact target is accessible in your configured registry:

```bash
npm view @microsoft/rayfin-client@2.0.0 version
```

Check every participating package, including `@microsoft/fabric-user-data-functions` if the app uses Functions.
Pin participating Rayfin packages to the exact version, not `latest`, `experimental`, a caret range, or a mixture of prereleases.
Companion packages outside the Rayfin release train must satisfy their own compatibility contracts; do not assume every package shares Rayfin's version number.
If a required package is unavailable, stop and report it rather than silently selecting a different version or registry.

## Upgrade sequence

1. Update the used SDK, CLI, docs/MCP, connector runtime, and companion packages as one compatible set.
   Include the Functions worker and runtime SDK dependencies, not just `@microsoft/rayfin-functions`.
1. Replace historical client constructors with `RayfinClient.create(...)`, one explicit auth adapter, and the service factories the app already needs.
   Preserve configuration precedence, protected hosting handoff, auth options, connector runtimes, and token rotation.
1. Update data selections and consumers for projected reads and partial mutation results.
   Use returned `.select(...)` builders and merge partial updates instead of replacing complete UI rows.
1. Fix affected public import paths, existing Storage paths, existing connector contracts, and local-dev integration.
   Regenerate artifacts through the application's actual generators.
1. Check the resolved dependency graph and run existing local type-checks, tests, lint, shared/Functions builds, and production builds.
   Separate pre-existing failures from migration failures.

The installed client's migration reference contains browser, supplied-token, connector, and custom-factory examples:

```bash
npx rayfin docs get --id rayfin-client:migration-v2.md
```

Client composition itself requires no database migration or backend route change.
Do not change entity schemas or policies merely to make corrected result types compile.

## Keep deployment separate

Do not run `rayfin init`, re-scaffold, or copy a new template over your application.
Do not enable new features as part of a compatibility upgrade.

Local validation must not provision resources, deploy, apply declarations, repair schemas, change identities or permissions, or delete resources.
Inspect scripts before running them: `rayfin dev` uses remote resources in the default Fabric workflow.
Storage and connector applies can also change remote state.

After local checks pass, review the diff and remaining service compatibility requirements.
Then separately approve deployment and cloud verification in the intended environment.
Package installation alone does not verify Fabric sign-in, connector execution, or backend rollout.

## Copyable upgrade prompt

Copy this entire prompt into your coding agent from the root of your application repository.
It asks the agent to implement the migration, not just describe a plan.
It targets `2.0.0`; do not use it to silently substitute a beta if the final release is unavailable.

```text
Upgrade this existing Rayfin 1.x application to the exact release 2.0.0.
Inspect the repository, implement the necessary dependency and source changes,
and validate the application. Do not stop at an upgrade plan.
This is a compatibility migration, not an application rewrite or a request
to adopt every new feature.

NON-NEGOTIABLE BOUNDARIES

- Preserve existing behavior, UI, business logic, data, permissions, auth modes,
  deployment targets, environment-variable names, and supported execution paths.
- Do not add capabilities the app does not already use, including telemetry,
  dynamic claims, Storage, Functions, or new connectors.
- Do not deploy, provision resources, apply schema/storage/connector changes,
  rotate credentials, change app identities, request new permissions, or delete
  cloud resources.
- Do not run rayfin up, service apply/repair commands, or rayfin dev as an
  assumed local-only validation step. Some development commands use remote
  resources. Report cloud verification that requires my approval instead.
- Do not run rayfin init, re-scaffold, overwrite authored files with a new
  template, or copy a new Universal App over the existing project.
- Preserve unrelated and uncommitted changes. Do not reset the repository,
  commit, or open a pull request unless I ask.
- Follow repository instructions and the existing package manager, lockfile,
  workspace, and script conventions. Use Rush where the repository requires it.
- Never print tokens, credentials, connection strings, private configuration,
  or user claims.
- Do not conceal migration problems with any, unsafe casts, @ts-ignore, new
  skipLibCheck settings, SDK-internal source aliases, fake compatibility
  wrappers, weakened tests, or swallowed errors.
- Make reasonable implementation decisions within these boundaries. Ask only
  for genuine behavioral decisions, destructive changes, missing access, or
  unresolved service compatibility requirements.

1. INVENTORY THE ACTUAL APPLICATION

Read relevant AGENTS.md files, manifests, workspace configuration, scripts,
lockfiles, TypeScript/Vite configuration, and Rayfin declarations before editing.
Identify frontend, shared, model, Functions, server/SSR, local scripts, tests,
and embedded-host workspaces. Do not assume the Universal App layout.

Find every direct dependency/import involving @microsoft/rayfin-*,
@microsoft/fabric-user-data-functions, @microsoft/fabric-embedded-host,
connector marker/runtime packages, CLI/MCP specs in scripts and agent config,
and app-owned wrappers, generated files, query builders, tests, and mocks.
Record used services and how each browser, server, worker, embedded, and local
script client authenticates. Preserve caller-scoped versus app-identity access.
Run useful existing local baseline checks when feasible.

2. PIN ONE COORDINATED RELEASE

Set participating Rayfin package versions to the exact string "2.0.0".
Do not finish with latest, experimental, preview, alpha/beta versions, or
caret/tilde ranges. Do not upgrade unrelated third-party libraries.
Check exact-version registry metadata before changing uncertain packages.
If a required package is missing or inaccessible, report the package,
configured registry, and failure. Do not substitute another version, use a
local source build, or change registry/auth configuration. Do not expose
registry credentials.

Update only used packages or dependencies required by existing capabilities.
Coordinate CLI, installed guide/docs/MCP packages, SDKs, connector runtimes,
local-dev, and auth/embedding companions. Do not add private tools-common.
Do not assume unrelated capability packs share Rayfin's version number;
inspect their peer/dependency contracts and change them only when necessary.

If Functions is used, explicitly update @microsoft/fabric-user-data-functions
in its workspace. Updating frontend @microsoft/rayfin-functions does not
upgrade the worker. Coordinate worker, frontend, shared workspaces, and their
runtime copies of client/data/core/lib. Preserve dependency placement.
Update the existing lockfile through the package manager; do not delete it
or use blanket overrides. Inspect the graph before a narrowly justified override.

Check installed target Node/TypeScript engine and peer requirements, honoring
stricter app constraints. Core accepts TypeScript ^5.7.2 || ^6.0.2.
Do not force a TypeScript 6 or Vite upgrade if already compatible.
Use installed target docs, export maps, and .d.ts files as the final authority,
not main, old generated instructions, or the latest website.
Use the app-local CLI, not an unrelated global CLI or downloaded latest.

3. REPLACE HISTORICAL CLIENT CONSTRUCTION WITH COMPOSITION

Find default client imports, new RayfinClient, RayfinServerClient,
ConnectorsRayfinClient, ExtendableRayfinClient, RayfinClientBase, client
experimental imports, and protected-transport subclasses.
Migrate them to named RayfinClient.create with exactly one auth adapter and
the services each client needs:

- RayfinClient.create and suppliedToken: @microsoft/rayfin-client.
- browserSession: @microsoft/rayfin-auth.
- dataService<AppSchema>(): @microsoft/rayfin-data.
- functionsService<AppFunctionsSchema>(): @microsoft/rayfin-functions.
- connectorsService<AppConnectorsSchema>({ configs, runtime, ... }):
  @microsoft/rayfin-connectors.
- storageService<AppStorageSchema>(): @microsoft/rayfin-storage.

Use real generated schemas and infer app-client types with
ReturnType<typeof createClient> or the equivalent existing factory.
Do not pass dummy runtime schemas or fabricate service-result intersections.
Move EntitySchema/TypedDataClients, FunctionsSchema, and connector types
to their capability-owning packages.

Resolve configuration before synchronous construction. Preserve runtime-config
precedence, public key, transport options, provider wiring, backend URL, and
Functions routing. Require a defined string baseUrl and nonblank publishableKey.
Intentional same-origin routing uses baseUrl: ''. Do not treat it as missing.
Remove useProxy rather than moving it into an adapter.

Move top-level browser options into browserSession:
authStorage -> storage; preserve persistSession, autoRefreshToken, multiTabSync.
Keep values and Fabric/provider integration. Do not replace protected
interactive browser auth with anonymous/supplied-token auth to make it compile.
Preserve protected static-hosting handoff; a bearer token does not replace
the hosting session.

For server/external tokens use suppliedToken({ accessToken: ... }), preserving
per-request acquisition and rotation. Do not create a browser session on the
server. suppliedToken exposes no managed client.auth.
For custom refresh/exhaustion hooks follow the target synchronous custom-auth
factory contract; do not invent options on shipped adapters.

Replace protected-transport subclasses with synchronous service factories
receiving shared transport/lifecycle. Register synchronous cleanup.
Dispose at the owning application scope, not after each call or normal render.
dispose is not sign-out, token revocation, or universal request cancellation.
Use canonical exported error classes and structural test contracts.

4. PRESERVE EXISTING CONNECTOR SEMANTICS

Only if connectors are used: supply exhaustive configs keyed by generated
connector names, and register required connector-owned runtimes under the same
names, including Arrow decoders. Preserve auth, operations, targets, consent,
connection handling, and error propagation. Do not create a second transport.

The composed adapter defaults to standalone even in Node. Local CLI scripts
that relied on Node auto-detection must explicitly select host: { type: 'cli' }
where supported. Keep deployed Node apps on their proper standalone path.
Do not infer embedded-host context from an iframe or the absence of window.
Inspect target docs for lower-level createConnectorsApi callers.

Keep source declarations under top-level connectors in rayfin.yml.
Remove obsolete services.connectors.enabled where applicable; it is separate
from the client's services.connectors registration. Update app-owned generators
so obsolete wiring is not regenerated.

Do not add/recreate connectors for a dependency upgrade.
Report persisted-config/backend changes without applying them remotely.
For existing Fabric IQ MCP preview integration follow the exact wrapper and
operation contract, including explicit artifact/history arguments where required.
Do not assume earlier direct .ask(...) calls remain valid.

5. CORRECT DATA SELECTION AND MUTATION ASSUMPTIONS

Apply to app, server/Functions, connector, shared, test, and UI code.
- Explicitly select needed fields. Default app-data findMany/findFirst/findById
  no longer promise full entities. Do not indiscriminately select everything.
- Retain the builder returned by .select(...); it does not mutate an old alias.
- App-data array relationships use children[].name; objects use parent.name.
  Do not mechanically apply app-data syntax to connector queries.
- Handle projected, paginated, dynamic-selection, nullable, Date | string,
  and boolean-wire-string results without unsafe assertions.
- Create/update results contain guaranteed returned fields; delete returns the
  key; upsert branches can differ. Merge partial updates into UI rows or re-read.
- Remove unknown mutation keys and supply concrete relationship reference keys.
  Relationship arrays are not nested writes. Use the existing nullable
  foreign-key contract when clearing a relationship.
- Preserve connector read-only/CRUD restrictions, keys, and dialect behavior.
- Custom query-builder subclasses must use documented projection-safe
  cloning/member hooks rather than casting back to full entities.

Do not change schemas, types, nullability, policies, or primary keys to suppress
errors from corrected result types. Client convergence needs no database
migration. Escalate genuinely required schema changes separately.

6. UPDATE OTHER AFFECTED EXISTING INTEGRATIONS

Imports: replace core /decorators with root imports; client /experimental
with root composition. Verify other old subpaths against target export maps.
Tool-level core analysis/schema consumers use /_internal/analysis and
/_internal/schema, not new internal shortcuts in application code.

Storage, only if used: move storage declarations/helpers from core's old
experimental exports to root. Do not relocate unrelated experimental symbols.
Replace operation prefix options with relative object paths/directory list
overloads. Preserve owner fields, policies, metadata, pagination, cancellation,
and upload/download behavior. Do not run storage init or recreate declarations.

Vite/local-dev, only if used: keep @microsoft/rayfin-local-dev/vite.
Replace any @microsoft/rayfin-local-dev/experimental/vite imports with
@microsoft/rayfin-local-dev/vite; the experimental path is no longer exported.
Preserve proxy/backend/local
Functions routing and understand functionsBaseUrl before changing it.
Retain TC39 decorators, not legacy experimentalDecorators. Do not route failed
local Functions requests silently to deployed Functions.

Functions, only if used: regenerate metadata/types and build the actual worker
workspace. Preserve context injection, audiences, typed secrets, generated
inputs, and shared model types. Import RayfinContext from
@microsoft/fabric-user-data-functions, not the frontend functions package.
Coordinate metadata/worker compatibility; do not hand-edit generated metadata
to bypass checks. Inspect host.json and target bundle guidance. Preview and
stable extension bundles have separate compatibility floors; do not silently
switch channels or overwrite unrelated host settings. Do not add SQL,
audiences, provider SQL, or callback capabilities as an upgrade side effect.

Existing dynamic claims/telemetry: follow target contracts, preserve existing
opt-ins, and report separate service rollout requirements. Never disable
telemetry and deploy as a workaround; that can delete its resource and data.

Regenerate artifacts through actual app generators. If an app-owned bootstrap
lacks a generator, make the smallest justified edit and explain ownership.
Do not rely on generators available only in the Rayfin source monorepo.
Update directly related app instructions/scripts for reproducibility.

7. VALIDATE DEPENDENCIES AND BEHAVIOR

Check installed versions and physical resolution paths from every consuming
workspace, not just the root. Adapt these npm diagnostics to the actual app:

npm ls @microsoft/fabric-user-data-functions @microsoft/rayfin-client @microsoft/rayfin-data @microsoft/rayfin-core --all
npm explain @microsoft/rayfin-data
node --input-type=module -e "console.log(import.meta.resolve('@microsoft/rayfin-data'))"

Include frontend, shared, server, and Functions workspaces and the resolved
CLI version. Ensure incompatible 1.x/prerelease contracts do not cross
client/shared/worker boundaries. Multiple physical copies alone are not failure.
For GraphQLEntityClient incompatibility, TS2345, or missing bindPublicOperations,
inspect mixed dependency resolution before modifying application types.
A passing frontend build does not prove worker compatibility.
Do not use skipLibCheck, casts, or package-source aliases to hide duplicates.

Run existing local type-checks, tests, lint, production builds, and actual
shared/model/Functions builds in dependency order. Inspect scripts first.
Do not run authenticated/cloud-mutating E2E scripts without approval.

Add focused regression coverage for affected app-owned code:
browser sign-in/session restore/refresh/sign-out/errors; supplied-token and
server/worker access; projections/relationships/partial UI updates; connector
runtime decoding/consent/errors; Functions arguments/context/shared typing;
existing Storage/local routing; and client shutdown ownership where changed.
Use safe local mocks. Do not weaken/delete failing tests.
Separate pre-existing failures and explicitly state unverified Fabric behavior.

8. REPORT COMPLETION

Report the exact target, dependencies/workspaces (including worker), meaningful
source/config changes, confirmation no new capabilities were enabled, exact
validation commands/results, resolved dependency checks, pre-existing failures,
blocked packages, incompatible packs, and unverified runtime behavior.
Separate remaining manual/approved deployment or persisted-connector migration
steps from performed work.
Do not claim completion while a required workspace fails, resolves incompatible
packages, or has an unresolved contract. Do not claim deployment, backend
availability, or cloud verification unless separately approved and completed.
```
