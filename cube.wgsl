// Color values are the same 8-bit drive levels as the physical output, normalized
// to [0,1]. Optical terms approximate a diffuser and are display effects only.
struct Scene {
  right: vec4f, up: vec4f, eye: vec4f,
  viewport: vec4f, // width, height, principal point in pixels
  optics: vec4f,   // pixels per unit, eye distance, glow gain, pixel ratio
  rgb: array<vec4f,27>
}
@group(0) @binding(0) var<uniform> scene: Scene;

fn center(i:u32) -> vec3f {
  return vec3f(f32(i%3u), f32(i/9u), f32((i/3u)%3u))-1.;
}
fn project(p:vec3f) -> vec4f {
  let depth = scene.optics.y-dot(p,scene.eye.xyz);
  let uv = vec2f(dot(p, scene.right.xyz), -dot(p, scene.up.xyz));
  let px = scene.viewport.zw*depth + uv*scene.optics.x*scene.optics.y;
  return vec4f((px/scene.viewport.xy*2.-depth)*vec2f(1,-1),depth*.88-3.,depth);
}
fn peak(v:vec3f) -> f32 {return max(max(v.r,v.g),v.b);}
fn square(x:f32) -> f32 {return x*x;}
fn hash(p:vec2f) -> f32 {
  let a = fract(vec3f(p.xyx)*vec3f(.1031,.1030,.0973));
  let b = a + dot(a,a.yzx+33.33);
  return fract((b.x+b.y)*b.z);
}
fn shine(r:vec3f,dir:vec3f,sharp:f32) -> f32 {
  return pow(saturate(dot(r,normalize(dir))),sharp);
}

struct Varyings {
  @builtin(position) position: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) local: vec3f,
  @location(3) light: vec3f,
  @location(4) @interpolate(flat) material: u32
}
@vertex fn vertex(@location(0) pos:vec3f, @location(1) normal:vec3f,
    @location(2) material:f32, @builtin(instance_index) i:u32) -> Varyings {
  var p=pos;
  let m=u32(material);
  var color=vec3f(0);
  // The board is a separate indexed draw. An instance contains one LED, its
  // conductors and its share of the lattice. Collapse bridges at the edges.
  if (m==3u || m==4u || m>=9u || (m==2u && pos.y> -1.)) {
    let origin=center(i);
    color=scene.rgb[i].rgb;
    if (m==9u) {
      if(origin.x>.5) {p.x=0.;}
      color=mix(color,scene.rgb[min(i+1u,26u)].rgb,p.x);
    }
    if (m==10u) {
      if(origin.z>.5) {p.z=0.;}
      color=mix(color,scene.rgb[min(i+3u,26u)].rgb,p.z);
    }
    if (m==11u && pos.y<-.5) {
      if(i<9u) {p.y=-.5;}
      else {color=scene.rgb[i-9u].rgb;}
    }
    p+=origin;
  } else {
    let x=u32(clamp(round(p.x+1.),0.,2.));
    let z=u32(clamp(round(p.z+1.),0.,2.));
    color=scene.rgb[x+3u*z].rgb;
  }
  return Varyings(project(p),p,normal,pos,color,m);
}

@fragment fn surface(v:Varyings) -> @location(0) vec4f {
  let n=normalize(v.normal);
  let e=normalize(scene.eye.xyz*scene.optics.y-v.world);
  let r=reflect(-e,n);
  let fresnel=pow(1.-saturate(dot(e,n)),3.);
  let m=v.material;
  let C=v.light;
  let brightness=peak(C);
  let strip=shine(r,vec3f(-.3,.87,.1),18.);
  let fill=shine(r,vec3f(.95,.24,-.5),30.);
  let key=shine(r,vec3f(-.4,.85,.65),42.);
  var color=vec3f(0.);
  if(m==3u || m==4u) {
    let h=v.local.y;
    // Translucent epoxy with a broad internal light source and sharper central die.
    let ray=v.local-vec3f(0.,-.033,0.);
    let d=length(ray-e*dot(ray,e))/.142;
    let core=exp(-d*d*3.95);
    let diff=exp(-d*d*1.05);
    let face=pow(saturate(dot(e,n)),.4);
    let off=vec3f(.065,.088,.115)*(.65+.46*n.y+.65*face);
    let tint=C*(.53+.32*face+.38*diff+core*.48);
    let hot=vec3f(1.,.995,1.)*brightness*(.037+.29*diff+.915*core);
    color=off+tint+hot;
    color+=vec3f(.12,.16,.21)*fresnel + C*.54*fresnel;
    color+=vec3f(.82,.88,1.)*(.59*key+.49*strip+.44*fill);
    color+=shine(r,vec3f(.25,.75,-1.),105.)*.74;
    if(m==4u) {
      color=off*1.15 + C*(.53+.26*face+.25*strip)+.06*brightness;
      color+=vec3f(.32,.40,.51)*fresnel + vec3f(.16,.20,.22)*abs(n.y);
      color+=.4*(key+strip);
    }
  } else if (m==0u || m==5u) {
    let p=v.world.xz;
    let grain=hash(floor(v.position.xy));
    let rim=pow(1.-saturate(e.y),3.);
    color=vec3f(.041,.057,.084)*(.68+rim+.26*grain);
    // Nine pools of reflected light. Each reflection is stretched toward the
    // viewer and attenuated outside the immediate area of the solder pads.
    let dir=normalize(e.xz);
    var light=vec3f(0.);
    for(var j=0u;j<9u;j++){
      let delta=p-center(j).xz;
      let u=dot(delta,dir);
      let across=delta.x*dir.y-delta.y*dir.x;
      let falloff=exp(-6.*dot(delta,delta));
      let streak=exp(-47.*across*across-3.5*square(u-.285));
      light+=scene.rgb[j].rgb*(.235*falloff+.32*streak);
    }
    color+=light*(.74+.32*grain)*(.53+scene.optics.z*.78);
    if (m==5u) {color=color*1.22+vec3f(.125,.145,.15);}
  } else if(m==6u) {
    color=vec3f(.024,.034,.049)*(.8+.4*n.y)+C*.03;
  } else if(m==1u) {
    color=vec3f(.03,.044,.068)*(1.+.62*n.y+.35*n.z)+C*(.026+.12*max(0.,n.y));
    color+=.28*strip+.18*key;
  } else {
    // Thin nickel leads receive colored light from the two adjacent lenses.
    let env=.5+.5*dot(r,normalize(vec3f(1.9,3.5,1.4)));
    let metal=.16+.24*env+.24*pow(saturate(env),5.)+.24*saturate(n.y);
    color=vec3f(.76,.86,1.)*metal+C*(.22+.37*env);
    color+=key*.42+fill*.43+strip*.47+fresnel*.14;
    if(m==7u) {color=color*.74+vec3f(.06,.065,.07);}
  }
  return vec4f(color,1.);
}

struct Plane {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) color: vec3f
}
fn corner(index:u32) -> vec2f {
  let uv=array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(-1,1),
    vec2f(-1,1),vec2f(1,-1),vec2f(1,1));
  return uv[index];
}
@vertex fn lightVertex(@builtin(vertex_index) k:u32,@builtin(instance_index) i:u32) -> Plane {
  let uv=corner(k);
  let p=center(i);
  let position=project(p+scene.eye.xyz*.215+.89*(uv.x*scene.right.xyz+uv.y*scene.up.xyz));
  return Plane(position,uv,scene.rgb[i].rgb);
}
@fragment fn bloom(v:Plane) -> @location(0) vec4f {
  // Finite support avoids a full-screen convolution. Depth rejects blocked light.
  let d=dot(v.uv,v.uv);
  let weight=(.52*exp(-d*28.)+.205*exp(-d*5.1))*(.16+.84*smoothstep(.009,.034,d))*(1.-smoothstep(.4,1.,d));
  return vec4f(v.color*weight*scene.optics.z*1.5,0.);
}
@vertex fn backVertex(@builtin(vertex_index) k:u32) -> Plane {
  let p=corner(k);
  return Plane(vec4f(p,.999,1.),p,vec3f(0.));
}
@fragment fn backdrop(v:Plane) -> @location(0) vec4f {
  let pos=v.position.xy;
  let uv=(pos-scene.viewport.zw)/scene.optics.x;
  let radial=exp(-.24*dot(uv,uv));
  let n=hash(pos);
  let scale=scene.optics.w;
  let dotDist=length((fract(pos/(24.*scale))-.5)*24.);
  let dots=(1.-smoothstep(.35,1.12,dotDist))*radial;
  var c=vec3f(.015,.021,.032)+vec3f(.017,.027,.047)*radial + dots*.16+.006*n;
  let foot=project(vec3f(0,-1.66,0));
  let loc=vec2f(uv.x,uv.y+foot.y/foot.w*scene.viewport.y*.5/scene.optics.x
    + (scene.viewport.w-scene.viewport.y*.5)/scene.optics.x);
  let shadow=exp(-.65*loc.x*loc.x-2.8*loc.y*loc.y);
  c*=1.-.8*shadow;
  if(abs(loc.y)<2.) {
    let p=loc.x*.78;
    let left=scene.rgb[6].rgb+scene.rgb[3].rgb+scene.rgb[0].rgb;
    let mid=scene.rgb[7].rgb+scene.rgb[4].rgb+scene.rgb[1].rgb;
    let right=scene.rgb[8].rgb+scene.rgb[5].rgb+scene.rgb[2].rgb;
    let bounce=left*exp(-1.8*square(p+1.)) + mid*exp(-2.*p*p)+right*exp(-1.8*square(p-1.));
    c+=bounce*exp(-4.*square(loc.y-.48))*.042*scene.optics.z*(.75+.55*n);
  }
  return vec4f(c,1.);
}
