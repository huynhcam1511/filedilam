import React, { useEffect, useMemo, useState } from 'react';
import {
  EmailAuthProvider,
  linkWithCredential,
  linkWithPopup,
  reauthenticateWithCredential,
  sendEmailVerification,
  updatePassword,
} from 'firebase/auth';
import {
  Check,
  ChevronLeft,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Laptop,
  LogOut,
  MonitorSmartphone,
  Shield,
  Smartphone,
  User,
  Zap,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  formatOwnerCode,
  formatUserIdentity,
  isSessionFresh,
  resolveMemberDisplayCode,
} from '../services/quota';
import { translateAppError } from '../services/errorMessages';
import SideDrawer from '../components/SideDrawer';
import ConfirmDialog from '../components/ConfirmDialog';
import AddressPicker2Level, { composeFullAddress } from '../components/AddressPicker2Level';

const ACCOUNT_SECTIONS = [
  { id: 'profile', label: 'Thông tin cá nhân', icon: User },
  { id: 'security', label: 'Đăng nhập & Bảo mật', icon: Shield },
  { id: 'devices', label: 'Thiết bị đã đăng nhập', icon: MonitorSmartphone },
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
  return translateAppError(err, 'Không thể cập nhật mật khẩu. Vui lòng thử lại.');
}

function mapAccountApiError(errCode) {
  const code = String(errCode || '').toUpperCase();
  if (code === 'AUTH_REQUIRED') return 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.';
  if (code === 'INVALID_EMAIL' || code === 'INVALID_LINKED_EMAIL') {
    return 'Gmail liên kết chưa đúng định dạng hoặc không hợp lệ.';
  }
  if (code === 'INVALID_PHONE') {
    return 'Số điện thoại chưa đúng định dạng (VD: 0938 134 576).';
  }
  if (code === 'PHONE_ALREADY_IN_USE') {
    return 'Số điện thoại này đã được dùng cho một tài khoản khác.';
  }
  if (
    code === 'EMAIL_ALREADY_LINKED' ||
    code === 'LINKED_EMAIL_ALREADY_IN_USE' ||
    code === 'ALIAS_CONFLICT'
  ) {
    return 'Gmail này đã liên kết với một tài khoản khác hoặc đã có tài khoản Google riêng. Vui lòng dùng Gmail khác hoặc đăng nhập bằng tài khoản kia.';
  }
  if (code === 'WORKSPACE_NOT_FOUND') return 'Không tìm thấy không gian cửa hàng.';
  if (code === 'FORBIDDEN') return 'Bạn không có quyền cập nhật hồ sơ này.';
  return '';
}

function normalizeVnPhoneInput(rawInput) {
  const compact = String(rawInput || '').trim().replace(/[\s.\-()]/g, '');
  if (!compact) return '';
  const hadPlus84 = compact.startsWith('+84');
  let digits = compact.replace(/\D/g, '');
  if (digits.startsWith('0084')) {
    digits = digits.slice(4);
  } else if (hadPlus84 && digits.startsWith('84')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('84') && digits.length >= 11) {
    digits = digits.slice(2);
  }
  digits = digits.replace(/^00+/, '0');
  if (digits && !digits.startsWith('0') && digits.length === 9) {
    digits = `0${digits}`;
  }
  return /^0\d{8,10}$/.test(digits) ? digits : '';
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
  linkedEmailStatus = null,
  onRefreshEmailStatus,
  onRemoteRevokeSession,
  onProfileUpdated,
  onBackToSettings,
  onOpenTour,
  onToast,
}) {
  const [activeSec, setActiveSec] = useState('profile');

  const sourceProfile = useMemo(() => {
    const ownerProfile = workspace?.ownerProfile || {};
    if (roleMode !== 'owner' && staffRecord) {
      return staffRecord;
    }
    return ownerProfile;
  }, [roleMode, staffRecord, workspace?.ownerProfile]);

  const rawIdentity = formatUserIdentity(user?.email);
  const looksLikePhoneIdentity = /^0\d{8,10}$/.test(rawIdentity);
  const isPhoneAuthAccount = Boolean(
    user && (!user.email || /@phone\.filedilam\.vn$/i.test(user.email))
  );
  const realAuthEmail =
    user?.email && !/@phone\.filedilam\.vn$/i.test(user.email) ? user.email : '';

  const [firebaseVerified, setFirebaseVerified] = useState(() =>
    Boolean(user?.emailVerified)
  );
  useEffect(() => {
    setFirebaseVerified(Boolean(user?.emailVerified));
  }, [user?.emailVerified, user?.uid]);

  const [emailVerifyBusy, setEmailVerifyBusy] = useState(false);
  const [emailCheckBusy, setEmailCheckBusy] = useState(false);
  const [emailVerifyMsg, setEmailVerifyMsg] = useState('');
  const [emailVerifyErr, setEmailVerifyErr] = useState('');
  const [devVerifyLink, setDevVerifyLink] = useState('');

  const [displayName, setDisplayName] = useState('');
  const [linkedEmail, setLinkedEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [birthday, setBirthday] = useState('');
  const [address, setAddress] = useState('');
  const [addressProvince, setAddressProvince] = useState('');
  const [addressWard, setAddressWard] = useState('');
  const [notes, setNotes] = useState('');

  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [googleLinkBusy, setGoogleLinkBusy] = useState(false);
  const [googleLinkError, setGoogleLinkError] = useState('');
  const [googleLinkSuccess, setGoogleLinkSuccess] = useState('');
  const [showGooglePwdCallout, setShowGooglePwdCallout] = useState(false);
  const [providerVersion, setProviderVersion] = useState(0);

  // Password & phone-binding drawer state
  const [passDrawerOpen, setPassDrawerOpen] = useState(false);
  const [bindPhoneInput, setBindPhoneInput] = useState('');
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
  const [copiedKey, setCopiedKey] = useState('');

  const shopCodeValue = String(workspace?.shopCode || '').trim();
  const memberDisplayCode = useMemo(() => {
    const resolved = resolveMemberDisplayCode({
      roleMode,
      uid: user?.uid,
      staffRecord,
    });
    if (resolved) return resolved;
    return roleMode === 'owner' ? formatOwnerCode(user?.uid) : '';
  }, [roleMode, user?.uid, staffRecord]);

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
    setAddressProvince(String(sourceProfile?.province || ''));
    setAddressWard(String(sourceProfile?.ward || ''));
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

  const hasPasswordProvider = useMemo(
    () => Boolean(user?.providerData?.some((p) => p?.providerId === 'password')),
    [user, providerVersion]
  );
  const hasGoogleProvider = useMemo(
    () => Boolean(user?.providerData?.some((p) => p?.providerId === 'google.com')),
    [user, providerVersion]
  );
  const isGoogleOnly = Boolean(user && !hasPasswordProvider && hasGoogleProvider);

  const visibleSessions = useMemo(() => {
    const nowMs = Date.now();
    const list = (activeSessions || []).filter(
      (s) => s && !s.revoked && s.status !== 'revoked' && isSessionFresh(s, nowMs)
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

  const LINKED_EMAIL_SOURCES = new Set([
    'linked',
    'workspace',
    'entitlement',
    'sync',
    'staff_record',
    'staff_session',
  ]);
  const FIREBASE_EMAIL_SOURCES = new Set(['firebase', 'auth']);

  const savedLinkedEmail = useMemo(() => {
    if (!isPhoneAuthAccount) return realAuthEmail.toLowerCase();
    const statusEmail = String(linkedEmailStatus?.email || '').trim();
    const fromStatus =
      statusEmail &&
      (LINKED_EMAIL_SOURCES.has(linkedEmailStatus?.source) ||
        linkedEmailStatus?.source !== 'auth') &&
      !/@phone\.filedilam\.vn$/i.test(statusEmail)
        ? statusEmail
        : '';
    const raw =
      fromStatus ||
      sourceProfile?.linkedEmail ||
      workspace?.ownerProfile?.linkedEmail ||
      '';
    const clean = String(raw || '').trim().toLowerCase();
    return clean && !/@phone\.filedilam\.vn$/i.test(clean) ? clean : '';
  }, [
    isPhoneAuthAccount,
    realAuthEmail,
    linkedEmailStatus,
    sourceProfile?.linkedEmail,
    workspace?.ownerProfile?.linkedEmail,
  ]);

  const isEmailVerified = useMemo(() => {
    if (!user) return false;
    if (!isPhoneAuthAccount) {
      return Boolean(
        FIREBASE_EMAIL_SOURCES.has(linkedEmailStatus?.source)
          ? linkedEmailStatus.verified
          : firebaseVerified
      );
    }
    if (!savedLinkedEmail) return false;
    if (
      LINKED_EMAIL_SOURCES.has(linkedEmailStatus?.source) &&
      String(linkedEmailStatus.email || '').trim().toLowerCase() === savedLinkedEmail
    ) {
      return Boolean(linkedEmailStatus.verified);
    }
    const verifiedForProfile = String(
      sourceProfile?.linkedEmailVerifiedFor || ''
    )
      .trim()
      .toLowerCase();
    const verifiedForOwner = String(
      workspace?.ownerProfile?.linkedEmailVerifiedFor || ''
    )
      .trim()
      .toLowerCase();
    return Boolean(
      (sourceProfile?.linkedEmailVerified &&
        verifiedForProfile === savedLinkedEmail) ||
        (workspace?.ownerProfile?.linkedEmailVerified &&
          verifiedForOwner === savedLinkedEmail)
    );
  }, [
    user,
    isPhoneAuthAccount,
    linkedEmailStatus,
    firebaseVerified,
    savedLinkedEmail,
    sourceProfile?.linkedEmailVerified,
    sourceProfile?.linkedEmailVerifiedFor,
    workspace?.ownerProfile?.linkedEmailVerified,
    workspace?.ownerProfile?.linkedEmailVerifiedFor,
  ]);

  const effectiveVerifyEmail = isPhoneAuthAccount
    ? savedLinkedEmail
    : realAuthEmail;
  const emailStatusLabel = !effectiveVerifyEmail
    ? 'Chưa liên kết'
    : isEmailVerified
    ? 'Đã xác thực'
    : 'Chưa xác thực';

  const inlineEmailValue = isPhoneAuthAccount
    ? linkedEmail.trim().toLowerCase()
    : realAuthEmail.toLowerCase();
  const inlineEmailVerified = isPhoneAuthAccount
    ? Boolean(isEmailVerified && inlineEmailValue && inlineEmailValue === savedLinkedEmail)
    : isEmailVerified;
  const inlineEmailStatusLabel = !inlineEmailValue
    ? 'Chưa liên kết'
    : inlineEmailVerified
    ? 'Đã xác thực'
    : 'Chưa xác thực';

  const handleSendEmailVerification = async () => {
    setEmailVerifyErr('');
    setEmailVerifyMsg('');
    setDevVerifyLink('');

    if (!user || !auth.currentUser) {
      const msg = 'Vui lòng đăng nhập tài khoản để xác thực Email.';
      setEmailVerifyErr(msg);
      onToast?.(msg, 'error');
      return;
    }

    if (!isPhoneAuthAccount) {
      setEmailVerifyBusy(true);
      try {
        await sendEmailVerification(auth.currentUser);
        const msg = `Đã gửi email xác thực tới ${user.email}. Vui lòng mở hộp thư (kể cả Spam) và bấm vào liên kết xác nhận.`;
        setEmailVerifyMsg(msg);
        onToast?.('Đã gửi email xác thực.', 'success');
      } catch (err) {
        const code = String(err?.code || '').toLowerCase();
        const msg =
          code === 'auth/too-many-requests'
            ? 'Bạn vừa yêu cầu gửi quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.'
            : translateAppError(err, 'Không thể gửi email xác thực lúc này.');
        setEmailVerifyErr(msg);
        onToast?.(msg, 'error');
      } finally {
        setEmailVerifyBusy(false);
      }
      return;
    }

    const targetEmail = (linkedEmail.trim() || savedLinkedEmail).toLowerCase();
    const emailOk =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail) &&
      !/@phone\.filedilam\.vn$/i.test(targetEmail);
    if (!emailOk) {
      setEmailVerifyErr(
        'Vui lòng nhập địa chỉ Gmail thật hợp lệ trước khi gửi xác thực.'
      );
      return;
    }

    setEmailVerifyBusy(true);
    try {
      const token = await auth.currentUser.getIdToken();
      if (targetEmail !== savedLinkedEmail) {
        const savePayload = {
          wsId,
          displayName:
            displayName.trim() ||
            user.displayName ||
            workspace?.ownerName ||
            'Chủ tiệm',
          linkedEmail: targetEmail,
          birthday: birthday.trim(),
          address: composeFullAddress(address, addressWard, addressProvince) || address.trim(),
          province: addressProvince,
          ward: addressWard,
          notes: notes.trim(),
          phone: phone.trim(),
        };
        const saveResp = await fetch('/api/webapp/account-profile', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(savePayload),
        });
        const saveData = await saveResp.json().catch(() => ({}));
        if (!saveResp.ok || saveData.ok === false) {
          const msg =
            mapAccountApiError(saveData?.error) ||
            translateAppError(
              { code: saveData?.error, message: saveData?.message, status: saveResp.status },
              'Không thể lưu Gmail liên kết. Vui lòng thử lại.'
            );
          setEmailVerifyErr(msg);
          onToast?.(msg, 'error');
          return;
        }
        onProfileUpdated?.({
          ...savePayload,
          ...(saveData?.profile && typeof saveData.profile === 'object'
            ? saveData.profile
            : {}),
        });
      }

      const resp = await fetch('/api/webapp/send-email-verification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email: targetEmail, workspaceId: wsId }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data.ok === false) {
        const msg =
          mapAccountApiError(data?.error) ||
          translateAppError(
            { code: data?.error, message: data?.message, status: resp.status },
            'Không thể gửi email xác thực lúc này.'
          );
        setEmailVerifyErr(msg);
        onToast?.(msg, 'error');
        return;
      }

      if (data.mode === 'dev_link' && data.verificationLink) {
        setDevVerifyLink(String(data.verificationLink));
        const msg =
          data.message ||
          'Đã tạo liên kết xác thực Email. Bấm vào liên kết bên dưới để hoàn tất.';
        setEmailVerifyMsg(msg);
        onToast?.('Đã tạo liên kết xác thực Email.', 'success');
      } else {
        const msg = `Đã gửi email xác thực tới ${
          data.maskedEmail || targetEmail
        }. Vui lòng mở hộp thư (kể cả Spam) và bấm vào liên kết xác nhận.`;
        setEmailVerifyMsg(msg);
        onToast?.('Đã gửi email xác thực.', 'success');
      }
    } catch {
      const msg = 'Lỗi kết nối máy chủ. Không thể gửi email xác thực lúc này.';
      setEmailVerifyErr(msg);
      onToast?.(msg, 'error');
    } finally {
      setEmailVerifyBusy(false);
    }
  };

  const handleCheckEmailVerified = async () => {
    setEmailVerifyErr('');
    setEmailVerifyMsg('');
    if (!user || !auth.currentUser) return;

    setEmailCheckBusy(true);
    try {
      if (!isPhoneAuthAccount) {
        await auth.currentUser.reload();
        const nowVerified = Boolean(auth.currentUser.emailVerified);
        setFirebaseVerified(nowVerified);
        if (typeof onRefreshEmailStatus === 'function') {
          await onRefreshEmailStatus();
        }
        if (nowVerified) {
          const msg = 'Email của bạn đã được xác thực thành công.';
          setEmailVerifyMsg(msg);
          onToast?.(msg, 'success');
        } else {
          const msg =
            'Email chưa được xác thực. Vui lòng kiểm tra hộp thư và bấm vào liên kết xác thực.';
          setEmailVerifyErr(msg);
          onToast?.(msg, 'error');
        }
        return;
      }

      if (typeof onRefreshEmailStatus === 'function') {
        await onRefreshEmailStatus();
      }
      const token = await auth.currentUser.getIdToken();
      const resp = await fetch('/api/webapp/sync-profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          email: user.email || '',
          displayName: user.displayName || '',
        }),
      });
      const data = await resp.json().catch(() => ({}));
      const nextEmail = String(data?.linkedEmail || savedLinkedEmail || '')
        .trim()
        .toLowerCase();
      const nextVerifiedFor = String(data?.linkedEmailVerifiedFor || '')
        .trim()
        .toLowerCase();
      const nowVerified = Boolean(
        nextEmail &&
          data?.linkedEmailVerified &&
          nextVerifiedFor === nextEmail
      );
      if (resp.ok && data?.ok !== false) {
        onProfileUpdated?.({
          linkedEmail: nextEmail,
          linkedEmailVerified: nowVerified,
          linkedEmailVerifiedFor: nextVerifiedFor,
        });
      }
      if (nowVerified) {
        setDevVerifyLink('');
        const msg = 'Email liên kết đã được xác thực thành công.';
        setEmailVerifyMsg(msg);
        onToast?.(msg, 'success');
      } else {
        const msg =
          'Email liên kết chưa được xác thực. Vui lòng mở hộp thư và bấm vào liên kết xác nhận.';
        setEmailVerifyErr(msg);
        onToast?.(msg, 'error');
      }
    } catch {
      const msg = 'Không thể kiểm tra trạng thái xác thực lúc này.';
      setEmailVerifyErr(msg);
      onToast?.(msg, 'error');
    } finally {
      setEmailCheckBusy(false);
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
        address: composeFullAddress(cleanAddress, addressWard, addressProvince) || cleanAddress,
        province: addressProvince,
        ward: addressWard,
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
          translateAppError(
            { code: data?.error, message: data?.message, status: resp.status },
            'Không thể cập nhật thông tin tài khoản. Vui lòng thử lại.'
          );
        setProfileError(msg);
        onToast?.(msg, 'error');
        return;
      }

      if (typeof auth.currentUser.reload === 'function') {
        await auth.currentUser.reload().catch(() => {});
      }

      setDevVerifyLink('');
      const updatedPayload = {
        ...payload,
        ...(cleanLinkedEmail !== savedLinkedEmail
          ? { linkedEmailVerified: false, linkedEmailVerifiedFor: '' }
          : {}),
        ...(data?.profile && typeof data.profile === 'object' ? data.profile : {}),
      };
      onProfileUpdated?.(updatedPayload);
      const okMsg = 'Đã lưu thông tin cá nhân.';
      setProfileSuccess(okMsg);
      onToast?.(okMsg, 'success');
      if (isGoogleOnly && (data?.profile?.phone || cleanPhone)) {
        setShowGooglePwdCallout(true);
      }
    } catch {
      const msg = 'Lỗi kết nối máy chủ. Không thể lưu thông tin lúc này.';
      setProfileError(msg);
      onToast?.(msg, 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleLinkGoogleProvider = async () => {
    setGoogleLinkError('');
    setGoogleLinkSuccess('');
    if (!user || !auth.currentUser) {
      const msg = 'Vui lòng đăng nhập lại để liên kết Google.';
      setGoogleLinkError(msg);
      onToast?.(msg, 'error');
      return;
    }

    setGoogleLinkBusy(true);
    try {
      const cred = await linkWithPopup(auth.currentUser, googleProvider);
      const googleEntry = cred?.user?.providerData?.find(
        (p) => p?.providerId === 'google.com'
      );
      const linkedGoogleEmail = String(
        googleEntry?.email || cred?.user?.email || ''
      )
        .trim()
        .toLowerCase();

      if (typeof auth.currentUser.reload === 'function') {
        await auth.currentUser.reload().catch(() => {});
      }
      setProviderVersion((v) => v + 1);

      if (linkedGoogleEmail && !/@phone\.filedilam\.vn$/i.test(linkedGoogleEmail)) {
        setLinkedEmail(linkedGoogleEmail);
        const token = await auth.currentUser.getIdToken(true);
        const savePayload = {
          wsId,
          displayName:
            displayName.trim() ||
            user.displayName ||
            workspace?.ownerName ||
            'Chủ tiệm',
          linkedEmail: linkedGoogleEmail,
          birthday: birthday.trim(),
          address:
            composeFullAddress(address, addressWard, addressProvince) ||
            address.trim(),
          province: addressProvince,
          ward: addressWard,
          notes: notes.trim(),
          phone: phone.trim(),
        };
        const resp = await fetch('/api/webapp/account-profile', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(savePayload),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || data?.ok === false) {
          const apiErr =
            mapAccountApiError(data?.error) ||
            translateAppError(
              { code: data?.error, message: data?.message, status: resp.status },
              'Không thể đồng bộ Gmail liên kết vào hồ sơ. Vui lòng thử lại.'
            );
          setGoogleLinkError(apiErr);
          onToast?.(apiErr, 'error');
          return;
        }
        onProfileUpdated?.({
          ...savePayload,
          linkedEmailVerified: true,
          linkedEmailVerifiedFor: linkedGoogleEmail,
          ...(data?.profile && typeof data.profile === 'object' ? data.profile : {}),
        });
        await fetch('/api/webapp/sync-profile', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            email: user.email || '',
            displayName: user.displayName || '',
          }),
        }).catch(() => {});
        if (typeof onRefreshEmailStatus === 'function') {
          await onRefreshEmailStatus().catch(() => {});
        }
      }

      const okMsg = linkedGoogleEmail
        ? `Đã xác thực và liên kết đăng nhập Google (${linkedGoogleEmail}). Từ nay bạn có thể đăng nhập bằng Google hoặc SĐT vào cùng 1 cửa hàng.`
        : 'Đã liên kết tài khoản Google thành công.';
      setGoogleLinkSuccess(okMsg);
      onToast?.('Đã liên kết đăng nhập Google.', 'success');
    } catch (err) {
      const code = String(err?.code || '').toLowerCase();
      let msg = '';
      if (
        code === 'auth/credential-already-in-use' ||
        code === 'auth/email-already-in-use'
      ) {
        msg =
          'Gmail này đã có tài khoản Google riêng từ trước nên không thể gắn vào tài khoản SĐT hiện tại. Vui lòng dùng Gmail khác, hoặc đăng xuất rồi bấm "Đăng nhập nhanh bằng Google" để kiểm tra tài khoản Google đó.';
      } else if (code === 'auth/provider-already-linked') {
        msg = 'Tài khoản này đã được liên kết với Google.';
      } else if (code === 'auth/popup-closed-by-user') {
        msg = 'Bạn đã đóng cửa sổ liên kết Google.';
      } else {
        msg = translateAppError(err, 'Không thể liên kết Google lúc này. Vui lòng thử lại.');
      }
      setGoogleLinkError(msg);
      onToast?.(msg, 'error');
    } finally {
      setGoogleLinkBusy(false);
    }
  };

  const openPasswordDrawer = () => {
    setPassError('');
    setBindPhoneInput(String(phone || sourceProfile?.phone || '').trim());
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

    let normalizedBindPhone = '';
    if (!hasPasswordProvider) {
      normalizedBindPhone = normalizeVnPhoneInput(bindPhoneInput);
      if (!normalizedBindPhone) {
        setPassError('Vui lòng nhập Số điện thoại Việt Nam hợp lệ (bắt đầu bằng 0 hoặc +84).');
        return;
      }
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
        // 1. Check global phone uniqueness & persist accountAliases/phone:<digits> before linking password
        const token = await auth.currentUser.getIdToken();
        const savePayload = {
          wsId,
          displayName:
            displayName.trim() ||
            user.displayName ||
            workspace?.ownerName ||
            'Chủ tiệm',
          linkedEmail: realAuthEmail || linkedEmail.trim().toLowerCase(),
          birthday: birthday.trim(),
          address:
            composeFullAddress(address, addressWard, addressProvince) ||
            address.trim(),
          province: addressProvince,
          ward: addressWard,
          notes: notes.trim(),
          phone: normalizedBindPhone,
        };
        const resp = await fetch('/api/webapp/account-profile', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(savePayload),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || data?.ok === false) {
          const apiErr =
            mapAccountApiError(data?.error) ||
            translateAppError(
              { code: data?.error, message: data?.message, status: resp.status },
              'Không thể gắn số điện thoại lúc này. Vui lòng thử lại.'
            );
          setPassError(apiErr);
          onToast?.(apiErr, 'error');
          return;
        }
        const savedPhone = String(data?.profile?.phone || normalizedBindPhone).trim();
        setPhone(savedPhone);
        onProfileUpdated?.({
          ...savePayload,
          ...(data?.profile && typeof data.profile === 'object' ? data.profile : {}),
          phone: savedPhone,
        });

        // 2. Link password credential using Google user's real email (NOT @phone.filedilam.vn)
        const cred = EmailAuthProvider.credential(auth.currentUser.email, newPassword);
        await linkWithCredential(auth.currentUser, cred);
        if (typeof auth.currentUser.reload === 'function') {
          await auth.currentUser.reload().catch(() => {});
        }
        setProviderVersion((v) => v + 1);
        setShowGooglePwdCallout(false);
        const msg = `Đã gắn SĐT ${savedPhone} và mật khẩu. Từ nay bạn có thể đăng nhập bằng SĐT + Mật khẩu hoặc Google vào cùng 1 cửa hàng.`;
        setPassSuccess(msg);
        onToast?.('Đã gắn SĐT & mật khẩu đăng nhập.', 'success');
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
      {/* Spoke Breadcrumb Header */}
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {typeof onBackToSettings === 'function' && (
            <>
              <button
                type="button"
                onClick={() => onBackToSettings()}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 transition shrink-0"
              >
                <ChevronLeft className="w-4 h-4" strokeWidth={1.6} />
                <span>Quay lại thiết lập cửa hàng</span>
              </button>
              <span className="text-slate-300 text-xs shrink-0">/</span>
            </>
          )}
          <h1 className="text-[13px] font-semibold font-heading text-slate-900 truncate">
            Tài khoản của tôi
          </h1>
        </div>

        <button
          type="button"
          onClick={() =>
            typeof onOpenTour === 'function'
              ? onOpenTour('account')
              : window.dispatchEvent(new CustomEvent('fdl:open-tour', { detail: { screen: 'account' } }))
          }
          title="Hướng dẫn nhanh"
          aria-label="Hướng dẫn nhanh"
          className="h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 inline-flex items-center justify-center shrink-0 transition"
        >
          <HelpCircle className="w-4 h-4" strokeWidth={1.6} />
        </button>
      </header>

      {/* Main Content (2-Column Spoke Layout) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 xl:px-8 py-6">
        <div className="w-full space-y-10 pb-10">
          {/* Section 1: Thông tin cá nhân */}
          <section id="sec-profile" className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
            <div className="lg:col-span-4 lg:pr-6 max-w-[320px] space-y-1">
              <h2 className="text-[13px] font-semibold font-heading text-slate-900">
                Thông tin cá nhân
              </h2>
              <p className="text-xs font-light text-slate-900 leading-relaxed">
                Quản lý hồ sơ định danh và Gmail liên kết dùng để đăng nhập hoặc khôi phục mật khẩu.
              </p>
            </div>
            <div className="lg:col-span-8 min-w-0 space-y-5">
              <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
                  <span className="text-slate-900 font-light">Vai trò</span>
                  <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                    <span>{roleLabel}</span>
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
                  <span className="text-slate-900 font-light">Tài khoản đăng nhập</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {rawIdentity || 'Chế độ dùng thử'}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-4 text-xs flex-wrap">
                  <span className="text-slate-900 font-light">Mã cửa hàng</span>
                  <div className="inline-flex items-center gap-1.5">
                    <span className="font-mono font-semibold text-slate-900">
                      {shopCodeValue || 'Chưa cấp'}
                    </span>
                    {shopCodeValue && (
                      <button
                        type="button"
                        title={copiedKey === 'shopCode' ? 'Đã chép' : 'Sao chép mã cửa hàng'}
                        aria-label="Sao chép mã cửa hàng"
                        onClick={() => handleCopyCode('shopCode', shopCodeValue)}
                        className="w-6 h-6 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-900 inline-flex items-center justify-center transition"
                      >
                        {copiedKey === 'shopCode' ? (
                          <Check className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" strokeWidth={1.8} />
                        ) : (
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.6} />
                        )}
                      </button>
                    )}
                  </div>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-4 text-xs flex-wrap">
                  <span className="text-slate-900 font-light">Mã định danh</span>
                  <div className="inline-flex items-center gap-1.5">
                    <span className="font-mono font-semibold text-slate-900">
                      {memberDisplayCode || 'Chưa cấp'}
                    </span>
                    {memberDisplayCode && (
                      <button
                        type="button"
                        title={copiedKey === 'memberCode' ? 'Đã chép' : 'Sao chép mã định danh'}
                        aria-label="Sao chép mã định danh"
                        onClick={() => handleCopyCode('memberCode', memberDisplayCode)}
                        className="w-6 h-6 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-900 inline-flex items-center justify-center transition"
                      >
                        {copiedKey === 'memberCode' ? (
                          <Check className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" strokeWidth={1.8} />
                        ) : (
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.6} />
                        )}
                      </button>
                    )}
                  </div>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3 text-xs flex-wrap">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <span className="text-slate-900 font-light">Email hiện tại:</span>
                    <span className="font-mono font-semibold text-slate-900 truncate">
                      {effectiveVerifyEmail || 'Chưa liên kết'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isEmailVerified
                            ? 'bg-[var(--fdl-primary)]'
                            : effectiveVerifyEmail
                            ? 'bg-amber-500'
                            : 'bg-slate-400'
                        }`}
                      />
                      <span
                        className={
                          isEmailVerified
                            ? 'text-[var(--fdl-primary-text)]'
                            : effectiveVerifyEmail
                            ? 'text-amber-700'
                            : 'text-slate-700'
                        }
                      >
                        {emailStatusLabel}
                      </span>
                    </span>
                  </div>
                </div>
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
                  className="border-l-2 border-[var(--fdl-primary)] pl-3 py-0.5 text-xs font-medium text-[var(--fdl-primary-text)]"
                >
                  {profileSuccess}
                </div>
              )}

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="acc-display-name"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Họ và tên
                      </label>
                      <input
                        id="acc-display-name"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Nhập họ và tên"
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="acc-phone"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Số điện thoại
                      </label>
                      <input
                        id="acc-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0938 134 576"
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                      {isGoogleOnly && (
                        <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-xs text-slate-900 flex items-center justify-between gap-2 flex-wrap">
                          <span>
                            Gắn thêm SĐT và mật khẩu để đăng nhập bằng cả SĐT lẫn Google vào cùng 1 cửa hàng.
                          </span>
                          <button
                            type="button"
                            onClick={openPasswordDrawer}
                            className="font-semibold text-[var(--fdl-primary-text)] hover:underline whitespace-nowrap shrink-0"
                          >
                            Gắn SĐT &amp; Mật khẩu
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label
                          htmlFor="acc-linked-email"
                          className="block text-xs font-medium text-slate-700"
                        >
                          {isPhoneAuthAccount
                            ? 'Email nhận thông báo & khôi phục'
                            : 'Email đăng nhập chính'}
                        </label>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              inlineEmailVerified
                                ? 'bg-[var(--fdl-primary)]'
                                : inlineEmailValue
                                ? 'bg-amber-500'
                                : 'bg-slate-400'
                            }`}
                          />
                          <span
                            className={
                              inlineEmailVerified
                                ? 'text-[var(--fdl-primary-text)]'
                                : inlineEmailValue
                                ? 'text-amber-700'
                                : 'text-slate-700'
                            }
                          >
                            {inlineEmailStatusLabel}
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        <input
                          id="acc-linked-email"
                          type="email"
                          value={linkedEmail}
                          disabled={!isPhoneAuthAccount && Boolean(realAuthEmail)}
                          onChange={(e) => setLinkedEmail(e.target.value)}
                          placeholder="ten@gmail.com"
                          className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] disabled:bg-slate-50 disabled:text-slate-500"
                        />
                        {roleMode === 'owner' && user && !inlineEmailVerified && (
                          <>
                            <button
                              type="button"
                              disabled={emailVerifyBusy || emailCheckBusy}
                              onClick={handleSendEmailVerification}
                              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-xs font-semibold transition whitespace-nowrap shrink-0"
                            >
                              {emailVerifyBusy ? 'Đang gửi...' : 'Gửi xác thực'}
                            </button>
                            <button
                              type="button"
                              disabled={emailVerifyBusy || emailCheckBusy}
                              onClick={handleCheckEmailVerified}
                              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-slate-700 transition whitespace-nowrap shrink-0"
                            >
                              {emailCheckBusy ? 'Đang kiểm...' : 'Kiểm tra lại'}
                            </button>
                          </>
                        )}
                      </div>
                      <p className="text-[11px] font-light text-slate-900">
                        {isPhoneAuthAccount
                          ? 'Chỉ dùng để nhận thông báo và khôi phục mật khẩu khi quên — chưa gắn đăng nhập bằng nút Google.'
                          : 'Email đăng nhập chính của tài khoản Google.'}
                      </p>
                      {isPhoneAuthAccount && roleMode === 'owner' && user && (
                        <div className="pt-2.5 border-t border-slate-100 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-medium text-slate-900">
                              Đăng nhập nhanh bằng Google
                            </span>
                            {hasGoogleProvider ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--fdl-primary-text)]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                                <span>Đã liên kết đăng nhập Google</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={googleLinkBusy}
                                onClick={handleLinkGoogleProvider}
                                className="h-9 px-3.5 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] disabled:opacity-60 text-xs font-semibold text-[var(--fdl-primary-text)] inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                              >
                                <Zap className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                                <span>
                                  {googleLinkBusy
                                    ? 'Đang liên kết Google...'
                                    : 'Liên kết đăng nhập Google'}
                                </span>
                              </button>
                            )}
                          </div>
                          {!hasGoogleProvider && (
                            <p className="text-[11px] font-light text-slate-900 leading-relaxed">
                              Tự động xác thực Gmail và gắn Google vào đúng tài khoản SĐT này trong 1 bước.
                            </p>
                          )}
                        </div>
                      )}
                      {googleLinkError && (
                        <div
                          role="alert"
                          className="border-l-2 border-red-600 pl-3 py-0.5 text-xs font-medium text-red-600"
                        >
                          {googleLinkError}
                        </div>
                      )}
                      {googleLinkSuccess && (
                        <div
                          role="status"
                          className="border-l-2 border-[var(--fdl-primary)] pl-3 py-0.5 text-xs font-medium text-[var(--fdl-primary-text)]"
                        >
                          {googleLinkSuccess}
                        </div>
                      )}
                      {(roleMode === 'staff' || roleMode === 'manager') && (
                        <div className="border-l-2 border-slate-300 pl-3 py-0.5 text-[11px] font-light text-slate-900">
                          Không bắt buộc xác thực Gmail — tài khoản nhân viên đăng nhập bằng SĐT + Mật khẩu do Chủ tiệm cấp.
                        </div>
                      )}
                      {(emailVerifyErr || emailVerifyMsg || devVerifyLink) && (
                        <div className="space-y-1.5 pt-1">
                          {emailVerifyErr && (
                            <div
                              role="alert"
                              className="border-l-2 border-red-600 pl-3 py-0.5 text-xs font-medium text-red-600"
                            >
                              {emailVerifyErr}
                            </div>
                          )}
                          {emailVerifyMsg && (
                            <div
                              role="status"
                              className="border-l-2 border-[var(--fdl-primary)] pl-3 py-0.5 text-xs font-medium text-[var(--fdl-primary-text)]"
                            >
                              {emailVerifyMsg}
                            </div>
                          )}
                          {devVerifyLink && (
                            <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900 flex items-center gap-2 flex-wrap">
                              <span>Liên kết xác thực nhanh:</span>
                              <a
                                href={devVerifyLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-[var(--fdl-primary-text)] hover:underline inline-flex items-center gap-1"
                              >
                                <span>Mở liên kết xác thực</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="acc-birthday"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Ngày sinh
                      </label>
                      <input
                        id="acc-birthday"
                        type="text"
                        value={birthday}
                        onChange={(e) => setBirthday(e.target.value)}
                        placeholder="dd/mm/yyyy"
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="acc-address"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Địa chỉ
                    </label>
                    <AddressPicker2Level
                      province={addressProvince}
                      ward={addressWard}
                      detail={address}
                      detailPlaceholder="Số nhà, tên đường..."
                      onChangeProvince={setAddressProvince}
                      onChangeWard={setAddressWard}
                      onChangeDetail={setAddress}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="acc-notes"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Ghi chú
                    </label>
                    <textarea
                      id="acc-notes"
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ghi chú nội bộ hoặc thông tin liên hệ thêm"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] resize-none"
                    />
                  </div>

                  <div className="pt-1 flex items-center justify-end">
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white text-xs font-semibold transition"
                    >
                      {profileSaving ? 'Đang lưu...' : 'Lưu thông tin'}
                    </button>
                  </div>
                </form>
            </div>
          </section>

          {/* Section 2: Đăng nhập & Bảo mật tài khoản */}
          <section id="sec-security" className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start pt-8 border-t border-slate-100">
            <div className="lg:col-span-4 lg:pr-6 max-w-[320px] space-y-1">
              <h2 className="text-[13px] font-semibold font-heading text-slate-900">
                Đăng nhập &amp; Bảo mật tài khoản
              </h2>
              <p className="text-xs font-light text-slate-900 leading-relaxed">
                Quản lý phương thức đăng nhập và mật khẩu truy cập tài khoản cá nhân của bạn.
              </p>
            </div>
            <div className="lg:col-span-8 min-w-0 space-y-4">
                {passSuccess && (
                  <div
                    role="status"
                    className="border-l-2 border-[var(--fdl-primary)] pl-3 py-0.5 text-xs font-medium text-[var(--fdl-primary-text)]"
                  >
                    {passSuccess}
                  </div>
                )}

                <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-semibold text-slate-900 flex items-center gap-2">
                        <KeyRound className="w-3.5 h-3.5 text-slate-500 shrink-0" strokeWidth={1.6} />
                        <span>
                          {isGoogleOnly
                            ? 'Gắn Số điện thoại & Mật khẩu đăng nhập'
                            : 'Mật khẩu đăng nhập'}
                        </span>
                      </div>
                      <p className="text-xs font-light text-slate-900 leading-relaxed">
                        {!user
                          ? 'Đăng nhập tài khoản để thiết lập hoặc thay đổi mật khẩu.'
                          : isGoogleOnly
                          ? 'Bạn đang đăng nhập bằng Google. Gắn thêm SĐT và mật khẩu tại đây để có thể đăng nhập bằng SĐT + Mật khẩu vào cùng 1 cửa hàng.'
                          : 'Nên đổi mật khẩu định kỳ và không dùng chung với tài khoản mạng xã hội.'}
                      </p>
                    </div>

                    {user && (
                      <button
                        type="button"
                        onClick={openPasswordDrawer}
                        className="h-9 px-3.5 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold whitespace-nowrap shrink-0 transition"
                      >
                        {isGoogleOnly ? 'Gắn SĐT & Mật khẩu' : 'Đổi mật khẩu'}
                      </button>
                    )}
                  </div>

                  {isPhoneAuthAccount && roleMode === 'owner' && user && (
                    <div className="space-y-2 py-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="text-xs font-semibold text-slate-900 flex items-center gap-2">
                            <Zap className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" strokeWidth={1.6} />
                            <span>Liên kết đăng nhập Google</span>
                          </div>
                          <p className="text-xs font-light text-slate-900 leading-relaxed">
                            {hasGoogleProvider
                              ? 'Tài khoản SĐT của bạn đã được gắn Google — có thể dùng cả SĐT lẫn nút Đăng nhập nhanh bằng Google vào cùng 1 cửa hàng.'
                              : 'Tự động xác thực Gmail và gắn Google vào đúng tài khoản Chủ tiệm này để sau này bấm Đăng nhập Google vẫn vào đúng shop cũ.'}
                          </p>
                        </div>

                        {hasGoogleProvider ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--fdl-primary-text)] shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                            <span>Đã liên kết</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={googleLinkBusy}
                            onClick={handleLinkGoogleProvider}
                            className="h-9 px-3.5 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] disabled:opacity-60 text-[var(--fdl-primary-text)] text-xs font-semibold whitespace-nowrap shrink-0 transition"
                          >
                            {googleLinkBusy ? 'Đang liên kết...' : 'Liên kết đăng nhập Google'}
                          </button>
                        )}
                      </div>
                      {googleLinkError && (
                        <div
                          role="alert"
                          className="border-l-2 border-red-600 pl-3 py-0.5 text-xs font-medium text-red-600"
                        >
                          {googleLinkError}
                        </div>
                      )}
                      {googleLinkSuccess && (
                        <div
                          role="status"
                          className="border-l-2 border-[var(--fdl-primary)] pl-3 py-0.5 text-xs font-medium text-[var(--fdl-primary-text)]"
                        >
                          {googleLinkSuccess}
                        </div>
                      )}
                    </div>
                  )}
                </div>
            </div>
          </section>

          {/* Section 3: Thiết bị đã đăng nhập & Đăng xuất từ xa */}
          <section id="sec-devices" className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start pt-8 border-t border-slate-100">
            <div className="lg:col-span-4 lg:pr-6 max-w-[320px] space-y-1">
              <h2 className="text-[13px] font-semibold font-heading text-slate-900">
                Thiết bị đã đăng nhập ({visibleSessions.length})
              </h2>
              <p className="text-xs font-light text-slate-900 leading-relaxed">
                {roleMode === 'owner'
                  ? 'Theo dõi toàn bộ thiết bị đang truy cập cửa hàng và đăng xuất từ xa khi cần.'
                  : 'Danh sách thiết bị đang đăng nhập bằng tài khoản của bạn.'}
              </p>
            </div>
            <div className="lg:col-span-8 min-w-0 space-y-4">

                {visibleSessions.length === 0 ? (
                  <div className="py-6 text-xs font-light text-slate-900">
                    Chưa ghi nhận thiết bị nào đang hoạt động.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                    {visibleSessions.map((sess) => {
                      const isCurrent = Boolean(currentDeviceId && sess.deviceId === currentDeviceId);
                      const isMobile = /iPhone|iPad|Android/i.test(String(sess.deviceLabel || ''));
                      const DeviceIcon = isMobile ? Smartphone : Laptop;
                      let resolvedHost = String(sess.originHost || '').trim();
                      if (!resolvedHost && isCurrent) {
                        try {
                          resolvedHost = String(
                            localStorage.getItem(`fdl_session_host_${sess.id || currentDeviceId}`) || ''
                          ).trim();
                        } catch {}
                        if (!resolvedHost && typeof window !== 'undefined') {
                          resolvedHost = String(window.location.host || '').trim();
                        }
                      }
                      const isLocalOrigin = Boolean(
                        resolvedHost && /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(resolvedHost)
                      );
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
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      isCurrent ? 'bg-[var(--fdl-primary)]' : 'bg-slate-400'
                                    }`}
                                  />
                                  <span className={isCurrent ? 'text-[var(--fdl-primary-text)] font-semibold' : ''}>
                                    {isCurrent ? 'Thiết bị này' : 'Đang hoạt động'}
                                  </span>
                                </span>
                              </div>
                              <div className="text-[11px] font-light text-slate-900">
                                {resolveDevicePlatform(sess)} &bull;{' '}
                                <span className="font-mono font-normal text-slate-900">
                                  {formatUserIdentity(sess.email) || 'Tài khoản'}
                                </span>
                              </div>
                              <div className="text-[11px] font-light text-slate-900 flex items-center gap-1.5 flex-wrap tabular-nums">
                                <span>Hoạt động gần nhất: {formatDateTime24(sess)}</span>
                                {resolvedHost && (
                                  <>
                                    <span aria-hidden="true">&bull;</span>
                                    <span>
                                      Nguồn:{' '}
                                      <span className="font-mono font-normal text-slate-900">
                                        {resolvedHost}
                                      </span>
                                      {isLocalOrigin ? (
                                        <span className="text-amber-700 font-medium"> (Phiên Dev local)</span>
                                      ) : (
                                        <span className="text-slate-600"> (Production)</span>
                                      )}
                                    </span>
                                  </>
                                )}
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
            </div>
          </section>
        </div>
      </div>

      {/* Password & Phone Binding Drawer (SideDrawer with pinned bottom footer) */}
      <SideDrawer
        open={passDrawerOpen}
        onClose={() => !passSaving && setPassDrawerOpen(false)}
        title={isGoogleOnly ? 'Gắn SĐT & Mật khẩu đăng nhập' : 'Đổi mật khẩu'}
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
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white text-xs font-semibold transition"
            >
              {passSaving
                ? 'Đang cập nhật...'
                : isGoogleOnly
                ? 'Lưu SĐT & Mật khẩu'
                : 'Lưu mật khẩu'}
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

        {!hasPasswordProvider && (
          <>
            <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-xs text-slate-900 leading-relaxed">
              Số điện thoại sẽ được kiểm tra trùng toàn hệ thống và gắn vào tài khoản Google{' '}
              <span className="font-mono font-semibold">{realAuthEmail || rawIdentity}</span> để cả 2 cách đăng nhập cùng vào 1 cửa hàng.
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="acc-bind-phone"
                className="block text-xs font-medium text-slate-600"
              >
                Số điện thoại đăng nhập
              </label>
              <input
                id="acc-bind-phone"
                type="tel"
                autoComplete="tel"
                value={bindPhoneInput}
                onChange={(e) => setBindPhoneInput(e.target.value)}
                placeholder="0938 134 576"
                disabled={passSaving}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
          </>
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
                className="w-full h-9 pl-3 pr-10 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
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
              className="w-full h-9 pl-3 pr-10 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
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
              className="w-full h-9 pl-3 pr-10 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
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
