import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  MapPin,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldOff,
  Trash2,
  Unlock,
  User,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import {
  canAssignStaffLogin,
  computeAttendanceHours,
  computeEmployeePayroll,
  DEFAULT_ROLE_PERMISSIONS,
  evaluateDeviceSessions,
  extractMonthKeyFromRecord,
  formatOwnerCode,
  formatUserIdentity,
  getMonthKey,
  getTodayKey,
  hasPermission,
  PERMISSION_DEFINITIONS,
} from '../services/quota';
import {
  deleteWorkspaceSubdoc,
  generateRecordId,
  normalizeShiftTemplates,
  saveWorkspaceSubdoc,
} from '../services/posStore';
import { loadSecurityConfig } from '../services/auditLog';
import { translateAppError } from '../services/errorMessages';
import FilterDropdown from '../components/FilterDropdown';
import SaaSSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import ConfirmDialog from '../components/ConfirmDialog';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import { VIETQR_BANKS } from '../components/BankPicker';

const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

const WEEK_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function resolveLegacyRosterSlotKey(tpl, dayLabel) {
  if (!tpl || !dayLabel) return '';
  const name = String(tpl.name || '').toLowerCase();
  if (tpl.id === 'SHF_T1' || name.includes('sáng')) return `Sáng_${dayLabel}`;
  if (tpl.id === 'SHF_T2' || name.includes('chiều')) return `Chiều_${dayLabel}`;
  if (name.includes('tối')) return `Tối_${dayLabel}`;
  if (name.includes('ot') || name.includes('tăng ca')) return `Tăng ca OT_${dayLabel}`;
  return '';
}

const SALARY_TYPE_OPTIONS = [
  { value: 'shift', label: 'Theo ca' },
  { value: 'hourly', label: 'Theo giờ' },
  { value: 'monthly', label: 'Lương cứng tháng' },
];

const STAFF_STATUS_OPTIONS = [
  { value: 'active', label: 'Đang làm' },
  { value: 'inactive', label: 'Đã nghỉ' },
];

function formatIsoToVn(iso) {
  const s = String(iso || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
  }
  return s || '—';
}

function getTodayDmy() {
  return formatIsoToVn(getTodayKey());
}

function parseDmyStrict(val) {
  const s = String(val || '').trim();
  if (!s) return null;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
    return null;
  }
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
    return null;
  }
  return null;
}

function dmyToIso(val) {
  const normalized = parseDmyStrict(val);
  if (normalized) {
    return `${normalized.slice(6, 10)}-${normalized.slice(3, 5)}-${normalized.slice(0, 2)}`;
  }
  return getTodayKey();
}

function getMondayOfOffset(weekOffset = 0) {
  const now = new Date();
  const day = now.getDay(); // 0 = Sun, 1 = Mon ...
  const diffToMon = (day === 0 ? -6 : 1 - day) + weekOffset * 7;
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
  return mon;
}

function buildWeekInfo(weekOffset = 0) {
  const mon = getMondayOfOffset(weekOffset);
  const days = WEEK_DAYS.map((label, idx) => {
    const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + idx);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return {
      label,
      shortDate: `${dd}/${mm}`,
      fullDate: `${dd}/${mm}/${yyyy}`,
      iso: `${yyyy}-${mm}-${dd}`,
    };
  });
  const weekKey = `week_${days[0].iso}`;
  const rangeLabel = `${days[0].shortDate} – ${days[6].fullDate}`;
  return { weekKey, rangeLabel, days };
}

function normalizeVnPhoneInput(raw) {
  let digits = String(raw || '').replace(/[^\d+]/g, '');
  if (digits.startsWith('+84')) digits = '0' + digits.slice(3);
  else if (digits.startsWith('84') && digits.length >= 10) digits = '0' + digits.slice(2);
  return digits.replace(/\D/g, '');
}

function isValidRealStaffEmail(raw) {
  const email = String(raw || '').trim().toLowerCase();
  if (!email || /@phone\.filedilam\.vn$/i.test(email)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function hasStaffLogin(emp) {
  return Boolean(emp?.loginEnabled && (emp?.loginEmail || emp?.loginPhone || emp?.authUid));
}

function resolveEmpSystemRole(emp) {
  if (!emp) return 'staff';
  if (emp.systemRoleId) return String(emp.systemRoleId);
  if (emp.defaultPortal === 'kitchen') return 'kitchen';
  return emp.accessRole === 'manager' ? 'manager' : 'staff';
}

function resolveEmpRoleLabel(sysRoleId, customRoles = []) {
  if (sysRoleId === 'manager') return 'Quản lý';
  if (sysRoleId === 'kitchen') return 'Bếp / Pha chế';
  if (sysRoleId === 'service_staff') return 'Phục vụ / KTV';
  if (sysRoleId === 'staff') return 'Thu ngân';
  const matched = (customRoles || []).find((r) => r?.id === sysRoleId);
  return matched?.name || 'Thu ngân';
}

function resolveFirestoreAccessRole(sysRoleId, customRoles = []) {
  if (sysRoleId === 'manager') return 'manager';
  const matched = (customRoles || []).find((r) => r?.id === sysRoleId);
  if (matched?.baseTemplate === 'manager') return 'manager';
  return 'staff';
}

/**
 * NHÓM NHÂN SỰ 1: HỒ SƠ NHÂN VIÊN (EMP- + TÀI KHOẢN SĐT/MẬT KHẨU) & LỊCH CA THEO TUẦN THỰC TẾ
 */
const BUILTIN_SYSTEM_ROLES = [
  {
    id: 'manager',
    name: 'Quản lý',
    description: 'Điều hành ca làm, đơn hàng, kho và nhân sự (ẩn giá vốn & P&L Lời/Lỗ)',
    system: true,
    baseTemplate: 'manager',
  },
  {
    id: 'staff',
    name: 'Thu ngân',
    description: 'Bán hàng tại quầy POS, thu tiền, mở/chốt ca của bản thân',
    system: true,
    baseTemplate: 'staff',
  },
  {
    id: 'service_staff',
    name: 'Phục vụ / KTV',
    description: 'Nhân viên phục vụ, kỹ thuật viên làm dịch vụ & theo dõi lịch hẹn',
    system: true,
    baseTemplate: 'staff',
  },
  {
    id: 'kitchen',
    name: 'Bếp / Pha chế',
    description: 'Nhận phiếu món tại Cổng Bếp / Bar, cập nhật trạng thái chế biến & báo xong món',
    system: true,
    baseTemplate: 'kitchen',
  },
];

export function HrStaffPage({
  user,
  wsId,
  limits,
  catalogs = null,
  workspace = null,
  roleMode = 'owner',
  isDemoMode = false,
  initialSubTab = '',
  roles = [],
  onOpenPricing,
  staffList = [],
  rosterByWeek = {},
  attendance = [],
  cashbook = [],
  activeSessions = [],
  currentDeviceId = '',
  onRevokeSession,
  rolePermissions = null,
  onUpdateRolePermissions,
  securityConfig = null,
  routeIntent = null,
  onNavigateTab,
  onSaveSubdoc,
  onDeleteSubdoc,
  onOpenTour,
  onLogAudit,
  onToast,
  onLocalStaffAdd,
  onLocalStaffUpdate,
  onLocalStaffDelete,
  onLocalRosterChange,
  onLocalRosterWeekReplace,
}) {
  const [subTab, setSubTab] = useState(() =>
    ['directory', 'roster', 'roles'].includes(initialSubTab) ? initialSubTab : 'directory'
  ); // 'directory' | 'roster' | 'roles'
  useEffect(() => {
    if (['directory', 'roster', 'roles'].includes(initialSubTab)) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const handledSeqRef = useRef(0);
  const [query, setQuery] = useState('');
  const [roleQuery, setRoleQuery] = useState('');
  const [loginFilter, setLoginFilter] = useState('ALL');
  const [staffStatusFilter, setStaffStatusFilter] = useState('active'); // 'active' | 'cancelled' | 'all'
  const [selectedRoleId, setSelectedRoleId] = useState('manager');
  const [roleDrawerOpen, setRoleDrawerOpen] = useState(false);
  const [editingRoleDoc, setEditingRoleDoc] = useState(null);
  const [roleFormName, setRoleFormName] = useState('');
  const [roleFormDesc, setRoleFormDesc] = useState('');
  const [roleFormBase, setRoleFormBase] = useState('staff');
  const [roleFormPerms, setRoleFormPerms] = useState(() => ({ ...DEFAULT_ROLE_PERMISSIONS.staff }));
  const [roleFormError, setRoleFormError] = useState('');
  const [roleSaving, setRoleSaving] = useState(false);
  const [confirmDeleteRole, setConfirmDeleteRole] = useState(null);
  const [localRolesFallback, setLocalRolesFallback] = useState([]);
  const [weekOffset, setWeekOffset] = useState(0);
  const [expandedStaffId, setExpandedStaffId] = useState(null);
  const [activeExpandTab, setActiveExpandTab] = useState('info'); // 'info' | 'permissions' | 'devices'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [showExtended, setShowExtended] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [savingStaff, setSavingStaff] = useState(false);
  const [drawerError, setDrawerError] = useState('');
  const [openMenuId, setOpenMenuId] = useState('');
  const [confirmDeleteEmp, setConfirmDeleteEmp] = useState(null);
  const [confirmLockEmp, setConfirmLockEmp] = useState(null);
  const [confirmRevokeEmp, setConfirmRevokeEmp] = useState(null);
  const [confirmStatusEmp, setConfirmStatusEmp] = useState(null);
  const [confirmRevokeSession, setConfirmRevokeSession] = useState(null);
  const [resetPwdEmp, setResetPwdEmp] = useState(null);
  const [resetPwdValue, setResetPwdValue] = useState('');
  const [resetPwdShow, setResetPwdShow] = useState(false);
  const [resetPwdError, setResetPwdError] = useState('');
  const [resetPwdBusy, setResetPwdBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState('ok'); // 'ok' | 'err'
  const [copiedKey, setCopiedKey] = useState('');

  const shopCodeValue = String(workspace?.shopCode || '').trim();
  const ownerCodeValue = formatOwnerCode(workspace?.ownerUid || user?.uid);

  const handleCopyCode = async (key, value) => {
    if (!value) return;
    try {
      await navigator.clipboard?.writeText(String(value));
    } catch {}
    setCopiedKey(key);
    onToast?.(`Đã chép ${value}`, 'success');
    setTimeout(() => {
      setCopiedKey((cur) => (cur === key ? '' : cur));
    }, 2000);
  };

  const resolvedSecConfig = useMemo(
    () => securityConfig || loadSecurityConfig(wsId, user?.email || ''),
    [securityConfig, wsId, user?.email]
  );

  const resolvedRolePerms = useMemo(() => {
    const base = {
      manager: { ...DEFAULT_ROLE_PERMISSIONS.manager, ...(rolePermissions?.manager || {}) },
      staff: { ...DEFAULT_ROLE_PERMISSIONS.staff, ...(rolePermissions?.staff || {}) },
      service_staff: {
        ...DEFAULT_ROLE_PERMISSIONS.staff,
        manage_pos: false,
        manage_bookings: true,
        ...(rolePermissions?.service_staff || {}),
      },
      kitchen: {
        ...DEFAULT_ROLE_PERMISSIONS.kitchen,
        ...(rolePermissions?.kitchen || {}),
      },
    };
    const customList = Array.isArray(roles) && roles.length > 0 ? roles : localRolesFallback;
    customList.forEach((r) => {
      if (r?.id && r.permissions && typeof r.permissions === 'object') {
        base[r.id] = { ...DEFAULT_ROLE_PERMISSIONS.staff, ...r.permissions };
      }
    });
    if (rolePermissions && typeof rolePermissions === 'object') {
      Object.entries(rolePermissions).forEach(([k, v]) => {
        if (!base[k] && v && typeof v === 'object') {
          base[k] = { ...DEFAULT_ROLE_PERMISSIONS.staff, ...v };
        }
      });
    }
    return base;
  }, [rolePermissions, roles, localRolesFallback]);

  const effectiveCustomRoles = useMemo(() => {
    const src = Array.isArray(roles) && roles.length > 0 ? roles : localRolesFallback;
    return src.filter(
      (r) =>
        r &&
        r.active !== false &&
        r.status !== 'cancelled' &&
        !r.deletedAt &&
        !r.deletedAtMs
    );
  }, [roles, localRolesFallback]);

  const allRolesList = useMemo(() => {
    const q = roleQuery.trim().toLowerCase();
    const merged = [
      ...BUILTIN_SYSTEM_ROLES,
      ...effectiveCustomRoles.map((r) => ({ ...r, system: false })),
    ];
    if (!q) return merged;
    return merged.filter(
      (r) =>
        String(r.name || '').toLowerCase().includes(q) ||
        String(r.description || '').toLowerCase().includes(q) ||
        String(r.id || '').toLowerCase().includes(q)
    );
  }, [effectiveCustomRoles, roleQuery]);

  const activeSelectedRole = useMemo(
    () =>
      allRolesList.find((r) => r.id === selectedRoleId) ||
      BUILTIN_SYSTEM_ROLES.find((r) => r.id === selectedRoleId) ||
      BUILTIN_SYSTEM_ROLES[0],
    [allRolesList, selectedRoleId]
  );

  const saveCustomRoleDoc = async (payload) => {
    if (typeof onSaveSubdoc === 'function') {
      return onSaveSubdoc('roles', payload);
    }
    const saved = await saveWorkspaceSubdoc(wsId, 'roles', payload, { isDemoMode });
    setLocalRolesFallback((prev) => {
      const exists = prev.some((x) => x.id === saved.id);
      return exists ? prev.map((x) => (x.id === saved.id ? { ...x, ...saved } : x)) : [saved, ...prev];
    });
    return saved;
  };

  const deleteCustomRoleDoc = async (roleId) => {
    const softArchive = true;
    if (typeof onDeleteSubdoc === 'function') {
      return onDeleteSubdoc('roles', roleId, { softArchive });
    }
    await deleteWorkspaceSubdoc(wsId, 'roles', roleId, { isDemoMode, softArchive });
    setLocalRolesFallback((prev) =>
      prev.map((x) =>
        x.id === roleId
          ? { ...x, active: false, status: 'cancelled', deletedAtMs: Date.now() }
          : x
      )
    );
  };

  const handleToggleRolePermission = async (empRole, permKey) => {
    if (roleMode !== 'owner' && !isDemoMode) return;
    const roleKey = String(empRole || 'staff').trim();
    const curVal = hasPermission(roleKey, permKey, resolvedRolePerms);
    const nextRoleMap = {
      ...(resolvedRolePerms[roleKey] || DEFAULT_ROLE_PERMISSIONS.staff),
      [permKey]: !curVal,
    };
    const nextPerms = {
      ...resolvedRolePerms,
      [roleKey]: nextRoleMap,
    };
    onUpdateRolePermissions?.(nextPerms);

    const customRole = effectiveCustomRoles.find((r) => r.id === roleKey);
    if (customRole) {
      try {
        await saveCustomRoleDoc({ ...customRole, permissions: nextRoleMap });
      } catch {}
    }
    const roleLabel =
      allRolesList.find((r) => r.id === roleKey)?.name ||
      resolveEmpRoleLabel(roleKey, effectiveCustomRoles);
    onLogAudit?.('UPDATE', 'Vai trò & Phân quyền', `Cập nhật quyền "${permKey}" cho vai trò ${roleLabel}`);
    showToastMsg(`Đã cập nhật quyền cho vai trò ${roleLabel}.`);
  };

  const openCreateRoleDrawer = () => {
    setEditingRoleDoc(null);
    setRoleFormName('');
    setRoleFormDesc('');
    setRoleFormBase('staff');
    setRoleFormPerms({ ...DEFAULT_ROLE_PERMISSIONS.staff });
    setRoleFormError('');
    setRoleDrawerOpen(true);
  };

  const openEditRoleDrawer = (roleObj) => {
    if (!roleObj || roleObj.system) return;
    setEditingRoleDoc(roleObj);
    setRoleFormName(roleObj.name || '');
    setRoleFormDesc(roleObj.description || '');
    setRoleFormBase(roleObj.baseTemplate === 'manager' ? 'manager' : 'staff');
    setRoleFormPerms({
      ...DEFAULT_ROLE_PERMISSIONS[roleObj.baseTemplate === 'manager' ? 'manager' : 'staff'],
      ...(roleObj.permissions || {}),
    });
    setRoleFormError('');
    setRoleDrawerOpen(true);
  };

  const handleSaveRoleDrawer = async (e) => {
    e.preventDefault();
    if (roleSaving) return;
    const cleanName = roleFormName.trim();
    if (!cleanName) {
      setRoleFormError('Vui lòng nhập tên vai trò.');
      return;
    }
    setRoleFormError('');
    setRoleSaving(true);
    try {
      const roleId = editingRoleDoc?.id || generateRecordId('ROL');
      const payload = {
        ...(editingRoleDoc || {}),
        id: roleId,
        isDemo: editingRoleDoc?.isDemo !== undefined ? editingRoleDoc.isDemo : false,
        name: cleanName,
        description: roleFormDesc.trim(),
        baseTemplate: roleFormBase,
        permissions: roleFormPerms,
        active: true,
      };
      await saveCustomRoleDoc(payload);
      onUpdateRolePermissions?.({
        ...resolvedRolePerms,
        [roleId]: roleFormPerms,
      });
      setSelectedRoleId(roleId);
      onLogAudit?.(
        editingRoleDoc ? 'UPDATE' : 'CREATE',
        'Vai trò & Phân quyền',
        `${editingRoleDoc ? 'Cập nhật' : 'Tạo'} vai trò "${cleanName}" (${roleId})`
      );
      showToastMsg(editingRoleDoc ? `Đã cập nhật vai trò "${cleanName}".` : `Đã tạo vai trò "${cleanName}".`);
      onToast?.(editingRoleDoc ? `Đã cập nhật vai trò "${cleanName}".` : `Đã tạo vai trò "${cleanName}".`, 'success');
      setRoleDrawerOpen(false);
    } catch (err) {
      setRoleFormError(`Không thể lưu vai trò: ${translateAppError(err)}`);
    } finally {
      setRoleSaving(false);
    }
  };

  const getEmployeeSessions = (emp) => {
    const empUid = String(emp?.authUid || '').trim();
    const empEmail = String(emp?.loginEmail || '').trim().toLowerCase();
    const empPhoneDigits = normalizeVnPhoneInput(emp?.loginPhone || emp?.phone || '');
    const phoneEmail = empPhoneDigits ? `${empPhoneDigits}@phone.filedilam.vn` : '';
    const activeList = (activeSessions || []).filter((s) => {
      if (!s || s.revoked || s.status === 'revoked') return false;
      const sUid = String(s.uid || '').trim();
      const sEmail = String(s.email || '').trim().toLowerCase();
      if (empUid && sUid && empUid === sUid) return true;
      if (empEmail && sEmail && empEmail === sEmail) return true;
      if (phoneEmail && sEmail && phoneEmail === sEmail) return true;
      return false;
    });
    return activeList.map((s) => {
      const check = evaluateDeviceSessions(
        activeSessions,
        s.deviceId || s.id,
        s.email || empEmail || phoneEmail,
        emp?.accessRole === 'manager' ? 'manager' : 'staff',
        limits
      );
      return { ...s, sessionCheck: check };
    });
  };

  const availableBranches = useMemo(() => {
    const rawList = catalogs?.warehouses || workspace?.masterCatalogs?.warehouses;
    const list = Array.isArray(rawList)
      ? rawList.filter(
          (w) =>
            w &&
            w.active !== false &&
            w.status !== 'cancelled' &&
            !w.deletedAt &&
            !w.deletedAtMs
        )
      : [];
    if (list.length > 0) return list;
    return [{ id: 'KHO-100001', name: 'Kho chính cửa hàng' }];
  }, [catalogs?.warehouses, workspace?.masterCatalogs?.warehouses]);

  const defaultBranchId = availableBranches[0]?.id || 'KHO-100001';

  useEffect(() => {
    if (!openMenuId) return undefined;
    const onDocDown = (e) => {
      if (!e.target?.closest?.('[data-row-menu]')) {
        setOpenMenuId('');
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpenMenuId('');
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuId]);

  const showToastMsg = (text, tone = 'ok') => {
    setMsg(text);
    setMsgTone(tone);
    setTimeout(() => setMsg(''), 3400);
  };

  const [form, setForm] = useState({
    name: '',
    phone: '',
    loginEmail: '',
    role: 'Thu ngân',
    salaryType: 'shift',
    payPerShift: '200000',
    hourlyRate: '30000',
    monthlySalary: '6000000',
    commissionRate: '0',
    otRate: '35000',
    allowance: '500000',
    bonus: '0',
    deduction: '0',
    startDate: getTodayDmy(),
    status: 'active',
    idCard: '',
    bankCode: '',
    bankAcc: '',
    loginEnabled: false,
    password: '',
    accessRole: 'staff',
    systemRoleId: 'staff',
    branchIds: [defaultBranchId],
  });

  const currentWeek = useMemo(() => buildWeekInfo(weekOffset), [weekOffset]);
  const prevWeek = useMemo(() => buildWeekInfo(weekOffset - 1), [weekOffset]);

  const activeWeekRoster = useMemo(() => {
    if (rosterByWeek && rosterByWeek[currentWeek.weekKey]) {
      return rosterByWeek[currentWeek.weekKey];
    }
    if (weekOffset === 0 && rosterByWeek?.default) {
      return rosterByWeek.default;
    }
    return {};
  }, [rosterByWeek, currentWeek.weekKey, weekOffset]);

  const openCreateDrawer = () => {
    setEditingId('');
    setShowExtended(false);
    setShowPassword(false);
    setDrawerError('');
    setForm({
      name: '',
      phone: '',
      loginEmail: '',
      role: 'Thu ngân',
      salaryType: 'shift',
      payPerShift: '200000',
      hourlyRate: '30000',
      monthlySalary: '6000000',
      commissionRate: '0',
      otRate: '35000',
      allowance: '500000',
      bonus: '0',
      deduction: '0',
      startDate: getTodayDmy(),
      status: 'active',
      idCard: '',
      bankCode: '',
      bankAcc: '',
      loginEnabled: false,
      password: '',
      accessRole: 'staff',
      systemRoleId: 'staff',
      branchIds: [defaultBranchId],
    });
    setDrawerOpen(true);
  };

  useEffect(() => {
    if (
      routeIntent?.tab === 'hr_staff' &&
      routeIntent?.seq &&
      handledSeqRef.current !== routeIntent.seq
    ) {
      handledSeqRef.current = routeIntent.seq;
      if (routeIntent.subTab === 'directory' || routeIntent.subTab === 'roster' || routeIntent.subTab === 'roles') {
        setSubTab(routeIntent.subTab);
      }
      if (routeIntent.openAction === 'add_staff') {
        openCreateDrawer();
      }
    }
  }, [routeIntent]);

  const openEditDrawer = (emp) => {
    setEditingId(emp.id);
    setShowExtended(false);
    setShowPassword(false);
    setDrawerError('');
    const resolvedSalaryType = emp.salaryType === 'hourly' || emp.salaryType === 'monthly' ? emp.salaryType : 'shift';
    const fallbackRate = emp.payPerShift ?? emp.shiftRate ?? 200000;
    const empBranches = Array.isArray(emp.branchIds) && emp.branchIds.length > 0 ? emp.branchIds : [defaultBranchId];
    const rawLoginEmail = String(emp.loginEmail || '').trim().toLowerCase();
    const realLoginEmail =
      rawLoginEmail && !/@phone\.filedilam\.vn$/i.test(rawLoginEmail) ? rawLoginEmail : '';
    setForm({
      name: emp.name || '',
      phone: emp.phone || formatUserIdentity(emp.loginPhone || '') || '',
      loginEmail: realLoginEmail,
      role: emp.role || 'Nhân viên',
      salaryType: resolvedSalaryType,
      payPerShift: String(fallbackRate),
      hourlyRate: String(emp.hourlyRate ?? fallbackRate ?? 30000),
      monthlySalary: String(emp.monthlySalary ?? fallbackRate ?? 6000000),
      commissionRate: String(emp.commissionRate ?? 0),
      otRate: String(emp.otRate ?? 35000),
      allowance: String(emp.allowance ?? 0),
      bonus: String(emp.bonus ?? 0),
      deduction: String(emp.deduction ?? 0),
      startDate: emp.startDate ? (parseDmyStrict(emp.startDate) || String(emp.startDate)) : getTodayDmy(),
      status: emp.status === 'inactive' ? 'inactive' : 'active',
      idCard: emp.idCard || '',
      bankCode: emp.bankCode || '',
      bankAcc: emp.bankAcc || '',
      loginEnabled: hasStaffLogin(emp),
      password: '',
      accessRole: emp.accessRole === 'manager' ? 'manager' : 'staff',
      systemRoleId: resolveEmpSystemRole(emp),
      branchIds: empBranches,
    });
    setDrawerOpen(true);
  };

  const filteredStaff = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (staffList || []).filter((emp) => {
      const isCancelled =
        emp.active === false ||
        emp.status === 'cancelled' ||
        Boolean(emp.deletedAt || emp.deletedAtMs);
      if (staffStatusFilter === 'active' && isCancelled) return false;
      if (staffStatusFilter === 'cancelled' && !isCancelled) return false;
      const empHasLogin = hasStaffLogin(emp);
      if (loginFilter === 'has_login' && !empHasLogin) return false;
      if (loginFilter === 'no_login' && empHasLogin) return false;
      if (!q) return true;
      const cleanId = formatUserIdentity(emp.loginEmail || emp.loginPhone).toLowerCase();
      return (
        String(emp.id || '').toLowerCase().includes(q) ||
        String(emp.name || '').toLowerCase().includes(q) ||
        String(emp.phone || '').toLowerCase().includes(q) ||
        String(emp.role || '').toLowerCase().includes(q) ||
        cleanId.includes(q)
      );
    });
  }, [staffList, query, loginFilter, staffStatusFilter]);

  const editingEmp = useMemo(
    () => (editingId ? (staffList || []).find((e) => e.id === editingId) || null : null),
    [editingId, staffList]
  );

  const loginQuotaCheck = useMemo(
    () =>
      canAssignStaffLogin(
        (staffList || []).filter(
          (e) =>
            e &&
            e.active !== false &&
            e.status !== 'cancelled' &&
            !e.deletedAt &&
            !e.deletedAtMs
        ),
        editingId,
        form.accessRole,
        limits
      ),
    [staffList, editingId, form.accessRole, limits]
  );

  const isKeepingExistingLogin = Boolean(
    editingEmp &&
      hasStaffLogin(editingEmp) &&
      form.loginEnabled &&
      (editingEmp.accessRole || 'staff') === form.accessRole &&
      resolveEmpSystemRole(editingEmp) === (form.systemRoleId || form.accessRole)
  );
  const loginBlocked = Boolean(form.loginEnabled && !loginQuotaCheck.ok && !isKeepingExistingLogin);

  const isLegacyPhoneStaffLogin = Boolean(
    editingEmp &&
      hasStaffLogin(editingEmp) &&
      (!editingEmp.loginEmail || /@phone\.filedilam\.vn$/i.test(editingEmp.loginEmail))
  );
  const isLoginCredentialLocked = Boolean(
    editingEmp && hasStaffLogin(editingEmp) && form.loginEnabled
  );
  const needsInitialPassword = Boolean(
    form.loginEnabled && (!editingEmp || !hasStaffLogin(editingEmp) || !editingEmp.authUid)
  );

  const callStaffAccountApi = async (method, bodyPayload) => {
    const token = await user.getIdToken();
    const resp = await fetch('/api/webapp/staff-account', {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(bodyPayload),
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const err = new Error(json?.message || json?.error || `HTTP_${resp.status}`);
      err.status = resp.status;
      err.code = json?.error || '';
      err.reason = json?.reason || '';
      throw err;
    }
    return json;
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setDrawerError('');
    if (loginBlocked) {
      setDrawerError(loginQuotaCheck.reason);
      return;
    }

    const cleanLoginEmailInput = String(form.loginEmail || '').trim().toLowerCase();
    const lockedLegacyPhone = isLoginCredentialLocked && isLegacyPhoneStaffLogin
      ? normalizeVnPhoneInput(editingEmp?.loginPhone || editingEmp?.loginEmail || form.phone)
      : '';
    const cleanPhone = lockedLegacyPhone || normalizeVnPhoneInput(form.phone);
    const targetBranches = Array.isArray(form.branchIds) && form.branchIds.length > 0 ? form.branchIds : [defaultBranchId];
    const targetStaffId = editingId || `EMP-${Date.now().toString().slice(-6)}`;

    const useLegacyPhoneLogin = Boolean(
      isLegacyPhoneStaffLogin && !cleanLoginEmailInput && cleanPhone.length >= 9 && cleanPhone.length <= 11
    );

    if (form.loginEnabled) {
      if (!useLegacyPhoneLogin && !isValidRealStaffEmail(cleanLoginEmailInput)) {
        setDrawerError('Vui lòng nhập Email / Gmail hợp lệ để cấp tài khoản đăng nhập cho nhân viên.');
        return;
      }
      if (needsInitialPassword && String(form.password || '').length < 6) {
        setDrawerError('Mật khẩu khởi tạo tối thiểu 6 ký tự.');
        return;
      }
    }

    const salaryType = form.salaryType === 'hourly' || form.salaryType === 'monthly' ? form.salaryType : 'shift';
    const cleanStartDate = parseDmyStrict(form.startDate) || form.startDate.trim() || getTodayDmy();

    const targetAccessRole = form.accessRole === 'manager' ? 'manager' : 'staff';
    const targetSystemRoleId = form.systemRoleId || targetAccessRole;
    const targetDefaultPortal = targetSystemRoleId === 'kitchen' ? 'kitchen' : 'pos';

    let apiAccountFields = {};

    if (user?.uid && wsId) {
      setSavingStaff(true);
      try {
        if (form.loginEnabled) {
          if (needsInitialPassword) {
            const res = await callStaffAccountApi('POST', {
              wsId,
              staffId: targetStaffId,
              name: form.name.trim(),
              ...(useLegacyPhoneLogin
                ? { phone: cleanPhone }
                : { email: cleanLoginEmailInput, ...(cleanPhone ? { phone: cleanPhone } : {}) }),
              accessRole: targetAccessRole,
              systemRoleId: targetSystemRoleId,
              defaultPortal: targetDefaultPortal,
              branchIds: targetBranches,
              password: form.password,
            });
            apiAccountFields = {
              loginEnabled: true,
              loginPhone: useLegacyPhoneLogin ? (res.loginPhone || cleanPhone) : '',
              loginEmail: res.loginEmail || (useLegacyPhoneLogin ? `${cleanPhone}@phone.filedilam.vn` : cleanLoginEmailInput),
              authUid: res.staffUid || res.uid || editingEmp?.authUid || '',
              provisionedBy: 'admin_api',
              accountLocked: false,
            };
          } else if (editingEmp?.authUid || editingEmp?.provisionedBy === 'admin_api') {
            await callStaffAccountApi('PATCH', {
              wsId,
              staffId: targetStaffId,
              action: 'update',
              name: form.name.trim(),
              phone: cleanPhone,
              accessRole: targetAccessRole,
              systemRoleId: targetSystemRoleId,
              defaultPortal: targetDefaultPortal,
              branchIds: targetBranches,
            });
            apiAccountFields = {
              loginEnabled: true,
              loginPhone: useLegacyPhoneLogin ? cleanPhone : '',
              loginEmail:
                editingEmp?.loginEmail ||
                (useLegacyPhoneLogin ? `${cleanPhone}@phone.filedilam.vn` : cleanLoginEmailInput),
              authUid: editingEmp?.authUid || '',
              provisionedBy: 'admin_api',
            };
          }
        } else if (editingEmp && hasStaffLogin(editingEmp) && (editingEmp.authUid || editingEmp.provisionedBy === 'admin_api')) {
          await callStaffAccountApi('PATCH', {
            wsId,
            staffId: targetStaffId,
            action: 'revoke',
          });
          apiAccountFields = {
            loginEnabled: false,
            accountLocked: false,
          };
        }
      } catch (err) {
        if (err.status === 409 || err.code === 'STAFF_ACCOUNT_CONFLICT') {
          const reason = String(err.reason || '').toUpperCase();
          if (reason === 'GOOGLE_ACCOUNT_EXISTS' || reason === 'EXISTING_ACCOUNT_PROTECTED') {
            setDrawerError('Email này đã có tài khoản riêng trên hệ thống — không thể ghi đè mật khẩu. Vui lòng dùng Email khác.');
          } else {
            setDrawerError(
              err.message && err.message !== 'STAFF_ACCOUNT_CONFLICT'
                ? translateAppError(
                    err,
                    'Email hoặc tài khoản này đang thuộc một cửa hàng khác hoặc tài khoản Chủ cửa hàng.'
                  )
                : 'Email hoặc tài khoản này đang thuộc một cửa hàng khác hoặc tài khoản Chủ cửa hàng.'
            );
          }
        } else if (err.status === 403 && /QUOTA/i.test(String(err.code || err.message))) {
          setDrawerError(
            translateAppError(err, loginQuotaCheck.reason || 'Đã đạt giới hạn nhân viên của gói hiện tại.')
          );
        } else {
          setDrawerError(
            translateAppError(err, 'Không thể đồng bộ tài khoản nhân viên. Vui lòng thử lại.')
          );
        }
        setSavingStaff(false);
        return;
      }
      setSavingStaff(false);
    } else if (form.loginEnabled) {
      apiAccountFields = {
        loginEnabled: true,
        loginPhone: useLegacyPhoneLogin ? cleanPhone : '',
        loginEmail: useLegacyPhoneLogin ? `${cleanPhone}@phone.filedilam.vn` : cleanLoginEmailInput,
        accountLocked: false,
      };
    } else {
      apiAccountFields = {
        loginEnabled: false,
        accountLocked: false,
      };
    }

    const resolvedLoginEmail =
      (isLoginCredentialLocked ? editingEmp?.loginEmail : '') ||
      apiAccountFields.loginEmail ||
      editingEmp?.loginEmail ||
      (useLegacyPhoneLogin ? `${cleanPhone}@phone.filedilam.vn` : cleanLoginEmailInput);
    const resolvedLoginPhone = useLegacyPhoneLogin
      ? ((isLoginCredentialLocked ? editingEmp?.loginPhone : '') ||
          apiAccountFields.loginPhone ||
          cleanPhone ||
          editingEmp?.loginPhone ||
          '')
      : '';

    const payload = {
      isDemo: editingEmp?.isDemo !== undefined ? editingEmp.isDemo : false,
      name: form.name.trim(),
      phone: cleanPhone || form.phone.trim(),
      role: form.role.trim() || resolveEmpRoleLabel(targetSystemRoleId, effectiveCustomRoles),
      salaryType,
      payPerShift: Math.max(0, Number(form.payPerShift) || 0),
      hourlyRate: Math.max(0, Number(form.hourlyRate) || 0),
      monthlySalary: Math.max(0, Number(form.monthlySalary) || 0),
      commissionRate: Math.max(0, Math.min(100, Number(form.commissionRate) || 0)),
      otRate: Math.max(0, Number(form.otRate) || 0),
      allowance: Math.max(0, Number(form.allowance) || 0),
      bonus: Math.max(0, Number(form.bonus) || 0),
      deduction: Math.max(0, Number(form.deduction) || 0),
      startDate: cleanStartDate,
      status: form.status === 'inactive' ? 'inactive' : 'active',
      idCard: form.idCard.trim(),
      bankCode: form.bankCode.trim(),
      bankAcc: form.bankAcc.trim(),
      accessRole: targetAccessRole,
      systemRoleId: targetSystemRoleId,
      defaultPortal: targetDefaultPortal,
      branchIds: targetBranches,
      loginEnabled: Boolean(form.loginEnabled),
      ...(form.loginEnabled
        ? {
            loginPhone: resolvedLoginPhone,
            loginEmail: resolvedLoginEmail,
          }
        : {}),
      ...apiAccountFields,
    };

    if (editingId) {
      onLocalStaffUpdate?.(editingId, payload);
      if (user?.uid && wsId && roleMode === 'owner') {
        setDoc(
          doc(db, 'webapp_workspaces', wsId, 'staff', editingId),
          { ...payload, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {});
      }
      showToastMsg(`Đã lưu hồ sơ ${payload.name} (${editingId}).`);
    } else {
      const emp = { id: targetStaffId, isDemo: false, ...payload };
      onLocalStaffAdd?.(emp);
      if (user?.uid && wsId && roleMode === 'owner') {
        setDoc(
          doc(db, 'webapp_workspaces', wsId, 'staff', targetStaffId),
          { ...emp, createdAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {});
      }
      showToastMsg(`Đã thêm nhân viên ${emp.name} (${targetStaffId}).`);
    }
    setDrawerOpen(false);
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    if (!resetPwdEmp) return;
    if (String(resetPwdValue || '').length < 6) {
      setResetPwdError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    setResetPwdError('');
    if (!isDemoMode && user?.uid && wsId && resetPwdEmp.loginEnabled) {
      setResetPwdBusy(true);
      try {
        await callStaffAccountApi('PATCH', {
          wsId,
          staffId: resetPwdEmp.id,
          action: 'reset_password',
          password: resetPwdValue,
        });
      } catch (err) {
        if (err.status === 404 || err.code === 'STAFF_ACCOUNT_NOT_FOUND') {
          const staffRealEmail = isValidRealStaffEmail(resetPwdEmp.loginEmail)
            ? String(resetPwdEmp.loginEmail).trim().toLowerCase()
            : '';
          const cleanPhone = normalizeVnPhoneInput(resetPwdEmp.phone || resetPwdEmp.loginPhone || '');
          if (staffRealEmail || (cleanPhone.length >= 9 && cleanPhone.length <= 11)) {
            try {
              const targetBranches =
                Array.isArray(resetPwdEmp.branchIds) && resetPwdEmp.branchIds.length > 0
                  ? resetPwdEmp.branchIds
                  : [defaultBranchId];
              const res = await callStaffAccountApi('POST', {
                wsId,
                staffId: resetPwdEmp.id,
                name: String(resetPwdEmp.name || '').trim() || 'Nhân viên',
                ...(staffRealEmail
                  ? { email: staffRealEmail, ...(cleanPhone ? { phone: cleanPhone } : {}) }
                  : { phone: cleanPhone }),
                accessRole: resetPwdEmp.accessRole === 'manager' ? 'manager' : 'staff',
                systemRoleId: resolveEmpSystemRole(resetPwdEmp),
                defaultPortal: resolveEmpSystemRole(resetPwdEmp) === 'kitchen' ? 'kitchen' : 'pos',
                branchIds: targetBranches,
                password: resetPwdValue,
              });
              onLocalStaffUpdate?.(resetPwdEmp.id, {
                loginEnabled: true,
                authUid: res.staffUid || res.uid || resetPwdEmp.authUid || '',
                loginEmail: res.loginEmail || (staffRealEmail || `${cleanPhone}@phone.filedilam.vn`),
                loginPhone: staffRealEmail ? '' : (res.loginPhone || res.phone || cleanPhone),
                provisionedBy: 'admin_api',
                accountLocked: false,
              });
            } catch (postErr) {
              setResetPwdError(
                translateAppError(postErr, 'Không thể cấp lại tài khoản nhân viên.')
              );
              setResetPwdBusy(false);
              return;
            }
          } else {
            setResetPwdError('Nhân viên chưa có Email hoặc SĐT hợp lệ để cấp lại tài khoản.');
            setResetPwdBusy(false);
            return;
          }
        } else {
          setResetPwdError(translateAppError(err, 'Không thể đổi mật khẩu nhân viên.'));
          setResetPwdBusy(false);
          return;
        }
      }
      setResetPwdBusy(false);
    }
    showToastMsg(`Đã đổi / cấp lại mật khẩu đăng nhập cho ${resetPwdEmp.name}.`);
    setResetPwdEmp(null);
    setResetPwdValue('');
  };

  const handleConfirmToggleLock = async (emp) => {
    if (!emp) return;
    const nextLocked = !emp.accountLocked;
    if (user?.uid && wsId && (emp.authUid || emp.provisionedBy === 'admin_api')) {
      try {
        await callStaffAccountApi('PATCH', {
          wsId,
          staffId: emp.id,
          action: 'toggle_lock',
          locked: nextLocked,
        });
      } catch (err) {
        showToastMsg(
          translateAppError(err, 'Không thể cập nhật trạng thái khóa tài khoản.'),
          'err'
        );
        return;
      }
    }
    onLocalStaffUpdate?.(emp.id, { accountLocked: nextLocked });
    showToastMsg(
      nextLocked
        ? `Đã khóa tài khoản đăng nhập của ${emp.name}.`
        : `Đã mở khóa tài khoản đăng nhập cho ${emp.name}.`
    );
  };

  const handleConfirmToggleStatus = async (emp) => {
    if (!emp) return;
    const nextStatus = emp.status === 'inactive' ? 'active' : 'inactive';
    const nextLocked = nextStatus === 'inactive';
    if (user?.uid && wsId && hasStaffLogin(emp) && (emp.authUid || emp.provisionedBy === 'admin_api')) {
      try {
        await callStaffAccountApi('PATCH', {
          wsId,
          staffId: emp.id,
          action: 'toggle_lock',
          locked: nextLocked,
        });
      } catch {}
    }
    onLocalStaffUpdate?.(emp.id, {
      status: nextStatus,
      ...(hasStaffLogin(emp) ? { accountLocked: nextLocked } : {}),
    });
    if (user?.uid && wsId && roleMode === 'owner') {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'staff', emp.id),
        {
          status: nextStatus,
          ...(hasStaffLogin(emp) ? { accountLocked: nextLocked } : {}),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    }
    showToastMsg(
      nextStatus === 'inactive'
        ? `Đã ngừng hoạt động nhân sự ${emp.name}.`
        : `Đã kích hoạt lại nhân sự ${emp.name}.`
    );
  };

  const handleConfirmRevoke = async (emp) => {
    if (!emp) return;
    if (user?.uid && wsId && (emp.authUid || emp.provisionedBy === 'admin_api')) {
      try {
        await callStaffAccountApi('PATCH', {
          wsId,
          staffId: emp.id,
          action: 'revoke',
        });
      } catch (err) {
        showToastMsg(translateAppError(err, 'Không thể thu hồi quyền đăng nhập.'), 'err');
        return;
      }
    }
    onLocalStaffUpdate?.(emp.id, { loginEnabled: false, accountLocked: false });
    showToastMsg(`Đã thu hồi quyền đăng nhập của ${emp.name} (lịch sử ${emp.id} được giữ nguyên).`);
  };

  const shiftTemplates = useMemo(
    () => normalizeShiftTemplates(workspace?.shiftTemplates),
    [workspace?.shiftTemplates]
  );

  const handleAssignRoster = (slotKey, empName, legacyKey = '') => {
    const wk = currentWeek.weekKey;
    const nextWeekMap = { ...activeWeekRoster, [slotKey]: empName };
    if (legacyKey && legacyKey !== slotKey && legacyKey in nextWeekMap) {
      nextWeekMap[legacyKey] = '';
    }
    if (typeof onLocalRosterWeekReplace === 'function') {
      onLocalRosterWeekReplace(wk, nextWeekMap);
    } else {
      onLocalRosterChange?.(wk, slotKey, empName);
    }
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'roster', wk),
        { ...nextWeekMap, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
  };

  const handleCopyPrevWeek = () => {
    const source = rosterByWeek?.[prevWeek.weekKey] || rosterByWeek?.default || {};
    if (!Object.keys(source).length) {
      setMsg('Tuần trước chưa có lịch ca để sao chép.');
      setTimeout(() => setMsg(''), 2500);
      return;
    }
    const wk = currentWeek.weekKey;
    onLocalRosterWeekReplace?.(wk, source);
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'roster', wk),
        { ...source, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    setMsg(`Đã sao chép lịch từ tuần ${prevWeek.rangeLabel}.`);
    setTimeout(() => setMsg(''), 2800);
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Unified Sticky Toolbar */}
      <header data-tour="hr-toolbar" className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-wrap lg:flex-nowrap">
        <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap lg:flex-nowrap">
          {subTab === 'directory' ? (
            <>
              <div className="relative w-44 xl:w-56 min-w-0 shrink">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm tên, SĐT, mã NV..."
                  className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <FilterDropdown
                label="Tài khoản app"
                value={loginFilter}
                onChange={setLoginFilter}
                options={[
                  { value: 'ALL', label: 'Tất cả nhân sự' },
                  { value: 'has_login', label: 'Đã cấp tài khoản' },
                  { value: 'no_login', label: 'Chưa cấp TK' },
                ]}
              />
              <FilterDropdown
                label="Trạng thái"
                value={staffStatusFilter}
                onChange={setStaffStatusFilter}
                options={[
                  { value: 'active', label: 'Đang hoạt động' },
                  { value: 'cancelled', label: 'Đã hủy' },
                  { value: 'all', label: 'Tất cả' },
                ]}
              />
            </>
          ) : subTab === 'roles' ? (
            <div className="relative w-44 xl:w-56 min-w-0 shrink">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={roleQuery}
                onChange={(e) => setRoleQuery(e.target.value)}
                placeholder="Tìm tên vai trò..."
                className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
              />
              {roleQuery && (
                <button
                  type="button"
                  onClick={() => setRoleQuery('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 shrink-0">
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white h-9">
                <button
                  type="button"
                  onClick={() => setWeekOffset((w) => w - 1)}
                  className="h-full px-2 text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-l-lg transition"
                  title="Tuần trước"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setWeekOffset(0)}
                  className="h-full px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 tabular-nums whitespace-nowrap border-x border-slate-100"
                  title="Quay về tuần hiện tại"
                >
                  Tuần {currentWeek.rangeLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setWeekOffset((w) => w + 1)}
                  className="h-full px-2 text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-r-lg transition"
                  title="Tuần sau"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={handleCopyPrevWeek}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5 text-slate-400" />
                <span>Chép tuần trước</span>
              </button>
            </div>
          )}

          {msg && (
            <span className={`text-xs font-medium truncate ${msgTone === 'err' ? 'text-rose-600' : 'text-[var(--fdl-primary-text)]'}`}>
              {msg}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenTour && (
            <button
              type="button"
              onClick={() => onOpenTour(subTab === 'roles' ? 'hr_roles' : subTab === 'roster' ? 'hr_roster' : 'hr_staff')}
              title="Hướng dẫn nhanh"
              aria-label="Hướng dẫn nhanh"
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-[var(--fdl-primary-text)] inline-flex items-center justify-center transition shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={subTab === 'roles' ? openCreateRoleDrawer : openCreateDrawer}
            title={subTab === 'roles' ? 'Tạo vai trò mới' : 'Thêm nhân viên'}
            aria-label={subTab === 'roles' ? 'Tạo vai trò mới' : 'Thêm nhân viên'}
            className="h-9 w-9 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] inline-flex items-center justify-center transition shrink-0 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Tab 1: Danh sách Hồ sơ Nhân sự */}
      {subTab === 'directory' && (
        <div data-tour="hr-list" className="flex-1 min-h-0 overflow-auto">
          <div className="border-b border-slate-200 bg-slate-50/40 px-4 xl:px-5 py-2 flex items-center gap-x-6 gap-y-1.5 flex-wrap text-xs">
            <div className="inline-flex items-center gap-2">
              <span className="font-light text-slate-900">Mã cửa hàng:</span>
              <span className="font-mono font-semibold text-slate-900">{shopCodeValue || 'Chưa cấp'}</span>
            </div>
            <div className="inline-flex items-center gap-2">
              <span className="font-light text-slate-900">Mã Chủ cửa hàng:</span>
              <span className="font-mono font-semibold text-slate-900">{ownerCodeValue || 'Chưa cấp'}</span>
            </div>
          </div>
          <MobileListView
            isEmpty={filteredStaff.length === 0}
            emptyText="Chưa có nhân viên nào phù hợp. Bấm + để khai báo hồ sơ."
          >
            {filteredStaff.map((emp) => {
              const empHasLogin = hasStaffLogin(emp);
              const empLocked = Boolean(emp.accountLocked);
              const empSysRole = resolveEmpSystemRole(emp);
              const empSysRoleLabel = resolveEmpRoleLabel(empSysRole, effectiveCustomRoles);
              const cleanLoginId = empHasLogin ? formatUserIdentity(emp.loginEmail || emp.loginPhone) : '';
              const isCancelled =
                emp.status === 'cancelled' ||
                emp.active === false ||
                Boolean(emp.deletedAt || emp.deletedAtMs);
              const isInactive = isCancelled || emp.status === 'inactive';
              return (
                <MobileListRow
                  key={`mob-${emp.id}`}
                  dimmed={isInactive}
                  onClick={() => {
                    setExpandedStaffId((cur) => (cur === emp.id ? null : emp.id));
                    setActiveExpandTab('info');
                  }}
                  title={`${emp.name} (${emp.role || 'Nhân viên'})`}
                  rightTop={
                    <span className={isCancelled ? 'text-rose-600 font-medium' : isInactive ? 'text-slate-500 font-medium' : 'text-[var(--fdl-primary-text)]'}>
                      {isCancelled ? 'Đã hủy' : isInactive ? 'Nghỉ việc' : 'Đang làm'}
                    </span>
                  }
                  subtitle={`${emp.id} • ${emp.phone || cleanLoginId || 'Chưa có SĐT'}`}
                  rightBottom={
                    isCancelled
                      ? 'Đã hủy'
                      : empLocked
                      ? 'Đã khóa TK'
                      : empHasLogin
                      ? `${empSysRoleLabel} (${cleanLoginId || 'Đã cấp TK'})`
                      : 'Chưa cấp TK'
                  }
                />
              );
            })}
          </MobileListView>
          <table className="hidden md:table w-full text-left border-collapse">
            <thead>
              <tr className="text-xs font-semibold text-slate-700">
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Mã NV</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Họ tên &amp; Liên hệ</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Vị trí công việc</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Đăng nhập phần mềm</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Trạng thái</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Lương cơ bản</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Đơn giá OT</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Phụ cấp / tháng</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Lịch tuần này</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 w-24"></th>
              </tr>
            </thead>
            <tbody>
              {filteredStaff.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                    Chưa có nhân viên nào phù hợp. Bấm &ldquo;Thêm nhân viên&rdquo; để khai báo hồ sơ.
                  </td>
                </tr>
              )}
              {filteredStaff.map((emp) => {
                const weekSlots = Object.values(activeWeekRoster || {}).filter((n) => n === emp.name).length;
                const empHasLogin = hasStaffLogin(emp);
                const empLocked = Boolean(emp.accountLocked);
                const cleanIdentity = empHasLogin ? formatUserIdentity(emp.loginEmail || emp.loginPhone) : '';
                const empSalaryType = emp.salaryType === 'hourly' || emp.salaryType === 'monthly' ? emp.salaryType : 'shift';
                const primaryRate =
                  empSalaryType === 'hourly'
                    ? Number(emp.hourlyRate ?? emp.payPerShift ?? emp.shiftRate ?? 0)
                    : empSalaryType === 'monthly'
                      ? Number(emp.monthlySalary ?? emp.payPerShift ?? emp.shiftRate ?? 0)
                      : Number(emp.payPerShift ?? emp.shiftRate ?? 0);
                const rateSuffix = empSalaryType === 'hourly' ? '/giờ' : empSalaryType === 'monthly' ? '/tháng' : '/ca';
                const commRate = Number(emp.commissionRate) || 0;
                const isCancelled =
                  emp.status === 'cancelled' ||
                  emp.active === false ||
                  Boolean(emp.deletedAt || emp.deletedAtMs);
                const isInactive = isCancelled || emp.status === 'inactive';
                const menuOpen = openMenuId === emp.id;
                const isExpanded = expandedStaffId === emp.id;
                const empRole = resolveEmpSystemRole(emp);
                const empRoleLabel = resolveEmpRoleLabel(empRole, effectiveCustomRoles);
                const empBranchNames = (
                  Array.isArray(emp.branchIds) && emp.branchIds.length > 0
                    ? emp.branchIds
                    : [defaultBranchId]
                )
                  .map((bid) => availableBranches.find((b) => b.id === bid)?.name || bid)
                  .join(', ');
                const empSessions = isExpanded ? getEmployeeSessions(emp) : [];
                return (
                  <React.Fragment key={emp.id}>
                  <tr
                    aria-expanded={isExpanded}
                    onClick={() => {
                      setExpandedStaffId((cur) => (cur === emp.id ? null : emp.id));
                      setActiveExpandTab('info');
                    }}
                    className={`group align-middle cursor-pointer hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${
                      isExpanded ? 'bg-slate-50/70' : ''
                    }`}
                  >
                    <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <ChevronRight
                          className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                            isExpanded ? 'rotate-90 text-[var(--fdl-primary)]' : ''
                          }`}
                        />
                        <span>{emp.id}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopyCode(`emp_${emp.id}`, emp.id);
                          }}
                          title={`Sao chép mã ${emp.id}`}
                          aria-label={`Sao chép mã ${emp.id}`}
                          className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 inline-flex items-center gap-1 transition"
                        >
                          {copiedKey === `emp_${emp.id}` ? (
                            <>
                              <Check className="w-3 h-3 text-[var(--fdl-primary-text)]" />
                              <span className="font-sans text-[11px] font-medium text-[var(--fdl-primary-text)]">Đã chép</span>
                            </>
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="text-xs font-semibold text-slate-900">{emp.name}</div>
                      <div className="text-[11px] font-light text-slate-900 font-mono">{emp.phone || 'Chưa có SĐT'}</div>
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-slate-900">{emp.role}</td>
                    <td className="px-3.5 py-2.5">
                      {empHasLogin ? (
                        <div>
                          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                empLocked ? 'bg-rose-500' : 'bg-[var(--fdl-primary)]'
                              }`}
                            />
                            <span>{empRoleLabel}</span>
                            <span className={`text-[11px] ${empLocked ? 'text-rose-600' : 'text-[var(--fdl-primary-text)]'}`}>
                              • {empLocked ? 'Đã khóa' : 'Đang hoạt động'}
                            </span>
                          </div>
                          {cleanIdentity && (
                            <div className="text-[11px] font-light text-slate-900 font-mono">{cleanIdentity}</div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-300 shrink-0" />
                          <span>Chưa cấp TK</span>
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                          isCancelled ? 'text-rose-600' : isInactive ? 'text-slate-400' : 'text-[var(--fdl-primary-text)]'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            isCancelled ? 'bg-rose-500' : isInactive ? 'bg-slate-300' : 'bg-[var(--fdl-primary)]'
                          }`}
                        />
                        <span>{isCancelled ? 'Đã hủy' : isInactive ? 'Đã nghỉ' : 'Đang làm'}</span>
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                      <div className="text-xs font-medium text-slate-900">
                        {formatVnd(primaryRate)}
                        <span className="text-[11px] font-light text-slate-900">{rateSuffix}</span>
                      </div>
                      {commRate > 0 && (
                        <div className="text-[11px] text-[var(--fdl-primary-text)] font-medium">+{commRate}% hoa hồng</div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-light text-slate-900 text-right tabular-nums whitespace-nowrap">
                      {formatVnd(emp.otRate || 35000)}/h
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-light text-slate-900 text-right tabular-nums whitespace-nowrap">
                      {formatVnd(emp.allowance || 0)}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-normal text-slate-900 text-right tabular-nums whitespace-nowrap">
                      {weekSlots} ca
                    </td>
                    <td data-row-menu className="px-3.5 py-2.5 text-right whitespace-nowrap relative" onClick={(e) => e.stopPropagation()}>
                      <div className="relative inline-block">
                        <button
                          type="button"
                          aria-label={`Thao tác ${emp.id}`}
                          onClick={() => setOpenMenuId((cur) => (cur === emp.id ? '' : emp.id))}
                          className="p-1.5 rounded-md text-slate-400 opacity-80 group-hover:opacity-100 hover:text-slate-800 hover:bg-slate-100 transition"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                        {menuOpen && (
                          <div className="absolute right-0 top-8 z-40 w-52 rounded-xl border border-slate-200 bg-white shadow-xl p-1 space-y-0.5 text-left animate-popover-in">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId('');
                                openEditDrawer(emp);
                              }}
                              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Pencil className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>Xem / Sửa hồ sơ</span>
                            </button>
                            {empHasLogin && !isCancelled && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId('');
                                    setResetPwdEmp(emp);
                                    setResetPwdValue('');
                                    setResetPwdShow(false);
                                    setResetPwdError('');
                                  }}
                                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <KeyRound className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span>Đổi / Cấp lại MK</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId('');
                                    setConfirmLockEmp(emp);
                                  }}
                                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  {empLocked ? (
                                    <Unlock className="w-3.5 h-3.5 text-[var(--fdl-primary-text)] shrink-0" />
                                  ) : (
                                    <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                  )}
                                  <span>{empLocked ? 'Mở khóa' : 'Khóa tài khoản'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId('');
                                    setConfirmRevokeEmp(emp);
                                  }}
                                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-amber-700 hover:bg-amber-50"
                                >
                                  <ShieldOff className="w-3.5 h-3.5 shrink-0" />
                                  <span>Thu hồi quyền</span>
                                </button>
                              </>
                            )}
                            {!isCancelled && (
                              <>
                                <div className="my-1 border-t border-slate-100" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId('');
                                    setConfirmDeleteEmp(emp);
                                  }}
                                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Hủy / Ngừng làm việc</span>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr className="bg-slate-50/70">
                      <td colSpan={10} className="p-0 border-b border-slate-200">
                        <div className="px-5 py-4 space-y-4">
                          {/* Inline 3-Tab Header */}
                          <div className="flex items-center justify-between gap-3 border-b border-slate-200 flex-wrap">
                            <div className="flex items-center gap-4">
                              {[
                                { id: 'info', label: 'Thông tin', icon: User },
                                { id: 'permissions', label: 'Phân quyền', icon: Shield },
                                { id: 'devices', label: `Thiết bị đăng nhập (${empSessions.length})`, icon: Laptop },
                              ].map((t) => {
                                const TabIcon = t.icon;
                                const active = activeExpandTab === t.id;
                                return (
                                  <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => setActiveExpandTab(t.id)}
                                    className={`pb-2.5 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                                      active
                                        ? 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                                        : 'border-transparent text-slate-600 hover:text-slate-900'
                                    }`}
                                  >
                                    <TabIcon className="w-3.5 h-3.5 shrink-0" />
                                    <span>{t.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                            <span className="text-[11px] font-light text-slate-900 pb-2">
                              {emp.name} • {emp.id}
                            </span>
                          </div>

                          {/* Tab 1: Thông tin */}
                          {activeExpandTab === 'info' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2.5 text-xs">
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Mã nhân viên</span>
                                <span className="inline-flex items-center gap-1.5">
                                  <span className="font-mono font-semibold text-slate-900">{emp.id}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyCode(`exp_emp_${emp.id}`, emp.id)}
                                    className="h-6 px-1.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1"
                                  >
                                    {copiedKey === `exp_emp_${emp.id}` ? (
                                      <>
                                        <Check className="w-3 h-3 text-[var(--fdl-primary-text)]" />
                                        <span className="text-[var(--fdl-primary-text)]">Đã chép</span>
                                      </>
                                    ) : (
                                      <Copy className="w-3 h-3 text-slate-500" />
                                    )}
                                  </button>
                                </span>
                              </div>
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Mã cửa hàng</span>
                                <span className="font-mono font-semibold text-slate-900">{shopCodeValue || 'Chưa cấp'}</span>
                              </div>
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Mã Chủ cửa hàng</span>
                                <span className="font-mono font-semibold text-slate-900">{ownerCodeValue || 'Chưa cấp'}</span>
                              </div>
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Tên hiển thị</span>
                                <span className="font-semibold text-slate-900 text-right">{emp.name}</span>
                              </div>
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Số điện thoại</span>
                                <span className="font-mono font-medium text-slate-900 text-right">
                                  {emp.phone || '—'}
                                </span>
                              </div>
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Tài khoản đăng nhập</span>
                                <span className="inline-flex items-center gap-2 text-right">
                                  {empHasLogin ? (
                                    <span className="font-mono font-medium text-slate-900">
                                      {cleanIdentity || 'Đã cấp TK'}
                                    </span>
                                  ) : (
                                    <>
                                      <span className="font-medium text-slate-500">Chưa cấp TK</span>
                                      <button
                                        type="button"
                                        onClick={() => openEditDrawer(emp)}
                                        className="h-6 px-2 rounded border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[11px] font-semibold text-[var(--fdl-primary-text)] transition whitespace-nowrap"
                                      >
                                        Cấp tài khoản &amp; mật khẩu
                                      </button>
                                    </>
                                  )}
                                </span>
                              </div>
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Gmail liên kết</span>
                                <span className="inline-flex items-center gap-1.5 text-right min-w-0">
                                  <span className="font-mono font-medium text-slate-900 truncate max-w-[180px]" title={emp.linkedEmail || ''}>
                                    {emp.linkedEmail || 'Chưa liên kết'}
                                  </span>
                                  {emp.linkedEmail && emp.linkedEmailVerified && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--fdl-primary-text)] shrink-0">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                                      <span>Đã xác thực</span>
                                    </span>
                                  )}
                                </span>
                              </div>
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Mật khẩu đăng nhập</span>
                                <span className="inline-flex items-center gap-2 text-right">
                                  <span className={`font-medium ${empHasLogin ? 'text-slate-900' : 'text-slate-500'}`}>
                                    {empHasLogin ? 'Đã thiết lập' : 'Chưa cấp'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!empHasLogin) {
                                        openEditDrawer(emp);
                                        return;
                                      }
                                      setResetPwdEmp(emp);
                                      setResetPwdValue('');
                                      setResetPwdShow(false);
                                      setResetPwdError('');
                                    }}
                                    className="h-6 px-2 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 transition whitespace-nowrap"
                                  >
                                    Đổi / Cấp lại
                                  </button>
                                </span>
                              </div>
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Vai trò hệ thống</span>
                                <span className="font-medium text-slate-900 text-right">
                                  {empRoleLabel} • {emp.role || 'Nhân viên'}
                                </span>
                              </div>
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Chi nhánh</span>
                                <span className="font-medium text-slate-900 text-right truncate max-w-[200px]" title={empBranchNames}>
                                  {empBranchNames}
                                </span>
                              </div>
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Trạng thái</span>
                                <span className={`font-semibold text-right ${isInactive ? 'text-slate-500' : 'text-[var(--fdl-primary-text)]'}`}>
                                  {isInactive ? 'Ngừng hoạt động' : empLocked ? 'Đang làm (Khóa TK)' : 'Đang hoạt động'}
                                </span>
                              </div>
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Lương cơ bản</span>
                                <span className="font-semibold text-slate-900 tabular-nums text-right">
                                  {formatVnd(primaryRate)}{rateSuffix}
                                </span>
                              </div>
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Ngày vào làm</span>
                                <span className="font-mono font-light text-slate-900 text-right">
                                  {emp.startDate || '—'}
                                </span>
                              </div>
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Số CCCD</span>
                                <span className="font-mono font-light text-slate-900 text-right">
                                  {emp.idCard || '—'}
                                </span>
                              </div>
                              <div className="py-1.5 border-b border-slate-200/70 flex items-center justify-between gap-3">
                                <span className="font-light text-slate-900">Ghi chú / Địa chỉ</span>
                                <span className="font-light text-slate-900 text-right truncate max-w-[200px]">
                                  {emp.notes || emp.address || '—'}
                                </span>
                              </div>
                            </div>
                          )}

                          {/* Tab 2: Phân quyền */}
                          {activeExpandTab === 'permissions' && (
                            <div className="space-y-3">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="text-xs font-medium text-slate-900">
                                  Ma trận quyền cho vai trò:{' '}
                                  <strong className="font-semibold text-[var(--fdl-primary-text)]">
                                    {empRoleLabel}
                                  </strong>
                                </div>
                                <span className="text-[11px] font-light text-slate-900">
                                  Lưu ý: Thay đổi bên dưới áp dụng đồng bộ cho tất cả nhân sự thuộc nhóm vai trò này.
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 divide-y sm:divide-y-0 border-y border-slate-200/70 py-2">
                                {PERMISSION_DEFINITIONS.map((perm) => {
                                  const checked = hasPermission(empRole, perm.key, resolvedRolePerms);
                                  const disabled = roleMode !== 'owner' || typeof onUpdateRolePermissions !== 'function';
                                  return (
                                    <label
                                      key={perm.key}
                                      className={`py-2 flex items-center justify-between gap-3 text-xs ${
                                        disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                                      }`}
                                    >
                                      <span className="text-slate-900 font-normal">{perm.label}</span>
                                      <input
                                        type="checkbox"
                                        disabled={disabled}
                                        checked={checked}
                                        onChange={() => handleToggleRolePermission(empRole, perm.key)}
                                        className="w-4 h-4 accent-[var(--fdl-primary)] shrink-0 cursor-pointer disabled:cursor-not-allowed"
                                      />
                                    </label>
                                  );
                                })}
                              </div>

                              <div className="flex items-center gap-2 text-[11px] font-light text-slate-900">
                                <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                <span>
                                  Quy tắc GPS cửa hàng:{' '}
                                  <strong className="font-medium text-slate-900">
                                    {resolvedSecConfig.requireGpsForStaff
                                      ? `Đang bật (${(resolvedSecConfig.storeLocations || []).length} điểm bán đã cấu hình)`
                                      : 'Đang tắt (Nhân sự đăng nhập không giới hạn vị trí)'}
                                  </strong>
                                </span>
                              </div>
                            </div>
                          )}

                          {/* Tab 3: Thiết bị đăng nhập */}
                          {activeExpandTab === 'devices' && (
                            <div className="space-y-2">
                              {empSessions.length === 0 ? (
                                <div className="py-4 text-xs font-light text-slate-900">
                                  {empHasLogin
                                    ? 'Chưa ghi nhận phiên thiết bị đang hoạt động cho nhân sự này.'
                                    : 'Nhân sự chưa được cấp tài khoản đăng nhập phần mềm.'}
                                </div>
                              ) : (
                                <div className="divide-y divide-slate-200/70 border-y border-slate-200/70">
                                  {empSessions.map((sess) => {
                                    const isCurrent = Boolean(currentDeviceId && (sess.deviceId === currentDeviceId || sess.id === currentDeviceId));
                                    return (
                                      <div key={sess.id || sess.deviceId} className="py-2.5 flex items-center justify-between gap-3 flex-wrap">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                          <Laptop className="w-4 h-4 text-slate-500 shrink-0" />
                                          <div className="min-w-0">
                                            <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                                              <span className="truncate">{sess.deviceLabel || 'Thiết bị Web'}</span>
                                              {isCurrent && (
                                                <span className="text-[11px] font-medium text-[var(--fdl-primary-text)]">
                                                  • Thiết bị này
                                                </span>
                                              )}
                                            </div>
                                            <div className="text-[11px] font-light text-slate-900 font-mono">
                                              {formatUserIdentity(sess.email)} • Hoạt động: {sess.lastActiveStr || 'Đang mở'}
                                            </div>
                                          </div>
                                        </div>
                                        {roleMode === 'owner' && onRevokeSession && !isCurrent && (
                                          <button
                                            type="button"
                                            onClick={() => setConfirmRevokeSession({ emp, session: sess })}
                                            className="h-8 px-3 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-600 inline-flex items-center gap-1.5 transition shrink-0"
                                          >
                                            <LogOut className="w-3.5 h-3.5 shrink-0" />
                                            <span>Đăng xuất từ xa</span>
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Bottom Action Bar */}
                          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2 flex-wrap">
                            {!isCancelled ? (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteEmp(emp)}
                                className="h-8 px-3 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-600 inline-flex items-center gap-1.5 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Hủy / Ngừng làm việc</span>
                              </button>
                            ) : <span />}

                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => openEditDrawer(emp)}
                                className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition"
                              >
                                <Pencil className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                <span>Chỉnh sửa</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!empHasLogin) {
                                    showToastMsg('Nhân viên chưa được cấp tài khoản đăng nhập. Hãy bấm Chỉnh sửa để cấp tài khoản.', 'err');
                                    return;
                                  }
                                  setResetPwdEmp(emp);
                                  setResetPwdValue('');
                                  setResetPwdShow(false);
                                  setResetPwdError('');
                                }}
                                className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition"
                              >
                                <KeyRound className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                <span>Đổi / Cấp lại mật khẩu</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmStatusEmp(emp)}
                                className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                                  isInactive
                                    ? 'border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] hover:opacity-90'
                                    : 'border-amber-200 bg-white hover:bg-amber-50 text-amber-700'
                                }`}
                              >
                                {isInactive ? <Unlock className="w-3.5 h-3.5 shrink-0" /> : <Lock className="w-3.5 h-3.5 shrink-0" />}
                                <span>{isInactive ? 'Kích hoạt lại' : 'Khóa / Ngừng hoạt động'}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 2: Lịch Ca & OT Theo Tuần (Lưu riêng từng tuần thật lên Firestore) */}
      {subTab === 'roster' && (
        <div data-tour="hr-list" className="flex-1 min-h-0 overflow-auto">
          <MobileListView
            isEmpty={filteredStaff.length === 0}
            emptyText="Chưa có nhân viên nào phù hợp. Bấm + để khai báo hồ sơ."
          >
            {filteredStaff.map((emp) => {
              const empHasLogin = hasStaffLogin(emp);
              const empLocked = Boolean(emp.accountLocked);
              const empSysRole = resolveEmpSystemRole(emp);
              const empSysRoleLabel = resolveEmpRoleLabel(empSysRole, effectiveCustomRoles);
              const cleanLoginId = empHasLogin ? formatUserIdentity(emp.loginEmail || emp.loginPhone) : '';
              const isCancelled =
                emp.status === 'cancelled' ||
                emp.active === false ||
                Boolean(emp.deletedAt || emp.deletedAtMs);
              const isInactive = isCancelled || emp.status === 'inactive';
              return (
                <MobileListRow
                  key={`mob-${emp.id}`}
                  dimmed={isInactive}
                  onClick={() => {
                    setExpandedStaffId((cur) => (cur === emp.id ? null : emp.id));
                    setActiveExpandTab('info');
                  }}
                  title={`${emp.name} (${emp.role || 'Nhân viên'})`}
                  rightTop={
                    <span className={isCancelled ? 'text-rose-600 font-medium' : isInactive ? 'text-slate-500 font-medium' : 'text-[var(--fdl-primary-text)]'}>
                      {isCancelled ? 'Đã hủy' : isInactive ? 'Nghỉ việc' : 'Đang làm'}
                    </span>
                  }
                  subtitle={`${emp.id} • ${emp.phone || cleanLoginId || 'Chưa có SĐT'}`}
                  rightBottom={
                    isCancelled
                      ? 'Đã hủy'
                      : empLocked
                      ? 'Đã khóa TK'
                      : empHasLogin
                      ? empSysRoleLabel
                      : 'Chưa cấp TK'
                  }
                />
              );
            })}
          </MobileListView>
          <table className="hidden md:table w-full text-left border-collapse">
            <thead>
              <tr className="text-xs font-semibold text-slate-700">
                <th className="sticky top-0 z-20 bg-white h-12 px-3.5 py-2 border-b border-slate-200 w-36 whitespace-nowrap">
                  Ca làm
                </th>
                {currentWeek.days.map((d) => (
                  <th key={d.iso} className="sticky top-0 z-20 bg-white h-12 px-2.5 py-2 border-b border-slate-200 text-center whitespace-nowrap">
                    <div className="text-slate-900">{d.label}</div>
                    <div className="text-[11px] font-mono font-light text-slate-900">{d.shortDate}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shiftTemplates.map((tpl) => (
                <tr key={tpl.id} className="group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors">
                  <td className="px-3.5 py-3 text-xs font-semibold text-slate-900 whitespace-nowrap">
                    <div>{tpl.name}</div>
                    {tpl.startTime && tpl.endTime && (
                      <div className="text-[11px] font-mono font-light text-slate-900">
                        {tpl.startTime}–{tpl.endTime}
                      </div>
                    )}
                  </td>
                  {currentWeek.days.map((d) => {
                    const key = `${tpl.id}_${d.label}`;
                    const legacyKey = resolveLegacyRosterSlotKey(tpl, d.label);
                    const val = activeWeekRoster[key] || (legacyKey ? activeWeekRoster[legacyKey] : '') || '';
                    return (
                      <td key={key} className="px-2 py-2.5">
                        <SaaSSelect
                          value={val}
                          size="xs"
                          onChange={(next) => handleAssignRoster(key, next, legacyKey)}
                          placeholder="-- Trống --"
                          options={[
                            { value: '', label: '-- Trống --' },
                            ...staffList
                              .filter(
                                (emp) =>
                                  emp &&
                                  emp.active !== false &&
                                  emp.status !== 'cancelled' &&
                                  !emp.deletedAt &&
                                  !emp.deletedAtMs
                              )
                              .map((emp) => ({ value: emp.name, label: emp.name })),
                          ]}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 3: Vai trò & Phân quyền (Bố cục 2 cột sạch — Item 32.2) */}
      {subTab === 'roles' && (
        <div data-tour="hr-list" className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Cột trái: Danh sách vai trò */}
          <div className="lg:col-span-4 lg:border-r lg:border-slate-200 divide-y divide-slate-100 bg-white">
            <div className="px-5 py-3 border-b border-slate-100">
              <div className="text-xs font-bold text-slate-900">Danh sách vai trò</div>
              <div className="text-[11px] font-light text-slate-900 mt-0.5">
                Chọn vai trò để xem và điều chỉnh ma trận quyền chi tiết
              </div>
            </div>
            {allRolesList.map((r) => {
              const isSelected = activeSelectedRole?.id === r.id;
              const memberCount = (staffList || []).filter(
                (emp) =>
                  emp &&
                  emp.active !== false &&
                  emp.status !== 'cancelled' &&
                  !emp.deletedAt &&
                  !emp.deletedAtMs &&
                  resolveEmpSystemRole(emp) === r.id
              ).length;
              return (
                <div
                  key={r.id}
                  onClick={() => setSelectedRoleId(r.id)}
                  className={`px-5 py-3.5 cursor-pointer flex items-start justify-between gap-2 transition ${
                    isSelected
                      ? 'bg-[var(--fdl-primary-soft)]'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isSelected ? 'bg-[var(--fdl-primary)]' : 'bg-slate-300'
                        }`}
                      />
                      <span
                        className={`text-xs font-semibold truncate ${
                          isSelected ? 'text-[var(--fdl-primary-text)]' : 'text-slate-900'
                        }`}
                      >
                        {r.name}
                      </span>
                      {r.system && (
                        <span className="text-[11px] font-light text-slate-900">• Hệ thống</span>
                      )}
                    </div>
                    {r.description && (
                      <p className="text-[11px] font-light text-slate-900 mt-1 line-clamp-2 pl-3.5">
                        {r.description}
                      </p>
                    )}
                    <div className="text-[11px] font-light text-slate-900 mt-1 pl-3.5 tabular-nums">
                      {memberCount} nhân sự áp dụng
                    </div>
                  </div>
                  {!r.system && (roleMode === 'owner' || isDemoMode) && (
                    <div
                      className="inline-flex items-center gap-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => openEditRoleDrawer(r)}
                        title="Sửa tên vai trò"
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-white"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRole(r)}
                        title="Xóa vai trò"
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Cột phải: Ma trận phân quyền */}
          <div className="lg:col-span-8 p-5 space-y-4 bg-white">
            {activeSelectedRole && (
              <>
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 flex-wrap">
                  <div>
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[var(--fdl-primary)]" />
                      <span>Ma trận quyền: {activeSelectedRole.name}</span>
                    </div>
                    <p className="text-xs font-light text-slate-900 mt-0.5">
                      {activeSelectedRole.description || 'Cấu hình quyền truy cập từng phân hệ cho vai trò này.'}
                    </p>
                  </div>
                  {!activeSelectedRole.system && (roleMode === 'owner' || isDemoMode) && (
                    <button
                      type="button"
                      onClick={() => openEditRoleDrawer(activeSelectedRole)}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5 text-slate-500" />
                      <span>Sửa thông tin vai trò</span>
                    </button>
                  )}
                </div>

                {roleMode !== 'owner' && !isDemoMode && (
                  <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900">
                    Chỉ Chủ cửa hàng mới có quyền thay đổi ma trận phân quyền nhân sự.
                  </div>
                )}

                <div className="divide-y divide-slate-100">
                  {PERMISSION_DEFINITIONS.map((perm) => {
                    const checked = hasPermission(activeSelectedRole.id, perm.key, resolvedRolePerms);
                    const disabled = roleMode !== 'owner' && !isDemoMode;
                    return (
                      <label
                        key={perm.key}
                        className={`py-3 flex items-center justify-between gap-4 text-xs ${
                          disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:bg-slate-50/70'
                        }`}
                      >
                        <div>
                          <div className="font-medium text-slate-900">{perm.label}</div>
                          <div className="font-mono text-[11px] font-light text-slate-900">{perm.key}</div>
                        </div>
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={checked}
                          onChange={() => handleToggleRolePermission(activeSelectedRole.id, perm.key)}
                          className="w-4 h-4 accent-[var(--fdl-primary)] shrink-0 cursor-pointer disabled:cursor-not-allowed"
                        />
                      </label>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Side Drawer Thêm / Sửa Hồ sơ Nhân sự — Chuẩn onSubmit + sticky footer */}
      <SideDrawer
        open={drawerOpen}
        onClose={() => {
          if (!savingStaff) setDrawerOpen(false);
        }}
        title={editingId ? `Cập nhật nhân sự ${editingId}` : 'Thêm nhân viên mới'}
        subtitle="Khai báo hồ sơ, chi nhánh & cấp tài khoản đăng nhập bằng Email / Gmail"
        onSubmit={handleSaveStaff}
        footer={
          <>
            <button
              type="button"
              disabled={savingStaff}
              onClick={() => setDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={loginBlocked || savingStaff}
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold transition"
            >
              {savingStaff ? 'Đang lưu...' : editingId ? 'Lưu thay đổi' : 'Thêm nhân viên'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {editingId && (
            <div className="pb-3 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap text-xs">
              <div className="inline-flex items-center gap-2">
                <span className="font-light text-slate-900">Mã NV:</span>
                <span className="font-mono font-semibold text-slate-900">{editingId}</span>
                <button
                  type="button"
                  onClick={() => handleCopyCode(`drawer_emp_${editingId}`, editingId)}
                  className="h-6 px-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1"
                >
                  {copiedKey === `drawer_emp_${editingId}` ? (
                    <>
                      <Check className="w-3 h-3 text-[var(--fdl-primary-text)]" />
                      <span className="text-[var(--fdl-primary-text)]">Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-slate-500" />
                      <span>Sao chép</span>
                    </>
                  )}
                </button>
              </div>
              {shopCodeValue && (
                <div className="inline-flex items-center gap-1.5">
                  <span className="font-light text-slate-900">Mã shop:</span>
                  <span className="font-mono font-semibold text-slate-900">{shopCodeValue}</span>
                </div>
              )}
            </div>
          )}
          {drawerError && (
            <div className="pl-2.5 border-l-2 border-rose-600 text-xs text-rose-600 font-medium py-1">
              {drawerError}
            </div>
          )}

          {/* Tier 1: Core info always visible */}
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Nguyễn Minh Anh"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Số điện thoại liên hệ
              </label>
              <input
                type="tel"
                readOnly={isLoginCredentialLocked && isLegacyPhoneStaffLogin}
                disabled={isLoginCredentialLocked && isLegacyPhoneStaffLogin}
                value={form.phone}
                onChange={(e) => {
                  if (isLoginCredentialLocked && isLegacyPhoneStaffLogin) return;
                  setForm((f) => ({ ...f, phone: e.target.value }));
                }}
                placeholder="0909123456"
                className={`w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)] ${
                  isLoginCredentialLocked && isLegacyPhoneStaffLogin ? 'bg-slate-50 text-slate-500 cursor-not-allowed' : ''
                }`}
              />
              {isLoginCredentialLocked && isLegacyPhoneStaffLogin && (
                <p className="mt-1 text-[11px] font-light text-slate-900">
                  Tài khoản SĐT cũ — thu hồi quyền đăng nhập nếu cần đổi
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Vị trí công việc</label>
              <input
                type="text"
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                placeholder="Thu ngân / Kho / Thợ"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Vai trò hệ thống</label>
              <SaaSSelect
                size="md"
                value={form.systemRoleId || form.accessRole}
                onChange={(val) => {
                  const mappedAccess = resolveFirestoreAccessRole(val, effectiveCustomRoles);
                  setForm((f) => ({
                    ...f,
                    systemRoleId: val,
                    accessRole: mappedAccess,
                  }));
                }}
                options={[
                  { value: 'staff', label: 'Thu ngân' },
                  { value: 'manager', label: 'Quản lý' },
                  { value: 'service_staff', label: 'Phục vụ / KTV' },
                  { value: 'kitchen', label: 'Bếp / Pha chế' },
                  ...effectiveCustomRoles.map((r) => ({ value: r.id, label: r.name })),
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {form.accessRole === 'manager' && availableBranches.length > 1
                  ? 'Chi nhánh quản lý (Quản lý chuỗi)'
                  : 'Chi nhánh làm việc'}
              </label>
              {availableBranches.length <= 1 ? (
                <div className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs text-slate-900 flex items-center gap-1.5 truncate">
                  <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="truncate">{availableBranches[0]?.name || 'Kho chính cửa hàng'}</span>
                </div>
              ) : form.accessRole === 'manager' ? (
                <div className="space-y-1 max-h-28 overflow-y-auto border border-slate-200 rounded-lg p-2 bg-white">
                  {availableBranches.map((br) => {
                    const checked = (form.branchIds || []).includes(br.id);
                    return (
                      <label key={br.id} className="flex items-center gap-2 text-xs text-slate-900 cursor-pointer py-0.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? Array.from(new Set([...(form.branchIds || []), br.id]))
                              : (form.branchIds || []).filter((id) => id !== br.id);
                            setForm((f) => ({ ...f, branchIds: next.length ? next : [defaultBranchId] }));
                          }}
                          className="w-3.5 h-3.5 accent-[var(--fdl-primary)]"
                        />
                        <span className="truncate">{br.name}</span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <SaaSSelect
                  size="md"
                  value={(form.branchIds && form.branchIds[0]) || defaultBranchId}
                  onChange={(bid) => setForm((f) => ({ ...f, branchIds: [bid] }))}
                  options={availableBranches.map((br) => ({ value: br.id, label: br.name }))}
                />
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer select-none">
                <KeyRound className="w-3.5 h-3.5 text-[var(--fdl-primary)]" />
                <span>Cấp quyền đăng nhập</span>
              </label>
              <input
                type="checkbox"
                checked={form.loginEnabled}
                onChange={(e) => setForm((f) => ({ ...f, loginEnabled: e.target.checked }))}
                className="w-4 h-4 accent-[var(--fdl-primary)] cursor-pointer"
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-light text-slate-900">
              <span>
                Hạn mức gói hiện tại: <strong className="font-semibold text-slate-900">{loginQuotaCheck.usedTotal}/{Number(limits?.maxStaff ?? 0)} TK</strong>
                {Number(limits?.maxManagers ?? 0) > 0 ? ` • Quản lý: ${loginQuotaCheck.usedManagers}/${limits.maxManagers}` : ''}
              </span>
              {Number(limits?.maxStaff ?? 0) < 20 && onOpenPricing && (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenPricing();
                  }}
                  className="font-semibold text-[var(--fdl-primary-text)] hover:underline"
                >
                  Nâng cấp
                </button>
              )}
            </div>

            {loginBlocked && (
              <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900 space-y-1.5">
                <div>{loginQuotaCheck.reason}</div>
                {onOpenPricing && (
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onOpenPricing();
                    }}
                    className="h-7 px-2.5 rounded-md bg-slate-900 text-white text-[11px] font-semibold"
                  >
                    Xem bảng giá nâng cấp
                  </button>
                )}
              </div>
            )}

            {form.loginEnabled && (
              <div className="space-y-3">
                {!(isLoginCredentialLocked && isLegacyPhoneStaffLogin) && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Email / Gmail đăng nhập *
                    </label>
                    <input
                      type="email"
                      required={!isLegacyPhoneStaffLogin}
                      readOnly={isLoginCredentialLocked}
                      disabled={isLoginCredentialLocked}
                      value={form.loginEmail}
                      onChange={(e) => {
                        if (isLoginCredentialLocked) return;
                        setForm((f) => ({ ...f, loginEmail: e.target.value }));
                      }}
                      placeholder="nhanvien@gmail.com"
                      className={`w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)] ${
                        isLoginCredentialLocked ? 'bg-slate-50 text-slate-500 cursor-not-allowed' : ''
                      }`}
                    />
                    {isLoginCredentialLocked && (
                      <p className="mt-1 text-[11px] font-light text-slate-900">
                        Thu hồi quyền đăng nhập nếu cần đổi Email đăng nhập
                      </p>
                    )}
                  </div>
                )}
                {needsInitialPassword ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Mật khẩu khởi tạo (tối thiểu 6 ký tự) *
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required={needsInitialPassword}
                        minLength={6}
                        autoComplete="new-password"
                        value={form.password}
                        onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                        placeholder="Nhập mật khẩu để nhân viên đăng nhập"
                        className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)] [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          editingEmp?.accountLocked ? 'bg-rose-500' : 'bg-[var(--fdl-primary)]'
                        }`}
                      />
                      <span>
                        TK: <strong className="font-mono text-slate-900">{formatUserIdentity(editingEmp?.loginEmail || editingEmp?.loginPhone || form.phone)}</strong>
                        {editingEmp?.accountLocked ? ' (Đã khóa)' : ' (Đang hoạt động)'}
                      </span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setResetPwdEmp(editingEmp);
                          setResetPwdValue('');
                          setResetPwdShow(false);
                          setResetPwdError('');
                        }}
                        className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
                      >
                        Đổi / Cấp lại mật khẩu
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmLockEmp(editingEmp)}
                        className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
                      >
                        {editingEmp?.accountLocked ? 'Mở khóa' : 'Khóa TK'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRevokeEmp(editingEmp)}
                        className="h-7 px-2.5 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-[11px] font-semibold text-rose-600"
                      >
                        Thu hồi
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100">
            <div className="text-[13px] font-semibold font-heading text-slate-900 mb-2.5">Chế độ lương &amp; Hoa hồng</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Hình thức tính lương</label>
                <SaaSSelect
                  size="md"
                  value={form.salaryType}
                  onChange={(val) => setForm((f) => ({ ...f, salaryType: val }))}
                  options={SALARY_TYPE_OPTIONS}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {form.salaryType === 'hourly'
                    ? 'Lương mỗi giờ (đ)'
                    : form.salaryType === 'monthly'
                      ? 'Lương cứng tháng (đ)'
                      : 'Lương mỗi ca (đ)'}
                </label>
                <input
                  type="number"
                  min="0"
                  step={form.salaryType === 'monthly' ? '50000' : '1000'}
                  value={
                    form.salaryType === 'hourly'
                      ? form.hourlyRate
                      : form.salaryType === 'monthly'
                        ? form.monthlySalary
                        : form.payPerShift
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((f) =>
                      f.salaryType === 'hourly'
                        ? { ...f, hourlyRate: val }
                        : f.salaryType === 'monthly'
                          ? { ...f, monthlySalary: val }
                          : { ...f, payPerShift: val }
                    );
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">% Hoa hồng doanh số</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={form.commissionRate}
                  onChange={(e) => setForm((f) => ({ ...f, commissionRate: e.target.value }))}
                  placeholder="0"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>
            </div>
          </div>

          {/* Tier 2: Collapsible Extended Info (closed by default) */}
          <div className="pt-3 border-t border-slate-200">
            <button
              type="button"
              aria-expanded={showExtended}
              onClick={() => setShowExtended((prev) => !prev)}
              className="w-full flex items-center justify-between py-1.5 text-xs font-semibold text-slate-700 hover:text-[var(--fdl-primary-text)] transition"
            >
              <span>Thông tin mở rộng</span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                  showExtended ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showExtended && (
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Đơn giá OT / giờ (đ)</label>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={form.otRate}
                      onChange={(e) => setForm((f) => ({ ...f, otRate: e.target.value }))}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Phụ cấp tháng (đ)</label>
                    <input
                      type="number"
                      min="0"
                      step="10000"
                      value={form.allowance}
                      onChange={(e) => setForm((f) => ({ ...f, allowance: e.target.value }))}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Thưởng kỳ này (đ)</label>
                    <input
                      type="number"
                      min="0"
                      step="10000"
                      value={form.bonus}
                      onChange={(e) => setForm((f) => ({ ...f, bonus: e.target.value }))}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Khấu trừ / Tạm ứng (đ)</label>
                    <input
                      type="number"
                      min="0"
                      step="10000"
                      value={form.deduction}
                      onChange={(e) => setForm((f) => ({ ...f, deduction: e.target.value }))}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ngày vào làm (dd/mm/yyyy)</label>
                    <input
                      type="text"
                      maxLength={10}
                      value={form.startDate}
                      onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                      onBlur={() => {
                        const parsed = parseDmyStrict(form.startDate);
                        if (parsed) setForm((f) => ({ ...f, startDate: parsed }));
                      }}
                      placeholder="dd/mm/yyyy"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Trạng thái làm việc</label>
                    <SaaSSelect
                      size="md"
                      value={form.status}
                      onChange={(val) => setForm((f) => ({ ...f, status: val }))}
                      options={STAFF_STATUS_OPTIONS}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Số CCCD</label>
                    <input
                      type="text"
                      value={form.idCard}
                      onChange={(e) => setForm((f) => ({ ...f, idCard: e.target.value }))}
                      placeholder="079095001234"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ngân hàng nhận lương</label>
                    <SaaSSelect
                      size="md"
                      value={form.bankCode}
                      onChange={(val) => setForm((f) => ({ ...f, bankCode: val }))}
                      options={[
                        { value: '', label: '-- Chưa chọn --' },
                        ...VIETQR_BANKS.map((b) => ({
                          value: b.code,
                          label: `${b.shortName} (${b.code})`,
                        })),
                        ...(form.bankCode &&
                        !VIETQR_BANKS.some((b) => b.code === form.bankCode)
                          ? [{ value: form.bankCode, label: form.bankCode }]
                          : []),
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Số tài khoản (STK)</label>
                    <input
                      type="text"
                      value={form.bankAcc}
                      onChange={(e) => setForm((f) => ({ ...f, bankAcc: e.target.value }))}
                      placeholder="0123456789"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </SideDrawer>

      {/* Side Drawer Đổi mật khẩu nhân viên */}
      <SideDrawer
        open={Boolean(resetPwdEmp)}
        onClose={() => {
          if (!resetPwdBusy) setResetPwdEmp(null);
        }}
        title={resetPwdEmp ? `Đổi / Cấp lại mật khẩu — ${resetPwdEmp.name}` : 'Đổi / Cấp lại mật khẩu'}
        subtitle={resetPwdEmp ? `Tài khoản: ${formatUserIdentity(resetPwdEmp.loginEmail || resetPwdEmp.loginPhone)}` : ''}
        onSubmit={handleResetPasswordSubmit}
        footer={
          <>
            <button
              type="button"
              disabled={resetPwdBusy}
              onClick={() => setResetPwdEmp(null)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={resetPwdBusy}
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 text-white text-xs font-semibold transition"
            >
              {resetPwdBusy ? 'Đang cập nhật...' : 'Lưu mật khẩu mới'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {resetPwdError && (
            <div className="pl-2.5 border-l-2 border-rose-600 text-xs text-rose-600 font-medium py-1">
              {resetPwdError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mật khẩu mới (tối thiểu 6 ký tự) *</label>
            <div className="relative">
              <input
                type={resetPwdShow ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={resetPwdValue}
                onChange={(e) => setResetPwdValue(e.target.value)}
                placeholder="Nhập mật khẩu mới"
                className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)] [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
              />
              <button
                type="button"
                onClick={() => setResetPwdShow((v) => !v)}
                aria-label={resetPwdShow ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {resetPwdShow ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <p className="text-[11px] font-light text-slate-900">
            Sau khi đổi mật khẩu, các thiết bị nhân viên đang đăng nhập bằng tài khoản này sẽ tự động đăng xuất để đảm bảo an toàn.
          </p>
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(confirmLockEmp)}
        tone={confirmLockEmp?.accountLocked ? 'primary' : 'danger'}
        title={confirmLockEmp?.accountLocked ? 'Mở khóa tài khoản nhân viên' : 'Khóa tài khoản nhân viên'}
        description={
          confirmLockEmp
            ? confirmLockEmp.accountLocked
              ? `Cho phép ${confirmLockEmp.name} (${formatUserIdentity(confirmLockEmp.loginEmail || confirmLockEmp.loginPhone)}) đăng nhập trở lại cửa hàng?`
              : `Khóa quyền đăng nhập của ${confirmLockEmp.name} (${formatUserIdentity(confirmLockEmp.loginEmail || confirmLockEmp.loginPhone)})? Nhân viên sẽ bị đăng xuất khỏi mọi thiết bị ngay lập tức.`
            : ''
        }
        confirmLabel={confirmLockEmp?.accountLocked ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
        onClose={() => setConfirmLockEmp(null)}
        onConfirm={() => {
          if (confirmLockEmp) handleConfirmToggleLock(confirmLockEmp);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmRevokeEmp)}
        tone="danger"
        title="Thu hồi quyền đăng nhập"
        description={
          confirmRevokeEmp
            ? `Thu hồi tài khoản đăng nhập của ${confirmRevokeEmp.name} (${confirmRevokeEmp.id})? Hồ sơ nhân sự, lịch sử chấm công và bảng lương ${confirmRevokeEmp.id} vẫn được giữ nguyên.`
            : ''
        }
        confirmLabel="Thu hồi quyền"
        onClose={() => setConfirmRevokeEmp(null)}
        onConfirm={() => {
          if (confirmRevokeEmp) handleConfirmRevoke(confirmRevokeEmp);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmStatusEmp)}
        tone={confirmStatusEmp?.status === 'inactive' ? 'primary' : 'danger'}
        title={confirmStatusEmp?.status === 'inactive' ? 'Kích hoạt lại nhân sự' : 'Khóa / Ngừng hoạt động nhân sự'}
        description={
          confirmStatusEmp
            ? confirmStatusEmp.status === 'inactive'
              ? `Kích hoạt lại hồ sơ nhân sự ${confirmStatusEmp.name} (${confirmStatusEmp.id}) để tiếp tục làm việc?`
              : `Chuyển hồ sơ ${confirmStatusEmp.name} (${confirmStatusEmp.id}) sang trạng thái Ngừng hoạt động${hasStaffLogin(confirmStatusEmp) ? ' và tạm khóa quyền đăng nhập' : ''}?`
            : ''
        }
        confirmLabel={confirmStatusEmp?.status === 'inactive' ? 'Kích hoạt lại' : 'Ngừng hoạt động'}
        onClose={() => setConfirmStatusEmp(null)}
        onConfirm={() => {
          if (confirmStatusEmp) handleConfirmToggleStatus(confirmStatusEmp);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmRevokeSession)}
        tone="danger"
        title="Đăng xuất thiết bị từ xa"
        description={
          confirmRevokeSession
            ? `Buộc thiết bị "${confirmRevokeSession.session?.deviceLabel || 'Trình duyệt Web'}" của ${confirmRevokeSession.emp?.name || 'nhân sự'} đăng xuất khỏi cửa hàng ngay lập tức?`
            : ''
        }
        confirmLabel="Đăng xuất từ xa"
        onClose={() => setConfirmRevokeSession(null)}
        onConfirm={() => {
          if (confirmRevokeSession?.session) {
            const targetSessId = confirmRevokeSession.session.id || confirmRevokeSession.session.deviceId;
            onRevokeSession?.(targetSessId);
            showToastMsg(`Đã gửi lệnh đăng xuất từ xa cho thiết bị ${targetSessId}.`);
          }
        }}
      />

      <SideDrawer
        open={roleDrawerOpen}
        onClose={() => !roleSaving && setRoleDrawerOpen(false)}
        title={editingRoleDoc ? `Sửa vai trò (${editingRoleDoc.id})` : 'Tạo vai trò nhân sự mới'}
        subtitle="Phân quyền chi tiết theo nhóm công việc trong cửa hàng"
        onSubmit={handleSaveRoleDrawer}
        footer={
          <>
            <button
              type="button"
              disabled={roleSaving}
              onClick={() => setRoleDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={roleSaving}
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white text-xs font-semibold"
            >
              {roleSaving ? 'Đang lưu...' : editingRoleDoc ? 'Lưu thay đổi' : 'Lưu vai trò'}
            </button>
          </>
        }
      >
        {roleFormError && (
          <div role="alert" className="border-l-2 border-rose-600 pl-3 py-1 text-xs font-medium text-rose-600">
            {roleFormError}
          </div>
        )}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Tên vai trò *</label>
          <input
            type="text"
            required
            value={roleFormName}
            onChange={(e) => setRoleFormName(e.target.value)}
            placeholder="VD: Bếp trưởng, Kế toán kho, Tổ trưởng..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Khởi tạo quyền mẫu từ</label>
          <SaaSSelect
            size="md"
            value={roleFormBase}
            onChange={(v) => {
              setRoleFormBase(v);
              setRoleFormPerms({ ...DEFAULT_ROLE_PERMISSIONS[v === 'manager' ? 'manager' : 'staff'] });
            }}
            options={[
              { value: 'staff', label: 'Nhân viên / Thu ngân (cơ bản)' },
              { value: 'manager', label: 'Quản lý (mở rộng vận hành)' },
            ]}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Mô tả vai trò</label>
          <input
            type="text"
            value={roleFormDesc}
            onChange={(e) => setRoleFormDesc(e.target.value)}
            placeholder="Phạm vi công việc phụ trách..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
        <div className="pt-3 border-t border-slate-100 space-y-1.5">
          <div className="text-xs font-semibold text-slate-900 mb-1">Quyền truy cập cho phép</div>
          <div className="divide-y divide-slate-100">
            {PERMISSION_DEFINITIONS.map((p) => (
              <label key={p.key} className="py-2 flex items-center justify-between gap-3 text-xs cursor-pointer">
                <span className="text-slate-900">{p.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(roleFormPerms[p.key])}
                  onChange={(e) =>
                    setRoleFormPerms((prev) => ({ ...prev, [p.key]: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[var(--fdl-primary)] cursor-pointer"
                />
              </label>
            ))}
          </div>
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(confirmDeleteRole)}
        tone="danger"
        title="Xóa vai trò nhân sự?"
        description={
          confirmDeleteRole
            ? `Bạn chắc chắn muốn xóa vai trò "${confirmDeleteRole.name}" (${confirmDeleteRole.id})?`
            : ''
        }
        confirmLabel="Xóa vai trò"
        onClose={() => setConfirmDeleteRole(null)}
        onConfirm={async () => {
          if (confirmDeleteRole) {
            try {
              await deleteCustomRoleDoc(confirmDeleteRole.id);
              if (selectedRoleId === confirmDeleteRole.id) setSelectedRoleId('manager');
              onLogAudit?.('DELETE', 'Vai trò & Phân quyền', `Xóa vai trò "${confirmDeleteRole.name}" (${confirmDeleteRole.id})`);
              showToastMsg(`Đã xóa vai trò "${confirmDeleteRole.name}".`);
            } catch (err) {
              showToastMsg(`Không thể xóa vai trò: ${translateAppError(err)}`, 'err');
            }
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteEmp)}
        tone="danger"
        title="Hủy / Ngừng làm việc nhân sự"
        description={
          confirmDeleteEmp
            ? `Hồ sơ ${confirmDeleteEmp.name} (${confirmDeleteEmp.id}) sẽ chuyển sang trạng thái Đã hủy và ẩn khỏi danh sách nhân sự đang hoạt động (giữ nguyên lịch sử chấm công & lương).${
                hasStaffLogin(confirmDeleteEmp)
                  ? ` Tài khoản ${formatUserIdentity(confirmDeleteEmp.loginEmail || confirmDeleteEmp.loginPhone)} sẽ đồng thời bị thu hồi quyền truy cập cửa hàng.`
                  : ''
              }`
            : ''
        }
        confirmLabel="Xác nhận hủy"
        onClose={() => setConfirmDeleteEmp(null)}
        onConfirm={async () => {
          if (confirmDeleteEmp) {
            if (hasStaffLogin(confirmDeleteEmp) && user?.uid && wsId && (confirmDeleteEmp.authUid || confirmDeleteEmp.provisionedBy === 'admin_api')) {
              await callStaffAccountApi('PATCH', {
                wsId,
                staffId: confirmDeleteEmp.id,
                action: 'revoke',
              }).catch(() => {});
            }
            if (typeof onLocalStaffDelete === 'function') {
              onLocalStaffDelete(confirmDeleteEmp.id);
            } else {
              onLocalStaffUpdate?.(confirmDeleteEmp.id, {
                status: 'cancelled',
                active: false,
                loginEnabled: false,
                deletedAtMs: Date.now(),
              });
            }
            showToastMsg(`Đã chuyển hồ sơ nhân sự ${confirmDeleteEmp.name} sang Đã hủy.`);
          }
        }}
      />
    </div>
  );
}

/**
 * NHÓM NHÂN SỰ 2: CHẤM CÔNG THỰC TẾ (ATD-) & BẢNG LƯƠNG THÁNG LIÊN KẾT SỔ THU CHI
 */
export function HrPayrollPage({
  user,
  wsId,
  initialSubTab = 'attendance',
  staffList = [],
  roster = {},
  rosterByWeek = {},
  attendance = [],
  cashbook = [],
  orders = [],
  routeIntent = null,
  onNavigateTab,
  onOpenTour,
  onLocalAttendanceAdd,
  onLocalAttendanceUpdate,
  onLocalStaffUpdate,
  onLocalCashbookAdd,
}) {
  const [subTab, setSubTab] = useState(() =>
    initialSubTab === 'payroll' ? 'payroll' : 'attendance'
  ); // 'attendance' | 'payroll'
  useEffect(() => {
    if (initialSubTab === 'attendance' || initialSubTab === 'payroll') {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);
  const handledSeqRef = useRef(0);
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [attStatusFilter, setAttStatusFilter] = useState('active'); // 'active' | 'cancelled' | 'all'
  const [monthFilter, setMonthFilter] = useState(() => {
    const months = (attendance || []).map(extractMonthKeyFromRecord).filter(Boolean).sort();
    return months.length ? months[months.length - 1] : getMonthKey();
  });
  const [openMenuId, setOpenMenuId] = useState('');
  const [confirmCancelAtt, setConfirmCancelAtt] = useState(null);
  const [attDrawerOpen, setAttDrawerOpen] = useState(false);
  const [editingAtt, setEditingAtt] = useState(null);
  const [payDrawerEmp, setPayDrawerEmp] = useState(null);
  const [confirmPayRow, setConfirmPayRow] = useState(null);
  const [payForm, setPayForm] = useState({ allowance: '0', bonus: '0', deduction: '0' });
  const [msg, setMsg] = useState('');
  const msgTone = 'ok';

  useEffect(() => {
    if (!openMenuId) return undefined;
    const onDocDown = (e) => {
      if (!e.target?.closest?.('[data-row-menu]')) {
        setOpenMenuId('');
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpenMenuId('');
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuId]);

  const activeStaffList = useMemo(
    () =>
      (staffList || []).filter(
        (e) =>
          e &&
          e.active !== false &&
          e.status !== 'cancelled' &&
          !e.deletedAt &&
          !e.deletedAtMs
      ),
    [staffList]
  );

  const [attForm, setAttForm] = useState({
    staffName: activeStaffList[0]?.name || '',
    date: getTodayDmy(),
    checkIn: '08:00',
    checkOut: '',
    otHours: '0',
    note: '',
  });

  const availableMonths = useMemo(() => {
    const set = new Set([getMonthKey()]);
    (attendance || []).forEach((a) => {
      const m = extractMonthKeyFromRecord(a);
      if (m) set.add(m);
    });
    return Array.from(set).sort().reverse();
  }, [attendance]);

  const filteredAttendance = useMemo(() => {
    return (attendance || []).filter((a) => {
      const isCancelled =
        a.active === false ||
        a.status === 'cancelled' ||
        Boolean(a.deletedAt || a.deletedAtMs);
      if (attStatusFilter === 'active' && isCancelled) return false;
      if (attStatusFilter === 'cancelled' && !isCancelled) return false;
      if (staffFilter !== 'ALL' && a.staffName !== staffFilter) return false;
      if (monthFilter !== 'ALL') {
        const m = extractMonthKeyFromRecord(a);
        if (m && m !== monthFilter) return false;
      }
      return true;
    });
  }, [attendance, staffFilter, monthFilter, attStatusFilter]);

  const paidPayrollIds = useMemo(() => {
    const set = new Set();
    const targetMonthLabel = monthFilter !== 'ALL' ? `${monthFilter.slice(5, 7)}/${monthFilter.slice(0, 4)}` : '';
    (cashbook || []).forEach((c) => {
      if (
        !c ||
        c.active === false ||
        c.status === 'cancelled' ||
        c.deletedAt ||
        c.deletedAtMs
      ) {
        return;
      }
      if (c.payrollEmpId && (!c.payrollMonth || c.payrollMonth === monthFilter)) {
        set.add(c.payrollEmpId);
      } else if (targetMonthLabel && c.type === 'out' && String(c.title || '').includes(targetMonthLabel)) {
        (staffList || []).forEach((emp) => {
          if (String(c.partner || '') === emp.name && String(c.title || '').toLowerCase().includes('lương')) {
            set.add(emp.id);
          }
        });
      }
    });
    return set;
  }, [cashbook, monthFilter, staffList]);

  const payrollRows = useMemo(() => {
    const activeMonth = monthFilter === 'ALL' ? '' : monthFilter;
    const validAttendance = (attendance || []).filter(
      (a) =>
        a &&
        a.active !== false &&
        a.status !== 'cancelled' &&
        !a.deletedAt &&
        !a.deletedAtMs
    );
    return activeStaffList.map((emp) => ({
      emp,
      calc: computeEmployeePayroll(emp, validAttendance, roster, activeMonth, orders),
      paid: paidPayrollIds.has(emp.id),
    }));
  }, [activeStaffList, attendance, roster, monthFilter, orders, paidPayrollIds]);

  const totalPayrollNet = useMemo(
    () => payrollRows.reduce((s, r) => s + r.calc.netPay, 0),
    [payrollRows]
  );

  const openNewCheckIn = () => {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setEditingAtt(null);
    setAttForm({
      staffName: activeStaffList[0]?.name || '',
      date: getTodayDmy(),
      checkIn: hhmm,
      checkOut: '',
      otHours: '0',
      note: '',
    });
    setAttDrawerOpen(true);
  };

  useEffect(() => {
    if (
      routeIntent?.tab === 'hr_payroll' &&
      routeIntent?.seq &&
      handledSeqRef.current !== routeIntent.seq
    ) {
      handledSeqRef.current = routeIntent.seq;
      if (routeIntent.subTab === 'attendance' || routeIntent.subTab === 'payroll') {
        setSubTab(routeIntent.subTab);
      }
      if (routeIntent.openAction === 'checkin') {
        openNewCheckIn();
      }
    }
  }, [routeIntent]);

  const openEditAtt = (att) => {
    setEditingAtt(att);
    const dmyDate =
      parseDmyStrict(att.dateStr) ||
      parseDmyStrict(att.date) ||
      getTodayDmy();
    setAttForm({
      staffName: att.staffName || '',
      date: dmyDate,
      checkIn: att.checkIn || '08:00',
      checkOut: att.checkOut || '',
      otHours: String(att.otHours || 0),
      note: att.note || '',
    });
    setAttDrawerOpen(true);
  };

  const handleSaveAttendance = (e) => {
    e.preventDefault();
    const targetEmp = staffList.find((s) => s.name === attForm.staffName) || staffList[0];
    if (!targetEmp) return;
    const hours = computeAttendanceHours(attForm.checkIn, attForm.checkOut);
    const dateStr = parseDmyStrict(attForm.date) || getTodayDmy();
    const isoDate = dmyToIso(dateStr);
    const payload = {
      staffId: targetEmp.id,
      staffName: targetEmp.name,
      date: isoDate,
      dateStr,
      checkIn: attForm.checkIn,
      checkOut: attForm.checkOut,
      hours,
      otHours: Math.max(0, Number(attForm.otHours) || 0),
      note: attForm.note.trim() || 'Chấm công trên app',
      status: attForm.checkOut ? 'checked_out' : 'working',
    };

    if (editingAtt) {
      onLocalAttendanceUpdate?.(editingAtt.id, payload);
      if (user?.uid && wsId) {
        setDoc(
          doc(db, 'webapp_workspaces', wsId, 'attendance', editingAtt.id),
          { ...payload, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {});
      }
      setMsg(`Đã cập nhật chấm công ${editingAtt.id} (${hours}h).`);
    } else {
      const id = `ATD-${Date.now().toString().slice(-6)}`;
      const rec = { id, isDemo: false, ...payload };
      onLocalAttendanceAdd?.(rec);
      if (user?.uid && wsId) {
        setDoc(doc(db, 'webapp_workspaces', wsId, 'attendance', id), {
          ...rec,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
      setMsg(`Đã chấm công cho ${targetEmp.name} lúc ${attForm.checkIn}.`);
    }
    setAttDrawerOpen(false);
    setTimeout(() => setMsg(''), 2800);
  };

  const handleQuickCheckOut = (att) => {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const hours = Math.max(0.5, computeAttendanceHours(att.checkIn, hhmm));
    const autoOt = hours > 8 ? Math.round((hours - 8) * 10) / 10 : Number(att.otHours) || 0;
    const patch = { checkOut: hhmm, hours, otHours: autoOt, status: 'checked_out' };
    onLocalAttendanceUpdate?.(att.id, patch);
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'attendance', att.id),
        { ...patch, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    setMsg(`Đã ghi nhận Ra Ca cho ${att.staffName} (${hours}h${autoOt > 0 ? `, OT +${autoOt}h` : ''}).`);
    setTimeout(() => setMsg(''), 2800);
  };

  const handleCancelAttendance = (att) => {
    if (!att) return;
    const patch = { active: false, status: 'cancelled', deletedAtMs: Date.now() };
    onLocalAttendanceUpdate?.(att.id, patch);
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'attendance', att.id),
        { ...patch, deletedAt: serverTimestamp(), updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    setMsg(`Đã hủy lượt chấm công ${att.id} (${att.staffName}).`);
    setTimeout(() => setMsg(''), 2800);
  };

  const handleSettlePayroll = (row) => {
    if (row.paid || row.calc.netPay <= 0) return;
    const todayVn = formatIsoToVn(getTodayKey());
    const periodLabel = monthFilter !== 'ALL' ? `${monthFilter.slice(5, 7)}/${monthFilter.slice(0, 4)}` : todayVn.slice(3);
    const txnId = `TXN-${Date.now().toString().slice(-6)}`;
    const entry = {
      id: txnId,
      isDemo: false,
      type: 'out',
      expenseGroup: 'Nhân viên',
      category: 'Nhân viên',
      title: `Chi lương kỳ ${periodLabel} — ${row.emp.name} (${row.calc.actualShifts} ca, ${row.calc.otHours}h OT)`,
      partner: row.emp.name,
      phone: row.emp.phone || '',
      amount: row.calc.netPay,
      date: todayVn,
      dateStr: todayVn,
      payrollEmpId: row.emp.id,
      payrollMonth: monthFilter,
    };
    onLocalCashbookAdd?.(entry);
    if (user?.uid && wsId) {
      setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', txnId), {
        ...entry,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }
    setMsg(`Đã tạo phiếu chi lương ${txnId} (${formatVnd(row.calc.netPay)}) trong Sổ Thu – Chi.`);
    setTimeout(() => setMsg(''), 3500);
  };

  const openPayAdjustDrawer = (emp) => {
    setPayDrawerEmp(emp);
    setPayForm({
      allowance: String(emp.allowance || 0),
      bonus: String(emp.bonus || 0),
      deduction: String(emp.deduction || 0),
    });
  };

  const handleSavePayAdjust = (e) => {
    e.preventDefault();
    if (!payDrawerEmp) return;
    const patch = {
      allowance: Math.max(0, Number(payForm.allowance) || 0),
      bonus: Math.max(0, Number(payForm.bonus) || 0),
      deduction: Math.max(0, Number(payForm.deduction) || 0),
    };
    onLocalStaffUpdate?.(payDrawerEmp.id, patch);
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'staff', payDrawerEmp.id),
        { ...patch, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    setPayDrawerEmp(null);
    setMsg(`Đã cập nhật phụ cấp & thưởng cho ${payDrawerEmp.name}.`);
    setTimeout(() => setMsg(''), 2500);
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Toolbar 1 hàng chuẩn SaaS */}
      <header data-tour="hr-toolbar" className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-wrap lg:flex-nowrap">
        <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap lg:flex-nowrap">
          <FilterDropdown
            label="Kỳ tháng"
            value={monthFilter}
            onChange={setMonthFilter}
            options={[
              { value: 'ALL', label: 'Tất cả tháng' },
              ...availableMonths.map((m) => ({
                value: m,
                label: `Tháng ${m.slice(5, 7)}/${m.slice(0, 4)}`,
              })),
            ]}
          />

          {subTab === 'attendance' && (
            <>
              <FilterDropdown
                label="Nhân viên"
                value={staffFilter}
                onChange={setStaffFilter}
                options={[
                  { value: 'ALL', label: 'Tất cả nhân viên' },
                  ...activeStaffList.map((e) => ({ value: e.name, label: e.name })),
                ]}
              />
              <FilterDropdown
                label="Trạng thái"
                value={attStatusFilter}
                onChange={setAttStatusFilter}
                options={[
                  { value: 'active', label: 'Đang hoạt động' },
                  { value: 'cancelled', label: 'Đã hủy' },
                  { value: 'all', label: 'Tất cả' },
                ]}
              />
            </>
          )}

          {subTab === 'payroll' && (
            <div className="text-xs text-slate-600 tabular-nums whitespace-nowrap">
              Tổng quỹ lương kỳ này: <strong className="text-slate-900">{formatVnd(totalPayrollNet)}</strong>
            </div>
          )}

          {msg && (
            <span className={`text-xs font-medium truncate ${msgTone === 'err' ? 'text-rose-600' : 'text-[var(--fdl-primary-text)]'}`}>
              {msg}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenTour && (
            <button
              type="button"
              onClick={() => onOpenTour('hr_payroll')}
              title="Hướng dẫn nhanh"
              aria-label="Hướng dẫn nhanh"
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-[var(--fdl-primary-text)] inline-flex items-center justify-center transition shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
          {subTab === 'attendance' && (
            <button
              type="button"
              onClick={openNewCheckIn}
              title="Chấm công Vào Ca"
              aria-label="Chấm công Vào Ca"
              className="h-9 w-9 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] inline-flex items-center justify-center transition shrink-0 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Tab 1: Chấm công Thực tế */}
      {subTab === 'attendance' && (
        <div data-tour="hr-list" className="flex-1 min-h-0 overflow-auto">
          <MobileListView
            isEmpty={filteredAttendance.length === 0}
            emptyText="Chưa có lượt chấm công nào trong kỳ này."
          >
            {filteredAttendance.map((att) => {
              const displayDate = att.dateStr || formatIsoToVn(att.date);
              const computedHours = Number(att.hours) || computeAttendanceHours(att.checkIn, att.checkOut);
              const isCancelled =
                att.status === 'cancelled' ||
                att.active === false ||
                Boolean(att.deletedAt || att.deletedAtMs);
              return (
                <MobileListRow
                  key={`mob-att-${att.id}`}
                  dimmed={isCancelled}
                  onClick={() => openEditAtt(att)}
                  title={`${att.staffName} (${att.id})`}
                  rightTop={
                    isCancelled
                      ? 'Đã hủy'
                      : computedHours > 0
                      ? `${computedHours}h${Number(att.otHours) > 0 ? ` (+${att.otHours}h OT)` : ''}`
                      : 'Đang làm'
                  }
                  subtitle={`${displayDate} • ${att.checkIn || '—'} – ${att.checkOut || 'Đang làm'}`}
                  rightBottom={att.note || att.shiftName || 'Chấm công'}
                />
              );
            })}
          </MobileListView>
          <table className="hidden md:table w-full text-left border-collapse">
            <thead>
              <tr className="text-xs font-semibold text-slate-700">
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Mã CC</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Nhân viên</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Ngày</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Giờ vào / ra</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Tổng giờ</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Giờ OT</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Liên kết Ca / Ghi chú</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 w-10"></th>
              </tr>
            </thead>
            <tbody>
              {filteredAttendance.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                    Chưa có lượt chấm công nào trong kỳ này.
                  </td>
                </tr>
              )}
              {filteredAttendance.map((att) => {
                const displayDate = att.dateStr || formatIsoToVn(att.date);
                const computedHours = Number(att.hours) || computeAttendanceHours(att.checkIn, att.checkOut);
                const isCancelled =
                  att.status === 'cancelled' ||
                  att.active === false ||
                  Boolean(att.deletedAt || att.deletedAtMs);
                const menuOpen = openMenuId === `att_${att.id}`;
                return (
                  <tr
                    key={att.id}
                    onClick={() => openEditAtt(att)}
                    className={`group align-middle cursor-pointer hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${isCancelled ? 'opacity-60' : ''}`}
                  >
                    <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      <div>{att.id}</div>
                      {isCancelled && (
                        <div className="font-sans text-[11px] font-semibold text-rose-600">Đã hủy</div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {att.staffName}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-xs font-light text-slate-900 whitespace-nowrap">
                      {displayDate}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-xs text-slate-900 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <span>{att.checkIn || '—'}</span>
                        <span>–</span>
                        {att.checkOut ? (
                          <span>{att.checkOut}</span>
                        ) : isCancelled ? (
                          <span className="text-rose-600 font-sans font-semibold">Đã hủy</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[var(--fdl-primary-text)] font-sans font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                            <span>Đang làm</span>
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-semibold text-slate-900 text-right tabular-nums whitespace-nowrap">
                      {computedHours > 0 ? `${computedHours}h` : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-semibold text-amber-600 text-right tabular-nums whitespace-nowrap">
                      {Number(att.otHours) > 0 ? `+${att.otHours}h` : '0h'}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-light text-slate-900">
                      {att.shiftId && (
                        <span className="font-mono text-[11px] font-semibold text-slate-900 mr-1.5">{att.shiftId}</span>
                      )}
                      <span>{att.note || att.shiftName || '—'}</span>
                    </td>
                    <td data-row-menu className="px-3.5 py-2.5 text-right whitespace-nowrap relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        aria-label={`Thao tác ${att.id}`}
                        onClick={() => setOpenMenuId(menuOpen ? '' : `att_${att.id}`)}
                        className="p-1.5 rounded-md text-slate-400 opacity-80 group-hover:opacity-100 hover:text-slate-800 hover:bg-slate-100 transition"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      {menuOpen && (
                        <div className="absolute right-4 top-10 z-40 w-44 rounded-xl border border-slate-200 bg-white shadow-xl p-1 space-y-0.5 text-left animate-popover-in">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId('');
                              openEditAtt(att);
                            }}
                            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>Xem / Chỉnh sửa</span>
                          </button>
                          {!att.checkOut && !isCancelled && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId('');
                                handleQuickCheckOut(att);
                              }}
                              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)]"
                            >
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>Ra Ca</span>
                            </button>
                          )}
                          {!isCancelled && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId('');
                                setConfirmCancelAtt(att);
                              }}
                              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Hủy chấm công</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 2: Bảng Lương Tháng (Tính từ Chấm công Thực tế) */}
      {subTab === 'payroll' && (
        <div data-tour="hr-list" className="flex-1 min-h-0 overflow-auto">
          <MobileListView
            isEmpty={payrollRows.length === 0}
            emptyText="Chưa có nhân viên nào phù hợp để tính lương."
          >
            {payrollRows.map((row) => {
              const { emp, calc, paid } = row;
              return (
                <MobileListRow
                  key={`mob-pay-${emp.id}`}
                  onClick={() => openPayAdjustDrawer(emp)}
                  title={`${emp.name} (${emp.role || 'Nhân viên'})`}
                  rightTop={
                    <span className="font-bold text-[var(--fdl-primary-text)]">
                      {formatVnd(calc.netPay)}
                    </span>
                  }
                  subtitle={`${emp.id} • ${calc.actualShifts} ca (${calc.totalHours}h)${calc.otHours > 0 ? ` • ${calc.otHours}h OT` : ''}`}
                  rightBottom={paid ? 'Đã chi lương' : 'Chưa chi lương'}
                />
              );
            })}
          </MobileListView>
          <table className="hidden md:table w-full text-left border-collapse">
            <thead>
              <tr className="text-xs font-semibold text-slate-700">
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Mã NV</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Nhân viên</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Lương cơ bản</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Công thực tế</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Tiền OT</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Hoa hồng</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Phụ cấp &amp; Thưởng</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Thực lĩnh</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Trạng thái</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 w-10"></th>
              </tr>
            </thead>
            <tbody>
              {payrollRows.map((row) => {
                const { emp, calc, paid } = row;
                const menuOpen = openMenuId === `pay_${emp.id}`;
                const salaryRateLabel =
                  calc.salaryType === 'hourly'
                    ? `${formatVnd(calc.hourlyRate)}/giờ`
                    : calc.salaryType === 'monthly'
                      ? `${formatVnd(calc.monthlySalary)}/tháng`
                      : `${formatVnd(calc.payPerShift)}/ca`;
                return (
                  <tr
                    key={emp.id}
                    onClick={() => openPayAdjustDrawer(emp)}
                    className="group align-middle cursor-pointer hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                  >
                    <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {emp.id}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="text-xs font-semibold text-slate-900">{emp.name}</div>
                      <div className="text-[11px] font-light text-slate-900">{emp.role}</div>
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                      <div className="text-xs font-semibold text-slate-900">{formatVnd(calc.basePay)}</div>
                      <div className="text-[11px] font-light text-slate-900">{salaryRateLabel}</div>
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                      <div className="text-xs font-semibold text-slate-900">
                        {calc.actualShifts} ca ({calc.totalHours}h)
                      </div>
                      <div className="text-[11px] font-light text-slate-900">Lịch tuần: {calc.scheduledShifts} ca</div>
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                      <div className="text-xs font-semibold text-amber-600">{formatVnd(calc.otPay)}</div>
                      <div className="text-[11px] font-light text-slate-900">{calc.otHours}h OT</div>
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                      <div className="text-xs font-semibold text-[var(--fdl-primary-text)]">{formatVnd(calc.commissionPay)}</div>
                      <div className="text-[11px] font-light text-slate-900">{calc.commissionRate}%</div>
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                      <div className="text-xs text-slate-800">{formatVnd(calc.allowance + calc.bonus - calc.deduction)}</div>
                      {calc.deduction > 0 && (
                        <div className="text-[11px] text-rose-600">Khấu trừ {formatVnd(calc.deduction)}</div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-bold text-[var(--fdl-primary-text)] text-right tabular-nums whitespace-nowrap">
                      {formatVnd(calc.netPay)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      {paid ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--fdl-primary-text)]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Đã chi lương</span>
                        </span>
                      ) : (
                        <span className="text-xs font-light text-slate-900">Chưa chi</span>
                      )}
                    </td>
                    <td data-row-menu className="px-3.5 py-2.5 text-right whitespace-nowrap relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        aria-label={`Thao tác lương ${emp.id}`}
                        onClick={() => setOpenMenuId(menuOpen ? '' : `pay_${emp.id}`)}
                        className="p-1.5 rounded-md text-slate-400 opacity-80 group-hover:opacity-100 hover:text-slate-800 hover:bg-slate-100 transition"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      {menuOpen && (
                        <div className="absolute right-4 top-10 z-40 w-52 rounded-xl border border-slate-200 bg-white shadow-xl p-1 space-y-0.5 text-left animate-popover-in">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId('');
                              openPayAdjustDrawer(emp);
                            }}
                            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>Xem / Điều chỉnh phụ cấp</span>
                          </button>
                          {!paid && calc.netPay > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId('');
                                setConfirmPayRow(row);
                              }}
                              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)]"
                            >
                              <Wallet className="w-3.5 h-3.5 shrink-0" />
                              <span>Chốt &amp; Chi lương</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Side Drawer Chấm công Vào / Sửa giờ công — Chuẩn onSubmit + sticky footer */}
      <SideDrawer
        open={attDrawerOpen}
        onClose={() => setAttDrawerOpen(false)}
        title={editingAtt ? `Chỉnh sửa chấm công ${editingAtt.id}` : 'Chấm công Vào Ca'}
        subtitle="Tự động tính tổng giờ làm & liên kết trực tiếp vào Bảng lương tháng"
        onSubmit={handleSaveAttendance}
        footer={
          <>
            <button
              type="button"
              onClick={() => setAttDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
            >
              {editingAtt ? 'Lưu chấm công' : 'Xác nhận Vào Ca'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nhân viên</label>
            <SaaSSelect
              size="md"
              value={attForm.staffName}
              onChange={(val) => setAttForm((f) => ({ ...f, staffName: val }))}
              options={activeStaffList.map((e) => ({ value: e.name, label: `${e.name} — ${e.role}` }))}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Ngày làm việc (dd/mm/yyyy)</label>
            <input
              type="text"
              required
              maxLength={10}
              value={attForm.date}
              onChange={(e) => setAttForm((f) => ({ ...f, date: e.target.value }))}
              onBlur={() => {
                const parsed = parseDmyStrict(attForm.date);
                if (parsed) setAttForm((f) => ({ ...f, date: parsed }));
              }}
              placeholder="dd/mm/yyyy"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Giờ vào (24h)</label>
              <input
                type="time"
                required
                value={attForm.checkIn}
                onChange={(e) => setAttForm((f) => ({ ...f, checkIn: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Giờ ra (trống nếu đang làm)</label>
              <input
                type="time"
                value={attForm.checkOut}
                onChange={(e) => setAttForm((f) => ({ ...f, checkOut: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Giờ tăng ca OT duyệt thêm</label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={attForm.otHours}
              onChange={(e) => setAttForm((f) => ({ ...f, otHours: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Ghi chú</label>
            <input
              type="text"
              value={attForm.note}
              onChange={(e) => setAttForm((f) => ({ ...f, note: e.target.value }))}
              placeholder="Đứng ca sáng / Hỗ trợ kiểm kho"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
        </div>
      </SideDrawer>

      {/* Side Drawer Điều chỉnh Phụ cấp / Thưởng / Khấu trừ — Chuẩn onSubmit + sticky footer */}
      <SideDrawer
        open={Boolean(payDrawerEmp)}
        onClose={() => setPayDrawerEmp(null)}
        title={payDrawerEmp ? `Điều chỉnh lương — ${payDrawerEmp.name}` : ''}
        subtitle="Lưu trực tiếp vào hồ sơ nhân sự & cập nhật lại Thực lĩnh ngay lập tức"
        onSubmit={handleSavePayAdjust}
        footer={
          <>
            <button
              type="button"
              onClick={() => setPayDrawerEmp(null)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
            >
              Lưu điều chỉnh
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Phụ cấp tháng (đ)</label>
            <input
              type="number"
              min="0"
              step="10000"
              value={payForm.allowance}
              onChange={(e) => setPayForm((f) => ({ ...f, allowance: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Thưởng doanh số / Chuyên cần (đ)</label>
            <input
              type="number"
              min="0"
              step="10000"
              value={payForm.bonus}
              onChange={(e) => setPayForm((f) => ({ ...f, bonus: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Khấu trừ / Tạm ứng (đ)</label>
            <input
              type="number"
              min="0"
              step="10000"
              value={payForm.deduction}
              onChange={(e) => setPayForm((f) => ({ ...f, deduction: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(confirmCancelAtt)}
        tone="danger"
        title="Hủy lượt chấm công?"
        description={
          confirmCancelAtt
            ? `Lượt chấm công ${confirmCancelAtt.id} (${confirmCancelAtt.staffName} — ${confirmCancelAtt.dateStr || formatIsoToVn(confirmCancelAtt.date)}) sẽ chuyển sang trạng thái Đã hủy và không tính vào bảng lương.`
            : ''
        }
        confirmLabel="Xác nhận hủy"
        onClose={() => setConfirmCancelAtt(null)}
        onConfirm={() => {
          if (confirmCancelAtt) handleCancelAttendance(confirmCancelAtt);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmPayRow)}
        tone="primary"
        title="Xác nhận Chốt & Chi lương"
        description={
          confirmPayRow
            ? `Xác nhận tạo phiếu chi lương ${formatVnd(confirmPayRow.calc.netPay)} cho ${confirmPayRow.emp.name} (${confirmPayRow.calc.actualShifts} ca, ${confirmPayRow.calc.otHours}h OT) và ghi nhận vào Sổ Thu – Chi?`
            : ''
        }
        confirmLabel="Xác nhận chi lương"
        onClose={() => setConfirmPayRow(null)}
        onConfirm={() => {
          if (confirmPayRow) handleSettlePayroll(confirmPayRow);
        }}
      />
    </div>
  );
}
