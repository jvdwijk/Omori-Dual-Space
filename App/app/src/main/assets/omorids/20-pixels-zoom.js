// Omori Dual Space patches, part 20 of 22: PIXELS (sharp scaling) and the L2 zoom.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

// PIXELS option (player, 0.6.63). nwcompat's plugins_undo scales the 960×540 / 640×480 canvas
// freely and smooths it (no image-rendering: pixelated). SHARP scales it by a whole number of
// device pixels (2× on the Thor: 1920×1080 wide, 1280×960 in 4:3 with thin bars above and
// below) and turns pixelated back on, so every game pixel is a crisp 2×2 block. SMOOTH keeps
// nwcompat's look, but snaps a scale within 1% of a whole number to it (wide was 2.001×).
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-pixels",
    patch: () => {
        const sharp = () => omorids.option("omoridsPixels") === 1;
        const whole = (s, dpr) => {
            const d = s * dpr;
            if (d < 1) return s;
            // Beside the companion (one screen) a whole number too, unless that leaves the picture
            // much smaller than the screen is high. OneScreen.kt works out the same width.
            if (omorids.battleBeside() && Math.floor(d) * 480 >= 0.8 * innerHeight * dpr) return Math.floor(d + 0.01) / dpr;
            if (sharp()) return Math.floor(d + 0.01) / dpr;
            if (Math.abs(d - Math.round(d)) < 0.01) return Math.round(d) / dpr;
            return s;
        };
        const freeScale = Graphics._updateRealScale;
        Graphics._updateRealScale = function () {
            freeScale.apply(this, arguments);
            if (!this._stretchEnabled) return;
            const s = Math.min(innerWidth / this._width, innerHeight / this._height);
            this._realScale = whole(s, window.devicePixelRatio || 1);
        };
        const center = Graphics._centerElement;
        Graphics._centerElement = function (el) {
            center.apply(this, arguments);
            if (el) el.style.imageRendering = sharp() ? "pixelated" : "";
        };
        // The sidebar band (curtains, clock) is the room beside a 4:3 picture: smaller in SHARP.
        const setBand = () => {
            const s = whole(Math.min(innerWidth / 640, innerHeight / 480), window.devicePixelRatio || 1);
            document.documentElement.style.setProperty("--omorids-band", Math.max(0, (innerWidth - 640 * s) / 2) + "px");
        };
        // A change applies at once (no restart): re-scale when the setting or the page size changes.
        let last = "";
        setInterval(() => {
            const key = sharp() + "|" + omorids.battleBeside() + "|" + innerWidth + "|" + innerHeight + "|" + window.devicePixelRatio;
            if (key === last) return;
            last = key;
            try { setBand(); Graphics._updateAllElements(); } catch (e) {}
        }, 250);
        omorids.pixelsSharp = sharp;
    },
});

// L2 camera zoom (player, 0.6.65): 1× → 1.5× → 2× → 1×, on maps only. Like R2's fast forward
// it's app state: 1× at every start.
// Pixel-perfect (player: "keep the pixel perfect in mind"): the map layers are drawn at 1× into
// a texture as the game would draw them, and that texture is scaled up with NEAREST. At 2× that
// is 4 screen pixels per game pixel. 1.5× is 3 screen pixels per game pixel, which the
// 960×540 canvas can't hold (it would be 1.5 canvas pixels): in SHARP the renderer then draws
// at the screen's own resolution (2), with NEAREST on every texture so menus and text look the
// same as before. SMOOTH just scales.
// What zooms: the map layers (_baseSprite: tiles and characters; reflections, weather, fog) and
// the darkness around the player in dark rooms (moved to match). What doesn't: pictures, videos,
// windows, text boxes. Back to 1× by itself while the camera isn't on the player (event scrolls,
// screen zoom), a picture is up (cutscene art and room lighting are drawn for the 1× view), or
// the game builds atmosphere (omorids.atmosphere: cutscenes, the night scene, fear effects).
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-zoom",
    patch: () => {
        const LEVELS = [1, 1.5, 2];
        const LABELS = ["ZOOM X1", "ZOOM X1.5", "ZOOM X2"];
        let index = 0;
        let z = 1; // shown zoom, eases towards the wanted level

        // Short label at the top of the game when L2 is pressed.
        const label = document.createElement("div");
        Object.assign(label.style, {
            position: "fixed", left: "0", right: "0", top: "4vh", textAlign: "center",
            pointerEvents: "none", color: "#fff", fontFamily: "OMORI_GAME2, GameFont, sans-serif",
            fontSize: "5.5vh", textShadow: "0 0 4px #000, 0 2px 3px #000", opacity: "0",
            transition: "opacity 250ms ease-out",
        });
        document.body.appendChild(label);
        let labelTimer = 0;
        // A FILL room (4:3 ROOMS, built wide by omorids-widescreen) is never below 1.5×: there L2
        // goes FILL → 2× → FILL.
        const fillOn = () => !!omorids.fillMap && omorids.isWide() && SceneManager._scene instanceof Scene_Map;
        const level = () => (fillOn() ? Math.max(1.5, LEVELS[index]) : LEVELS[index]);
        omorids.cycleZoom = () => {
            // Not while the zoom is held at 1× (player, 2026-12-23: CATTAIL FIELD's lighting_overlay
            // kept it at 1× but L2 still showed the label) or off a map: nothing changes, no label.
            const scene = SceneManager._scene;
            if (!(scene instanceof Scene_Map) || !scene._spriteset || held(scene._spriteset)) return;
            index = (index + 1) % LEVELS.length;
            if (fillOn() && index === 1) index = 2;
            label.textContent = fillOn() && index === 0 ? "ZOOM FILL" : LABELS[index];
            // Something in the game resets this div's z-index to 0 (seen live, 0.6.65), which puts
            // it behind the canvas.
            label.style.setProperty("z-index", "6", "important");
            label.style.opacity = "1";
            clearTimeout(labelTimer);
            labelTimer = setTimeout(() => { label.style.opacity = "0"; }, 1100);
            try { SoundManager.playCursor(); } catch (e) {}
        };
        omorids.zoomLevel = level;

        const held = (ss) => {
            if ($gameMap.isScrolling() || $gameMap._scrollTarget || $gameMap.camNorm === false) return true;
            if ($gameScreen.zoomScale() !== 1) return true;
            if (ss._videosContainer && ss._videosContainer.children.length) return true;
            return omorids.zoomPictureUp() || omorids.atmosphere();
        };
        /** The children of the spriteset drawn in map space, bottom to top (contiguous). */
        const mapLayers = (ss) => [ss._baseSprite, ss._reflectSurfaceSprite, ss._weather, ss._mapFogContainer].filter(Boolean);

        const view = { x: 0, y: 0, w: 0, h: 0 };
        // Called after the spriteset's own update: picks the zoom and the part of the 1× view to show.
        const update = (ss) => {
            const want = held(ss) ? 1 : level();
            // A new map starts at its own zoom (a FILL room didn't zoom in from 1× on entering).
            if (!ss._omoridsZoomSeen) { ss._omoridsZoomSeen = true; z = want; }
            z += (want - z) * 0.2;
            if (Math.abs(want - z) < 0.01) z = want;
            const W = Graphics.width, H = Graphics.height;
            const vw = W / z, vh = H / z;
            // Centre on the player, kept inside the map and the 1× view.
            const tw = $gameMap.tileWidth(), th = $gameMap.tileHeight();
            let left = 0, top = 0, right = W, bottom = H;
            if (!$gameMap.isLoopHorizontal()) {
                left = Math.max(0, -$gameMap.displayX() * tw);
                right = Math.min(W, left + $gameMap.width() * tw);
            }
            if (!$gameMap.isLoopVertical()) {
                top = Math.max(0, -$gameMap.displayY() * th);
                bottom = Math.min(H, top + $gameMap.height() * th);
            }
            const fit = (c, lo, hi, size) => hi - lo <= size ? (lo + hi) / 2 : Math.min(hi - size / 2, Math.max(lo + size / 2, c));
            const cx = fit($gamePlayer.screenX(), left, right, vw);
            const cy = fit($gamePlayer.screenY() - th / 2, top, bottom, vh);
            // Whole game pixels, inside the texture.
            view.w = vw; view.h = vh;
            view.x = Math.max(0, Math.min(Math.floor(W - vw), Math.round(cx - vw / 2)));
            view.y = Math.max(0, Math.min(Math.floor(H - vh), Math.round(cy - vh / 2)));
            ss._omoridsZoomOn = z !== 1;
            // Darkness around the player (dark rooms): moved and scaled with the map.
            const amb = ss._ambienceLightOverlaySprite;
            if (amb && amb.bitmap) {
                if (z !== 1) {
                    amb.x = (amb.x - view.x) * z;
                    amb.y = (amb.y - view.y) * z;
                }
                amb.scale.set(z, z);
            }
        };
        const spritesetUpdate = Spriteset_Map.prototype.update;
        Spriteset_Map.prototype.update = function () {
            spritesetUpdate.apply(this, arguments);
            try { update(this); } catch (e) { this._omoridsZoomOn = false; }
        };

        // Renderer resolution: the screen's own scale while SHARP shows a zoom that isn't whole.
        const nearestAll = (o) => {
            const bt = o.texture && o.texture.baseTexture;
            if (bt && bt.scaleMode !== PIXI.SCALE_MODES.NEAREST) bt.scaleMode = PIXI.SCALE_MODES.NEAREST;
            if (o.children) for (const c of o.children) nearestAll(c);
        };
        let nearestFrame = 0;
        const setResolution = (scene, r) => {
            const rd = Graphics._renderer;
            if (!rd) return;
            if (r > 1) {
                PIXI.settings.SCALE_MODE = PIXI.SCALE_MODES.NEAREST;
                if (rd.resolution !== r || ++nearestFrame % 20 === 0) nearestAll(scene);
            }
            if (rd.resolution === r) return;
            // New textures smooth again at 1× (ones made NEAREST meanwhile look the same at 1:1).
            if (r === 1) PIXI.settings.SCALE_MODE = PIXI.SCALE_MODES.LINEAR;
            rd.resolution = r;
            rd.resize(Graphics._width, Graphics._height);
        };

        // OMORI keeps six effect filters on the whole spriteset (blur, zoom blur, bloom...; read
        // live, 0.6.66), always running. A filter draws what's under it into a texture at its own
        // resolution, 1 by default: at renderer resolution 2 the zoomed map was drawn at 640×480
        // there and stretched 2×, rows of 2 and 4 screen pixels again. They follow the renderer.
        const filterResolution = (scene, ss, r) => {
            PIXI.settings.FILTER_RESOLUTION = r;
            for (const o of [scene, ss]) {
                for (const f of o.filters || []) if (f && f.resolution !== r) f.resolution = r;
            }
        };

        const renderScene = SceneManager.renderScene;
        SceneManager.renderScene = function () {
            const scene = this._scene;
            const ss = scene instanceof Scene_Map && this.isCurrentSceneStarted() ? scene._spriteset : null;
            let res = 1;
            try {
                if (ss && ss._omoridsZoomOn) {
                    const sharp = omorids.pixelsSharp && omorids.pixelsSharp();
                    const dev = Math.max(1, Math.round(Graphics._realScale * (window.devicePixelRatio || 1)));
                    if (sharp && !Number.isInteger(level())) res = dev;
                    drawZoomed(ss, sharp);
                } else if (ss && ss._omoridsZoomSprite && ss._omoridsZoomSprite.visible) {
                    ss._omoridsZoomSprite.visible = false;
                    for (const l of mapLayers(ss)) l.renderable = true;
                }
                setResolution(scene, res);
                if (ss) filterResolution(scene, ss, res);
            } catch (e) {}
            return renderScene.apply(this, arguments);
        };

        // The map layers at 1× into a texture, shown as one quad scaled by z.
        // Own shader, not a Sprite (player, 0.6.66: "crunchy" lines at 1.5×): PIXI's fragment
        // shaders run at mediump, 10 bits on the Thor's GPU (read live), so a texture coordinate
        // across a 640-960 px texture is off by up to ~0.3 px. At 3 screen pixels per game pixel
        // the samples sit 1/6 px from a pixel's edge, so some picked the neighbour: rows of 2 and
        // 4 screen pixels instead of 3. Here the maths is highp and SHARP snaps every sample to
        // the centre of its game pixel.
        const VERT = "precision highp float;\n" +
            "attribute vec2 aVertexPosition; attribute vec2 aTextureCoord;\n" +
            "uniform mat3 translationMatrix; uniform mat3 projectionMatrix;\n" +
            "varying highp vec2 vUv;\n" +
            "void main() { gl_Position = vec4((projectionMatrix * translationMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0); vUv = aTextureCoord; }";
        const FRAG = "precision highp float;\n" +
            "varying highp vec2 vUv; uniform sampler2D uSampler;\n" +
            "uniform highp vec4 uFrame; uniform highp vec2 uSize; uniform float uSnap;\n" +
            "void main() {\n" +
            "  highp vec2 t = uFrame.xy + vUv * uFrame.zw;\n" +
            "  if (uSnap > 0.5) t = floor(t) + 0.5;\n" +
            "  gl_FragColor = texture2D(uSampler, t / uSize);\n" +
            "}";
        const makeQuad = (rt, W, H) => {
            const geo = new PIXI.Geometry()
                .addAttribute("aVertexPosition", [0, 0, W, 0, W, H, 0, H], 2)
                .addAttribute("aTextureCoord", [0, 0, 1, 0, 1, 1, 0, 1], 2)
                .addIndex([0, 1, 2, 0, 2, 3]);
            const shader = PIXI.Shader.from(VERT, FRAG, {
                uSampler: rt, uFrame: new Float32Array([0, 0, W, H]), uSize: new Float32Array([W, H]), uSnap: 1,
            });
            return new PIXI.Mesh(geo, shader);
        };
        const drawZoomed = (ss, sharp) => {
            const W = Graphics.width, H = Graphics.height;
            const mode = sharp ? PIXI.SCALE_MODES.NEAREST : PIXI.SCALE_MODES.LINEAR;
            let rt = ss._omoridsZoomRT;
            if (!rt || rt.width !== W || rt.height !== H) {
                if (rt) rt.destroy(true);
                rt = ss._omoridsZoomRT = PIXI.RenderTexture.create({ width: W, height: H, resolution: 1, scaleMode: mode });
                const old = ss._omoridsZoomSprite;
                const quad = ss._omoridsZoomSprite = makeQuad(rt, W, H);
                if (old) {
                    ss.addChildAt(quad, ss.children.indexOf(old));
                    ss.removeChild(old);
                    old.destroy();
                } else {
                    const layers = mapLayers(ss);
                    ss.addChildAt(quad, ss.children.indexOf(layers[layers.length - 1]) + 1);
                }
            }
            if (rt.baseTexture.scaleMode !== mode) {
                rt.baseTexture.scaleMode = mode;
                rt.baseTexture.update();
            }
            const layers = mapLayers(ss);
            const sp = ss._omoridsZoomSprite;
            sp.visible = false;
            const rd = Graphics._renderer;
            let clear = true;
            // Hidden from the stage with renderable, so the game's own visible stays its own.
            for (const l of layers) {
                l.renderable = true;
                if (l.visible) {
                    rd.render(l, { renderTexture: rt, clear });
                    clear = false;
                }
                l.renderable = false;
            }
            if (clear) rd.render(new PIXI.Container(), { renderTexture: rt, clear: true });
            const u = sp.shader.uniforms;
            u.uFrame[0] = view.x; u.uFrame[1] = view.y; u.uFrame[2] = view.w; u.uFrame[3] = view.h;
            u.uSnap = sharp ? 1 : 0;
            sp.visible = true;
        };
    },
});
