// Omori Dual Space patches, part 3 of 20: The 4:3 side bars (BLUR / WORLD / BLACK).
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

// 1c. Ambient fill for the 4:3 game's black sidebars: a tiny copy of each frame, stretched
//     over the whole screen behind the game and blurred. The copy must be taken right after
//     rendering (WebGL canvas without preserveDrawingBuffer), so we hook renderScene.
nwcompat.patches.push({
    stage: "onload",
    target: "common",
    name: "omorids-ambient",
    patch: () => {
        const bg = document.createElement("canvas");
        bg.width = 96; // tiny on purpose: upscaling does most of the blurring for free
        bg.height = 54;
        // Blurred here, at 96x54, not with a CSS filter: that blurred a full-screen layer on
        // every copy (0.5.56). 1.6 px here = the old 14 px on screen.
        const small = document.createElement("canvas");
        small.width = 48;
        small.height = 27;
        const smallCtx = small.getContext("2d");
        Object.assign(bg.style, {
            position: "fixed",
            left: "0",
            top: "0",
            width: "100vw",
            height: "100vh",
            zIndex: "0",
            pointerEvents: "none",
            transform: "scale(1.15)", // hide the blur's dark edges
        });
        document.body.insertBefore(bg, document.body.firstChild);
        const ctx = bg.getContext("2d");
        ctx.filter = "blur(1.6px) brightness(0.5) saturate(1.3)";

        // SIDEBARS option: BLUR (the canvas above) / WORLD (our own CSS patterns, no game art,
        // chosen by var 22 like the 2nd screen's skins: ≤ 1 Headspace, 2 Faraway, ≥ 3 Black
        // Space) / BLACK. Hidden while the game is wide (section 1h): it fills the page.
        const world = document.createElement("div");
        Object.assign(world.style, { position: "fixed", left: "0", top: "0", width: "100vw", height: "100vh", zIndex: "0", pointerEvents: "none", display: "none" });
        bg.after(world);
        const PATTERNS = {
            // Pastel sky with chalk dots, dimmed so the game stays the brightest thing on screen.
            dream: {
                background: "radial-gradient(circle, rgba(255,255,255,0.55) 1px, transparent 1.6px) 0 0 / 16px 16px," +
                    "radial-gradient(circle, rgba(255,255,255,0.35) 1px, transparent 1.6px) 8px 8px / 16px 16px," +
                    "linear-gradient(180deg, #b8a6e3 0%, #efb3cf 48%, #a6dccb 100%)",
                filter: "brightness(0.62) saturate(0.9)",
            },
            // Faraway: olive newsprint hatching, like its olive-and-cream windows.
            faraway: {
                background: "repeating-linear-gradient(45deg, rgba(240,232,200,0.10) 0 1px, transparent 1px 7px)," +
                    "repeating-linear-gradient(-45deg, rgba(20,18,8,0.18) 0 1px, transparent 1px 11px)," +
                    "linear-gradient(180deg, #4a4626 0%, #34311a 100%)",
                filter: "none",
            },
            // The third world (variable 22 ≥ 3): black with a faint hand-ruled grid and a vignette.
            black: {
                background: "radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.85) 100%)," +
                    "repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0 1px, transparent 1px 23px)," +
                    "repeating-linear-gradient(90deg, rgba(255,255,255,0.05) 0 1px, transparent 1px 23px), #050505",
                filter: "none",
            },
        };
        // 4:3 ↔ wide transition (player, 2026-12-05: the switch "popped"). Two black curtains over
        // the side bands, put up the moment the size flips: going wide they slide outwards, the
        // view opening from 4:3; going 4:3 they fade, the sidebars fading in instead of popping.
        const band = "var(--omorids-band, calc((100vw - 133.333vh) / 2))"; // set by omorids-pixels
        const curtains = ["left", "right"].map((side) => {
            const c = document.createElement("div");
            Object.assign(c.style, { position: "fixed", top: "0", height: "100vh", [side]: "0", width: band,
                background: "#000", zIndex: "5", pointerEvents: "none", opacity: "0" });
            document.body.appendChild(c);
            return c;
        });
        omorids.CURTAIN_MS = 380;
        omorids.sideCurtain = (toWide) => {
            const ms = omorids.CURTAIN_MS;
            for (const c of curtains) {
                c.style.transition = "none";
                c.style.width = band;
                c.style.opacity = "1";
            }
            void curtains[0].offsetWidth; // apply the start state before the transition
            for (const c of curtains) {
                if (toWide) {
                    c.style.transition = `width ${ms}ms cubic-bezier(0.2, 0.7, 0.3, 1), opacity 0s ${ms}ms`;
                    c.style.width = "0px";
                } else {
                    c.style.transition = `opacity ${ms}ms ease-out`;
                }
                c.style.opacity = "0";
            }
        };

        // The sidebars (and clock) fade with the game: the screen fade of transfers, the scene's
        // own fade (title → map) and OMORI's black_screen transition picture. A 4:3 → wide transfer
        // then goes dark all over and opens up in the dark, instead of bright sidebars cutting to
        // black at the switch (player, 2026-12-05: "still feels a bit abrupt").
        omorids.gameBrightness = () => {
            let k = 1;
            try {
                const s = SceneManager._scene;
                if (s && typeof $gameScreen !== "undefined" && $gameScreen && (s instanceof Scene_Map || s instanceof Scene_Battle)) {
                    k = Math.min(k, $gameScreen.brightness() / 255);
                    for (const p of $gameScreen._pictures) {
                        if (p && p._name && /^black_screen$/i.test(p._name)) k = Math.min(k, 1 - p.opacity() / 255);
                    }
                }
                const f = s && s._fadeSprite;
                if (f && f.visible !== false && f.opacity > 0) k = Math.min(k, 1 - f.opacity / 255);
            } catch (e) {}
            return Math.max(0, Math.min(1, k));
        };
        const fadeTick = () => {
            const o = String(Math.round(omorids.gameBrightness() * 50) / 50);
            if (bg.style.opacity !== o) {
                bg.style.opacity = o;
                world.style.opacity = o;
                const clockEl = omorids.clockElement;
                if (clockEl) clockEl.style.opacity = o;
            }
            requestAnimationFrame(fadeTick);
        };
        requestAnimationFrame(fadeTick);

        let shownWorld = null;
        omorids.updateSidebars = () => {
            const mode = omorids.isWide() ? 2 : omorids.option("omoridsSidebars");
            bg.style.display = mode === 0 ? "" : "none";
            world.style.display = mode === 1 ? "" : "none";
            if (mode !== 1) return;
            const v = typeof $gameVariables !== "undefined" && $gameVariables ? $gameVariables.value(22) : 0;
            // OMORI alone at night: the faint black grid, not the pastel dots.
            const key = omorids.spook() ? "black" : v === 2 ? "faraway" : v >= 3 && v <= 5 ? "black" : "dream";
            if (key === shownWorld) return;
            shownWorld = key;
            world.style.background = PATTERNS[key].background;
            world.style.filter = PATTERNS[key].filter;
        };

        // CLOCK & BATTERY option: time + a drawn battery, centred in the left sidebar, in the
        // game's own font. Battery and the 12/24 h choice come from Android (sidebarInfo).
        const clock = document.createElement("div");
        Object.assign(clock.style, {
            position: "fixed", left: "0", top: "3vh", width: "var(--omorids-band, calc((100vw - 133.333vh) / 2))", zIndex: "4",
            pointerEvents: "none", textAlign: "center", color: "rgba(255,255,255,0.85)",
            fontFamily: "OMORI_GAME2, GameFont, sans-serif", textShadow: "0 1px 3px rgba(0,0,0,0.9)",
            lineHeight: "1", display: "none",
        });
        clock.innerHTML =
            '<div data-t style="font-size:5.2vh"></div>' +
            '<div style="margin-top:1.2vh;display:inline-flex;align-items:center;gap:1vh;font-size:3.4vh">' +
            '<span style="position:relative;display:inline-block;width:4.6vh;height:2.3vh;border:0.32vh solid rgba(255,255,255,0.85);border-radius:0.4vh;box-shadow:0 1px 3px rgba(0,0,0,0.8)">' +
            '<span data-f style="position:absolute;left:0.3vh;top:0.3vh;bottom:0.3vh;width:0;border-radius:0.15vh"></span>' +
            '<span style="position:absolute;right:-0.95vh;top:0.45vh;width:0.5vh;height:0.8vh;background:rgba(255,255,255,0.85);border-radius:0 0.2vh 0.2vh 0"></span>' +
            '</span><span data-p></span></div>';
        document.body.appendChild(clock);
        omorids.clockElement = clock;
        const tEl = clock.querySelector("[data-t]"), fEl = clock.querySelector("[data-f]"), pEl = clock.querySelector("[data-p]");
        omorids.updateClock = () => {
            const on = omorids.option("omoridsClock") === 1 && !omorids.isWide() && innerWidth / innerHeight > 1.5; // only when there are sidebars
            clock.style.display = on ? "" : "none";
            if (!on) return;
            let info = {};
            try { info = JSON.parse(omoridsNative.sidebarInfo()); } catch (e) {}
            const d = new Date();
            const m = String(d.getMinutes()).padStart(2, "0");
            tEl.textContent = info.h24 ? d.getHours() + ":" + m : ((d.getHours() + 11) % 12 + 1) + ":" + m;
            const pct = info.pct >= 0 ? Math.min(100, info.pct) : null;
            pEl.textContent = pct === null ? "" : pct + "%";
            fEl.style.width = pct === null ? "0" : "calc((100% - 0.6vh) * " + pct / 100 + ")";
            fEl.style.background = info.charging ? "#7fd67f" : pct !== null && pct <= 15 ? "#ff5a4f" : "rgba(255,255,255,0.85)";
        };
        setInterval(() => { try { omorids.updateSidebars(); omorids.updateClock(); } catch (e) {} }, 1000);

        // Edge fill (player, 2026-12-20, PLAYER'S HOUSE room in black): with WIDESCREEN on, a 4:3
        // room whose left and right edges are one solid colour (most rooms float in black) gets
        // that colour in the sidebars instead of the SIDEBARS style, so it looks wide without
        // showing more of the map. The edges are sampled ~4×/s right after a render; two samples
        // in a row switch it on or off, so a sprite crossing the edge doesn't make it flicker.
        const edge = document.createElement("div");
        Object.assign(edge.style, { position: "fixed", left: "0", top: "0", width: "100vw", height: "100vh", zIndex: "1",
            pointerEvents: "none", opacity: "0", background: "#000",
            transition: "opacity 300ms ease-out, background-color 250ms linear" });
        world.after(edge);
        const probe = document.createElement("canvas");
        probe.width = 2;
        probe.height = 32;
        const probeCtx = probe.getContext("2d", { willReadFrequently: true });
        let edgeFrame = 0, edgeHit = 0, edgeMiss = 0, edgeOn = false, edgeRgb = "";
        const edgeColour = () => {
            const src = Graphics._canvas;
            if (!src || !src.width) return null;
            const W = src.width, H = src.height;
            probeCtx.drawImage(src, 0, 0, 2, H, 0, 0, 1, 32);
            probeCtx.drawImage(src, W - 2, 0, 2, H, 1, 0, 1, 32);
            const d = probeCtx.getImageData(0, 0, 2, 32).data;
            for (let i = 4; i < d.length; i += 4) {
                if (Math.abs(d[i] - d[0]) > 6 || Math.abs(d[i + 1] - d[1]) > 6 || Math.abs(d[i + 2] - d[2]) > 6) return null;
            }
            return "rgb(" + d[0] + "," + d[1] + "," + d[2] + ")";
        };
        const setEdge = (on) => {
            if (on === edgeOn) return;
            edgeOn = on;
            edge.style.opacity = on ? "1" : "0";
        };
        omorids.edgeFill = () => edgeOn;
        const updateEdge = () => {
            if (!omorids.wideWanted() || omorids.isWide()) {
                edgeHit = edgeMiss = 0;
                if (edgeOn) { edge.style.transition = "none"; setEdge(false); void edge.offsetWidth; edge.style.transition = "opacity 300ms ease-out, background-color 250ms linear"; }
                return;
            }
            if (++edgeFrame % 15 !== 0) return;
            let c = null;
            try { c = edgeColour(); } catch (e) {}
            if (c) {
                edgeMiss = 0;
                if (++edgeHit >= 2) {
                    if (c !== edgeRgb) { edgeRgb = c; edge.style.backgroundColor = c; }
                    setEdge(true);
                }
            } else {
                edgeHit = 0;
                if (++edgeMiss >= 2) setEdge(false);
            }
        };

        let frame = 0;
        const renderScene = SceneManager.renderScene;
        SceneManager.renderScene = function () {
            renderScene.apply(this, arguments);
            try { updateEdge(); } catch (e) {}
            if (bg.style.display === "none") return; // BLUR off: no copying
            if (++frame % 4 !== 0) return; // ~15–30 updates/s is plenty for a blur
            const src = Graphics._canvas;
            if (!src || !src.width) return;
            try {
                smallCtx.drawImage(src, 0, 0, small.width, small.height);
                ctx.drawImage(small, 0, 0, bg.width, bg.height);
            } catch (e) {}
        };
    },
});
