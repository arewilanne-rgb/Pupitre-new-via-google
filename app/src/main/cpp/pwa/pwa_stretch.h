#pragma once
#include <algorithm>
#include <cmath>
#include <vector>
namespace pwa {
// Interleaved float PCM. Seek a common splice for both channels.
inline std::vector<float> stretch(const float* in,int n,int ch,int sr,double speed){
 if(!in||n<1||n>4000000||ch<1||ch>2||sr<8000||sr>192000||
    !std::isfinite(speed)||speed<.25||speed>4)return {};
 const int m=std::max(1,int(std::round(n/speed))),h=std::min(n/2,sr/50);
 if(speed==1)return {in,in+n*ch};
 std::vector<float> out(m*ch);
 if(h<2){for(int i=0;i<m;i++)for(int c=0;c<ch;c++)out[i*ch+c]=in[(i%n)*ch+c];return out;}
 std::copy_n(in,std::min(m,h*2)*ch,out.data());
 // Anchor the onset once, before the next similarity search.
 int previous=0,protectUntil=-1;
 const int window=std::max(1,sr/500);
 auto energy=[&](int begin,int end){
  float e=0;for(int i=begin*ch;i<end*ch;i++)e+=in[i]*in[i];
  return e/((end-begin)*ch);
 };
  const int maxStart=std::max(0,n-2*h);
  const int searchRad=std::min(h,std::max(h/2,int(std::lround(sr*0.022))));
  for(int pos=h;pos<m;pos+=h){
   int center=std::min(maxStart,std::max(0,int(std::round(pos*speed)))),best=center;
   double high=-2;
   const int count=std::min(h,m-pos);
   auto score=[&](int k,int stride){
     double xy=0,xx=1e-14,yy=1e-14;
     for(int i=0;i<count;i+=stride)for(int c=0;c<ch;c++){
       float x=out[(pos+i)*ch+c],y=in[(k+i)*ch+c];
       xy+=x*y;xx+=x*x;yy+=y*y;
     }
     double s=xy/std::sqrt(xx*yy)-.02*std::abs(center-k)/std::max(1,h);
     if(s>high){high=s;best=k;}
   };
   const int lo=std::max(0,center-searchRad),hi=std::min(maxStart,center+searchRad);
   score(center,4);for(int k=lo;k<=hi;k+=4)score(k,4);
   const int coarse=best;
   high=-2;
   for(int k=std::max(lo,coarse-5);k<=std::min(hi,coarse+5);k++)score(k,1);
   const int natural=previous+h;
   if(pos>=protectUntil){
    for(int k=std::max(natural,10*window);k<std::min(n-window,natural+h);k+=window){
     if(energy(k,k+window)>10*energy(k-10*window,k)+.0001f){
      protectUntil=pos+(k-natural)+sr/40;break;
     }
    }
   }
   if(pos<protectUntil && natural<=maxStart)best=natural;
   previous=best;
   for(int i=0;i<2*h&&pos+i<m;i++){
     float a=std::min(1.f,float(i)/(h-1));a=a*a*(3-2*a);
     const int src=std::min(n-1,best+i);
     for(int c=0;c<ch;c++){
       float& y=out[(pos+i)*ch+c];y+=a*(in[src*ch+c]-y);
     }
   }
  }
  return out;
 }
}
