/** The steering wheel's display while the car follows a real lap: a picture laid over the drawn display and lights of the model. */
import { CanvasTexture, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';

/** What the display shows. A null is a reading OpenF1 does not have. */
export interface Dash {
  speed: number | null;
  gear: number | null;
  throttle: number | null;
  brake: boolean;
  /** How many of the 15 lights are on. */
  lights: number;
  time: string;
}

const [W, H] = [1024, 572];
/** The wheel's face, as in scripts/car3d/build_car.py: across it, up it and towards the driver. */
const [ACROSS, UP, OUT] = [new Vector3(0, 0, 1), new Vector3(0.469, 0.883, 0), new Vector3(-0.883, 0.469, 0)];

export function createDash(wheel: Vector3) {
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = canvas.getContext('2d')!;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const material = new MeshBasicMaterial({ map, toneMapped: false });
  const mesh = new Mesh(new PlaneGeometry(0.094, 0.0525), material);
  mesh.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(ACROSS, UP, OUT));
  mesh.position.copy(wheel).addScaledVector(UP, 0.0218).addScaledVector(OUT, 0.0225);
  mesh.visible = false;
  let shown = '';
  const write = (text: string, x: number, y: number, size: number, colour = '#eef2f6') => {
    g.fillStyle = colour;
    g.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    g.fillText(text, x, y);
  };
  return {
    mesh,
    /** Draws the display, or hides it. Says whether anything changed. */
    show(d: Dash | null) {
      const next = JSON.stringify(d);
      if (next === shown) return false;
      shown = next;
      mesh.visible = !!d;
      if (!d) return true;
      g.fillStyle = '#07090c';
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 15; i++) {
        g.fillStyle = i < d.lights ? ['#2bd467', '#ff3b30', '#4db4ff'][Math.floor(i / 5)] : '#20252c';
        g.beginPath();
        g.arc(62 + i * 64.3, 48, 23, 0, Math.PI * 2);
        g.fill();
      }
      g.textAlign = 'center';
      write(d.gear == null ? '-' : d.gear ? String(d.gear) : 'N', W / 2, 408, 380, '#6fd3ff');
      write(d.speed == null ? '-' : String(d.speed), 195, 270, 170);
      write('KM/H', 195, 345, 58, '#8d97a5');
      write(d.time, W - 195, 270, 120);
      write('LAP TIME', W - 195, 345, 58, '#8d97a5');
      for (const [y, share, colour] of [[446, (d.throttle ?? 0) / 100, '#2bd467'], [506, d.brake ? 1 : 0, '#ff3b30']] as const) {
        g.fillStyle = '#20252c';
        g.fillRect(40, y, W - 80, 38);
        g.fillStyle = colour;
        g.fillRect(40, y, (W - 80) * share, 38);
      }
      map.needsUpdate = true;
      return true;
    },
    dispose() { mesh.geometry.dispose(); material.dispose(); map.dispose(); },
  };
}
