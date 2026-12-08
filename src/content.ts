export type Locale = 'en' | 'zh';
export type Page = 'home' | 'work' | 'experience' | 'publications';

export const copy = {
  en: {
    pages: { home: 'Home', work: 'Work', experience: 'Experience', publications: 'Publications' },
    skip: 'Skip to content',
    nav: 'Main navigation',
    theme: 'Toggle light and dark theme',
    language: 'Switch to Chinese',
    description: 'The personal site of Lingyue07, featuring Lunar Veil, an interactive study of a long-tailed fish in motion.',
    category: 'Interactive artwork',
    heroLead: 'A long-tailed fish swims through a field of light. Each turn travels down its body and lingers in the veil of its tail.',
    explore: 'Explore the work',
    guidePointer: 'Move to guide the fish',
    guideTouch: 'Touch the water to guide the fish',
    guideKeys: 'Use the arrow keys to guide the fish.',
    pause: 'Pause',
    resume: 'Resume',
    fishAlt: 'A long-tailed fish with a pearlescent body and flowing blue and rose fins.',
    aquarium: 'Interactive aquarium',
    workTitle: 'Lunar Veil',
    homeLink: 'Back to the aquarium',
    workIntro: 'An interactive portrait of a fish in dark water. The piece follows a turn from the first movement of the head to the last flick of the tail.',
    workNotes: [
      { title: 'The fish', text: 'Pearl and rose catch the edges of the fins. The veil-like tail opens into fine, almost transparent strands.' },
      { title: 'The movement', text: 'The head leads each turn. The body follows, then the tail, which keeps moving even after the head has settled.' },
      { title: 'The water', text: 'Suspended particles reveal the current. A short-lived wake marks the path the fish has taken.' },
    ],
    experience: 'No experience entries have been published here yet.',
    publications: 'No publications are listed here yet.',
    back: 'Return home',
    profile: 'GitHub profile',
  },
  zh: {
    pages: { home: '首页', work: '作品', experience: '经历', publications: '论文' },
    skip: '跳至正文',
    nav: '主导航',
    theme: '切换明暗主题',
    language: 'Switch to English',
    description: 'Lingyue07 的个人主页。互动作品《月纱》描绘一尾长尾鱼在光与水之间游动的姿态。',
    category: '互动艺术作品',
    heroLead: '一尾长尾鱼游过微光。每一次转身都从鱼头传向鱼尾，尾鳍如轻纱，在水里多停留一瞬。',
    explore: '了解这件作品',
    guidePointer: '移动鼠标，引导鱼游动',
    guideTouch: '轻触水面，引导鱼游动',
    guideKeys: '使用方向键引导鱼游动。',
    pause: '暂停',
    resume: '继续',
    fishAlt: '一尾泛着珍珠光泽的长尾鱼，冰蓝与淡粉色的鱼鳍像轻纱一样舒展。',
    aquarium: '互动水域',
    workTitle: '月纱',
    homeLink: '回到水中',
    workIntro: '作品描绘一尾长尾鱼在幽暗水域中转身的瞬间。从鱼头轻轻偏转，到尾尖最后一次轻摆，动作沿着身体依次传递。',
    workNotes: [
      { title: '鱼形', text: '鱼鳍边缘泛着珍珠白与淡粉色的光。尾鳍向外舒展，细密的鳍条透出水的颜色。' },
      { title: '游姿', text: '鱼头先转，鱼身和长尾依次跟上。即使鱼头已经停稳，尾尖仍有一阵轻轻的余摆。' },
      { title: '水流', text: '悬浮的微粒让水流变得可见。鱼经过时，身后会留下一条很快消散的光迹。' },
    ],
    experience: '这里暂时还没有公开的经历。',
    publications: '这里暂时还没有收录论文。',
    back: '返回首页',
    profile: 'GitHub 主页',
  },
} as const;

export function pagePath(page: Page, locale: Locale): string {
  return (locale === 'zh' ? '/zh/' : '/') + (page === 'home' ? '' : page + '/');
}
