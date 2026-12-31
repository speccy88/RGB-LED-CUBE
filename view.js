// Shared camera basis for GPU and Canvas. Projection units are device pixels.
export const initialView = {yaw: .585, pitch: .29, zoom: 1};
export function camera(width, height, bottom, {yaw, pitch, zoom}) {
  const s=Math.sin(yaw), c=Math.cos(yaw), sp=Math.sin(pitch), cp=Math.cos(pitch);
  const right=[c,0,-s], up=[-s*sp,cp,-c*sp], eye=[s*cp,sp,c*cp];
  const distance=10.6, available=height-bottom;
  // Account for perspective at the front of the base and the top row.
  const top = (1.23*cp + 1.45*sp) / (1+(1.45*cp-1.23*sp)/distance);
  const base = (1.64*cp + 1.95*sp) / (1-(1.95*cp-1.64*sp)/distance);
  const unit=Math.min(width/4.42,available*.905/(top+base))*zoom;
  const cx=width*.5,cy=available*.5+(top-base)*unit*.5;
  function project(x,y,z) {
    const depth=x*eye[0]+y*eye[1]+z*eye[2], scale=unit/(1-depth/distance);
    return {x:cx+(x*c-z*s)*scale,y:cy-(x*up[0]+y*up[1]+z*up[2])*scale,scale,depth};
  }
  return {right,up,eye,distance,unit,cx,cy,project};
}
