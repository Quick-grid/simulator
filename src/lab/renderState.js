import { BODY_LENGTH_M, BODY_WIDTH_M } from '../physics/v2CollisionGeometry.js';
export const RENDER_STATE_VERSION='v2-planar-render-state/1';
// SI-only boundary: no canvas, camera, HUD or mutable physics reference.
// z, pitch and roll are unspecified because this model remains planar.
export function planarRenderState(id,p){
 return {version:RENDER_STATE_VERSION,id,position:{xM:p.xM,yM:p.yM},orientation:{yawRad:p.yawRad},
  velocity:{xMps:p.vxMps,yMps:p.vyMps,yawRadS:p.yawRateRadS},
  geometry:{lengthM:BODY_LENGTH_M,widthM:BODY_WIDTH_M},planar:true};
}
