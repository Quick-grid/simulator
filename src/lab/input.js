import { actionForCode, bindingLabel } from '../controlBindings.js';
import { createKeyboardSteering } from './steering.js';
import { createPrecisionSteering } from './precisionSteering.js';
export const LAB_STEERING_MODES = Object.freeze(['precision', 'progressive', 'bounded', 'raw']);
export function createLabInput({steeringMode='raw',recordTape=true}={}) {
  if(!LAB_STEERING_MODES.includes(steeringMode))throw Error('Invalid laboratory steering mode');
  const steering=steeringMode==='precision' ? createPrecisionSteering()
    : createKeyboardSteering({recoveryAuthority:steeringMode==='progressive'});
  const held=new Set(),tape=[];
  let previous='',latest={digital:0,request:0};
  return {
    down(e){const action=actionForCode(e.code);if(!action||e.ctrlKey||e.metaKey||e.altKey)return false;
      if(['accelerate','brake','left','right'].includes(action)){
        if(!e.repeat)held.add(e.code);
        e.preventDefault();return true;
      }return false;},
    up(e){held.delete(e.code);},clear(){held.clear();steering.reset();latest={digital:0,request:0};},
    at(tick,context={}){const actions=new Set([...held].map(code=>actionForCode(code)));
      // Canvas world +Y points down. Negative yaw turns left on the screen.
      const digital=Number(actions.has('right'))-Number(actions.has('left'));
      const command={steer:steeringMode==='raw'?digital:steering.at(tick,digital,context),
        throttle:Number(actions.has('accelerate')),brake:Number(actions.has('brake'))};
      latest={digital,request:command.steer,...steering.status};
      if(recordTape){const key=JSON.stringify(command);if(key!==previous){previous=key;tape.push({tick,...command});}}
      return command;},
    get tape(){return structuredClone(tape);},
    get latest(){return {...latest};},
    get labels(){return ['accelerate','brake','left','right'].map(a=>`${a}: ${bindingLabel(a)}`).join(' · ');}
  };
}
