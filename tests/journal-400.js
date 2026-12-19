import {writeFileSync} from 'node:fs';
import {NativeBounce} from '../app/src/main/assets/www/js/native-audio.js';
const c=new NativeBounce(48000,48000,{});
const transient=c.createTransientShaper();
transient.attackGainDb.value=2;
transient.connect(c.destination);
for(let i=0;i<128;i++){
 const osc=c.createOscillator(),gain=c.createGain();
 gain.gain.value=.001;osc.frequency.value=220+i;
 osc.connect(gain);gain.connect(transient);osc.start(.02);osc.stop(.85);
}
c._flush();
writeFileSync(process.argv[2],Buffer.concat(c._t.messages));
