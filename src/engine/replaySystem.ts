export interface ReplayPlayerFrame {
  x: number;
  z: number;
  rotY: number;
  speed: number;
  hasBall: boolean;
  swingProgress: number;
  gkDive: number;
}

export interface ReplayFrame {
  time: number;
  ballX: number;
  ballY: number;
  ballZ: number;
  players: ReplayPlayerFrame[];
}

export interface HighlightClip {
  id: string;
  label: string;
  quarter: number;
  clockSec: number;
  frames: ReplayFrame[];
}

export class ReplayBuffer {
  private frames: ReplayFrame[] = [];
  private maxFrames = 360; // 12 seconds @ 30Hz
  private sampleAccum = 0;
  public highlights: HighlightClip[] = [];

  public record(dt: number, frame: ReplayFrame) {
    this.sampleAccum += dt;
    if (this.sampleAccum < 1 / 30) return;
    this.sampleAccum = 0;

    this.frames.push(frame);
    if (this.frames.length > this.maxFrames) {
      this.frames.shift();
    }
  }

  public getRecentFrames(seconds = 6): ReplayFrame[] {
    const count = Math.min(this.frames.length, Math.round(seconds * 30));
    return this.frames.slice(this.frames.length - count);
  }

  public saveHighlight(label: string, quarter: number, clockSec: number) {
    const clipFrames = this.getRecentFrames(5.5);
    if (clipFrames.length < 15) return;
    this.highlights.push({
      id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      label,
      quarter,
      clockSec,
      frames: clipFrames.map((f) => ({
        ...f,
        players: f.players.map((p) => ({ ...p })),
      })),
    });
    if (this.highlights.length > 8) {
      this.highlights.shift();
    }
  }

  public clear() {
    this.frames = [];
    this.highlights = [];
  }
}

/**
 * Exports the current WebGL canvas (or cropped 9:16 vertical social reel centered on screen)
 * as a downloadable WebM video clip with STICK branding overlay.
 */
export async function exportCanvasClip(
  sourceCanvas: HTMLCanvasElement,
  aspect: '16:9' | '9:16',
  durationMs = 3500
): Promise<Blob | null> {
  if (typeof MediaRecorder === 'undefined') return null;

  const outCanvas = document.createElement('canvas');
  if (aspect === '9:16') {
    outCanvas.width = 540;
    outCanvas.height = 960;
  } else {
    outCanvas.width = 1280;
    outCanvas.height = 720;
  }
  const ctx = outCanvas.getContext('2d');
  if (!ctx) return null;

  const stream = outCanvas.captureStream(30);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_500_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  let running = true;
  const drawFrame = () => {
    if (!running) return;
    const sw = sourceCanvas.width;
    const sh = sourceCanvas.height;
    if (aspect === '9:16') {
      const targetCropW = Math.min(sw, sh * (9 / 16));
      const sx = (sw - targetCropW) / 2;
      ctx.drawImage(sourceCanvas, sx, 0, targetCropW, sh, 0, 0, outCanvas.width, outCanvas.height);
    } else {
      ctx.drawImage(sourceCanvas, 0, 0, sw, sh, 0, 0, outCanvas.width, outCanvas.height);
    }

    // STICK watermark badge on exported reel
    ctx.fillStyle = 'rgba(11, 13, 18, 0.78)';
    ctx.fillRect(20, 20, 176, 44);
    ctx.fillStyle = '#3DFFB8';
    ctx.fillRect(20, 20, 6, 44);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 22px "Barlow Condensed", sans-serif';
    ctx.fillText('STICK  ·  HIGHLIGHT', 36, 49);

    requestAnimationFrame(drawFrame);
  };

  return new Promise((resolve) => {
    recorder.onstop = () => {
      running = false;
      resolve(new Blob(chunks, { type: 'video/webm' }));
    };
    recorder.start();
    drawFrame();
    setTimeout(() => {
      if (recorder.state !== 'inactive') recorder.stop();
    }, durationMs);
  });
}
