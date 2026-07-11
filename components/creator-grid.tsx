import { CreatorCard, type Creator } from './creator-card'

const creators: Creator[] = [
  {
    name: '星野流 Osteria',
    handle: '@hoshino_ryu',
    artwork: '/art-1.png',
    avatar: '/avatar-1.png',
    work: '本月主題「星屑魔法」：釋出 4 張厚塗立繪與魔法陣線稿，附繪製過程縮時。',
    plan: '見習魔導士方案 NT$50/月',
  },
  {
    name: '夜刀神 Nyto',
    handle: '@nyto_mecha',
    artwork: '/art-2.png',
    avatar: '/avatar-2.png',
    work: '機娘系列全新設定圖公開，含未公開草稿與武裝拆解圖，支援者專屬解鎖。',
    plan: '見習魔導士方案 NT$50/月',
  },
  {
    name: '月讀灯 Akari',
    handle: '@akari_tsuku',
    artwork: '/art-3.png',
    avatar: '/avatar-3.png',
    work: '月下劍客插畫連載，本月加碼羞恥角色語音一則與高解析桌布下載。',
    plan: '見習魔導士方案 NT$50/月',
  },
  {
    name: '電音姬 Lumi',
    handle: '@lumi_beat',
    artwork: '/art-4.png',
    avatar: '/avatar-4.png',
    work: '偶像企劃概念設計，公開演出服草圖與 Live2D 表情差分測試片段。',
    plan: '見習魔導士方案 NT$50/月',
  },
]

export function CreatorGrid() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      {/* Heading with purple decorative line */}
      <div className="mb-10 flex items-center gap-4">
        <span className="h-8 w-1 rounded-full bg-accent shadow-[0_0_14px_rgba(189,0,255,0.7)]" />
        <div>
          <h2 className="font-mono text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            ✦ 正在發光的爍星創作者
          </h2>
          <p className="mt-1 text-sm text-tech-gray">追蹤本月最閃耀的美術生，成為他們的第一位騎士。</p>
        </div>
      </div>

      {/* Masonry columns */}
      <div className="columns-1 gap-6 sm:columns-2 lg:columns-4">
        {creators.map((creator) => (
          <CreatorCard key={creator.handle} creator={creator} />
        ))}
      </div>
    </section>
  )
}
