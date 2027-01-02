# Le pont JavaScript et le moteur natif JNI sont appelés par réflexion / JNI
-keep class fr.pupitre.atelier.MainActivity$Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class fr.pupitre.atelier.NativeEngine {
    *;
}
-keep class fr.pupitre.atelier.DiskSampleCache {
    *;
}
-keepattributes JavascriptInterface,*Annotation*
