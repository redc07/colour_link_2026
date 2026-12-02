import React, { useEffect, useState } from 'react';
import { Globe, Volume2, VolumeX, Music } from 'lucide-react';
import { DEVILS_PLAN_3_AVATARS } from '../data/avatars';
import { preloadAllAvatars, preloadAvatarPair } from '../engine/avatarPreload';
import { BGMTrackId } from '../engine/bgm';
import { sound } from '../engine/sound';
import { LANGUAGE_OPTIONS, useI18n } from '../i18n';
import { AvatarId } from '../types/game';
import { PixelAvatar } from './PixelAvatar';

interface SettingsViewProps {
  nickname: string;
  avatarId: AvatarId;
  bgmEnabled: boolean;
  bgmVolume: number;
  sfxEnabled: boolean;
  sfxVolume: number;
  fxEnabled: boolean;
  activeBgmTrack: BGMTrackId;
  onSaveProfile: (nickname: string, avatarId: AvatarId) => void;
  onChangeBgmEnabled: (enabled: boolean) => void;
  onChangeBgmVolume: (vol: number) => void;
  onChangeSfxEnabled: (enabled: boolean) => void;
  onChangeSfxVolume: (vol: number) => void;
  onToggleFX: () => void;
  onBack: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  nickname,
  avatarId,
  bgmEnabled,
  bgmVolume,
  sfxEnabled,
  sfxVolume,
  fxEnabled,
  activeBgmTrack,
  onSaveProfile,
  onChangeBgmEnabled,
  onChangeBgmVolume,
  onChangeSfxEnabled,
  onChangeSfxVolume,
  onToggleFX,
  onBack,
}) => {
  const { lang, setLang, tx, getAvatarInfo } = useI18n();
  const [draftName, setDraftName] = useState(nickname);
  const [draftAvatar, setDraftAvatar] = useState<AvatarId>(avatarId);
  const [previewThinking, setPreviewThinking] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [mobileTab, setMobileTab] = useState<'PROFILE' | 'AUDIO'>('PROFILE');

  const selectedInfo = getAvatarInfo(draftAvatar);

  const trackLabels: Record<BGMTrackId, string> = {
    LOBBY: tx('大厅主旋律 (01-lobby-loop)', 'Lobby Theme (01-lobby-loop)', '로비 메인 테마 (01-lobby-loop)'),
    YOUR_TURN: tx('你的回合 / P1 (02-your-move-loop)', 'Your Turn / P1 (02-your-move-loop)', '내 차례 / P1 (02-your-move-loop)'),
    OPPONENT_TURN: tx('对手回合 / P2 (03-opponent-turn-loop)', 'Opponent Turn / P2 (03-opponent-turn-loop)', '상대 차례 / P2 (03-opponent-turn-loop)'),
  };

  useEffect(() => {
    preloadAllAvatars(draftAvatar);
  }, [draftAvatar]);

  const handleApplyProfile = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = draftName.trim() || selectedInfo.name;
    setDraftName(clean);
    onSaveProfile(clean, draftAvatar);
    sound.pairLinked();
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  return (
    <div className="max-w-[1580px] w-full mx-auto px-3 sm:px-6 lg:px-8 xl:px-12 py-2.5 sm:py-3 h-full min-h-0 flex flex-col gap-2.5 sm:gap-3 overflow-hidden">
      <div className="shrink-0 flex items-center justify-between gap-2 border-b border-[#2A1F1B] pb-2 sm:pb-2.5">
        <div className="min-w-0">
          <div className="text-[10px] font-mono-tabular tracking-[0.18em] text-[#C67B5C] uppercase">
            ◇ SETTINGS · PROFILE, LANGUAGE &amp; AUDIO
          </div>
          <h1 className="text-lg sm:text-2xl font-display font-bold text-[#F0EAE1] tracking-tight truncate">
            {tx('系统设置与个人档案', 'Settings & Player Profile', '시스템 설정 및 프로필')}
          </h1>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="chamber-btn px-3.5 sm:px-4 py-1.5 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#3B2B24] text-xs sm:text-sm font-bold text-[#EFE7DC] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {tx('返回', 'Back', '뒤로')}
        </button>
      </div>

      {/* Mobile 2-Tab Switcher for Zero-Scroll Settings */}
      <div className="md:hidden shrink-0 grid grid-cols-2 gap-1 p-1 rounded-[3px] bg-[#100C0A] border border-[#2A1F1B]">
        <button
          type="button"
          onClick={() => setMobileTab('PROFILE')}
          className={`py-1.5 rounded-[2px] text-xs font-bold transition-colors cursor-pointer ${
            mobileTab === 'PROFILE'
              ? 'bg-[#D49B54] text-[#140E0A]'
              : 'text-[#A8998F] hover:text-[#FAF5EE]'
          }`}
        >
          {tx('个人档案与头像', 'Profile & Avatar', '프로필 · 아바타')}
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('AUDIO')}
          className={`py-1.5 rounded-[2px] text-xs font-bold transition-colors cursor-pointer ${
            mobileTab === 'AUDIO'
              ? 'bg-[#D49B54] text-[#140E0A]'
              : 'text-[#A8998F] hover:text-[#FAF5EE]'
          }`}
        >
          {tx('语言与音频', 'Language & Audio', '언어 · 오디오')}
        </button>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-stretch overflow-hidden">
        {/* Language, Audio & Visual Controls */}
        <div
          className={`${
            mobileTab === 'AUDIO' ? 'flex' : 'hidden md:flex'
          } md:col-span-5 flex-col gap-2.5 sm:gap-3 justify-between h-full min-h-0 overflow-y-auto md:overflow-visible`}
        >
          {/* Language Switcher */}
          <div className="relative p-3.5 rounded-[4px] chamber-panel space-y-2.5 shrink-0">
            <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t border-l border-[#C67B5C]/70" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#D49B54]" />
                <h2 className="text-sm sm:text-base font-display font-bold text-[#F0EAE1]">
                  {tx('界面语言', 'Interface Language', '언어 설정')}
                </h2>
              </div>
              <span className="text-[10px] font-mono-tabular text-[#8C7A70] uppercase">
                中文 / EN / 한국어
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => {
                      setLang(opt.code);
                      sound.step();
                    }}
                    className={`chamber-btn py-2 px-2 rounded-[3px] border text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#D49B54] border-[#ECC083] text-[#140E0A]'
                        : 'bg-[#100C0A] border-[#2C201B] text-[#B8A79B] hover:border-[#6A4A3D] hover:text-[#FAF5EE]'
                    }`}
                  >
                    {opt.fullLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* BGM */}
          <div className="relative p-3.5 sm:p-4 rounded-[4px] chamber-panel space-y-2.5 flex-1 flex flex-col justify-center">
            <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t border-l border-[#C67B5C]/70" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Music className="w-4 h-4 text-[#D49B54]" />
                <h2 className="text-sm sm:text-base font-display font-bold text-[#F0EAE1]">
                  {tx('背景音乐 (BGM)', 'Background Music (BGM)', '배경음악 (BGM)')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onChangeBgmEnabled(!bgmEnabled)}
                className={`chamber-btn px-3 py-1 rounded-[3px] border text-xs font-bold cursor-pointer ${
                  bgmEnabled
                    ? 'bg-[#4E9F72] border-[#82D1A3] text-[#0B1C14]'
                    : 'bg-[#100C0A] border-[#2C201B] text-[#8C7A70]'
                }`}
              >
                {bgmEnabled ? tx('开启', 'ON', '켜짐') : tx('关闭', 'OFF', '꺼짐')}
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#B8A79B]">
                <span>{tx('音乐音量', 'Music Volume', '음악 볼륨')}</span>
                <span className="font-mono-tabular text-[#ECC083]">
                  {Math.round(bgmVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(bgmVolume * 100)}
                onChange={(e) => onChangeBgmVolume(Number(e.target.value) / 100)}
                className="w-full accent-[#D49B54] cursor-pointer"
              />
            </div>

            <div className="p-2.5 rounded-[3px] chamber-subpanel text-[11px] text-[#B8A79B] space-y-0.5">
              <div className="text-[#8C7A70]">
                {tx(
                  '当前场景曲目（切换自动 300ms 交叉淡化）：',
                  'Now playing (300ms seamless crossfade):',
                  '현재 재생 트랙 (300ms 자동 크로스페이드):'
                )}
              </div>
              <div className="font-mono-tabular text-[#ECC083] truncate">
                {bgmEnabled ? trackLabels[activeBgmTrack] : tx('已静音', 'Muted', '음소거')}
              </div>
            </div>
          </div>

          {/* SFX */}
          <div className="relative p-3.5 sm:p-4 rounded-[4px] chamber-panel space-y-2.5 flex-1 flex flex-col justify-center">
            <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t border-l border-[#C67B5C]/70" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {sfxEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#53B6B2]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-[#8C7A70]" />
                )}
                <h2 className="text-sm sm:text-base font-display font-bold text-[#F0EAE1]">
                  {tx('游戏音效 (SFX)', 'Sound Effects (SFX)', '효과음 (SFX)')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onChangeSfxEnabled(!sfxEnabled)}
                className={`chamber-btn px-3 py-1 rounded-[3px] border text-xs font-bold cursor-pointer ${
                  sfxEnabled
                    ? 'bg-[#4E9F9E] border-[#7BC4C2] text-[#0B1C1C]'
                    : 'bg-[#100C0A] border-[#2C201B] text-[#8C7A70]'
                }`}
              >
                {sfxEnabled ? tx('开启', 'ON', '켜짐') : tx('关闭', 'OFF', '꺼짐')}
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#B8A79B]">
                <span>{tx('音效音量', 'SFX Volume', '효과음 볼륨')}</span>
                <span className="font-mono-tabular text-[#7BC4C2]">
                  {Math.round(sfxVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(sfxVolume * 100)}
                onChange={(e) => onChangeSfxVolume(Number(e.target.value) / 100)}
                className="w-full accent-[#53B6B2] cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => sound.pairLinked()}
                className="chamber-btn flex-1 py-1.5 px-3 rounded-[3px] bg-[#16110F] hover:bg-[#1E1613] border border-[#32241E] text-xs font-semibold text-[#EFE7DC] cursor-pointer"
              >
                {tx('试听连通音效', 'Test Link SFX', '연결음 테스트')}
              </button>
              <button
                type="button"
                onClick={onToggleFX}
                className={`chamber-btn py-1.5 px-3 rounded-[3px] border text-xs font-semibold cursor-pointer ${
                  fxEnabled
                    ? 'bg-[#221713] border-[#C67B5C] text-[#ECC083]'
                    : 'bg-[#100C0A] border-[#2C201B] text-[#8C7A70]'
                }`}
              >
                {fxEnabled
                  ? tx('氛围光效：开', 'Visual FX: ON', '시각 효과: ON')
                  : tx('氛围光效：关', 'Visual FX: OFF', '시각 효과: OFF')}
              </button>
            </div>
          </div>
        </div>

        {/* Profile: Nickname & Pixel Avatar Picker */}
        <form
          onSubmit={handleApplyProfile}
          className={`${
            mobileTab === 'PROFILE' ? 'flex' : 'hidden md:flex'
          } relative md:col-span-7 p-3 sm:p-4 rounded-[4px] chamber-panel flex-col justify-between gap-2.5 h-full min-h-0 overflow-hidden`}
        >
          <span className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-[#C67B5C]/80" />
          <span className="pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-[#C67B5C]/80" />

          <div className="shrink-0 flex items-center justify-between border-b border-[#2A1F1B] pb-2">
            <h2 className="text-sm sm:text-base font-display font-bold text-[#F0EAE1]">
              {tx(
                '昵称与像素头像（《魔鬼的计谋3》全员 · 128×128）',
                'Nickname & Pixel Avatar (16 Contestants)',
                '닉네임 & 픽셀 아바타 (16명 전원)'
              )}
            </h2>
            {savedToast && (
              <span className="text-xs font-mono-tabular text-[#82D1A3]">
                {tx('已保存 ✓', 'Saved ✓', '저장됨 ✓')}
              </span>
            )}
          </div>

          {/* Dual-State Preview & Nickname Input */}
          <div className="shrink-0 p-3 rounded-[3px] chamber-subpanel flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-2.5 shrink-0">
              <PixelAvatar avatarId={draftAvatar} thinking={false} size="lg" />
              <PixelAvatar avatarId={draftAvatar} thinking={true} size="lg" />
            </div>

            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 truncate">
                  <span className="text-sm font-bold text-[#F0EAE1]">{selectedInfo.name}</span>
                  <span className="ml-2 text-xs text-[#D49B54]">{selectedInfo.title}</span>
                  <span className="ml-2 text-[11px] text-[#9B8B80] hidden sm:inline">
                    · {selectedInfo.traitLabel}
                  </span>
                </div>
                <span className="text-[10px] font-mono-tabular text-[#8C7A70] shrink-0">
                  {tx('左:默认 / 右:思考中', 'L:Default / R:Thinking', '좌:기본 / 우:고민 중')}
                </span>
              </div>
              <div className="text-[11px] text-[#9B8B80] truncate sm:hidden">
                {selectedInfo.traitLabel}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={16}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder={tx(
                    `输入昵称（默认：${selectedInfo.name}）`,
                    `Nickname (default: ${selectedInfo.name})`,
                    `닉네임 입력 (기본: ${selectedInfo.name})`
                  )}
                  className="flex-1 min-w-0 min-h-[36px] px-3 py-1 rounded-[3px] bg-[#0D0A09] border border-[#32241E] focus:border-[#C67B5C] focus:outline-none text-xs sm:text-sm text-[#FAF5EE]"
                />
                <button
                  type="submit"
                  className="chamber-btn min-h-[36px] px-4 py-1 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  {tx('保存档案', 'Save Profile', '프로필 저장')}
                </button>
              </div>
            </div>
          </div>

          <div className="shrink-0 flex items-center justify-between text-xs text-[#8C7A70]">
            <span>{tx('点击选择参赛选手头像：', 'Select a contestant avatar:', '참가자 아바타 선택:')}</span>
            <button
              type="button"
              onClick={() => setPreviewThinking((v) => !v)}
              className="px-2.5 py-1 rounded-[3px] bg-[#16110F] border border-[#32241E] hover:border-[#C67B5C] text-[11px] text-[#EFE7DC] cursor-pointer"
            >
              {previewThinking
                ? tx('列表显示：思考状态', 'Grid: Thinking Pose', '목록: 고민 포즈')
                : tx('列表显示：默认状态', 'Grid: Default Pose', '목록: 기본 포즈')}
            </button>
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-4 sm:grid-cols-4 xl:grid-cols-8 gap-2 content-start overflow-y-auto pr-0.5">
            {DEVILS_PLAN_3_AVATARS.map((av) => {
              const selected = av.id === draftAvatar;
              const info = getAvatarInfo(av.id);
              return (
                <button
                  key={av.id}
                  type="button"
                  onMouseEnter={() => preloadAvatarPair(av.id)}
                  onFocus={() => preloadAvatarPair(av.id)}
                  onClick={() => {
                    setDraftAvatar(av.id);
                    onSaveProfile(draftName.trim() || info.name, av.id);
                    sound.step();
                  }}
                  className={`flex flex-col items-center gap-1 p-1.5 rounded-[3px] border transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#221713] border-[#D49B54] shadow-[0_0_12px_rgba(212,155,84,0.22)]'
                      : 'bg-[#100C0A] border-[#2C201B] hover:border-[#6A4A3D]'
                  }`}
                >
                  <PixelAvatar
                    avatarId={av.id}
                    thinking={previewThinking}
                    size="md"
                    showThinkingBadge={false}
                  />
                  <span
                    className={`text-[10px] sm:text-[11px] truncate max-w-full leading-tight ${
                      selected ? 'text-[#ECC083] font-bold' : 'text-[#A8998F]'
                    }`}
                  >
                    {info.name}
                  </span>
                </button>
              );
            })}
          </div>
        </form>
      </div>
    </div>
  );
};
