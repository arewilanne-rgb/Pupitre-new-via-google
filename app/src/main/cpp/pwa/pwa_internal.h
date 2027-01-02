// Déclarations partagées entre les fichiers du moteur.
#pragma once

#include "pwa.h"

namespace pwa {

Node* createCompressor(Engine& e);
Node* createConvolver(Engine& e);
void setConvolverBuffer(Engine& e, Node* n, Buffer* b);
Garbage* buildConvolverKernels(const Buffer& b, bool normalize);  // fil des commandes
void setConvolverKernels(Engine& e, Node* n, Garbage* kernels);   // fil temps réel
extern bool gConvolverSync;
void setConvolverNormalize(Node* n, bool on);
float extraNodeReduction(Node* n);
void prepareWaveShaperOversample(Node* n);

}  // namespace pwa
