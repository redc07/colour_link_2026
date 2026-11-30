import React, { useState } from 'react';
import { PublicRoomSummary } from '../types/multiplayer';

interface OnlineLobbyViewProps {
  connected: boolean;
  playerName: string;
  onChangeName: (name: string) => void;
  publicRooms: PublicRoomSummary[];
  initialJoinCode?: string;
  errorMsg: string | null;
  onCreateRoom: (opts: {
    isPublic: boolean;
    scenario: 'FRESH' | 'FINALS_1_0';
    timerEnabled: boolean;
  }) => void;
  onJoinRoom: (roomCode: string) => void;
  onRefreshLobby: () => void;
}

export const OnlineLobbyView: React.FC<OnlineLobbyViewProps> = ({
  connected,
  playerName,
  onChangeName,
  publicRooms,
  initialJoinCode = '',
  errorMsg,
  onCreateRoom,
  onJoinRoom,
  onRefreshLobby,
}) => {
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [isPublic, setIsPublic] = useState(true);
  const [scenario, setScenario] = useState<'FRESH' | 'FINALS_1_0'>('FRESH');
  const [timerEnabled, setTimerEnabled] = useState(true);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-white tracking-tight">
            实时联机对战大厅
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            公开大厅与 6 位房间号双模式 · 个人辅助草稿线仅本地可见 · 服务端权威计时与断线重连
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono-tabular">
          <span className={connected ? 'text-emerald-400' : 'text-amber-400'}>
            {connected ? '服务器已连接' : '正在连接服务器...'}
          </span>
          <button
            type="button"
            onClick={onRefreshLobby}
            className="px-3 py-1.5 rounded-lg bg-[#0E182B] border border-slate-700 hover:border-slate-500 text-slate-200 transition-colors whitespace-nowrap"
          >
            刷新大厅
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-700/70 text-xs sm:text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Nickname + Create Room + Join by Code */}
        <div className="lg:col-span-5 space-y-5">
          {/* Player Profile */}
          <div className="p-5 rounded-xl balatro-panel space-y-3">
            <label className="block text-xs font-medium text-slate-300" htmlFor="mp-nickname">
              你的对战昵称
            </label>
            <input
              id="mp-nickname"
              type="text"
              maxLength={16}
              value={playerName}
              onChange={(e) => onChangeName(e.target.value)}
              placeholder="输入昵称（如：张东民）"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#090E17] border-2 border-[#2B384E] focus:border-amber-400 focus:outline-none text-sm text-white"
            />
          </div>

          {/* Join by 6-digit code */}
          <div className="p-5 rounded-xl balatro-panel space-y-3">
            <h2 className="text-base font-display font-bold text-white">通过房间号加入</h2>
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="6位房间号"
                className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#090E17] border-2 border-[#2B384E] focus:border-amber-400 focus:outline-none text-sm font-pixel tracking-widest text-white uppercase"
              />
              <button
                type="button"
                disabled={!connected || joinCode.trim().length < 4}
                onClick={() => onJoinRoom(joinCode.trim())}
                className="balatro-btn px-4 py-2.5 rounded-lg bg-[#009DFF] hover:bg-[#24adff] border-2 border-[#7cd0ff] border-b-[#075985] disabled:bg-slate-800 disabled:border-slate-700 disabled:text-slate-500 text-slate-950 text-xs sm:text-sm font-bold whitespace-nowrap"
              >
                加入房间
              </button>
            </div>
          </div>

          {/* Create Room */}
          <div className="p-5 rounded-xl balatro-panel space-y-4">
            <h2 className="text-base font-display font-bold text-white">创建新房间</h2>

            <div className="space-y-2">
              <div className="text-xs text-slate-400">房间可见性</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsPublic(true)}
                  className={`balatro-btn py-2 px-3 rounded-lg border-2 text-xs font-semibold ${
                    isPublic
                      ? 'bg-[#FFAA00] border-[#ffd479] border-b-[#92400e] text-slate-950'
                      : 'bg-[#111824] border-[#2B384E] border-b-[#090d14] text-slate-300 hover:text-white'
                  }`}
                >
                  公开大厅可见
                </button>
                <button
                  type="button"
                  onClick={() => setIsPublic(false)}
                  className={`balatro-btn py-2 px-3 rounded-lg border-2 text-xs font-semibold ${
                    !isPublic
                      ? 'bg-[#FFAA00] border-[#ffd479] border-b-[#92400e] text-slate-950'
                      : 'bg-[#111824] border-[#2B384E] border-b-[#090d14] text-slate-300 hover:text-white'
                  }`}
                >
                  仅限房号邀请
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs text-slate-400">开局起点</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setScenario('FRESH')}
                  className={`balatro-btn py-2 px-3 rounded-lg border-2 text-xs font-semibold ${
                    scenario === 'FRESH'
                      ? 'bg-[#28354B] border-[#597199] border-b-[#0f172a] text-white'
                      : 'bg-[#111824] border-[#2B384E] border-b-[#090d14] text-slate-400 hover:text-white'
                  }`}
                >
                  第 1 局 (0:0)
                </button>
                <button
                  type="button"
                  onClick={() => setScenario('FINALS_1_0')}
                  className={`balatro-btn py-2 px-3 rounded-lg border-2 text-xs font-semibold ${
                    scenario === 'FINALS_1_0'
                      ? 'bg-[#28354B] border-[#597199] border-b-[#0f172a] text-white'
                      : 'bg-[#111824] border-[#2B384E] border-b-[#090d14] text-slate-400 hover:text-white'
                  }`}
                >
                  第 2 局剧本 (1:0)
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-slate-300">启用 3分钟 / 5分钟 竞技计时</span>
              <button
                type="button"
                onClick={() => setTimerEnabled((v) => !v)}
                className={`balatro-btn px-3 py-1 rounded-lg border-2 text-xs font-bold ${
                  timerEnabled
                    ? 'bg-[#35A86E] border-[#86e3b3] border-b-[#065f46] text-slate-950'
                    : 'bg-[#111824] border-[#2B384E] border-b-[#090d14] text-slate-400'
                }`}
              >
                {timerEnabled ? '开启' : '关闭'}
              </button>
            </div>

            <button
              type="button"
              disabled={!connected}
              onClick={() => onCreateRoom({ isPublic, scenario, timerEnabled })}
              className="balatro-btn w-full py-3 px-4 rounded-xl bg-[#FE5F55] hover:bg-[#ff736a] border-2 border-[#ff9a93] border-b-[#991b1b] disabled:bg-slate-800 disabled:border-slate-700 disabled:text-slate-500 text-white text-sm font-bold"
            >
              创建房间并等待对手
            </button>
          </div>
        </div>

        {/* Right: Public Lobby Directory */}
        <div className="lg:col-span-7 p-5 rounded-xl balatro-panel space-y-4">
          <div className="flex items-center justify-between border-b border-slate-700/70 pb-3">
            <h2 className="text-base font-display font-bold text-white">
              公开对战房间列表
            </h2>
            <span className="text-xs font-pixel text-slate-400">
              {publicRooms.length} ROOMS
            </span>
          </div>

          {publicRooms.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <div className="text-sm text-slate-300">暂无公开房间</div>
              <div className="text-xs text-slate-500">
                你可以在左侧创建一个公开房间，或复制邀请链接发给好友立即开局。
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {publicRooms.map((room) => {
                const isFull = room.playerCount >= room.maxPlayers;
                return (
                  <div
                    key={room.roomCode}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl balatro-subpanel hover:border-slate-500 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5">
                        <span className="font-pixel text-sm font-bold text-amber-400">
                          {room.roomCode}
                        </span>
                        <span className="text-sm font-semibold text-white">
                          {room.hostName} 的对局室
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-400 font-pixel">
                        <span>R{room.roundNumber}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {room.scores.P1}:{room.scores.P2}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {room.playerCount}/{room.maxPlayers}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={isFull ? 'text-slate-400' : 'text-emerald-400'}>
                          {isFull ? '对战中' : '等待加入'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!connected || isFull}
                      onClick={() => onJoinRoom(room.roomCode)}
                      className="balatro-btn px-4 py-2 rounded-lg bg-[#FFAA00] hover:bg-[#ffb92e] border-2 border-[#ffd479] border-b-[#92400e] disabled:bg-slate-800 disabled:border-slate-700 disabled:text-slate-500 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      {isFull ? '已满员' : '立即加入'}
                    </button>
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
