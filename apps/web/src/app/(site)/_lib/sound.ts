/** เสียงน้ำสังเคราะห์จากเสียงซ่า ไม่ต้องโหลดไฟล์ */
let playing: { context: AudioContext; volume: GainNode } | null = null;

function build() {
  const context = new AudioContext();
  const length = context.sampleRate * 6;
  const noise = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = noise.getChannelData(channel);
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = 0.97 * last + 0.03 * (Math.random() * 2 - 1);
      data[i] = last * 5;
    }
  }
  const volume = context.createGain();
  volume.gain.value = 0;
  volume.connect(context.destination);
  // สามย่านเสียง แต่ละย่านดังเบาไม่พร้อมกัน ฟังเหมือนน้ำไหล
  const bands = [
    { frequency: 420, q: 0.7, gain: 0.5, sway: 0.11 },
    { frequency: 1300, q: 0.9, gain: 0.28, sway: 0.23 },
    { frequency: 3200, q: 0.6, gain: 0.12, sway: 0.37 },
  ];
  bands.forEach((band, i) => {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.playbackRate.value = 1 + i * 0.13;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = band.frequency;
    filter.Q.value = band.q;
    const gain = context.createGain();
    gain.gain.value = band.gain;
    const sway = context.createOscillator();
    sway.frequency.value = band.sway;
    const depth = context.createGain();
    depth.gain.value = band.gain * 0.35;
    sway.connect(depth).connect(gain.gain);
    source.connect(filter).connect(gain).connect(volume);
    source.start();
    sway.start();
  });
  return { context, volume };
}

export function streamSound(on: boolean) {
  if (!playing && !on) return;
  playing ??= build();
  void playing.context.resume();
  playing.volume.gain.setTargetAtTime(on ? 0.55 : 0, playing.context.currentTime, 0.8);
}
