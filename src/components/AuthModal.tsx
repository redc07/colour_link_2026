import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { CheckCircle2, ExternalLink, LogOut, Mail, RefreshCw, ShieldCheck, X } from 'lucide-react';
import {
  auth,
  ensureVerifiedUserDocuments,
  FIREBASE_AUTH_PROVIDERS_URL,
  googleProvider,
  LeaderboardEntry,
} from '../firebase/client';
import { getRankInfo, INITIAL_RATING } from '../engine/ranking';
import { useI18n } from '../i18n';
import { AvatarId } from '../types/game';
import { PixelAvatar } from './PixelAvatar';

interface AuthModalProps {
  open: boolean;
  user: User | null;
  myLeaderboard: LeaderboardEntry | null;
  defaultNickname: string;
  avatarId: AvatarId;
  onClose: () => void;
  onVerifiedSuccess: (entry: LeaderboardEntry | null, nickname?: string) => void;
}

type AuthTab = 'LOGIN' | 'REGISTER' | 'RESET';

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  user,
  myLeaderboard,
  defaultNickname,
  avatarId,
  onClose,
  onVerifiedSuccess,
}) => {
  const { tx, getRankTierName } = useI18n();
  const [tab, setTab] = useState<AuthTab>('REGISTER');
  const [nickname, setNickname] = useState(defaultNickname);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showProviderHelp, setShowProviderHelp] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const mapFirebaseAuthError = (err: unknown): { message: string; isEmailDisabled?: boolean } => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    switch (code) {
      case 'auth/email-already-in-use':
        return {
          message: tx(
            '该邮箱已被注册，请直接切换到「登录」选项卡。',
            'This email is already registered. Switch to the Sign In tab.',
            '이미 가입된 이메일입니다. 로그인 탭으로 전환해 주세요.'
          ),
        };
      case 'auth/invalid-email':
        return {
          message: tx(
            '邮箱格式不正确，请检查后重试。',
            'Invalid email address format.',
            '올바른 이메일 형식이 아닙니다.'
          ),
        };
      case 'auth/weak-password':
        return {
          message: tx(
            '密码强度不足，请设置至少 6 位字符的密码。',
            'Password is too weak. Please use at least 6 characters.',
            '비밀번호는 최소 6자 이상이어야 합니다.'
          ),
        };
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return {
          message: tx(
            '邮箱或密码错误，请核对后重新输入。',
            'Incorrect email or password.',
            '이메일 또는 비밀번호가 올바르지 않습니다.'
          ),
        };
      case 'auth/too-many-requests':
        return {
          message: tx(
            '操作过于频繁，请稍后再试或检查邮箱中的上一封验证邮件。',
            'Too many attempts. Please wait a moment or check your previous verification email.',
            '요청이 너무 많습니다. 잠시 후 다시 시도하거나 기존 인증 메일을 확인해 주세요.'
          ),
        };
      case 'auth/popup-closed-by-user':
        return {
          message: tx(
            '已取消 Google 登录弹窗。',
            'Google sign-in popup was closed.',
            'Google 로그인 창이 닫혔습니다.'
          ),
        };
      case 'auth/operation-not-allowed':
        return {
          message: tx(
            '当前 Firebase 项目尚未开启「电子邮件/密码」登录方式。请前往 Firebase 控制台开启后重试，或先使用下方 Google 快捷登录。',
            'Email/Password sign-in is not enabled in Firebase Console yet. Enable it or use Google Sign-In below.',
            'Firebase 콘솔에서 이메일/비밀번호 로그인이 아직 활성화되지 않았습니다. 아래 Google 로그인을 이용해 주세요.'
          ),
          isEmailDisabled: true,
        };
      default:
        return {
          message:
            err instanceof Error
              ? err.message
              : tx('认证请求失败，请稍后重试。', 'Authentication failed. Please try again.', '인증에 실패했습니다. 잠시 후 다시 시도해 주세요.'),
        };
    }
  };

  useEffect(() => {
    if (open) {
      setNickname(defaultNickname);
      setErrorMsg(null);
      setInfoMsg(null);
      setShowProviderHelp(false);
    }
  }, [open, defaultNickname]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  if (!open) return null;

  const isUnverifiedSignedIn = Boolean(user && !user.emailVerified);
  const isVerifiedSignedIn = Boolean(user && user.emailVerified);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setShowProviderHelp(false);

    const cleanName = nickname.trim().slice(0, 16);
    const cleanEmail = email.trim();

    if (!cleanName) {
      setErrorMsg(tx('请输入你的游戏昵称（1–16 字）。', 'Please enter your nickname (1–16 chars).', '닉네임을 입력해 주세요 (1–16자).'));
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg(tx('请输入有效的电子邮箱地址。', 'Please enter a valid email address.', '유효한 이메일 주소를 입력해 주세요.'));
      return;
    }
    if (password.length < 6) {
      setErrorMsg(tx('密码长度至少需要 6 位。', 'Password must be at least 6 characters.', '비밀번호는 최소 6자 이상이어야 합니다.'));
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg(tx('两次输入的密码不一致。', 'Passwords do not match.', '비밀번호가 일치하지 않습니다.'));
      return;
    }

    setBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await updateProfile(cred.user, { displayName: cleanName });
      await sendEmailVerification(cred.user);
      setResendCooldown(60);
      setInfoMsg(
        tx(
          '验证邮件已发送！请前往邮箱点击确认链接，随后回到此页面点击「刷新验证状态」。',
          'Verification email sent! Click the link in your inbox, then press "Refresh Status" below.',
          '인증 메일을 보냈습니다! 이메일의 링크를 클릭한 뒤 아래 "인증 상태 새로고침"을 눌러주세요.'
        )
      );
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setErrorMsg(mapped.message);
      if (mapped.isEmailDisabled) setShowProviderHelp(true);
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setShowProviderHelp(false);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg(tx('请输入邮箱和密码。', 'Please enter your email and password.', '이메일과 비밀번호를 입력해 주세요.'));
      return;
    }

    setBusy(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      await reload(cred.user);
      if (cred.user.emailVerified) {
        await cred.user.getIdToken(true);
        const entry = await ensureVerifiedUserDocuments(
          cred.user,
          cred.user.displayName || defaultNickname,
          avatarId
        );
        onVerifiedSuccess(entry, entry?.nickname || cred.user.displayName || undefined);
        onClose();
      } else {
        setInfoMsg(
          tx(
            '该账号邮箱尚未验证，请先前往邮箱点击验证链接，或点击下方重新发送。',
            'Your email is not verified yet. Check your inbox or resend the verification email below.',
            '이메일 인증이 완료되지 않았습니다. 받은편지함을 확인하거나 아래에서 재전송해 주세요.'
          )
        );
      }
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setErrorMsg(mapped.message);
      if (mapped.isEmailDisabled) setShowProviderHelp(true);
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg(tx('请输入注册时使用的有效邮箱。', 'Please enter your registered email address.', '가입 시 사용한 이메일을 입력해 주세요.'));
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfoMsg(
        tx(
          '密码重置邮件已发送，请检查收件箱及垃圾邮件夹。',
          'Password reset email sent. Please check your inbox and spam folder.',
          '비밀번호 재설정 메일을 보냈습니다. 받은편지함과 스팸함을 확인해 주세요.'
        )
      );
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setErrorMsg(mapped.message);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await cred.user.getIdToken(true);
      const entry = await ensureVerifiedUserDocuments(
        cred.user,
        defaultNickname || cred.user.displayName || tx('挑战者', 'Challenger', '도전자'),
        avatarId
      );
      onVerifiedSuccess(entry, entry?.nickname);
      onClose();
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setErrorMsg(mapped.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser || resendCooldown > 0) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setResendCooldown(60);
      setInfoMsg(
        tx(
          '已重新发送验证邮件，请留意收件箱或垃圾箱。',
          'Verification email resent. Check your inbox or spam folder.',
          '인증 메일을 다시 보냈습니다. 받은편지함 또는 스팸함을 확인해 주세요.'
        )
      );
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setErrorMsg(mapped.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await reload(auth.currentUser);
      if (auth.currentUser.emailVerified) {
        await auth.currentUser.getIdToken(true);
        const entry = await ensureVerifiedUserDocuments(
          auth.currentUser,
          auth.currentUser.displayName || nickname || defaultNickname,
          avatarId
        );
        onVerifiedSuccess(entry, entry?.nickname);
        onClose();
      } else {
        setErrorMsg(
          tx(
            '暂未检测到验证完成，请先在邮箱中打开验证链接后再点此刷新。',
            'Not verified yet. Open the verification link in your inbox first, then refresh.',
            '아직 인증이 감지되지 않았습니다. 이메일 링크를 먼저 열어주세요.'
          )
        );
      }
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setErrorMsg(mapped.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await signOut(auth);
      setErrorMsg(null);
      setInfoMsg(null);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const rankInfo = getRankInfo(myLeaderboard?.rating ?? INITIAL_RATING);
  const rankTierLabel = getRankTierName(rankInfo.tier.id, rankInfo.tier.name);
  const rankFullLabel = rankInfo.division ? `${rankTierLabel} ${rankInfo.division}` : rankTierLabel;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-[4px] chamber-panel p-4 sm:p-5 space-y-4 max-h-[92dvh] overflow-y-auto shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
        <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#C67B5C]" />
        <span className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#C67B5C]" />
        <span className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#C67B5C]" />
        <span className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#C67B5C]" />

        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-[#2A1F1B] pb-3">
          <div>
            <div className="text-[10px] font-mono-tabular tracking-[0.18em] text-[#C67B5C] uppercase">
              {tx('◇ ACCOUNT · 排位账号认证', '◇ ACCOUNT · RANKED AUTH', '◇ ACCOUNT · 랭크 계정 인증')}
            </div>
            <h2 className="text-lg font-display font-bold text-[#F0EAE1] mt-0.5">
              {isVerifiedSignedIn
                ? tx('已认证排位选手', 'Verified Ranked Player', '인증된 랭크 플레이어')
                : isUnverifiedSignedIn
                  ? tx('等待邮箱验证', 'Verify Your Email', '이메일 인증 대기 중')
                  : tab === 'REGISTER'
                    ? tx('邮箱验证注册', 'Sign Up with Email', '이메일 회원가입')
                    : tab === 'LOGIN'
                      ? tx('登录排位账号', 'Sign In to Ranked Account', '랭크 계정 로그인')
                      : tx('重置账号密码', 'Reset Password', '비밀번호 재설정')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx('关闭弹窗', 'Close modal', '닫기')}
            className="p-1.5 rounded-[3px] bg-[#16110F] hover:bg-[#221915] border border-[#32241E] text-[#A8998F] hover:text-[#FAF5EE] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Verified Account Overview */}
        {isVerifiedSignedIn && user && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-[3px] chamber-subpanel flex items-center gap-3">
              <PixelAvatar avatarId={avatarId} size="md" showThinkingBadge={false} />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-[#F0EAE1] truncate">
                    {myLeaderboard?.nickname || defaultNickname}
                  </span>
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[2px] bg-[#10241A] border border-[#4E9F72]/60 text-[10px] text-[#82D1A3] font-mono-tabular shrink-0">
                    <ShieldCheck className="w-3 h-3" />
                    {tx('已验邮箱', 'Verified', '인증됨')}
                  </span>
                </div>
                <div className="text-xs text-[#8C7A70] truncate font-mono-tabular">
                  {user.email}
                </div>
                <div className="flex items-center gap-2 pt-0.5">
                  <span
                    className={`px-2 py-0.5 rounded-[2px] border text-[11px] font-bold ${rankInfo.tier.badgeBgClass} ${rankInfo.tier.badgeBorderClass} ${rankInfo.tier.textClass}`}
                  >
                    {rankFullLabel}
                  </span>
                  <span className="text-xs font-mono-tabular font-bold text-[#ECC083]">
                    {myLeaderboard?.rating ?? INITIAL_RATING} {tx('分', 'pts', '점')}
                  </span>
                  <span className="text-[11px] font-mono-tabular text-[#A8998F]">
                    {myLeaderboard?.wins ?? 0}W {myLeaderboard?.losses ?? 0}L
                  </span>
                </div>
              </div>
            </div>

            <div className="text-xs text-[#B8A79B] leading-relaxed p-3 rounded-[3px] bg-[#100C0A] border border-[#261B17]">
              {tx(
                '完成「实时联机 BO5」对局后，系统将自动按 Elo 规则结算积分、刷新段位并同步至全服排行榜。',
                'After completing Online Bo5 matches, your Elo rating and tier automatically sync to the global leaderboard.',
                '온라인 실시간 Bo5 대전을 마치면 Elo 점수와 티어가 자동으로 글로벌 랭킹에 반영됩니다.'
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="chamber-btn flex-1 py-2 px-3 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold cursor-pointer"
              >
                {tx('返回大厅', 'Back to Lobby', '로비로 돌아가기')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleLogout}
                className="chamber-btn px-3.5 py-2 rounded-[3px] bg-[#16110F] hover:bg-[#221915] border border-[#32241E] text-[#E27B68] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                {tx('退出登录', 'Sign Out', '로그아웃')}
              </button>
            </div>
          </div>
        )}

        {/* Email Verification Pending View */}
        {isUnverifiedSignedIn && user && (
          <div className="space-y-3.5">
            <div className="p-3.5 rounded-[3px] bg-[#211712] border border-[#D49B54]/70 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#ECC083]">
                <Mail className="w-4 h-4 shrink-0" />
                <span>{tx('请查收您的验证邮件', 'Check your verification email', '인증 메일을 확인해 주세요')}</span>
              </div>
              <p className="text-xs text-[#D4C5B9] leading-relaxed">
                {tx(
                  '系统已向 ',
                  'We sent a verification link to ',
                  '인증 링크를 '
                )}
                <span className="font-mono-tabular text-[#FAF5EE] font-semibold">
                  {user.email}
                </span>
                {tx(
                  ' 发送了验证链接。点击邮件中的验证链接后，请返回此处点击下方按钮激活排位资格（起始 1000 分 · 青铜 II）。',
                  '. Open the link in your email, then return here and press the button below to activate ranked play (1000 Elo · Bronze II).',
                  '(으)로 보냈습니다. 메일의 링크를 클릭한 뒤 아래 버튼을 눌러 랭크 자격을 활성화하세요 (시작 1000점 · 브론즈 II).'
                )}
              </p>
            </div>

            {infoMsg && (
              <div className="p-2.5 rounded-[3px] bg-[#10241A] border border-[#4E9F72]/60 text-xs text-[#82D1A3]">
                {infoMsg}
              </div>
            )}
            {errorMsg && (
              <div className="p-2.5 rounded-[3px] bg-[#291310] border border-[#9E3E30] text-xs text-[#F5CFC8]">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleRefreshVerification}
              className="chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {busy
                ? tx('正在检测验证状态...', 'Checking status...', '인증 상태 확인 중...')
                : tx('我已完成验证，刷新状态', "I've Verified — Refresh Status", '인증 완료 · 상태 새로고침')}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy || resendCooldown > 0}
                onClick={handleResendVerification}
                className="chamber-btn flex-1 py-2 px-3 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#32241E] disabled:opacity-50 text-[#EFE7DC] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {resendCooldown > 0
                  ? tx(`重新发送 (${resendCooldown}s)`, `Resend (${resendCooldown}s)`, `재전송 (${resendCooldown}초)`)
                  : tx('重新发送验证邮件', 'Resend Email', '인증 메일 재전송')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleLogout}
                className="chamber-btn px-3 py-2 rounded-[3px] bg-[#100C0A] hover:bg-[#1A1310] border border-[#2C201B] text-[#A8998F] text-xs cursor-pointer"
              >
                {tx('切换账号', 'Switch', '계정 전환')}
              </button>
            </div>
          </div>
        )}

        {/* Guest Register / Login / Reset Forms */}
        {!user && (
          <div className="space-y-3.5">
            {/* Mode Tabs */}
            <div className="grid grid-cols-2 p-1 rounded-[3px] bg-[#100C0A] border border-[#2A1F1B] gap-1">
              <button
                type="button"
                onClick={() => {
                  setTab('REGISTER');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`py-1.5 rounded-[2px] text-xs font-bold transition-colors cursor-pointer ${
                  tab === 'REGISTER'
                    ? 'bg-[#D49B54] text-[#140E0A]'
                    : 'text-[#A8998F] hover:text-[#FAF5EE]'
                }`}
              >
                {tx('邮箱注册', 'Sign Up', '이메일 가입')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('LOGIN');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`py-1.5 rounded-[2px] text-xs font-bold transition-colors cursor-pointer ${
                  tab === 'LOGIN' || tab === 'RESET'
                    ? 'bg-[#D49B54] text-[#140E0A]'
                    : 'text-[#A8998F] hover:text-[#FAF5EE]'
                }`}
              >
                {tx('已有账号登录', 'Sign In', '로그인')}
              </button>
            </div>

            {infoMsg && (
              <div className="p-2.5 rounded-[3px] bg-[#10241A] border border-[#4E9F72]/60 text-xs text-[#82D1A3]">
                {infoMsg}
              </div>
            )}

            {errorMsg && (
              <div className="p-2.5 rounded-[3px] bg-[#291310] border border-[#9E3E30] text-xs text-[#F5CFC8] space-y-2">
                <div>{errorMsg}</div>
                {showProviderHelp && (
                  <a
                    href={FIREBASE_AUTH_PROVIDERS_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#ECC083] underline hover:text-[#FAF5EE]"
                  >
                    <span>
                      {tx(
                        '前往 Firebase 控制台开启「电子邮件/密码」',
                        'Enable Email/Password in Firebase Console',
                        'Firebase 콘솔에서 이메일/비밀번호 활성화'
                      )}
                    </span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}

            {tab === 'REGISTER' && (
              <form onSubmit={handleRegister} className="space-y-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] text-[#B8A79B]" htmlFor="auth-nickname">
                    {tx('排位昵称（排行榜展示）', 'Ranked Nickname (Leaderboard)', '랭크 닉네임 (순위표 표시)')}
                  </label>
                  <input
                    id="auth-nickname"
                    type="text"
                    maxLength={16}
                    required
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder={tx('输入你的选手代号（最多16字）', 'Player handle (max 16 chars)', '플레이어 닉네임 (최대 16자)')}
                    className="w-full px-3 py-2 rounded-[3px] bg-[#0D0A09] border border-[#32241E] focus:border-[#C67B5C] focus:outline-none text-sm text-[#FAF5EE]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] text-[#B8A79B]" htmlFor="auth-reg-email">
                    {tx('电子邮箱（需接收验证链接）', 'Email Address (for verification)', '이메일 주소 (인증 링크 수신)')}
                  </label>
                  <input
                    id="auth-reg-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3 py-2 rounded-[3px] bg-[#0D0A09] border border-[#32241E] focus:border-[#C67B5C] focus:outline-none text-sm text-[#FAF5EE]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="block text-[11px] text-[#B8A79B]" htmlFor="auth-reg-pw">
                      {tx('设置密码（≥6位）', 'Password (≥6 chars)', '비밀번호 (6자 이상)')}
                    </label>
                    <input
                      id="auth-reg-pw"
                      type="password"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={tx('至少 6 位密码', 'At least 6 chars', '최소 6자')}
                      className="w-full px-3 py-2 rounded-[3px] bg-[#0D0A09] border border-[#32241E] focus:border-[#C67B5C] focus:outline-none text-sm text-[#FAF5EE]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] text-[#B8A79B]" htmlFor="auth-reg-pw2">
                      {tx('确认密码', 'Confirm Password', '비밀번호 확인')}
                    </label>
                    <input
                      id="auth-reg-pw2"
                      type="password"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={tx('再次输入密码', 'Re-enter password', '비밀번호 재입력')}
                      className="w-full px-3 py-2 rounded-[3px] bg-[#0D0A09] border border-[#32241E] focus:border-[#C67B5C] focus:outline-none text-sm text-[#FAF5EE]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] disabled:opacity-50 text-[#FAF5EE] text-sm font-bold cursor-pointer mt-1"
                >
                  {busy
                    ? tx('正在注册并发送验证邮件...', 'Sending verification...', '가입 및 메일 전송 중...')
                    : tx('注册并发送验证邮件', 'Sign Up & Verify Email', '가입 및 인증 메일 받기')}
                </button>
              </form>
            )}

            {tab === 'LOGIN' && (
              <form onSubmit={handleLogin} className="space-y-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] text-[#B8A79B]" htmlFor="auth-login-email">
                    {tx('电子邮箱', 'Email', '이메일')}
                  </label>
                  <input
                    id="auth-login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3 py-2 rounded-[3px] bg-[#0D0A09] border border-[#32241E] focus:border-[#C67B5C] focus:outline-none text-sm text-[#FAF5EE]"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] text-[#B8A79B]" htmlFor="auth-login-pw">
                      {tx('密码', 'Password', '비밀번호')}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setTab('RESET');
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="text-[11px] text-[#D49B54] hover:text-[#ECC083] cursor-pointer"
                    >
                      {tx('忘记密码？', 'Forgot password?', '비밀번호 찾기')}
                    </button>
                  </div>
                  <input
                    id="auth-login-pw"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={tx('输入登录密码', 'Enter password', '비밀번호 입력')}
                    className="w-full px-3 py-2 rounded-[3px] bg-[#0D0A09] border border-[#32241E] focus:border-[#C67B5C] focus:outline-none text-sm text-[#FAF5EE]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] disabled:opacity-50 text-[#FAF5EE] text-sm font-bold cursor-pointer mt-1"
                >
                  {busy ? tx('正在登录...', 'Signing in...', '로그인 중...') : tx('邮箱登录', 'Sign In', '이메일 로그인')}
                </button>
              </form>
            )}

            {tab === 'RESET' && (
              <form onSubmit={handleResetPassword} className="space-y-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] text-[#B8A79B]" htmlFor="auth-reset-email">
                    {tx('输入已注册的电子邮箱', 'Enter your registered email', '가입한 이메일 주소 입력')}
                  </label>
                  <input
                    id="auth-reset-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3 py-2 rounded-[3px] bg-[#0D0A09] border border-[#32241E] focus:border-[#C67B5C] focus:outline-none text-sm text-[#FAF5EE]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="chamber-btn flex-1 py-2 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold cursor-pointer"
                  >
                    {busy ? tx('发送中...', 'Sending...', '전송 중...') : tx('发送密码重置邮件', 'Send Reset Email', '재설정 메일 보내기')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('LOGIN')}
                    className="px-3 py-2 rounded-[3px] bg-[#16110F] border border-[#32241E] text-xs text-[#A8998F] cursor-pointer"
                  >
                    {tx('返回登录', 'Back', '뒤로')}
                  </button>
                </div>
              </form>
            )}

            {/* Divider + Google 1-Click Verified Login */}
            <div className="flex items-center gap-2 text-[10px] font-mono-tabular text-[#7D6E65] pt-1">
              <span className="flex-1 h-px bg-[#2A1F1B]" />
              <span>OR QUICK SIGN-IN</span>
              <span className="flex-1 h-px bg-[#2A1F1B]" />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleLogin}
              className="chamber-btn w-full py-2 px-4 rounded-[3px] bg-[#16110F] hover:bg-[#1F1714] border border-[#3B2B24] hover:border-[#C67B5C] text-[#EFE7DC] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                />
              </svg>
              <span>{tx('使用 Google 账号一键认证登录', 'Continue with Google', 'Google 계정으로 간편 로그인')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
