cmake_minimum_required(VERSION 3.22.1)
project(pupitre_audio LANGUAGES CXX)
find_package(oboe REQUIRED CONFIG)
add_library(pupitre_audio SHARED
    pwa_android.cpp
    pwa/pwa_graph.cpp
    pwa/pwa_nodes.cpp
    pwa/pwa_param.cpp
    pwa/pwa_protocol.cpp
    pwa/pwa_dynamics.cpp
    pwa/pwa_convolver.cpp
    pwa/pwa_disk.cpp
)
target_compile_features(pupitre_audio PRIVATE cxx_std_17)
target_include_directories(pupitre_audio PRIVATE "${CMAKE_CURRENT_SOURCE_DIR}")
target_compile_options(pupitre_audio PRIVATE -O3 -flto=thin -fvisibility=hidden -fvisibility-inlines-hidden -ffunction-sections -fdata-sections -fno-math-errno -fno-trapping-math -fno-signed-zeros -ffp-contract=fast -fno-rtti)
target_link_options(pupitre_audio PRIVATE -flto=thin -Wl,-z,max-page-size=16384 -Wl,-z,common-page-size=16384 -Wl,--gc-sections -Wl,--icf=safe -Wl,--exclude-libs,ALL)
target_link_libraries(pupitre_audio PRIVATE oboe::oboe android log m)
