// Modern Audio Player
// No jQuery, ES6+, modern browsers only

'use strict';

// Utility functions for DOM manipulation
const $ = (selector, context = document) => context.querySelector(selector);
const $$ = (selector, context = document) => [...context.querySelectorAll(selector)];

// Utility for fade effects
const fadeOut = (element, duration = 500) => {
  element.style.transition = `opacity ${duration}ms`;
  element.style.opacity = '0';
  setTimeout(() => element.style.display = 'none', duration);
};

const fadeIn = (element, duration = 500) => {
  element.style.display = '';
  element.style.opacity = '0';
  setTimeout(() => element.style.opacity = '1', 10);
};

const toggle = (element, prop = 'display') => {
  if (prop === 'display') {
    element.style.display = element.style.display === 'none' ? '' : 'none';
  }
};

// Load external HTML content
const loadHTML = async (url) => {
  const response = await fetch(url);
  return await response.text();
};

// Preload images
const preloadImages = (images, onProgress) => {
  let loaded = 0;
  const total = images.length;

  return Promise.all(images.map(src =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        loaded++;
        onProgress && onProgress(loaded / total * 100);
        resolve(img);
      };
      img.onerror = reject;
      img.src = src;
    })
  ));
};

// Initialize before DOM ready
const menu2 = $('#menu-2');
const playlist = $('#playlist');
const loader = $('#loader');

menu2.style.display = 'none';
playlist.style.display = 'none';

// Load about page
(async () => {
  const aboutContainer = $('.about-container');
  const aboutHTML = await loadHTML('about.html');
  aboutContainer.innerHTML = aboutHTML;

  $('#about').style.display = 'none';

  $('.about-close')?.addEventListener('mouseenter', () => {
    toggle($('#about'));
  });
})();

// Preload background and covers
const preloadPlayerImages = async () => {
  const allImages = [
    ...covers.map(c => data.pathToCovers + c),
    ...(!data.coverIsAlsoBackground ? bg.map(b => data.pathToBg + b) : [])
  ];

  const progressBar = $('.loading-progress');

  try {
    await preloadImages(allImages, (progress) => {
      progressBar.style.width = `${progress}%`;
    });

    setTimeout(() => fadeOut(loader, 500), 200);
  } catch (error) {
    console.error('Image preload failed:', error);
    setTimeout(() => fadeOut(loader, 500), 200);
  }
};

// Check if Chrome or Firefox (skip preload optimization)
const isModernBrowser = /firefox|chrome/i.test(navigator.userAgent);
if (isModernBrowser) {
  setTimeout(() => fadeOut(loader, 500), 200);
} else {
  preloadPlayerImages();
}

// Main player class
class AudioPlayer {
  constructor(config, trackList, coverList, bgList) {
    this.config = config;
    this.tracks = trackList;
    this.covers = coverList;
    this.backgrounds = bgList;

    // State
    this.currentTrack = 0;
    this.isPlaying = false;
    this.isRandom = config.randomByDefault;
    this.isMuted = false;
    this.menuIsOpen = false;
    this.seeking = false;
    this.firstLoad = true;

    // Create audio element
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.audio.controls = false;

    // Animation context
    this.analyser = null;
  }

  init() {
    this.buildPlaylist();
    this.applyStyles();
    this.setupEventListeners();
    this.loadTrack(this.currentTrack);

    // Check URL hash for track selection
    this.checkUrlHash();

    // Initialize background
    if (!this.config.animation) {
      this.updateBackground();
    } else {
      this.initAnimation();
    }

    // Autoplay if configured
    if (this.config.autoplay) {
      this.play();
    }

    this.updateUI();
  }

  buildPlaylist() {
    const playlistHolder = $('#playlist-holder');

    this.tracks.forEach((track, index) => {
      const trackName = this.config.fileNameIsTrackName ? track : trackNames[index];
      const coverPath = this.config.pathToCovers + this.covers[index];

      const trackHTML = `
        <div class="spacer-30"></div>
        <div class="track centered track-${index}" data-track="${index}">
          <div class="row">
            <div class="col-33">
              <div class="track-img">
                <img src="${coverPath}" alt="${track}">
              </div>
            </div>
            <div class="col-66">
              <div class="track-text">
                <p>${trackName}</p>
              </div>
            </div>
          </div>
        </div>
      `;

      playlistHolder.insertAdjacentHTML('beforeend', trackHTML);
    });
  }

  applyStyles() {
    const isMobile = window.innerWidth <= this.config.phoneBreakpoint;
    const fontSize = isMobile ? this.config.fontSizePhone : this.config.fontSizeDesktop;

    // Track text styles
    $$('.track-text p').forEach(el => {
      el.style.fontSize = `${fontSize}px`;
      el.style.color = this.config.fontColor;
    });

    // Text background
    if (this.config.textBackground) {
      $$('.track-text').forEach(el => el.classList.add('with-background'));
      $$('p').forEach(el => {
        el.style.background = this.config.textBackgroundColor;
        el.style.padding = this.config.textBackgroundPadding;
      });
    }

    // Menu styles
    const menuBg = this.config.rgbaColors
      ? `rgba(${this.config.menuColor}, ${this.config.menuOpacity})`
      : this.config.menuColor;
    $('#menu').style.background = menuBg;

    const menu2Bg = this.config.rgbaColors
      ? `rgba(${this.config.secondMenuColor}, ${this.config.secondMenuOpacity})`
      : this.config.secondMenuColor;
    $('#menu-2').style.background = menu2Bg;

    // Menu padding
    if (this.config.menuPadding > 1) {
      $$('#menu, #menu-2, #playlist, #about').forEach(el => {
        el.classList.add(`padding-${this.config.menuPadding}`);
      });
    }

    // Playlist background
    if (this.config.playlistBackground) {
      $('#playlist').style.background = this.config.playlistBackgroundColor;
    }

    // Progress bar styles
    const progressBg = this.config.rgbaColors
      ? `rgba(${this.config.progressBackColor}, ${this.config.progressBackOpacity})`
      : this.config.progressBackColor;
    $('.progress-bar').style.background = progressBg;

    const progressFill = this.config.rgbaColors
      ? `rgba(${this.config.progressFillColor}, ${this.config.progressFillOpacity})`
      : this.config.progressFillColor;
    $('.progress').style.background = progressFill;

    // Volume slider
    $('#volumeslider').style.opacity = this.config.volumeSliderOpacity;
    $('#volumeslider').style.background = this.config.volumeSliderColor;

    // Download button
    if (!this.config.allowDownload) {
      $('.icon-previous')?.classList.remove('hidden');
      $('#download-anchor')?.remove();
    }

    // Menu style
    if (this.config.menuStyle === 2) {
      $$('.progress-bar, .progression-container, #seekslider').forEach(el => {
        el.classList.add('style-2');
      });
    }

    // Animated disc
    if (!this.config.showAnimatedDiscOnPlay) {
      $('.animation-svg')?.remove();
    }

    // Icon colors
    $$('span, .track-clock').forEach(el => el.style.color = this.config.iconsColor);
    $$('svg path').forEach(el => el.style.fill = this.config.iconsColor);
    $$('#menu-2 span, #menu-2 div').forEach(el => el.style.color = this.config.iconsColorSecondMenu);

    // Icon sizes
    $$('svg, span').forEach(el => el.classList.add(this.config.iconSize));

    // About page
    $('#about').style.background = this.config.aboutPageBackgroundColor;
    $('#about').style.color = this.config.aboutPageTextColor;
  }

  setupEventListeners() {
    // Menu toggle
    $('#menu-button').addEventListener('click', () => this.toggleMenu());

    // Play/Pause
    $('#play-button').addEventListener('click', () => this.togglePlayPause());

    // Next track
    $('#next-button').addEventListener('click', () => this.nextTrack());

    // Previous track (or download button)
    $('#download-button')?.addEventListener('click', (e) => {
      if (!this.config.allowDownload) {
        e.preventDefault();
        this.previousTrack();
      }
    });

    // Random toggle
    $('#random-button').addEventListener('click', () => this.toggleRandom());

    // Volume/Mute
    $('#volume-button').addEventListener('click', () => this.toggleMute());

    // About page
    $('.icon-help')?.addEventListener('click', () => toggle($('#about')));

    // Share button
    $('#share').style.display = 'none';
    $('.icon-heart')?.addEventListener('click', () => this.showShare());

    // Animated disc click
    $('.animation-svg')?.addEventListener('click', () => this.togglePlayPause());

    // Seek slider
    const seekSlider = $('#seekslider');
    seekSlider.addEventListener('mousedown', () => this.seeking = true);
    seekSlider.addEventListener('mousemove', (e) => this.seek(e));
    seekSlider.addEventListener('mouseup', (e) => {
      this.seek(e);
      this.seeking = false;
    });

    // Volume slider
    const volumeSlider = $('#volumeslider');
    volumeSlider.addEventListener('input', () => this.setVolume());

    // Audio events
    this.audio.addEventListener('ended', () => this.nextTrack());
    this.audio.addEventListener('timeupdate', () => this.updateProgress());
    this.audio.addEventListener('loadstart', () => this.onLoadStart());
    this.audio.addEventListener('canplay', () => this.onCanPlay());
    this.audio.addEventListener('waiting', () => this.onWaiting());
    this.audio.addEventListener('playing', () => this.onPlaying());
    this.audio.addEventListener('seeked', () => this.onSeeked());
  }

  toggleMenu() {
    this.menuIsOpen = !this.menuIsOpen;
    toggle(menu2);
    setTimeout(() => {
      toggle(playlist);
      this.updatePlaylistActive();

      // Setup playlist click handlers
      $$('.track').forEach(track => {
        track.addEventListener('click', (e) => {
          const trackIndex = parseInt(e.currentTarget.dataset.track);
          this.selectTrack(trackIndex);
        });
      });
    }, 250);

    this.fadeAnimatedDisc();
  }

  togglePlayPause() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  play() {
    if (this.isRandom && this.firstLoad) {
      this.currentTrack = this.randomTrack();
      this.loadTrack(this.currentTrack);
      this.firstLoad = false;
    }

    this.audio.play();
    this.isPlaying = true;
    this.updateUI();
  }

  pause() {
    this.audio.pause();
    this.isPlaying = false;
    this.updateUI();
  }

  nextTrack() {
    this.pause();

    if (this.isRandom) {
      this.currentTrack = this.randomSelectiveTrack();
    } else {
      this.currentTrack = (this.currentTrack + 1) % this.tracks.length;
    }

    this.loadTrack(this.currentTrack);
    this.play();
    this.updateUI();
  }

  previousTrack() {
    this.pause();
    this.currentTrack = (this.currentTrack - 1 + this.tracks.length) % this.tracks.length;
    this.loadTrack(this.currentTrack);
    this.play();
    this.updateUI();
  }

  selectTrack(index) {
    if (this.isPlaying && this.currentTrack === index) {
      this.pause();
    } else {
      this.currentTrack = index;
      this.loadTrack(index);
      this.play();
    }
    this.updateUI();
  }

  loadTrack(index) {
    $('.cube')?.classList.add('loading');
    this.audio.src = `${this.config.pathToMusic}${this.tracks[index]}.${this.config.fileType}`;
    this.updateHash();
  }

  toggleRandom() {
    this.isRandom = !this.isRandom;
    this.updateRandomButton();
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    this.audio.muted = this.isMuted;
    this.updateMuteButton();
  }

  setVolume() {
    const volumeSlider = $('#volumeslider');
    this.audio.volume = volumeSlider.value / 100;
  }

  seek(event) {
    if (this.seeking) {
      const seekSlider = $('#seekslider');
      const seekTo = this.audio.duration * (seekSlider.value / 100);
      this.audio.currentTime = seekTo;
    }
  }

  updateProgress() {
    if (this.seeking) return;

    const progress = (this.audio.currentTime / this.audio.duration) * 100 || 0;

    if (this.config.menuStyle === 2) {
      $('#seekslider').value = progress;
    }

    $('.progress').style.width = `${progress}%`;
    this.updateTimeDisplay();
  }

  updateTimeDisplay() {
    const formatTime = (seconds) => {
      const mins = Math.floor(seconds / 60);
      const secs = Math.floor(seconds % 60);
      return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    $('.track-current-time').textContent = formatTime(this.audio.currentTime);
    $('.track-duration').textContent = formatTime(this.audio.duration || 0);
  }

  updateBackground() {
    const backgroundEl = $('#background');

    let bgImage;
    if (this.config.switchBackground) {
      bgImage = this.config.coverIsAlsoBackground
        ? `url("${this.config.pathToCovers}${this.covers[this.currentTrack]}")`
        : `url("${this.config.pathToBg}${this.backgrounds[this.currentTrack]}")`;
    } else {
      bgImage = this.config.coverIsAlsoBackground
        ? `url("${this.config.pathToCovers}${this.covers[0]}")`
        : `url("${this.config.pathToBg}${this.backgrounds[0]}")`;
    }

    Object.assign(backgroundEl.style, {
      background: bgImage,
      backgroundRepeat: 'no-repeat',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
      backgroundSize: 'cover',
      opacity: this.config.backgroundOpacity
    });

    if (parseInt(this.config.backgroundBlur) > 1) {
      backgroundEl.style.filter = `blur(${this.config.backgroundBlur})`;
      backgroundEl.classList.add('blur');
    }
  }

  updatePlaylistActive() {
    $$('.track-img').forEach(el => el.classList.remove('track-active'));

    if (this.isPlaying) {
      $(`.track-${this.currentTrack} .track-img`)?.classList.add('track-active');
    }
  }

  updatePlayPauseButton() {
    const playButton = $('#play-button');
    playButton.innerHTML = this.isPlaying ? '&#xe609;' : '&#xe60a;';
  }

  updateMuteButton() {
    const volumeButton = $('#volume-button');
    volumeButton.innerHTML = this.isMuted ? '&#xe610;' : '&#xe60f;';
  }

  updateRandomButton() {
    const randomButton = $('#random-button');
    randomButton.innerHTML = this.isRandom ? '&#xe60d;' : '&#xe605;';
  }

  updateDownloadHref() {
    if (this.config.allowDownload) {
      const downloadAnchor = $('#download-anchor');
      const downloadPath = `${this.config.pathToMusic}${this.tracks[this.currentTrack]}.${this.config.fileType}`;
      downloadAnchor?.setAttribute('href', downloadPath);
      downloadAnchor?.setAttribute('download', this.tracks[this.currentTrack]);
    }
  }

  animateDisc() {
    const disc = $('.animation-svg');
    if (!disc) return;

    if (this.isPlaying) {
      disc.classList.add('playing');
    } else {
      disc.classList.remove('playing');
    }
  }

  fadeAnimatedDisc() {
    const disc = $('.animation-svg');
    if (!disc || !this.config.showAnimatedDiscOnPlay) return;

    disc.style.transition = 'opacity 1s';
    disc.style.opacity = this.menuIsOpen ? '0.2' : '1';
  }

  updateHash() {
    window.location.hash = this.currentTrack;
  }

  checkUrlHash() {
    const hash = window.location.hash.replace('#', '');
    const trackIndex = parseInt(hash);

    if (hash && trackIndex > 0 && trackIndex <= this.tracks.length) {
      this.currentTrack = trackIndex;
      this.config.autoplay = true;
      this.updateUI();
    } else if (hash === '0' || !hash) {
      window.location.hash = '';
    }
  }

  randomTrack() {
    return Math.floor(Math.random() * this.tracks.length);
  }

  randomSelectiveTrack() {
    let newTrack = this.randomTrack();
    while (newTrack === this.currentTrack && this.tracks.length > 1) {
      newTrack = this.randomTrack();
    }
    return newTrack;
  }

  async showShare() {
    const shareContainer = $('.share-container');
    const shareHTML = await loadHTML('share.html');
    shareContainer.innerHTML = shareHTML;

    // Load Socialite if available
    if (window.Socialite) {
      Socialite.load();
    }

    $('#share').style.background = this.config.sharePageBackgroundColor;
    $('#share path').style.background = this.config.sharePageBackgroundColor;
    $('#share-close')?.style.fill = this.config.sharePageCloseColor;

    // Social animations
    $$('.social .overlay').forEach(el => {
      el.addEventListener('mouseenter', function() {
        this.style.transition = 'bottom 500ms';
        this.style.bottom = '103px';
      });
    });

    $$('.social').forEach(el => {
      el.addEventListener('mouseleave', function() {
        const overlay = this.querySelector('.overlay');
        overlay.style.bottom = '0';
      });
    });

    $('.close')?.addEventListener('mouseenter', () => fadeOut($('#share'), 500));

    fadeIn($('#share'), 500);
  }

  updateUI() {
    this.updatePlayPauseButton();
    this.updatePlaylistActive();
    if (!this.config.animation) {
      this.updateBackground();
    }
    this.animateDisc();
    this.updateDownloadHref();
    this.updateHash();
  }

  onLoadStart() {
    console.log('loading');
    $('.cube')?.classList.add('loading');
    $('.animation-svg')?.style.display = 'none';
  }

  onCanPlay() {
    console.log('can play');
    $('.cube')?.classList.remove('loading');
    $('.animation-svg')?.style.display = '';
  }

  onWaiting() {
    console.log('waiting');
    $('.cube')?.classList.add('loading');
    $('.animation-svg')?.style.display = 'none';
  }

  onPlaying() {
    console.log('restarted playing');
    $('.cube')?.classList.remove('loading');
    $('.animation-svg')?.style.display = '';
  }

  onSeeked() {
    console.log('seeked');
    $('.cube')?.classList.remove('loading');
    $('.animation-svg')?.style.display = '';
  }

  initAnimation() {
    $('#background').style.display = 'none';

    const loop = (callback, interval) => {
      let n = Date.now(), s = n, l = n, i = 0;
      const loopFn = () => {
        !callback(i++, (n = Date.now()) - s, n - l, l = n) && next();
      };
      const next = interval == null
        ? requestAnimationFrame.bind(null, loopFn)
        : setTimeout.bind(null, loopFn, interval);
      return loopFn();
    };

    const rgba = (r, g, b, a = 1) => {
      if (typeof r === 'object') [r, g, b, a = 1] = r;
      return `rgba(${(r * 255 + 0.5) | 0}, ${(g * 255 + 0.5) | 0}, ${(b * 255 + 0.5) | 0}, ${a.toFixed(3)})`;
    };

    const gradient = (colors, position) => {
      let a, b;
      for (let i = 0, c; c = colors[i++];) {
        if (position - c[0] >= 0 && (!a || position - c[0] < position - a[0])) a = c;
        if (position - c[0] <= 0 && (!b || position - c[0] > position - b[0])) b = c;
      }
      const t = (position - a[0]) / (b[0] - a[0]) || 0;
      const result = [];
      for (let i = 0; i < a[1].length; i++) {
        result[i] = a[1][i] + (b[1][i] - a[1][i]) * t;
      }
      return result;
    };

    // Web Audio API Analyser
    class Analyser {
      constructor(fft = 2048, smoothing = 0.5) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.context = new AudioContext();
        this.analyser = this.context.createAnalyser();
        this.analyser.fftSize = fft;
        this.analyser.smoothingTimeConstant = smoothing;
        this.analyser.connect(this.context.destination);
        this.wave = new Uint8Array(this.analyser.frequencyBinCount * 2);
        this.freq = new Uint8Array(this.analyser.frequencyBinCount);
      }

      audio(audioElement) {
        if (this.source) this.source.disconnect();
        this.source = this.context.createMediaElementSource(audioElement);
        this.source.connect(this.analyser);
        return this;
      }

      update() {
        this.analyser.getByteFrequencyData(this.freq);
        this.analyser.getByteTimeDomainData(this.wave);
        return this;
      }

      amplitude(hz) {
        const l = hz / this.context.sampleRate * this.freq.length | 0;
        let sum = 0;
        for (let i = 0; i < l; i++) sum += this.freq[i];
        return sum / l / 255;
      }
    }

    const canvas = $('#animation');
    const ctx = canvas.getContext('2d');
    let W, H;

    const resize = () => {
      W = canvas.width = canvas.clientWidth;
      H = canvas.height = canvas.clientHeight;
    };
    window.addEventListener('resize', resize);
    resize();

    const analyser = new Analyser(2048, 0.5).audio(this.audio);

    const colors = [
      [[0, [0.1, 0.9, 1.0, 1.0]], [1, [1.0, 0.2, 1.0, 1.0]]],
      [
        [0 / 4, [0.0, 0.0, 0.0, 1.0]],
        [1 / 4, [0.0, 0.0, 1.0, 1.0]],
        [2 / 4, [1.0, 0.0, 0.0, 1.0]],
        [3 / 4, [1.0, 1.0, 0.0, 1.0]],
        [4 / 4, [1.0, 1.0, 1.0, 1.0]]
      ]
    ];

    loop((f, t) => {
      analyser.update();

      const ampli = this.audio.duration
        ? Math.min(1, Math.pow(1.25 * analyser.amplitude(15e3), 2))
        : 0.5 - 0.25 * Math.cos(t / 1000);

      const s = 1.01 + 0.09 * ampli;
      ctx.setTransform(s, 0, 0, s, W / 2, H / 2);
      ctx.drawImage(canvas, -W / 2, -H / 2);

      ctx.fillStyle = rgba(0, 0, 0, 0.05);
      ctx.fillRect(-W / 2, -H / 2, W, H);

      ctx.setTransform(1, 0, 0, 1, W / 2, H / 2);
      ctx.beginPath();

      for (let i = 0; i < analyser.wave.length; i++) {
        const a = i / analyser.wave.length * 2 * Math.PI;
        const r = ampli * 256 * (0.5 + analyser.wave[i] / 255);
        ctx.lineTo(r * Math.sin(a), r * Math.cos(a));
      }

      const c = gradient(colors[0], ampli);
      c[3] = ampli;
      ctx.fillStyle = rgba(...c);
      ctx.strokeStyle = rgba(c[0] * 1.25, c[1] * 1.25, c[2] * 1.25, c[3]);
      ctx.lineWidth = 4 * ampli;
      ctx.fill();
      ctx.stroke();
    });
  }
}

// Initialize player when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPlayer);
} else {
  initPlayer();
}

function initPlayer() {
  const player = new AudioPlayer(data, tracks, covers, bg);
  player.init();

  // Expose player for debugging
  window.audioPlayer = player;
}
