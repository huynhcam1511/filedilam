import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  ShieldOff,
  Trash2,
  Unlock,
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
  extractMonthKeyFromRecord,
  formatUserIdentity,
  getMonthKey,
  getTodayKey,
} from '../services/quota';
import FilterDropdown from '../components/FilterDropdown';
import SaaSSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import ConfirmDialog from '../components/ConfirmDialog';
import GuidedSetupChecklist from '../components/GuidedSetupChecklist';
import { VIETQR_BANKS } from '../components/BankPicker';
import { evaluateHrSetup } from '../services/setupProgress';

const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

const WEEK_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const SHIFT_SLOTS = ['Sáng', 'Chiều', 'Tối', 'Tăng ca OT'];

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

function hasStaffLogin(emp) {
  return Boolean(emp?.loginEnabled && (emp?.loginPhone || emp?.loginEmail || emp?.authUid));
}

/**
 * NHÓM NHÂN SỰ 1: HỒ SƠ NHÂN VIÊN (EMP- + TÀI KHOẢN SĐT/MẬT KHẨU) & LỊCH CA THEO TUẦN THỰC TẾ
 */
export function HrStaffPage({
  user,
  wsId,
  limits,
  catalogs = null,
  workspace = null,
  roleMode = 'owner',
  onOpenPricing,
  staffList = [],
  rosterByWeek = {},
  attendance = [],
  cashbook = [],
  routeIntent = null,
  onNavigateTab,
  onLocalStaffAdd,
  onLocalStaffUpdate,
  onLocalStaffDelete,
  onLocalRosterChange,
  onLocalRosterWeekReplace,
}) {
  const [subTab, setSubTab] = useState('directory'); // 'directory' | 'roster'
  const handledSeqRef = useRef(0);
  const [query, setQuery] = useState('');
  const [loginFilter, setLoginFilter] = useState('ALL');
  const [weekOffset, setWeekOffset] = useState(0);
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
  const [resetPwdEmp, setResetPwdEmp] = useState(null);
  const [resetPwdValue, setResetPwdValue] = useState('');
  const [resetPwdShow, setResetPwdShow] = useState(false);
  const [resetPwdError, setResetPwdError] = useState('');
  const [resetPwdBusy, setResetPwdBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState('ok'); // 'ok' | 'err'

  const availableBranches = useMemo(() => {
    const list = catalogs?.warehouses || workspace?.masterCatalogs?.warehouses;
    if (Array.isArray(list) && list.length > 0) return list;
    return [{ id: 'KHO-100001', name: 'Kho chính cửa hàng' }];
  }, [catalogs?.warehouses, workspace?.masterCatalogs?.warehouses]);

  const defaultBranchId = availableBranches[0]?.id || 'KHO-100001';

  useEffect(() => {
    if (!openMenuId) return undefined;
    const onDocDown = () => setOpenMenuId('');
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

  const hrSetup = useMemo(
    () => evaluateHrSetup({ staffList, rosterByWeek, attendance, cashbook }),
    [staffList, rosterByWeek, attendance, cashbook]
  );

  const [form, setForm] = useState({
    name: '',
    phone: '',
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
      if (routeIntent.subTab === 'directory' || routeIntent.subTab === 'roster') {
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
    setForm({
      name: emp.name || '',
      phone: emp.phone || formatUserIdentity(emp.loginPhone || emp.loginEmail) || '',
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
      branchIds: empBranches,
    });
    setDrawerOpen(true);
  };

  const filteredStaff = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (staffList || []).filter((emp) => {
      const empHasLogin = hasStaffLogin(emp);
      if (loginFilter === 'has_login' && !empHasLogin) return false;
      if (loginFilter === 'no_login' && empHasLogin) return false;
      if (!q) return true;
      const cleanId = formatUserIdentity(emp.loginPhone || emp.loginEmail).toLowerCase();
      return (
        String(emp.id || '').toLowerCase().includes(q) ||
        String(emp.name || '').toLowerCase().includes(q) ||
        String(emp.phone || '').toLowerCase().includes(q) ||
        String(emp.role || '').toLowerCase().includes(q) ||
        cleanId.includes(q)
      );
    });
  }, [staffList, query, loginFilter]);

  const editingEmp = useMemo(
    () => (editingId ? (staffList || []).find((e) => e.id === editingId) || null : null),
    [editingId, staffList]
  );

  const loginQuotaCheck = useMemo(
    () => canAssignStaffLogin(staffList, editingId, form.accessRole, limits),
    [staffList, editingId, form.accessRole, limits]
  );

  const isKeepingExistingLogin = Boolean(
    editingEmp &&
      hasStaffLogin(editingEmp) &&
      form.loginEnabled &&
      (editingEmp.accessRole || 'staff') === form.accessRole
  );
  const loginBlocked = Boolean(form.loginEnabled && !loginQuotaCheck.ok && !isKeepingExistingLogin);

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

    const cleanPhone = normalizeVnPhoneInput(form.phone);
    const targetBranches = Array.isArray(form.branchIds) && form.branchIds.length > 0 ? form.branchIds : [defaultBranchId];
    const targetStaffId = editingId || `EMP-${Date.now().toString().slice(-6)}`;

    if (form.loginEnabled) {
      if (cleanPhone.length < 9 || cleanPhone.length > 11) {
        setDrawerError('Vui lòng nhập số điện thoại hợp lệ (9–11 chữ số) để cấp tài khoản đăng nhập.');
        return;
      }
      if (needsInitialPassword && String(form.password || '').length < 6) {
        setDrawerError('Mật khẩu khởi tạo tối thiểu 6 ký tự.');
        return;
      }
    }

    const salaryType = form.salaryType === 'hourly' || form.salaryType === 'monthly' ? form.salaryType : 'shift';
    const cleanStartDate = parseDmyStrict(form.startDate) || form.startDate.trim() || getTodayDmy();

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
              phone: cleanPhone,
              accessRole: form.accessRole === 'manager' ? 'manager' : 'staff',
              branchIds: targetBranches,
              password: form.password,
            });
            apiAccountFields = {
              loginEnabled: true,
              loginPhone: res.phone || cleanPhone,
              loginEmail: res.loginEmail || `${cleanPhone}@phone.filedilam.vn`,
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
              accessRole: form.accessRole === 'manager' ? 'manager' : 'staff',
              branchIds: targetBranches,
            });
            apiAccountFields = {
              loginEnabled: true,
              loginPhone: cleanPhone,
              loginEmail: editingEmp?.loginEmail || `${cleanPhone}@phone.filedilam.vn`,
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
          setDrawerError(
            err.message && err.message !== 'STAFF_ACCOUNT_CONFLICT'
              ? err.message
              : 'Số điện thoại này đang thuộc một cửa hàng khác hoặc tài khoản Chủ cửa hàng.'
          );
        } else if (err.status === 403 && /QUOTA/i.test(String(err.code || err.message))) {
          setDrawerError(err.message || loginQuotaCheck.reason || 'Đã đạt giới hạn nhân viên của gói hiện tại.');
        } else {
          setDrawerError(err.message || 'Không thể đồng bộ tài khoản nhân viên. Vui lòng thử lại.');
        }
        setSavingStaff(false);
        return;
      }
      setSavingStaff(false);
    } else if (form.loginEnabled) {
      apiAccountFields = {
        loginEnabled: true,
        loginPhone: cleanPhone,
        loginEmail: `${cleanPhone}@phone.filedilam.vn`,
        accountLocked: false,
      };
    } else {
      apiAccountFields = {
        loginEnabled: false,
        accountLocked: false,
      };
    }

    const payload = {
      name: form.name.trim(),
      phone: cleanPhone || form.phone.trim(),
      role: form.role.trim() || (form.accessRole === 'manager' ? 'Quản lý' : 'Thu ngân'),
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
      accessRole: form.accessRole === 'manager' ? 'manager' : 'staff',
      branchIds: targetBranches,
      loginEnabled: Boolean(form.loginEnabled),
      ...(form.loginEnabled
        ? {
            loginPhone: apiAccountFields.loginPhone || cleanPhone || editingEmp?.loginPhone || '',
            loginEmail: apiAccountFields.loginEmail || editingEmp?.loginEmail || (cleanPhone ? `${cleanPhone}@phone.filedilam.vn` : ''),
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
      const emp = { id: targetStaffId, ...payload };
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
    if (user?.uid && wsId && (resetPwdEmp.authUid || resetPwdEmp.provisionedBy === 'admin_api')) {
      setResetPwdBusy(true);
      try {
        await callStaffAccountApi('PATCH', {
          wsId,
          staffId: resetPwdEmp.id,
          action: 'reset_password',
          password: resetPwdValue,
        });
      } catch (err) {
        setResetPwdError(err.message || 'Không thể đổi mật khẩu nhân viên.');
        setResetPwdBusy(false);
        return;
      }
      setResetPwdBusy(false);
    }
    showToastMsg(`Đã đổi mật khẩu đăng nhập cho ${resetPwdEmp.name}.`);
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
        showToastMsg(err.message || 'Không thể cập nhật trạng thái khóa tài khoản.', 'err');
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
        showToastMsg(err.message || 'Không thể thu hồi quyền đăng nhập.', 'err');
        return;
      }
    }
    onLocalStaffUpdate?.(emp.id, { loginEnabled: false, accountLocked: false });
    showToastMsg(`Đã thu hồi quyền đăng nhập của ${emp.name} (lịch sử ${emp.id} được giữ nguyên).`);
  };

  const handleAssignRoster = (slotKey, empName) => {
    const wk = currentWeek.weekKey;
    const nextWeekMap = { ...activeWeekRoster, [slotKey]: empName };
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
      {/* Toolbar 1 hàng chuẩn SaaS */}
      <div className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSubTab('directory')}
              className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition ${
                subTab === 'directory'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Hồ sơ Nhân sự ({staffList.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('roster')}
              className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition ${
                subTab === 'roster'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Lịch Ca &amp; OT Tuần</span>
            </button>
          </div>

          {subTab === 'directory' ? (
            <>
              <div className="relative w-56">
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
            </>
          ) : (
            <div className="inline-flex items-center gap-1.5">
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
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition"
              >
                <Copy className="w-3.5 h-3.5 text-slate-400" />
                <span>Chép tuần trước</span>
              </button>
            </div>
          )}

          {msg && (
            <span className={`text-xs font-medium ${msgTone === 'err' ? 'text-rose-600' : 'text-emerald-700'}`}>
              {msg}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={openCreateDrawer}
          className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Thêm nhân viên</span>
        </button>
      </div>

      {hrSetup.completed < hrSetup.total && (
        <div className="px-5 pt-3 flex-shrink-0">
          <GuidedSetupChecklist
            title="Khởi tạo Nhân sự & Bảng lương"
            progress={hrSetup}
            storageKey={`fdl_setup_hr_${wsId || 'demo'}`}
            hideWhenComplete
            compact
            onStepAction={(step) => {
              if (step.id === 'add_staff') {
                setSubTab('directory');
                openCreateDrawer();
              } else if (step.id === 'week_roster') {
                setSubTab('roster');
              } else if (step.id === 'attendance') {
                onNavigateTab?.('hr_payroll', { hrSubTab: 'attendance', openAction: 'checkin' });
              } else if (step.id === 'payroll') {
                onNavigateTab?.('hr_payroll', { hrSubTab: 'payroll' });
              } else if (step.targetTab && onNavigateTab) {
                onNavigateTab(step.targetTab);
              }
            }}
          />
        </div>
      )}

      {/* Tab 1: Danh sách Hồ sơ Nhân sự */}
      {subTab === 'directory' && (
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-left border-collapse">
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
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 w-20"></th>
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
                const cleanIdentity = formatUserIdentity(emp.loginPhone || emp.loginEmail || emp.phone);
                const empSalaryType = emp.salaryType === 'hourly' || emp.salaryType === 'monthly' ? emp.salaryType : 'shift';
                const primaryRate =
                  empSalaryType === 'hourly'
                    ? Number(emp.hourlyRate ?? emp.payPerShift ?? emp.shiftRate ?? 0)
                    : empSalaryType === 'monthly'
                      ? Number(emp.monthlySalary ?? emp.payPerShift ?? emp.shiftRate ?? 0)
                      : Number(emp.payPerShift ?? emp.shiftRate ?? 0);
                const rateSuffix = empSalaryType === 'hourly' ? '/giờ' : empSalaryType === 'monthly' ? '/tháng' : '/ca';
                const commRate = Number(emp.commissionRate) || 0;
                const isInactive = emp.status === 'inactive';
                const menuOpen = openMenuId === emp.id;
                return (
                  <tr
                    key={emp.id}
                    onClick={() => openEditDrawer(emp)}
                    className="group align-middle cursor-pointer hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                  >
                    <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {emp.id}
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
                                empLocked ? 'bg-rose-500' : 'bg-emerald-500'
                              }`}
                            />
                            <span>{emp.accessRole === 'manager' ? 'Quản lý' : 'Thu ngân'}</span>
                            <span className={`text-[11px] ${empLocked ? 'text-rose-600' : 'text-emerald-700'}`}>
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
                          isInactive ? 'text-slate-400' : 'text-emerald-700'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            isInactive ? 'bg-slate-300' : 'bg-emerald-500'
                          }`}
                        />
                        <span>{isInactive ? 'Đã nghỉ' : 'Đang làm'}</span>
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                      <div className="text-xs font-medium text-slate-900">
                        {formatVnd(primaryRate)}
                        <span className="text-[11px] font-light text-slate-900">{rateSuffix}</span>
                      </div>
                      {commRate > 0 && (
                        <div className="text-[11px] text-emerald-700 font-medium">+{commRate}% hoa hồng</div>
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
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap relative" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditDrawer(emp)}
                          title="Chỉnh sửa hồ sơ"
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <div className="relative">
                          <button
                            type="button"
                            aria-label="Thao tác tài khoản"
                            onClick={() => setOpenMenuId((cur) => (cur === emp.id ? '' : emp.id))}
                            className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                          {menuOpen && (
                            <div
                              onMouseDown={(e) => e.stopPropagation()}
                              className="absolute right-0 top-8 z-40 w-52 rounded-xl border border-slate-200 bg-white shadow-xl p-1 space-y-0.5 text-left"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId('');
                                  openEditDrawer(emp);
                                }}
                                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Pencil className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>Chỉnh sửa hồ sơ</span>
                              </button>
                              {empHasLogin && (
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
                                    <span>Đổi mật khẩu</span>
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
                                      <Unlock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    ) : (
                                      <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                    )}
                                    <span>{empLocked ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}</span>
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
                                    <span>Thu hồi quyền đăng nhập</span>
                                  </button>
                                </>
                              )}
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
                                <span>Xóa hồ sơ nhân viên</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 2: Lịch Ca & OT Theo Tuần (Lưu riêng từng tuần thật lên Firestore) */}
      {subTab === 'roster' && (
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-left border-collapse">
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
              {SHIFT_SLOTS.map((slot) => (
                <tr key={slot} className="group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors">
                  <td className="px-3.5 py-3 text-xs font-semibold text-slate-900 whitespace-nowrap">
                    Ca {slot}
                  </td>
                  {currentWeek.days.map((d) => {
                    const key = `${slot}_${d.label}`;
                    const val = activeWeekRoster[key] || '';
                    return (
                      <td key={key} className="px-2 py-2.5">
                        <SaaSSelect
                          value={val}
                          size="xs"
                          onChange={(next) => handleAssignRoster(key, next)}
                          placeholder="-- Trống --"
                          options={[
                            { value: '', label: '-- Trống --' },
                            ...staffList.map((emp) => ({ value: emp.name, label: emp.name })),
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

      {/* Side Drawer Thêm / Sửa Hồ sơ Nhân sự — Chuẩn onSubmit + sticky footer */}
      <SideDrawer
        open={drawerOpen}
        onClose={() => {
          if (!savingStaff) setDrawerOpen(false);
        }}
        title={editingId ? `Cập nhật nhân sự ${editingId}` : 'Thêm nhân viên mới'}
        subtitle="Khai báo hồ sơ, chi nhánh & cấp tài khoản đăng nhập bằng SĐT"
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
                Số điện thoại (+84){form.loginEnabled ? ' *' : ''}
              </label>
              <input
                type="tel"
                required={form.loginEnabled}
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="0909123456"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
              />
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Vai trò</label>
              <SaaSSelect
                size="md"
                value={form.accessRole}
                onChange={(val) => setForm((f) => ({ ...f, accessRole: val }))}
                options={[
                  { value: 'staff', label: 'Thu ngân' },
                  { value: 'manager', label: 'Quản lý' },
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Chi nhánh làm việc</label>
              {availableBranches.length <= 1 ? (
                <div className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs text-slate-900 flex items-center gap-1.5 truncate">
                  <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="truncate">{availableBranches[0]?.name || 'Kho chính cửa hàng'}</span>
                </div>
              ) : (
                <div className="space-y-1 max-h-24 overflow-y-auto border border-slate-200 rounded-lg p-2 bg-white">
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
                        className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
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
                          editingEmp?.accountLocked ? 'bg-rose-500' : 'bg-emerald-500'
                        }`}
                      />
                      <span>
                        TK: <strong className="font-mono text-slate-900">{formatUserIdentity(editingEmp?.loginPhone || editingEmp?.loginEmail || form.phone)}</strong>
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
                        Đổi mật khẩu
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
        title={resetPwdEmp ? `Đổi mật khẩu — ${resetPwdEmp.name}` : 'Đổi mật khẩu'}
        subtitle={resetPwdEmp ? `Tài khoản: ${formatUserIdentity(resetPwdEmp.loginPhone || resetPwdEmp.loginEmail)}` : ''}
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
                className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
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
              ? `Cho phép ${confirmLockEmp.name} (${formatUserIdentity(confirmLockEmp.loginPhone || confirmLockEmp.loginEmail)}) đăng nhập trở lại cửa hàng?`
              : `Khóa quyền đăng nhập của ${confirmLockEmp.name} (${formatUserIdentity(confirmLockEmp.loginPhone || confirmLockEmp.loginEmail)})? Nhân viên sẽ bị đăng xuất khỏi mọi thiết bị ngay lập tức.`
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
        open={Boolean(confirmDeleteEmp)}
        tone="danger"
        title="Xác nhận xóa nhân viên"
        description={
          confirmDeleteEmp
            ? `Bạn chắc chắn muốn xóa hồ sơ ${confirmDeleteEmp.name} (${confirmDeleteEmp.id})?${
                hasStaffLogin(confirmDeleteEmp)
                  ? ` Tài khoản ${formatUserIdentity(confirmDeleteEmp.loginPhone || confirmDeleteEmp.loginEmail)} sẽ đồng thời bị thu hồi quyền truy cập cửa hàng.`
                  : ''
              }`
            : ''
        }
        confirmLabel="Xóa nhân viên"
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
            onLocalStaffDelete?.(confirmDeleteEmp.id);
            showToastMsg(`Đã xóa hồ sơ nhân viên ${confirmDeleteEmp.name}.`);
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
  staffList = [],
  roster = {},
  rosterByWeek = {},
  attendance = [],
  cashbook = [],
  orders = [],
  routeIntent = null,
  onNavigateTab,
  onLocalAttendanceAdd,
  onLocalAttendanceUpdate,
  onLocalStaffUpdate,
  onLocalCashbookAdd,
}) {
  const [subTab, setSubTab] = useState('attendance'); // 'attendance' | 'payroll'
  const handledSeqRef = useRef(0);
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [monthFilter, setMonthFilter] = useState(() => {
    const months = (attendance || []).map(extractMonthKeyFromRecord).filter(Boolean).sort();
    return months.length ? months[months.length - 1] : getMonthKey();
  });
  const [attDrawerOpen, setAttDrawerOpen] = useState(false);
  const [editingAtt, setEditingAtt] = useState(null);
  const [payDrawerEmp, setPayDrawerEmp] = useState(null);
  const [confirmPayRow, setConfirmPayRow] = useState(null);
  const [payForm, setPayForm] = useState({ allowance: '0', bonus: '0', deduction: '0' });
  const [msg, setMsg] = useState('');

  const hrSetup = useMemo(
    () => evaluateHrSetup({ staffList, rosterByWeek, attendance, cashbook }),
    [staffList, rosterByWeek, attendance, cashbook]
  );

  const [attForm, setAttForm] = useState({
    staffName: staffList[0]?.name || '',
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
      if (staffFilter !== 'ALL' && a.staffName !== staffFilter) return false;
      if (monthFilter !== 'ALL') {
        const m = extractMonthKeyFromRecord(a);
        if (m && m !== monthFilter) return false;
      }
      return true;
    });
  }, [attendance, staffFilter, monthFilter]);

  const paidPayrollIds = useMemo(() => {
    const set = new Set();
    const targetMonthLabel = monthFilter !== 'ALL' ? `${monthFilter.slice(5, 7)}/${monthFilter.slice(0, 4)}` : '';
    (cashbook || []).forEach((c) => {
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
    return (staffList || []).map((emp) => ({
      emp,
      calc: computeEmployeePayroll(emp, attendance, roster, activeMonth, orders),
      paid: paidPayrollIds.has(emp.id),
    }));
  }, [staffList, attendance, roster, monthFilter, orders, paidPayrollIds]);

  const totalPayrollNet = useMemo(
    () => payrollRows.reduce((s, r) => s + r.calc.netPay, 0),
    [payrollRows]
  );

  const openNewCheckIn = () => {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setEditingAtt(null);
    setAttForm({
      staffName: staffList[0]?.name || '',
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
      const rec = { id, ...payload };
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

  const handleSettlePayroll = (row) => {
    if (row.paid || row.calc.netPay <= 0) return;
    const todayVn = formatIsoToVn(getTodayKey());
    const periodLabel = monthFilter !== 'ALL' ? `${monthFilter.slice(5, 7)}/${monthFilter.slice(0, 4)}` : todayVn.slice(3);
    const txnId = `TXN-${Date.now().toString().slice(-6)}`;
    const entry = {
      id: txnId,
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
      <div className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSubTab('attendance')}
              className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition ${
                subTab === 'attendance'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Chấm công ({filteredAttendance.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('payroll')}
              className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition ${
                subTab === 'payroll'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Bảng lương tháng ({staffList.length})</span>
            </button>
          </div>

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
            <FilterDropdown
              label="Nhân viên"
              value={staffFilter}
              onChange={setStaffFilter}
              options={[
                { value: 'ALL', label: 'Tất cả nhân viên' },
                ...staffList.map((e) => ({ value: e.name, label: e.name })),
              ]}
            />
          )}

          {subTab === 'payroll' && (
            <div className="text-xs text-slate-600 tabular-nums">
              Tổng quỹ lương kỳ này: <strong className="text-slate-900">{formatVnd(totalPayrollNet)}</strong>
            </div>
          )}

          {msg && (
            <span className={`text-xs font-medium ${msgTone === 'err' ? 'text-rose-600' : 'text-emerald-700'}`}>
              {msg}
            </span>
          )}
        </div>

        {subTab === 'attendance' && (
          <button
            type="button"
            onClick={openNewCheckIn}
            className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Chấm công Vào Ca</span>
          </button>
        )}
      </div>

      {hrSetup.completed < hrSetup.total && (
        <div className="px-5 pt-3 flex-shrink-0">
          <GuidedSetupChecklist
            title="Khởi tạo Nhân sự & Bảng lương"
            progress={hrSetup}
            storageKey={`fdl_setup_hr_${wsId || 'demo'}`}
            hideWhenComplete
            compact
            onStepAction={(step) => {
              if (step.id === 'add_staff') {
                onNavigateTab?.('hr_staff', { hrSubTab: 'directory', openAction: 'add_staff' });
              } else if (step.id === 'week_roster') {
                onNavigateTab?.('hr_staff', { hrSubTab: 'roster' });
              } else if (step.id === 'attendance') {
                setSubTab('attendance');
                openNewCheckIn();
              } else if (step.id === 'payroll') {
                setSubTab('payroll');
              } else if (step.targetTab && onNavigateTab) {
                onNavigateTab(step.targetTab);
              }
            }}
          />
        </div>
      )}

      {/* Tab 1: Chấm công Thực tế */}
      {subTab === 'attendance' && (
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-xs font-semibold text-slate-700">
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Mã CC</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Nhân viên</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Ngày</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Giờ vào / ra</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Tổng giờ</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Giờ OT</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Liên kết Ca / Ghi chú</th>
                <th className="sticky top-0 z-20 bg-white h-10 px-3.5 py-2.5 border-b border-slate-200 text-right w-28"></th>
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
                return (
                  <tr
                    key={att.id}
                    onClick={() => openEditAtt(att)}
                    className="group align-middle cursor-pointer hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                  >
                    <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {att.id}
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
                        <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                        {att.checkOut ? (
                          <span>{att.checkOut}</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-sans font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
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
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      {!att.checkOut ? (
                        <button
                          type="button"
                          onClick={() => handleQuickCheckOut(att)}
                          className="h-7 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold"
                        >
                          Ra Ca
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openEditAtt(att)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                          title="Chỉnh sửa giờ công"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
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
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-left border-collapse">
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
              </tr>
            </thead>
            <tbody>
              {payrollRows.map((row) => {
                const { emp, calc, paid } = row;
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
                      <div className="text-xs font-semibold text-emerald-700">{formatVnd(calc.commissionPay)}</div>
                      <div className="text-[11px] font-light text-slate-900">{calc.commissionRate}%</div>
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                      <div className="text-xs text-slate-800">{formatVnd(calc.allowance + calc.bonus - calc.deduction)}</div>
                      {calc.deduction > 0 && (
                        <div className="text-[11px] text-rose-600">Khấu trừ {formatVnd(calc.deduction)}</div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-bold text-emerald-700 text-right tabular-nums whitespace-nowrap">
                      {formatVnd(calc.netPay)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      {paid ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Đã chi lương</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={calc.netPay <= 0}
                          onClick={() => setConfirmPayRow(row)}
                          className="h-7 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-[11px] font-semibold transition"
                        >
                          Chốt &amp; Chi lương
                        </button>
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
              options={staffList.map((e) => ({ value: e.name, label: `${e.name} — ${e.role}` }))}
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
