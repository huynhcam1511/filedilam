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
  /(?:^|[\s"'`:])(?:hover:|focus:|active:|group-hover:|focus-within:)?(?:text|bg|border|ring|from|to|via|accent)-(?:emerald|green)-(?:\d{2,3}|\[#059669\]|\[#047857\])|\b(?:bg|ring|border|text|accent)-\[#059669\]|\b(?:bg|ring|border|text|accent)-\[#047857\]/;
const EMERALD_HEX_LEAK_RE = /#(?:059669|047857)\b/i;
const UI_PAREN_CLUTTER_RE = /\(\.xlsx\)|\(tùy chọn\)/i;
const RAW_SELECT_TAG_RE = /<select(?:\s|>|$)/;
const FULLBLEED_MAX_WIDTH_RE = /\bmax-w-(?:4|6)xl\b/;
const MIN_H_SCREEN_RE = /\bmin-h-screen\b/;

const CONTAINER_TAG_RE = /<(div|section|label)\b/;
const NESTED_BG_RE =
  /(?<![:\w-])bg-(amber|rose|red|emerald|sky|indigo|slate)-50(?![0-9])/;
const FIXED_CONTROL_RE = /\b(h-8|h-9|h-10|h-11|h-12|w-12)\b/;

function walkSourceFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkSourceFiles(full));
    } else if (
      (entry.name.endsWith('.jsx') || entry.name.endsWith('.js')) &&
      !entry.name.endsWith('.test.js') &&
      !entry.name.endsWith('.test.jsx')
    ) {
      out.push(full);
    }
  }
  return out;
}

const files = walkSourceFiles(SRC_DIR);
const issues = [];

for (const file of files) {
  const rel = path.relative(SRC_DIR, file).replace(/\\/g, '/');
  const isJsx = rel.endsWith('.jsx');
  const isPage = rel.startsWith('pages/') || rel.startsWith('modules/');
  const isModule = rel.startsWith('modules/');
  const isComponent = rel.startsWith('components/');
  const isService = rel.startsWith('services/');
  const isBrandAuditFile =
    SHELL_AND_CONTROL_FILES.has(rel) || isPage || isComponent;
  const isHexAuditFile = isBrandAuditFile || isService;

  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const publicFeedbackStartIdx =
    rel === 'pages/ExtraPages.jsx'
      ? lines.findIndex((l) => l.includes('export function PublicFeedbackView'))
      : -1;

  let inThead = false;
  let inSideDrawer = false;
  let inColorFamilies = false;

  lines.forEach((line, idx) => {
    const ln = idx + 1;
    const trimmed = line.trim();
    const isCommentLine =
      trimmed.startsWith('//') ||
      trimmed.startsWith('*') ||
      trimmed.startsWith('/*') ||
      trimmed.startsWith('{/*');

    if (rel === 'services/shopTheme.js') {
      if (/^export\s+const\s+COLOR_FAMILIES\s*=\s*\[/.test(trimmed)) {
        inColorFamilies = true;
      } else if (inColorFamilies && /^\];/.test(trimmed)) {
        inColorFamilies = false;
      }
    }

    if (isJsx) {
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

      // 2. Tiny inconsistent font sizes (scoped exemption strictly for SidebarNav footer metadata)
      if (
        /\btext-\[(9|10)px\]/.test(line) &&
        !(rel === 'components/SidebarNav.jsx' && line.includes('allow-10px-footer'))
      ) {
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
      if (/<SideDrawer\b/.test(line) && !/\/>\s*$/.test(trimmed)) inSideDrawer = true;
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

      // 13. No <SideDrawer ... showPricing> regression in App.jsx
      if (
        rel === 'App.jsx' &&
        !isCommentLine &&
        (/<SideDrawer[^>]*showPricing/.test(line) ||
          (inSideDrawer && /\bshowPricing\b/.test(line)))
      ) {
        issues.push({
          file: rel,
          line: ln,
          rule: 'NO_PRICING_SIDEDRAWER_REGRESSION',
          msg: 'Không mở bảng giá bằng <SideDrawer showPricing> — dùng openSubscriptionFullscreen(planId)',
        });
      }
      if (/<\/SideDrawer>/.test(line)) inSideDrawer = false;
    }

    // 8. No hardcoded emerald/green brand accents in Shell, Controls, pages/, and components/ (unless marked // semantic-status)
    if (
      isBrandAuditFile &&
      !isCommentLine &&
      !line.includes('// semantic-status') &&
      HARDCODED_BRAND_RE.test(line)
    ) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'NO_HARDCODED_BRAND_EMERALD',
        msg: 'Không hardcode emerald/green trong pages/components/shell — dùng --fdl-primary* hoặc chú thích // semantic-status nếu là trạng thái tích cực',
      });
    }

    // 9. Zero #059669 / #047857 brand hex leaks in pages/, components/, services/, App.jsx (exempt COLOR_FAMILIES theme swatches & // semantic-status)
    if (
      isHexAuditFile &&
      !inColorFamilies &&
      !isCommentLine &&
      !line.includes('// semantic-status') &&
      EMERALD_HEX_LEAK_RE.test(line)
    ) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'NO_EMERALD_HEX_LEAK',
        msg: 'Không hardcode #059669/#047857 — dùng var(--fdl-primary) hoặc fallback trung tính #334155/#1e293b',
      });
    }

    // 10. Zero (.xlsx) or (tùy chọn) UI clutter in pages/ and components/
    if ((isPage || isComponent) && !isCommentLine && UI_PAREN_CLUTTER_RE.test(line)) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'NO_UI_PAREN_CLUTTER',
        msg: 'Bỏ nhãn ngoặc đơn thừa (.xlsx) hoặc (tùy chọn) trong pages/components — dùng Nhập Excel / Xuất Excel và nhãn gọn',
      });
    }

    // 11. Zero raw <select> tags in pages/
    if (isPage && !isCommentLine && RAW_SELECT_TAG_RE.test(line)) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'NO_RAW_SELECT_IN_PAGES',
        msg: 'Không dùng thẻ <select> thô trong pages/ — hãy dùng <SaaSSelect />',
      });
    }

    // 12. Zero max-w-4xl / max-w-6xl in full-bleed ExtraPages.jsx, AccountPage.jsx, or modules/
    if (
      (rel === 'pages/ExtraPages.jsx' || rel === 'pages/AccountPage.jsx' || isModule) &&
      !isCommentLine &&
      FULLBLEED_MAX_WIDTH_RE.test(line)
    ) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'NO_MAX_WIDTH_IN_FULLBLEED_PAGES',
        msg: 'Không dùng max-w-4xl/max-w-6xl trong ExtraPages/AccountPage/modules — dùng full-bleed w-full px-5 py-5',
      });
    }

    // 13. Zero min-h-screen inside shell pages/ and modules/ (standalone LoginPage & PublicFeedbackView excluded)
    const isStandalonePageBlock =
      rel === 'pages/LoginPage.jsx' ||
      (publicFeedbackStartIdx !== -1 && idx >= publicFeedbackStartIdx);
    if (
      (isModule || (isPage && !isStandalonePageBlock)) &&
      !isCommentLine &&
      MIN_H_SCREEN_RE.test(line)
    ) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'NO_MIN_H_SCREEN_IN_SHELL',
        msg: 'Không dùng min-h-screen bên trong shell pages/ và modules/ — dùng layout full-bleed chuẩn của AppShell',
      });
    }

    // 14. Zero wrapping <header> toolbars in pages/ and modules/
    if (
      (isPage || isModule) &&
      !isCommentLine &&
      /<header\b[^>]*\bflex-wrap\b/.test(line)
    ) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'NO_WRAPPING_TOOLBAR_HEADER',
        msg: 'Không dùng flex-wrap trên <header> toolbar — dùng flex-nowrap + overflow-x-auto no-scrollbar để giữ 1 hàng trên iPad/Desktop',
      });
    }

    // 15. MobileBottomBar must hide at md: (768px+), never lg:hidden
    if (
      rel === 'components/MobileBottomBar.jsx' &&
      !isCommentLine &&
      /\blg:hidden\b/.test(line) &&
      /\bfixed bottom-0\b/.test(line)
    ) {
      issues.push({
        file: rel,
        line: ln,
        rule: 'NO_LG_HIDDEN_BOTTOM_BAR',
        msg: 'MobileBottomBar phải dùng md:hidden (không dùng lg:hidden) để không trùng với Sidebar trái trên iPad',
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
