import { state } from '../game.js';
import { generateTrackPath } from '../track.js';
import { createV2TrackGeometry } from '../physics/v2TrackGeometry.js';
import { LAB_TRACKS } from './session.js';

// Same source geometry, point ordering and material bands as the headless 3.5.1
// fixtures. Visual road edges never become fabricated physical barriers.
export function prepareLabCircuit(id) {
  if(!Object.values(LAB_TRACKS).includes(id))throw Error('Unsupported V2 laboratory circuit');
  const saved={...state};
  try {
    generateTrackPath(id);
    const street=['walls','barriers'].includes(state.selectedTrackData.escapeType);
    const bands=[{material:'KERB',widthM:1.6},{material:'RUNOFF',widthM:street?1.4:3.4}];
    if(!street)bands.push({material:'GRAVEL',widthM:6});
    const geometry=createV2TrackGeometry({id:`quick-grid-${id}`,leftM:state.selectedTrackData.trackWidth/2,
      rightM:state.selectedTrackData.trackWidth/2,provenance:'quick-grid-centerline-experimental-bands',bands,
      points:state.trackPath.map(p=>({xM:p.x,yM:p.y})),barriers:[]});
    return {descriptor:geometry.descriptor};
  } finally {Object.assign(state,saved);}
}
