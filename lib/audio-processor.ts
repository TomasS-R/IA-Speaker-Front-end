export class AudioProcessor {
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private microphone: MediaStreamAudioSourceNode | null = null;
  private highPassFilter: BiquadFilterNode | null = null;
  private dataArray: Uint8Array | null = null;
  private frequencyData: Uint8Array | null = null;
  private stream: MediaStream | null = null;

  async initialize(): Promise<void> {
    try {
      // Request microphone access with voice-focused settings
      this.stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        } 
      });

      // Create audio context
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      
      // Create high-pass filter to focus on voice frequencies (85-8000 Hz)
      this.highPassFilter = this.audioContext.createBiquadFilter();
      this.highPassFilter.type = 'highpass';
      this.highPassFilter.frequency.value = 85; // Cut below voice range
      this.highPassFilter.Q.value = 1;
      
      // Create analyser node with reduced sensitivity
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 1024; // Balanced resolution
      this.analyser.smoothingTimeConstant = 0.8; // More smoothing for stability
      this.analyser.minDecibels = -90;
      this.analyser.maxDecibels = -10;

      // Connect microphone through filter to analyser
      this.microphone = this.audioContext.createMediaStreamSource(this.stream);
      this.microphone.connect(this.highPassFilter);
      this.highPassFilter.connect(this.analyser);

      // Initialize data arrays
      const bufferLength = this.analyser.frequencyBinCount;
      this.dataArray = new Uint8Array(bufferLength);
      this.frequencyData = new Uint8Array(bufferLength);
    } catch (error) {
      console.error('[v0] Error initializing audio:', error);
      throw error;
    }
  }

  getFrequencyData(): Uint8Array | null {
    if (!this.analyser || !this.frequencyData) return null;
    this.analyser.getByteFrequencyData(this.frequencyData);
    return this.frequencyData;
  }

  getTimeData(): Uint8Array | null {
    if (!this.analyser || !this.dataArray) return null;
    this.analyser.getByteTimeDomainData(this.dataArray);
    return this.dataArray;
  }

  getAverageVolume(): number {
    const data = this.getFrequencyData();
    if (!data) return 0;
    
    const sum = data.reduce((acc, val) => acc + val, 0);
    return sum / data.length / 255; // Normalize to 0-1
  }

  dispose(): void {
    if (this.microphone) {
      this.microphone.disconnect();
      this.microphone = null;
    }
    
    if (this.highPassFilter) {
      this.highPassFilter.disconnect();
      this.highPassFilter = null;
    }
    
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    
    this.analyser = null;
    this.dataArray = null;
    this.frequencyData = null;
  }
}
