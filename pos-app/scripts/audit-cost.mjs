import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const POS_SRC_DIR = path.join(ROOT_DIR, 'pos-app/src');
const FUNCTIONS_DIR = path.join(ROOT_DIR, 'functions');
const FIREBASE_JSON_PATH = path.join(ROOT_DIR, 'firebase.json');

// Approved files > 2 MB (main React bundle + legacy email video at functions/main.py:578)
const APPROVED_LARGE_HOSTING_FILES = new Set([
  'assets/guide/huong_dan_kich_hoat_appscript.mp4',
  'pos/assets/app.js',
]);

const MAX_NEW_FILE_BYTES = 2 * 1024 * 1024; // 2 MB hard cap for new hosting assets
const MAX_HOSTING_TOTAL_MB = 160; // With keep=3, 160 MB * 3 = 480 MB << 10 GB free tier

function walkFiles(dir, ignoreFn) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT_DIR, full).replace(/\\/g, '/');
    if (ignoreFn && ignoreFn(rel, entry.isDirectory())) continue;
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, ignoreFn));
    } else if (entry.isFile()) {
      results.push({ rel, full, size: fs.statSync(full).size });
    }
  }
  return results;
}

function shouldIgnoreForHosting(rel, isDir, exactIgnoredFiles) {
  const top = rel.split('/')[0];
  const ignoredTopDirs = new Set([
    '.git', '.firebase', '.agents', '.vscode', 'node_modules',
    'backend', 'functions', 'tests', 'file_di_lam_factory',
    'pos-app', 'apps-src', 'scratch', 'outputs', 'project-brain',
    'market_research', 'PROJECTS_WEBAPPS', 'STANDARDS_TEMPLATE',
    'debt-management-app', '__pycache__',
  ]);
  if (top.startsWith('.') || ignoredTopDirs.has(top)) return true;
  if (!isDir) {
    if (rel === 'firebase.json' || rel === 'pyproject.toml') return true;
    if (exactIgnoredFiles.has(rel)) return true;
    if (rel.startsWith('scratch_')) return true;
    if (/\.(md|xlsx|pickle|py|ps1|bat|sh|log|txt|csv|pdf|zip)$/i.test(rel)) return true;
    if (rel.endsWith('.inspect.ndjson')) return true;
  }
  return false;
}

const fbJson = fs.existsSync(FIREBASE_JSON_PATH)
  ? JSON.parse(fs.readFileSync(FIREBASE_JSON_PATH, 'utf8'))
  : {};
const exactIgnoredFiles = new Set(
  (fbJson?.hosting?.ignore || []).filter((p) => typeof p === 'string' && !p.includes('*'))
);

let hasError = false;
const warnings = [];

// 1. Check Firebase Hosting footprint & Cache-Control
const hostingFiles = walkFiles(ROOT_DIR, (rel, isDir) => shouldIgnoreForHosting(rel, isDir, exactIgnoredFiles));
const totalHostingBytes = hostingFiles.reduce((sum, f) => sum + f.size, 0);
const totalHostingMB = +(totalHostingBytes / (1024 * 1024)).toFixed(2);
const largeUnapproved = hostingFiles.filter(
  (f) => f.size > MAX_NEW_FILE_BYTES && !APPROVED_LARGE_HOSTING_FILES.has(f.rel)
);

if (totalHostingMB > MAX_HOSTING_TOTAL_MB) {
  console.error(`✗ [COST-GUARD] Hosting bundle ${totalHostingMB} MB vượt ngưỡng ${MAX_HOSTING_TOTAL_MB} MB.`);
  hasError = true;
}
if (largeUnapproved.length > 0) {
  console.error(`✗ [COST-GUARD] Phát hiện file > 2 MB chưa được duyệt trên Hosting:`);
  for (const f of largeUnapproved) {
    console.error(`   - ${f.rel} (${(f.size / (1024 * 1024)).toFixed(2)} MB)`);
  }
  hasError = true;
}

if (fs.existsSync(FIREBASE_JSON_PATH)) {
  const fbJson = JSON.parse(fs.readFileSync(FIREBASE_JSON_PATH, 'utf8'));
  const headers = fbJson?.hosting?.headers || [];
  const hasImageCache = headers.some((h) =>
    String(h?.source || '').includes('jpg') &&
    Array.isArray(h?.headers) &&
    h.headers.some((hdr) => /Cache-Control/i.test(hdr.key) && /max-age=/i.test(hdr.value))
  );
  if (!hasImageCache) {
    warnings.push('firebase.json chưa bật Cache-Control max-age cho ảnh tĩnh (.jpg/.png/.webp).');
  }
}

// 2. Check Cloud Functions min_instances
const pyFiles = walkFiles(FUNCTIONS_DIR, (rel) => rel.includes('__pycache__') || rel.includes('.venv') || rel.includes('venv'))
  .filter((f) => f.rel.endsWith('.py'));
for (const f of pyFiles) {
  const content = fs.readFileSync(f.full, 'utf8');
  const match = content.match(/min_instances\s*=\s*([1-9]\d*)/);
  if (match) {
    console.error(`✗ [COST-GUARD] ${f.rel} đặt min_instances=${match[1]} (tính tiền idle 24/7).`);
    hasError = true;
  }
}

// 3. Audit Firestore unbounded queries
const codeFiles = [
  ...walkFiles(POS_SRC_DIR).filter((f) => /\.(js|jsx)$/.test(f.rel) && !/\.test\.(js|jsx)$/.test(f.rel)),
  ...(fs.existsSync(path.join(ROOT_DIR, 'admin.js'))
    ? [{ rel: 'admin.js', full: path.join(ROOT_DIR, 'admin.js') }]
    : []),
];

function extractBalancedParenBlock(lines, startLineIdx, startColIdx) {
  let depth = 0;
  let started = false;
  const chunks = [];
  for (let i = startLineIdx; i < Math.min(lines.length, startLineIdx + 12); i += 1) {
    const src = i === startLineIdx ? lines[i].slice(startColIdx) : lines[i];
    let slice = '';
    for (let j = 0; j < src.length; j += 1) {
      const ch = src[j];
      if (ch === '(') {
        depth += 1;
        started = true;
      } else if (ch === ')') {
        depth -= 1;
      }
      slice += ch;
      if (started && depth <= 0) {
        chunks.push(slice);
        return chunks.join(' ');
      }
    }
    chunks.push(slice);
  }
  return chunks.join(' ');
}

function hasVarQueryBound(lines, lineIdx, firstArgIdent) {
  if (!firstArgIdent || /^(collection|query|doc)$/.test(firstArgIdent)) return false;
  const defRe = new RegExp(`\\b(?:const|let|var)\\s+${firstArgIdent}\\s*=`);
  for (let k = lineIdx - 1; k >= Math.max(0, lineIdx - 35); k -= 1) {
    if (defRe.test(lines[k])) {
      const defWindow = lines.slice(k, Math.min(lines.length, k + 10)).join(' ');
      if (/limit\(|doc\(/i.test(defWindow)) return true;
      break;
    }
  }
  return false;
}

const unboundedLocations = [];
for (const f of codeFiles) {
  const lines = fs.readFileSync(f.full, 'utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    // Modular SDK: getDocs(...) / onSnapshot(...) or Compat SDK: .onSnapshot(...)
    const modMatches = [...line.matchAll(/\b(getDocs|onSnapshot)\s*\(/g)];
    for (const m of modMatches) {
      const isMethodChain = m.index > 0 && line[m.index - 1] === '.';
      if (isMethodChain) {
        const preChain = [
          ...lines.slice(Math.max(0, i - 4), i),
          line.slice(0, m.index),
        ].join(' ');
        if (!/limit\(|doc\(/i.test(preChain)) {
          unboundedLocations.push(`${f.rel}:${i + 1} (.${m[1]}())`);
        }
        continue;
      }
      const callBlock = extractBalancedParenBlock(lines, i, m.index);
      const firstArgMatch = callBlock.match(/^(?:getDocs|onSnapshot)\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)/);
      const firstArg = firstArgMatch ? firstArgMatch[1] : '';
      const isBounded =
        /limit\(|doc\(/i.test(callBlock) ||
        hasVarQueryBound(lines, i, firstArg);
      if (!isBounded) {
        unboundedLocations.push(`${f.rel}:${i + 1} (${m[1]})`);
      }
    }

    // Compat SDK: .collection(...)[.where/.orderBy...].get(...)
    const colMatches = [...line.matchAll(/\.collection\([^)]+\)/g)];
    for (const m of colMatches) {
      const chainText = lines.slice(i, Math.min(lines.length, i + 4)).join(' ').slice(m.index);
      const stmtEnd = chainText.search(/[;\n]/);
      const stmt = stmtEnd >= 0 ? chainText.slice(0, stmtEnd) : chainText;
      if (/\.doc\(/i.test(stmt)) continue;
      if (/\.get\(/i.test(stmt)) {
        // Check each .collection(...)...get( segment independently (e.g. .catch(() => db.collection(...).get()))
        const segments = stmt.split(/\.collection\([^)]+\)/).slice(1);
        for (const seg of segments) {
          const getPos = seg.search(/\.get\(/);
          if (getPos >= 0) {
            const beforeGet = seg.slice(0, getPos);
            if (!/\.doc\(/i.test(beforeGet) && !/\.limit\(/i.test(beforeGet)) {
              unboundedLocations.push(`${f.rel}:${i + 1} (.collection().get())`);
            }
          }
        }
      }
    }
  }
}

const unboundedReadCount = unboundedLocations.length;
if (unboundedReadCount > 0) {
  warnings.push(`Phát hiện ${unboundedReadCount} query Firestore (getDocs/onSnapshot/.get) chưa có limit() trong pos-app/src & admin.js: ${unboundedLocations.slice(0, 10).join(', ')}`);
}

console.log(`ℹ [COST-GUARD] Hosting deploy size: ${totalHostingMB} MB (${hostingFiles.length} files). Với keep=3 -> ~${(totalHostingMB * 3 / 1024).toFixed(2)} GB / 10 GB Free.`);
for (const w of warnings) {
  console.warn(`⚠ [COST-GUARD] ${w}`);
}

if (hasError) {
  process.exit(1);
}
console.log('✓ Cost Guard PASS: Không có vi phạm chi phí nghiêm trọng.');
