/**
 * Content lint for content/docs.
 *
 * Enforces the authoring contract in AGENTS.md — the rules that keep the rendered
 * page and its `.md` mirror equivalent, and keep /llms.txt useful.
 */
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import GithubSlugger from 'github-slugger';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = path.join(ROOT, 'content', 'docs');

/** MDX components a page may use. Anything else degrades badly in the .md mirror. */
const ALLOWED_COMPONENTS = new Set(['Tabs', 'Tab', 'Cards', 'Card', 'Steps', 'Step']);

const MAX_DESCRIPTION = 200;

/**
 * Pages that document Pro workspaces, which require `services.data.dialect: postgresql`
 * (experimental since 2.1). PostgreSQL may appear on these pages, or on any line that
 * names Pro, and nowhere else.
 */
const PRO_PAGES = new Set([
  'content/docs/deploy/pro-workspaces.mdx',
  'content/docs/reference/cli/workspace.mdx',
]);

/**
 * Terms that are out of documented scope (see "Product scope" in AGENTS.md).
 * Rayfin documents one way to run — as a managed Fabric app — and one auth method,
 * Fabric SSO. This gate stops local/Docker and password-auth content creeping back in.
 */
const OUT_OF_SCOPE: {
  pattern: RegExp;
  reason: string;
  allow?: (file: string, line: string) => boolean;
}[] = [
  {
    // `rayfin dev storage apply` targets the Fabric backend since 2.0, so it is in scope.
    pattern: /\brayfin\s+dev\s+(db|status|watch)\b/i,
    reason: 'Docker-provider `rayfin dev` subcommands are out of scope (bare `rayfin dev` is fine)',
  },
  {
    pattern: /\brayfin\s+dev\b[^\n`]*\s--(stop|down|purge|export-env)\b/i,
    reason: 'Docker-provider `rayfin dev` maintenance flags are out of scope',
  },
  { pattern: /\bdocker\b/i, reason: 'Docker / local containers are out of scope' },
  { pattern: /\bdocker-local-dev\b/i, reason: 'the docker-local-dev feature flag is out of scope' },
  { pattern: /\bazurite\b/i, reason: 'Azurite (local storage emulator) is out of scope' },
  { pattern: /\bmaildev\b/i, reason: 'MailDev (local mail catcher) is out of scope' },
  {
    pattern: /\bpostgres(ql)?\b/i,
    reason: 'capacity-backed Fabric apps support mssql only; PostgreSQL belongs only to Pro workspaces',
    allow: (file, line) => PRO_PAGES.has(file) || /\bPro\b/.test(line),
  },
  { pattern: /\bRayfin Local\b/i, reason: 'Rayfin Local is out of scope — Rayfin runs as a Fabric app' },
  { pattern: /\bsendMagicLink\b|\bhandleMagicLinkCallback\b/, reason: 'magic-link auth is out of scope' },
  { pattern: /\bsignUp\b/, reason: 'password sign-up is out of scope — Fabric SSO only' },
  { pattern: /email[ /-]?(and[ -])?password auth/i, reason: 'email/password auth is out of scope' },
];

type Problem = { file: string; line?: number; message: string };

const problems: Problem[] = [];
const warnings: Problem[] = [];

async function main() {
  const files = await collectMdx(CONTENT);
  if (files.length === 0) throw new Error(`No MDX files found under ${CONTENT}`);

  const routes = new Set(files.map(toRoute));
  const headings = await collectHeadings(files);

  for (const file of files) {
    const raw = await readFile(file, 'utf8');
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');

    let data: Record<string, unknown>;
    let content: string;
    try {
      const parsed = matter(raw);
      data = parsed.data;
      content = parsed.content;
    } catch (error) {
      // Unquoted values containing `: ` are the usual cause. This would also break
      // the Next build, so surface it as an error rather than crashing the lint.
      problems.push({
        file: rel,
        message: `invalid YAML frontmatter — ${(error as Error).message.split('\n')[0]}. Wrap values containing a colon in quotes.`,
      });
      continue;
    }

    checkFrontmatter(rel, data);
    checkCodeFences(rel, content);
    checkComponents(rel, content);
    checkLinks(rel, content, routes, headings, toRoute(file));
    checkVersionTags(rel, content, lineOffset(raw, content));
    checkScope(rel, raw);
  }

  await checkGeneratedCopy();

  report(files.length);
}

/**
 * Heading anchors per route, so `#fragment` links can be validated.
 *
 * Mirrors what the site actually renders: github-slugger for generated ids, and an
 * explicit `[#custom-id]` suffix when a heading declares one.
 */
async function collectHeadings(files: string[]): Promise<Map<string, Set<string>>> {
  const map = new Map<string, Set<string>>();

  for (const file of files) {
    const raw = await readFile(file, 'utf8');
    let content: string;
    try {
      content = matter(raw).content;
    } catch {
      continue;
    }

    const slugger = new GithubSlugger();
    const anchors = new Set<string>();

    for (const match of content.matchAll(/^#{2,6}\s+(.+)$/gm)) {
      const heading = match[1].trim();
      const explicit = heading.match(/\[#([^\]]+)\]\s*$/);
      anchors.add(
        explicit ? explicit[1] : slugger.slug(heading.replace(/\s*\[#[^\]]+\]\s*$/, '')),
      );
    }

    map.set(toRoute(file), anchors);
  }

  return map;
}

/**
 * Prose that ships to readers does not only live in content/docs — it is also
 * embedded in the files that generate llms.txt, AGENTS.md and the landing page.
 * Those escaped an earlier scope purge because the lint only walked MDX.
 */
async function checkGeneratedCopy() {
  const sources = [
    'app/llms.txt/route.ts',
    'app/llms-full.txt/route.ts',
    'app/(home)/page.tsx',
    'lib/site.config.ts',
    'scripts/emit-agent-assets.mts',
  ];

  for (const rel of sources) {
    const full = path.join(ROOT, rel);
    if (!existsSync(full)) continue;
    checkScope(rel, await readFile(full, 'utf8'));
  }
}

function checkFrontmatter(file: string, data: Record<string, unknown>) {
  const title = data.title;
  const description = data.description;

  if (typeof title !== 'string' || title.trim() === '') {
    problems.push({ file, message: 'missing frontmatter `title`' });
  }

  if (typeof description !== 'string' || description.trim() === '') {
    problems.push({
      file,
      message: 'missing frontmatter `description` (it is what agents read in /llms.txt)',
    });
  } else if (description.length > MAX_DESCRIPTION) {
    warnings.push({
      file,
      message: `description is ${description.length} chars (target <= ${MAX_DESCRIPTION})`,
    });
  }
}

function checkCodeFences(file: string, content: string) {
  const lines = content.split('\n');
  let inFence = false;
  let fenceMarker = '';

  lines.forEach((line, index) => {
    const match = line.match(/^(\s*)(`{3,}|~{3,})(.*)$/);
    if (!match) return;

    const [, , marker, rest] = match;

    if (inFence) {
      // A closing fence has no info string.
      if (marker.startsWith(fenceMarker[0]) && rest.trim() === '') {
        inFence = false;
        fenceMarker = '';
      }
      return;
    }

    inFence = true;
    fenceMarker = marker;

    const lang = rest.trim().split(/\s+/)[0];
    if (!lang) {
      problems.push({
        file,
        line: index + 1,
        message: 'code fence has no language (agents rely on it to know what the block is)',
      });
    }
  });

  if (inFence) {
    problems.push({ file, message: 'unterminated code fence' });
  }
}

function checkComponents(file: string, content: string) {
  const stripped = stripCode(content);
  const seen = new Set<string>();

  for (const match of stripped.matchAll(/<([A-Z][A-Za-z0-9]*)[\s/>]/g)) {
    const name = match[1];
    if (ALLOWED_COMPONENTS.has(name) || seen.has(name)) continue;
    seen.add(name);
    problems.push({
      file,
      message: `<${name}> is not in the component allowlist — it would disappear from the .md mirror. Use a Markdown primitive, or add it to ALLOWED_COMPONENTS in scripts/check-docs.mts.`,
    });
  }

  if (/<Callout/.test(stripped)) {
    problems.push({ file, message: 'use a GFM alert (`> [!NOTE]`) instead of <Callout>' });
  }
}

function checkLinks(
  file: string,
  content: string,
  routes: Set<string>,
  headings: Map<string, Set<string>>,
  selfRoute: string,
) {
  const stripped = stripCode(content);

  for (const match of stripped.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const href = match[1];

    if (/^(https?:|mailto:)/.test(href)) continue;

    if (href.startsWith('./') || href.startsWith('../')) {
      problems.push({
        file,
        message: `relative link \`${href}\` — use an absolute site path like /docs/data/querying`,
      });
      continue;
    }

    const [pathname, anchor] = href.split('#');

    // A bare "#anchor" points at a heading on this same page.
    const targetRoute = pathname === '' ? selfRoute : pathname.replace(/\/$/, '');

    if (pathname !== '' && !pathname.startsWith('/')) continue;

    // Root-level build artefacts (/llms.txt, /AGENTS.md, /sitemap.xml) are emitted by
    // the build, not by content, so they have no page to resolve against.
    if (!targetRoute.startsWith('/docs')) continue;

    if (pathname.endsWith('.md')) {
      problems.push({
        file,
        message: `link to a markdown mirror \`${href}\` — link to the page route instead (${pathname.replace(/\.md$/, '')})`,
      });
      continue;
    }

    if (!routes.has(targetRoute)) {
      problems.push({ file, message: `broken internal link \`${href}\` — no such page` });
      continue;
    }

    if (anchor && !headings.get(targetRoute)?.has(anchor)) {
      problems.push({
        file,
        message: `dead anchor \`${href}\` — ${targetRoute} has no heading with id "${anchor}"`,
      });
    }
  }
}

/**
 * Version and status tags (see "Version tags" in AGENTS.md) are links into the
 * changelog that the renderer upgrades to pills. A tag is only trustworthy if its label
 * and its anchor agree, so `[New in 1.36](...#rayfin-135)` is an error, as is a tag that
 * points anywhere but the changelog, or one placed inside a heading.
 */
const CHANGELOG_ROUTE = '/docs/reference/changelog';
const TAG_LABEL = /^(New|Changed|Deprecated|Removed) in (\d+)\.(\d+)(?:\.(\d+))?$/;
const STATUS_LABEL = /^(Preview|Experimental)$/;
/** Untagged content applies to this release and later, so older tags are noise. */
const UNTAGGED_BASELINE = [1, 35, 0] as const;

function checkVersionTags(file: string, content: string, offset: number) {
  const lines = stripCode(content).split('\n');

  lines.forEach((line, index) => {
    for (const match of line.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
      const [, label, href] = match;
      const version = TAG_LABEL.exec(label);
      const status = STATUS_LABEL.test(label);
      if (!version && !status) continue;

      const where = { file, line: offset + index + 1 };

      if (/^#{1,6}\s/.test(line)) {
        problems.push({
          ...where,
          message: `version tag \`[${label}]\` inside a heading — put it on its own line under the heading`,
        });
        continue;
      }

      const [pathname, anchor] = href.split('#');
      if (pathname !== CHANGELOG_ROUTE) {
        problems.push({
          ...where,
          message: `tag \`[${label}]\` must link to ${CHANGELOG_ROUTE}, not \`${href}\``,
        });
        continue;
      }

      if (version) {
        const tagged = [Number(version[2]), Number(version[3]), Number(version[4] ?? 0)];
        if (compareVersions(tagged, UNTAGGED_BASELINE) <= 0) {
          problems.push({
            ...where,
            message: `tag \`[${label}]\` is redundant — untagged content already applies to ${UNTAGGED_BASELINE.join('.')} and later`,
          });
          continue;
        }
      }

      const expected = version
        ? `rayfin-${version[2]}${version[3]}${version[4] ?? ''}`
        : 'feature-status';
      if (anchor !== expected) {
        problems.push({
          ...where,
          message: `tag \`[${label}]\` points at #${anchor ?? ''} — expected #${expected}`,
        });
      }
    }
  });
}

/** Number of lines the frontmatter occupies, so content-relative lines map back to the file. */
function lineOffset(raw: string, content: string): number {
  const start = raw.indexOf(content);
  return start <= 0 ? 0 : raw.slice(0, start).split('\n').length - 1;
}

function compareVersions(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Remove fenced blocks and inline code spans so their contents are never linted.
 * Fenced blocks are replaced by their line breaks so reported line numbers stay true.
 */
function stripCode(content: string): string {
  return content
    .replace(/^(\s*)(`{3,}|~{3,})[\s\S]*?\n\1\2\s*$/gm, (block) => '\n'.repeat(block.split('\n').length - 1))
    .replace(/`[^`\n]*`/g, '');
}

/**
 * Scope gate. Scans the raw file including code fences, because an out-of-scope
 * command in a shell block is exactly what a reader would copy and run.
 * `npm run dev`, bare `rayfin dev` and `localhost:5173` are in scope — the managed
 * backend stays in Fabric while the frontend (and Functions) run locally.
 */
function checkScope(file: string, raw: string) {
  const lines = raw.split('\n');

  lines.forEach((line, index) => {
    for (const { pattern, reason, allow } of OUT_OF_SCOPE) {
      if (!pattern.test(line) || allow?.(file, line)) continue;
      problems.push({
        file,
        line: index + 1,
        message: `out of scope: ${reason} (matched ${pattern}). See "Product scope" in AGENTS.md.`,
      });
      // One report per line is enough to send someone to the right place.
      break;
    }
  });
}

async function collectMdx(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await collectMdx(full)));
    else if (entry.name.endsWith('.mdx')) out.push(full);
  }
  return out;
}

/** content/docs/data/querying.mdx -> /docs/data/querying */
function toRoute(file: string): string {
  const rel = path.relative(CONTENT, file).replace(/\\/g, '/').replace(/\.mdx$/, '');
  const withoutIndex = rel.replace(/(^|\/)index$/, '');
  return withoutIndex ? `/docs/${withoutIndex}` : '/docs';
}

function report(fileCount: number) {
  for (const w of warnings) {
    console.warn(`warn  ${w.file}${w.line ? `:${w.line}` : ''}  ${w.message}`);
  }
  for (const p of problems) {
    console.error(`error ${p.file}${p.line ? `:${p.line}` : ''}  ${p.message}`);
  }

  console.log(
    `\n[check-docs] ${fileCount} pages, ${problems.length} errors, ${warnings.length} warnings`,
  );

  if (problems.length > 0) process.exitCode = 1;
}

await main();
