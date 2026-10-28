export interface DataPoint {
  id: string;
  x: number;
  y: number;
  label: 0 | 1;
  radius: number;
  isDragging?: boolean;
}

export class DecisionBoundaryEngine {
  private width: number = 800;
  private height: number = 400;
  private points: DataPoint[] = [];
  private activeClass: 0 | 1 = 0;
  private mousePos: { x: number; y: number } | null = null;
  private draggedPoint: DataPoint | null = null;
  private time: number = 0;
  private epoch: number = 42;
  private accuracy: number = 96.8;

  // Grid for boundary computation
  private gridCols: number = 40;
  private gridRows: number = 24;
  private gridValues: number[][] = [];

  constructor(width: number, height: number) {
    this.resize(width, height);
  }

  public resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    if (this.points.length === 0) {
      this.resetDataset();
    }
    this.recomputeBoundary();
  }

  public resetDataset() {
    this.points = [];
    const cx = this.width / 2;
    const cy = this.height / 2;
    const spread = Math.min(this.width, this.height) * 0.28;

    // Cluster A (Class 0 - Cyan) centered slightly to the left/top
    const clusterA_x = cx - spread * 0.7;
    const clusterA_y = cy - spread * 0.3;
    for (let i = 0; i < 14; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * spread * 0.65;
      this.points.push({
        id: `p_a_${i}`,
        x: clusterA_x + Math.cos(angle) * r,
        y: clusterA_y + Math.sin(angle) * r,
        label: 0,
        radius: 5
      });
    }

    // Cluster B (Class 1 - Violet) centered slightly to the right/bottom
    const clusterB_x = cx + spread * 0.7;
    const clusterB_y = cy + spread * 0.3;
    for (let i = 0; i < 14; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * spread * 0.65;
      this.points.push({
        id: `p_b_${i}`,
        x: clusterB_x + Math.cos(angle) * r,
        y: clusterB_y + Math.sin(angle) * r,
        label: 1,
        radius: 5
      });
    }

    this.recomputeBoundary();
  }

  public setActiveClass(cls: 0 | 1) {
    this.activeClass = cls;
  }

  public getActiveClass(): 0 | 1 {
    return this.activeClass;
  }

  public addPoint(x: number, y: number, label?: 0 | 1) {
    const lbl = label !== undefined ? label : this.activeClass;
    this.points.push({
      id: `p_${Date.now()}_${Math.random()}`,
      x,
      y,
      label: lbl,
      radius: 6
    });
    this.epoch++;
    this.recomputeBoundary();
  }

  public setMousePos(x: number | null, y: number | null) {
    if (x === null || y === null) {
      this.mousePos = null;
    } else {
      this.mousePos = { x, y };
      if (this.draggedPoint) {
        this.draggedPoint.x = x;
        this.draggedPoint.y = y;
        this.recomputeBoundary();
      }
    }
  }

  public handlePointerDown(x: number, y: number): boolean {
    // Check if clicked near an existing point to drag
    for (const p of this.points) {
      if (Math.hypot(p.x - x, p.y - y) < 16) {
        this.draggedPoint = p;
        p.isDragging = true;
        return true;
      }
    }
    // Otherwise add new point
    this.addPoint(x, y);
    return false;
  }

  public handlePointerUp() {
    if (this.draggedPoint) {
      this.draggedPoint.isDragging = false;
      this.draggedPoint = null;
    }
  }

  private recomputeBoundary() {
    if (this.points.length === 0) return;

    this.gridValues = [];
    const cellW = this.width / this.gridCols;
    const cellH = this.height / this.gridRows;

    // RBF Kernel bandwidth
    const sigma = Math.min(this.width, this.height) * 0.22;
    const gamma = 1 / (2 * sigma * sigma);

    let correct = 0;

    for (let r = 0; r <= this.gridRows; r++) {
      const row: number[] = [];
      const py = r * cellH;
      for (let c = 0; c <= this.gridCols; c++) {
        const px = c * cellW;

        // Predict probability P(y=0) using kernel weighting
        let sumA = 0;
        let sumB = 0;

        for (const pt of this.points) {
          const d2 = (px - pt.x) ** 2 + (py - pt.y) ** 2;
          const k = Math.exp(-d2 * gamma);
          if (pt.label === 0) {
            sumA += k;
          } else {
            sumB += k;
          }
        }

        // Softmax probability for Class 0
        const prob = sumA + sumB > 0.0001 ? sumA / (sumA + sumB) : 0.5;
        row.push(prob);
      }
      this.gridValues.push(row);
    }

    // Compute training accuracy
    for (const pt of this.points) {
      let sumA = 0;
      let sumB = 0;
      for (const other of this.points) {
        if (other.id === pt.id) continue;
        const d2 = (pt.x - other.x) ** 2 + (pt.y - other.y) ** 2;
        const k = Math.exp(-d2 * gamma);
        if (other.label === 0) sumA += k;
        else sumB += k;
      }
      const pred = sumA >= sumB ? 0 : 1;
      if (pred === pt.label) correct++;
    }

    this.accuracy = this.points.length > 0 ? (correct / this.points.length) * 100 : 100;
  }

  public update(dt: number) {
    this.time += dt;
  }

  public render(ctx: CanvasRenderingContext2D) {
    ctx.clearRect(0, 0, this.width, this.height);

    const cellW = this.width / this.gridCols;
    const cellH = this.height / this.gridRows;

    // Render soft confidence surface heatmap
    if (this.gridValues.length > 0) {
      for (let r = 0; r < this.gridRows; r++) {
        for (let c = 0; c < this.gridCols; c++) {
          const p = this.gridValues[r][c];
          const x = c * cellW;
          const y = r * cellH;

          // Color: Class 0 (Cyan) vs Class 1 (Violet)
          if (p > 0.52) {
            const alpha = Math.min(0.24, (p - 0.5) * 0.45);
            ctx.fillStyle = `rgba(0, 229, 255, ${alpha})`;
            ctx.fillRect(x, y, cellW + 1, cellH + 1);
          } else if (p < 0.48) {
            const alpha = Math.min(0.24, (0.5 - p) * 0.45);
            ctx.fillStyle = `rgba(168, 85, 247, ${alpha})`;
            ctx.fillRect(x, y, cellW + 1, cellH + 1);
          }
        }
      }

      // Marching squares or contour threshold line at P = 0.5
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 4]);

      for (let r = 0; r < this.gridRows; r++) {
        for (let c = 0; c < this.gridCols; c++) {
          const p1 = this.gridValues[r][c];
          const p2 = this.gridValues[r][c + 1];
          const p3 = this.gridValues[r + 1][c];

          // Horizontal edge crossing
          if ((p1 - 0.5) * (p2 - 0.5) < 0) {
            const frac = Math.abs(p1 - 0.5) / (Math.abs(p1 - 0.5) + Math.abs(p2 - 0.5) + 0.0001);
            const crossX = (c + frac) * cellW;
            const crossY = r * cellH;
            ctx.strokeRect(crossX, crossY, 1.5, 1.5);
          }
          // Vertical edge crossing
          if ((p1 - 0.5) * (p3 - 0.5) < 0) {
            const frac = Math.abs(p1 - 0.5) / (Math.abs(p1 - 0.5) + Math.abs(p3 - 0.5) + 0.0001);
            const crossX = c * cellW;
            const crossY = (r + frac) * cellH;
            ctx.strokeRect(crossX, crossY, 1.5, 1.5);
          }
        }
      }
      ctx.restore();
    }

    // Subtle coordinate grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    for (let x = 0; x < this.width; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }
    for (let y = 0; y < this.height; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }

    // Draw Data Points
    this.points.forEach(pt => {
      const isClass0 = pt.label === 0;
      const color = isClass0 ? "#00e5ff" : "#a855f7";
      const glowColor = isClass0 ? "rgba(0, 229, 255, 0.5)" : "rgba(168, 85, 247, 0.5)";

      // Glow halo
      const halo = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, 14);
      halo.addColorStop(0, glowColor);
      halo.addColorStop(1, "transparent");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 14, 0, Math.PI * 2);
      ctx.fill();

      // Outer ring
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius + (pt.isDragging ? 2 : 0), 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Core fill
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius - 1.5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });

    // Draw Mouse Cursor Crosshair & Inference Telemetry
    if (this.mousePos) {
      const mx = this.mousePos.x;
      const my = this.mousePos.y;

      ctx.save();
      ctx.strokeStyle = "rgba(0, 229, 255, 0.35)";
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);

      // Crosshair lines
      ctx.beginPath();
      ctx.moveTo(mx, 0);
      ctx.lineTo(mx, this.height);
      ctx.moveTo(0, my);
      ctx.lineTo(this.width, my);
      ctx.stroke();

      // Calculate confidence at cursor
      const cellW = this.width / this.gridCols;
      const cellH = this.height / this.gridRows;
      const c = Math.max(0, Math.min(this.gridCols, Math.floor(mx / cellW)));
      const r = Math.max(0, Math.min(this.gridRows, Math.floor(my / cellH)));
      const pA = this.gridValues[r] ? this.gridValues[r][c] || 0.5 : 0.5;
      const pB = 1 - pA;

      // Tooltip probe box
      const boxW = 140;
      const boxH = 46;
      const boxX = mx + 16 + boxW > this.width ? mx - boxW - 16 : mx + 16;
      const boxY = my + 16 + boxH > this.height ? my - boxH - 16 : my + 16;

      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(7, 11, 18, 0.92)";
      ctx.strokeStyle = "rgba(0, 229, 255, 0.4)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.font = "700 11px 'Poppins', -apple-system, sans-serif";
      ctx.fillStyle = "#00e5ff";
      ctx.fillText(`CLASS A: ${(pA * 100).toFixed(1)}%`, boxX + 12, boxY + 19);
      ctx.fillStyle = "#c084fc";
      ctx.fillText(`CLASS B: ${(pB * 100).toFixed(1)}%`, boxX + 12, boxY + 35);
      ctx.restore();
    }

    // Telemetry Footer
    ctx.save();
    ctx.font = "600 11px 'Poppins', -apple-system, sans-serif";
    ctx.fillStyle = "rgba(0, 229, 255, 0.9)";
    ctx.fillText(`KERNEL CLASSIFIER ACCURACY: ${this.accuracy.toFixed(1)}% // SAMPLES: ${this.points.length}`, 28, this.height - 20);
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.fillText("CLICK TO ADD SAMPLES // DRAG TO WARP BOUNDARY", this.width - 28, this.height - 20);
    ctx.restore();
  }
}
