export interface NeuralNode {
  id: string;
  layer: number;
  index: number;
  x: number;
  y: number;
  baseY: number;
  radius: number;
  activation: number;
  bias: number;
  label: string;
}

export interface NeuralSynapse {
  from: NeuralNode;
  to: NeuralNode;
  weight: number;
  highlighted: boolean;
}

export interface ActivationPulse {
  synapse: NeuralSynapse;
  progress: number;
  speed: number;
  intensity: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  intensity: number;
}

export class NeuralGraphEngine {
  private width: number = 800;
  private height: number = 400;
  private nodes: NeuralNode[] = [];
  private synapses: NeuralSynapse[] = [];
  private pulses: ActivationPulse[] = [];
  private shockwaves: Shockwave[] = [];
  private layerCounts: number[] = [4, 6, 6, 4, 2];
  private layerLabels: string[] = [
    "INPUT (x)",
    "CONV / DENSE",
    "HIDDEN (h1)",
    "LATENT (z)",
    "OUTPUT (ŷ)"
  ];
  private mousePos: { x: number; y: number } | null = null;
  private time: number = 0;

  constructor(width: number, height: number) {
    this.resize(width, height);
  }

  public resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.initGraph();
  }

  private initGraph() {
    this.nodes = [];
    this.synapses = [];
    this.pulses = [];

    const numLayers = this.layerCounts.length;
    const paddingX = Math.min(100, this.width * 0.12);
    const usableWidth = this.width - paddingX * 2;
    const layerSpacing = usableWidth / (numLayers - 1);

    // Create Nodes
    this.layerCounts.forEach((count, lIdx) => {
      const x = paddingX + lIdx * layerSpacing;
      const paddingY = Math.min(70, this.height * 0.18);
      const usableHeight = this.height - paddingY * 2;
      const nodeSpacing = count > 1 ? usableHeight / (count - 1) : 0;

      for (let nIdx = 0; nIdx < count; nIdx++) {
        const y = count === 1 ? this.height / 2 : paddingY + nIdx * nodeSpacing;
        this.nodes.push({
          id: `node_${lIdx}_${nIdx}`,
          layer: lIdx,
          index: nIdx,
          x,
          y,
          baseY: y,
          radius: 5,
          activation: Math.random() * 0.3 + 0.1,
          bias: (Math.random() - 0.5) * 0.4,
          label: lIdx === 0 ? `x${nIdx + 1}` : lIdx === numLayers - 1 ? `ŷ${nIdx + 1}` : `h${lIdx}_${nIdx + 1}`
        });
      }
    });

    // Create Synapses (Connecting adjacent layers)
    for (let lIdx = 0; lIdx < numLayers - 1; lIdx++) {
      const currentLayerNodes = this.nodes.filter(n => n.layer === lIdx);
      const nextLayerNodes = this.nodes.filter(n => n.layer === lIdx + 1);

      currentLayerNodes.forEach(fromNode => {
        nextLayerNodes.forEach(toNode => {
          this.synapses.push({
            from: fromNode,
            to: toNode,
            weight: (Math.random() * 2 - 1) * 0.8,
            highlighted: false
          });
        });
      });
    }

    // Seed initial pulses
    for (let i = 0; i < 16; i++) {
      this.spawnPulse();
    }
  }

  private spawnPulse(targetSynapse?: NeuralSynapse) {
    const synapse = targetSynapse || this.synapses[Math.floor(Math.random() * this.synapses.length)];
    if (!synapse) return;
    this.pulses.push({
      synapse,
      progress: Math.random() * 0.3,
      speed: 0.008 + Math.random() * 0.012,
      intensity: 0.6 + Math.random() * 0.4
    });
  }

  public setMousePos(x: number | null, y: number | null) {
    if (x === null || y === null) {
      this.mousePos = null;
    } else {
      this.mousePos = { x, y };
    }
  }

  public triggerClick(x: number, y: number) {
    // Add shockwave
    this.shockwaves.push({
      x,
      y,
      radius: 0,
      maxRadius: Math.max(this.width, this.height) * 0.8,
      intensity: 1.0
    });

    // Find closest nodes and fire pulses along their outgoing synapses
    this.nodes.forEach(node => {
      const dist = Math.hypot(node.x - x, node.y - y);
      if (dist < 140) {
        node.activation = 1.0;
        const outgoing = this.synapses.filter(s => s.from.id === node.id);
        outgoing.forEach(s => this.spawnPulse(s));
      }
    });
  }

  public update(dt: number) {
    this.time += dt;

    // Gentle float wave for nodes
    this.nodes.forEach((node, i) => {
      node.y = node.baseY + Math.sin(this.time * 2 + i * 0.4) * 2;

      // Decay activation toward resting baseline
      if (node.activation > 0.15) {
        node.activation -= 0.015;
      }

      // Mouse influence
      if (this.mousePos) {
        const d = Math.hypot(node.x - this.mousePos.x, node.y - this.mousePos.y);
        if (d < 80) {
          const factor = 1 - d / 80;
          node.activation = Math.min(1.0, node.activation + factor * 0.12);
        }
      }
    });

    // Update highlight states on synapses
    this.synapses.forEach(syn => {
      if (this.mousePos) {
        const d1 = Math.hypot(syn.from.x - this.mousePos.x, syn.from.y - this.mousePos.y);
        const d2 = Math.hypot(syn.to.x - this.mousePos.x, syn.to.y - this.mousePos.y);
        syn.highlighted = d1 < 80 || d2 < 80;
      } else {
        syn.highlighted = false;
      }
    });

    // Update pulses
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i];
      p.progress += p.speed;
      if (p.progress >= 1.0) {
        // Trigger activation at destination node
        p.synapse.to.activation = Math.min(1.0, p.synapse.to.activation + 0.35);

        // Chain to downstream layer with probability
        const downstream = this.synapses.filter(s => s.from.id === p.synapse.to.id);
        if (downstream.length > 0 && Math.random() < 0.7) {
          const nextSyn = downstream[Math.floor(Math.random() * downstream.length)];
          this.pulses.push({
            synapse: nextSyn,
            progress: 0,
            speed: p.speed * (0.95 + Math.random() * 0.1),
            intensity: p.intensity * 0.9
          });
        }
        this.pulses.splice(i, 1);
      }
    }

    // Keep pulse count active
    while (this.pulses.length < 24) {
      const inputSynapses = this.synapses.filter(s => s.from.layer === 0);
      if (inputSynapses.length === 0) break;
      const chosen = inputSynapses[Math.floor(Math.random() * inputSynapses.length)];
      this.spawnPulse(chosen);
    }

    // Update shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += dt * 320;
      sw.intensity = 1.0 - sw.radius / sw.maxRadius;

      // Trigger nodes hit by the shockwave wavefront
      this.nodes.forEach(node => {
        const d = Math.hypot(node.x - sw.x, node.y - sw.y);
        if (Math.abs(d - sw.radius) < 25) {
          node.activation = Math.min(1.0, node.activation + sw.intensity * 0.6);
        }
      });

      if (sw.radius >= sw.maxRadius || sw.intensity <= 0) {
        this.shockwaves.splice(i, 1);
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D) {
    ctx.clearRect(0, 0, this.width, this.height);

    // High-contrast clean dark background with subtle ambient radial glow
    const cx = this.width / 2;
    const cy = this.height / 2;
    const bgGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(cx, cy));
    bgGlow.addColorStop(0, "rgba(0, 229, 255, 0.04)");
    bgGlow.addColorStop(1, "transparent");
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, this.width, this.height);

    // Draw Shockwaves
    this.shockwaves.forEach(sw => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(0, 229, 255, ${Math.max(0, sw.intensity * 0.5)})`;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    });

    // Draw Layer headers
    const numLayers = this.layerCounts.length;
    const paddingX = Math.min(110, this.width * 0.13);
    const usableWidth = this.width - paddingX * 2;
    const layerSpacing = usableWidth / (numLayers - 1);

    ctx.save();
    ctx.font = "700 11px 'Poppins', -apple-system, sans-serif";
    ctx.textAlign = "center";

    this.layerLabels.forEach((lbl, idx) => {
      const x = paddingX + idx * layerSpacing;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(lbl, x, 32);

      // Clean minimalist underline indicator
      ctx.strokeStyle = "rgba(0, 229, 255, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - 20, 42);
      ctx.lineTo(x + 20, 42);
      ctx.stroke();
    });
    ctx.restore();

    // Draw Synapses
    this.synapses.forEach(syn => {
      const isHigh = syn.highlighted;
      const weightFactor = Math.abs(syn.weight);
      const baseAlpha = isHigh ? 0.8 : 0.12 + weightFactor * 0.22;

      ctx.beginPath();
      ctx.moveTo(syn.from.x, syn.from.y);
      ctx.lineTo(syn.to.x, syn.to.y);

      if (isHigh) {
        ctx.strokeStyle = "#00e5ff";
        ctx.lineWidth = 2.2;
      } else {
        ctx.strokeStyle = syn.weight >= 0
          ? `rgba(0, 229, 255, ${baseAlpha})`
          : `rgba(2, 132, 199, ${baseAlpha})`;
        ctx.lineWidth = 1.2 + weightFactor;
      }
      ctx.stroke();
    });

    // Draw Pulses (Activation energy traveling forward)
    this.pulses.forEach(p => {
      const x = p.synapse.from.x + (p.synapse.to.x - p.synapse.from.x) * p.progress;
      const y = p.synapse.from.y + (p.synapse.to.y - p.synapse.from.y) * p.progress;

      // Glow behind pulse
      const grad = ctx.createRadialGradient(x, y, 0, x, y, 8);
      grad.addColorStop(0, "rgba(0, 229, 255, 0.95)");
      grad.addColorStop(0.5, "rgba(0, 229, 255, 0.4)");
      grad.addColorStop(1, "transparent");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fill();

      // Center bright white core
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw Nodes
    this.nodes.forEach(node => {
      const act = Math.min(1.0, Math.max(0, node.activation));
      const radius = node.radius + act * 3;

      // Outer halo when active
      if (act > 0.25) {
        const haloGrad = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, radius * 3);
        haloGrad.addColorStop(0, `rgba(0, 229, 255, ${act * 0.75})`);
        haloGrad.addColorStop(1, "transparent");
        ctx.fillStyle = haloGrad;
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius * 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer ring
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = act > 0.4 ? "#00e5ff" : "rgba(0, 229, 255, 0.5)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Node inner body
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius - 1.5, 0, Math.PI * 2);
      ctx.fillStyle = act > 0.4
        ? `rgba(0, 229, 255, ${0.5 + act * 0.5})`
        : "#0b121e";
      ctx.fill();

      // Node label
      ctx.save();
      ctx.font = "700 10.5px 'Poppins', -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = act > 0.4 ? "#FFFFFF" : "rgba(255, 255, 255, 0.65)";
      ctx.fillText(node.label, node.x, node.y + (node.layer === 0 ? -16 : 16));
      ctx.restore();
    });

    // Telemetry Footer
    ctx.save();
    ctx.font = "600 11px 'Poppins', -apple-system, sans-serif";
    ctx.fillStyle = "rgba(0, 229, 255, 0.9)";
    ctx.fillText("TENSOR ARCHITECTURE: [B, 4] → [4, 6] → [6, 6] → [6, 4] → [4, 2]", 28, this.height - 20);
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.fillText("FORWARD PROPAGATION ACTIVE // INTERACTIVE DYNAMICS", this.width - 28, this.height - 20);
    ctx.restore();
  }
}
