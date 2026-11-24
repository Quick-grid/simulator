import { actionForCode, bindingLabel } from '../controlBindings.js';
export function createLabInput() {
  const held=new Set(),tape=[];
  let previous='';
  return {
    down(e){const action=actionForCode(e.code);if(!action||e.ctrlKey||e.metaKey||e.altKey)return false;
      if(['accelerate','brake','left','right'].includes(action)){held.add(e.code);e.preventDefault();return true;}return false;},
    up(e){held.delete(e.code);},clear(){held.clear();},
    at(tick){const actions=new Set([...held].map(code=>actionForCode(code)));
      // Canvas world +Y points down. Negative yaw turns left on the screen.
      const command={steer:Number(actions.has('right'))-Number(actions.has('left')),
        throttle:Number(actions.has('accelerate')),brake:Number(actions.has('brake'))};
      const key=JSON.stringify(command);if(key!==previous){previous=key;tape.push({tick,...command});}return command;},
    get tape(){return structuredClone(tape);},
    get labels(){return ['accelerate','brake','left','right'].map(a=>`${a}: ${bindingLabel(a)}`).join(' · ');}
  };
}
