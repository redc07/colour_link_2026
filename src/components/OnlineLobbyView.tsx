import React, { useEffect, useState } from 'react';
import { Eye, Lock, ShieldCheck } from 'lucide-react';
import { DEFAULT_AVATAR_ID } from '../data/avatars';
import { BOARD_PRESETS } from '../data/boards';
import { useI18n } from '../i18n';
import { AvatarId, BoardPreset } from '../types/game';
import { PublicRoomSummary } from '../types/multiplayer';
import { isStaticHostingWithoutMultiplayer } from '../services/multiplayerClient';
import { PixelAvatar } from './PixelAvatar';

interface OnlineLobbyViewProps {
  connected: boolean;
  isRegistered: boolean;
  isUnverified: boolean;
  playerName: string;
  avatarId?: AvatarId;
  onChangeName: (name: string) => void;
  onOpenSettings?: () => void;
  onOpenAuth: () => void;
  publicRooms: PublicRoomSummary[];
  savedBoards: BoardPreset[];
  initialJoinCode?: string;
  preselectedCustomBoardId?: string | null;
  errorMsg: string | null;
  onCreateRoom: (opts: {
    isPublic: boolean;
    scenario: 'FRESH';
    timerEnabled: boolean;
    turnSeconds: number;
    proofSeconds: number;
    startRoundIndex?: number;
    customBoard?: BoardPreset | null;
  }) => void;
  onJoinRoomByCode: (roomCode: string) => void;
  onJoinPublicRoom: (roomId: string) => void;
  onSpectateByCode: (roomCode: string) => void;
  onSpectatePublicRoom: (roomId: string) => void;
  onRefreshLobby: () => void;
  onOpenSandbox?: () => void;
}

export const OnlineLobbyView: React.FC<OnlineLobbyViewProps> = ({
  connected,
  isRegistered,
  isUnverified,
  playerName,
  avatarId = DEFAULT_AVATAR_ID,
  onChangeName,
  onOpenSettings,
  onOpenAuth,
  publicRooms,
  savedBoards,
  initialJoinCode = '',
  preselectedCustomBoardId = null,
  errorMsg,
  onCreateRoom,
  onJoinRoomByCode,
  onJoinPublicRoom,
  onSpectateByCode,
  onSpectatePublicRoom,
  onRefreshLobby,
  onOpenSandbox,
}) => {
  const { tx, getAvatarInfo, getBoardInfo } = useI18n();
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [isPublic, setIsPublic] = useState(isRegistered);
  const [boardSource, setBoardSource] = useState<'STANDARD' | 'PRESET' | 'CUSTOM'>(
    preselectedCustomBoardId ? 'CUSTOM' : 'STANDARD'
  );
  const [selectedPresetIdx, setSelectedPresetIdx] = useState<number>(0);
  const [selectedCustomId, setSelectedCustomId] = useState<string>(
    preselectedCustomBoardId || savedBoards[0]?.id || ''
  );
  const [turnSeconds, setTurnSeconds] = useState<number>(180);
  const [proofSeconds, setProofSeconds] = useState<number>(300);
  const [mobileTab, setMobileTab] = useState<'ROOMS' | 'JOIN' | 'CREATE'>('ROOMS');

  const turnOptions = [
    { label: tx('1分', '1m', '1분'), value: 60 },
    { label: tx('2分', '2m', '2분'), value: 120 },
    { label: tx('3分(默认)', '3m', '3분(기본)'), value: 180 },
    { label: tx('5分', '5m', '5분'), value: 300 },
    { label: tx('10分', '10m', '10분'), value: 600 },
    { label: tx('无限时', 'No Limit', '무제한'), value: 0 },
  ];

  const proofOptions = [
    { label: tx('3分', '3m', '3분'), value: 180 },
    { label: tx('5分(默认)', '5m (Def)', '5분(기본)'), value: 300 },
    { label: tx('8分', '8m', '8분'), value: 480 },
    { label: tx('10分', '10m', '10분'), value: 600 },
  ];

  const formatTimerShort = (sec: number): string =>
    sec % 60 === 0
      ? tx(`${sec / 60}分`, `${sec / 60}m`, `${sec / 60}분`)
      : tx(`${sec}秒`, `${sec}s`, `${sec}초`);

  useEffect(() => {
    if (preselectedCustomBoardId && savedBoards.some((b) => b.id === preselectedCustomBoardId)) {
      setBoardSource('CUSTOM');
      setSelectedCustomId(preselectedCustomBoardId);
    }
  }, [preselectedCustomBoardId, savedBoards]);

  useEffect(() => {
    if (savedBoards.length > 0 && !savedBoards.some((b) => b.id === selectedCustomId)) {
      setSelectedCustomId(savedBoards[0].id);
    }
  }, [savedBoards, selectedCustomId]);

  const selectedCustomBoard =
    boardSource === 'CUSTOM'
      ? savedBoards.find((b) => b.id === selectedCustomId) ?? savedBoards[0] ?? null
      : null;

  const timerEnabled = turnSeconds > 0;
  const publicCreateBlocked = isPublic && !isRegistered;
  const canCreate = connected && (boardSource !== 'CUSTOM' || selectedCustomBoard !== null);

  const handleCreate = () => {
    if (!canCreate) return;
    if (publicCreateBlocked) {
      onOpenAuth();
      return;
    }
    onCreateRoom({
      isPublic,
      scenario: 'FRESH',
      timerEnabled,
      turnSeconds: timerEnabled ? turnSeconds : 180,
      proofSeconds,
      startRoundIndex: boardSource === 'PRESET' ? selectedPresetIdx : 0,
      customBoard: boardSource === 'CUSTOM' ? selectedCustomBoard : null,
    });
  };

  return (
    <div className="max-w-[1580px] w-full mx-auto px-3 sm:px-6 lg:px-8 xl:px-12 py-2 sm:py-3 h-full min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#2A1F1B] pb-2">
        <div className="min-w-0">
          <div className="text-[10px] font-mono-tabular tracking-[0.18em] text-[#C67B5C] uppercase">
            {tx('◇ ONLINE LOBBY · 实时联机大厅', '◇ ONLINE LOBBY · REAL-TIME PVP', '◇ ONLINE LOBBY · 실시간 온라인 로비')}
          </div>
          <h1 className="text-lg sm:text-2xl font-display font-bold text-[#F0EAE1] tracking-tight">
            {tx('实时联机对战大厅', 'Online Multiplayer Lobby', '실시간 온라인 대전 로비')}
          </h1>
          <p className="text-xs text-[#8C7A70] truncate hidden sm:block">
            {tx(
              '邮箱认证后可创建或加入公开排位房 · 支持实时观战与 6 位私人房号邀请 · 辅助线仅本地可见',
              'Verified accounts can host or join Public Ranked Rooms · Live spectating & 6-char private invites · Sketch lines stay private',
              '이메일 인증 시 공개 랭크방 생성·참여 가능 · 실시간 관전 및 6자리 비공개 방 초대 지원 · 보조 스케치선은 나만 보임'
            )}
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono-tabular shrink-0">
          <span
            className={
              connected
                ? 'text-[#82D1A3]'
                : isStaticHostingWithoutMultiplayer()
                  ? 'text-[#A8998F]'
                  : 'text-[#D49B54]'
            }
          >
            {connected
              ? tx('● 已连接', '● Connected', '● 연결됨')
              : isStaticHostingWithoutMultiplayer()
                ? tx('○ 静态单机模式', '○ Offline Build', '○ 오프라인 빌드')
                : tx('○ 正在连接...', '○ Connecting...', '○ 연결 중...')}
          </span>
          <button
            type="button"
            onClick={onRefreshLobby}
            className="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-[3px] bg-[#15100E] border border-[#32241E] hover:border-[#C67B5C] text-[#EFE7DC] transition-colors whitespace-nowrap cursor-pointer text-xs"
          >
            {tx('刷新大厅', 'Refresh', '새로고침')}
          </button>
        </div>
      </div>

      {isStaticHostingWithoutMultiplayer() && !connected && (
        <div className="shrink-0 px-3.5 py-2 rounded-[3px] bg-[#1A1411] border border-[#3D2E25] text-xs text-[#D5C7BC]">
          {tx(
            '当前运行于纯前端静态托管环境（如 itch.io），实时联机需要独立部署 WebSocket 服务端并在构建时配置 ',
            'Running on static hosting (e.g. itch.io). Online multiplayer requires a WebSocket backend configured via ',
            '정적 호스팅(예: itch.io) 환경입니다. 온라인 멀티플레이에는 별도 WebSocket 서버와 빌드 시 '
          )}
          <code className="px-1 py-0.5 rounded bg-[#100C0A] text-[#E8C57B]">VITE_WS_URL</code>
          {tx(
            '。单人故事 AI 对战、本地双人、棋盘工坊与音效 BGM 均可直接离线畅玩。',
            '. Story AI, Local 2P, Sandbox, and BGM/SFX work fully offline.',
            ' 설정이 필요합니다. 스토리 AI, 로컬 2인, 샌드박스, BGM/효과음은 오프라인에서도 바로 즐길 수 있습니다.'
          )}
        </div>
      )}

      {/* Mobile Top Segmented Tab Switcher */}
      <div className="md:hidden shrink-0 grid grid-cols-3 p-1 rounded-[3px] bg-[#100C0A] border border-[#2A1F1B] gap-1">
        <button
          type="button"
          onClick={() => setMobileTab('ROOMS')}
          className={`py-1.5 px-1 rounded-[2px] text-xs font-semibold transition-colors cursor-pointer text-center truncate ${
            mobileTab === 'ROOMS'
              ? 'bg-[#D49B54] text-[#140E0A]'
              : 'text-[#A8998F] hover:text-[#FAF5EE]'
          }`}
        >
          {tx(`公开大厅 (${publicRooms.length})`, `Rooms (${publicRooms.length})`, `공개방 (${publicRooms.length})`)}
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('JOIN')}
          className={`py-1.5 px-1 rounded-[2px] text-xs font-semibold transition-colors cursor-pointer text-center truncate ${
            mobileTab === 'JOIN'
              ? 'bg-[#D49B54] text-[#140E0A]'
              : 'text-[#A8998F] hover:text-[#FAF5EE]'
          }`}
        >
          {tx('房号加入', 'Join Code', '방 코드')}
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('CREATE')}
          className={`py-1.5 px-1 rounded-[2px] text-xs font-semibold transition-colors cursor-pointer text-center truncate ${
            mobileTab === 'CREATE'
              ? 'bg-[#D49B54] text-[#140E0A]'
              : 'text-[#A8998F] hover:text-[#FAF5EE]'
          }`}
        >
          {tx('创建房间', 'Host Room', '방 만들기')}
        </button>
      </div>

      {errorMsg && (
        <div className="shrink-0 px-3.5 py-2 rounded-[3px] bg-[#291310] border border-[#9E3E30] text-xs text-[#F5CFC8]">
          {errorMsg}
        </div>
      )}

      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-stretch">
        {/* Left: Profile + Join by Code + Create Room */}
        <div
          className={`${
            mobileTab !== 'ROOMS' ? 'flex' : 'hidden md:flex'
          } md:col-span-5 flex-col gap-2.5 h-full min-h-0 md:overflow-y-auto pr-0.5`}
        >
          {/* Profile + Join Row */}
          <div
            className={`${
              mobileTab === 'JOIN' ? 'grid' : 'hidden md:grid'
            } grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-2.5 shrink-0`}
          >
            <div className="p-3 rounded-[4px] chamber-panel space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-[11px] font-medium text-[#B8A79B]" htmlFor="mp-nickname">
                  {tx('对战头像与昵称', 'Avatar & Display Name', '대전 아바타 및 닉네임')}
                </label>
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="text-[11px] text-[#D49B54] hover:text-[#ECC083] font-semibold cursor-pointer"
                  >
                    {tx('更换头像 →', 'Change Avatar →', '아바타 변경 →')}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                <PixelAvatar avatarId={avatarId} size="md" />
                <input
                  id="mp-nickname"
                  type="text"
                  maxLength={16}
                  value={playerName}
                  onChange={(e) => onChangeName(e.target.value)}
                  placeholder={tx(
                    `昵称（默认：${getAvatarInfo(avatarId).name}）`,
                    `Nickname (default: ${getAvatarInfo(avatarId).name})`,
                    `닉네임 (기본: ${getAvatarInfo(avatarId).name})`
                  )}
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-[3px] bg-[#0D0A09] border border-[#32241E] focus:border-[#C67B5C] focus:outline-none text-xs sm:text-sm text-[#FAF5EE]"
                />
              </div>
            </div>

            <div className="p-3 rounded-[4px] chamber-panel space-y-2">
              <div className="text-[11px] font-medium text-[#B8A79B]">
                {tx('通过 6 位房间号加入或观战', 'Join or Spectate via 6-Char Room Code', '6자리 방 코드로 참가 또는 관전')}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  maxLength={6}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder={tx('6位房间号', 'ROOM CODE', '6자리 코드')}
                  className="flex-1 min-w-0 min-h-[36px] px-2.5 py-1.5 rounded-[3px] bg-[#0D0A09] border border-[#32241E] focus:border-[#C67B5C] focus:outline-none text-xs sm:text-sm font-mono-tabular tracking-widest text-[#FAF5EE] uppercase"
                />
                <button
                  type="button"
                  disabled={!connected || joinCode.trim().length < 4}
                  onClick={() => onJoinRoomByCode(joinCode.trim())}
                  className="chamber-btn min-h-[36px] px-3 py-1.5 rounded-[3px] bg-[#4E9F9E] hover:bg-[#5FB4B3] border border-[#7BC4C2] disabled:bg-[#16110F] disabled:border-[#261B17] disabled:text-[#66564E] text-[#0B1C1C] text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  {tx('加入', 'Join', '참가')}
                </button>
                <button
                  type="button"
                  disabled={!connected || joinCode.trim().length < 4}
                  onClick={() => onSpectateByCode(joinCode.trim())}
                  className="chamber-btn min-h-[36px] px-2.5 py-1.5 rounded-[3px] bg-[#16110F] hover:bg-[#221712] border border-[#3B2B24] hover:border-[#C67B5C] disabled:opacity-40 text-[#ECC083] text-xs font-semibold whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {tx('观战', 'Watch', '관전')}
                </button>
              </div>
            </div>
          </div>

          {/* Create Room */}
          <div
            className={`${
              mobileTab === 'CREATE' ? 'flex' : 'hidden md:flex'
            } relative p-3 sm:p-3.5 rounded-[4px] chamber-panel gap-2.5 flex-1 min-h-0 flex-col justify-between overflow-hidden`}
          >
            <span className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-[#C67B5C]/80" />
            <span className="pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-[#C67B5C]/80" />

            <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-0.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-display font-bold text-[#F0EAE1]">
                  {tx('创建新房间', 'Create Room', '새 방 만들기')}
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsPublic(true)}
                    className={`py-1 px-2.5 rounded-[3px] border text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 ${
                      isPublic
                        ? 'bg-[#D49B54] border-[#ECC083] text-[#140E0A]'
                        : 'bg-[#100C0A] border-[#2C201B] text-[#A8998F] hover:text-[#F0EAE1]'
                    }`}
                  >
                    {!isRegistered && <Lock className="w-3 h-3" />}
                    <span>{tx('公开排位房', 'Public Ranked', '공개 랭크방')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPublic(false)}
                    className={`py-1 px-2.5 rounded-[3px] border text-[11px] font-semibold cursor-pointer ${
                      !isPublic
                        ? 'bg-[#D49B54] border-[#ECC083] text-[#140E0A]'
                        : 'bg-[#100C0A] border-[#2C201B] text-[#A8998F] hover:text-[#F0EAE1]'
                    }`}
                  >
                    {tx('仅房号邀请', 'Private Code', '비공개 초대')}
                  </button>
                </div>
              </div>

              {publicCreateBlocked && (
                <div className="px-2.5 py-2 rounded-[3px] bg-[#221712] border border-[#D49B54]/50 flex items-center justify-between gap-2 text-[11px] text-[#ECC083]">
                  <span>
                    {isUnverified
                      ? tx('请先完成邮箱验证，方可创建公开房间。', 'Verify your email first to host a public room.', '이메일 인증을 완료해야 공개방을 만들 수 있습니다.')
                      : tx('公开房间仅限注册认证玩家创建，或切换为「仅房号邀请」。', 'Public rooms require a verified account, or switch to Private Code.', '공개방은 인증 계정이 필요합니다. 비공개 초대로 전환할 수도 있습니다.')}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="px-2 py-0.5 rounded-[2px] bg-[#9E3E30] border border-[#C86A59] text-[#FAF5EE] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isUnverified ? tx('去验证', 'Verify', '인증') : tx('去注册', 'Sign Up', '가입')}
                  </button>
                </div>
              )}

              {/* Board / Mode Selector */}
              <div className="space-y-1.5">
                <div className="text-[11px] text-[#8C7A70]">{tx('选择棋盘 / 赛制', 'Board / Format', '보드 / 경기 방식')}</div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setBoardSource('STANDARD')}
                    className={`py-1.5 px-2 rounded-[3px] border text-[11px] font-semibold transition-colors cursor-pointer ${
                      boardSource === 'STANDARD'
                        ? 'bg-[#261B17] border-[#C67B5C] text-[#FAF5EE]'
                        : 'bg-[#100C0A] border-[#2C201B] text-[#8C7A70] hover:text-[#F0EAE1]'
                    }`}
                  >
                    {tx('标准五局 (0:0)', 'Standard Bo5', '표준 5판 (0:0)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBoardSource('PRESET')}
                    className={`py-1.5 px-2 rounded-[3px] border text-[11px] font-semibold transition-colors cursor-pointer ${
                      boardSource === 'PRESET'
                        ? 'bg-[#261B17] border-[#C67B5C] text-[#FAF5EE]'
                        : 'bg-[#100C0A] border-[#2C201B] text-[#8C7A70] hover:text-[#F0EAE1]'
                    }`}
                  >
                    {tx('指定官方盘', 'Pick Round', '공식 보드 지정')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBoardSource('CUSTOM')}
                    className={`py-1.5 px-2 rounded-[3px] border text-[11px] font-semibold transition-colors cursor-pointer ${
                      boardSource === 'CUSTOM'
                        ? 'bg-[#261B17] border-[#C67B5C] text-[#FAF5EE]'
                        : 'bg-[#100C0A] border-[#2C201B] text-[#8C7A70] hover:text-[#F0EAE1]'
                    }`}
                  >
                    {tx(`自制盘 (${savedBoards.length})`, `Custom (${savedBoards.length})`, `커스텀 (${savedBoards.length})`)}
                  </button>
                </div>

                {boardSource === 'STANDARD' && (
                  <div className="px-2.5 py-1.5 rounded-[3px] bg-[#0D0A09] border border-[#261B17] text-[11px] text-[#A8998F] leading-snug">
                    {tx(
                      '从第 1 局（0:0）开始标准五局三胜完整赛程，首局抛硬币决定先后手。',
                      'Full Best-of-5 match starting from Round 1 (0:0) with a Round 1 coin toss.',
                      '1라운드(0:0)부터 시작하는 표준 5판 3선승제 전체 일정, 첫 라운드 동전 던지기.'
                    )}
                  </div>
                )}

                {boardSource === 'PRESET' && (
                  <div className="max-h-28 overflow-y-auto grid grid-cols-1 gap-1 pr-0.5">
                    {BOARD_PRESETS.map((b, idx) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedPresetIdx(idx)}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-[3px] border text-left text-[11px] transition-colors cursor-pointer ${
                          selectedPresetIdx === idx
                            ? 'bg-[#221713] border-[#D49B54] text-[#ECC083] font-semibold'
                            : 'bg-[#100C0A] border-[#261B17] text-[#B8A79B] hover:border-[#5A4236]'
                        }`}
                      >
                        <span className="truncate">{getBoardInfo(b).name}</span>
                        <span className="font-mono-tabular opacity-80 shrink-0 ml-2">
                          {b.rows}×{b.cols}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {boardSource === 'CUSTOM' && (
                  <div>
                    {savedBoards.length === 0 ? (
                      <div className="p-2.5 rounded-[3px] bg-[#0D0A09] border border-[#261B17] text-[11px] text-[#8C7A70] flex items-center justify-between gap-2">
                        <span>{tx('暂无自制保存棋盘', 'No saved custom boards', '저장된 커스텀 보드 없음')}</span>
                        {onOpenSandbox && (
                          <button
                            type="button"
                            onClick={onOpenSandbox}
                            className="px-2.5 py-1 rounded-[3px] bg-[#18120F] border border-[#3B2B24] hover:border-[#C67B5C] text-[#ECC083] text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                          >
                            {tx('去绘制', 'Create', '만들기')}
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="max-h-28 overflow-y-auto space-y-1 pr-0.5">
                        {savedBoards.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setSelectedCustomId(b.id)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[3px] border text-left text-[11px] transition-colors cursor-pointer ${
                              selectedCustomBoard?.id === b.id
                                ? 'bg-[#111E1E] border-[#53B6B2] text-[#9CE0DE] font-semibold'
                                : 'bg-[#100C0A] border-[#261B17] text-[#B8A79B] hover:border-[#5A4236]'
                            }`}
                          >
                            <span className="truncate">{b.name}</span>
                            <span className="font-mono-tabular opacity-80 shrink-0 ml-2">
                              {b.rows}×{b.cols} · {b.initialMarkers.length}
                              {tx('子', ' pcs', '개')}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Countdown Settings */}
              <div className="space-y-2 pt-1.5 border-t border-[#261B17]">
                <div className="space-y-1">
                  <div className="text-[11px] text-[#8C7A70]">
                    {tx('单回合思考 / 选边倒计时', 'Turn / Order Select Timer', '턴 / 선후공 선택 제한 시간')}
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {turnOptions.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setTurnSeconds(opt.value)}
                        className={`py-1 px-1 rounded-[3px] border text-[10px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          turnSeconds === opt.value
                            ? opt.value === 0
                              ? 'bg-[#EFE7DC] border-[#FAF5EE] text-[#140E0A] font-bold'
                              : 'bg-[#4E9F72] border-[#82D1A3] text-[#0B1C14] font-bold'
                            : 'bg-[#100C0A] border-[#2C201B] text-[#B8A79B] hover:border-[#5A4236]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {timerEnabled && (
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#8C7A70]">
                      {tx('“不可能”证明时限', 'Proof Phase Time Limit', '"불가능" 증명 제한 시간')}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {proofOptions.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setProofSeconds(opt.value)}
                          className={`py-1 px-1.5 rounded-[3px] border text-[11px] font-medium transition-colors cursor-pointer ${
                            proofSeconds === opt.value
                              ? 'bg-[#9E3E30] border-[#C86A59] text-[#FAF5EE] font-bold'
                              : 'bg-[#100C0A] border-[#2C201B] text-[#B8A79B] hover:border-[#5A4236]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={!canCreate}
              onClick={handleCreate}
              className="shrink-0 chamber-btn w-full py-2.5 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] disabled:bg-[#16110F] disabled:border-[#261B17] disabled:text-[#66564E] text-[#FAF5EE] text-sm font-bold cursor-pointer"
            >
              {publicCreateBlocked
                ? isUnverified
                  ? tx('完成邮箱验证后创建公开房间', 'Verify Email to Host Public Room', '이메일 인증 후 공개방 생성')
                  : tx('注册登录后创建公开房间', 'Sign In to Host Public Room', '로그인 후 공개방 생성')
                : tx('创建房间并等待对手', 'Create Room & Wait for Opponent', '방 만들기 및 상대 대기')}
            </button>
          </div>
        </div>

        {/* Right: Public Lobby Directory */}
        <div
          className={`${
            mobileTab === 'ROOMS' ? 'flex' : 'hidden md:flex'
          } relative md:col-span-7 p-3 sm:p-4 rounded-[4px] chamber-panel flex-col md:h-full min-h-0 flex-1`}
        >
          <span className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-[#C67B5C]/80" />
          <span className="pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-[#C67B5C]/80" />

          <div className="shrink-0 flex items-center justify-between border-b border-[#2A1F1B] pb-2 sm:pb-2.5 mb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm sm:text-base font-display font-bold text-[#F0EAE1] truncate">
                {tx('公开对战房间列表', 'Public Match Rooms', '공개 대전 방 목록')}
              </h2>
              {isRegistered && (
                <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-[#10241A] border border-[#4E9F72]/50 text-[10px] text-[#82D1A3] font-semibold">
                  <ShieldCheck className="w-3 h-3" />
                  {tx('已认证可参战', 'Verified', '인증 완료')}
                </span>
              )}
            </div>
            <span className="text-xs font-mono-tabular text-[#8C7A70] shrink-0">
              {publicRooms.length} ROOMS
            </span>
          </div>

          {!isRegistered && (
            <div className="shrink-0 mb-2.5 px-3 py-2 rounded-[3px] bg-[#221712] border border-[#D49B54]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-[11px] text-[#E6C79C] leading-snug">
                {isUnverified
                  ? tx(
                      '邮箱验证尚未完成：暂不可参与公开房对局，仍可免费观战或输入 6 位房号进入私人房。',
                      'Email unverified: public ranked seating is locked, but you can still spectate or join private rooms by code.',
                      '이메일 미인증: 공개 랭크방 참가는 제한되지만 관전하거나 6자리 비공개 방에는 입장할 수 있습니다.'
                    )
                  : tx(
                      '参加公开房对局需完成邮箱验证注册（游客可直接点击「观战」或使用 6 位私人房号）。',
                      'Public rooms require a verified account (guests can still spectate or join private rooms by code).',
                      '공개방 참가는 이메일 인증 가입이 필요합니다 (게스트도 관전 및 6자리 비공개 방 참여 가능).'
                    )}
              </div>
              <button
                type="button"
                onClick={onOpenAuth}
                className="chamber-btn px-3 py-1 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isUnverified ? tx('查看验证状态', 'Check Status', '인증 확인') : tx('注册 / 登录', 'Sign In', '로그인 / 가입')}
              </button>
            </div>
          )}

          {publicRooms.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-6 text-center space-y-2.5">
              <div className="text-sm text-[#B8A79B]">{tx('暂无公开房间', 'No active public rooms', '진행 중인 공개방이 없습니다')}</div>
              <div className="text-xs text-[#7D6E65] max-w-md">
                {tx(
                  '当前大厅没有活跃的公开对局室，完成邮箱注册后即可创建公开房间等待挑战者。',
                  'No open public tables right now. Host a room on the left to wait for challengers.',
                  '현재 열린 공개 대전방이 없습니다. 왼쪽에서 새 방을 만들어 도전자를 기다려 보세요.'
                )}
              </div>
              <button
                type="button"
                onClick={() => setMobileTab('CREATE')}
                className="md:hidden chamber-btn px-4 py-1.5 rounded-[3px] bg-[#9E3E30] border border-[#C86A59] text-xs font-bold text-[#FAF5EE] cursor-pointer"
              >
                {tx('前往创建房间', 'Host a Room', '방 만들러 가기')}
              </button>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5">
              {publicRooms.map((room, idx) => {
                const isFull = room.playerCount >= room.maxPlayers;
                const timerTag = room.timerEnabled
                  ? `${formatTimerShort(room.turnSeconds)} / ${tx('证', 'P:', '증:')}${formatTimerShort(room.proofSeconds)}`
                  : tx('无限时', 'No Limit', '무제한');

                return (
                  <div
                    key={room.roomId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-[3px] chamber-subpanel hover:border-[#6A4A3D] transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded-[2px] bg-[#1E1511] border border-[#3B2B24] font-mono-tabular text-[10px] font-bold text-[#C67B5C]">
                          {tx(`公开房 #${idx + 1}`, `PUBLIC #${idx + 1}`, `공개방 #${idx + 1}`)}
                        </span>
                        <span className="text-sm font-semibold text-[#F0EAE1] truncate">
                          {tx(`${room.hostName} 的对局室`, `${room.hostName}'s Table`, `${room.hostName}의 대국실`)}
                        </span>
                        <span className="text-[11px] font-mono-tabular text-[#7BC4C2]">
                          {room.boardName}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8C7A70] font-mono-tabular">
                        <span>R{room.roundNumber}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {room.scores.P1}:{room.scores.P2}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{timerTag}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {room.playerCount}/{room.maxPlayers}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={isFull ? 'text-[#ECC083]' : 'text-[#82D1A3]'}>
                          {isFull ? tx('对战中', 'In Match', '대전 중') : tx('等待加入', 'Open', '대기 중')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-[#A8998F]">
                          <Eye className="w-3 h-3" />
                          {room.spectatorCount} {tx('观战', 'watching', '관전')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={!connected}
                        onClick={() => onSpectatePublicRoom(room.roomId)}
                        className="chamber-btn px-3 py-1.5 rounded-[3px] bg-[#16110F] hover:bg-[#221712] border border-[#3B2B24] hover:border-[#C67B5C] disabled:opacity-40 text-[#ECC083] text-xs font-semibold whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{tx('观战', 'Watch', '관전')}</span>
                      </button>

                      {!isFull && (
                        <button
                          type="button"
                          disabled={!connected}
                          onClick={() => {
                            if (!isRegistered) {
                              onOpenAuth();
                              return;
                            }
                            onJoinPublicRoom(room.roomId);
                          }}
                          className={`chamber-btn px-3.5 py-1.5 rounded-[3px] border text-xs font-bold whitespace-nowrap cursor-pointer ${
                            isRegistered
                              ? 'bg-[#D49B54] hover:bg-[#E1AE6A] border-[#ECC083] text-[#140E0A]'
                              : 'bg-[#261913] hover:bg-[#322119] border-[#8C5B3C] text-[#ECC083]'
                          }`}
                        >
                          {isRegistered ? tx('立即加入', 'Join', '참가하기') : tx('注册参战', 'Sign Up', '가입 후 참가')}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
