import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

import { NOOR_CONFIG } from './config.js';
import { getQualitySettings, disposeObject } from './utils/performance.js';
import { getViewportInfo, getAdaptiveFov, onViewportChange } from './utils/responsive.js';
import { createSoftGlowTexture } from './utils/textures.js';
import { createSkySystem } from './components/environmentProps.js';
import { createParticleSystem } from './components/particleSystem.js';
import { createPhotoGallery } from './components/photoGallery.js';
import { createCameraController } from './components/cameraController.js';
import { MusicController } from './components/musicController.js';
import { initTransitions } from './components/transitions.js';
import { createMoodState, sampleMood } from './scenes/moodTimeline.js';
import { initOpeningScene } from './scenes/openingScene.js';
import { initLoadingScreen } from './components/loadingScreen.js';
import { buildGardenWorld } from './scenes/gardenScene.js';
import { initPhotoLightbox } from './scenes/sunsetScene.js';
import { initLetterAndFinale } from './scenes/finaleScene.js';

gsap.registerPlugin(ScrollTrigger);

/** Subtle cinematic warm color grading, vignette & ultra-fine film grain shader */
const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.34 },
    uGrain: { value: 0.022 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      // Gentle warm golden lift in highlights + soft cinema shadow depth
      col.r *= 1.035;
      col.g *= 1.01;
      col.b *= 0.965;

      // Soft oval vignette keeping edges romantic & focused
      vec2 centered = vUv - 0.5;
      float dist = length(centered * vec2(1.0, 0.92));
      float vig = smoothstep(0.88, 0.25, dist);
      col *= mix(1.0 - uVignette, 1.0, vig);

      // Ultra-subtle film grain
      float grain = (rand(vUv + fract(uTime * 0.13)) - 0.5) * uGrain;
      col += grain;

      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

class ProjectNoorApp {
  constructor() {
    this.canvas = document.getElementById('noor-canvas');
    this.hudTop = document.getElementById('hud-top');
    this.chapterNav = document.getElementById('chapter-nav');
    this.scrollCue = document.getElementById('scroll-cue');

    this.viewport = getViewportInfo();
    this.quality = getQualitySettings();
    this.hasEntered = false;
    this._gardenReady = false;
    this._resolveGardenReady = null;
    this._gardenReadyPromise = new Promise((resolve) => {
      this._resolveGardenReady = resolve;
    });
    this.loadedPhotos = [];
    this.photoGallery = null;
    this.scrollProgress = 0;
    this.targetScrollProgress = 0;
    this.openingDrift = 0;
    this.pointerNDC = new THREE.Vector2(0, 0);
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6);
    this.cursorWorld = new THREE.Vector3(999, 0, 999);
    this.hoveredMemory = null;
    this.hoveredFrame = null;
    this.mood = createMoodState();
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.rafId = null;

    document.body.classList.add('locked');
    this.init();
  }

  async init() {
    // Show the romantic loading screen immediately on first frame
    this.loadingScreen = initLoadingScreen();

    const progressState = { scene: 0, photos: 0, audio: 0, fonts: 0 };
    const syncProgress = () => {
      const total =
        progressState.scene * 0.44 +
        progressState.photos * 0.44 +
        progressState.audio * 0.08 +
        progressState.fonts * 0.04;
      this.loadingScreen.setProgress(total);
    };

    try {
      // Optional deep-link chapter preview (?view=garden|sunrise|memories|letter|finale|tulips)
      const viewParam = new URLSearchParams(window.location.search).get('view');
      const viewAnchors = {
        dawn: 0.0,
        garden: 0.19,
        tulips: 0.25,
        sunrise: 0.43,
        memories: 0.63,
        letter: 0.775,
        finale: 0.96,
      };
      const isDeepLink = Boolean(viewParam && viewAnchors[viewParam] !== undefined);
      const initialProgress = isDeepLink ? viewAnchors[viewParam] : 0;

      // Initialise audio controller & start preloading soundtrack immediately
      this._setupAudio();
      const audioReadyPromise = this.music
        .prepare(3500)
        .catch(() => false)
        .finally(() => {
          progressState.audio = 1;
          syncProgress();
        });

      // Start loading all gallery photographs in parallel with real per-photo progress
      const photoGalleryPromise = createPhotoGallery(
        NOOR_CONFIG.photos,
        this.viewport.isMobile,
        (done, total) => {
          progressState.photos = total > 0 ? done / total : 1;
          syncProgress();
        }
      ).catch((err) => {
        console.error('[NOOR] Photo gallery load error:', err);
        progressState.photos = 1;
        syncProgress();
        return null;
      });

      // Wait for editorial fonts (bounded so offline networks never stall entry)
      const fontsReadyPromise = document.fonts?.ready
        ? Promise.race([
            document.fonts.ready.catch(() => {}),
            new Promise((resolve) => setTimeout(resolve, 2500)),
          ])
        : Promise.resolve();
      fontsReadyPromise.finally(() => {
        progressState.fonts = 1;
        syncProgress();
      });

      // Prepare opening screen controller behind the loading veil
      this.opening = initOpeningScene({
        config: NOOR_CONFIG,
        isReady: () => this._gardenReady,
        waitUntilReady: () => this._gardenReadyPromise,
        onEnter: () => {
          this.hasEntered = true;
          document.body.classList.remove('locked');
          this.hudTop?.classList.add('is-visible');
          this.hudTop?.setAttribute('aria-hidden', 'false');
          this.chapterNav?.classList.add('is-visible');
          this.scrollCue?.classList.add('is-visible');
          // Start music directly inside the "Next" click user gesture
          this.music.play(NOOR_CONFIG.audio.fadeInDuration);

          // Gentle welcoming camera dolly forward through the garden arch
          gsap.to(this, {
            openingDrift: 1.0,
            duration: 3.2,
            ease: 'power2.out',
          });
        },
      });

      // Yield a frame so the romantic loading screen paints cleanly before heavy 3D setup
      await new Promise((r) => requestAnimationFrame(r));

      this._setupRenderer();
      this._setupSceneAndLights();

      const glowTex = createSoftGlowTexture(128);
      this.skySystem = createSkySystem(this.quality, glowTex);
      this.scene.add(this.skySystem.group);
      progressState.scene = 0.32;
      syncProgress();

      // Yield one frame so progress bar stays visibly responsive while building the meadow
      await new Promise((r) => requestAnimationFrame(r));

      this.garden = buildGardenWorld({
        quality: this.quality,
        memories: NOOR_CONFIG.memories,
        glowTexture: glowTex,
      });
      this.scene.add(
        this.garden.terrain,
        this.garden.pond.group,
        this.garden.path,
        this.garden.flowerSystem.group,
        this.garden.trees,
        this.garden.arch,
        this.garden.bridge,
        this.garden.details.group,
        this.garden.bench,
        this.garden.butterflies.group
      );

      this.particles = createParticleSystem(this.quality, glowTex);
      this.scene.add(this.particles.group);
      progressState.scene = 0.78;
      syncProgress();

      this.cameraController = createCameraController(
        this.camera,
        this.viewport.isMobile
      );
      this._setupPostProcessing();
      this._setupUI();
      this._setupEvents();
      this._setupScrollEngine();
      progressState.scene = 0.92;
      syncProgress();

      // Wait for all essential assets (photographs, audio preload, fonts) before revealing
      const [gallery] = await Promise.all([
        photoGalleryPromise,
        audioReadyPromise,
        fontsReadyPromise,
      ]);

      if (gallery) {
        this.photoGallery = gallery;
        this.loadedPhotos.push(...gallery.loadedPhotos);
        this.scene.add(gallery.group);
      }

      // Apply initial mood & render one full warm frame before fading the loader
      sampleMood(initialProgress, this.mood);
      this._applyMoodToLights();
      this.skySystem.update(0, this.mood);
      this.cameraController.update(
        0,
        1.0,
        initialProgress,
        this.pointerNDC,
        0,
        true
      );
      this.photoGallery?.update(0, 1.0, initialProgress, null);
      this.renderer.render(this.scene, this.camera);

      progressState.scene = 1;
      syncProgress();

      // Jump straight to chapter when deep-linked
      if (isDeepLink) {
        this.hasEntered = true;
        this.scrollProgress = initialProgress;
        this.targetScrollProgress = initialProgress;
        document.body.classList.remove('locked');
        const veil = document.getElementById('opening-overlay');
        if (veil) veil.classList.add('is-hidden');
        this.hudTop?.classList.add('is-visible');
        this.chapterNav?.classList.add('is-visible');
        this.transitions.update(initialProgress, true);
        this.letterAndFinale.updateVisibility(initialProgress);
      }

      this._gardenReady = true;
      this._resolveGardenReady?.();
      this._animate();

      // Smoothly transition from romantic loader into the "hey babe" welcome screen
      const loaderDone = this.loadingScreen.complete();
      if (!isDeepLink) {
        setTimeout(() => {
          this.opening.startReveal();
        }, 420);
      }
      await loaderDone;
    } catch (err) {
      console.error('[NOOR] Initialization error:', err);
      this._gardenReady = true;
      this._resolveGardenReady?.();
      await this.loadingScreen.complete();
      this.opening?.startReveal();
    }
  }

  _setupRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: this.quality.tier !== 'low',
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, this.quality.maxPixelRatio)
    );
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    if (this.quality.enableShadows) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
  }

  _setupSceneAndLights() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#e6cfd2', 0.011);

    // Subtle soft rose-gold PMREM skylight map so petals, pond reflections & brass lanterns
    // pick up velvety natural bounce without ever washing out colors
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const envDome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec3 vD; void main(){
          float h = clamp(vD.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(vec3(0.46, 0.42, 0.38), vec3(0.98, 0.84, 0.86), smoothstep(0.22, 0.56, h));
          col = mix(col, vec3(0.76, 0.82, 0.96), smoothstep(0.60, 1.0, h));
          gl_FragColor = vec4(col * 0.65, 1.0);
        }`,
      })
    );
    envScene.add(envDome);
    const envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = envRT.texture;
    this.scene.environmentIntensity = 0.28;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      getAdaptiveFov(48),
      window.innerWidth / Math.max(window.innerHeight, 1),
      0.15,
      360
    );

    this.hemiLight = new THREE.HemisphereLight('#d2c0d8', '#425238', 0.9);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight('#ffd4a8', 1.85);
    this.dirLight.position.set(16, 22, -32);
    if (this.quality.enableShadows) {
      this.dirLight.castShadow = true;
      this.dirLight.shadow.mapSize.set(
        this.quality.shadowMapSize,
        this.quality.shadowMapSize
      );
      this.dirLight.shadow.camera.near = 2;
      this.dirLight.shadow.camera.far = 110;
      const s = 32;
      this.dirLight.shadow.camera.left = -s;
      this.dirLight.shadow.camera.right = s;
      this.dirLight.shadow.camera.top = s;
      this.dirLight.shadow.camera.bottom = -s;
      this.dirLight.shadow.bias = -0.0005;
    }
    this.scene.add(this.dirLight);

    // Warm front-quarter fill keeps foreground pink tulips lush & radiant (never dark!)
    this.rimLight = new THREE.DirectionalLight('#ffe4db', 0.88);
    this.rimLight.position.set(-16, 18, 36);
    this.scene.add(this.rimLight);
  }

  _setupPostProcessing() {
    if (!this.quality.enablePostProcessing) {
      this.composer = null;
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      0.14, // subtle silky glow keeping pink petals crisp & saturated
      0.62,
      0.92
    );
    this.composer.addPass(this.bloomPass);

    this.gradePass = new ShaderPass(CinematicGradeShader);
    this.composer.addPass(this.gradePass);
  }

  _setupAudio() {
    this.music = new MusicController(NOOR_CONFIG.audio);
    const controlEl = document.getElementById('music-control');
    const toggleBtn = document.getElementById('music-toggle');
    const labelEl = document.getElementById('music-label');
    const volSlider = document.getElementById('music-volume');

    this.music.onChange(({ isPlaying, volume }) => {
      controlEl?.classList.toggle('is-playing', isPlaying);
      toggleBtn?.setAttribute('aria-pressed', String(isPlaying));
      if (labelEl) labelEl.textContent = isPlaying ? 'Playing' : 'Sound';
      if (volSlider && Math.abs(parseFloat(volSlider.value) - volume) > 0.01) {
        volSlider.value = String(volume);
      }
    });

    toggleBtn?.addEventListener('click', () => this.music.toggle());
    volSlider?.addEventListener('input', (e) => {
      this.music.setVolume(parseFloat(e.target.value));
    });
  }

  _setupUI() {
    this.lightbox = initPhotoLightbox(this.loadedPhotos);

    this.transitions = initTransitions({
      chapters: NOOR_CONFIG.chapters,
      onJumpToChapter: (anchor) => this.jumpToProgress(anchor),
    });

    this.letterAndFinale = initLetterAndFinale({
      config: NOOR_CONFIG,
      onRestart: () => this.jumpToProgress(0.02),
    });
  }

  _setupScrollEngine() {
    this.lenis = new Lenis({
      duration: 1.45,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.4,
    });

    this.lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => {
      this.lenis.raf(time * 1000);
    });
    gsap.ticker.lagSmoothing(0);

    ScrollTrigger.create({
      trigger: '#scroll-track',
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.4,
      onUpdate: (self) => {
        if (!this.hasEntered) return;
        this.targetScrollProgress = self.progress;
        // Fade out initial opening drift seamlessly once user starts scrolling
        if (self.progress > 0.02 && this.openingDrift > 0) {
          this.openingDrift = Math.max(0, 1 - self.progress * 10);
        }
      },
    });
  }

  jumpToProgress(progress) {
    if (!this.hasEntered) return;
    const track = document.getElementById('scroll-track');
    if (!track) return;
    const maxScroll = Math.max(1, track.offsetHeight - window.innerHeight);
    const targetY = progress * maxScroll;
    if (this.lenis) {
      this.lenis.scrollTo(targetY, { duration: 2.0 });
    } else {
      window.scrollTo({ top: targetY, behavior: 'smooth' });
    }
  }

  _setupEvents() {
    const updatePointer = (clientX, clientY) => {
      this.pointerNDC.x = (clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      this.pointerNDC.y = -(clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
    };

    this._onPointerMove = (e) => {
      updatePointer(e.clientX, e.clientY);
      this._updateRaycastHover();
    };

    this._onPointerClick = (e) => {
      if (!this.hasEntered || this.lightbox.isOpen) return;
      // Ignore UI clicks
      if (e.target !== this.canvas) return;
      updatePointer(e.clientX, e.clientY);
      this._handleCanvasInteract();
    };

    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    window.addEventListener('click', this._onPointerClick);

    this._unsubscribeResize = onViewportChange((info) => {
      this.viewport = info;
      this.camera.fov = getAdaptiveFov(48);
      this.camera.aspect = info.width / Math.max(info.height, 1);
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(info.width, info.height);
      if (this.composer) {
        this.composer.setSize(info.width, info.height);
      }
      if (this.bloomPass) {
        this.bloomPass.setSize(info.width, info.height);
      }
      ScrollTrigger.refresh();
    });

    window.addEventListener('beforeunload', () => this.dispose());
  }

  _updateRaycastHover() {
    if (!this.hasEntered || this.lightbox?.isOpen || !this.garden?.flowerSystem) {
      this.hoveredMemory = null;
      this.hoveredFrame = null;
      this.canvas.classList.remove('is-pointer');
      return;
    }

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    // Project cursor onto meadow ground plane for subtle wind parting of flowers
    const hitPoint = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hitPoint)) {
      this.cursorWorld.copy(hitPoint);
      this.garden.flowerSystem.uniforms.uCursorWorld.value.copy(hitPoint);
      this.garden.flowerSystem.uniforms.uCursorStrength.value = 0.85;
    }

    // Check Memory Flowers
    const memHits = this.raycaster.intersectObjects(
      this.garden.flowerSystem.memoryHitTargets,
      false
    );
    this.hoveredMemory = memHits.length
      ? memHits[0].object.userData.memoryFlowerGroup
      : null;

    // Check visible 3D Photo Frames
    const visiblePhotoTargets = this.photoGallery
      ? this.photoGallery.hitTargets.filter((m) => m.parent?.visible)
      : [];
    const photoHits = visiblePhotoTargets.length
      ? this.raycaster.intersectObjects(visiblePhotoTargets, false)
      : [];
    this.hoveredFrame = photoHits.length
      ? photoHits[0].object.userData.photoFrameGroup
      : null;

    this.canvas.classList.toggle(
      'is-pointer',
      Boolean(this.hoveredMemory || this.hoveredFrame)
    );
  }

  _handleCanvasInteract() {
    if (!this.garden?.flowerSystem) return;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    // Priority 1: Photo Frames -> smooth full-screen lightbox
    const visiblePhotoTargets = this.photoGallery
      ? this.photoGallery.hitTargets.filter((m) => m.parent?.visible)
      : [];
    if (visiblePhotoTargets.length) {
      const pHits = this.raycaster.intersectObjects(visiblePhotoTargets, false);
      if (pHits.length) {
        const frame = pHits[0].object.userData.photoFrameGroup;
        this.lightbox.open(frame.userData.index);
        return;
      }
    }

    // Priority 2: Interactive Memory Flowers -> bloom + sparkle burst + chime + message
    const mHits = this.raycaster.intersectObjects(
      this.garden.flowerSystem.memoryHitTargets,
      false
    );
    if (mHits.length) {
      const mf = mHits[0].object.userData.memoryFlowerGroup;
      this.garden.flowerSystem.bloomFlower(mf);
      const burstPos = mf.position.clone().add(new THREE.Vector3(0, 1.15, 0));
      this.particles.triggerBurst(burstPos, 34);
      this.music.playBloomChime(mf.userData.index);
      this.transitions.showMemoryNote(mf.userData.memory);
    }
  }

  _applyMoodToLights() {
    this.scene.fog.color.copy(this.mood.fogColor);
    this.scene.fog.density = this.mood.fogDensity;
    this.dirLight.color.copy(this.mood.dirColor);
    this.dirLight.intensity = this.mood.dirIntensity;
    this.dirLight.position.copy(this.mood.sunDir).multiplyScalar(45);
    this.hemiLight.color.copy(this.mood.hemiSky);
    this.hemiLight.groundColor.copy(this.mood.hemiGround);
    this.hemiLight.intensity = this.mood.hemiIntensity;

    if (this.garden?.flowerSystem) {
      this.garden.flowerSystem.uniforms.uSunDir.value.copy(this.mood.sunDir);
      this.garden.flowerSystem.uniforms.uSunTint.value.copy(this.mood.sunColor);
    }
    if (this.garden?.pond) {
      this.garden.pond.waterUniforms.uSkyColor.value.copy(this.mood.skyMid);
      this.garden.pond.waterUniforms.uSunColor.value.copy(this.mood.sunColor);
    }
  }

  _animate() {
    this.rafId = requestAnimationFrame(() => this._animate());

    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    // Gentle inertia smoothing of scroll progress
    this.scrollProgress +=
      (this.targetScrollProgress - this.scrollProgress) * Math.min(1, dt * 4.5);

    // Gently decay cursor flower ripple strength when idle
    if (this.garden?.flowerSystem) {
      this.garden.flowerSystem.uniforms.uCursorStrength.value *= 0.96;
    }

    sampleMood(this.scrollProgress, this.mood);
    this._applyMoodToLights();

    this.cameraController.update(
      this.elapsed,
      dt,
      this.scrollProgress,
      this.pointerNDC,
      this.openingDrift,
      this.viewport.prefersReducedMotion
    );

    this.skySystem.update(this.elapsed, this.mood);
    this.garden.flowerSystem.update(this.elapsed, dt, this.hoveredMemory);
    if (this.garden.pond) {
      this.garden.pond.waterUniforms.uTime.value = this.elapsed;
    }
    if (this.garden.details) {
      this.garden.details.update(this.elapsed, this.mood.fireflyVis);
    }
    this.garden.butterflies.update(this.elapsed, this.camera.position);
    this.particles.update(
      this.elapsed,
      dt,
      this.mood.fireflyVis,
      this.cursorWorld
    );
    this.photoGallery?.update(
      this.elapsed,
      dt,
      this.scrollProgress,
      this.hoveredFrame
    );

    this.transitions.update(this.scrollProgress, this.hasEntered);
    if (this.hasEntered) {
      this.letterAndFinale.updateVisibility(this.scrollProgress);
    }

    if (this.gradePass) {
      this.gradePass.uniforms.uTime.value = this.elapsed;
    }

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('click', this._onPointerClick);
    this._unsubscribeResize?.();
    this.lenis?.destroy();
    this.music?.dispose();
    disposeObject(this.scene);
    this.renderer?.dispose();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new ProjectNoorApp();
});
