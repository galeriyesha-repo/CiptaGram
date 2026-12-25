export type AppView =
  | 'dashboard'
  | 'brands'
  | 'research'
  | 'storyboard'
  | 'flow'
  | 'remotion'
  | 'assets'
  | 'api-settings';

export type ContentFormat =
  | 'Carousel'
  | 'Reels'
  | 'Single Post'
  | 'Story Series'
  | 'Motion Graphic';

export type AspectRatio = '4:5' | '9:16' | '1:1' | '16:9';

export type GeminiVoice = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type VideoOutputStyle =
  | 'Promo Video'
  | 'Motion Graphic'
  | 'Animation'
  | 'Education Motion'
  | 'Image Motion';

export type SceneVisualMode =
  | 'image-backdrop'
  | 'motion-kinetic'
  | 'animation-vector'
  | 'education-card'
  | 'promo-highlight'
  | 'split-media';

export type SceneGraphicElement =
  | 'none'
  | 'step-badge'
  | 'stat-bars'
  | 'floating-orbs'
  | 'diagonal-ribbon'
  | 'quote-frame'
  | 'callout-ring'
  | 'grid-lines'
  | 'circuit-nodes'
  | 'hud-reticle'
  | 'code-terminal'
  | 'sketch-highlight'
  | 'wave-pulse';

export type SceneTransition =
  | 'fade'
  | 'slide-left'
  | 'slide-up'
  | 'zoom-crossfade'
  | 'wipe-diagonal'
  | 'blur-morph'
  | 'film-burn'
  | 'spin-reveal'
  | 'iris-circle'
  | 'glitch-slice';

export type SceneMotion =
  | 'ken-burns-in'
  | 'ken-burns-out'
  | 'parallax-pan'
  | 'kinetic-bounce'
  | 'elastic-scale'
  | 'floating-drift'
  | 'pulse-beat'
  | 'handheld-noise'
  | 'spring-pop'
  | 'tilt-3d-sweep'
  | 'static';

export type MotionEasingId =
  | 'cubic-out'
  | 'expo-out'
  | 'back-overshoot'
  | 'elastic-spring'
  | 'bounce-soft'
  | 'circ-in-out'
  | 'quad-snappy';

export type OverlayEffect =
  | 'film-grain'
  | 'light-leak'
  | 'vignette'
  | 'gradient-mesh'
  | 'progress-bar'
  | 'waveform'
  | 'lower-third'
  | 'particles'
  | 'aurora-flow'
  | 'kinetic-waves'
  | 'corner-brackets'
  | 'confetti-drift'
  | 'scanlines'
  | 'data-rain'
  | 'radar-sweep';

export type SubtitleStyle =
  | 'karaoke-highlight'
  | 'editorial-clean'
  | 'bold-reels'
  | 'boxed-caption';

export interface ContentPillar {
  id: string;
  name: string;
  sharePercent: number;
  description: string;
  exampleTopics: string;
}

export interface BrandProfile {
  id: string;
  createdAt: string;
  updatedAt: string;
  // Business Identity
  brandName: string;
  legalName: string;
  industry: string;
  niche: string;
  website: string;
  instagramUsername: string;
  businessLocation: string;
  businessDescription: string;
  productsAndServices: string;
  usp: string;
  // Brand Strategy
  preferredLanguage: string;
  brandVoice: string;
  brandPersonality: string;
  communicationStyle: string;
  brandPositioning: string;
  coreMessaging: string;
  competitorReferences: string;
  // Target Audience
  demographics: string;
  geographicLocation: string;
  audienceInterests: string;
  audienceNeeds: string;
  audiencePainPoints: string;
  buyingBehavior: string;
  awarenessLevel: string;
  // Visual Identity
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  primaryFont: string;
  secondaryFont: string;
  supportFont: string;
  geminiVoice: GeminiVoice;
  geminiReadingStyle: string;
  visualDirection: string;
  visualReferences: string;
  masterFlowPrompt: string;
  logoAssetId?: string;
  defaultMusicAssetId?: string;
  // Content Strategy
  contentPillars: ContentPillar[];
  contentCategories: string;
  preferredFormats: string;
  ctaPreferences: string;
  hashtagPreferences: string;
  restrictedTopics: string;
}

export type AssetKind = 'logo' | 'image' | 'music' | 'voiceover' | 'video';

export interface LocalAsset {
  id: string;
  brandId: string;
  name: string;
  kind: AssetKind;
  mimeType: string;
  sizeBytes: number;
  url: string;
  isBundled?: boolean;
  tags?: string;
  createdAt: string;
}

export interface VerifiedWebFact {
  fact: string;
  sourceTitle: string;
  sourceUrl: string;
}

export interface ContentIdea {
  id: string;
  title: string;
  format: ContentFormat;
  pillar: string;
  hook: string;
  strategicAngle: string;
  rationale: string;
  targetEmotion: string;
  estimatedScenes: number;
  ctaDirection: string;
}

export interface ResearchSession {
  id: string;
  brandId: string;
  topicPrompt: string;
  mode: 'auto' | 'custom';
  ideaCount: 2 | 5 | 10 | 15;
  createdAt: string;
  verifiedFacts: VerifiedWebFact[];
  aiInterpretation: string;
  ideas: ContentIdea[];
  usedApiKeyName?: string;
  antiDuplicateChecked?: {
    researchIdeas: number;
    storyboards: number;
    publishedRecords: number;
    avoidedCount: number;
  };
}

export interface StoryboardScene {
  id: string;
  sceneNumber: number;
  title: string;
  role: string;
  headline: string;
  supportingText: string;
  narration: string;
  visualDirection: string;
  cameraCue: string;
  transition: SceneTransition;
  motion: SceneMotion;
  durationSec: number;
  assetId?: string;
  imageUrl?: string;
  voiceoverAssetId?: string;
  voiceoverUrl?: string;
  voiceoverDurationSec?: number;
  voiceoverLeadSilenceSec?: number;
  voiceoverTailSilenceSec?: number;
  layoutVariant: 'editorial-bottom' | 'center-statement' | 'split-top' | 'minimal-card';
  overlayOpacity: number;
  textColor?: string;
  backgroundColor?: string;
  visualMode?: SceneVisualMode;
  useImage?: boolean;
  graphicElement?: SceneGraphicElement;
  scriptNote?: string;
  motionCue?: string;
  easingCurve?: MotionEasingId;
  backdropBlurPx?: number;
  backdropScale?: number;
  fontScale?: number;
}

export interface FlowSlidePrompt {
  sceneNumber: number;
  title: string;
  withText: boolean;
  prompt: string;
  negativePrompt: string;
  aspectRatio: AspectRatio;
}

export interface FlowPromptBundle {
  withText: boolean;
  generatedAt: string;
  masterPrompt: string;
  slides: FlowSlidePrompt[];
}

export interface SubtitleCue {
  id: string;
  sceneNumber: number;
  startSec: number;
  endSec: number;
  text: string;
}

export interface RemotionConfig {
  outputStyle: VideoOutputStyle;
  fps: 30;
  aspectRatio: AspectRatio;
  resolution: '1080p' | '4K';
  musicVolume: number;
  voiceoverVolume: number;
  musicAssetId?: string;
  activeOverlays: OverlayEffect[];
  subtitleEnabled: boolean;
  subtitleStyle: SubtitleStyle;
  showWatermark: boolean;
  generatedCode?: string;
  generatedCodeAt?: string;
  videoScriptSummary?: string;
  videoScriptStyle?: VideoOutputStyle;
  videoScriptAt?: string;
  enabledSkillModules?: string[];
  customSkillRules?: string;
  defaultEasing?: MotionEasingId;
}

export interface StoryboardProject {
  id: string;
  brandId: string;
  ideaId?: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  archived?: boolean;
  archivedAt?: string;
  // Attribute konten
  pillar: string;
  format: ContentFormat;
  targetEmotion: string;
  visualStyle: string;
  aspectRatio: AspectRatio;
  // Atribut posting
  coverHook: string;
  humanCaption: string;
  hashtags: string[];
  postingRecommendation: {
    bestDay: string;
    bestTime: string;
    cadenceNote: string;
    audioMood: string;
    engagementTrigger: string;
  };
  scenes: StoryboardScene[];
  flowPrompts?: {
    withText?: FlowPromptBundle;
    withoutText?: FlowPromptBundle;
  };
  subtitles: SubtitleCue[];
  remotionConfig: RemotionConfig;
}

export interface RenderQueueJob {
  id: string;
  storyboardId: string;
  brandId: string;
  title: string;
  outputStyle: VideoOutputStyle;
  resolution: '1080p' | '4K';
  aspectRatio: AspectRatio;
  status: 'queued' | 'rendering' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  createdAt: string;
  completedAt?: string;
  durationSec: number;
  outputFormat: 'webm' | 'remotion-zip';
  error?: string;
}

export interface ApiKeyEntryPublic {
  id: string;
  customName: string;
  maskedKey: string;
  isEnvKey: boolean;
  active: boolean;
  order: number;
  lastStatus: 'untested' | 'healthy' | 'cooldown' | 'error';
  lastLatencyMs?: number;
  lastError?: string;
  lastTestedAt?: string;
  lastUsedAt?: string;
  requestCount: number;
  failoverCount: number;
  isNext: boolean;
}

export interface ApiRequestLog {
  id: string;
  timestamp: string;
  feature: string;
  model: string;
  apiKeyId: string;
  apiKeyName: string;
  status: 'success' | 'failover' | 'error';
  latencyMs: number;
  attemptNumber: number;
  failoverFrom?: string;
  errorMessage?: string;
}

export interface PublishedContentRecord {
  id: string;
  brandId: string;
  sourceStoryboardId: string;
  ideaId?: string;
  title: string;
  pillar: string;
  format: ContentFormat;
  aspectRatio: AspectRatio;
  targetEmotion: string;
  coverHook: string;
  humanCaption: string;
  hashtags: string[];
  postingRecommendation: {
    bestDay: string;
    bestTime: string;
    cadenceNote: string;
    audioMood: string;
    engagementTrigger: string;
  };
  sceneSummary: Array<{
    sceneNumber: number;
    role: string;
    title: string;
    headline: string;
    narration: string;
  }>;
  sceneCount: number;
  totalDurationSec: number;
  publishedAt: string;
  instagramPostUrl?: string;
  notes?: string;
  cleanedFilesCount: number;
  cleanedBytes: number;
}

export interface WorkspaceSnapshot {
  brands: BrandProfile[];
  assets: LocalAsset[];
  researchSessions: ResearchSession[];
  storyboards: StoryboardProject[];
  publishedRecords: PublishedContentRecord[];
  renderQueue: RenderQueueJob[];
  apiPoolSummary: {
    totalKeys: number;
    activeKeys: number;
    currentIndex: number;
    nextKeyName: string | null;
    hasEnvKey: boolean;
  };
}
