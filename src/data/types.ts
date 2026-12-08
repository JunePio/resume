export interface SiteConfig {
  siteTitle: string;
  siteDescription: string;
  canonicalUrl: string;
  defaultVolume: number;
}

export interface AnalyticsConfig {
  logApiUrl: string;
  enableLocalMirror: boolean;
  gaMeasurementId: string;
  cloudflareToken: string;
  debugMode: boolean;
}

export interface ProfileHighlight {
  label: string;
  value: string;
  detail: string;
}

export interface ProfileData {
  name: string;
  englishName: string;
  tagline: string;
  eyebrow: string;
  headline: string;
  subHeadline: string;
  summary: string;
  email: string;
  linkedinUrl: string;
  linkedinLabel: string;
  cardProfilePhoto: string;
  resumePhoto: string;
  keywords: string[];
  highlights: ProfileHighlight[];
}

export interface CandleMeta {
  id: number;
  numeral: string;
  title: string;
  subtitle: string;
  tooltip: string;
  panelEyebrow: string;
  panelTitle: string;
}

export interface LinkedInExperience {
  period: string;
  role: string;
  org: string;
  desc: string;
}

export interface LinkedInProfile {
  badge: string;
  headline: string;
  about: string;
  experiences: LinkedInExperience[];
  education: string[];
  certifications: string[];
}

export interface ResumeSectionMeta {
  id: string;
  num: string;
  tabLabel: string;
  title: string;
}

export interface ResumeCareer {
  category: string;
  period: string;
  org: string;
  position: string;
  duties: string;
  stack?: string;
}

export interface ResumeEducation {
  period: string;
  school: string;
  major: string;
  degree: string;
  gpa: string;
}

export interface ResumeActivity {
  period: string;
  type: string;
  org: string;
  role: string;
  desc: string;
}

export interface ResumeTraining {
  period: string;
  org: string;
  course: string;
  detail: string;
}

export interface ResumeCertification {
  name: string;
  issuer: string;
  date: string;
}

export interface ResumeSkillGroup {
  group: string;
  items: string;
}

export interface ResumeData {
  badge: string;
  title: string;
  subtitle: string;
  header: {
    name: string;
    englishName: string;
    role: string;
    photo: string;
    email: string;
    linkedinUrl: string;
    linkedinLabel: string;
    links: Array<{ label: string; url: string }>;
    metrics: Array<{ label: string; value: string }>;
  };
  sections: ResumeSectionMeta[];
  careers: ResumeCareer[];
  education: ResumeEducation[];
  activities: ResumeActivity[];
  trainings: ResumeTraining[];
  certifications: ResumeCertification[];
  skillGroups: ResumeSkillGroup[];
}

export interface CoverLetterCareerItem {
  period: string;
  org: string;
  role: string;
  companyDesc?: string;
  tasks: string[];
}

export interface CoverLetterSection {
  id: string;
  num: string;
  tabLabel: string;
  title: string;
  lead?: string;
  paragraphs?: string[];
  careerItems?: CoverLetterCareerItem[];
}

export interface CoverLetterData {
  badge: string;
  title: string;
  subtitle: string;
  highlights: Array<{ label: string; value: string }>;
  sections: CoverLetterSection[];
}

export interface IosAppItem {
  id: string;
  analyticsName?: string;
  iconType?: string;
  name: string;
  subtitle?: string;
  categoryLabel?: string;
  badges?: string[];
  statusBadges?: string[];
  summary?: string;
  oneLiner?: string;
  techTags?: string[];
  tags?: string[];
  highlights?: Array<{ label: string; title: string; desc: string }>;
  landingUrl?: string;
  websiteUrl?: string;
  landingLabel?: string;
  appStoreUrl?: string;
  demoVideoUrl?: string;
  demoVideoLabel?: string;
  demoVideoTitle?: string;
}

export interface FeaturedVideoData {
  badge: string;
  title: string;
  duration: string;
  youtubeUrl: string;
  summaryLines: Array<{ label: string; text: string }>;
}

export interface QaPortfolioData {
  badge: string;
  title: string;
  subtitle: string;
  metrics: Array<{ label: string; value: string }>;
  gumaProject?: {
    badge: string;
    demoTitle: string;
    demoDuration?: string;
    demoVideoUrl: string;
    demoDesc: string;
    myRoles: Array<{ badge: string; title: string; desc: string }>;
  };
  summaryDetails: string[];
  driveUrl?: string;
  automationDemo?: {
    badge: string;
    title: string;
    duration?: string;
    youtubeUrl: string;
    techTags?: string[];
    description: string;
  };
}

export interface PhysicalAiDemoItem {
  id: string;
  badge: string;
  title: string;
  duration?: string;
  youtubeUrl: string;
  description: string;
  techTags?: string[];
}

export interface PhysicalAiShowcaseData {
  badge: string;
  title: string;
  subtitle: string;
  metrics?: Array<{ label: string; value: string }>;
  demos: PhysicalAiDemoItem[];
}

export interface YoutubeChannelData {
  badge: string;
  name: string;
  description: string;
  direction: string;
  channelUrl: string;
}

export interface VideoArchiveItem {
  id: string;
  title: string;
  duration?: string;
  tags: string[];
  goal: string;
  youtubeUrl: string;
}

export interface PortfolioData {
  siteConfig: SiteConfig;
  analyticsConfig: AnalyticsConfig;
  profile: ProfileData;
  candlesMeta: CandleMeta[];
  linkedinProfile: LinkedInProfile;
  resumeData: ResumeData;
  coverLetter: CoverLetterData;
  iosApps: IosAppItem[];
  featuredVideo: FeaturedVideoData;
  qaPortfolio: QaPortfolioData;
  physicalAiShowcase?: PhysicalAiShowcaseData;
  youtubeChannel: YoutubeChannelData;
  videoArchive: VideoArchiveItem[];
}

export interface NovelItem {
  id: string;
  category: string;
  genre: string;
  title: string;
  logline: string;
  firstSentence?: string;
  content: string;
}

export type QaSheetId = 'test-cases' | 'defects' | 'report';

export interface QaTestCase {
  id: string;
  major: string;
  middle: string;
  minor: string;
  title: string;
  steps: string;
  expected: string;
  actual: string;
  result: string;
  date: string;
}

export interface QaDefect {
  id: string;
  tester?: string;
  severity: string;
  frequency: string;
  title: string;
  detail: string;
  note: string;
  date: string;
}

export interface QaWorkbookData {
  fileName: string;
  downloadName: string;
  meta: {
    project: string;
    version: string;
    date: string;
    organization: string;
    author: string;
  };
  sheets: Array<{ id: QaSheetId; name: string; count: number }>;
  testCases: QaTestCase[];
  defects: QaDefect[];
  report: {
    overview: {
      purpose: string;
      date: string;
      target: string;
      author: string;
      organization: string;
      version: string;
    };
    initialSummary: {
      totalTc: number;
      pass: number;
      fail: number;
      unexecuted: number;
      passRate: string;
    };
    defectMetrics: {
      totalBugs: number;
      critical: number;
      major: number;
      minor: number;
      trivial: number;
    };
    followUpResults: {
      reviewedCount: number;
      fixed: number;
      noFixNeeded: number;
      deferred: number;
      finalPass: number;
      finalFail: number;
      finalPassRate: string;
    };
    conclusions: string[];
  };
}
