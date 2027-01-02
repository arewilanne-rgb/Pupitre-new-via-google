// Protocole binaire JavaScript → moteur (petit-boutiste). Voir js/native-audio.js pour l'encodeur.
//
//  1 CREATE          u32 id, u8 type, u16 n, f64 options[n]
//  2 CONNECT         u32 src, u16 out, u32 dst, u16 in
//  3 CONNECT_PARAM   u32 src, u16 out, u32 dst, u8 param
//  4 DISCONNECT      u32 src, i16 out (-1 = toutes), u32 dst (0 = tous), i16 in (-1 = toutes)
//  5 DISCONNECT_PARAM u32 src, i16 out, u32 dst, u8 param
//  6 PARAM           u32 node, u8 param, u8 kind, puis :
//                      0 setValue / 1 linear / 2 exponential : f32 v, f64 t
//                      3 target : f32 v, f64 t, f64 tau
//                      4 curve : f64 t, f64 duration, u32 n, f32[n]
//                      5 cancel : f64 t ; 6 cancelAndHold : f64 t
//  7 ATTR            u32 node, u8 attr, f64 value
//  8 SET_BUFFER      u32 node, u32 buffer (0 = aucun), u8 normalize
//  9 SET_CURVE       u32 node, u32 n, f32[n] (n = 0 : aucune)
// 10 START           u32 node, f64 when, f64 offset, f64 duration (-1 = jusqu'au bout)
// 11 STOP            u32 node, f64 when
// 12 RELEASE         u32 node
// 13 BUFFER          u32 id, u16 channels, u32 length, f64 sampleRate, u8 hasData, [f32[channels × length]]
// 14 BUFFER_RELEASE  u32 id
// 15 PERIODIC_WAVE   u32 node, u32 n, f32 real[n], f32 imag[n], u8 disableNormalization
// 16 BUFFER_PART     u32 id, u16 channel, u32 offset, u32 n, f32[n]   (tampon créé sans données)
// 17 METERS          u16 n, n × (u32 analyseur, u32 trames)   (3.29.25 : vu-mètres lus ensemble, voir analyserLevels)
// 18 SEQ_START       u32 node, i64 atFrame, f64 offset, f64 duration (-1 = jusqu'au bout)   (batché -> séquenceur)
// Nœud 16 VOICE (3.29.25) : paramètres 0 gain, 1 playbackRate, 2 detune, 3 fréquence et 4 Q du filtre passe-bas ;
//   attributs 3 loop, 4 loopStart, 5 loopEnd, 12 filtre actif ; SET_BUFFER, START et STOP comme une source.
#pragma once

#include <string>

#include "pwa.h"

namespace pwa {

// Décode un message (fil des commandes) et soumet le lot correspondant au moteur. Renvoie false et remplit
// `error` si le message est mal formé (les commandes déjà décodées sont quand même appliquées).
bool decodeAndSubmit(Engine& e, const uint8_t* data, size_t size, std::string& error);

}  // namespace pwa
