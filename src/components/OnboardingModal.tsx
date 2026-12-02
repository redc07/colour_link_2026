import React, { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import { motion } from 'motion/react';
import { DEFAULT_AVATAR_ID, DEVILS_PLAN_3_AVATARS } from '../data/avatars';
import { preloadAllAvatars, preloadAvatarPair } from '../engine/avatarPreload';
import { LANGUAGE_OPTIONS, Language, useI18n } from '../i18n';
import { AvatarId } from '../types/game';
import { PixelAvatar } from './PixelAvatar';

interface OnboardingModalProps {
  initialNickname: string;
  initialAvatarId: AvatarId;
  onComplete: (nickname: string, avatarId: AvatarId, language: Language) => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  initialNickname,
  initialAvatarId,
  onComplete,
}) => {
  const { lang, setLang, tx, getAvatarInfo } = useI18n();
  const [nickname, setNickname] = useState(initialNickname);
  const [avatarId, setAvatarId] = useState<AvatarId>(initialAvatarId || DEFAULT_AVATAR_ID);
  const [previewThinking, setPreviewThinking] = useState(false);

  const selectedInfo = getAvatarInfo(avatarId);
  const cleanName = nickname.trim();

  useEffect(() => {
    preloadAllAvatars(avatarId);
  }, [avatarId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onComplete(cleanName || selectedInfo.name, avatarId, lang);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 backdrop-blur-sm p-3 sm:p-4">
      <motion.form
        onSubmit={handleSubmit}
        initial={{ scale: 0.94, y: 14, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-[4px] chamber-panel p-4 sm:p-6 space-y-4 sm:space-y-5"
      >
        <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#C67B5C]" />
        <span className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#C67B5C]" />

        {/* First-Visit Language Selector Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 sm:p-3 rounded-[3px] bg-[#120D0B] border border-[#3B2B24]">
          <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#D49B54]">
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>语言 / LANGUAGE / 언어</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 sm:w-auto">
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = lang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLang(opt.code)}
                  className={`px-3 py-1.5 rounded-[3px] border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#D49B54] border-[#ECC083] text-[#140E0A] shadow-[0_0_12px_rgba(212,155,84,0.28)]'
                      : 'bg-[#18120F] border-[#32241E] text-[#B8A79B] hover:border-[#6A4A3D] hover:text-[#FAF5EE]'
                  }`}
                >
                  {opt.fullLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#2A1F1B] pb-3.5">
          <div className="space-y-1">
            <div className="text-[11px] font-mono-tabular tracking-[0.18em] text-[#C67B5C] uppercase">
              ◇ PLAYER REGISTRATION · S3 CAST
            </div>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-[#F0EAE1] tracking-wide">
              {tx(
                '欢迎进入《颜色连线》策略对局室',
                'Welcome to the Color Link Strategy Chamber',
                '《컬러 링크》 전략 대국실에 오신 것을 환영합니다'
              )}
            </h2>
            <p className="text-xs text-[#9B8B80]">
              {tx(
                '设置你的对战昵称，并从《魔鬼的计谋3》16 位参赛选手中选择专属 128×128 像素头像（含默认与思考双态立绘）。',
                'Set your display name and pick one of 16 pixel-art contestant avatars (with default and thinking poses).',
                '플레이어 닉네임을 설정하고 16명의 픽셀 아바타(기본/고민 2종 포즈) 중 원하는 캐릭터를 선택하세요.'
              )}
            </p>
          </div>
        </div>

        {/* Selected Preview + Nickname */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center p-3.5 sm:p-4 rounded-[3px] chamber-subpanel">
          <div className="sm:col-span-5 flex items-center gap-3.5">
            <PixelAvatar avatarId={avatarId} thinking={previewThinking} size="xl" />
            <div className="min-w-0 space-y-1.5">
              <div className="text-sm sm:text-base font-bold text-[#F0EAE1] truncate">
                {selectedInfo.name}
              </div>
              <div className="text-[11px] text-[#D49B54] truncate">{selectedInfo.title}</div>
              <div className="text-[10px] text-[#9B8B80] truncate">{selectedInfo.traitLabel}</div>
              <button
                type="button"
                onClick={() => setPreviewThinking((v) => !v)}
                className="px-2.5 py-1 rounded-[3px] bg-[#18120F] border border-[#3B2B24] hover:border-[#C67B5C] text-[11px] font-medium text-[#EFE7DC] cursor-pointer"
              >
                {previewThinking
                  ? tx('预览：思考中', 'Pose: Thinking', '미리보기: 고민 중')
                  : tx('预览：默认', 'Pose: Default', '미리보기: 기본')}
              </button>
            </div>
          </div>

          <div className="sm:col-span-7 space-y-2">
            <label htmlFor="onboard-nickname" className="block text-xs font-medium text-[#B8A79B]">
              {tx(
                '你的玩家昵称（留空将使用所选选手名称）',
                'Player Nickname (leave blank to use avatar name)',
                '플레이어 닉네임 (비워 두면 선택한 캐릭터 이름 사용)'
              )}
            </label>
            <input
              id="onboard-nickname"
              type="text"
              maxLength={16}
              autoFocus
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder={tx(
                `输入昵称（如：${selectedInfo.name}）`,
                `Enter nickname (e.g. ${selectedInfo.name})`,
                `닉네임 입력 (예: ${selectedInfo.name})`
              )}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[3px] bg-[#0D0A09] border border-[#32241E] focus:border-[#C67B5C] focus:outline-none text-sm text-[#FAF5EE]"
            />
          </div>
        </div>

        {/* 16 Contestants Grid */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[#8C7A70] gap-2">
            <span>
              {tx(
                '选择像素头像（魔鬼的计谋3 全员 16 位）',
                'Choose Pixel Avatar (16 Contestants)',
                '픽셀 아바타 선택 (16명 전원)'
              )}
            </span>
            <span className="font-mono-tabular text-[10px] text-[#D49B54] shrink-0">
              {tx(
                '轮到你落子时自动切换为“思考中”',
                'Auto-switches to Thinking pose on your turn',
                '내 차례가 되면 자동으로 고민 포즈 전환'
              )}
            </span>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-4 md:grid-cols-8 gap-2">
            {DEVILS_PLAN_3_AVATARS.map((av) => {
              const selected = av.id === avatarId;
              const info = getAvatarInfo(av.id);
              return (
                <button
                  key={av.id}
                  type="button"
                  onMouseEnter={() => preloadAvatarPair(av.id)}
                  onFocus={() => preloadAvatarPair(av.id)}
                  onClick={() => setAvatarId(av.id)}
                  className={`flex flex-col items-center gap-1 p-1.5 rounded-[3px] border transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#221713] border-[#D49B54] shadow-[0_0_12px_rgba(212,155,84,0.22)]'
                      : 'bg-[#100C0A] border-[#2C201B] hover:border-[#6A4A3D]'
                  }`}
                >
                  <PixelAvatar
                    avatarId={av.id}
                    thinking={selected && previewThinking}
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
        </div>

        <button
          type="submit"
          className="chamber-btn w-full min-h-[46px] py-3 px-4 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] font-bold text-sm sm:text-base cursor-pointer"
        >
          {tx('确认档案并进入游戏', 'Confirm & Enter Game', '프로필 확인 및 게임 시작')}
        </button>
      </motion.form>
    </div>
  );
};
