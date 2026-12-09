// A pearl gourami-inspired body and veil fins, modelled in fish-local coordinates.
// The nose is at the origin. +Y is dorsal and +Z faces the starboard camera.
const TAU = Math.PI * 2;
const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

// Shape-preserving cubic interpolation keeps the forehead and peduncle smooth.
function profile(points, x, col) {
  if (x <= points[0][0]) return points[0][col];
  let i = 1;
  while (i < points.length - 1 && x > points[i][0]) i++;
  const a = points[i - 1], b = points[i];
  const h = b[0] - a[0], t = clamp((x - a[0]) / h);
  const slope = (j) => (points[j][col] - points[j - 1][col]) / (points[j][0] - points[j - 1][0]);
  const tangent = (j) => {
    if (j === 0) return slope(1);
    if (j === points.length - 1) return slope(j);
    const p = slope(j), q = slope(j + 1);
    return p * q > 0 ? (2 * p * q) / (p + q) : 0;
  };
  return (1 + 2 * t) * (1 - t) ** 2 * a[col] + t * (1 - t) ** 2 * h * tangent(i - 1)
    + (3 - 2 * t) * t ** 2 * b[col] + (t - 1) * t ** 2 * h * tangent(i);
}

// Distance behind nose, centreline, height and half-beam.
const sections = [
  [0, .029, .003, .004], [.023, .027, .033, .052], [.070, .030, .076, .094],
  [.145, .037, .124, .132], [.245, .039, .164, .155], [.39, .028, .191, .170],
  [.53, .018, .190, .161], [.69, .009, .167, .140], [.86, .000, .127, .101],
  [1.02, -.008, .080, .062], [1.13, -.017, .058, .042], [1.22, -.020, .042, .028],
  [1.28, -.019, .018, .014], [1.302, -.019, .001, .001],
];
function bodyAt(x) {
  return {y:profile(sections,x,1), h:profile(sections,x,2), w:profile(sections,x,3)};
}
function surface(x, y, side, inset = 0) {
  const p = bodyAt(x);
  return [ -x, y, side * (p.w * Math.sqrt(Math.max(.003, 1 - ((y - p.y) / p.h) ** 2)) + inset) ];
}

const deformation = /* glsl */`
uniform float fishTime, fishBeat, fishSpeed, fishTurn, tailYaw, tailPitch;
vec3 swim(vec3 p, float edge, float fin){
  float along = clamp(-p.x / 2.48, 0., 1.);
  float rear = smoothstep(.13, 1., along);
  float phase = fishBeat - along * 6.8;
  float wave = sin(phase);
  float drive = (.172 + .12 * fishSpeed) * rear * rear;
  float sweep = drive * wave - fishTurn * .17 * rear;
  float finWave = sin(phase + 1.0 + p.y * 3.3);
  p.z += sweep;
  p.y += (.005 + .024 * rear) * rear * sin(phase * .89 + .6);
  p.x += .038 * rear * wave * wave;
  if (fin > .5) {
    float veil = edge * edge;
    if (fin < 3.5) {
      p.z += veil * ((.071 + .018 * fishSpeed) * finWave
             + .029 * sin(phase * .88 + p.y * 12. + 1.));
      p.y += veil * (.036 * sin(phase + p.y * 4.5) + .018 * sin(fishTime * 1.23 + p.x * 4.1));
    } else {
      float hand = sign(p.z);
      p.z += hand * veil * .080 * sin(fishBeat * .94 + hand * .31);
      p.y += veil * .062 * sin(fishBeat * .94 + hand * .31 - 1.2);
      p.x += veil * .045 * sin(fishBeat * .94 + hand * .31 + .53);
    }
  }
  float lag=smoothstep(.16,1.,along);
  float a=tailYaw*lag, b=tailPitch*lag;
  float x=p.x+.40;
  float afterYaw=cos(a)*x+sin(a)*p.z;
  p.z=cos(a)*p.z-sin(a)*x;
  p.x=cos(b)*afterYaw+sin(b)*p.y-.40;
  p.y=cos(b)*p.y-sin(b)*afterYaw;
  return p;
}
vec3 swimNormal(vec3 p, vec3 n, float edge, float fin) {
  float dx=.003;
  vec3 c=swim(p,edge,fin);
  vec3 x=(swim(p+vec3(dx,0.,0.),edge,fin)-c)/dx;
  vec3 y=(swim(p+vec3(0.,dx,0.),edge,fin)-c)/dx;
  vec3 z=(swim(p+vec3(0.,0.,dx),edge,fin)-c)/dx;
  return normalize(mat3(cross(y,z),cross(z,x),cross(x,y))*n);
}
`;

const scalePattern = /* glsl */`
  // Scales overlap in staggered rows. Their visible posterior edges form
  // short crescents. The crown, eye socket and mouth have smooth skin.
  vec2 skin = vec2(fishSkinUV.x*27., fishSkinUV.y*24.);
  float row=floor(skin.y);
  float col=skin.x+.5*mod(row,2.);
  vec2 cell=vec2(fract(col)-.5,fract(skin.y)-.5);
  float h=fract(sin(dot(vec2(floor(col),row),vec2(35.47,17.73)))*4375.31);
  float arc=.15-.91*cell.y*cell.y+.025*(h-.5);
  float dd=abs(cell.x-arc);
  float aa=max(.018,fwidth(col)*.53);
  float mask=smoothstep(.265,.39,fishSkinUV.x)*(1.-smoothstep(.80,.96,fishSkinUV.x));
  float sides=1.-smoothstep(.70,1.,abs(sin(fishSkinUV.y*6.2831853)));
  float cres=(1.-smoothstep(.014,.035+aa,dd))*(1.-smoothstep(.32,.51,abs(cell.y)));
  diffuseColor.rgb *= 1.+mask*sides*(.105*(h-.5)+.045*cres-.09*exp(-24.*abs(cell.x-arc-.085)));
  diffuseColor.rgb += mask*sides*cres*mix(vec3(.018,.054,.082),vec3(.084,.030,.063),h)*(.6+h*.55);
  vec2 glint=vec2(cell.x-.08,cell.y-.09);
  float fleck=(1.-smoothstep(.027,.064+aa,length(glint)))*step(.68,h);
  diffuseColor.rgb+=mask*sides*fleck*vec3(.19,.22,.32);
`;

function sectionMesh(THREE, slices, rings, point) {
  const positions=[], uvs=[], colors=[], indices=[];
  for(let i=0;i<=slices;i++){
    for(let j=0;j<=rings;j++){
      const u=i/slices, v=j/rings, item=point(u,v);
      positions.push(...item.p); uvs.push(u,v);
      if(item.c) colors.push(item.c.r,item.c.g,item.c.b);
      if(i<slices && j<rings){
        const a=i*(rings+1)+j, b=a+rings+1;
        indices.push(a,a+1,b,a+1,b+1,b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  if(colors.length) g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

function bodyGeometry(THREE) {
  const belly=new THREE.Color('#cbc3c9'), sapphire=new THREE.Color('#3b558c'),
    pearl=new THREE.Color('#a5aec8'), rose=new THREE.Color('#ac688c'),
    dorsal=new THREE.Color('#383758'), lateral=new THREE.Color('#6bb5c6'),
    cheek=new THREE.Color('#cb7795'), tailRoot=new THREE.Color('#6664a8');
  return sectionMesh(THREE,92,56,(u,v)=>{
    const x=u*1.302, a=v*TAU, level=Math.sin(a), p=bodyAt(x);
    const head=1-smooth(.14,.49,x), ear=Math.exp(-((x-.31)**2)/.012);
    const y=p.y+p.h*level;
    const c=belly.clone().lerp(pearl,smooth(-.90,-.32,level));
    c.lerp(sapphire,.87*smooth(-.46,.26,level)*(1.-head*.19));
    c.lerp(dorsal,.73*smooth(.31,.94,level));
    c.lerp(rose,.35*head+.43*Math.exp(-((level-.49)**2)/.036)*smooth(.2,.48,x));
    c.lerp(cheek,.40*ear*Math.exp(-((level+.27)**2)/.15));
    c.lerp(lateral,.54*Math.exp(-((level+.15+.055*Math.sin(x*4))**2)/.011)*smooth(.27,.49,x));
    c.lerp(tailRoot,.96*smooth(.90,1.25,x));
    c.multiplyScalar(1-.28*smooth(.25,.92,level));
    return {p:[-x,y,p.w*Math.cos(a)],c};
  });
}

// Each ray runs from an anatomical insertion to the free edge. Thickness
// tapers towards the tip. The two skins and their joined rim enclose volume.
function finGeometry(THREE, rows, kind, point) {
  const spans=40, positions=[], uvs=[], indices=[];
  const layer=(spans+1)*(rows+1);
  for(let side=0;side<2;side++){
    for(let i=0;i<=spans;i++){
      for(let j=0;j<=rows;j++){
        const u=i/spans, v=j/rows;
        const [x,y,z,hand=1]=point(u,v);
        const thickness=(.0008+.006*(1-u)**2)*(side===0 ? 1:-1);
        positions.push(x,y,z+hand*thickness);
        uvs.push(u,v);
        if(i<spans && j<rows){
          const a=side*layer+i*(rows+1)+j,b=a+rows+1;
          if(side===0) indices.push(a,b,a+1,b,b+1,a+1);
          else indices.push(a,a+1,b,b,a+1,b+1);
        }
      }
    }
  }
  const seam=(a,b)=>indices.push(a,b,a+layer,b,b+layer,a+layer);
  for(let j=0;j<rows;j++){ seam(j+1,j); seam(spans*(rows+1)+j,spans*(rows+1)+j+1); }
  for(let i=0;i<spans;i++){seam(i*(rows+1),(i+1)*(rows+1));seam((i+1)*(rows+1)+rows,i*(rows+1)+rows);}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  g.setIndex(indices);g.computeVertexNormals();
  // Front-facing shell must represent the corresponding outer wall.
  const normal=g.attributes.normal, p=g.attributes.position;
  const idx=Math.floor(spans*.5)*(rows+1)+Math.floor(rows*.5);
  if(normal.getZ(idx)*(p.getZ(idx)-p.getZ(idx+layer))<0){
    const index=g.index.array;
    for(let k=0;k<index.length;k+=3) [index[k+1],index[k+2]]=[index[k+2],index[k+1]];
    g.computeVertexNormals();
  }
  return g;
}

const finVertex=/* glsl */`
  ${deformation}
  uniform float finType;
  varying vec2 finUV;
  varying vec3 finView,finNormal;
  void main(){
    finUV=uv;
    vec3 pos=swim(position,uv.x,finType);
    vec4 mv=modelViewMatrix*vec4(pos,1.);
    finNormal=normalize(normalMatrix*swimNormal(position,normal,uv.x,finType));
    finView=-mv.xyz;
    gl_Position=projectionMatrix*mv;
  }
`;
const finFragment=/* glsl */`
  uniform float finType,rayCount,fishTime;
  varying vec2 finUV;
  varying vec3 finView,finNormal;
  float band(float d,float w){
    float aa=clamp(fwidth(d)*.60,.014,.22);
    return 1.-smoothstep(w,w+aa,abs(d));
  }
  void main(){
    float u=finUV.x,v=finUV.y;
    float fan=finType<1.5 ? 1.:0.;
    float fanAngle=v*rayCount + .14*sin(v*31.4)+.08*sin(v*19.+u*4.) + .10*sin(u*6.+v*8.)*sin(u*3.14159);
    float id=floor(fanAngle+.5);
    float seed=fract(sin(id*13.61+finType*6.18)*4835.32);
    float ray=fract(fanAngle+.5)-.5;
    float fork=smoothstep(.39+.19*seed,.95,u)*(.15+.17*seed);
    float strength=band(ray-fork,.010+.025*seed)*(1.-.20*u);
    strength+=band(ray+fork,.009)*smoothstep(.47+.17*seed,.83,u)*(.25+.53*seed);
    float texture=sin(u*(51.+id*.57)+id*42.7)*.5+.5;
    strength*=.63+.20*texture+.17*seed;
    float secondary=band(abs(ray)-.43,.008)*smoothstep(.49,.91,u)*seed;
    float fold=sin(v*(fan>0.5?27.:21.)+u*3.8+.75*sin(v*9.));
    float crest=.5+.5*fold;
    vec3 n=normalize(finNormal), V=normalize(finView);
    float facing=abs(dot(n,V));
    float frost=pow(1.-facing,2.);
    float incident=.5+.5*dot(n,normalize(vec3(-.52,.69,.50)));
    float silk=.5+.5*sin(v*19.+u*6.5+sin(u*4.+v*11.));
    float pink=smoothstep(.10,.77,.68*u+.30*cos(v*6.6+u*3.2)+.13*crest-.10);
    float blue=smoothstep(.12,.88,.53+.28*sin(v*8.9-u*4.1)+.17*fold);
    vec3 pigment=mix(vec3(.034,.024,.142),vec3(.023,.116,.47),blue);
    pigment=mix(pigment,vec3(.31,.050,.33),pink*.75);
    float satin=smoothstep(.60,.98,silk)*(.31+.69*u);
    vec3 dyedLight=mix(vec3(.044,.213,.67),vec3(.65,.108,.286),pink);
    pigment+=dyedLight*(.13+.69*satin+.28*crest)*(.43+.55*incident);
    float rimWarm=clamp(pink+.32*u+.28*satin,0.,1.);
    vec3 rayColor=mix(vec3(.085,.33,.85),vec3(.84,.26,.40),rimWarm);
    float hem=band(1.-u,.0037);
    float margin=band(min(v,1.-v),.0032);
    float fringes=min(1.,hem*(.43+.52*crest)+margin*.72);
    float pearl=pow(crest,4.)*(.40+.60*incident);
    vec3 col=pigment+rayColor*(strength*(.30+.42*pearl)+secondary*.19+fringes*.63);
    col+=vec3(.28,.25,.36)*(strength*.26+fringes*.64)*pearl;
    col+=mix(vec3(.13,.19,.45),vec3(.38,.12,.26),pink)*frost*.36;
    float edgeAir=smoothstep(.65,1.,u)*(1.-.70*crest);
    float dens=.48+.13*incident+.10*crest+.06*(1.-u)+.055*fan-.22*edgeAir;
    float alpha=clamp(dens+strength*.23+secondary*.08+fringes*.26,.29,.96);
    gl_FragColor=vec4(col,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const tailEdge=[
  [0,-2.44,-.52],[.06,-2.30,-.52],[.17,-2.16,-.49],[.27,-2.055,-.39],
  [.39,-2.11,-.31],[.52,-2.22,-.24],[.62,-2.08,-.11],[.73,-2.035,.015],
  [.83,-2.105,.145],[.92,-2.16,.22],[1,-2.28,.292]
];
const topEdge=[
  [0,-.47,.164],[.11,-.65,.304],[.25,-.86,.432],[.48,-1.17,.467],
  [.68,-1.40,.409],[.85,-1.56,.364],[1,-1.82,.407]
];
const bottomEdge=[
  [0,-.47,-.142],[.15,-.68,-.25],[.34,-.94,-.332],[.58,-1.18,-.319],
  [.79,-1.40,-.276],[1,-1.68,-.306]
];
function tail(u,v) {
  const fan=(v-.5)*2;
  const toX=profile(tailEdge,v,1)+.027*Math.sin(v*16*Math.PI)*Math.sin(v*Math.PI);
  const toY=profile(tailEdge,v,2);
  const y=mix(-.020+.055*fan,toY,u) + Math.sin(Math.PI*u)*(.051-.064*fan);
  const x=mix(-1.175-.045*Math.cos(fan*1.7),toX,u);
  const ridge=.013*Math.cos(TAU*(v*19+.14*Math.sin(v*31.4)+.08*Math.sin(v*19+u*4)));
  const folds=(ridge+.086*Math.sin(v*TAU*2.2+u*2.7)+.030*Math.sin(v*TAU*5.1-u));
  return [x,y,Math.sin(Math.PI*u)*.084+u**1.26*folds];
}
function median(u,v,upper) {
  const x=mix(.478,1.18,v);
  const p=bodyAt(x), hand=upper?1:-1, edge=upper?topEdge:bottomEdge;
  const ridge=.020*Math.sin(v*TAU*(upper?6.5:7))*Math.sin(Math.PI*v);
  const tipX=profile(edge,v,1)+ridge;
  const tipY=profile(edge,v,2)+hand*.010*Math.sin(v*TAU*4.5)*Math.sin(v*Math.PI);
  const y=mix(p.y+hand*p.h*.83,tipY,u)+hand*Math.sin(Math.PI*u)*(.035+.040*v);
  const z=hand*(.030*u+.051*u*u*Math.sin(v*TAU*1.7+u*1.3)+.025*Math.sin(v*13+u*1.9)*u);
  return [mix(-x,tipX,u)-.034*Math.sin(Math.PI*u),y,z];
}
function paired(u,v,side,pelvic) {
  if(pelvic) {
    const x=mix(.43,.56,v), p=bodyAt(x);
    const endX=-.64-.32*v-.11*Math.sin(v*Math.PI);
    const y=mix(p.y-p.h*.70,-.232-.167*v+.023*Math.sin(v*Math.PI),u);
    return [mix(-x,endX,u),y-.052*Math.sin(Math.PI*u),side*mix(p.w*.53,.167+.067*(1-v),u),side];
  }
  const rootX=.40+.105*v, p=bodyAt(rootX);
  const tipX=-.51-.24*v-.305*Math.sin(Math.PI*v*.91);
  const tipY=-.014-.218*v-.091*Math.sin(Math.PI*v);
  const y=mix(.020-.091*v,tipY,u)+.019*Math.sin(Math.PI*u);
  const z=mix(p.w*.97,.29+.073*Math.sin(Math.PI*v)-.069*v,u)+.065*Math.sin(Math.PI*u);
  return [mix(-rootX,tipX,u),y,side*z,side];
}

export function createFish(THREE) {
  const group=new THREE.Group(); group.name='Veiltail';
  const uniforms={
    fishTime:{value:0},fishBeat:{value:0},fishSpeed:{value:0},fishTurn:{value:0},
    tailYaw:{value:0},tailPitch:{value:0}
  };
  const materials=new Set(), geometries=new Set();
  function add(g,m,name){
    const mesh=new THREE.Mesh(g,m);
    mesh.name=name; mesh.frustumCulled=false;
    group.add(mesh); materials.add(m); geometries.add(g);
    return mesh;
  }
  function skinMaterial(properties,scales=false){
    const mat=new THREE.MeshPhysicalMaterial(properties);
    mat.onBeforeCompile=(shader)=>{
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader=deformation+'\nvarying vec2 fishSkinUV;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nobjectNormal=swimNormal(position,objectNormal,0.,0.);');
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfishSkinUV=uv; transformed=swim(position,0.,0.);');
      if(scales){
        shader.fragmentShader='varying vec2 fishSkinUV;\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+scalePattern);
      }
    };
    mat.customProgramCacheKey=()=>scales?'pearl-scaled-skin-v1':'pearl-detail-v1';
    return mat;
  }
  const body=skinMaterial({vertexColors:true,roughness:.44,metalness:.14,clearcoat:.19,specularIntensity:.64,envMapIntensity:.60,
    clearcoatRoughness:.34,iridescence:.11,iridescenceIOR:1.26,iridescenceThicknessMinimum:110,iridescenceThicknessMaximum:300,
    emissive:0x24213a,emissiveIntensity:.32},true);
  add(bodyGeometry(THREE),body,'Fusiform body and scale field');
  const feature=(color,roughness=.5)=>skinMaterial({color,roughness,metalness:.06});
  const socket=feature('#665e79'), iris=feature('#9480a0',.33), pupil=feature('#263044',.24);
  const catchlight=skinMaterial({color:'#ecf0ec',emissive:'#9b9ea6',emissiveIntensity:.35,roughness:.3});
  const crease=feature('#968297'), rim=feature('#b897ad'), nostril=feature('#796979');
  function oval(name,xyz,radii,mat){
    const g=new THREE.SphereGeometry(1,22,14);
    g.scale(...radii);g.translate(...xyz);add(g,mat,name);
  }
  function line(name,coords,width,mat){
    const curve=new THREE.CatmullRomCurve3(coords.map(c=>new THREE.Vector3(...c)));
    const g=new THREE.TubeGeometry(curve,22,width,6,false);
    const pos=g.attributes.position, node=new THREE.Vector3(), center=new THREE.Vector3();
    for(let i=0;i<=22;i++){
      const t=i/22, taper=.14+.86*Math.sin(t*Math.PI)**.64;
      curve.getPointAt(t,center);
      for(let j=0;j<=6;j++){
        const index=i*7+j;
        node.fromBufferAttribute(pos,index).sub(center).multiplyScalar(taper).add(center);
        pos.setXYZ(index,node.x,node.y,node.z);
      }
    }
    g.computeVertexNormals();add(g,mat,name);
  }
  for(const side of [-1,1]){
    const sx=.194, sy=.073, pos=surface(sx,sy,side,.0015);
    oval('Orbital rim',pos,[.045,.042,.013],socket);
    oval('Iris',[pos[0]+.001,sy+.001,pos[2]+side*.007],[.038,.036,.013],iris);
    oval('Pupil',[pos[0]+.001,sy+.0005,pos[2]+side*.017],[.027,.027,.009],pupil);
    oval('Corneal glint',[pos[0]+.008,sy+.010,pos[2]+side*.025],[.0061,.0053,.0024],catchlight);
    oval('Nostril',surface(.094,.065,side,.0018),[.009,.0041,.0029],nostril);
    const gill=[[.298,.111],[.332,.090],[.363,.052],[.374,.004],[.361,-.042],[.336,-.071],[.316,-.081]];
    line('Opercular fold',gill.map(([x,y])=>surface(x,y,side,.0007)),.00235,crease);
    line('Iridescent edge of gill',gill.slice(1,-1).map(([x,y])=>surface(x-.005,y,side,.0013)),.00185,rim);
    const lips=[[.008,.019],[.021,.016],[.043,.010],[.067,.006],[.092,.003],[.105,.003]];
    line('Mouth seam',lips.map(([x,y])=>surface(x,y,side,.0008)),.0020,crease);
    line('Lower lip',lips.slice(1,-1).map(([x,y])=>surface(x+.001,y-.005,side,.0009)),.0016,rim);
  }

  function addFin(kind,count,rows,point,name){
    const shader=new THREE.ShaderMaterial({
      uniforms:{...uniforms,finType:{value:kind},rayCount:{value:count}},
      vertexShader:finVertex,fragmentShader:finFragment,
      transparent:true,depthWrite:false,side:THREE.FrontSide
    });
    add(finGeometry(THREE,rows,kind,point),shader,name);
  }
  addFin(1,19,92,tail,'Pleated caudal veil');
  addFin(2,15,72,(u,v)=>median(u,v,true),'Dorsal sail');
  addFin(3,14,64,(u,v)=>median(u,v,false),'Anal sail');
  for(const side of [-1,1]){
    addFin(4,9,40,(u,v)=>paired(u,v,side,false),'Paired pectoral fin');
    addFin(5,6,28,(u,v)=>paired(u,v,side,true),'Paired ventral streamer');
  }
  return {
    object:group,
    update({time=0,dt=0,speed=0,turn=0,swimPhase,tailYaw=0,tailPitch=0}={}){
      uniforms.fishTime.value=time;
      uniforms.fishBeat.value=Number.isFinite(swimPhase)?swimPhase:uniforms.fishBeat.value+dt*(2.8+2.4*speed);
      uniforms.fishSpeed.value=clamp(speed);
      uniforms.fishTurn.value=clamp(turn,-1,1);
      uniforms.tailYaw.value=clamp(tailYaw,-1.15,1.15);
      uniforms.tailPitch.value=clamp(tailPitch,-1.15,1.15);
    },
    getWakePoint(out){
      const [baseX,baseY,baseZ]=tail(1,.52);
      const along=-baseX/2.48, rear=smooth(.13,1,along), lag=smooth(.16,1,along);
      const phase=uniforms.fishBeat.value-along*6.8, wave=Math.sin(phase);
      const x=baseX+.038*rear*wave*wave+.4;
      const y=baseY+(.005+.024*rear)*rear*Math.sin(phase*.89+.6)
        +.036*Math.sin(phase+baseY*4.5)+.018*Math.sin(uniforms.fishTime.value*1.23+baseX*4.1);
      const speed=uniforms.fishSpeed.value, turn=uniforms.fishTurn.value;
      const z=baseZ+(.172+.12*speed)*rear*rear*wave-turn*.17*rear
        +(.071+.018*speed)*Math.sin(phase+1+baseY*3.3)+.029*Math.sin(phase*.88+baseY*12+1);
      const a=uniforms.tailYaw.value*lag,b=uniforms.tailPitch.value*lag;
      const afterYaw=Math.cos(a)*x+Math.sin(a)*z;
      return out.set(Math.cos(b)*afterYaw+Math.sin(b)*y-.40,
        Math.cos(b)*y-Math.sin(b)*afterYaw,Math.cos(a)*z-Math.sin(a)*x);
    },
    dispose(){
      geometries.forEach(g=>g.dispose()); materials.forEach(m=>m.dispose());
    }
  };
}
