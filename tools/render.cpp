#include "../app/src/main/cpp/pwa/pwa_protocol.h"
#include <iostream>
#include <fstream>
#include <vector>
int main(int argc,char** argv){
 if(argc!=5)return 2;
 std::ifstream log(argv[1],std::ios::binary);
 const int frames=std::stoi(argv[2]);
 std::ofstream out(argv[3],std::ios::binary);
 pwa::Engine engine(std::stoi(argv[4]));
 uint32_t size;std::string err;
 while(log.read(reinterpret_cast<char*>(&size),4)){
  if(size>64*1024*1024)return 3;
  std::vector<uint8_t> data(size);
  if(!log.read(reinterpret_cast<char*>(data.data()),size))return 4;
  if(!pwa::decodeAndSubmit(engine,data.data(),data.size(),err)){std::cerr<<err;return 5;}
 }
 const int blocks=(frames+pwa::kQ-1)/pwa::kQ;
 std::vector<float> pcm(blocks*pwa::kQ*2);
 engine.renderQuanta(pcm.data(),blocks);
 for(int c=0;c<2;++c)for(int i=0;i<frames;++i)out.write(reinterpret_cast<char*>(&pcm[2*i+c]),4);
 return out?0:6;
}
