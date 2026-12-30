import { Ripple } from "./src/ripple.js"; import assert from "node:assert";
const near=(a,b,e=1e-9)=>assert(Math.abs(a-b)<e,`${a} vs ${b}`);
let s=new Ripple(); s.touch(0,9,9); assert(s.pressed(0.1)>0.15&&s.pressed(0.1)<0.3); assert.equal(s.uniforms(0.2).count,0); assert.equal(s.glow(0.2),0); assert.equal(s.events.length,0);
const before=s.pressed(0.28); s.press(0.28,9,9); near(s.pressed(0.28),before,1e-6); near(s.pressed(3),1,1e-3);
let prev=s.pressed(0); for(let t=0;t<1;t+=1/240){const v=s.pressed(t);assert(Math.abs(v-prev)<0.12,"jump at "+t);prev=v}
s.release(2); assert(Math.abs(s.pressed(5))<1e-2);
s=new Ripple(); s.touch(0,1,1); s.lift(0.1); assert(s.pressed(0.5)<1e-3); assert.equal(s.events.length,0);
s.press(1,1,1); near(s.pressed(1),0,1e-9);
s=new Ripple(); s.press(0,1,1); near(s.pressed(0),0); console.log("engine ok");
