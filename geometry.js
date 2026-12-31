// All dimensions are expressed in LED pitches. World Y is up.
const TAU = Math.PI * 2;
export function geometry() {
  const vertices = [], indices = [];
  function vertex(p, n, mat) {
    vertices.push(...p, ...n, mat);
    return vertices.length / 7 - 1;
  }
  function quad(a, b, c, d, n, mat) {
    const k = vertex(a, n, mat);
    vertex(b, n, mat); vertex(c, n, mat); vertex(d, n, mat);
    indices.push(k, k+1, k+2, k, k+2, k+3);
  }
  // Rotate a profile around the local Y axis. Sharp corners use separate rings.
  function lathe(x, y, z, profile, mat, steps=24, axis=1) {
    function orient(a,b,c) {
      return axis===1 ? [a,b,c] : axis===0 ? [b,a,c] : [a,c,b];
    }
    let prev;
    for (const [r,h,nr,nh] of profile) {
      const start = vertices.length / 7;
      for (let i=0; i<steps; ++i) {
        const a=TAU*i/steps, u=Math.cos(a), v=Math.sin(a);
        const p=orient(r*u,h,r*v);
        vertex([p[0]+x,p[1]+y,p[2]+z], orient(nr*u,nh,nr*v),mat);
        if (prev!=null) {
          const j=(i+1)%steps;
          indices.push(prev+i, start+i, start+j, prev+i, start+j, prev+j);
        }
      }
      prev=start;
    }
  }
  function wire(x,y,z,r,lo,hi,axis,mat=2) {
    lathe(x,y,z,[[r,lo,1,0],[r,hi,1,0]],mat,10,axis);
  }
  function block(x,y,z,w,h,d,mat) {
    const l=x-w/2,r=x+w/2,b=z-d/2,f=z+d/2,t=y+h;
    quad([l,t,b],[r,t,b],[r,t,f],[l,t,f],[0,1,0],mat);
    for(const [a,c,n] of [[l,r,1],[r,l,-1]]) {
      const v=n>0?f:b;
      quad([a,y,v],[c,y,v],[c,t,v],[a,t,v],[0,0,n],mat);
    }
    for(const [a,c,n] of [[b,f,1],[f,b,-1]]) {
      const v=n>0?r:l;
      quad([v,y,a],[v,y,c],[v,t,c],[v,t,a],[n,0,0],mat);
    }
  }
  // Materials 0 board, 1 edge, 2 metal, 3 epoxy, 4 flange, 5 trace,
  // 6 recess, 7 screw, 8 substrate, 9-10 horizontal bridges, 11 terminal.
  const top=-1.52;
  function perimeter(radius, y) {
    const points=[];
    for(let k=0;k<4;k++) {
      for(let i=0;i<=8;i++) {
        const a = (i/8+k)*TAU/4;
        points.push([Math.sign(Math.cos((k+.5)*TAU/4))*1.29+radius*Math.cos(a),
          y,Math.sign(Math.sin((k+.5)*TAU/4))*1.29+radius*Math.sin(a)]);
      }
    }
    return points;
  }
  const rings=[perimeter(.088,top),perimeter(.1,top-.012),
    perimeter(.1,top-.094),perimeter(.084,top-.11)];
  for(let i=0;i<rings[0].length;i++) {
    const j=(i+1)%rings[0].length;
    indices.push(vertex([0,top,0],[0,1,0],0),vertex(rings[0][i],[0,1,0],0),vertex(rings[0][j],[0,1,0],0));
    for(let k=0;k<3;k++) {
      const a=rings[k][i], b=rings[k][j], dx=b[0]-a[0], dz=b[2]-a[2], l=Math.hypot(dx,dz);
      quad(a,b,rings[k+1][j],rings[k+1][i],[dz/l,1-k,-dx/l],1);
    }
  }
  const pad = [[.065,0,1,0],[.06,.013,.65,.7],[.038,.018,0,1],[.027,.024,.7,.65],[.016,.046,1,.4]];
  function trace(points,w=.003) {
    for(let i=1;i<points.length;i++) {
      const [x,z]=points[i-1],[u,v]=points[i], l=Math.hypot(u-x,v-z);
      if(!l)continue;
      const a=w*(v-z)/l,b=w*(x-u)/l,h=top+.001;
      quad([x+a,h,z+b],[u+a,h,v+b],[u-a,h,v-b],[x-a,h,z-b],[0,1,0],5);
    }
  }
  for(const x of [-1.235,1.235]) for(const z of [-1.235,1.235]) {
    lathe(x,top,z,[[.086,0,1,0],[.085,.017,1,.1],[.074,.026,.35,.85],[.062,.027,0,1],[.058,.025,1,0],[.057,.045,1,0],[.05,.053,.4,.8],[0,.056,0,1]],7,32);
    for(const w of [.015,.069]) block(x,top+.056,z,w,.001,.084-w,6);
  }
  for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
    for(const s of [-1,1]) {
      lathe(i+s*.06,top,j,pad,2,16);
      const x=i+s*.06;
      trace([[x,j],[x,j+.095],[x+s*.12,j+.215],[x+s*.12,j+.29]]);
      lathe(x+s*.12,top,j+.29,[[.017,0,1,0],[.016,.004,0,1],[.008,.004,0,1]],7,12);
    }
    trace([[i+.22,j-.04],[i+.22,j+.21],[i+.16,j+.27],[i-.20,j+.27],[i-.27,j+.20],[i-.27,j-.18]]);
    for (const s of [-1,1]) {
      const x=i+.31*s;
      block(x,top,j-.04,.055,.021,.12,6);
      for(const end of [-.05,.05]) block(x,top,j-.04+end,.058,.024,.021,7);
    }
  }
  for(const x of [-.5,.5]) for(let i=0;i<4;i++) {
    const h=x+i*.03;
    trace([[h-.15,-1.19],[h-.15,-.8],[h,-.65],[h,.4],[h-.17,.57],[h-.17,1.2]]);
  }
  for(let k=0;k<3;k++) {
    const a=1.17+.033*k;
    trace([[-1.07,-a],[1.06,-a],[a,-1.06],[a,1.06],[1.06,a],[-1.06,a],[-a,1.06],[-a,-1.06],[-1.07,-a]]);
  }
  // SOIC packages and surface-mount contacts on the front of the board.
  for(const x of [-.5,.5]) {
    block(x,top,1.02,.31,.045,.152,6);
    for(let j=0;j<8;j++) for(const s of [-1,1]) {
      block(x+(j-3.5)*.038,top,1.02+s*.091,.015,.023,.052,7);
    }
  }
  const baseCount=indices.length;
  const dome=[[.142,-.132,1,0],[.142,.055,1,0]];
  for(let i=1;i<=12;i++){
    const a = i*TAU/48;
    dome.push([.142*Math.cos(a),.055+.142*Math.sin(a),Math.cos(a),Math.sin(a)]);
  }
  lathe(0,0,0,dome,3,40);
  lathe(0,0,0,[[.015,-.166,0,-1],[.15,-.166,0,-1],[.16,-.158,1,-.25],[.16,-.126,1,.2],[.156,-.12,.25,.97],[.14,-.118,0,1]],4,40);
  for (const x of [-.06,.06]) {
    wire(x,0,0,.008,-.86,-.16,1,11);
    lathe(x,-.25,0,[[.01,-.016,1,-.6],[.018,0,1,0],[.011,.016,1,.6]],2,10);
  }
  for (const x of [-.021,.021]) wire(x,0,0,.006,-.27,-.16,1);
  wire(0,-.25,0,.007,0,1,0,9);
  wire(0,-.27,0,.007,0,1,2,10);
  return {vertices:new Float32Array(vertices), indices:new Uint16Array(indices),
    baseCount, ledCount:indices.length-baseCount};
}
