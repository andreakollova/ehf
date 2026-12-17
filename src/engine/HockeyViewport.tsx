import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AccessibilitySettings, MatchConfig, MatchHudSnapshot } from '../core/types';
import { type InputState, MatchSimulation } from './matchSimulation';

interface HockeyViewportProps {
  config: MatchConfig;
  settings: AccessibilitySettings;
  isHubMode: boolean;
  paused: boolean;
  inputRef: React.MutableRefObject<InputState>;
  simRef: React.MutableRefObject<MatchSimulation | null>;
  canvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  onHudUpdate: (snapshot: MatchHudSnapshot) => void;
}

export const HockeyViewport: React.FC<HockeyViewportProps> = ({
  config,
  settings,
  isHubMode,
  paused,
  inputRef,
  simRef,
  canvasRef,
  onHudUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(paused);
  const settingsRef = useRef(settings);
  const onHudUpdateRef = useRef(onHudUpdate);

  pausedRef.current = paused;
  settingsRef.current = settings;
  onHudUpdateRef.current = onHudUpdate;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Software WebGL probe per threejs/SKILL.md
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && settingsRef.current.qualityTier !== 'Low',
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true, // supports highlight clip export
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const targetPr =
      isSoftwareGl || settingsRef.current.qualityTier === 'Low'
        ? 1
        : Math.min(window.devicePixelRatio || 1, settingsRef.current.qualityTier === 'ProMotion120' ? 2 : 1.75);
    renderer.setPixelRatio(targetPr);
    renderer.shadowMap.enabled = !isSoftwareGl && settingsRef.current.qualityTier !== 'Low';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    canvasRef.current = renderer.domElement;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const sim = new MatchSimulation(config, settingsRef.current, maxAnisotropy, isHubMode);
    sim.scene.environment = envTex;
    simRef.current = sim;

    sim.camera.aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    sim.camera.updateProjectionMatrix();

    if (!isSoftwareGl) {
      renderer.compile(sim.scene, sim.camera);
    }

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      sim.camera.aspect = w / h;
      sim.camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let hudTimer = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      sim.settings = settingsRef.current;

      if (!pausedRef.current) {
        // Poll Gamepad if connected
        const pads = navigator.getGamepads?.();
        if (pads && pads[0]) {
          const gp = pads[0];
          const gx = Math.abs(gp.axes[0]) > 0.15 ? gp.axes[0] : 0;
          const gz = Math.abs(gp.axes[1]) > 0.15 ? gp.axes[1] : 0;
          if (gx !== 0 || gz !== 0) {
            inputRef.current.moveX = gx;
            inputRef.current.moveZ = gz;
          }
          if (gp.buttons[7]?.pressed) inputRef.current.sprint = true;
          if (gp.buttons[0]?.pressed) inputRef.current.passHeld = true;
          if (gp.buttons[2]?.pressed) inputRef.current.shootHeld = true;
          if (gp.buttons[1]?.pressed) inputRef.current.tacklePressed = true;
          if (gp.buttons[3]?.pressed) inputRef.current.skillPressed = true;
          if (gp.buttons[5]?.pressed) inputRef.current.switchPressed = true;
        }

        sim.step(dt, inputRef.current);

        // Reset one-shot edge triggers
        inputRef.current.tacklePressed = false;
        inputRef.current.switchPressed = false;
        inputRef.current.skillPressed = false;
        inputRef.current.aerialPressed = false;
        inputRef.current.p2PassPressed = false;
        inputRef.current.p2ShootPressed = false;
        inputRef.current.p2TacklePressed = false;

        hudTimer += dt;
        if (!isHubMode && hudTimer >= 0.065) {
          hudTimer = 0;
          onHudUpdateRef.current(sim.getHudSnapshot());
        }
      }

      renderer.render(sim.scene, sim.camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      renderer.render(sim.scene, sim.camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      sim.dispose();
      envTex.dispose();
      renderer.dispose();
      simRef.current = null;
      canvasRef.current = null;
    };
  }, [
    config.format,
    config.stadiumId,
    config.turf,
    config.weather,
    config.homeTeamId,
    config.awayTeamId,
    config.mode,
    config.academyDrillId,
    isHubMode,
    inputRef,
    simRef,
    canvasRef,
  ]);

  return <div ref={containerRef} className="absolute inset-0 w-full h-full overflow-hidden bg-[#0B0D12]" />;
};
