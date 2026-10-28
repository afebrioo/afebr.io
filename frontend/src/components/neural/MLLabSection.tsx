"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { motion } from "framer-motion";
import { Network, Crosshair, Layers, Play, RotateCcw, RefreshCw, Info } from "lucide-react";
import styles from "./MLLabSection.module.css";
import { NeuralGraphEngine } from "./mlEngines/neuralGraph";
import { DecisionBoundaryEngine } from "./mlEngines/decisionBoundary";
import { AttentionMatrixEngine } from "./mlEngines/attentionMatrix";

type LabMode = "neural" | "boundary" | "attention";

const inView = (delay = 0) => ({
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.1 },
  transition: { duration: 0.8, delay, ease: [0.16, 1, 0.3, 1] as const },
});

export default function MLLabSection() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<LabMode>("neural");
  const [activeClass, setActiveClass] = useState<0 | 1>(0);

  const neuralRef = useRef<NeuralGraphEngine | null>(null);
  const boundaryRef = useRef<DecisionBoundaryEngine | null>(null);
  const attentionRef = useRef<AttentionMatrixEngine | null>(null);

  const animFrameId = useRef<number | null>(null);
  const isVisible = useRef<boolean>(true);
  const lastTime = useRef<number>(performance.now());

  // Initialize engines
  useEffect(() => {
    neuralRef.current = new NeuralGraphEngine(1100, 480);
    boundaryRef.current = new DecisionBoundaryEngine(1100, 480);
    attentionRef.current = new AttentionMatrixEngine(1100, 480);

    const handleResize = () => {
      if (!canvasRef.current) return;
      const rect = canvasRef.current.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.floor(rect.width) || 1100;
      const h = Math.floor(rect.height) || 480;

      canvasRef.current.width = w * dpr;
      canvasRef.current.height = h * dpr;

      neuralRef.current?.resize(w, h);
      boundaryRef.current?.resize(w, h);
      attentionRef.current?.resize(w, h);
    };

    handleResize();
    const t1 = setTimeout(handleResize, 80);
    const t2 = setTimeout(handleResize, 400);
    window.addEventListener("resize", handleResize);

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          isVisible.current = entry.isIntersecting;
          if (entry.isIntersecting) {
            handleResize();
          }
        });
      },
      { rootMargin: "300px 0px" }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener("resize", handleResize);
      observer.disconnect();
    };
  }, []);

  // Main animation render loop
  useEffect(() => {
    let mounted = true;

    const renderLoop = (time: number) => {
      if (!mounted) return;
      const dt = Math.min((time - lastTime.current) / 1000, 0.1);
      lastTime.current = time;

      if (isVisible.current && canvasRef.current) {
        const ctx = canvasRef.current.getContext("2d");
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);

          ctx.save();
          ctx.scale(dpr, dpr);

          if (mode === "neural" && neuralRef.current) {
            neuralRef.current.update(dt);
            neuralRef.current.render(ctx);
          } else if (mode === "boundary" && boundaryRef.current) {
            boundaryRef.current.update(dt);
            boundaryRef.current.render(ctx);
          } else if (mode === "attention" && attentionRef.current) {
            attentionRef.current.update(dt);
            attentionRef.current.render(ctx);
          }

          ctx.restore();
        }
      }

      animFrameId.current = requestAnimationFrame(renderLoop);
    };

    lastTime.current = performance.now();
    animFrameId.current = requestAnimationFrame(renderLoop);

    return () => {
      mounted = false;
      if (animFrameId.current) {
        cancelAnimationFrame(animFrameId.current);
      }
    };
  }, [mode]);

  // Pointer interactions
  const getCanvasCoords = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasCoords(e);
    if (mode === "neural") neuralRef.current?.setMousePos(x, y);
    else if (mode === "boundary") boundaryRef.current?.setMousePos(x, y);
    else if (mode === "attention") attentionRef.current?.setMousePos(x, y);
  };

  const handlePointerLeave = () => {
    neuralRef.current?.setMousePos(null, null);
    boundaryRef.current?.setMousePos(null, null);
    attentionRef.current?.setMousePos(null, null);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasCoords(e);
    if (mode === "neural") {
      neuralRef.current?.triggerClick(x, y);
    } else if (mode === "boundary") {
      boundaryRef.current?.handlePointerDown(x, y);
    } else if (mode === "attention") {
      attentionRef.current?.triggerClick(x, y);
    }
  };

  const handlePointerUp = () => {
    if (mode === "boundary") {
      boundaryRef.current?.handlePointerUp();
    }
  };

  // Button Action Triggers
  const handleTriggerForwardPass = () => {
    if (canvasRef.current && neuralRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      neuralRef.current.triggerClick(rect.width * 0.15, rect.height / 2);
    }
  };

  const handleResetBoundary = () => {
    boundaryRef.current?.resetDataset();
  };

  const handleReSeedAttention = () => {
    if (canvasRef.current && attentionRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      attentionRef.current.triggerClick(rect.width / 2, rect.height / 2);
    }
  };

  return (
    <section id="neural-lab" className={styles.section} aria-label="Interactive Machine Learning Systems Lab">
      <div className={styles.glowTop} />
      <div className={styles.glowCenter} />

      <div className={styles.container} ref={containerRef}>
        {/* Section Header */}
        <div className={styles.header}>
          <motion.div className={styles.secBadge} {...inView(0)}>
            <span className={styles.liveDot} />
            <span>Interactive Intelligence Lab</span>
          </motion.div>

          <motion.h2 className={styles.title} {...inView(0.1)}>
            Simulating <span className={styles.titleAccent}>Machine Intelligence.</span>
          </motion.h2>

          <motion.p className={styles.sub} {...inView(0.2)}>
            Hands-on exploration of multi-layer neural forward propagation, non-linear decision boundary surfaces, 
            and transformer self-attention representations in real time.
          </motion.p>
        </div>

        {/* Spacious Interactive Lab Frame */}
        <motion.div className={styles.labFrame} {...inView(0.25)}>
          {/* Top Bar */}
          <div className={styles.topBar}>
            {/* Mode Switcher Tabs */}
            <div className={styles.modeTabs} role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "neural"}
                className={`${styles.tab} ${mode === "neural" ? styles.tabActive : ""}`}
                onClick={() => setMode("neural")}
              >
                <Network className={styles.tabIcon} />
                <span>Neural Architecture</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mode === "boundary"}
                className={`${styles.tab} ${mode === "boundary" ? styles.tabActive : ""}`}
                onClick={() => setMode("boundary")}
              >
                <Crosshair className={styles.tabIcon} />
                <span>Decision Classifier</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mode === "attention"}
                className={`${styles.tab} ${mode === "attention" ? styles.tabActive : ""}`}
                onClick={() => setMode("attention")}
              >
                <Layers className={styles.tabIcon} />
                <span>Self-Attention Field</span>
              </button>
            </div>

            {/* Telemetry pill */}
            <div className={styles.telemetryPill}>
              <span className={styles.activeDot} />
              <span>Real-Time Inference Engine</span>
            </div>
          </div>

          {/* Canvas Area */}
          <div className={styles.canvasArea}>
            <canvas
              ref={canvasRef}
              className={styles.canvas}
              onPointerMove={handlePointerMove}
              onPointerLeave={handlePointerLeave}
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
            />
          </div>

          {/* Bottom Toolbar */}
          <div className={styles.bottomToolbar}>
            <div className={styles.actions}>
              {mode === "neural" && (
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  onClick={handleTriggerForwardPass}
                >
                  <Play size={13} />
                  <span>Fire Forward Pass</span>
                </button>
              )}

              {mode === "boundary" && (
                <>
                  <button
                    type="button"
                    className={`${styles.btn} ${activeClass === 0 ? styles.btnPrimary : ""}`}
                    onClick={() => {
                      setActiveClass(0);
                      boundaryRef.current?.setActiveClass(0);
                    }}
                  >
                    <span className={styles.classDotCyan} />
                    <span>Class A (Cyan)</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.btn} ${activeClass === 1 ? styles.btnPrimary : ""}`}
                    onClick={() => {
                      setActiveClass(1);
                      boundaryRef.current?.setActiveClass(1);
                    }}
                  >
                    <span className={styles.classDotViolet} />
                    <span>Class B (Violet)</span>
                  </button>

                  <button type="button" className={styles.btn} onClick={handleResetBoundary}>
                    <RotateCcw size={13} />
                    <span>Reset Points</span>
                  </button>
                </>
              )}

              {mode === "attention" && (
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  onClick={handleReSeedAttention}
                >
                  <RefreshCw size={13} />
                  <span>Re-seed Latent Space</span>
                </button>
              )}
            </div>

            <div className={styles.guideHint}>
              <Info size={13} />
              {mode === "neural" && <span>Hover nodes to activate synapses. Click anywhere to trigger an activation wave.</span>}
              {mode === "boundary" && <span>Click canvas to add samples. Drag points to warp non-linear decision boundary.</span>}
              {mode === "attention" && <span>Hover tokens to select Query. Watch self-attention arcs dynamically re-weight.</span>}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
