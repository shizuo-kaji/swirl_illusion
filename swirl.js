(() => {
  'use strict';

  const scene = document.getElementById('scene');
  const ctx = scene.getContext('2d');
  const disc = document.createElement('canvas');
  const guideLayer = document.createElement('canvas');
  const play = document.getElementById('play');
  const guides = document.getElementById('guides');
  const viewer = document.getElementById('viewer');
  const expand = document.getElementById('expand');
  const languageButtons = document.querySelectorAll('[data-language]');
  const textLabels = Array.from(document.querySelectorAll('[data-en]'), element => ({
    element, ja: element.textContent, en: element.dataset.en
  }));
  const accessibleLabels = Array.from(document.querySelectorAll('[data-en-label]'), element => ({
    element, ja: element.getAttribute('aria-label'), en: element.dataset.enLabel
  }));
  const stateLabels = {
    ja: { play: '再生', pause: '一時停止', expand: '拡大', collapse: '縮小', circle: '円',
      ellipse: '楕円', eight: '8の字', point: '静止点', curve: 'リサージュ曲線' },
    en: { play: 'Play', pause: 'Pause', expand: 'Fullscreen', collapse: 'Exit fullscreen', circle: 'Circle',
      ellipse: 'Ellipse', eight: 'Figure eight', point: 'Point', curve: 'Lissajous curve' }
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const presets = {
    circle: { width: 1, ratio: 1 },
    ellipse: { width: 2, ratio: 1 },
    eight: { width: 1.8, ratio: 0.5 }
  };
  const sliders = {};
  const config = {};
  const presetButtons = document.querySelectorAll('[data-preset]');
  const patterns = document.querySelectorAll('input[name="pattern"]');
  const dark = '#22251f';
  const paper = '#fffdf4';
  const palettes = [[dark, paper], ['#2647b4', '#f5d747', '#ef92ab']];
  const tau = Math.PI * 2;
  let pattern = 0;
  let playing = !reducedMotion.matches;
  let frame = null;
  let previousTime = null;
  let phase = 0;
  let stageWidth = 0;
  let stageHeight = 0;
  let pixelRatio = 1;
  let discRadius = 0;
  let amplitudeX = 0;
  let amplitudeY = 0;
  let guideColor;

  function updateStateLabels() {
    const labels = stateLabels[document.documentElement.lang];
    let shape = 'curve';
    if (config.radius === 0) shape = 'point';
    else if (config.ratio === 1) shape = config.width === 1 ? 'circle' : 'ellipse';
    else if (config.ratio === 0.5) shape = 'eight';
    document.getElementById('shape-name').textContent = labels[shape];
    document.getElementById('expand-label').textContent = document.fullscreenElement === viewer ? labels.collapse : labels.expand;
    play.querySelector('[data-play-label]').textContent = playing ? labels.pause : labels.play;
  }

  function setLanguage(language) {
    document.documentElement.lang = language;
    for (const label of textLabels) label.element.textContent = label[language];
    for (const label of accessibleLabels) label.element.setAttribute('aria-label', label[language]);
    for (const button of languageButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.language === language));
    }
    updateStateLabels();
  }

  for (const button of languageButtons) {
    button.addEventListener('click', () => {
      const language = button.dataset.language;
      setLanguage(language);
      try { localStorage.setItem('swirl-language', language); } catch { /* Storage can be disabled. */ }
    });
  }

  if (document.fullscreenEnabled && viewer.requestFullscreen) {
    expand.hidden = false;
    expand.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement === viewer) await document.exitFullscreen();
        else await viewer.requestFullscreen();
      } catch { /* The browser may end a fullscreen transition itself. */ }
    });
    document.addEventListener('fullscreenchange', updateStateLabels);
  }

  // Paint the stationary pattern once, then translate the same image every frame.
  function buildDisc() {
    const size = Math.max(1, Math.ceil(2 * discRadius * pixelRatio));
    disc.width = disc.height = size + 2;
    const pen = disc.getContext('2d');
    const r = size / 2;
    const colors = palettes[Math.floor(pattern / 2)];
    const sectors = pattern % 2 === 0 ? 24 : 48;
    const step = tau / sectors;
    pen.translate(r + 1, r + 1);
    pen.beginPath();
    pen.arc(0, 0, r, 0, tau);
    pen.fillStyle = colors[1];
    pen.fill();
    for (let i = 0; i < sectors; i++) {
      if (i % colors.length === 1) continue;
      const angle = -Math.PI / 2 + (i - 0.5) * step;
      pen.beginPath();
      pen.moveTo(0, 0);
      pen.arc(0, 0, r, angle, angle + step);
      pen.closePath();
      pen.fillStyle = colors[i % colors.length];
      pen.fill();
    }
    pen.beginPath();
    pen.arc(0, 0, r - 0.35 * pixelRatio, 0, tau);
    pen.strokeStyle = 'rgba(255, 253, 244, .72)';
    pen.lineWidth = 0.7 * pixelRatio;
    pen.stroke();
  }

  function buildOrbit() {
    // A fractional ratio can yield thousands of segments. Rasterize the
    // static curve just once when its dimensions or visibility change.
    guideLayer.width = scene.width;
    guideLayer.height = scene.height;
    const pen = guideLayer.getContext('2d');
    pen.scale(pixelRatio, pixelRatio);
    pen.translate(stageWidth / 2, stageHeight / 2);
    pen.beginPath();
    // The ratio slider moves in tenths. Find the first whole number of
    // vertical cycles after which the horizontal oscillation also repeats.
    const tenths = Math.round(config.ratio * 10);
    const cycles = [1, 2, 5, 10].find(n => n * tenths % 10 === 0);
    const samples = Math.ceil(96 * cycles * Math.max(1, config.ratio));
    for (let i = 0; i < samples; i++) {
      const angle = tau * cycles * i / samples;
      const x = amplitudeX * Math.cos(config.ratio * angle);
      const y = amplitudeY * Math.sin(angle);
      if (i === 0) pen.moveTo(x, y);
      else pen.lineTo(x, y);
    }
    pen.closePath();
    pen.lineWidth = 3.2;
    pen.strokeStyle = 'rgba(17, 33, 52, .85)';
    pen.stroke();
    pen.lineWidth = 1.6;
    pen.strokeStyle = guideColor;
    pen.stroke();
  }

  function layout() {
    const bounds = scene.getBoundingClientRect();
    stageWidth = bounds.width;
    stageHeight = bounds.height;
    if (!stageWidth || !stageHeight) return;
    pixelRatio = window.devicePixelRatio || 1;
    scene.width = Math.round(stageWidth * pixelRatio);
    scene.height = Math.round(stageHeight * pixelRatio);
    const r = 112;
    const extentX = config.width * config.radius;
    const extentY = config.radius;
    const preferredScale = document.fullscreenElement?.contains(scene)
      ? Math.min(stageWidth, stageHeight) / 340 : 1;
    const scale = Math.max(0.01, Math.min(preferredScale,
      (stageWidth / 2 - 12) / (r + extentX),
      (stageHeight / 2 - 12) / (r + extentY)));
    discRadius = r * scale;
    amplitudeX = extentX * scale;
    amplitudeY = extentY * scale;
    guideColor = getComputedStyle(scene).getPropertyValue('--guide-color').trim() || '#78deee';
    buildDisc();
    if (guides.checked) buildOrbit();
    draw();
  }

  function mark(x, y, radius) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, tau);
    ctx.fillStyle = guideColor;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#16283b';
    ctx.stroke();
  }

  function draw() {
    if (!stageWidth || !stageHeight) return;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, stageWidth, stageHeight);
    ctx.translate(stageWidth / 2, stageHeight / 2);
    const x = amplitudeX * Math.cos(config.ratio * phase);
    const y = amplitudeY * Math.sin(phase);
    const side = 2 * discRadius * disc.width / (disc.width - 2);
    ctx.drawImage(disc, x - side / 2, y - side / 2, side, side);
    if (guides.checked) {
      ctx.drawImage(guideLayer, -stageWidth / 2, -stageHeight / 2, stageWidth, stageHeight);
      mark(x, y, 3.5);
      mark(x, y - discRadius * 0.78, 3.5);
    }
  }

  function tick(time) {
    frame = null;
    if (previousTime !== null) {
      // All supported ratios repeat within ten vertical cycles.
      phase = (phase + (time - previousTime) * config.speed * tau / 1000) % (10 * tau);
    }
    previousTime = time;
    draw();
    frame = requestAnimationFrame(tick);
  }

  function updatePlayback() {
    play.dataset.playing = String(playing);
    updateStateLabels();
    if (playing && !document.hidden && config.speed > 0 && config.radius > 0) {
      if (frame === null) {
        previousTime = null;
        frame = requestAnimationFrame(tick);
      }
    } else if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  }

  function syncSliders() {
    for (const [key, input] of Object.entries(sliders)) {
      config[key] = input.valueAsNumber;
      document.getElementById(key + '-value').textContent = config[key].toFixed(key === 'radius' ? 0 : 1);
      const percent = 100 * (config[key] - Number(input.min)) / (Number(input.max) - Number(input.min));
      input.style.setProperty('--fill', percent + '%');
    }
    for (const button of presetButtons) {
      const preset = presets[button.dataset.preset];
      const active = config.width === preset.width && config.ratio === preset.ratio;
      button.setAttribute('aria-pressed', String(active));
    }
    updateStateLabels();
    document.getElementById('ratio-readout').textContent = config.ratio + ' : 1';
  }

  for (const key of ['speed', 'radius', 'width', 'ratio']) {
    const input = document.getElementById(key);
    sliders[key] = input;
    input.addEventListener('input', () => {
      syncSliders();
      if (key !== 'speed') layout();
      updatePlayback();
    });
  }

  for (const button of presetButtons) {
    button.addEventListener('click', () => {
      const preset = presets[button.dataset.preset];
      sliders.width.value = preset.width;
      sliders.ratio.value = preset.ratio;
      syncSliders();
      layout();
    });
  }

  for (const radio of patterns) {
    if (radio.checked) pattern = Number(radio.value);
    radio.addEventListener('change', () => {
      if (radio.checked) {
        pattern = Number(radio.value);
        buildDisc();
        draw();
      }
    });
  }

  guides.addEventListener('change', () => {
    if (guides.checked) buildOrbit();
    draw();
  });

  play.addEventListener('click', () => {
    playing = !playing;
    updatePlayback();
  });

  document.getElementById('reset').addEventListener('click', () => {
    for (const input of Object.values(sliders)) input.value = input.defaultValue;
    for (const radio of patterns) {
      radio.checked = radio.defaultChecked;
      if (radio.checked) pattern = Number(radio.value);
    }
    guides.checked = guides.defaultChecked;
    phase = 0;
    syncSliders();
    layout();
    updatePlayback();
  });

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      playing = false;
      updatePlayback();
    }
  });
  document.addEventListener('visibilitychange', updatePlayback);
  new ResizeObserver(layout).observe(scene);
  window.addEventListener('resize', layout);

  syncSliders();
  let initialLanguage = 'ja';
  try {
    if (localStorage.getItem('swirl-language') === 'en') initialLanguage = 'en';
  } catch { /* The page also works without storage when opened from a file. */ }
  setLanguage(initialLanguage);
  layout();
  updatePlayback();
})();
