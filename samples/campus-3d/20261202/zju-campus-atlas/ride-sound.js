// A rim knock, a breath and a brass bell belong to the bike, not to an overlay.
// Four reusable oscillators and one filtered air loop; no media request on first use.
export class RideSound {
  unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!this.context || this.context.state === "closed") {
      const ctx = this.context = new Audio();
      const makeVoice = type => {
        const oscillator = ctx.createOscillator(), gain = ctx.createGain();
        oscillator.type = type;
        gain.gain.value = 0;
        oscillator.connect(gain).connect(ctx.destination);
        oscillator.start();
        return {pitch: oscillator.frequency, volume: gain.gain};
      };
      this.front = makeVoice("triangle");
      this.rear = makeVoice("triangle");
      this.brass = makeVoice("sine");
      this.partial = makeVoice("sine");
      const air = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .35), ctx.sampleRate);
      const samples = air.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      filter.type = "bandpass";
      filter.Q.value = .78;
      gain.gain.value = 0;
      source.buffer = air;
      source.loop = true;
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
      this.air = {pitch: filter.frequency, volume: gain.gain};
    }
    if (this.context.state === "suspended" || this.context.state === "interrupted")
      this.context.resume().catch(() => {}); // The browser can keep a tab silent.
  }
  pulse(voice, hz, endHz, level, attack, decay) {
    const ctx = this.context;
    if (ctx?.state !== "running") return;
    const t = ctx.currentTime, end = t + attack + decay;
    const {pitch, volume} = voice;
    pitch.cancelScheduledValues(t);
    pitch.setValueAtTime(hz, t);
    pitch.exponentialRampToValueAtTime(endHz, end);
    volume.cancelScheduledValues(t);
    volume.setTargetAtTime(0, t, .001);
    volume.setValueAtTime(.0001, t + .003);
    volume.linearRampToValueAtTime(level, t + .003 + attack);
    volume.exponentialRampToValueAtTime(.0001, end);
    volume.setValueAtTime(0, end + .001);
  }
  tyre(axle, standing) {
    const front = axle === 0, level = standing ? .44 : 1;
    this.pulse(front ? this.front : this.rear, front ? 174 : 133, front ? 62 : 45,
      (front ? .16 : .21) * level, .004, front ? .085 : .12);
    this.pulse(this.air, front ? 2400 : 1650, 610, .17 * level, .002, .046);
  }
  action(action, streak) {
    // A pentatonic phrase changes the object's own timbre; no separate victory tune.
    const degree = [0, 2, 4, 7, 9][Math.min(4, Math.max(0, streak - 1))];
    const pitch = 2 ** (degree / 12);
    if (action === "bell") {
      this.pulse(this.brass, 880*pitch, 878*pitch, .115, .003, .44);
      this.pulse(this.partial, 2232*pitch, 2208*pitch, .043, .002, .17);
    } else {
      this.pulse(this.air, 690*pitch, 2350*pitch, .34, .048, .23);
      this.pulse(this.partial, 440*pitch, 455*pitch, .038, .072, .18);
    }
  }
  dispose() {
    if (this.context && this.context.state !== "closed") this.context.close();
  }
}
