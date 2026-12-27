import type { Language, Section } from './paper.ts'

export type Source = {
  name: string
  feed: string
  section: Section
  language: Language
  coverage: string
  domain: string
  images?: readonly string[]
  paragraphs?: string
  feedBody?: boolean
  privateOnly?: boolean
  limit?: number
}

const yonhap = {
  name: '연합뉴스', language: 'ko', domain: 'yna.co.kr', paragraphs: '.story-news > p:not(.txt-copyright)',
} as const
const bbc = {
  name: 'BBC', language: 'en', domain: 'bbc.co.uk', images: ['bbci.co.uk'],
  paragraphs: 'article [class*="RichTextContainer"] > p, article [data-component="text-block"] p, main [data-testid="text-block"] p',
} as const
const china = {
  name: '중국신문망', language: 'zh', coverage: '중국', domain: 'chinanews.com.cn',
  paragraphs: '.left_zw > p', images: ['chinanews.com'],
} as const
const npr = {
  name: 'NPR', language: 'en', domain: 'npr.org', images: ['npr.brightspotcdn.com'], paragraphs: '#storytext > p',
} as const
const guardian = {
  name: '가디언', language: 'en', domain: 'theguardian.com', images: ['i.guim.co.uk'],
  paragraphs: '.article-body-commercial-selector > p',
} as const

export const sources: Source[] = [
  { ...yonhap, section: 'news', coverage: '국내외 주요 뉴스', feed: 'https://www.yna.co.kr/rss/news.xml' },
  { ...yonhap, section: 'news', coverage: '국내 정치', feed: 'https://www.yna.co.kr/rss/politics.xml', limit: 8 },
  { ...yonhap, section: 'news', coverage: '국내 사회', feed: 'https://www.yna.co.kr/rss/society.xml', limit: 8 },
  {
    name: '경향신문', language: 'ko', section: 'news', coverage: '국내외 주요 뉴스',
    feed: 'https://www.khan.co.kr/rss/rssdata/total_news.xml', domain: 'khan.co.kr', paragraphs: '#articleBody p.content_text',
  },
  {
    name: 'SBS', language: 'ko', section: 'news', coverage: '국내외 주요 뉴스', privateOnly: true,
    feed: 'https://news.sbs.co.kr/news/headlineRssFeed.do?plink=RSSREADER', domain: 'sbs.co.kr',
    paragraphs: '.main_text .text_area',
  },
  { ...bbc, section: 'news', coverage: '세계', feed: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
  { ...guardian, section: 'news', coverage: '세계', feed: 'https://www.theguardian.com/world/rss', limit: 10 },
  { ...npr, section: 'news', coverage: '미국', feed: 'https://feeds.npr.org/1003/rss.xml' },
  {
    name: 'PBS', language: 'en', section: 'news', coverage: '미국·세계',
    feed: 'https://www.pbs.org/newshour/feeds/rss/headlines', domain: 'pbs.org', images: ['d3i6fh83elv35t.cloudfront.net'],
    paragraphs: '.body-text > p',
  },
  {
    name: '뉴욕타임스', language: 'en', section: 'news', coverage: '미국',
    feed: 'https://rss.nytimes.com/services/xml/rss/nyt/US.xml', domain: 'nytimes.com', images: ['nyt.com'],
  },
  {
    name: 'DW', language: 'en', section: 'news', coverage: '유럽',
    feed: 'https://rss.dw.com/rdf/rss-en-eu', domain: 'dw.com', paragraphs: '.content-area .teaser-text, .content-area > div > p',
  },
  {
    name: '프랑스24', language: 'en', section: 'news', coverage: '유럽',
    feed: 'https://www.france24.com/en/europe/rss', domain: 'france24.com', paragraphs: '.t-content__body > p',
  },
  { ...china, section: 'news', feed: 'https://www.chinanews.com.cn/rss/china.xml' },
  {
    name: 'CNA', language: 'en', section: 'news', coverage: '아시아',
    feed: 'https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6511',
    domain: 'channelnewsasia.com', images: ['dam.mediacorp.sg'], paragraphs: '.text-long > p',
  },
  {
    name: '사우스차이나모닝포스트', language: 'en', section: 'news', coverage: '중국',
    feed: 'https://www.scmp.com/rss/4/feed', domain: 'scmp.com', images: ['i-scmp.com'],
  },
  { ...yonhap, section: 'economy', coverage: '국내 경제', feed: 'https://www.yna.co.kr/rss/economy.xml' },
  { ...yonhap, section: 'economy', coverage: '금융·증시', feed: 'https://www.yna.co.kr/rss/market.xml', limit: 8 },
  {
    name: '매일경제', language: 'ko', section: 'economy', coverage: '국내 경제',
    feed: 'https://www.mk.co.kr/rss/30100041/', domain: 'mk.co.kr', paragraphs: '.news_cnt_detail_wrap',
  },
  { ...bbc, section: 'economy', coverage: '세계 경제', feed: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
  { ...npr, section: 'economy', coverage: '미국 경제', feed: 'https://feeds.npr.org/1006/rss.xml' },
  { ...guardian, section: 'economy', coverage: '세계 경제', feed: 'https://www.theguardian.com/business/rss' },
  {
    name: '유로뉴스', language: 'en', section: 'economy', coverage: '유럽 경제',
    feed: 'https://www.euronews.com/rss?format=mrss&level=theme&name=business', domain: 'euronews.com',
    paragraphs: '.c-article-content > p',
  },
  { ...china, section: 'economy', feed: 'https://www.chinanews.com.cn/rss/finance.xml' },
  {
    name: '지디넷코리아', language: 'ko', section: 'focus', coverage: '한국 기술·산업',
    feed: 'https://feeds.feedburner.com/zdkorea', domain: 'zdnet.co.kr', feedBody: true,
  },
  {
    name: 'AI타임스', language: 'ko', section: 'focus', coverage: '국내외 AI·신모델',
    feed: 'https://www.aitimes.com/rss/allArticle.xml', domain: 'aitimes.com', paragraphs: '#article-view-content-div > p',
  },
  {
    name: 'GeekNews', language: 'ko', section: 'focus', coverage: '국내외 소프트웨어 개발',
    feed: 'https://feeds.feedburner.com/geeknews-feed', domain: 'hada.io', feedBody: true,
  },
  {
    name: 'TechCrunch', language: 'en', section: 'focus', coverage: 'AI·스타트업',
    feed: 'https://techcrunch.com/category/artificial-intelligence/feed/', domain: 'techcrunch.com',
    paragraphs: '.entry-content > p',
  },
  {
    name: 'OpenAI', language: 'en', section: 'focus', coverage: 'AI·공식 발표',
    feed: 'https://openai.com/news/rss.xml', domain: 'openai.com', images: ['images.ctfassets.net'],
    paragraphs: 'main p[class*="prose-body"]',
  },
  {
    name: 'Google', language: 'en', section: 'focus', coverage: 'AI·공식 발표',
    feed: 'https://blog.google/technology/ai/rss/', domain: 'blog.google', images: ['storage.googleapis.com'],
    paragraphs: 'uni-article-paragraph .rich-text p',
  },
  {
    name: 'Hugging Face', language: 'en', section: 'focus', coverage: '오픈 모델·연구',
    feed: 'https://huggingface.co/blog/feed.xml', domain: 'huggingface.co', paragraphs: '.blog-content p',
  },
  {
    name: 'GitHub', language: 'en', section: 'focus', coverage: '개발·오픈소스',
    feed: 'https://github.blog/feed/', domain: 'blog.github.com', feedBody: true, images: ['github.blog'],
  },
  {
    name: 'Microsoft 개발자 블로그', language: 'en', section: 'focus', coverage: '개발·도구',
    feed: 'https://devblogs.microsoft.com/feed/', domain: 'microsoft.com', feedBody: true,
  },
  {
    name: 'MIT 뉴스', language: 'en', section: 'focus', coverage: 'AI·과학 연구',
    feed: 'https://news.mit.edu/rss/topic/artificial-intelligence2', domain: 'mit.edu', feedBody: true,
  },
  {
    name: '사이언스데일리', language: 'en', section: 'focus', coverage: '과학기술·연구',
    feed: 'https://www.sciencedaily.com/rss/top/science.xml', domain: 'sciencedaily.com', paragraphs: '#story_text #text > p',
  },
]
