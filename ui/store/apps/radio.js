import { actionButton } from '../../components/markup.js';
import { icon } from '../../scripts/icons.js';

const source = new URL('../../assets/media-night.ogg', import.meta.url).href;
const bars = 48;

export function render() {
  return `<section class="utility-panel store-panel radio-app" aria-label="Night Radio">
    <div class="radio-header">
      <span class="radio-dial" aria-hidden="true">${icon('radio')}</span>
      <div>
        <p class="hero-label"><span></span> <b data-radio-state>Ready</b></p>
        <h2 class="radio-station">Control FM 88.4</h2>
        <p class="panel-note">Late Night · Ambient</p>
      </div>
    </div>
    <canvas class="radio-visualizer" width="960" height="220" aria-hidden="true"></canvas>
    <div class="action-row" data-focus-row>
      ${actionButton('radio-toggle', 'toggle', 'Play', 'play', true, 'data-initial-focus data-remote="playPause"')}
      ${actionButton('radio-mute', 'mute', 'Mute', 'audio', false, 'aria-pressed="false"')}
      <span class="radio-volume" data-radio-volume></span>
    </div>
    <p class="panel-note">Volume follows Control OS. Use + and − to adjust it.</p>
    <audio preload="none" loop></audio>
  </section>`;
}

export function mount({ root, on, store, signal, notify }) {
  const audio = root.querySelector('audio');
  const canvas = root.querySelector('canvas');
  const context = canvas.getContext('2d');
  const toggle = root.querySelector('[data-action="radio-toggle"]');
  const mute = root.querySelector('[data-action="radio-mute"]');
  const stateLabel = root.querySelector('[data-radio-state]');
  const volumeLabel = root.querySelector('[data-radio-volume]');
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#e3ff9a';
  let audioContext;
  let analyser;
  let samples;
  let frame;
  let objectURL;
  let loading;

  function setButton(button, title, glyph) {
    button.querySelector('span').textContent = title;
    button.querySelector('.icon').outerHTML = icon(glyph);
  }

  function syncSettings() {
    const { volume, muted } = store.get().settings;
    audio.volume = volume / 100;
    audio.muted = muted;
    volumeLabel.textContent = muted ? 'Muted' : `Volume ${volume}%`;
    mute.setAttribute('aria-pressed', String(muted));
    setButton(mute, muted ? 'Unmute' : 'Mute', muted ? 'close' : 'audio');
  }

  function draw(time = 0) {
    const width = canvas.width;
    const height = canvas.height;
    context.clearRect(0, 0, width, height);
    const gap = 6;
    const barWidth = (width - gap * (bars - 1)) / bars;
    if (analyser && !audio.paused) analyser.getByteFrequencyData(samples);
    for (let index = 0; index < bars; index += 1) {
      let level;
      // Spread the bars across the lower frequencies, where most of the station's sound sits.
      if (analyser && !audio.paused) {
        const energy = (samples[2 + Math.floor((index / bars) ** 1.25 * 56)] / 255) ** 0.75;
        level = Math.max(energy, 0.06 + 0.05 * Math.sin(time / 380 + index * 0.7));
      } else if (!audio.paused) level = 0.25 + 0.2 * Math.sin(time / 260 + index * 0.6) * Math.sin(time / 610 + index);
      else level = 0.04 + 0.03 * Math.sin(index * 0.9);
      const barHeight = Math.max(4, level * height);
      context.globalAlpha = 0.35 + 0.65 * level;
      context.fillStyle = accent;
      context.beginPath();
      context.roundRect(index * (barWidth + gap), height - barHeight, barWidth, barHeight, 3);
      context.fill();
    }
    context.globalAlpha = 1;
    frame = requestAnimationFrame(draw);
  }

  async function prepare() {
    if (audio.src) return true;
    // Buffer the bundled sample so playback works on basic preview servers.
    const response = await fetch(source, { signal });
    if (!response.ok) throw new Error('Station unavailable');
    objectURL = URL.createObjectURL(await response.blob());
    audio.src = objectURL;
    return true;
  }

  function connectAnalyser() {
    if (audioContext || !globalThis.AudioContext) return;
    try {
      audioContext = new AudioContext();
      const node = audioContext.createMediaElementSource(audio);
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 1024;
      samples = new Uint8Array(analyser.frequencyBinCount);
      node.connect(analyser);
      analyser.connect(audioContext.destination);
    } catch {
      analyser = null;
    }
  }

  async function play() {
    if (loading) return;
    loading = true;
    stateLabel.textContent = 'Tuning';
    try {
      await prepare();
      connectAnalyser();
      await audioContext?.resume();
      await audio.play();
    } catch {
      if (signal.aborted) return;
      stateLabel.textContent = 'Unavailable';
      notify('Night Radio is unavailable', { detail: 'The station could not be played.', icon: 'radio', key: 'radio' });
    } finally {
      loading = false;
    }
  }

  on(audio, 'play', () => {
    stateLabel.textContent = 'On air';
    setButton(toggle, 'Pause', 'pause');
  });
  on(audio, 'pause', () => {
    stateLabel.textContent = 'Paused';
    setButton(toggle, 'Play', 'play');
  });
  on(toggle, 'click', () => (audio.paused ? void play() : audio.pause()));
  on(mute, 'click', () => {
    store.updateSettings({ muted: !store.get().settings.muted });
  });

  const unsubscribe = store.subscribe((next, previous) => {
    if (next.settings !== previous.settings) syncSettings();
  });

  syncSettings();
  frame = requestAnimationFrame(draw);
  return {
    pause: () => audio.pause(),
    unmount() {
      unsubscribe();
      cancelAnimationFrame(frame);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      if (objectURL) URL.revokeObjectURL(objectURL);
      void audioContext?.close();
    },
  };
}
