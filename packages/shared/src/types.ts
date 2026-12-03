/**
 * Core document model shared by every ADI package.
 *
 * A Design is either a `graphic` (vector composition made of artboards and
 * elements) or a `ui` design (screens made of typed blocks that render to
 * real React + Tailwind). Both are plain JSON so agents can read, diff and
 * patch individual nodes instead of regenerating a whole design.
 */

// ---------- paint ----------
export interface GradientStop { offset: number; color: string; opacity?: number }
export interface LinearGradient { type: 'linear'; angle: number; stops: GradientStop[] }
export interface RadialGradient { type: 'radial'; cx?: number; cy?: number; r?: number; stops: GradientStop[] }
export type Fill = string | LinearGradient | RadialGradient;

export interface Shadow { x: number; y: number; blur: number; color: string; opacity?: number }
export interface FadeMask { type: 'fade'; angle: number; from?: number; to?: number }

// ---------- elements ----------
export type ElementRole =
  | 'background' | 'headline' | 'subheadline' | 'body' | 'eyebrow' | 'cta' | 'brand'
  | 'footer' | 'image' | 'decoration' | 'logo-mark' | 'stat' | 'label';

export interface BaseElement {
  id: string;
  name?: string;
  role?: ElementRole;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  opacity?: number;
  visible?: boolean;
  locked?: boolean;
  shadow?: Shadow;
  blur?: number;
  blend?: 'normal' | 'multiply' | 'screen' | 'overlay' | 'soft-light';
  mask?: FadeMask;
}

export interface RectElement extends BaseElement {
  type: 'rect';
  fill?: Fill;
  stroke?: string;
  strokeWidth?: number;
  strokeDash?: number[];
  radius?: number | [number, number, number, number];
}
export interface EllipseElement extends BaseElement {
  type: 'ellipse';
  fill?: Fill;
  stroke?: string;
  strokeWidth?: number;
}
export interface LineElement extends BaseElement {
  type: 'line';
  /** Line runs from (x,y) to (x+width, y+height). */
  stroke: string;
  strokeWidth: number;
  strokeDash?: number[];
  cap?: 'butt' | 'round' | 'square';
}
export interface PathElement extends BaseElement {
  type: 'path';
  /** SVG path data expressed in the `viewBox` coordinate space; scaled into the element box. */
  d: string;
  viewBox: [number, number];
  fill?: Fill;
  stroke?: string;
  strokeWidth?: number;
  fillRule?: 'nonzero' | 'evenodd';
}
export interface TextElement extends BaseElement {
  type: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight?: number;
  italic?: boolean;
  fill?: Fill;
  align?: 'left' | 'center' | 'right';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  lineHeight?: number;
  letterSpacing?: number;
  textTransform?: 'none' | 'uppercase' | 'lowercase';
  /** `shrink` reduces fontSize until the text fits the box; `none` keeps fontSize. */
  fit?: 'none' | 'shrink';
  stroke?: string;
  strokeWidth?: number;
}
export interface ImageElement extends BaseElement {
  type: 'image';
  /** Asset id (resolved by the renderer) or a data:/https: URL. */
  src: string;
  fit?: 'cover' | 'contain' | 'fill';
  /** Focal point 0..1 used when cropping with `cover`. */
  focus?: { x: number; y: number };
  radius?: number;
  clip?: 'none' | 'ellipse';
  stroke?: string;
  strokeWidth?: number;
}
export interface IconElement extends BaseElement {
  type: 'icon';
  /** Lucide icon name, e.g. `sparkles`, `arrow-right`. */
  icon: string;
  color?: string;
  strokeWidth?: number;
}
export interface PatternElement extends BaseElement {
  type: 'pattern';
  pattern: 'dots' | 'grid' | 'lines' | 'diagonal' | 'cross' | 'waves' | 'grain' | 'rings' | 'checker';
  color?: string;
  /** Cell size in px. */
  scale?: number;
  weight?: number;
  radius?: number;
}
export interface GroupElement extends BaseElement {
  type: 'group';
  /** Children use absolute artboard coordinates; the group box is their union. */
  children: DesignElement[];
  /** Optional clipping rectangle (absolute coordinates). */
  clip?: { x: number; y: number; width: number; height: number; radius?: number };
}
export type DesignElement =
  | RectElement | EllipseElement | LineElement | PathElement | TextElement
  | ImageElement | IconElement | PatternElement | GroupElement;
export type ElementType = DesignElement['type'];

export interface Artboard {
  id: string;
  name: string;
  width: number;
  height: number;
  background: Fill;
  elements: DesignElement[];
}

// ---------- theme / design system ----------
export interface ThemeColors {
  bg: string;        // page background
  surface: string;   // cards, raised areas
  surface2: string;  // subtle alternate surface
  ink: string;       // primary text
  muted: string;     // secondary text
  line: string;      // borders
  brand: string;     // primary action / identity colour
  onBrand: string;   // text on brand
  accent: string;    // secondary highlight
  onAccent: string;
  success: string;
  warning: string;
  danger: string;
}
export interface Theme {
  name: string;
  dark: boolean;
  colors: ThemeColors;
  fonts: { display: string; body: string; mono: string; displayWeight: number; displayTracking: number; displayCase?: 'none' | 'uppercase' };
  radius: number;          // base corner radius in px
  density: 'compact' | 'comfortable' | 'spacious';
  decoration: 'minimal' | 'geometric' | 'organic' | 'grid' | 'grain';
  keywords: string[];
}

// ---------- graphic documents ----------
export interface GraphicContent {
  headline?: string;
  subheadline?: string;
  body?: string;
  eyebrow?: string;
  cta?: string;
  brand?: string;
  footer?: string;
  stat?: string;
  bullets?: string[];
  date?: string;
  url?: string;
}
export interface GraphicMeta {
  type: string;
  recipe?: string;
  description?: string;
  style?: string;
  seed?: number;
  variant?: number;
  content?: GraphicContent;
  imageAssetId?: string;
  /** True once an agent or human has edited elements by hand. */
  edited?: boolean;
}
export interface GraphicDoc {
  kind: 'graphic';
  theme: Theme;
  artboards: Artboard[];
  meta: GraphicMeta;
}

// ---------- UI documents ----------
export interface UIBlock {
  id: string;
  /** Block type, e.g. `hero`, `features`, `pricing`, `m.balance`, `d.stats`. */
  type: string;
  variant?: string;
  props: Record<string, unknown>;
}
export interface UIScreen {
  id: string;
  name: string;
  /** `page` = scrolling website, `dashboard` = app shell, `mobile` = phone screen. */
  layout: 'page' | 'dashboard' | 'mobile';
  blocks: UIBlock[];
  /** Layout-level props (dashboard nav, mobile tab bar, …). */
  shell?: Record<string, unknown>;
}
export interface UIDoc {
  kind: 'ui';
  platform: 'web' | 'ios' | 'android';
  theme: Theme;
  screens: UIScreen[];
  meta: { type: string; description?: string; style?: string; brand?: string; seed?: number; responsive?: boolean };
}

export type DesignDoc = GraphicDoc | UIDoc;

export interface Design {
  id: string;
  projectId: string;
  name: string;
  kind: 'graphic' | 'ui';
  type: string;
  doc: DesignDoc;
  version: number;
  /** Highest stored version (differs from `version` after undo). */
  headVersion: number;
  createdAt: string;
  updatedAt: string;
}

// ---------- inspection ----------
export type IssueSeverity = 'error' | 'warning' | 'info';
export interface InspectionIssue {
  code: string;
  severity: IssueSeverity;
  message: string;
  elementId?: string;
  artboardId?: string;
  screenId?: string;
  viewport?: string;
  /** Human-readable suggested correction. */
  suggestion?: string;
  /** Ready-to-apply edit operations (pass to edit_graphic / edit_ui_component). */
  fix?: Record<string, unknown>[];
  data?: Record<string, unknown>;
}
export interface InspectionReport {
  designId?: string;
  score: number; // 0..100
  passed: boolean;
  summary: string;
  counts: Record<IssueSeverity, number>;
  issues: InspectionIssue[];
  checked: string[];
}

// ---------- assets / tasks ----------
export interface Asset {
  id: string;
  projectId: string;
  name: string;
  kind: 'image' | 'svg' | 'font' | 'render' | 'export';
  mime: string;
  size: number;
  width?: number;
  height?: number;
  tags: string[];
  storageKey: string;
  source: 'upload' | 'import' | 'generated' | 'render' | 'export';
  createdAt: string;
  url?: string;
}
export type TaskStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
export interface Task {
  id: string;
  projectId: string;
  tool: string;
  status: TaskStatus;
  progress: number;
  message?: string;
  input?: unknown;
  result?: unknown;
  error?: { code: string; message: string; hint?: string };
  designId?: string;
  createdAt: string;
  updatedAt: string;
}
export interface Project { id: string; name: string; description?: string; createdAt: string }

export interface Viewport { width: number; height: number; name?: string; deviceScaleFactor?: number }
export const VIEWPORTS: Record<string, Viewport> = {
  desktop: { name: 'desktop', width: 1440, height: 900 },
  laptop: { name: 'laptop', width: 1280, height: 800 },
  tablet: { name: 'tablet', width: 834, height: 1112 },
  mobile: { name: 'mobile', width: 390, height: 844, deviceScaleFactor: 2 },
};
