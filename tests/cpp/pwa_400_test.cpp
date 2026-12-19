#include "../../app/src/main/cpp/pwa/pwa_stretch.h"
#include "../../app/src/main/cpp/pwa/pwa_protocol.h"
#include <cassert>
#include <fstream>
#include <iostream>
#include <iterator>
int main(int argc,char** argv){
 assert(argc==2);
 constexpr int sr=48000;
 std::vector<float> x(sr*2);
 for(int i=0;i<sr;i++){x[i*2]=.5*std::sin(6.28318530718*440*i/sr);x[i*2+1]=-x[2*i];}
 for(double r:{.5,.8,1.,1.25,2.}){
  auto y=pwa::stretch(x.data(),sr,2,sr,r);
  assert(y.size()==2*std::round(sr/r));
  int cycles=0;
  for(size_t i=2;i<y.size();i+=2){
    assert(std::isfinite(y[i])&&y[i]==-y[i+1]);
    cycles+=y[i-2]<=0&&y[i]>0;
  }
  std::cout<<"WSOLA x"<<r<<" "<<cycles*r<<" Hz"<<std::endl;
  assert(std::abs(cycles*r-440)<4);
 }
 std::ifstream file(argv[1],std::ios::binary);
 std::vector<uint8_t> bytes((std::istreambuf_iterator<char>(file)),{});
 assert(!bytes.empty());
 pwa::Engine engine(sr),live(sr);std::string err;
 for(auto e:{&engine,&live})if(!pwa::decodeAndSubmit(*e,bytes.data(),bytes.size(),err)){std::cerr<<err;return 1;}
 auto wav=engine.renderOfflineWav24(1,false);
 assert(wav.size()==44+sr*6);
 std::vector<float> out(sr*2);
 live.renderQuanta(out.data(),sr/128);
 double peak=0;int delta=0;
 for(int i=0;i<sr*2;i++){
  assert(std::isfinite(out[i]));peak=std::max(peak,double(std::abs(out[i])));
  int j=44+i*3;int pcm=wav[j]+256*wav[j+1]+65536*wav[j+2];if(pcm>=8388608)pcm-=16777216;
  delta=std::max(delta,std::abs(pcm-int(std::round(out[i]*8388607.0))));
 }
 std::cout<<"128 voices, peak "<<peak<<", max difference "<<delta<<" LSB"<<std::endl;
 assert(peak>.001&&peak<1&&delta==0);
}
