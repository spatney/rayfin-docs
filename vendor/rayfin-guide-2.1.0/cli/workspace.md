---
sidebar_position: 46
---

# Pro workspaces

Pro commands are available without a CLI feature flag.
The target Fabric environment must support Pro workspace licensing and Fabric Apps on Pro.

## Create and deploy

Create only the project's workspace:

```bash
npx rayfin workspace create --type pro
```

The workspace name is `<project-id>-pro`.
Creation validates the app configuration, records the server-returned workspace ID, and verifies its logical Pro licensing.
It does not deploy an AppBackend, database, Functions, or static content.
Logical Pro does not prove a particular physical hosting placement.
Calling standalone creation again after it completes fails with `WORKSPACE_ALREADY_EXISTS`; use `up` instead.
An existing recorded target also prevents standalone creation when no workspace is marked active.

Deploy using that saved workspace, or create a missing workspace and deploy in one invocation:

```bash
npx rayfin up --type pro --yes
```

Existing workspace options and active records take precedence over creation.
An explicit type mismatch fails without renaming, replacing, or assigning capacity to the target.
Existing targets are checked for matching project, tenant, and licensing before the data build runs.
An existing Pro workspace is validated even when `--type` is omitted.
Pro never lists, chooses, starts, or assigns capacity.
Do not supply `--capacity-id` with Pro.
Standalone creation accepts no existing-workspace target options.

Only explicit Pro creation is implemented by this command.
Normal `up` without a type keeps its existing workspace-selection behavior.
Automatic license ranking and new Fabric, Premium, Trial, and Copilot Credits creation flows are not implemented.
PPU workspace support and unknown licensing modes are rejected rather than treated as Pro.
Ordinary deployments keep their existing behavior when an older server omits licensing metadata; explicit or recorded Pro targets never fall back to capacity assignment.

## Compatible apps

Pro requires:

- No enabled user-authored Functions, including dynamic-claims Functions.
- No enabled Rayfin Storage service.
- No anonymous grants in the generated data configuration.
- PostgreSQL when data is enabled: set `services.data.dialect: postgresql`.
- Protected static assets or explicitly embedded-only hosting.

For example:

```yaml
services:
  auth:
    enabled: true
    fabric:
      enabled: true
  data:
    enabled: true
    dialect: postgresql
  staticHosting:
    enabled: true
    folder: dist
    assetAccess: protected
```

The CLI does not migrate databases, change the dialect, silently protect a public app, or enforce database quotas.
Quota enforcement and final admission belong to the service.
Legacy `anonymousAccess: false` and an explicitly retained protected posture are recognized.
An unspecified new site's posture is not considered protected.
Backend connector Functions and static-hosting infrastructure are not treated as user-authored Functions or Rayfin Storage.

`--exclude-services` skips build/deployment phases, not runtime settings or compatibility validation.
Neither `--yes` nor `--force` bypasses restrictions.
Known configuration restrictions and an incompatible dialect fail before the data build runs.
Fix those errors first; only then does the CLI generate the current data payload and check its anonymous grants.
Detected restrictions use the order Functions, Storage, anonymous data, public sites, but build-derived errors are not included when configuration validation already failed.

## Recovery and state

Workspace and app checkpoints live in the existing `rayfin/.deployments.json`.
Keep this file so subsequent invocations can recover without provisioning a replacement.
Use the normal `up` engine for Pro deployment and recovery; Pro orchestration is not backported to the legacy engine.
Workspace-only records have no fabricated app ID, URL, credentials, or successful deployment timestamp.
Runtime coordinates are persisted before the frontend build; successful completion is recorded after deployment finishes.
Workspace renames retain the saved registry key and identity, including when another record uses the new display name.
`up list --json` keeps that stable key in `workspaceName` for both existing deployments and Pro records.
Switching to a workspace-only target clears the previous app's environment values and refreshes the detected frontend's `.env.local`; `--no-emit-env` explicitly leaves that frontend file unchanged.

After a later failure, rerun `up` with the same project and tenant.
Saved workspace and item IDs are reused and rechecked.
A single unfinished operation is selected when no conflicting workspace is active.
If unfinished work conflicts with the active workspace, or multiple unfinished operations exist for this project, untargeted `up` stops with `WORKSPACE_RECOVERY_CONFLICT`.
Select the intended workspace explicitly with `--workspace-id`, or reconcile the unfinished operation.
Explicit workspace options and ambient workspace targets still take precedence over this recovery check.
If a creation outcome is unknown and no ID was saved, stop and reconcile it using the service's request IDs.
An uncertain app-creation response reports `ITEM_CREATE_OUTCOME_UNKNOWN`; this is not a definitive Pro-availability denial and must not be blindly retried.
Do not retry creation blindly, delete the checkpoint, switch license types, or adopt a resource by name.
If saving a returned ID fails, the error includes that ID so it can be recorded before retrying.

Local operations use `rayfin/.deployments.json.lock`.
Wait for an overlapping operation to finish.
After an interrupted process, confirm that it has stopped before removing only the lock file; preserve the registry.
Cancellation also interrupts workspace-verification retry waits and releases the local lock while retaining acknowledged IDs.
This guard does not promise exactly-once creation across machines.

## Server rollout availability

The CLI can be installed before the target environment enables Fabric Apps on Pro.
If the service returns `UnsupportedCapacitySKU` or `FeatureNotAvailable`, the command fails with `PRO_NOT_AVAILABLE`, preserves safe API diagnostics, and explains how to retry.
It does not start a trial, assign capacity, change license type, or claim a successful deployment.
A workspace may already have been created; its saved ID and creation notice are retained.
After server support becomes available, rerun `up` to reuse it.

If the service cannot report Pro licensing metadata, verification fails safely while retaining any acknowledged workspace ID.
No error is treated as permission to omit the licensing request and retry creation.

## Preview and output

Both commands accept `--output interactive`, `--output plain`, and `--output json`, with `--json` as an alias.
Output flags work before or after the command.
JSON emits one object; `--verbose` cannot be combined with JSON.
Non-interactive runs do not prompt.

Pro output uses `status: "succeeded"`, `command`, `requestedType`, `selectedType`, and `selectionSource`.
Ordinary non-Pro `up` invocations retain their existing JSON envelopes, including `status: "success"` and `status: "dry-run"`.
Creation adds `workspace` and `assignment: { "model": "pro" }`.
`up` adds actual returned resource IDs and an app URL when hosting produced one.
Unavailable child-resource IDs are omitted, not invented.
Reuse without a type reports `requestedType: null`, `selectionSource: "existing"`, and `workspace.created: false`.

Failures use `status: "failed"` and `error.code`, `message`, and `recoveryHint`.
Compatibility failures also include ordered `error.details`; service failures retain available safe structured `error.api` diagnostics.
Failures and cancellations retain warnings and notices about completed side effects, such as a saved environment backup or a workspace already created.
An acknowledged workspace creation is reported even if its verification or the subsequent app deployment fails.
Failures do not include success-shaped workspace, resource, or app URL fields.
Pre-selection failures have `selectedType: null`.

`--dry-run` never builds, imports schema modules, writes files, enrolls licenses, or mutates cloud resources.
Existing targets may require authentication and read-only metadata checks.
When current data permissions cannot be verified read-only, the preview fails with `PRO_DATA_PREVIEW_UNVERIFIED` rather than using stale generated files.
Viable previews use `status: "succeeded"`, `dryRun: true`, `admissionChecked: false`, and `plannedOperations`, with no created-resource claims.
Cancellation uses `status: "cancelled"` and retains checkpoints.

Exit codes are `0` for success or a viable preview, `1` for failure, and `2` for cancellation.
