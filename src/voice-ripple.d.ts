export type Palette = "pearl" | "rose" | "ink" | (string & {});
export interface Params { speed: number; wave: number; spread: number; front: number; back: number; fade: number; bend: number; dimple: number; dimpleR: number; light: number; cell: number; glowR: number; glowVoice: number }
export interface Look { palette?: Palette; params?: Partial<Params> }
export interface Options extends Look {
  /** Only for a canvas target: what it shows. */
  picture?: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement | ImageBitmap | null;
  /** false for silence, or your own sounds by name, each a web address. */
  sound?: boolean | Record<string, string>;
  /** false to leave out press and hold, and call press() and release() yourself. */
  hold?: boolean;
  /** Your own level, 0 to 1, given the seconds since the press. Used while the microphone is off. */
  voice?: ((seconds: number) => number) | null;
  /** How the element becomes a picture. */
  snapshot?: (element: HTMLElement) => Promise<HTMLCanvasElement>;
  zIndex?: number;
  onstart?: () => void;
  /** The hold ended. blob is null while the microphone is off. */
  onnote?: (note: { blob: Blob | null; seconds: number }) => void;
}
export interface VoiceRipple {
  press(x?: number, y?: number): void;
  release(): void;
  /** Asks for the microphone. Rejects if the visitor says no. */
  listen(): Promise<void>;
  unlisten(): void;
  readonly listening: boolean;
  set(look: Look & { sound?: boolean; picture?: Options["picture"] }): void;
  destroy(): void;
}
/** null where there is no WebGL 2. */
export function voiceRipple(target: HTMLElement, options?: Options): VoiceRipple | null;
export function demoVoice(seconds: number): number;
export const PALETTES: Record<string, [number, number, number][]>;
export const PARAMS: Params;
export const RIPPLE_GLSL: string;
export class Ripple {
  constructor(look?: Look);
  touch(t: number, x: number, y: number): void; lift(t: number): void; press(t: number, x: number, y: number): void;
  voice(t: number, level: number): void; release(t: number): void; done(t: number): boolean; level(t: number): number;
  uniforms(t: number): { rings: Float32Array; count: number; origin: number[]; press: number; glow: number; level: number; time: number };
}
