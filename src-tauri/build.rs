fn main() {
    // Windows: увеличенный стек главного потока — без него release-сборка
    // переполняет стек при инициализации WebView2 (thread 'main' has overflowed its stack).
    println!("cargo:rustc-link-arg-bins=/STACK:16777216");
    tauri_build::build()
}
