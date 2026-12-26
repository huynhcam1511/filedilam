import React, { useEffect, useMemo, useState } from 'react';
import {
  EmailAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import {
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  LogOut,
  MonitorSmartphone,
  Shield,
  Smartphone,
  User,
} from 'lucide-react';
import { auth } from '../firebase';
import { formatUserIdentity } from '../services/quota';
import SideDrawer from '../components/SideDrawer';
import ConfirmDialog from '../components/ConfirmDialog';

const ACCOUNT_SECTIONS = [
  { id: 'sec-profile', label: 'Thông tin cá nhân', icon: User },
  { id: 'sec-security', label: 'Đăng nhập & Bảo mật', icon: Shield },
  { id: 'sec-devices', label: 'Thiết bị đã đăng nhập', icon: MonitorSmartphone },
];

function mapPasswordError(err) {
  const code = String(err?.code || '').toLowerCase();
  if (
    code === 'auth/wrong-password' ||
    code === 'auth/invalid-credential' ||
    code === 'auth/invalid-login-credentials'
  ) {
    return 'Mật khẩu hiện tại chưa chính xác. Vui lòng kiểm tra lại.';
  }
  if (code === 'auth/weak-password') {
    return 'Mật khẩu mới quá yếu. Vui lòng dùng tối thiểu 6 ký tự.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Bạn đã thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'Phiên đăng nhập đã cũ. Vui lòng đăng xuất rồi đăng nhập lại trước khi đổi mật khẩu.';
  }
  if (code === 'auth/provider-already-linked') {
    return 'Tài khoản này đã có mật khẩu đăng nhập.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Lỗi kết nối mạng. Vui lòng kiểm tra Internet và thử lại.';
  }
  return err?.message || 'Không thể cập nhật mật khẩu. Vui lòng thử lại.';
}

function mapAccountApiError(errCode) {
  const code = String(errCode || '').toUpperCase();
  if (code === 'AUTH_REQUIRED') return 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.';
  if (code === 'INVALID_EMAIL' || code === 'INVALID_LINKED_EMAIL') {
    return 'Gmail liên kết chưa đúng định dạng hoặc không hợp lệ.';
  }
  if (code === 'EMAIL_ALREADY_LINKED' || code === 'ALIAS_CONFLICT') {
    return 'Gmail này đã được liên kết với một tài khoản khác.';
  }
  if (code === 'WORKSPACE_NOT_FOUND') return 'Không tìm thấy không gian cửa hàng.';
  if (code === 'FORBIDDEN') return 'Bạn không có quyền cập nhật hồ sơ này.';
  return '';
}

function formatDateTime24(session) {
  let ms = Number(session?.lastActiveMs) || 0;
  if (!ms && session?.updatedAt) {
    if (typeof session.updatedAt?.toMillis === 'function') {
      ms = session.updatedAt.toMillis();
    } else if (typeof session.updatedAt?.seconds === 'number') {
      ms = session.updatedAt.seconds * 1000;
    } else {
      const parsed = new Date(session.updatedAt).getTime();
      if (!Number.isNaN(parsed)) ms = parsed;
    }
  }
  if (ms > 0) {
    const d = new Date(ms);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
  }
  const rawStr = String(session?.lastActiveStr || '').trim();
  if (!rawStr) return 'Đang hoạt động';
  const match = rawStr.match(/(\d{1,2}):(\d{2}).*?(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (match) {
    return `${match[3].padStart(2, '0')}/${match[4].padStart(2, '0')}/${match[5]} ${match[1].padStart(2, '0')}:${match[2]}`;
  }
  return rawStr;
}

function resolveDevicePlatform(session) {
  if (session?.os && session?.browser) {
    return `${session.os} • ${session.browser}`;
  }
  if (session?.os || session?.browser) {
    return session.os || session.browser;
  }
  const label = String(session?.deviceLabel || '');
  if (/iPhone|iPad/i.test(label)) return 'iOS • Safari / Web';
  if (/Android/i.test(label)) return 'Android • Chrome';
  if (/Edge/i.test(label)) return 'Windows • Microsoft Edge';
  if (/Chrome/i.test(label)) return 'Desktop • Google Chrome';
  return 'Trình duyệt Web';
}

export default function AccountPage({
  user,
  wsId,
  workspace,
  roleMode = 'owner',
  staffRecord = null,
  activeSessions = [],
  currentDeviceId = '',
  onRemoteRevokeSession,
  onProfileUpdated,
  onToast,
}) {
  const [activeSec, setActiveSec] = useState('sec-profile');

  const sourceProfile = useMemo(() => {
    const ownerProfile = workspace?.ownerProfile || {};
    if (roleMode !== 'owner' && staffRecord) {
      return staffRecord;
    }
    return ownerProfile;
  }, [roleMode, staffRecord, workspace?.ownerProfile]);

  const rawIdentity = formatUserIdentity(user?.email);
  const looksLikePhoneIdentity = /^0\d{8,10}$/.test(rawIdentity);
  const realAuthEmail =
    user?.email && !/@phone\.filedilam\.vn$/i.test(user.email) ? user.email : '';

  const [displayName, setDisplayName] = useState('');
  const [linkedEmail, setLinkedEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [birthday, setBirthday] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  // Password drawer state
  const [passDrawerOpen, setPassDrawerOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [passSaving, setPassSaving] = useState(false);
  const [passError, setPassError] = useState('');
  const [passSuccess, setPassSuccess] = useState('');

  // Confirm remote logout state
  const [confirmSession, setConfirmSession] = useState(null);

  useEffect(() => {
    const fallbackName =
      sourceProfile?.displayName ||
      sourceProfile?.name ||
      user?.displayName ||
      (roleMode === 'owner' ? workspace?.ownerName : '') ||
      '';
    const fallbackLinked =
      sourceProfile?.linkedEmail ||
      (roleMode === 'owner' ? workspace?.notifyEmail : '') ||
      realAuthEmail ||
      '';
    const fallbackPhone =
      sourceProfile?.phone ||
      sourceProfile?.loginPhone ||
      (looksLikePhoneIdentity ? rawIdentity : '') ||
      '';

    setDisplayName(String(fallbackName || ''));
    setLinkedEmail(String(fallbackLinked || ''));
    setPhone(String(fallbackPhone || ''));
    setBirthday(String(sourceProfile?.birthday || ''));
    setAddress(String(sourceProfile?.address || ''));
    setNotes(String(sourceProfile?.notes || ''));
  }, [
    sourceProfile,
    user?.displayName,
    roleMode,
    workspace?.ownerName,
    workspace?.notifyEmail,
    realAuthEmail,
    looksLikePhoneIdentity,
    rawIdentity,
  ]);

  const roleLabel =
    roleMode === 'owner'
      ? 'Chủ tiệm'
      : roleMode === 'manager'
      ? 'Quản lý'
      : 'Thu ngân';

  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p?.providerId === 'password')
  );
  const isGoogleOnly = Boolean(
    user &&
      !hasPasswordProvider &&
      user?.providerData?.some((p) => p?.providerId === 'google.com')
  );

  const visibleSessions = useMemo(() => {
    const list = (activeSessions || []).filter(
      (s) => s && !s.revoked && s.status !== 'revoked'
    );
    if (roleMode === 'owner') {
      return list;
    }
    const myUid = String(user?.uid || '').trim();
    const myEmail = String(user?.email || '').trim().toLowerCase();
    return list.filter((s) => {
      if (myUid && s.uid && String(s.uid).trim() === myUid) return true;
      if (myEmail && s.email && String(s.email).trim().toLowerCase() === myEmail) return true;
      if (currentDeviceId && s.deviceId === currentDeviceId) return true;
      return false;
    });
  }, [activeSessions, roleMode, user?.uid, user?.email, currentDeviceId]);

  const scrollToSection = (secId) => {
    setActiveSec(secId);
    const el = typeof document !== 'undefined' ? document.getElementById(secId) : null;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');

    if (!user || !auth.currentUser) {
      const msg = 'Vui lòng đăng nhập tài khoản để lưu thông tin cá nhân.';
      setProfileError(msg);
      onToast?.(msg, 'error');
      return;
    }

    const cleanName = displayName.trim();
    const cleanLinkedEmail = linkedEmail.trim().toLowerCase();
    const cleanPhone = phone.trim();
    const cleanBirthday = birthday.trim();
    const cleanAddress = address.trim();
    const cleanNotes = notes.trim();

    if (!cleanName) {
      setProfileError('Vui lòng nhập Họ và tên.');
      return;
    }
    if (cleanLinkedEmail) {
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanLinkedEmail);
      if (!emailOk || /@phone\.filedilam\.vn$/i.test(cleanLinkedEmail)) {
        setProfileError('Gmail liên kết không đúng định dạng.');
        return;
      }
    }

    setProfileSaving(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const payload = {
        wsId,
        displayName: cleanName,
        linkedEmail: cleanLinkedEmail,
        birthday: cleanBirthday,
        address: cleanAddress,
        notes: cleanNotes,
        phone: cleanPhone,
      };
      const resp = await fetch('/api/webapp/account-profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data.ok === false) {
        const msg =
          mapAccountApiError(data?.error) ||
          data?.message ||
          'Không thể cập nhật thông tin tài khoản. Vui lòng thử lại.';
        setProfileError(msg);
        onToast?.(msg, 'error');
        return;
      }

      if (typeof auth.currentUser.reload === 'function') {
        await auth.currentUser.reload().catch(() => {});
      }

      const updatedPayload = {
        ...payload,
        ...(data?.profile && typeof data.profile === 'object' ? data.profile : {}),
      };
      onProfileUpdated?.(updatedPayload);
      const okMsg = 'Đã lưu thông tin cá nhân.';
      setProfileSuccess(okMsg);
      onToast?.(okMsg, 'success');
    } catch {
      const msg = 'Lỗi kết nối máy chủ. Không thể lưu thông tin lúc này.';
      setProfileError(msg);
      onToast?.(msg, 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  const openPasswordDrawer = () => {
    setPassError('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrentPass(false);
    setShowNewPass(false);
    setShowConfirmPass(false);
    setPassDrawerOpen(true);
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPassError('');

    if (!user || !auth.currentUser || !user.email) {
      setPassError('Vui lòng đăng nhập để thực hiện thao tác này.');
      return;
    }

    if (hasPasswordProvider && !currentPassword) {
      setPassError('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setPassError('Mật khẩu mới phải có tối thiểu 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError('Xác nhận mật khẩu mới chưa khớp.');
      return;
    }

    setPassSaving(true);
    try {
      if (hasPasswordProvider) {
        const cred = EmailAuthProvider.credential(user.email, currentPassword);
        await reauthenticateWithCredential(auth.currentUser, cred);
        await updatePassword(auth.currentUser, newPassword);
        const msg = 'Đã đổi mật khẩu thành công.';
        setPassSuccess(msg);
        onToast?.(msg, 'success');
      } else {
        const cred = EmailAuthProvider.credential(user.email, newPassword);
        await linkWithCredential(auth.currentUser, cred);
        const msg = 'Đã thiết lập mật khẩu đăng nhập cho tài khoản.';
        setPassSuccess(msg);
        onToast?.(msg, 'success');
      }
      setPassDrawerOpen(false);
    } catch (err) {
      const msg = mapPasswordError(err);
      setPassError(msg);
      onToast?.(msg, 'error');
    } finally {
      setPassSaving(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Mobile Section Nav Strip (< md) */}
      <div className="md:hidden border-b border-slate-200 bg-white px-4 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        {ACCOUNT_SECTIONS.map((sec) => {
          const active = activeSec === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollToSection(sec.id)}
              className={`h-8 px-3 rounded-lg text-xs whitespace-nowrap shrink-0 transition ${
                active
                  ? 'bg-emerald-50 text-emerald-700 font-semibold'
                  : 'text-slate-600 font-medium hover:bg-slate-50'
              }`}
            >
              {sec.label}
            </button>
          );
        })}
      </div>

      {/* Archetype 3: 3-Column Settings & Profile Hub */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Column 1: Left Secondary Sidebar */}
        <aside className="hidden md:flex w-56 shrink-0 flex-col border-r border-slate-200 bg-white p-3">
          <div className="px-2.5 pt-1 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Tài khoản của tôi
          </div>
          <nav className="space-y-0.5" aria-label="Điều hướng tài khoản">
            {ACCOUNT_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              const active = activeSec === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => scrollToSection(sec.id)}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs transition text-left ${
                    active
                      ? 'bg-emerald-50 text-emerald-700 font-semibold'
                      : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0 opacity-85" />
                  <span className="truncate">{sec.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Column 2: Middle Workspace (Hidden Grid System) */}
        <div className="flex-1 min-w-0 overflow-y-auto px-6 sm:px-8 py-6">
          <div className="w-full max-w-3xl space-y-10 pb-8">
            {/* Section 1: Thông tin cá nhân */}
            <section id="sec-profile" className="space-y-5 scroll-mt-6">
              <div className="pb-3 border-b border-slate-100">
                <h2 className="text-[13px] font-semibold font-heading text-slate-900">
                  Thông tin cá nhân
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Quản lý hồ sơ định danh và Gmail liên kết dùng để đăng nhập hoặc khôi phục mật khẩu.
                </p>
              </div>

              {/* Read-only Identity Rows */}
              <div className="divide-y divide-slate-100 border-b border-slate-100">
                <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
                  <span className="text-slate-500 font-medium">Vai trò</span>
                  <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                    <span>{roleLabel}</span>
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
                  <span className="text-slate-500 font-medium">Tài khoản đăng nhập</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {rawIdentity || 'Chế độ dùng thử'}
                  </span>
                </div>
                {staffRecord?.id && (
                  <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
                    <span className="text-slate-500 font-medium">Mã nhân viên</span>
                    <span className="font-mono font-semibold text-slate-700">
                      {staffRecord.id}
                    </span>
                  </div>
                )}
              </div>

              {profileError && (
                <div
                  role="alert"
                  className="border-l-2 border-red-600 pl-3 py-0.5 text-xs font-medium text-red-600"
                >
                  {profileError}
                </div>
              )}

              {profileSuccess && (
                <div
                  role="status"
                  className="border-l-2 border-emerald-600 pl-3 py-0.5 text-xs font-medium text-emerald-700"
                >
                  {profileSuccess}
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="acc-display-name"
                      className="block text-xs font-medium text-slate-600"
                    >
                      Họ và tên
                    </label>
                    <input
                      id="acc-display-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Nhập họ và tên"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="acc-phone"
                      className="block text-xs font-medium text-slate-600"
                    >
                      Số điện thoại
                    </label>
                    <input
                      id="acc-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0938 134 576"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="acc-linked-email"
                      className="block text-xs font-medium text-slate-600"
                    >
                      Gmail thật liên kết
                    </label>
                    <input
                      id="acc-linked-email"
                      type="email"
                      value={linkedEmail}
                      onChange={(e) => setLinkedEmail(e.target.value)}
                      placeholder="ten@gmail.com"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600"
                    />
                    <p className="text-[11px] text-slate-500">
                      Dùng để đăng nhập bằng Gmail và nhận liên kết đặt lại mật khẩu.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="acc-birthday"
                      className="block text-xs font-medium text-slate-600"
                    >
                      Ngày sinh
                    </label>
                    <input
                      id="acc-birthday"
                      type="text"
                      value={birthday}
                      onChange={(e) => setBirthday(e.target.value)}
                      placeholder="dd/mm/yyyy"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="acc-address"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Địa chỉ
                  </label>
                  <input
                    id="acc-address"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Số nhà, đường, phường/xã, tỉnh/thành"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="acc-notes"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Ghi chú
                  </label>
                  <textarea
                    id="acc-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ghi chú nội bộ hoặc thông tin liên hệ thêm"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600 resize-none"
                  />
                </div>

                <div className="pt-1 flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold transition"
                  >
                    {profileSaving ? 'Đang lưu...' : 'Lưu thông tin'}
                  </button>
                </div>
              </form>
            </section>

            {/* Section 2: Đăng nhập & Bảo mật */}
            <section id="sec-security" className="pt-8 border-t border-slate-100 space-y-4 scroll-mt-6">
              <div className="pb-3 border-b border-slate-100">
                <h2 className="text-[13px] font-semibold font-heading text-slate-900">
                  Đăng nhập &amp; Bảo mật
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Quản lý phương thức đăng nhập và mật khẩu truy cập gian hàng.
                </p>
              </div>

              {passSuccess && (
                <div
                  role="status"
                  className="border-l-2 border-emerald-600 pl-3 py-0.5 text-xs font-medium text-emerald-700"
                >
                  {passSuccess}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-semibold text-slate-900 flex items-center gap-2">
                    <KeyRound className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>
                      {isGoogleOnly ? 'Đăng nhập bằng Google OAuth' : 'Mật khẩu đăng nhập'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {!user
                      ? 'Đăng nhập tài khoản để thiết lập hoặc thay đổi mật khẩu.'
                      : isGoogleOnly
                      ? 'Tài khoản của bạn được quản lý qua Google OAuth. Bạn vẫn có thể thiết lập thêm mật khẩu để đăng nhập trực tiếp bằng Gmail.'
                      : 'Nên đổi mật khẩu định kỳ và không dùng chung với tài khoản mạng xã hội.'}
                  </p>
                </div>

                {user && (
                  <button
                    type="button"
                    onClick={openPasswordDrawer}
                    className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 transition"
                  >
                    {isGoogleOnly ? 'Thiết lập mật khẩu' : 'Đổi mật khẩu'}
                  </button>
                )}
              </div>
            </section>

            {/* Section 3: Thiết bị đã đăng nhập & Đăng xuất từ xa */}
            <section id="sec-devices" className="pt-8 border-t border-slate-100 space-y-4 scroll-mt-6">
              <div className="pb-3 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="text-[13px] font-semibold font-heading text-slate-900">
                    Thiết bị đã đăng nhập ({visibleSessions.length})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {roleMode === 'owner'
                      ? 'Theo dõi toàn bộ thiết bị đang truy cập cửa hàng và đăng xuất từ xa khi cần.'
                      : 'Danh sách thiết bị đang đăng nhập bằng tài khoản của bạn.'}
                  </p>
                </div>
              </div>

              {visibleSessions.length === 0 ? (
                <div className="py-6 text-xs text-slate-500">
                  Chưa ghi nhận thiết bị nào đang hoạt động.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {visibleSessions.map((sess) => {
                    const isCurrent = Boolean(currentDeviceId && sess.deviceId === currentDeviceId);
                    const isMobile = /iPhone|iPad|Android/i.test(String(sess.deviceLabel || ''));
                    const DeviceIcon = isMobile ? Smartphone : Laptop;
                    return (
                      <div
                        key={sess.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                            <DeviceIcon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-slate-900 truncate">
                                {sess.deviceLabel || 'Trình duyệt Web'}
                              </span>
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isCurrent ? 'bg-emerald-600' : 'bg-slate-400'
                                  }`}
                                />
                                <span className={isCurrent ? 'text-emerald-700 font-semibold' : ''}>
                                  {isCurrent ? 'Thiết bị này' : 'Đang hoạt động'}
                                </span>
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {resolveDevicePlatform(sess)} &bull;{' '}
                              <span className="font-mono text-slate-600">
                                {formatUserIdentity(sess.email) || 'Tài khoản'}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              Hoạt động gần nhất: {formatDateTime24(sess)}
                            </div>
                          </div>
                        </div>

                        {!isCurrent && onRemoteRevokeSession && (
                          <button
                            type="button"
                            onClick={() => setConfirmSession(sess)}
                            className="h-8 px-3 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-600 inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center transition"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Đăng xuất từ xa</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Column 3: Right Bookmark TOC */}
        <aside className="hidden xl:block w-52 shrink-0 px-4 py-6 border-l border-slate-100">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Trên trang này
          </div>
          <nav className="space-y-1.5" aria-label="Mục lục tài khoản">
            {ACCOUNT_SECTIONS.map((sec) => {
              const active = activeSec === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => scrollToSection(sec.id)}
                  className={`block w-full text-left text-xs py-1 transition ${
                    active
                      ? 'text-emerald-700 font-semibold'
                      : 'text-slate-500 hover:text-slate-900 font-medium'
                  }`}
                >
                  {sec.label}
                </button>
              );
            })}
          </nav>
        </aside>
      </div>

      {/* Password Drawer (SideDrawer with pinned bottom footer) */}
      <SideDrawer
        open={passDrawerOpen}
        onClose={() => !passSaving && setPassDrawerOpen(false)}
        title={isGoogleOnly ? 'Thiết lập mật khẩu đăng nhập' : 'Đổi mật khẩu'}
        subtitle={rawIdentity || undefined}
        onSubmit={handlePasswordSubmit}
        footer={
          <>
            <button
              type="button"
              disabled={passSaving}
              onClick={() => setPassDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={passSaving}
              className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold transition"
            >
              {passSaving ? 'Đang cập nhật...' : 'Lưu mật khẩu'}
            </button>
          </>
        }
      >
        {passError && (
          <div
            role="alert"
            className="border-l-2 border-red-600 pl-3 py-0.5 text-xs font-medium text-red-600 leading-relaxed"
          >
            {passError}
          </div>
        )}

        {hasPasswordProvider && (
          <div className="space-y-1.5">
            <label
              htmlFor="acc-cur-pass"
              className="block text-xs font-medium text-slate-600"
            >
              Mật khẩu hiện tại
            </label>
            <div className="relative">
              <input
                id="acc-cur-pass"
                type={showCurrentPass ? 'text' : 'password'}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Nhập mật khẩu hiện tại"
                disabled={passSaving}
                className="w-full h-9 pl-3 pr-10 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPass((v) => !v)}
                aria-label={showCurrentPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="w-8 h-8 rounded-md text-slate-400 hover:text-slate-700 inline-flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2"
              >
                {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="acc-new-pass"
            className="block text-xs font-medium text-slate-600"
          >
            Mật khẩu mới
          </label>
          <div className="relative">
            <input
              id="acc-new-pass"
              type={showNewPass ? 'text' : 'password'}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Tối thiểu 6 ký tự"
              disabled={passSaving}
              className="w-full h-9 pl-3 pr-10 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
            />
            <button
              type="button"
              onClick={() => setShowNewPass((v) => !v)}
              aria-label={showNewPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="w-8 h-8 rounded-md text-slate-400 hover:text-slate-700 inline-flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2"
            >
              {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="acc-confirm-pass"
            className="block text-xs font-medium text-slate-600"
          >
            Xác nhận mật khẩu mới
          </label>
          <div className="relative">
            <input
              id="acc-confirm-pass"
              type={showConfirmPass ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Nhập lại mật khẩu mới"
              disabled={passSaving}
              className="w-full h-9 pl-3 pr-10 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPass((v) => !v)}
              aria-label={showConfirmPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="w-8 h-8 rounded-md text-slate-400 hover:text-slate-700 inline-flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2"
            >
              {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </SideDrawer>

      {/* Remote Logout Confirmation */}
      <ConfirmDialog
        open={Boolean(confirmSession)}
        title="Đăng xuất thiết bị từ xa?"
        description={
          confirmSession
            ? `Thiết bị "${confirmSession.deviceLabel || 'Trình duyệt Web'}" (${formatUserIdentity(confirmSession.email) || 'tài khoản'}) sẽ bị ngắt phiên làm việc ngay lập tức.`
            : ''
        }
        confirmLabel="Đăng xuất từ xa"
        cancelLabel="Hủy"
        tone="danger"
        onConfirm={() => {
          if (confirmSession?.id) {
            onRemoteRevokeSession?.(confirmSession.id);
          }
        }}
        onClose={() => setConfirmSession(null)}
      />
    </div>
  );
}
