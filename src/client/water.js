// Suspended motes occupy a volume, with denser schools tracing two offset
// currents. Each seed retains its own depth, size and scintillation phase.
function seeded(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
const tau = Math.PI * 2;

export function createWater(T) {
  const group = new T.Group();
  const rng = seeded(260719);
  const flow = (angle, band, spread = 0) => {
    const d = 1 + spread + 0.06 * Math.sin(3 * angle + band);
    const a = angle + 0.24 * Math.sin(angle - band);
    const x = (1.45 + band * 0.23) * d * Math.cos(a);
    const y = (0.7 + band * 0.15) * d * Math.sin(a);
    return [x, y + 0.16 * x, -0.9 + 0.59 * Math.sin(a + 0.9 * band)];
  };
  const uniforms = {
    time: { value: 0 },
    ratio: { value: 1 },
    pale: { value: 0 },
    windowSize: { value: new T.Vector2() },
  };
  const hazeGeometry = new T.PlaneGeometry(2, 2);
  const hazeMaterial = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `
      uniform float pale, time;
      varying vec2 v;
      void main(){
        vec2 p=(v-.5)*2.;
        p.y-=.17*p.x;
        vec2 cell=p*vec2(1.,1.56);
        float r=length(cell);
        float a=atan(cell.y,cell.x);
        float eddy=r+.052*sin(3.*a+time*.038)+.027*cos(5.*a-time*.023);
        float ring=exp(-28.*pow(eddy-.72,2.));
        float strands=.57+.43*sin(5.*a-2.3*r+time*.025);
        float mist=ring*strands+exp(-5.*dot(p,p))*.30;
        vec2 edge=smoothstep(vec2(0.),vec2(.21),min(v,1.-v));
        vec3 hue=mix(vec3(.20,.36,.64),vec3(.55,.24,.49),.5+.5*cos(a-1.8));
        gl_FragColor=vec4(hue,mist*edge.x*edge.y*mix(.16,.073,pale));
      }`,
  });
  const haze = new T.Mesh(hazeGeometry, hazeMaterial);
  haze.renderOrder = -12;
  haze.frustumCulled = false;
  group.add(haze);
  const dots = [];
  const attributes = [];
  for (let i = 0; i < 900; i++) {
    const ambient = i < 280;
    const band = i % 3;
    const angle = rng() * tau;
    const jitter = (rng() + rng() + rng() - 1.5) * 0.23;
    const position = ambient
      ? [(rng() - 0.5) * 5.9, (rng() - 0.5) * 3.4, -2.5 + rng() * 3.5]
      : flow(angle, band, jitter);
    if (!ambient) {
      position[1] += (rng() - 0.5) * 0.055;
      position[2] += (rng() - 0.5) * 0.26;
    }
    dots.push(...position);
    const bright = rng();
    const size =
      bright > 0.967 ? 5 + rng() * 2.8 : bright > 0.79 ? 2.1 + rng() * 1.9 : 0.92 + rng() * 1.36;
    const tint = Math.min(
      1,
      Math.max(0, 0.5 + 0.45 * Math.cos(angle + band * 1.2) + (rng() - 0.5) * 0.42),
    );
    attributes.push(rng() * tau, tint, size, (ambient ? 0.53 : 0.78) * (0.38 + rng() * 0.62));
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(dots, 3));
  geometry.setAttribute('mote', new T.Float32BufferAttribute(attributes, 4));
  const particleMaterial = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec4 mote;
      uniform float time, ratio;
      varying vec4 vMote;
      void main() {
        vec3 p = position;
        p.xy += 0.014 * vec2(sin(time*0.25+mote.x),cos(time*0.37+mote.x));
        vec4 view = modelViewMatrix*vec4(p,1.);
        gl_Position = projectionMatrix*view;
        gl_PointSize = clamp((mote.z*2.+0.7)*ratio*6./-view.z, 1., 20.*ratio);
        vMote = vec4(mote.x, mote.y, mote.z, mote.w*(0.80+0.20*sin(time*0.84+mote.x)));
      }`,
    fragmentShader: `
      uniform float pale;
      uniform vec2 windowSize;
      varying vec4 vMote;
      void main() {
        vec2 q=gl_PointCoord*2.-1.;
        float r=length(q);
        float core=exp(-19.*r*r), bloom=exp(-4.8*r*r);
        float cross=pow(max(0.,1.-min(abs(q.x),abs(q.y))*8.),4.)*pow(max(0.,1.-r),2.);
        float light = core+bloom*0.37+step(5.,vMote.z)*cross*0.4;
        vec2 uv=gl_FragCoord.xy/windowSize;
        vec2 edge=smoothstep(vec2(0.),vec2(.11),min(uv,1.-uv));
        vec3 cool=mix(vec3(.48,.78,1.),vec3(.20,.39,.64),pale);
        vec3 rose=mix(vec3(1.,.64,.86),vec3(.57,.26,.49),pale);
        vec3 color=mix(cool,rose,vMote.y);
        color=mix(color,vec3(1.),core*.25*(1.-pale));
        gl_FragColor=vec4(color,light*vMote.w*edge.x*edge.y*(1.+pale*.20));
      }`,
  });
  const motes = new T.Points(geometry, particleMaterial);
  motes.renderOrder = 1;
  group.add(motes);

  // Short, overlapping filaments dissolve at both ends. Several threads pass
  // behind the swimmer, giving the suspended particles a coherent current.
  const filaments = [];
  for (let i = 0; i < 13; i++) {
    const points = [],
      alpha = [];
    const start = rng() * tau,
      length = 0.65 + rng() * 1.8;
    for (let j = 0; j < 90; j++) {
      const s = j / 89;
      points.push(...flow(start + s * length, i % 3, ((i % 4) - 1.5) * 0.039));
      alpha.push(Math.sin(s * Math.PI) ** 1.8 * (0.12 + 0.05 * (i % 3)));
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    g.setAttribute('a', new T.Float32BufferAttribute(alpha, 1));
    const m = new T.ShaderMaterial({
      uniforms: { pale: uniforms.pale, tint: { value: i % 2 } },
      depthWrite: false,
      transparent: true,
      toneMapped: false,
      vertexShader:
        'attribute float a; varying float v; void main(){v=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying float v;uniform float pale,tint;void main(){vec3 ink=mix(vec3(.52,.59,.89),vec3(.85,.59,.79),tint);gl_FragColor=vec4(mix(ink,ink*0.49,pale),v*.66);}',
    });
    const line = new T.Line(g, m);
    group.add(line);
    filaments.push(line);
  }

  const count = 155;
  const wakeGeom = new T.BufferGeometry();
  const positions = new Float32Array(count * 3),
    strengths = new Float32Array(count);
  const params = new Float32Array(count * 2);
  const ages = new Float32Array(count).fill(99);
  const drifting = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    params[i * 2] = rng();
    params[i * 2 + 1] = rng();
  }
  wakeGeom.setAttribute(
    'position',
    new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage),
  );
  wakeGeom.setAttribute('alpha', new T.BufferAttribute(strengths, 1).setUsage(T.DynamicDrawUsage));
  wakeGeom.setAttribute('seed', new T.BufferAttribute(params, 2));
  const wm = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader:
      'attribute float alpha;attribute vec2 seed;uniform float ratio;varying float v;varying float k;void main(){v=alpha;k=seed.y;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=(2.3+4.6*seed.x)*ratio*6./-p.z;}',
    fragmentShader:
      'uniform float pale;varying float v,k;void main(){float r=length(gl_PointCoord*2.-1.);vec3 c=mix(vec3(.60,.81,1.),vec3(1.,.60,.84),k);gl_FragColor=vec4(mix(c,c*.52,pale),v*exp(-6.7*r*r));}',
  });
  const wake = new T.Points(wakeGeom, wm);
  wake.frustumCulled = false;
  wake.renderOrder = 2;
  group.add(wake);
  let cursor = 0,
    debt = 0;
  return {
    object: group,
    configure(width, height, ratio, light) {
      uniforms.ratio.value = ratio;
      uniforms.windowSize.value.set(width * ratio, height * ratio);
      uniforms.pale.value = light ? 1 : 0;
    },
    update(dt, fish, tail) {
      uniforms.time.value = fish.time;

      debt += dt * (12 + fish.speed * 24 + Math.abs(fish.turn) * 12);
      while (debt >= 1) {
        debt--;
        const i = cursor,
          j = i * 3;
        cursor = (cursor + 1) % count;
        ages[i] = 0;
        positions[j] = tail.x + (rng() - 0.5) * 0.035;
        positions[j + 1] = tail.y + (rng() - 0.5) * 0.07;
        positions[j + 2] = tail.z + (rng() - 0.5) * 0.05;
        drifting[j] = -0.15 * Math.cos(fish.yaw) + (rng() - 0.5) * 0.12;
        drifting[j + 1] = 0.055 + (rng() - 0.5) * 0.12;
        drifting[j + 2] = -0.12 * Math.sin(fish.yaw) + (rng() - 0.5) * 0.15;
      }
      for (let i = 0; i < count; i++) {
        const age = (ages[i] += dt),
          j = i * 3;
        if (age >= 2.65) {
          strengths[i] = 0;
          continue;
        }
        positions[j] += dt * (drifting[j] + 0.085 * Math.sin(age * 3.7 + params[i * 2] * tau));
        positions[j + 1] +=
          dt * (drifting[j + 1] + 0.115 * Math.cos(age * 2.9 + params[i * 2 + 1] * tau));
        positions[j + 2] += dt * drifting[j + 2];
        strengths[i] = Math.min(1, age * 8) * (1 - age / 2.65) ** 1.7 * 0.74;
      }
      wakeGeom.attributes.position.needsUpdate = true;
      wakeGeom.attributes.alpha.needsUpdate = true;
    },
    dispose() {
      hazeGeometry.dispose();
      hazeMaterial.dispose();
      geometry.dispose();
      particleMaterial.dispose();
      wakeGeom.dispose();
      wm.dispose();
      for (const line of filaments) {
        line.geometry.dispose();
        line.material.dispose();
      }
    },
  };
}
