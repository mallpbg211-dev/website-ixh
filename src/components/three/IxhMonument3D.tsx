import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Hand, Layers, Pause, Play, RotateCcw } from 'lucide-react';
import {
  buildIxhMonument,
  FINISH_PRESETS,
  type FinishPresetId,
  type MonumentAssembly,
} from './buildIxhMonument';

type CameraPresetId = 'hero' | 'top' | 'constellation';

interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'hero',
    label: 'Utama',
    position: [0.6, 3.35, 7.6],
    target: [0, 2.2, 0],
  },
  {
    id: 'top',
    label: 'Kompas',
    position: [0, 6.8, 3.8],
    target: [0, 1.7, 0],
  },
  {
    id: 'constellation',
    label: '32 Bintang',
    position: [-5.6, 3.8, 5.6],
    target: [0, 2.25, 0],
  },
];

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface IxhMonument3DProps {
  studentCount: number;
  academicPeriod: string;
  scrollExploded?: number;
}

export function IxhMonument3D({
  studentCount,
  academicPeriod,
  scrollExploded,
}: IxhMonument3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);

  const [dockOpen, setDockOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [isPlaying, setIsPlaying] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return true;
  });
  const [manualExploded, setManualExploded] = useState<number | null>(null);
  const [finishPreset, setFinishPreset] = useState<FinishPresetId>('official');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('hero');
  const [hoveredPart, setHoveredPart] = useState<{ label: string; desc: string } | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const [isCoarsePointer, setIsCoarsePointer] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(pointer: coarse)').matches;
  });
  const [touchActive, setTouchActive] = useState(false);

  const effectiveExploded = manualExploded !== null ? manualExploded : (scrollExploded ?? 0);

  const isPlayingRef = useRef(isPlaying);
  const explodedRef = useRef(effectiveExploded);
  const initialMetaRef = useRef({ studentCount, academicPeriod });
  const assemblyRef = useRef<MonumentAssembly | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const transitionRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...CAMERA_PRESETS[0].position),
    target: new THREE.Vector3(...CAMERA_PRESETS[0].target),
  });

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const sync = () => setIsCoarsePointer(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const mdMq = window.matchMedia('(min-width: 768px)');
    const syncDock = () => setDockOpen(mdMq.matches);
    syncDock();
    mdMq.addEventListener('change', syncDock);
    return () => mdMq.removeEventListener('change', syncDock);
  }, []);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    explodedRef.current = effectiveExploded;
  }, [effectiveExploded]);

  useEffect(() => {
    assemblyRef.current?.applyFinish(finishPreset);
  }, [finishPreset]);

  // Perbarui metadata tanpa membangun ulang scene WebGL
  useEffect(() => {
    if (
      initialMetaRef.current.studentCount === studentCount &&
      initialMetaRef.current.academicPeriod === academicPeriod
    ) {
      return;
    }
    initialMetaRef.current = { studentCount, academicPeriod };
    assemblyRef.current?.updateMeta(studentCount, academicPeriod);
  }, [studentCount, academicPeriod]);

  // Kontrol sentuh mobile hanya aktif setelah tap "Ketuk untuk berinteraksi"
  useEffect(() => {
    const controls = controlsRef.current;
    const canvas = canvasElRef.current;
    if (!controls || !canvas) return;
    if (!isCoarsePointer) {
      controls.enabled = true;
      canvas.style.touchAction = 'none';
    } else {
      controls.enabled = touchActive;
      canvas.style.touchAction = touchActive ? 'none' : 'pan-y';
    }
  }, [isCoarsePointer, touchActive]);

  const handleSelectCamera = (preset: CameraPreset) => {
    setCameraPreset(preset.id);
    transitionRef.current.pos.set(...preset.position);
    transitionRef.current.target.set(...preset.target);
    transitionRef.current.active = true;
  };

  useEffect(() => {
    const mount = canvasMountRef.current;
    const outer = containerRef.current;
    if (!mount || !outer) return;

    let disposed = false;
    let cleanupFn: (() => void) | null = null;

    const initScene = async () => {
      try {
        if (document.fonts?.load) {
          await document.fonts.load('700 22px "IBM Plex Mono"');
        }
      } catch {
        // lanjutkan dengan font cadangan bila loading font timeout
      }
      if (disposed) return;

      const isSoftwareGl = detectSoftwareWebGL();
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglUnavailable(true);
        return;
      }

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const width = Math.max(1, mount.clientWidth);
      const height = Math.max(1, mount.clientHeight);
      renderer.setSize(width, height);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      canvasElRef.current = renderer.domElement;
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0c1e38);
      scene.fog = new THREE.FogExp2(0x0c1e38, 0.042);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      roomEnv.dispose();
      pmremGenerator.dispose();

      const initialAspect = width / height;
      const camera = new THREE.PerspectiveCamera(
        initialAspect < 0.9 ? 54 : 42,
        initialAspect,
        0.1,
        60,
      );
      camera.position.set(...CAMERA_PRESETS[0].position);

      const controls = new OrbitControls(camera, renderer.domElement);
      controlsRef.current = controls;
      controls.target.set(...CAMERA_PRESETS[0].target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = 3.8;
      controls.maxDistance = 12;
      controls.minPolarAngle = 0.25;
      controls.maxPolarAngle = Math.PI * 0.48;

      const coarseNow = window.matchMedia('(pointer: coarse)').matches;
      controls.enabled = !coarseNow;
      renderer.domElement.style.touchAction = coarseNow ? 'pan-y' : 'none';
      controls.update();

      const onControlStart = () => {
        transitionRef.current.active = false;
      };
      controls.addEventListener('start', onControlStart);

      const hemiLight = new THREE.HemisphereLight(0xb8d4f5, 0x0b1a30, 0.95);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
      keyLight.position.set(5, 8, 5);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 22;
      keyLight.shadow.camera.left = -5;
      keyLight.shadow.camera.right = 5;
      keyLight.shadow.camera.top = 5;
      keyLight.shadow.camera.bottom = -5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x5fa4ea, 1.35);
      rimLight.position.set(-5, 4, -5);
      scene.add(rimLight);

      const amberFill = new THREE.PointLight(0xf5a31a, 1.6, 14, 1.5);
      amberFill.position.set(0, 2.6, 3.2);
      scene.add(amberFill);

      const meta = initialMetaRef.current;
      const assembly = buildIxhMonument(
        renderer.capabilities.getMaxAnisotropy(),
        meta.studentCount,
        meta.academicPeriod,
      );
      assemblyRef.current = assembly;
      scene.add(assembly.root);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      const raycaster = new THREE.Raycaster();
      raycaster.layers.set(1);
      const pointerNdc = new THREE.Vector2();
      let lastRaycastMs = 0;

      const handlePointerMove = (ev: PointerEvent) => {
        const now = performance.now();
        if (now - lastRaycastMs < 60) return;
        lastRaycastMs = now;

        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(assembly.interactables, true);
        if (hits.length > 0) {
          const data = hits[0].object.userData as { partLabel?: string; partDesc?: string };
          if (data.partLabel) {
            renderer.domElement.style.cursor = 'grab';
            setHoveredPart((prev) =>
              prev?.label === data.partLabel
                ? prev
                : { label: data.partLabel!, desc: data.partDesc || '' },
            );
            return;
          }
        }
        renderer.domElement.style.cursor = 'grab';
        setHoveredPart((prev) => (prev === null ? null : null));
      };

      const handlePointerLeave = () => {
        setHoveredPart(null);
      };

      renderer.domElement.style.cursor = 'grab';
      renderer.domElement.addEventListener('pointermove', handlePointerMove);
      renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

      const handleResize = () => {
        const w = Math.max(1, mount.clientWidth);
        const h = Math.max(1, mount.clientHeight);
        const aspect = w / h;
        camera.aspect = aspect;
        camera.fov = aspect < 0.9 ? 54 : 42;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      const resizeObs = new ResizeObserver(handleResize);
      resizeObs.observe(mount);

      let isVisible = true;
      let isContextLostLocal = false;
      let rafId = 0;
      let timeoutId = 0;
      let simulatedTime = 0;
      let lastTickMs = performance.now();

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed || isContextLostLocal) return;
            const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              timeoutId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              timeoutId = window.setTimeout(cb, 80);
            }
          };
          timeoutId = window.setTimeout(poll, 5);
        } else {
          timeoutId = window.setTimeout(cb, 80);
        }
      };

      const renderFrame = () => {
        if (isContextLostLocal) return;
        const now = performance.now();
        const delta = Math.min(0.1, Math.max(0.001, (now - lastTickMs) / 1000));
        lastTickMs = now;

        if (isPlayingRef.current) {
          simulatedTime += delta;
        }

        if (transitionRef.current.active) {
          const t = transitionRef.current;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, t.pos.x, 6, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, t.pos.y, 6, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, t.pos.z, 6, delta);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, t.target.x, 6, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, t.target.y, 6, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, t.target.z, 6, delta);

          if (
            camera.position.distanceTo(t.pos) < 0.03 &&
            controls.target.distanceTo(t.target) < 0.03
          ) {
            camera.position.copy(t.pos);
            controls.target.copy(t.target);
            t.active = false;
          }
        }

        controls.update();
        assembly.update(simulatedTime, delta, explodedRef.current, isPlayingRef.current);
        renderer.render(scene, camera);
      };

      const scheduleNext = () => {
        if (disposed || !isVisible || isContextLostLocal) return;
        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          rafId = requestAnimationFrame(tick);
        }
      };

      const tick = () => {
        if (disposed || !isVisible || isContextLostLocal) return;
        renderFrame();
        scheduleNext();
      };

      const onContextLost = (ev: Event) => {
        ev.preventDefault();
        isContextLostLocal = true;
        setContextLost(true);
        cancelAnimationFrame(rafId);
        window.clearTimeout(timeoutId);
      };

      const onContextRestored = () => {
        isContextLostLocal = false;
        setContextLost(false);
        lastTickMs = performance.now();
        tick();
      };

      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      renderFrame();
      scheduleNext();

      const io = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((e) => e.isIntersecting);
          if (visible && !isVisible) {
            isVisible = true;
            lastTickMs = performance.now();
            tick();
          } else if (!visible) {
            isVisible = false;
            cancelAnimationFrame(rafId);
            window.clearTimeout(timeoutId);
          }
        },
        { threshold: 0.05 },
      );
      io.observe(outer);

      cleanupFn = () => {
        io.disconnect();
        resizeObs.disconnect();
        cancelAnimationFrame(rafId);
        window.clearTimeout(timeoutId);
        controls.removeEventListener('start', onControlStart);
        controls.dispose();
        renderer.domElement.removeEventListener('pointermove', handlePointerMove);
        renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        assembly.dispose();
        envTarget.dispose();
        renderer.dispose();
        if (renderer.domElement.parentElement === mount) {
          mount.removeChild(renderer.domElement);
        }
        assemblyRef.current = null;
        controlsRef.current = null;
        canvasElRef.current = null;
      };
    };

    void initScene();

    return () => {
      disposed = true;
      cleanupFn?.();
    };
  }, []);

  if (webglUnavailable) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      className="w-full rounded-2xl sm:rounded-[28px] overflow-hidden bg-[#0C1E38] border border-[#17365D]/15 ixh-shadow-card select-none flex flex-col"
      aria-label="Monumen 3D Interaktif Lambang IX-H"
    >
      <div className="relative w-full h-[320px] sm:h-[440px] lg:h-[510px] overflow-hidden">
        <div ref={canvasMountRef} className="absolute inset-0" />

        {isCoarsePointer && !touchActive && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0C1E38]/30 pointer-events-none">
            <button
              type="button"
              onClick={() => setTouchActive(true)}
              className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-[#F5A31A] hover:bg-[#e5940d] text-[#17365D] min-h-[44px] px-6 text-xs font-extrabold tracking-[0.02em] cursor-pointer"
            >
              <Hand size={16} aria-hidden="true" />
              <span>Ketuk untuk memutar 3D</span>
            </button>
          </div>
        )}

        {isCoarsePointer && touchActive && (
          <button
            type="button"
            onClick={() => setTouchActive(false)}
            className="absolute top-3 right-3 z-20 rounded-full bg-[#0B1C34]/95 border border-white/25 text-white min-h-[44px] px-4 text-xs font-semibold cursor-pointer"
          >
            Selesai putar
          </button>
        )}

        {hoveredPart && (
          <div className="pointer-events-none absolute top-3 left-3 max-w-xs z-10 rounded-xl bg-[#0B1C34]/92 border border-white/15 px-3.5 py-2 text-white">
            <p className="text-xs font-bold text-[#F5A31A]">{hoveredPart.label}</p>
            <p className="text-xs text-white/85 leading-snug mt-0.5">{hoveredPart.desc}</p>
          </div>
        )}

        {contextLost && (
          <div
            role="status"
            className="absolute inset-0 z-30 flex items-center justify-center bg-[#0C1E38]/90 p-6 text-center text-white"
          >
            <p className="text-sm font-semibold">
              Tampilan WebGL 3D berhenti sementara dan sedang dipulihkan...
            </p>
          </div>
        )}
      </div>

      {/* Baris kontrol terpisah di bawah kanvas agar objek 3D tampil penuh */}
      <div className="bg-[#0B1C34] border-t border-white/15 px-4 sm:px-5 py-3 text-white">
        <div className="flex items-center justify-between gap-3 md:hidden">
          <p className="text-xs text-white/85 truncate">
            {hoveredPart ? hoveredPart.label : `Lambang 3D IX-H · ${studentCount} bintang`}
          </p>
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            aria-expanded={dockOpen}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-3.5 min-h-[44px] text-xs font-semibold text-white shrink-0 cursor-pointer focus-visible:outline-[#F5A31A]"
          >
            {dockOpen ? (
              <>
                <ChevronUp size={15} aria-hidden="true" />
                <span>Tutup</span>
              </>
            ) : (
              <>
                <ChevronDown size={15} aria-hidden="true" />
                <span>Kontrol</span>
              </>
            )}
          </button>
        </div>

        <div
          className={`${
            dockOpen ? 'flex mt-3 pt-3 border-t border-white/10' : 'hidden'
          } md:flex md:mt-0 md:pt-0 md:border-t-0 flex-wrap items-center justify-between gap-3`}
        >
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sudut kamera 3D">
            {CAMERA_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectCamera(p)}
                aria-pressed={cameraPreset === p.id}
                className={`px-3.5 min-h-[44px] rounded-xl text-xs font-bold transition-colors focus-visible:outline-[#F5A31A] cursor-pointer ${
                  cameraPreset === p.id
                    ? 'bg-[#F5A31A] text-[#17365D]'
                    : 'bg-white/10 text-white/90 hover:bg-white/20 active:bg-white/25'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2.5 min-h-[44px] text-xs font-semibold text-white/90">
            <Layers size={15} className="text-[#F5A31A] shrink-0" aria-hidden="true" />
            <span>Susunan</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={effectiveExploded}
              onChange={(e) => setManualExploded(parseFloat(e.target.value))}
              aria-label="Urai lapisan lambang 3D"
              className="w-24 sm:w-28 h-11 accent-[#F5A31A] focus-visible:outline-[#F5A31A] cursor-pointer"
            />
          </label>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center pr-1.5 border-r border-white/15" role="group" aria-label="Pilihan material logam">
              {(Object.keys(FINISH_PRESETS) as FinishPresetId[]).map((key) => {
                const preset = FINISH_PRESETS[key];
                const active = finishPreset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFinishPreset(key)}
                    title={preset.label}
                    aria-label={preset.label}
                    aria-pressed={active}
                    className="w-11 h-11 rounded-full inline-flex items-center justify-center focus-visible:outline-[#F5A31A] cursor-pointer group"
                  >
                    <span
                      aria-hidden="true"
                      className={`w-6 h-6 rounded-full border-2 transition-transform ${
                        active ? 'border-white scale-110' : 'border-white/40 group-hover:scale-105'
                      }`}
                      style={{ backgroundColor: preset.swatch }}
                    />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              aria-label={isPlaying ? 'Jeda animasi 3D' : 'Putar animasi 3D'}
              aria-pressed={!isPlaying}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 active:bg-white/25 text-xs font-bold text-white focus-visible:outline-[#F5A31A] transition-colors cursor-pointer"
            >
              {isPlaying ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              <span>{isPlaying ? 'Jeda' : 'Putar'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setManualExploded(0);
                handleSelectCamera(CAMERA_PRESETS[0]);
              }}
              aria-label="Atur ulang posisi 3D"
              title="Atur ulang"
              className="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 active:bg-white/25 inline-flex items-center justify-center text-white focus-visible:outline-[#F5A31A] transition-colors cursor-pointer"
            >
              <RotateCcw size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default IxhMonument3D;
