import fs from 'node:fs';
import path from 'node:path';

const SRC_DIR = path.resolve(process.cwd(), 'src');

function walkJsx(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkJsx(full));
    else if (entry.name.endsWith('.jsx')) out.push(full);
  }
  return out;
}

const files = walkJsx(SRC_DIR);
const issues = [];

for (const file of files) {
  const rel = path.relative(SRC_DIR, file).replace(/\\/g, '/');
  if (rel === 'components/SideDrawer.jsx') continue;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);

  lines.forEach((line, idx) => {
    const ln = idx + 1;

    // 1. Hand-rolled Side Drawer missing shared <SideDrawer> animation & standard typography
    if (line.includes('fixed inset-0') && line.includes('flex justify-end')) {
      issues.push({ file: rel, line: ln, rule: 'USE_SHARED_SIDE_DRAWER', msg: 'Drawer viết tay — hãy dùng <SideDrawer> để có animation & font-size đồng bộ' });
    }

    // 2. Tiny inconsistent font sizes
    if (/\btext-\[(9|10)px\]/.test(line)) {
      issues.push({ file: rel, line: ln, rule: 'FONT_SIZE_TOO_SMALL', msg: 'Dùng text-[9px]/text-[10px] không nhất quán — chuẩn SaaS tối thiểu text-[11px] hoặc text-xs' });
    }

    // 3. Verbose "Tác dụng:" hint banners
    if (line.includes('Tác dụng:')) {
      issues.push({ file: rel, line: ln, rule: 'ANTI_HINT_CLUTTER', msg: 'Bỏ dòng hint "Tác dụng:" dài dòng trên UI chính' });
    }

    // 4. Pill overload (ignore small status dots w-1.5/w-2/w-2.5, circular buttons/avatars/spinners/skeleton donuts, and color swatches)
    if (line.includes('rounded-full') && !/(w-1\.5|w-2\b|w-2\.5|w-3\b|w-4\b|w-5\b|w-6\b|w-7\b|w-8\b|w-9\b|w-10\b|w-12\b|w-32\b|animate-spin|accent-)/.test(line)) {
      issues.push({ file: rel, line: ln, rule: 'ANTI_PILL_OVERLOAD', msg: 'Còn dùng rounded-full pill — đổi sang dot + text hoặc rounded-md' });
    }
  });
}

if (issues.length === 0) {
  console.log('✓ UI Audit PASS: 0 vi phạm chuẩn SaaS trong pos-app/src.');
  process.exit(0);
}

console.log(`✖ UI Audit phát hiện ${issues.length} điểm cần chuẩn hóa:\n`);
const byFile = new Map();
for (const it of issues) {
  if (!byFile.has(it.file)) byFile.set(it.file, []);
  byFile.get(it.file).push(it);
}
for (const [f, list] of byFile.entries()) {
  console.log(`• ${f} (${list.length})`);
  for (const it of list.slice(0, 12)) {
    console.log(`  L${it.line} [${it.rule}] ${it.msg}`);
  }
  if (list.length > 12) console.log(`  ... và ${list.length - 12} dòng nữa`);
}
process.exit(1);
