export interface TokenNode {
  id: string;
  text: string;
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  vx: number;
  vy: number;
  radius: number;
  embedding: number[];
  isQuery: boolean;
}

export class AttentionMatrixEngine {
  private width: number = 800;
  private height: number = 400;
  private tokens: TokenNode[] = [];
  private tokenTexts: string[] = [
    "Tensor",
    "Neural",
    "Vision",
    "Transformer",
    "Agent",
    "Latent",
    "Weights",
    "Gradient",
    "Deep"
  ];
  private mousePos: { x: number; y: number } | null = null;
  private activeHead: number = 1;
  private time: number = 0;
  private focusedToken: TokenNode | null = null;

  constructor(width: number, height: number) {
    this.resize(width, height);
  }

  public resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.initTokens();
  }

  public setAttentionHead(head: number) {
    this.activeHead = head;
    this.regenerateEmbeddings();
  }

  public getAttentionHead(): number {
    return this.activeHead;
  }

  private regenerateEmbeddings() {
    this.tokens.forEach(tok => {
      // 4-dimensional synthetic projection for attention computation
      tok.embedding = Array.from({ length: 4 }, () => (Math.random() - 0.5) * 2);
    });
  }

  private initTokens() {
    this.tokens = [];
    const cx = this.width / 2;
    const cy = this.height / 2;
    const count = this.tokenTexts.length;
    const rx = Math.min(this.width * 0.38, 280);
    const ry = Math.min(this.height * 0.34, 130);

    this.tokenTexts.forEach((text, i) => {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(angle) * rx + (Math.random() - 0.5) * 40;
      const y = cy + Math.sin(angle) * ry + (Math.random() - 0.5) * 30;

      this.tokens.push({
        id: `tok_${i}`,
        text,
        x,
        y,
        baseX: x,
        baseY: y,
        vx: 0,
        vy: 0,
        radius: 22,
        embedding: Array.from({ length: 4 }, () => (Math.random() - 0.5) * 2),
        isQuery: i === 0
      });
    });

    this.focusedToken = this.tokens[0];
  }

  public setMousePos(x: number | null, y: number | null) {
    if (x === null || y === null) {
      this.mousePos = null;
    } else {
      this.mousePos = { x, y };

      // Find closest token to mouse and set as Query
      let closest: TokenNode | null = null;
      let minDist = 120;

      this.tokens.forEach(t => {
        const d = Math.hypot(t.x - x, t.y - y);
        if (d < minDist) {
          minDist = d;
          closest = t;
        }
      });

      if (closest) {
        this.focusedToken = closest;
        this.tokens.forEach(t => (t.isQuery = t.id === closest!.id));
      }
    }
  }

  public triggerClick(x: number, y: number) {
    // Re-seed embeddings for the tokens to produce a new attention pattern
    this.regenerateEmbeddings();

    // Pulse impulse outward
    this.tokens.forEach(t => {
      const angle = Math.atan2(t.y - y, t.x - x);
      t.vx += Math.cos(angle) * 8;
      t.vy += Math.sin(angle) * 8;
    });
  }

  public update(dt: number) {
    this.time += dt;

    this.tokens.forEach((t, i) => {
      // Floating harmonic drift
      const driftX = Math.sin(this.time * 1.5 + i * 1.2) * 8;
      const driftY = Math.cos(this.time * 1.2 + i * 1.5) * 8;

      const targetX = t.baseX + driftX;
      const targetY = t.baseY + driftY;

      // Spring physics
      t.vx += (targetX - t.x) * 0.05;
      t.vy += (targetY - t.y) * 0.05;

      t.vx *= 0.85;
      t.vy *= 0.85;

      t.x += t.vx;
      t.y += t.vy;
    });
  }

  public render(ctx: CanvasRenderingContext2D) {
    ctx.clearRect(0, 0, this.width, this.height);

    const queryToken = this.focusedToken || this.tokens[0];

    // Compute Softmax Self-Attention Weights from queryToken to all other tokens
    const scores: { token: TokenNode; weight: number }[] = [];
    let sumExp = 0;

    this.tokens.forEach(keyToken => {
      // Dot product Q . K / sqrt(d)
      let dot = 0;
      for (let k = 0; k < queryToken.embedding.length; k++) {
        dot += queryToken.embedding[k] * keyToken.embedding[k];
      }
      const scaled = dot / 2.0; // sqrt(4) = 2
      const expVal = Math.exp(Math.max(-4, Math.min(4, scaled)));
      scores.push({ token: keyToken, weight: expVal });
      sumExp += expVal;
    });

    // Normalize with Softmax
    scores.forEach(s => {
      s.weight = sumExp > 0 ? s.weight / sumExp : 1 / this.tokens.length;
    });

    // Draw Attention Arcs (Beams) from Query to all Keys
    scores.forEach(s => {
      const key = s.token;
      if (key.id === queryToken.id) return;

      const w = s.weight;
      const alpha = Math.min(0.9, Math.max(0.08, w * 3.2));
      const lineWidth = Math.max(1, w * 9);

      // Curve control point
      const midX = (queryToken.x + key.x) / 2;
      const midY = (queryToken.y + key.y) / 2;
      const offset = (w - 0.15) * 40;
      const ctrlX = midX - (key.y - queryToken.y) * 0.15;
      const ctrlY = midY + (key.x - queryToken.x) * 0.15;

      // Outer glow beam
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(queryToken.x, queryToken.y);
      ctx.quadraticCurveTo(ctrlX, ctrlY, key.x, key.y);
      ctx.strokeStyle = `rgba(0, 229, 255, ${alpha * 0.5})`;
      ctx.lineWidth = lineWidth + 3;
      ctx.stroke();

      // Core crisp line
      ctx.beginPath();
      ctx.moveTo(queryToken.x, queryToken.y);
      ctx.quadraticCurveTo(ctrlX, ctrlY, key.x, key.y);
      ctx.strokeStyle = `rgba(0, 229, 255, ${alpha})`;
      ctx.lineWidth = lineWidth;
      ctx.stroke();

      // Small weight badge floating along the midpoint of strong attention arcs
      if (w > 0.14) {
        ctx.fillStyle = "rgba(7, 9, 14, 0.9)";
        ctx.strokeStyle = "rgba(0, 229, 255, 0.4)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(ctrlX - 18, ctrlY - 9, 36, 18, 4);
        ctx.fill();
        ctx.stroke();

        ctx.font = "700 10px 'Poppins', -apple-system, sans-serif";
        ctx.fillStyle = "#00e5ff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${(w * 100).toFixed(0)}%`, ctrlX, ctrlY);
      }
      ctx.restore();
    });

    // Draw Tokens
    this.tokens.forEach(tok => {
      const isQuery = tok.id === queryToken.id;
      const tokWidth = Math.max(82, tok.text.length * 9 + 28);
      const tokHeight = 34;

      // Query halo
      if (isQuery) {
        const glow = ctx.createRadialGradient(tok.x, tok.y, 0, tok.x, tok.y, 55);
        glow.addColorStop(0, "rgba(0, 229, 255, 0.5)");
        glow.addColorStop(1, "transparent");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(tok.x, tok.y, 55, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pill container
      ctx.save();
      ctx.fillStyle = isQuery ? "rgba(0, 229, 255, 0.18)" : "rgba(10, 16, 26, 0.9)";
      ctx.strokeStyle = isQuery ? "#00e5ff" : "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = isQuery ? 2 : 1;

      ctx.beginPath();
      ctx.roundRect(tok.x - tokWidth / 2, tok.y - tokHeight / 2, tokWidth, tokHeight, 100);
      ctx.fill();
      ctx.stroke();

      // Token indicator dot
      ctx.fillStyle = isQuery ? "#00e5ff" : "rgba(255, 255, 255, 0.5)";
      ctx.beginPath();
      ctx.arc(tok.x - tokWidth / 2 + 15, tok.y, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Text label
      ctx.font = isQuery ? "700 12px 'Poppins', -apple-system, sans-serif" : "600 12px 'Poppins', -apple-system, sans-serif";
      ctx.fillStyle = isQuery ? "#FFFFFF" : "rgba(255, 255, 255, 0.85)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tok.text, tok.x + 6, tok.y);

      // Query badge above
      if (isQuery) {
        ctx.font = "800 9px 'Poppins', -apple-system, sans-serif";
        ctx.fillStyle = "#00e5ff";
        ctx.fillText("QUERY TOKEN [Q]", tok.x, tok.y - 26);
      }
      ctx.restore();
    });

    // Telemetry Footer
    ctx.save();
    ctx.font = "600 11px 'Poppins', -apple-system, sans-serif";
    ctx.fillStyle = "rgba(0, 229, 255, 0.9)";
    ctx.fillText(`TRANSFORMER SELF-ATTENTION // ACTIVE QUERY: "${queryToken.text.toUpperCase()}"`, 28, this.height - 20);
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.fillText("HOVER TO FOCUS QUERY // CLICK TO RE-SEED LATENT MANIFOLD", this.width - 28, this.height - 20);
    ctx.restore();
  }
}
