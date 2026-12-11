---
sidebar_position: 5
---

# Typing connector invoke JSON output

TypeScript tools that run `npx rayfin connector invoke --json` and parse its stdout can import the stable envelope types from `@microsoft/rayfin-cli` instead of copying the shape.
The types version with the CLI.

The previous `@microsoft/rayfin-cli/json` and `@microsoft/rayfin-cli/experimental/json` imports have been removed.
This is an intentional breaking import migration; replace either path with a whole-statement `import type` from the package root.
The command's JSON output is unchanged.
Consumers should tolerate additional fields and unknown connector error categories.

Always use `import type { ... } from '@microsoft/rayfin-cli'`, not inline `import { type ... }`.
The whole-statement form is erased from JavaScript with or without `verbatimModuleSyntax`.
The inline form can retain an empty runtime import when `verbatimModuleSyntax` is enabled, which initializes the CLI.
The root declarations also reference Commander; the root import is not a dependency-free declaration entry point.

- `ConnectorInvokeJsonEnvelope` is the union of `ConnectorInvokeJsonSuccess` and `ConnectorInvokeJsonError`; narrow on `status`.
- A success is either complete (`ConnectorInvokeJsonCompleteSuccess`) or, when the result was too large to print, truncated (`ConnectorInvokeJsonTruncatedSuccess`); narrow on `outputTruncated` before using `output`.
- A truncated result's full copy is in `outputFile`, unless the CLI could not write it, in which case only the preview exists.
- `connectorError` is a `ConnectorInvokeJsonConnectorError`: every field is a string, empty fields are omitted, and there is no `recoveryHint`.
- `connectorError.category` is usually a `ConnectorInvokeJsonErrorCategory` (`network`, `api`, `query`, `overflow`, or `unknown`), but a connector that has not adopted the shared error contract can report another value, so keep a fallback branch.

```ts
import { readFileSync } from 'node:fs';
import type { ConnectorInvokeJsonEnvelope } from '@microsoft/rayfin-cli';

const result = JSON.parse(stdout) as ConnectorInvokeJsonEnvelope;
if (result.status === 'error') {
  throw new Error(result.error);
}
let data: unknown;
if (!result.outputTruncated) {
  data = result.output;
} else if (result.outputFile) {
  data = JSON.parse(readFileSync(result.outputFile, 'utf8'));
} else {
  throw new Error(
    'The result was truncated and could not be saved; narrow the query or pass --output-file.'
  );
}
```

The envelope fields themselves are described in the [`connector invoke` guide page](./invoke.md), under Output and Large results.
