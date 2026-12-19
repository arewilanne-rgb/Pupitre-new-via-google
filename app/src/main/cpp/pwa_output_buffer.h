#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>

namespace pwa {
// Buffer policy is independent of Oboe so capacity limits and recovery can be
// tested on a host. Resizing happens on the JNI control thread, never in render.
struct OutputBufferPlan {
 double seconds;
 explicit OutputBufferPlan(double requested):seconds(std::clamp(requested,.004,.25)){}
 bool stable()const{return seconds>=.04;}
 double maximumSeconds()const{return stable()?.30:.12;}
 static int aligned(int frames,int burst){burst=std::max(1,burst);return ((frames+burst-1)/burst)*burst;}
 int initialFrames(int rate,int burst)const{return aligned(std::max(2*burst,int(std::ceil(seconds*rate))),burst);}
 int capacityFrames(int rate,int burst=1)const{return aligned(int(std::ceil(maximumSeconds()*rate)),burst);}
 int limitFrames(int rate,int burst,int actualCapacity)const{
  return std::min(actualCapacity,capacityFrames(rate,burst));
 }
};

class OutputBufferRecovery {
 int previousXruns_=-1;
 int64_t lastAttemptNs_=INT64_MIN/2,recoveringUntilNs_=0,firstGrowthNs_=-1;
 bool blocked_=false;
public:
 int adjustments=0,lastError=0;
 int recommend(int xruns,int64_t nowNs,int current,int capacity,int rate,int burst,const OutputBufferPlan& plan){
  if(xruns<0)return current;
  const int delta=previousXruns_>=0&&xruns>=previousXruns_?xruns-previousXruns_:0;
  previousXruns_=xruns;
  if(delta<=0||blocked_||adjustments>=8||(firstGrowthNs_>=0&&nowNs-firstGrowthNs_>=8000000000LL)||nowNs-lastAttemptNs_<500000000LL)return current;
  const int limit=plan.limitFrames(rate,burst,capacity);
  const int desired=OutputBufferPlan::aligned(std::max(current+std::max(1,burst),std::max(int(std::ceil(current*1.25)),current+int(std::ceil(rate*.020)))),burst);
  return std::max(current,std::min(limit,desired));
 }
 void resized(int before,int actual,int error,int64_t nowNs){
  lastAttemptNs_=nowNs;lastError=error;
  if(error||actual<=before){blocked_=true;return;}
  if(firstGrowthNs_<0)firstGrowthNs_=nowNs;
  ++adjustments;recoveringUntilNs_=nowNs+1500000000LL;
 }
 bool recovering(int64_t nowNs)const{return firstGrowthNs_>=0&&nowNs-firstGrowthNs_<8000000000LL&&nowNs<recoveringUntilNs_;}
};
}
