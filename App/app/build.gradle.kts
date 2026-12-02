plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// nwcompat (git submodule, MIT) is built by tools/build-nwcompat.sh into
// vendor/nwcompat/dist. Its files are served from APK assets; we never edit them.
val nwcompatDir = rootProject.file("../vendor/nwcompat")
val nwcompatAssets = layout.buildDirectory.dir("generated/nwcompat-assets")

val copyNwcompat by tasks.registering(Sync::class) {
    from(nwcompatDir) {
        include("nwcompat.js", "nwcompat.css")
    }
    from(nwcompatDir.resolve("dist")) {
        include("bundle.js")
    }
    from(nwcompatDir.resolve("nwcompat-loader-main.js")) {
        into("js")
        rename { "main.js" }
    }
    into(nwcompatAssets)
    doFirst {
        check(nwcompatDir.resolve("dist/bundle.js").exists()) {
            "vendor/nwcompat/dist/bundle.js missing — run tools/build-nwcompat.sh first"
        }
    }
}

android {
    namespace = "com.omorids.companion"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.omorids.companion"
        minSdk = 30
        targetSdk = 34
        versionCode = 60
        versionName = "0.3.17"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    sourceSets["main"].assets.srcDir(nwcompatAssets)

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    composeOptions {
        kotlinCompilerExtensionVersion = "1.5.14"
    }
}

tasks.named("preBuild") { dependsOn(copyNwcompat) }

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.4")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.4")
    implementation("androidx.activity:activity-compose:1.9.1")
    implementation("androidx.savedstate:savedstate-ktx:1.2.1")

    implementation(platform("androidx.compose:compose-bom:2024.06.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.material3:material3")
}
