// Oboe output + serialized JNI control. The callback never takes the JNI monitor.
#include <jni.h>
#include <oboe/Oboe.h>
#include <algorithm>
#include <atomic>
#include <memory>
#include <mutex>
#include <sstream>
#include <vector>
#include <ctime>
#include "pwa/pwa.h"
#include "pwa/pwa_disk.h"
#include "pwa/pwa_protocol.h"
#include "pwa/pwa_stream.h"
#include "pwa_output_buffer.h"
namespace {
int64_t nowNs(){timespec t{};clock_gettime(CLOCK_MONOTONIC,&t);return int64_t(t.tv_sec)*1000000000LL+t.tv_nsec;}
jstring js(JNIEnv* e,const std::string& s){return e->NewStringUTF(s.c_str());}
class Session final:public oboe::AudioStreamDataCallback,public oboe::AudioStreamErrorCallback {
public:
 std::shared_ptr<oboe::AudioStream> stream;
 std::unique_ptr<pwa::Engine> engine;
 pwa::StreamAdapter adapter;
 int preloadMs=55;
 int64_t elevatedUntil=0;
 uint64_t previousOverruns=0;
 struct DiskWatch { uint32_t id; std::weak_ptr<pwa::DiskStream> stream; uint64_t misses; };
 std::vector<DiskWatch> watches;
 std::mutex streamMu;
 std::atomic<bool> paused{false},failed{false};
 std::atomic<int> reconnects{0};
 std::atomic<uint64_t> workNs{0},periodNs{0};std::atomic<int> error{0};
 std::atomic<uint64_t> callbackOverruns{0},callbackPeakPermille{0};
 pwa::OutputBufferPlan bufferPlan{.1};pwa::OutputBufferRecovery bufferRecovery;
 int bufferRequested=0,initialBufferError=0,targetSr=48000;
 ~Session(){std::lock_guard<std::mutex> lk(streamMu);if(stream){stream->requestStop();stream->close();}}
 bool start(int sr,double seconds){
  bufferPlan=pwa::OutputBufferPlan(seconds);
  const bool lowLatency=!bufferPlan.stable();
  oboe::AudioStreamBuilder b;
  b.setDirection(oboe::Direction::Output)->setChannelCount(2)->setFormat(oboe::AudioFormat::Float)
   // 3.30.2 : PerformanceMode::None par défaut (évite 250-500 réveils/s FastMixer + surchauffe) ;
   // PerformanceMode::LowLatency + ADPF uniquement si l'utilisateur choisit explicitement « Rapide ».
   ->setPerformanceMode(lowLatency?oboe::PerformanceMode::LowLatency:oboe::PerformanceMode::None)
   ->setSharingMode(lowLatency?oboe::SharingMode::Exclusive:oboe::SharingMode::Shared)
   ->setBufferCapacityInFrames(bufferPlan.capacityFrames(sr>0?sr:48000))
   ->setUsage(oboe::Usage::Media)->setContentType(oboe::ContentType::Music)->setDataCallback(this)->setErrorCallback(this);
  if(sr>0)b.setSampleRate(sr)->setSampleRateConversionQuality(oboe::SampleRateConversionQuality::Medium);
  if(b.openStream(stream)!=oboe::Result::OK)return false;
  targetSr=stream->getSampleRate();
  engine=std::make_unique<pwa::Engine>(stream->getSampleRate());
  const int burst=std::max(1,stream->getFramesPerBurst());
  // 3.30.3 : marge tampon complète + ADPF dynamique (0 coût au repos, boost CPU immédiat sous forte polyphonie).
  bufferRequested=bufferPlan.initialFrames(stream->getSampleRate(),burst);
  const auto sized=stream->setBufferSizeInFrames(bufferRequested);
  if(!sized)initialBufferError=int(sized.error());
  stream->setPerformanceHintEnabled(true);
  reconnects.store(0,std::memory_order_relaxed);
  return stream->requestStart()==oboe::Result::OK;
 }
 bool reopenStream(){
  std::lock_guard<std::mutex> lk(streamMu);
  if(!engine)return false;
  if(stream){try{stream->close();}catch(...){}stream.reset();}
  const bool lowLatency=!bufferPlan.stable();
  oboe::AudioStreamBuilder b;
  b.setDirection(oboe::Direction::Output)->setChannelCount(2)->setFormat(oboe::AudioFormat::Float)
   ->setPerformanceMode(lowLatency?oboe::PerformanceMode::LowLatency:oboe::PerformanceMode::None)
   ->setSharingMode(lowLatency?oboe::SharingMode::Exclusive:oboe::SharingMode::Shared)
   ->setSampleRate(targetSr>0?targetSr:int(engine->sampleRate))
   ->setSampleRateConversionQuality(oboe::SampleRateConversionQuality::Medium)
   ->setBufferCapacityInFrames(bufferPlan.capacityFrames(targetSr>0?targetSr:48000))
   ->setUsage(oboe::Usage::Media)->setContentType(oboe::ContentType::Music)->setDataCallback(this)->setErrorCallback(this);
  if(b.openStream(stream)!=oboe::Result::OK||!stream)return false;
  const int burst=std::max(1,stream->getFramesPerBurst());
  bufferRequested=bufferPlan.initialFrames(stream->getSampleRate(),burst);
  stream->setBufferSizeInFrames(bufferRequested);
  stream->setPerformanceHintEnabled(true);
  if(paused.load(std::memory_order_relaxed))return true;
  if(stream->requestStart()!=oboe::Result::OK)return false;
  failed.store(false,std::memory_order_release);
  error.store(0,std::memory_order_relaxed);
  return true;
 }
 void setPaused(bool on){
  paused.store(on,std::memory_order_release);
  std::lock_guard<std::mutex> lk(streamMu);
  if(!stream||failed.load(std::memory_order_relaxed))return;
  if(on){
   stream->requestPause();
  }else{
   const auto st=stream->getState();
   if(st!=oboe::StreamState::Started&&st!=oboe::StreamState::Starting)stream->requestStart();
  }
 }
 oboe::DataCallbackResult onAudioReady(oboe::AudioStream* s,void* data,int32_t frames)override{
  auto* out=static_cast<float*>(data);
  if(paused.load(std::memory_order_relaxed)||failed.load(std::memory_order_relaxed)){std::fill(out,out+frames*2,0.f);return oboe::DataCallbackResult::Continue;}
  const auto start=nowNs();adapter.render(*engine,out,frames);
  const uint64_t work=uint64_t(nowNs()-start),period=uint64_t(frames)*1000000000ULL/s->getSampleRate();
  workNs.fetch_add(work,std::memory_order_relaxed);periodNs.fetch_add(period,std::memory_order_relaxed);
  if(period){if(work>period)callbackOverruns.fetch_add(1,std::memory_order_relaxed);
   const uint64_t peak=work*1000/period;auto old=callbackPeakPermille.load(std::memory_order_relaxed);
   while(peak>old&&!callbackPeakPermille.compare_exchange_weak(old,peak,std::memory_order_relaxed)){}
  }
  return oboe::DataCallbackResult::Continue;
 }
 void onErrorAfterClose(oboe::AudioStream*,oboe::Result r)override{
  error.store(int(r));
  if(r==oboe::Result::ErrorDisconnected&&!paused.load(std::memory_order_relaxed)&&reconnects.fetch_add(1,std::memory_order_relaxed)<6){
   if(reopenStream())return;
  }
  failed.store(true);
 }
 void tuneBufferLocked(int xruns,int64_t now){
  if(!stream||paused.load()||failed.load())return;
  const int before=stream->getBufferSizeInFrames();
  const int desired=bufferRecovery.recommend(xruns,now,before,stream->getBufferCapacityInFrames(),stream->getSampleRate(),stream->getFramesPerBurst(),bufferPlan);
  if(desired<=before)return;
  const auto result=stream->setBufferSizeInFrames(desired);
  bufferRecovery.resized(before,stream->getBufferSizeInFrames(),result?0:int(result.error()),now);
 }
 void tuneBuffer(int xruns,int64_t now){
  std::lock_guard<std::mutex> lk(streamMu);
  tuneBufferLocked(xruns,now);
 }
};
Session* get(jlong p){return reinterpret_cast<Session*>(p);}
}
extern "C" {
JNIEXPORT jlong JNICALL Java_fr_pupitre_atelier_NativeEngine_create(JNIEnv*,jclass,jint sr,jdouble seconds){
 try{auto s=std::make_unique<Session>();if(!s->start(sr,seconds))return 0;return reinterpret_cast<jlong>(s.release());}catch(...){return 0;}
}
JNIEXPORT void JNICALL Java_fr_pupitre_atelier_NativeEngine_destroy(JNIEnv*,jclass,jlong p){delete get(p);}
JNIEXPORT void JNICALL Java_fr_pupitre_atelier_NativeEngine_suspend(JNIEnv*,jclass,jlong p,jboolean on){if(p)get(p)->setPaused(on==JNI_TRUE);}
JNIEXPORT jstring JNICALL Java_fr_pupitre_atelier_NativeEngine_submit(JNIEnv* env,jclass,jlong p,jbyteArray bytes){
 if(!p)return js(env,"moteur ferme");auto* s=get(p);if(s->failed.load())return js(env,"flux interrompu");
 std::string err;
 try{const auto n=env->GetArrayLength(bytes);if(n>16*1024*1024)return js(env,"commande trop volumineuse");
  std::vector<uint8_t> data(size_t(n),0);env->GetByteArrayRegion(bytes,0,n,reinterpret_cast<jbyte*>(data.data()));
  if(!pwa::decodeAndSubmit(*s->engine,data.data(),data.size(),err))s->failed.store(true);
 }catch(...){err="memoire insuffisante";s->failed.store(true);}
 return js(env,err);
}
// 3.30.1 : lecture horloge ultra-légère (sans GC, sans JSON, sans requête latence Oboe).
JNIEXPORT jstring JNICALL Java_fr_pupitre_atelier_NativeEngine_clock(JNIEnv* env,jclass,jlong p){
 if(!p)return js(env,"");auto* s=get(p);auto& e=*s->engine;
 const auto frames=e.stats.frames.load(std::memory_order_relaxed);
 const double ms=double(nowNs())/1000000.0;
 char buf[96];
 std::snprintf(buf,sizeof(buf),"%lld,%.3f,%d,%d",(long long)frames,ms,int(e.sampleRate),s->failed.load(std::memory_order_relaxed)?1:0);
 return env->NewStringUTF(buf);
}
JNIEXPORT jstring JNICALL Java_fr_pupitre_atelier_NativeEngine_state(JNIEnv* env,jclass,jlong p){
 if(!p)return js(env,"{\"failed\":true}");auto* s=get(p);auto& e=*s->engine;e.collectGarbage();
 const auto period=s->periodNs.exchange(0),work=s->workNs.exchange(0);
 const auto controlNs=nowNs();
  int xrunVal=-1,burst=256,buffer=0,cap=0,perfMode=0,shareMode=0,apiMode=0;double residual=0;
  std::shared_ptr<oboe::AudioStream> st;
  {
   std::lock_guard<std::mutex> lk(s->streamMu);
   st=s->stream;
   if(!st)return js(env,"{\"failed\":true}");
   const auto xr=st->getXRunCount();xrunVal=xr?xr.value():-1;
   s->tuneBufferLocked(xrunVal,controlNs);
  }
  const auto lat=st->calculateLatencyMillis();
  buffer=st->getBufferSizeInFrames();
  burst=st->getFramesPerBurst();
  cap=st->getBufferCapacityInFrames();
  perfMode=int(st->getPerformanceMode());
  shareMode=int(st->getSharingMode());
  apiMode=int(st->getAudioApi());
  residual=lat?std::max(0.,lat.value()-1000.*buffer/e.sampleRate):0;
  const auto frames=e.stats.frames.load();const auto clockNs=nowNs();
  char loadBuf[32];
  if(period)std::snprintf(loadBuf,sizeof(loadBuf),"%.6f",double(work)/period);
  else std::snprintf(loadBuf,sizeof(loadBuf),"null");
  char head[1536];
  const int headLen=std::snprintf(
   head,sizeof(head),
   "{\"ok\":true,\"sampleRate\":%d,\"frames\":%lld,\"monotonicMs\":%.6f,"
   "\"burst\":%d,\"buffer\":%d,\"latency\":%.6f,"
   "\"bufferRequested\":%d,\"bufferCapacity\":%d,\"bufferLimit\":%d,"
   "\"bufferAdjustments\":%d,\"bufferRecovering\":%s,\"bufferTuneError\":%d,\"initialBufferError\":%d,"
   "\"reconnects\":%d,\"outputProfile\":\"%s\",\"performanceMode\":%d,\"sharingMode\":%d,\"audioApi\":%d,"
   "\"callbackOverruns\":%llu,\"callbackPeakLoad\":%.3f,\"xruns\":%d,\"load\":%s,"
   "\"nodes\":%d,\"convolutionLate\":%d,\"garbageOverflows\":%d,\"diskMisses\":{",
   int(e.sampleRate),(long long)frames,double(clockNs)/1000000.,
   burst,buffer,residual,
   s->bufferRequested,cap,s->bufferPlan.limitFrames(int(e.sampleRate),burst,cap),
   s->bufferRecovery.adjustments,s->bufferRecovery.recovering(controlNs)?"true":"false",s->bufferRecovery.lastError,s->initialBufferError,
   s->reconnects.load(std::memory_order_relaxed),s->bufferPlan.stable()?"stable":"interactive",perfMode,shareMode,apiMode,
   (unsigned long long)s->callbackOverruns.load(),double(s->callbackPeakPermille.load())/1000.,xrunVal,loadBuf,
   e.stats.nodes.load(),e.stats.convolutionLate.load(),e.leaked_.load());
  std::string out;
  out.reserve(size_t(std::max(0,headLen))+256);
  if(headLen>0)out.append(head,size_t(std::min<int>(headLen,sizeof(head)-1)));
  bool firstMiss=true,stalled=false;
  char item[64];
  for(auto it=s->watches.begin();it!=s->watches.end();){
   auto stream=it->stream.lock();
   if(!stream){it=s->watches.erase(it);continue;}
   const auto misses=stream->cacheMisses();
   if(misses>it->misses){
    const int n=std::snprintf(item,sizeof(item),"%s\"%u\":%llu",firstMiss?"":",",it->id,(unsigned long long)(misses-it->misses));
    if(n>0)out.append(item,size_t(std::min<int>(n,sizeof(item)-1)));
    firstMiss=false;stalled=true;it->misses=misses;
   }
   ++it;
  }
  const auto overruns=s->callbackOverruns.load();
  const double load=period?double(work)/period:0;
  if(stalled||overruns>s->previousOverruns||load>.85){s->preloadMs=150;s->elevatedUntil=controlNs+12000000000LL;}
  else if(controlNs>=s->elevatedUntil){
   s->preloadMs=load>.60?100:55;
   if(s->preloadMs>55)s->elevatedUntil=controlNs+4000000000LL;
  }
  s->previousOverruns=overruns;
  char tail[384];
  const int tailLen=std::snprintf(
   tail,sizeof(tail),
   "},\"diskPreloadMs\":%d,"
   "\"caps\":\"voice,meters,sleep,neon,dfd,dfd55,dfdAdaptive,studio45,transient,wav,flac,tplimiter,mt,seq,seqbatch,offline24,offline32,poles,fft,fastclock\","
   "\"voiceNodes\":%d,\"voicesCulled\":%llu,\"sleepingCompressors\":%llu,"
   "\"failed\":%s,\"error\":%d,\"ended\":[",
   s->preloadMs,
   pwa::gVoiceStats.active.load(),(unsigned long long)pwa::gVoiceStats.culled.load(),(unsigned long long)pwa::gVoiceStats.sleeping.load(),
   s->failed.load()?"true":"false",s->error.load());
  if(tailLen>0)out.append(tail,size_t(std::min<int>(tailLen,sizeof(tail)-1)));
  uint32_t id;bool first=true;
  while(e.ended.pop(id)){
   const int n=std::snprintf(item,sizeof(item),"%s%u",first?"":",",id);
   if(n>0)out.append(item,size_t(std::min<int>(n,sizeof(item)-1)));
   first=false;
  }
  out.append("],\"comp\":{");
  first=true;
  for(auto* nd:e.compressors){
   const float gr=pwa::compressorReduction(nd);
   const int n=std::snprintf(item,sizeof(item),"%s\"%u\":%.3f",first?"":",",nd->id,gr);
   if(n>0)out.append(item,size_t(std::min<int>(n,sizeof(item)-1)));
   first=false;
  }
  out.append("}}");
  return js(env,out);
}
JNIEXPORT jbyteArray JNICALL Java_fr_pupitre_atelier_NativeEngine_spectrum(JNIEnv* env,jclass,jlong p,jint id,jint bins){
 const int n=std::clamp(int(bins),8,256);
 std::vector<float> v(size_t(n),-96.f);
 if(p){auto& e=*get(p)->engine;pwa::analyserSpectrum(e.lookup(uint32_t(id)),v.data(),n,e.sampleRate);}
 auto out=env->NewByteArray(jsize(v.size()*sizeof(float)));
 if(out&&!v.empty())env->SetByteArrayRegion(out,0,jsize(v.size()*sizeof(float)),reinterpret_cast<const jbyte*>(v.data()));
 return out;
}
JNIEXPORT jbyteArray JNICALL Java_fr_pupitre_atelier_NativeEngine_read(JNIEnv* env,jclass,jlong p,jint id,jint count,jboolean capture){
 std::vector<float> v;
 if(p&&id==-1&&!capture){
  // 3.29.25 : tous les vu-mètres déclarés (commande METERS) en un appel : crête puis carré moyen, par analyseur
  auto& e=*get(p)->engine;v.resize(e.meters.size()*2);
  for(size_t i=0;i<e.meters.size();++i)pwa::analyserLevels(e.lookup(e.meters[i].first),e.meters[i].second,v[2*i],v[2*i+1]);
 }else if(p){auto* n=get(p)->engine->lookup(uint32_t(id));if(capture)pwa::captureRead(n,v);else{v.resize(size_t(std::clamp(int(count),0,32768)));pwa::analyserRead(n,v.data(),int(v.size()));}}
 auto a=env->NewByteArray(jsize(v.size()*4));if(a&&!v.empty())env->SetByteArrayRegion(a,0,jsize(v.size()*4),reinterpret_cast<const jbyte*>(v.data()));return a;
}
// 3.30.0 : décodage WAV/FLAC natif C++ + streaming Direct-From-Disk (DFD) depuis un fichier disque.
JNIEXPORT jstring JNICALL Java_fr_pupitre_atelier_NativeEngine_loadPreparedSample(JNIEnv* env,jclass,jlong p,jint bufId,jstring jpath,jint offset,jint loopStart,jint loopEnd,jint crossfade,jboolean linear,jboolean levels){
 if(!p||!jpath||bufId<=0)return js(env,"{\"ok\":false}");
 const char* cpath=env->GetStringUTFChars(jpath,nullptr);
 std::string path(cpath?cpath:"");
 if(cpath)env->ReleaseStringUTFChars(jpath,cpath);
 pwa::WavHeader hdr;
 pwa::Buffer* b=pwa::loadBufferFromAudioFile(path,true,&hdr,get(p)->preloadMs);
 if(!b)return js(env,"{\"ok\":false}");
 const bool dfd=!!b->diskStream;
 pwa::DiskStream::Analysis analysis;
 if(!dfd||!b->diskStream->analyzeHead(analysis,levels==JNI_TRUE)||
    !b->diskStream->preparePlayback(offset?offset:analysis.trim,loopStart,loopEnd,crossfade,linear==JNI_TRUE)){
  delete b;return js(env,"{\"ok\":false}");
 }
 const int preload=b->data.empty()?0:int(b->data[0].size());
 if(!get(p)->engine->registerNativeBuffer(uint32_t(bufId),b)){delete b;return js(env,"{\"ok\":false}");}
 get(p)->watches.push_back({uint32_t(bufId),b->diskStream,0});
 std::ostringstream o;
 o<<"{\"ok\":true,\"codec\":\""<<(hdr.codec==pwa::AudioCodec::Flac?"flac":"wav")<<"\",\"channels\":"<<hdr.channels
  <<",\"length\":"<<hdr.totalFrames<<",\"sampleRate\":"<<hdr.sampleRate
  <<",\"trim\":"<<analysis.trim<<",\"rms\":"<<analysis.rms<<",\"peak\":"<<analysis.peak<<",\"peak98\":"<<analysis.peak98
  <<",\"dfd\":"<<(dfd?"true":"false")<<",\"preloadFrames\":"<<preload<<",\"root\":"<<hdr.rootNote
  <<",\"loopStart\":"<<hdr.loopStart<<",\"loopEnd\":"<<hdr.loopEnd<<"}";
 return js(env,o.str());
}
// 3.30.0 : décodage WAV/FLAC natif C++ depuis un tableau d'octets brut (sans aller-retour JS decodeAudioData).
JNIEXPORT jstring JNICALL Java_fr_pupitre_atelier_NativeEngine_loadWavBytes(JNIEnv* env,jclass,jlong p,jint bufId,jbyteArray jbytes){
 if(!p||!jbytes||bufId<=0)return js(env,"{\"ok\":false}");
 const jsize n=env->GetArrayLength(jbytes);
 if(n<42||n>64*1024*1024)return js(env,"{\"ok\":false}");
 std::vector<uint8_t> raw(static_cast<size_t>(n), 0);
 env->GetByteArrayRegion(jbytes,0,n,reinterpret_cast<jbyte*>(raw.data()));
 pwa::WavHeader hdr;
 pwa::Buffer* b=pwa::loadBufferFromAudioBytes(raw.data(),raw.size(),&hdr);
 if(!b)return js(env,"{\"ok\":false}");
 if(!get(p)->engine->registerNativeBuffer(uint32_t(bufId),b)){delete b;return js(env,"{\"ok\":false}");}
 std::ostringstream o;
 o<<"{\"ok\":true,\"codec\":\""<<(hdr.codec==pwa::AudioCodec::Flac?"flac":"wav")<<"\",\"channels\":"<<hdr.channels
  <<",\"length\":"<<hdr.totalFrames<<",\"sampleRate\":"<<hdr.sampleRate
  <<",\"dfd\":false,\"root\":"<<hdr.rootNote<<",\"loopStart\":"<<hdr.loopStart<<",\"loopEnd\":"<<hdr.loopEnd<<"}";
 return js(env,o.str());
}
// 3.30.0 : séquenceur C++ exact à l'échantillon près.
JNIEXPORT jboolean JNICALL Java_fr_pupitre_atelier_NativeEngine_scheduleSeq(JNIEnv*,jclass,jlong p,jlong atFrame,jint nodeId,jint kind,jint paramIdx,jdouble arg0,jdouble arg1,jfloat val){
 if(!p||nodeId<=0)return JNI_FALSE;
 auto& e=*get(p)->engine;
 bool ok=false;
 if(kind==0)ok=e.scheduleSeqStart(int64_t(atFrame),uint32_t(nodeId),arg0,arg1);
 else if(kind==1)ok=e.scheduleSeqStop(int64_t(atFrame),uint32_t(nodeId));
 else if(kind==2)ok=e.scheduleSeqParam(int64_t(atFrame),uint32_t(nodeId),uint8_t(paramIdx),val);
 return ok?JNI_TRUE:JNI_FALSE;
}
JNIEXPORT void JNICALL Java_fr_pupitre_atelier_NativeEngine_clearSeq(JNIEnv*,jclass,jlong p){
 if(p)get(p)->engine->clearSequencer();
}
// 3.30.0 : rendu hors-ligne rapide C++ WAV 24 bits TPDF depuis un lot de commandes binaire.
JNIEXPORT jbyteArray JNICALL Java_fr_pupitre_atelier_NativeEngine_renderOfflineWav24(JNIEnv* env,jclass,jint sr,jdouble durationSec,jbyteArray cmdBytes,jboolean tpdfDither){
 if(sr<8000||sr>192000||durationSec<=0.0||durationSec>600.0||!cmdBytes)return env->NewByteArray(0);
 const jsize n=env->GetArrayLength(cmdBytes);
 std::vector<uint8_t> data(static_cast<size_t>(n),0);
 if(n>0)env->GetByteArrayRegion(cmdBytes,0,n,reinterpret_cast<jbyte*>(data.data()));
 auto offlineEng=std::make_unique<pwa::Engine>(static_cast<double>(sr));
 offlineEng->studioOffline=true;
 offlineEng->setMultithreading(true);
 std::string err;
 if(n>0&&!pwa::decodeAndSubmit(*offlineEng,data.data(),data.size(),err))return env->NewByteArray(0);
 auto wav=offlineEng->renderOfflineWav24(durationSec,tpdfDither==JNI_TRUE);
 auto out=env->NewByteArray(jsize(wav.size()));
 if(out&&!wav.empty())env->SetByteArrayRegion(out,0,jsize(wav.size()),reinterpret_cast<const jbyte*>(wav.data()));
 return out;
}
// 5.9.2 : rendu hors-ligne Float32 entrelacé sans écrêtage ni quantification 24 bits.
JNIEXPORT jbyteArray JNICALL Java_fr_pupitre_atelier_NativeEngine_renderOfflineFloat32(JNIEnv* env,jclass,jint sr,jdouble durationSec,jbyteArray cmdBytes){
 if(sr<8000||sr>192000||durationSec<=0.0||durationSec>600.0||!cmdBytes)return env->NewByteArray(0);
 const jsize n=env->GetArrayLength(cmdBytes);
 std::vector<uint8_t> data(static_cast<size_t>(n),0);
 if(n>0)env->GetByteArrayRegion(cmdBytes,0,n,reinterpret_cast<jbyte*>(data.data()));
 auto offlineEng=std::make_unique<pwa::Engine>(static_cast<double>(sr));
 offlineEng->studioOffline=true;
 offlineEng->setMultithreading(true);
 std::string err;
 if(n>0&&!pwa::decodeAndSubmit(*offlineEng,data.data(),data.size(),err))return env->NewByteArray(0);
 auto pcm=offlineEng->renderOfflineFloat32(durationSec);
 const jsize bytes=jsize(pcm.size()*sizeof(float));
 auto out=env->NewByteArray(bytes);
 if(out&&bytes>0)env->SetByteArrayRegion(out,0,bytes,reinterpret_cast<const jbyte*>(pcm.data()));
 return out;
}
}

#include "pwa/pwa_stretch.h"
extern "C" JNIEXPORT jbyteArray JNICALL Java_fr_pupitre_atelier_NativeEngine_stretchPCM(
 JNIEnv* env,jclass,jbyteArray data,jint sr,jint channels,jdouble rate){
 if(!data||channels<1||channels>2)return nullptr;
 const int size=env->GetArrayLength(data);
 if(!size||size>8388608||size%(4*channels))return nullptr;
 std::vector<float> input(size/4);
 env->GetByteArrayRegion(data,0,size,reinterpret_cast<jbyte*>(input.data()));
 if(env->ExceptionCheck())return nullptr;
 auto output=pwa::stretch(input.data(),size/(4*channels),channels,sr,rate);
 if(output.empty())return nullptr;
 auto result=env->NewByteArray(output.size()*4);
 if(result)env->SetByteArrayRegion(result,0,output.size()*4,reinterpret_cast<const jbyte*>(output.data()));
 return result;
}

#include "pwa/stream45.h"
extern "C" JNIEXPORT jlong JNICALL Java_fr_pupitre_atelier_NativeEngine_streamCreate(JNIEnv* e,jclass,jstring path,jint sr,jint frames,jboolean noise){
 if(!path||sr<8000||sr>192000||frames<1||frames>sr*1200)return 0;
 auto name=e->GetStringUTFChars(path,nullptr);if(!name)return 0;
 FILE* f=std::fopen(name,"w+b");if(f)std::remove(name);
 e->ReleaseStringUTFChars(path,name);
 return f?reinterpret_cast<jlong>(new pwa::Stream45(f,sr,frames,noise)):0;
}
extern "C" JNIEXPORT jboolean JNICALL Java_fr_pupitre_atelier_NativeEngine_streamPush(JNIEnv* e,jclass,jlong h,jbyteArray bytes){
 auto s=reinterpret_cast<pwa::Stream45*>(h);if(!s||s->done||!bytes)return false;
 std::vector<uint8_t> data(e->GetArrayLength(bytes));
 e->GetByteArrayRegion(bytes,0,data.size(),reinterpret_cast<jbyte*>(data.data()));
 std::string err;
 return !e->ExceptionCheck()&&pwa::decodeAndSubmit(s->engine,data.data(),data.size(),err);
}
extern "C" JNIEXPORT jboolean JNICALL Java_fr_pupitre_atelier_NativeEngine_streamRender(JNIEnv*,jclass,jlong h){
 auto s=reinterpret_cast<pwa::Stream45*>(h);if(!s)return false;
 for(int k=0;k<12&&s->done<s->total;k++)if(!s->stage())return false;
 return true;
}
extern "C" JNIEXPORT jbyteArray JNICALL Java_fr_pupitre_atelier_NativeEngine_streamRead(JNIEnv* e,jclass,jlong h){
 auto s=reinterpret_cast<pwa::Stream45*>(h);if(!s)return nullptr;
 std::vector<uint8_t> data(8*4096*6);int size=0;
 for(int k=0;k<8&&s->read<s->total;k++){int n=s->pcm(data.data()+size);if(!n)return nullptr;size+=n;}
 auto out=e->NewByteArray(size);
 if(out)e->SetByteArrayRegion(out,0,size,reinterpret_cast<const jbyte*>(data.data()));
 return out;
}
extern "C" JNIEXPORT void JNICALL Java_fr_pupitre_atelier_NativeEngine_streamFree(JNIEnv*,jclass,jlong h){
 delete reinterpret_cast<pwa::Stream45*>(h);
}
