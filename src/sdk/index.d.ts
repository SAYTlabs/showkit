/**
 * TypeScript-Definitionen fuer das ShowKit v2.1 LLM-First SDK (`showkit/sdk`).
 */

export type SlideTransition = 'slide' | 'fade' | 'zoom' | 'morph' | 'none';
export type StepAnimation = 'fade' | 'slide-up' | 'pop' | 'zoom';
export type LineStyle = 'solid' | 'dashed' | 'shortDash' | 'dotted' | 'dashDot' | 'longDash';
export type LayoutPreset =
  | 'flow'
  | 'hero'
  | 'single'
  | 'two-col'
  | 'chart-left'
  | 'chart-right'
  | 'kpi-top'
  | 'three-col'
  | 'grid-2x2';

export type ThemePresetId =
  | 'midnight'
  | 'sayt'
  | 'arctic'
  | 'nordic'
  | 'emerald'
  | 'royal'
  | 'sunset'
  | 'crimson'
  | 'executive-consulting'
  | 'boardroom-uni'
  | 'keynote-editorial'
  | 'dark-keynote';

export type BackgroundPattern = 'none' | 'dots' | 'grid' | 'tiles' | 'diagonal' | 'cross' | 'glow';
export type FontPreset = 'modern' | 'editorial' | 'geometric' | 'tech' | 'humanist' | 'classic';
export type HandoutLayout = 'slides' | 'handout-notes' | 'handout-grid4' | 'notes' | 'grid4';

export type ChartKind =
  | 'bar'
  | 'hbars'
  | 'stackedBar'
  | 'groupedBars'
  | 'line'
  | 'lineMulti'
  | 'area'
  | 'comboBarLine'
  | 'combo'
  | 'donut'
  | 'pie'
  | 'waterfall'
  | 'gauge'
  | 'xyPlot'
  | 'radar'
  | 'bubble'
  | 'bullet';

export type ModuleKind =
  | 'heading'
  | 'paragraph'
  | 'list'
  | 'foot'
  | 'code'
  | 'quote'
  | 'callout'
  | 'agenda'
  | 'kpiCards'
  | 'table'
  | 'balanceSheet'
  | 'diagram'
  | 'formula'
  | 'matrix'
  | 'chart'
  | 'paramControls'
  | 'timeline'
  | 'funnel'
  | 'panel'
  | 'grid2'
  | 'compare'
  | 'pillars'
  | 'pricing'
  | 'tags'
  | 'image'
  | 'video'
  | 'qr'
  | 'stackRow'
  | 'staircase'
  | 'stackCol'
  | 'stackLegend'
  | 'icon'
  | 'shape'
  | 'tabs'
  | 'poll';

export interface EditorBox {
  x: number;
  y: number;
  w: number;
  h: number;
  locked?: boolean;
  groupId?: string;
}

export type DesignStyle = 'consulting' | 'corporate' | 'editorial' | 'dashboard';
export type HeaderStyle = 'auto' | 'clean' | 'underline' | 'accent-bar' | 'band' | 'editorial';

export interface ModuleCommonOptions {
  step?: number;
  stepDimPast?: boolean;
  anim?: StepAnimation;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  fontSize?: number;
  color?: string;
  morphId?: string;
  label?: string;
  hidden?: boolean;
  variant?: string;
  customStyle?: Record<string, unknown>;
  box?: Partial<EditorBox>;
  _editor?: Partial<EditorBox>;
}

export interface ThemeConfig {
  bg?: string;
  panel?: string;
  panel2?: string;
  line?: string;
  txt?: string;
  mut?: string;
  blue?: string;
  green?: string;
  lime?: string;
  amber?: string;
  red?: string;
  purple?: string;
  slate?: string;
  accentInk?: string;
  pattern?: BackgroundPattern;
  patternOpacity?: number;
  patternScale?: number;
  fontPreset?: FontPreset;
  fontHeading?: string;
  fontBody?: string;
  designStyle?: DesignStyle;
  headerStyle?: HeaderStyle;
}

export interface MasterConfig {
  logo?: string;
  logoPos?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  footer?: string;
  showSlideNumbers?: boolean;
  slideNumberPos?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  slideNumberOffsetX?: number;
  slideNumberOffsetY?: number;
  hideOnTitleSlides?: boolean;
  topicTagMode?: 'subtle' | 'titleOnly' | 'hidden';
  showSpeakerBadge?: boolean;
  speakerBadgePos?: 'top-right' | 'top-left' | 'bottom-left' | 'bottom-right' | 'header';
  speakerBadgeStyle?: 'auto' | 'pill' | 'text' | 'avatar' | 'footer';
  targetDurationMin?: number;
}

export interface KpiItem {
  label: string;
  value?: number;
  valueText?: string;
  unit?: string;
  delta?: string;
  color?: string;
}

export interface ComboSeriesLayer {
  name: string;
  type: 'bar' | 'stackedBar' | 'shareBar' | 'line' | 'area' | 'step' | 'scatter';
  values: number[];
  axis?: 'left' | 'right';
  color?: string;
  lineStyle?: LineStyle;
  dashed?: boolean;
  smooth?: boolean;
  w?: number;
  showVals?: boolean;
}

export interface ComboChartConfig {
  title?: string;
  labels: string[];
  series: ComboSeriesLayer[];
  unitLeft?: string;
  unitRight?: string;
  minLeft?: number;
  maxLeft?: number;
  minRight?: number;
  maxRight?: number;
}

export interface RepairEntry {
  path: string;
  action: string;
  from: unknown;
  to: unknown;
}

export interface StructuredError {
  path: string;
  code: string;
  message: string;
  suggestion?: string;
  allowedValues?: string[];
}

export interface LintIssue {
  id: string;
  severity: 'error' | 'warn' | 'info';
  code: string;
  topicIdx: number;
  slideIdx: number;
  slideTitle: string;
  modIdx: number;
  modType: string;
  fixable: boolean;
  message: string;
}

export interface BuildResult {
  spec: Record<string, unknown>;
  ok: boolean;
  score: number;
  repairs: RepairEntry[];
  errors: StructuredError[];
  warnings: LintIssue[];
  infos: LintIssue[];
  lint: {
    issues: LintIssue[];
    summary: {
      errors: number;
      warnings: number;
      infos: number;
      total: number;
      fixable: number;
      score: number;
    };
  };
}

export interface SlidePreviewEntry {
  index: number;
  topic: string;
  title: string;
  filePath?: string;
  base64?: string;
  bytes: number;
  width: number;
  height: number;
  domIssues?: string[];
  domWarnings: string[];
}

export interface PreviewResult {
  totalSlides: number;
  rendered: SlidePreviewEntry[];
}

export interface DeckOptions {
  title?: string;
  brand?: string;
  menuTitle?: string;
  theme?: ThemePresetId | ThemeConfig;
  transition?: SlideTransition;
  master?: MasterConfig;
  detailHint?: boolean;
}

export interface TopicOptions {
  speaker?: string;
  speakerColor?: string;
  footerText?: string;
  hideFooter?: boolean;
  durationMin?: number;
}

export interface SlideOptions {
  layout?: LayoutPreset | 'canvas';
  menuTitle?: string;
  centered?: boolean;
  countUp?: boolean;
  speaker?: string;
  speakerColor?: string;
  footerText?: string;
  hideFooter?: boolean;
  transition?: SlideTransition;
  designStyle?: DesignStyle | 'auto';
  hidden?: boolean;
  background?: string | Record<string, unknown>;
  status?: 'draft' | 'review' | 'approved' | 'final';
  notes?: string;
}

export interface BalanceSheetItem {
  label: string;
  value: number;
  delta?: string;
  highlight?: boolean;
  note?: string;
  color?: string;
}

export interface PillarItem {
  num?: string;
  title: string;
  badge?: string;
  tone?: 'blue' | 'green' | 'purple' | 'amber' | 'red' | 'neutral';
  summary?: string;
  bullets?: string[];
  metric?: string;
}

export interface ModuleContainerBuilder {
  [key: string]: unknown;
}

export declare class SlideBuilder implements ModuleContainerBuilder {
  raw(modSpec: Record<string, unknown>): this;
  importModule(ref: string, opts?: ModuleCommonOptions): this;
  tableFromFile(dataRef: string, opts?: ModuleCommonOptions & { sheet?: string; columns?: Array<string | number>; limit?: number; headers?: string[]; refId?: string }): this;
  chartFromFile(kind: ChartKind, dataRef: string, cfg?: Record<string, unknown>, opts?: ModuleCommonOptions & { sheet?: string; xCol?: string | number; yCols?: Array<string | number>; columns?: Array<string | number>; limit?: number; legend?: Array<{ label: string; color: string }> }): this;
  codeFromFile(srcRef: string, opts?: ModuleCommonOptions & { lines?: string; lang?: string; title?: string; highlightLines?: string; lineNumbers?: boolean }): this;
  heading(text: string, opts?: ModuleCommonOptions & { level?: 1 | 2 | 3 | 4 }): this;
  paragraph(html: string, opts?: ModuleCommonOptions): this;
  list(items: string[], opts?: ModuleCommonOptions & { ordered?: boolean }): this;
  foot(html: string, opts?: ModuleCommonOptions): this;
  code(code: string, opts?: ModuleCommonOptions & { lang?: string; title?: string; highlightLines?: string; lineNumbers?: boolean }): this;
  quote(text: string, opts?: ModuleCommonOptions & { author?: string; role?: string; style?: 'accent' | 'centered' | 'card' }): this;
  callout(title: string, text: string, opts?: ModuleCommonOptions & { variant?: 'info' | 'success' | 'warning' | 'tip' }): this;
  agenda(opts?: ModuleCommonOptions & { mode?: 'auto' | 'semi' | 'manual'; title?: string; includeSlides?: boolean; items?: Array<{ title: string; sub?: string }> }): this;
  kpiCards(items: KpiItem[], opts?: ModuleCommonOptions & { columns?: number }): this;
  table(headers: string[], rows: Array<Array<string | number>>, opts?: ModuleCommonOptions & { refId?: string; highlightRow?: number; highlightCol?: number; autoBadges?: boolean; compact?: boolean }): this;
  balanceSheet(cfg: { title?: string; unit?: string; mode?: 'bars' | 'taccount'; aktivaTitle?: string; passivaTitle?: string; aktiva: BalanceSheetItem[]; passiva: BalanceSheetItem[]; ratios?: Array<{ label: string; value: string; tone?: string }> }, opts?: ModuleCommonOptions): this;
  pillars(items: PillarItem[], opts?: ModuleCommonOptions & { title?: string; columns?: 2 | 3 | 4 }): this;
  diagram(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  formula(cfg: string | Record<string, unknown>, opts?: ModuleCommonOptions): this;
  matrix(quadrants: Array<Record<string, unknown>>, opts?: ModuleCommonOptions & { title?: string; preset?: string; xAxis?: string }): this;
  chart(kind: ChartKind, cfg: Record<string, unknown>, opts?: ModuleCommonOptions & { legend?: Array<{ label: string; color: string }> }): this;
  barChart(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  hbarsChart(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  stackedBarChart(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  groupedBarsChart(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  lineChart(cfg: Record<string, unknown> & { lineStyle?: LineStyle; w?: number; smooth?: boolean }, opts?: ModuleCommonOptions): this;
  lineMultiChart(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  areaChart(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  comboChart(cfg: ComboChartConfig, opts?: ModuleCommonOptions): this;
  comboBarLineChart(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  donutChart(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  pieChart(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  waterfallChart(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  gaugeChart(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  xyPlot(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  radarChart(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  bubbleChart(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  bulletChart(cfg: Record<string, unknown>, opts?: ModuleCommonOptions): this;
  paramControls(params: Array<{ name: string; label?: string; min: number; max: number; step?: number; value: number }>, opts?: ModuleCommonOptions & { title?: string }): this;
  timeline(steps: Array<{ date: string; title: string; desc?: string; color?: string }>, opts?: ModuleCommonOptions & { title?: string; direction?: 'horizontal' | 'vertical' }): this;
  funnel(steps: Array<{ label: string; value: number; sub?: string; color?: string }>, opts?: ModuleCommonOptions & { title?: string; showRates?: boolean }): this;
  panel(title: string, buildFnOrModules: ((p: ModuleContainerBuilder) => void) | Array<Record<string, unknown>>, opts?: ModuleCommonOptions): this;
  grid2(
    left: ((c: ModuleContainerBuilder) => void) | { title?: string; modules?: Array<Record<string, unknown>>; build?: (c: ModuleContainerBuilder) => void },
    right: ((c: ModuleContainerBuilder) => void) | { title?: string; modules?: Array<Record<string, unknown>>; build?: (c: ModuleContainerBuilder) => void },
    opts?: ModuleCommonOptions
  ): this;
  compare(cfg: { leftTitle?: string; leftItems: string[]; rightTitle?: string; rightItems: string[]; leftTone?: string; rightTone?: string }, opts?: ModuleCommonOptions): this;
  pricing(tiers: Array<{ name: string; price: string; period?: string; badge?: string; featured?: boolean; features: string[]; cta?: string }>, opts?: ModuleCommonOptions): this;
  tags(items: Array<string | { label: string; tone?: string }>, opts?: ModuleCommonOptions & { title?: string; style?: 'pill' | 'card' | 'outline' }): this;
  image(src: string, opts?: ModuleCommonOptions & { alt?: string; caption?: string; badge?: string; badgeColor?: string; fit?: 'contain' | 'cover' }): this;
  video(src: string, opts?: ModuleCommonOptions & { poster?: string; caption?: string; autoplay?: boolean; loop?: boolean; muted?: boolean; controls?: boolean; startTime?: number; endTime?: number; fit?: 'contain' | 'cover'; rounded?: boolean }): this;
  qr(url: string, opts?: ModuleCommonOptions & { label?: string; color?: string; bg?: string }): this;
  stackRow(name: string, parts: Array<{ nm: string; v: number; color?: string }>, opts?: ModuleCommonOptions & { total?: number }): this;
  staircase(title: string, steps: Array<{ lbl: string; v: number }>, opts?: ModuleCommonOptions & { color?: string; total?: number }): this;
  stackCol(segs: Array<{ nm: string; v: number; color?: string }>, opts?: ModuleCommonOptions & { total?: number; height?: number }): this;
  stackLegend(segs: Array<{ nm: string; color: string }>, opts?: ModuleCommonOptions): this;
  icon(name: string, opts?: ModuleCommonOptions & { size?: number; strokeWidth?: number; bg?: string }): this;
  shape(kind: string, opts?: ModuleCommonOptions & { fill?: string; stroke?: string; strokeWidth?: number; radius?: number; text?: string; arrowHead?: string }): this;
  tabs(tabs: Array<{ label: string; content: string }>, opts?: ModuleCommonOptions & { activeIndex?: number; variant?: 'tabs' | 'pills' | 'accordion' }): this;
  poll(question: string, options: Array<string | { label: string; votes?: number }>, opts?: ModuleCommonOptions & { allowMultiple?: boolean; showResults?: boolean }): this;
  layout(presetId: LayoutPreset | 'canvas'): this;
  notes(markdown: string): this;
  transition(id: SlideTransition): this;
  centered(val?: boolean): this;
  countUp(val?: boolean): this;
  speaker(name: string, color?: string): this;
  background(bg: string | Record<string, unknown>): this;
  hidden(flag?: boolean): this;
  status(status: 'draft' | 'review' | 'approved' | 'final'): this;
}

export declare class TopicBuilder {
  slide(title: string, fn: (s: SlideBuilder) => void): this;
  slide(title: string, opts: SlideOptions, fn?: (s: SlideBuilder) => void): this;
  heroSlide(title: string, opts?: { kicker?: string; subtitle?: string; tags?: string[]; foot?: string; notes?: string; transition?: SlideTransition }): this;
  agendaSlide(title?: string, opts?: { mode?: 'auto' | 'semi' | 'manual'; heading?: string; includeSlides?: boolean; items?: Array<{ title: string; sub?: string }>; notes?: string; transition?: SlideTransition }): this;
  templateSlide(templateId: string, overrides?: { title?: string; notes?: string; transition?: SlideTransition }): this;
  importSlide(ref: string, overrides?: Record<string, unknown>): this;
}

export declare class DeckBuilder {
  brand(html: string): this;
  theme(presetIdOrObj: ThemePresetId | ThemeConfig, overrides?: ThemeConfig): this;
  transition(id: SlideTransition): this;
  master(cfg: MasterConfig): this;
  topic(name: string, fn: (t: TopicBuilder) => void): this;
  topic(name: string, opts: TopicOptions, fn?: (t: TopicBuilder) => void): this;
  importTopic(ref: string, overrides?: Record<string, unknown>): this;
  build(opts?: { mode?: 'repair' | 'strict'; applyAutoFixes?: boolean; baseDir?: string; resolveImports?: boolean }): BuildResult;
  toJSON(pretty?: boolean): string;
  save(filePath: string, opts?: { mode?: 'repair' | 'strict'; applyAutoFixes?: boolean; baseDir?: string; resolveImports?: boolean; preserveImports?: boolean }): BuildResult & { filePath: string };
  exportHtml(outFile: string, opts?: { title?: string }): { html: string; bytes: number; outFile?: string; score: number; repairs: RepairEntry[] };
  exportPdf(outFile: string, opts?: { title?: string; layout?: HandoutLayout; handout?: HandoutLayout; stepSlides?: boolean }): Promise<{ buffer: Buffer; bytes: number; pages: number; outFile?: string; score: number; repairs: RepairEntry[] }>;
  previewPngs(outDir?: string, opts?: { slides?: number[]; width?: number; height?: number; waitMs?: number; includeBase64?: boolean }): Promise<PreviewResult>;
}

export declare function createDeck(opts?: DeckOptions): DeckBuilder;
export declare const deck: typeof createDeck;

export declare const STAGE_W: number;
export declare const STAGE_H: number;
export declare const LAYOUT_PRESETS: Array<{ id: LayoutPreset; name: string; description: string }>;
export declare function resolveLayoutPresetId(raw?: string | null): LayoutPreset | null;
export declare function clampBoxToStage(box: Partial<EditorBox>, opts?: { centered?: boolean }): EditorBox;
export declare function applySemanticLayout<T extends Record<string, unknown>>(slide: T, presetOverride?: LayoutPreset | null): T;

export declare function normalizeSpec(rawInput: unknown, opts?: { mode?: 'repair' | 'strict'; applyAutoFixes?: boolean }): BuildResult;
export declare function validateAndLint(spec: unknown, opts?: { mode?: 'repair' | 'strict'; applyAutoFixes?: boolean }): BuildResult;
export declare function suggestClosest(raw: string, candidates: string[]): string | null;

export declare function getCatalog(): Record<string, unknown>;
export declare function getJsonSchema(opts?: { strict?: boolean }): Record<string, unknown>;
export declare function getSystemPrompt(opts?: { format?: 'sdk' | 'json'; compact?: boolean; language?: 'de' | 'en' }): string;

export declare function renderSlidePreviews(
  specOrPath: string | Record<string, unknown>,
  opts?: { outDir?: string; slides?: number[]; width?: number; height?: number; waitMs?: number; includeBase64?: boolean; title?: string }
): Promise<PreviewResult>;

export interface ResolvedImportRecord {
  kind: 'topic' | 'slide' | 'module' | 'data' | 'src';
  ref: string;
  file: string;
  fragment: string;
  count: number;
}

export declare function hasSpecImports(spec: unknown): boolean;
export declare function resolveSpecImports(
  rawSpec: Record<string, unknown>,
  opts?: { baseDir?: string; allowRoot?: string; allowRoots?: string[]; maxDepth?: number; inlineExternalAssets?: boolean; sourceFile?: string }
): { spec: Record<string, unknown>; resolvedImports: ResolvedImportRecord[]; warnings: string[] };
export declare function loadSpecFromFile(
  specPath: string,
  opts?: { resolveImports?: boolean; allowRoot?: string; allowRoots?: string[]; maxDepth?: number; inlineExternalAssets?: boolean }
): { spec: Record<string, unknown>; rawSpec: Record<string, unknown>; filePath: string; resolvedImports: ResolvedImportRecord[]; warnings: string[] };

export declare function extractZipEntries(rawBuf: Buffer | Uint8Array, opts?: { maxEntries?: number; maxTotalBytes?: number; maxEntryBytes?: number }): Map<string, Buffer>;
export declare function extractXlsxSheetTable(buffer: Buffer | Uint8Array, sheetRef?: string): { sheetName: string; headers: string[]; rows: string[][] };
export declare function parseXlsxBuffer(
  buffer: Buffer | Uint8Array,
  opts?: { filename?: string; title?: string; maxRowsPerSlide?: number }
): { ok: true; format: 'xlsx'; label: string; spec: Record<string, unknown>; sheets: Array<{ name: string; headers: string[]; rows: string[][]; totalRows: number }>; topicCount: number; slideCount: number; assetCount: number; summary: string };
export declare function parsePptxBuffer(
  buffer: Buffer | Uint8Array,
  opts?: { filename?: string; title?: string; onAsset?: (asset: { filename: string; mime: string; buffer: Buffer }) => string | null }
): { ok: true; format: 'pptx'; label: string; spec: Record<string, unknown>; topicCount: number; slideCount: number; assetCount: number; summary: string };
