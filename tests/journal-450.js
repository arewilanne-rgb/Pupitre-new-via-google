import {writeFileSync} from 'node:fs';
import {NativeBounce} from '../app/src/main/assets/www/js/native-audio.js';
const c=new NativeBounce(48000*240,48000,{engineStreamBegin:true});
const bus=c.studioProcessor('dynamic');
bus.connect(c.destination);
for(const [i,hz] of [220,330,440,554].entries()){
 const o=c.createOscillator(),g=c.createGain();
 o.frequency.value=hz;g.gain.value=.55;
 o.connect(g);g.connect(bus);o.start(.02*i);o.stop(239.99);
}
c._flush();writeFileSync(process.argv[2],Buffer.concat(c._t.messages));
