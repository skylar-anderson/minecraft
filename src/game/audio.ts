const SOUND_URLS = {
  strike: new URL("../../strike.wav", import.meta.url).href,
  mined: new URL("../../mined.wav", import.meta.url).href,
  place: new URL("../../place.wav", import.meta.url).href,
} as const;

export type SoundName = keyof typeof SOUND_URLS;

interface PlayOptions {
  volume?: number;
  playbackRate?: number;
  playbackRateJitter?: number;
}

export class GameAudio {
  private context: AudioContext | null = null;
  private readonly fetchJobs = new Map<SoundName, Promise<ArrayBuffer>>();
  private readonly decodeJobs = new Map<SoundName, Promise<AudioBuffer>>();
  private readonly buffers = new Map<SoundName, AudioBuffer>();

  constructor() {
    for (const sound of Object.keys(SOUND_URLS) as SoundName[]) {
      this.fetchJobs.set(sound, this.fetchArrayBuffer(sound));
    }
  }

  async unlock(): Promise<void> {
    const context = this.ensureContext();

    if (context.state === "suspended") {
      await context.resume();
    }

    for (const sound of Object.keys(SOUND_URLS) as SoundName[]) {
      void this.ensureBuffer(sound);
    }
  }

  play(sound: SoundName, options: PlayOptions = {}): void {
    const context = this.ensureContext();

    if (context.state !== "running") {
      void this.ensureBuffer(sound);
      return;
    }

    const buffer = this.buffers.get(sound);

    if (!buffer) {
      void this.ensureBuffer(sound);
      return;
    }

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = withJitter(
      options.playbackRate ?? 1,
      options.playbackRateJitter ?? 0,
    );

    const gainNode = context.createGain();
    gainNode.gain.value = options.volume ?? 1;

    source.connect(gainNode);
    gainNode.connect(context.destination);
    source.start();
    source.addEventListener("ended", () => {
      source.disconnect();
      gainNode.disconnect();
    });
  }

  dispose(): void {
    if (this.context) {
      void this.context.close();
      this.context = null;
    }
  }

  private ensureContext(): AudioContext {
    if (!this.context) {
      this.context = new AudioContext();
    }

    return this.context;
  }

  private fetchArrayBuffer(sound: SoundName): Promise<ArrayBuffer> {
    return fetch(SOUND_URLS[sound]).then(async (response) => {
      if (!response.ok) {
        throw new Error(`Failed to load sound asset: ${sound}`);
      }

      return response.arrayBuffer();
    });
  }

  private ensureBuffer(sound: SoundName): Promise<AudioBuffer> {
    const existingBuffer = this.buffers.get(sound);

    if (existingBuffer) {
      return Promise.resolve(existingBuffer);
    }

    const inFlight = this.decodeJobs.get(sound);

    if (inFlight) {
      return inFlight;
    }

    const context = this.ensureContext();
    const job = (async () => {
      const data = await this.fetchJobs.get(sound)!;
      const buffer = await context.decodeAudioData(data.slice(0));
      this.buffers.set(sound, buffer);
      return buffer;
    })();

    this.decodeJobs.set(sound, job);
    job.finally(() => {
      this.decodeJobs.delete(sound);
    });

    return job;
  }
}

function withJitter(value: number, jitter: number): number {
  if (jitter <= 0) {
    return value;
  }

  const delta = (Math.random() * 2 - 1) * jitter;
  return value + delta;
}
