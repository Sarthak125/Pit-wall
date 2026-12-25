/** The rival during a real lap: our car's outline as a see-through ghost in one colour, so nobody takes it for the car itself. */
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, ShaderMaterial, Vector3, type Object3D } from 'three';

/** One shape of the whole car, because a second car of some 60 pieces would cost twice the drawing. */
function wholeCar(parts: Object3D[]) {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const v = new Vector3();
  for (const part of parts) part.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const { position: p, normal: n } = o.geometry.attributes;
    const first = position.length / 3;
    for (let i = 0; i < p.count; i++) {
      position.push(...v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray());
      normal.push(...v.fromBufferAttribute(n, i).transformDirection(o.matrixWorld).toArray());
    }
    for (const i of o.geometry.index!.array) index.push(first + i);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setIndex(index);
  return g;
}

/** `parts` has to be the car in one piece. */
export function createGhost(parts: Object3D[]) {
  const geometry = wholeCar(parts);
  // First only how far away it is, so that its far side and its insides do not show through.
  const nearest = new MeshBasicMaterial({ colorWrite: false });
  const uniforms = { uColour: { value: new Color() }, uShow: { value: 1 } };
  const glow = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main() { vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform vec3 uColour; uniform float uShow; varying vec3 vN; varying vec3 vP;
      void main() {
        float edge = 1.0 - abs(dot(normalize(vN), normalize(vP)));
        gl_FragColor = vec4(mix(uColour, vec3(1.0), 0.05 + 0.45 * edge * edge), uShow * (0.4 + 0.5 * edge) * (1.0 - smoothstep(140.0, 420.0, -vP.z)));
        #include <colorspace_fragment>
      }`,
  });
  const [mask, body] = [new Mesh(geometry, nearest), new Mesh(geometry, glow)];
  // After the road, which is see-through too.
  mask.renderOrder = 4;
  body.renderOrder = 5;
  nearest.transparent = true;
  const group = new Group().add(mask, body);
  group.matrixAutoUpdate = false;
  return { group, uniforms, dispose() { geometry.dispose(); nearest.dispose(); glow.dispose(); } };
}
