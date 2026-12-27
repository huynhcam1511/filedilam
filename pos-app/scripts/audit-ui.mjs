import fs from 'node:fs';
import path from 'node:path';

const SRC_DIR = path.resolve(process.cwd(), 'src');

const SHELL_AND_CONTROL_FILES = new Set([
  'App.jsx',
  'components/SidebarNav.jsx',
  'components/TopNavBar.jsx',
  'components/MasterSearch.jsx',
  'components/SpotlightTour.jsx',
  'components/GuidedSetupChecklist.jsx',
  'components/FilterDropdown.jsx',
  'components/BankPicker.jsx',
  'components/ConfirmDialog.jsx',
  'components/SideDrawer.jsx',
  'components/PeriodFilterBar.jsx',
  'components/SaaSSelect.jsx',
  'components/ReceiptModal.jsx',
  'components/PricingSection.jsx',
]);

const HARDCODED_BRAND_RE =
  /(bg-emerald-600|hover:bg-emerald-700|bg-\[#059669\]|ring-\[#059669\]|border-\[#059669\]|accent-emerald-600)/;

const CONTAINER_TAG_RE = /<(div|section|label)\b/;
const NESTED_BG_RE =
  /(?<![:\w-])bg-(amber|rose|red|emerald|sky|indigo|slate)-50(?![0-9])/;
const FIXED_CONTROL_RE = /\b(h-8|h-9|h-10|h-11|h-12|w-12)\b/;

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
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);

  let inThead = false;
  let inSideDrawer = false;
  const isShellFile = SHELL_AND_CONTROL_FILES.has(rel);

  lines.forEach((line, idx) => {
    const ln = idx + 1;
    const trimmed = line.trim();
    const isCommentLine =
      trimmed.startsWith('//') ||
      trimmed.startsWith('*') ||
      trimmed.startsWith('/*') ||
      trimmed.startsWith('{/*');

    // 1. Hand-rolled Side Drawer missing shared <SideDrawer> animation & standard typography
    if (
      rel !== 'components/SideDrawer.jsx' &&
      line.includes('fixed inset-0') &&
      line.includes('flex justify-end')
    ) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'USE_SHARED_SIDE_DRAWER',
        msg: 'Drawer viết tay — hãy dùng <SideDrawer> để có animation & font-size đồng bộ',
      });
    }

    // 2. Tiny inconsistent font sizes
    if (/\btext-\[(9|10)px\]/.test(line)) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'FONT_SIZE_TOO_SMALL',
        msg: 'Dùng text-[9px]/text-[10px] không nhất quán — chuẩn SaaS tối thiểu text-[11px] hoặc text-xs',
      });
    }

    // 3. Verbose "Tác dụng:" hint banners
    if (line.includes('Tác dụng:')) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'ANTI_HINT_CLUTTER',
        msg: 'Bỏ dòng hint "Tác dụng:" dài dòng trên UI chính',
      });
    }

    // 4. Pill overload (ignore small status dots w-1.5/w-2/w-2.5, circular buttons/avatars/spinners/skeleton donuts, and color swatches)
    if (
      line.includes('rounded-full') &&
      !/(w-1\.5|w-2\b|w-2\.5|w-3\b|w-4\b|w-5\b|w-6\b|w-7\b|w-8\b|w-9\b|w-10\b|w-12\b|w-32\b|animate-spin|accent-)/.test(
        line
      )
    ) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'ANTI_PILL_OVERLOAD',
        msg: 'Còn dùng rounded-full pill — đổi sang dot + text hoặc rounded-md',
      });
    }

    // 5. No uppercase in table headers (<thead> or <th>)
    if (/<thead\b/.test(line)) inThead = true;
    if (!isCommentLine && (inThead || /<th[\s>]/.test(line)) && /\buppercase\b/.test(line)) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'NO_TH_UPPERCASE',
        msg: 'Không dùng uppercase trong <thead>/<th> — dùng chữ thường font-semibold text-slate-700',
      });
    }
    if (/<\/thead>/.test(line)) inThead = false;

    // 6. No Unicode arrows (← / →) in JSX UI (excluding comments and logAudit)
    if (!isCommentLine && !line.includes('logAudit(') && /[\u2190\u2192]/.test(line)) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'NO_UNICODE_ARROW',
        msg: 'Không dùng mũi tên Unicode (←/→) trong JSX — dùng icon SVG lucide-react hoặc bỏ mũi tên',
      });
    }

    // 7. No nested color/gray boxes inside <SideDrawer>
    if (/<SideDrawer\b/.test(line)) inSideDrawer = true;
    if (
      inSideDrawer &&
      rel !== 'components/ReceiptModal.jsx' &&
      !isCommentLine &&
      CONTAINER_TAG_RE.test(line) &&
      NESTED_BG_RE.test(line) &&
      /\bborder\b/.test(line) &&
      /\brounded-/.test(line) &&
      !FIXED_CONTROL_RE.test(line)
    ) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'NO_NESTED_COLOR_BOX_IN_DRAWER',
        msg: 'Không bọc hộp nền màu/xám có border+rounded bên trong <SideDrawer> — dùng border-l-2 hoặc border-t border-slate-100',
      });
    }
    if (/<\/SideDrawer>/.test(line)) inSideDrawer = false;

    // 8. No hardcoded brand emerald in Shell & shared Controls (unless marked // semantic-status)
    if (
      isShellFile &&
      !isCommentLine &&
      !line.includes('// semantic-status') &&
      HARDCODED_BRAND_RE.test(line)
    ) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'NO_HARDCODED_BRAND_EMERALD_IN_SHELL',
        msg: 'Shell/Control dùng chung phải dùng CSS var --fdl-primary* thay vì hardcode emerald/#059669',
      });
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
