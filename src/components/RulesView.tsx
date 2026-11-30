import React from 'react';

interface RulesViewProps {
  onStartMatch: () => void;
}

export const RulesView: React.FC<RulesViewProps> = ({ onStartMatch }) => {
  return (
    <div className="max-w-5xl mx-auto px-6 py-8 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-white tracking-tight">
            颜色连线（Color Link）完整规则与博弈精髓
          </h1>
          <p className="mt-2 text-sm text-slate-400 leading-relaxed max-w-2xl">
            五局三胜制（Bo5）高阶拓扑心理博弈。融合经典 Numberlink 不相交路径约束、最小 6 格长度限制与“吹牛 / 现场证明”对抗机制。
          </p>
        </div>
        <button
          type="button"
          onClick={onStartMatch}
          className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          进入竞技对局
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="p-6 rounded-xl bg-[#0E182B] border border-slate-700/70 space-y-3">
          <h2 className="text-lg font-display font-semibold text-white">01. 赛制与先后手</h2>
          <ul className="space-y-2 text-sm text-slate-300 leading-relaxed">
            <li>• 共进行最多 5 局，先取得 3 分者获胜。</li>
            <li>• 第一局通过抛硬币决定先手玩家。</li>
            <li>• 从第二局开始，由上一局失利的一方决定本局谁先手、谁后手。</li>
            <li>• 每局共有 14 对（28 枚）不同颜色字母标记 A–N，外加棋盘预设基础标记 X–X / Y–Y。</li>
          </ul>
        </section>

        <section className="p-6 rounded-xl bg-[#0E182B] border border-slate-700/70 space-y-3">
          <h2 className="text-lg font-display font-semibold text-white">02. 落子流程与时限</h2>
          <ul className="space-y-2 text-sm text-slate-300 leading-relaxed">
            <li>• 首手落子：先手玩家在开局第 1 回合仅放置 1 个标记。</li>
            <li>• 常规回合：此后双方每回合限时 3 分钟，必须在空位放置 2 个不同颜色的标记。</li>
            <li>• 超时判负：未在 3 分钟内完成落子并确认，立即输掉本局。</li>
            <li>• 正常落子期间禁止在盘面上画线，所有拓扑连线必须靠心算空间想象维护。</li>
          </ul>
        </section>

        <section className="p-6 rounded-xl bg-[#0E182B] border border-slate-700/70 space-y-3">
          <h2 className="text-lg font-display font-semibold text-white">03. 三大合法连线条件</h2>
          <ul className="space-y-2 text-sm text-slate-300 leading-relaxed">
            <li>• 不相交不重叠：所有同色标记的上下左右正交网格路径彼此绝对不能交叉或共享格子，也不能穿过障碍墙或其他标记。</li>
            <li>• 最小路径 ≥ 6 格：包含两个端点在内，每对路径总格数必须至少达到 6 格（即使两同色标记紧挨着放，也必须绕出至少 6 格）。</li>
            <li>• 保留可解性：每步落子后，盘面所有已成对标记及补全后的落单标记，必须存在至少一套全局有效连线方案。</li>
          </ul>
        </section>

        <section className="p-6 rounded-xl bg-[#0E182B] border border-slate-700/70 space-y-3">
          <h2 className="text-lg font-display font-semibold text-white">04. “宣布不可能”与 5 分钟证明</h2>
          <ul className="space-y-2 text-sm text-slate-300 leading-relaxed">
            <li>• 对手落子后，若判断当前盘面已无解，可立即点击“宣布不可能”。</li>
            <li>• 挑战触发后，最后落子方进入 5 分钟证明阶段：先亲自补齐所有落单标记的配对，再画出全部标记的合法连线。</li>
            <li>• 证明成功：全部连通且 ≥ 6 格 → 最后落子方得 1 分。</li>
            <li>• 证明失败或超时：挑战方得 1 分！</li>
          </ul>
        </section>
      </div>

      <section className="p-6 rounded-xl bg-[#0E182B] border border-slate-700/70 space-y-4">
        <h2 className="text-lg font-display font-semibold text-white">实战高阶博弈精髓</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm text-slate-300 leading-relaxed">
          <div className="space-y-1.5">
            <h3 className="font-semibold text-amber-400">“压缩棋盘”与拓扑封锁</h3>
            <p>
              将一对同色标记紧挨着贴边放置，强迫其 6 格路径沿棋盘外圈绕行大回环，能瞬间吞噬大片可用空格并锁死内区出入口。
            </p>
          </div>
          <div className="space-y-1.5">
            <h3 className="font-semibold text-amber-400">“至少 6 格”算术陷阱</h3>
            <p>
              每对已成对标记至少消耗 4 个中间空格（奇偶性不符时需 5 个），每个落单标记至少需 5 个空格。即便线路看似不交叉，也常在局部区域只剩 4–5 格时被算术绝杀。
            </p>
          </div>
          <div className="space-y-1.5">
            <h3 className="font-semibold text-amber-400">心理诱导与欺诈</h3>
            <p>
              故意布置交叉感极强的复杂绕行路径，让对手在 3 分钟高压下算漏格数而误喊“不可能”；或敏锐捕捉对手失误果断出击挑战。
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
