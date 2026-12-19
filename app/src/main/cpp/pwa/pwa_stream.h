#pragma once
#include <algorithm>
#include "pwa.h"
namespace pwa {
// Preserve samples when device callbacks (e.g. 192 frames) straddle 128-frame quanta.
class StreamAdapter {
 float block_[kQ*2]{};int cursor_=kQ;
public:
 void render(Engine& e,float* out,int frames){
  for(int done=0;done<frames;){if(cursor_==kQ){e.renderQuanta(block_,1);cursor_=0;}
   int n=std::min(frames-done,kQ-cursor_);std::copy(block_+cursor_*2,block_+(cursor_+n)*2,out+done*2);done+=n;cursor_+=n;}
 }
};
}
