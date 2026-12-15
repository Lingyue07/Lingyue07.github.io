export type Locale = 'en' | 'zh';
export const pages = ['home', 'experience', 'publications', 'projects'] as const;
export type Page = (typeof pages)[number];

export const author = 'Linguyue Zhou';
export const profile = 'https://github.com/Lingyue07';

export const copy = {
  en: {
    pages: { home: 'About', experience: 'Experience', publications: 'Publications', projects: 'Projects' },
    descriptions: {
      home: 'Linguyue Zhou’s personal homepage. Projects, experience, publications, and recent updates.',
      experience: 'Education, research, and other experience of Linguyue Zhou.',
      publications: 'Publications by Linguyue Zhou.',
      projects: 'Projects and public repositories by Linguyue Zhou.',
    },
    skip: 'Skip to content',
    nav: 'Main navigation',
    home: 'Home',
    theme: 'Toggle light and dark theme',
    language: 'Switch to Chinese',
    intro: 'I use this space to share my projects and occasional updates.',
    scroll: 'Scroll to research',
    research: 'Research',
    researchNote: 'Research interests and open questions. Details to follow.',
    experienceNote: 'An overview of my education, research, and work experience.',
    viewExperience: 'View full experience',
    updates: 'Updates',
    news: 'Notes on current work and recent milestones.',
    publicationsNote: 'No publications are listed yet.',
    viewPublications: 'View publications',
    experienceStatus: 'My personal timeline is still taking shape.',
    experienceSections: [
      { title: 'Education', note: 'Institutions, fields of study, and qualifications.' },
      { title: 'Research', note: 'Research projects, roles, and collaborations.' },
      { title: 'Leadership & service', note: 'Contributions to teams and community activities.' },
      { title: 'Skills & tools', note: 'Tools and methods used across projects.' },
    ],
    publicationsIntro: 'Papers, preprints, and links to full texts.',
    projectsIntro: 'A selection of projects with links to their source code.',
    projectsNote: 'No projects are listed yet.',
    allRepos: 'GitHub repositories',
    lightLamp: 'Tap the lake to have the fish light a lantern',
    lampLit: 'Lantern lit.',
    guideKeys: 'Use the arrow keys to pick a spot or press Enter to light a lantern.',
    pause: 'Pause animation',
    resume: 'Resume animation',
    profile: 'GitHub profile',
    back: 'Back to home',
  },
  zh: {
    pages: { home: '关于我', experience: '经历', publications: '论文', projects: '项目' },
    descriptions: {
      home: 'Linguyue Zhou 的个人主页，收录项目、个人经历、论文与近况。',
      experience: 'Linguyue Zhou 的教育背景、研究与其他经历。',
      publications: 'Linguyue Zhou 的论文目录。',
      projects: 'Linguyue Zhou 的项目与公开代码仓库。',
    },
    skip: '跳至正文',
    nav: '主导航',
    home: '首页',
    theme: '切换明暗主题',
    language: '切换到英文',
    intro: '我用这个主页记录项目的进展，也分享一些近况。',
    scroll: '浏览研究方向',
    research: '研究方向',
    researchNote: '研究兴趣与关注的问题，稍后补充。',
    experienceNote: '我的学习、研究与实践经历。',
    viewExperience: '查看完整经历',
    updates: '近况',
    news: '近期动态与阶段性进展。',
    publicationsNote: '暂未收录论文。',
    viewPublications: '查看论文目录',
    experienceStatus: '个人履历正在整理中。',
    experienceSections: [
      { title: '教育背景', note: '就读院校、专业与学习阶段。' },
      { title: '研究经历', note: '参与的课题及研究合作。' },
      { title: '组织与服务', note: '在团队中承担的角色与参与的社区活动。' },
      { title: '技能与工具', note: '项目中使用的技术与工具。' },
    ],
    publicationsIntro: '学术论文、预印本及原文链接。',
    projectsIntro: '个人项目与对应的源代码。',
    projectsNote: '项目条目待补充。',
    allRepos: 'GitHub 代码仓库',
    lightLamp: '轻点湖面，让星鱼点灯',
    lampLit: '水灯已点亮。',
    guideKeys: '按方向键选择点灯位置，也可按回车键点灯。',
    pause: '暂停动画',
    resume: '继续动画',
    profile: 'GitHub 主页',
    back: '返回首页',
  },
} as const;

export function pagePath(page: Page, locale: Locale): string {
  return (locale === 'zh' ? '/zh/' : '/') + (page === 'home' ? '' : page + '/');
}
