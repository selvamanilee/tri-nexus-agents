/**
 * File types the upload box accepts and the rules for which files inside a .zip are worth reading.
 * Shared by the browser (which slims a zip before upload) and the extract route, so keep it dependency-free.
 */

/** Office documents converted to text on the server. */
export const DOC_EXTENSIONS = ['pdf', 'docx', 'xlsx'];

/** Plain-text data and docs. */
export const TEXT_EXTENSIONS = ['txt', 'md', 'csv', 'tsv', 'json', 'xml', 'html', 'htm', 'yaml', 'yml', 'log'];

/** Source code and config, read as plain text. */
export const CODE_EXTENSIONS = [
  'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'vue', 'svelte', 'astro',
  'py', 'rb', 'php', 'java', 'kt', 'kts', 'scala', 'groovy', 'go', 'rs', 'swift',
  'c', 'h', 'cc', 'cpp', 'hpp', 'cs', 'fs', 'vb', 'm', 'mm', 'dart', 'lua', 'pl', 'r',
  'sh', 'bash', 'zsh', 'ps1', 'psm1', 'bat', 'cmd',
  'sql', 'graphql', 'gql', 'proto', 'prisma', 'tf', 'tfvars', 'hcl', 'bicep',
  'css', 'scss', 'sass', 'less',
  'ini', 'cfg', 'conf', 'toml', 'properties', 'env', 'gradle', 'cshtml', 'razor', 'jsp', 'aspx',
];

/** Value for the file input's `accept` attribute. */
export const ACCEPT = [...DOC_EXTENSIONS, 'zip', ...TEXT_EXTENSIONS, ...CODE_EXTENSIONS].map((e) => `.${e}`).join(',');

/** Whole file names with no useful extension. */
const TEXT_FILENAMES = [
  'dockerfile', 'makefile', 'jenkinsfile', 'procfile', 'gemfile', 'rakefile', 'vagrantfile',
  '.gitignore', '.dockerignore', '.npmrc', '.htaccess', '.babelrc', '.eslintrc', '.prettierrc', 'web.config',
];

/** Dependencies, build output, caches and tool folders: never source worth reviewing. */
const SKIP_DIRS = [
  'node_modules', '.git', '.svn', '.hg', '.next', '.nuxt', '.angular', '.svelte-kit', '.output', 'dist', 'build',
  'out', 'target', 'bin', 'obj', 'coverage', '.nyc_output', '.venv', 'venv', 'env', '__pycache__', '.pytest_cache',
  '.mypy_cache', '.ruff_cache', '.tox', '.idea', '.vscode', 'vendor', 'bower_components', '.gradle', '.terraform',
  '__MACOSX', '.cache', '.turbo', '.parcel-cache', '.expo', '.dart_tool', 'Pods', 'generated', '__generated__',
];

/** Dependency manifests: small, and where vulnerable package versions show up. */
const MANIFESTS = [
  'package.json', 'requirements.txt', 'pyproject.toml', 'pipfile', 'setup.py', 'setup.cfg', 'pom.xml',
  'build.gradle', 'build.gradle.kts', 'go.mod', 'cargo.toml', 'composer.json', 'gemfile', 'packages.config',
];

const SKIP_FILES = [
  'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'composer.lock', 'poetry.lock', 'cargo.lock',
  'gemfile.lock', 'go.sum', '.ds_store', 'thumbs.db',
];

/** Files larger than this (uncompressed) inside a zip are not read. */
export const MAX_ZIP_ENTRY_BYTES = 1024 * 1024;

export function extOf(path: string) {
  const base = path.split('/').pop() ?? '';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

/** True when the path sits in a dependency, build or cache folder. */
export function inSkippedDir(path: string) {
  return path
    .split('/')
    .slice(0, -1)
    .some((part) => SKIP_DIRS.includes(part) || part.endsWith('.egg-info'));
}

/** Source code, config or a document worth reading. */
export function isReadablePath(path: string) {
  const ext = extOf(path);
  const base = (path.split('/').pop() ?? '').toLowerCase();
  if (SKIP_FILES.includes(base) || /\.min\.(js|css)$/.test(base) || base.endsWith('.map')) return false;
  return (
    CODE_EXTENSIONS.includes(ext) ||
    TEXT_FILENAMES.includes(base) ||
    base.startsWith('.env') ||
    TEXT_EXTENSIONS.includes(ext) ||
    DOC_EXTENSIONS.includes(ext)
  );
}

/** Source that handles identity, input, access or secrets: what a security review needs first. */
const SECURITY_HINT =
  /auth|login|logout|signin|signup|session|token|jwt|oauth|saml|password|passwd|credential|secret|crypto|encrypt|hash|permission|role|rbac|acl|guard|policy|middleware|proxy|interceptor|filter|security|csrf|cors|sanitiz|validat|upload|download|file|exec|shell|command|query|sql|db|database|repository|api\/|routes?\b|router|controller|handler|endpoint|webhook|admin|user|account|payment|config/i;

/**
 * Lower numbers are read first, so the code a security review needs wins the size budget:
 * security-relevant source, then other source, then config, then schema/migrations, docs, and finally tests,
 * seed data, scripts and generated type declarations.
 */
export function readPriority(path: string) {
  const ext = extOf(path);
  const base = (path.split('/').pop() ?? '').toLowerCase();
  const isCode = CODE_EXTENSIONS.includes(ext) && !['sql', 'css', 'scss', 'sass', 'less'].includes(ext);
  if (
    /(^|\/)(test|tests|__tests__|spec|e2e|fixtures?|mocks?|seed|seeds|seed-data|scripts|examples?|samples?)\//i.test(path) ||
    /\.(test|spec)\.[a-z]+$|\.d\.ts$/i.test(base)
  ) {
    return 7;
  }
  if (/(^|\/)migrations?\//i.test(path)) return 5;
  if (base.startsWith('.env') || base === 'dockerfile' || base.endsWith('.csproj') || MANIFESTS.includes(base)) return 0;
  if (isCode && SECURITY_HINT.test(path)) return 0;
  if (isCode) return 1;
  if (TEXT_FILENAMES.includes(base) || base.startsWith('.env') || ['json', 'yaml', 'yml', 'toml', 'xml'].includes(ext)) {
    return 2;
  }
  if (CODE_EXTENSIONS.includes(ext)) return 3; // sql, styles, ini …
  if (TEXT_EXTENSIONS.includes(ext)) return 4;
  return 6; // pdf/docx/xlsx inside the archive
}

/** A real environment file (not an example/template), whose values are secrets. */
export function isSecretEnvFile(path: string) {
  const base = (path.split('/').pop() ?? '').toLowerCase();
  const isEnv = base === '.env' || base.startsWith('.env.') || extOf(base) === 'env';
  return isEnv && !/example|sample|template|dist/.test(base);
}

/** Keeps the variable names of an env file but replaces each value, so secrets never leave the machine. */
export function redactEnv(text: string) {
  return text.replace(/^(\s*(?:export\s+)?[A-Za-z_][A-Za-z0-9_.-]*\s*[=:]\s*)(.*)$/gm, (_m, key: string, value: string) => {
    const v = value.trim().replace(/^["']|["']$/g, '');
    return `${key}${v ? `<redacted: ${v.length} chars>` : ''}`;
  });
}
