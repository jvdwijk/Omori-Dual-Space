// Omori Dual Space patches, part 4 of 22: Widescreen per map, FILL, boxed 4:3 scenes.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

// 1h. Widescreen (OPTIONS → WIDESCREEN: OFF / ON). The game renders 960×540 (exactly 2× on the
//     Thor's 1080p screen) instead of 640×480, but only where it adds something (player,
//     2026-12-05, after a first version that made every map and scene wide):
//     - Wide: battles, the night scene (letterboxed: see mapLetterboxed), booting and the splash logos, the title screen (all seven of its looks have a flat or
//       tiling background; player, 2026-12-05), the save / load screen (its scrolling
//       background tiles too), and open maps (one room, at least 30×17 tiles: the
//       wide view shows only more of the same place), also when the map holds stacked copies of
//       that place, far enough apart (Faraway streets by day, sunset and night).
//     - Keep the size they're opened from: the pause menu and its pages (EQUIP, POCKET, SKILLS,
//       OPTIONS; player, 2026-12-05), the R1 world map and the hangman (L1). Their 640×480
//       content sits in the middle over the blurred game (player, 2026-12-05: switching size
//       stretched the picture on open/close; "nice to see the game behind the hangman").
//     - 4:3 with the SIDEBARS style: every other scene (menus, saves, shops,
//       minigames, game over), maps with several different rooms or smaller than the wide view (houses:
//       the next room showed beside BASIL's).
//     - Full-screen scene pictures (cutscenes, drawings, item views like the floating mirror; art
//       made for 640×480) on a wide map: the map stays wide, the picture gets a frame (night
//       maps: black bars; open maps: the map dimmed around a window frame, 0.5.8). Switching to
//       4:3 for them was a visible jump and impossible while a message is open (player, 2026-12-05).
//     OMORI's maps and scenes are built to show exactly 640×480; anything outside it (other
//     rooms, sprites waiting just off screen) is only safe to show on open maps.
//     A map changes size by being rebuilt (the same as closing the pause menu), without the
//     transfer fade, and never while a message is open.
//     Checked live: maps, the message box and battles lay themselves out by Graphics' size; a few
//     battle windows the game centres for 640 (x 140) are moved to the middle.
omorids.WIDE_W = 960;
omorids.WIDE_H = 540;
omorids.wideWanted = () => omorids.option("omoridsWidescreen") === 1;
/** Devices with one screen (OneScreen.kt): 0 = there is a 2nd screen, 1 = the companion sits beside
 *  the battle picture, 2 = one screen too narrow for that. The app sets it when it comes on screen. */
omorids.oneScreen = 0;
omorids.setOneScreen = (mode) => { omorids.oneScreen = mode; };
try { omorids.oneScreen = omoridsNative.oneScreen(); } catch (e) {} // before the first scene
/** A battle that shares the screen with the companion: 4:3, so there is room beside it. */
omorids.battleBeside = () => omorids.oneScreen === 1 && typeof SceneManager !== "undefined" && SceneManager._scene instanceof Scene_Battle;
omorids.isWide = () => typeof Graphics !== "undefined" && Graphics._width > 640;
/** Offset of the 640×480 game area inside the current resolution. */
omorids.wideOffset = () => ({ x: (Graphics._width - 640) / 2, y: (Graphics._height - 480) / 2 });
/** A picture's size as drawn in 640×480 game space (custom frame or bitmap × scale). */
omorids.pictureDrawnSize = (pic) => {
    const b = ImageManager.loadPicture(pic._name);
    if (!b || !b.isReady()) return [0, 0];
    const f = pic._frameData && pic._frameData.frames && pic._frameData.frames[0];
    return [(f ? f.width : b.width) * Math.abs(pic.scaleX()) / 100, (f ? f.height : b.height) * Math.abs(pic.scaleY()) / 100];
};
omorids.isFullScreenPicture = (pic) => {
    if (!pic || !pic._name) return false;
    const [w, h] = omorids.pictureDrawnSize(pic);
    return w >= 600 && h >= 440;
};
/** Full-screen pictures that only float over the map: the area cards ("VAST FOREST", one sprite
 *  sheet shown when entering an area). Not scene pictures: no frame, no size switch (player,
 *  2026-12-05: the card's fade-out looked odd: 4:3 → wide before 0.5.8, the frame popping off since). */
// Also the tag photos (DW_T_JY behind DW_T_HEROKEL etc., a tag game; player 2026-12-06:
// "remove the frame for the tag pictures").
omorids.CARD_PICTURE = /^(area_logos|DW_T_[A-Z]+)$/i;
/** Corner counters (one area's key count, junk_key_0..): kept in their corner on a wide screen. */
omorids.HUD_PICTURE = /^junk_key_\d+$/i;
/** Fear effects over the map (spider legs, hands reaching in from the edges): not scenes, so no
 *  frame; scaled up evenly to reach the wide screen's edges (player, 2026-12-05: a forest's
 *  "afraid of spiders" stayed in a dimmed 4:3 box, the dark overlay clipped with it). */
omorids.FEAR_PICTURE = /^fear_[a-z]+_effect(_?\d)?$/i;
/** Look-through masks (black with a hole): on a wide map their black fills the sides, no frame. */
omorids.MASK_PICTURE = /^view_(telescope|binoculars)$/i;
/** How a full-screen (position 3) battle animation draws each of its two sheets, for widescreen:
 *  "grid"     one 640×480 picture tiled from cells (OMORI's CALM DOWN faces, VAPORS, SPIDER WEBS):
 *             a frame holds 10+ points of the 4×3 tile grid;
 *  "portrait" drawn on the four face boxes (HEADBUTT's face wipe, HERO's CHARM, FIRE MAGIC):
 *             60%+ of its cells sit in a corner zone;
 *  "near"     the other sheet of a "portrait" animation: follows the boxes off the middle row;
 *  "row"      a friend animation drawn in one row beside a box row (KEL's FLEX, speech bubbles);
 *  null       anything else (big art in the middle, things flying across): stays as drawn.
 *  Worked out once per animation from its cells, cached on it. */
omorids.animSheetKinds = (a) => {
    if (a._omoridsKinds) return a._omoridsKinds;
    const st = {};
    for (const f of a.frames) {
        const fg = {};
        for (const c of f) {
            if (!c || c[0] < 0) continue;
            const k = c[0] < 100 ? 1 : 2;
            const s = st[k] = st[k] || { n: 0, zone: 0, grid: 0 };
            s.n++;
            const ax = Math.abs(c[1]), ay = Math.abs(c[2]);
            if (omorids.inFaceZone(c[1], c[2])) s.zone++;
            const gx = c[1] <= -230 ? 0 : c[1] < -20 ? 1 : c[1] <= 180 ? 2 : 3;
            const gy = c[2] <= -150 ? 0 : c[2] < 120 ? 1 : 2;
            const onX = gx === 0 || gx === 3 ? ax >= 230 : ax >= 40 && ax <= 180;
            const onY = gy === 1 ? ay <= 40 : ay >= 150;
            if (onX && onY) (fg[k] = fg[k] || new Set()).add(gx * 3 + gy);
        }
        for (const k in fg) st[k].grid = Math.max(st[k].grid, fg[k].size);
    }
    const kinds = {};
    for (const k in st) kinds[k] = st[k].grid >= 10 ? "grid" : st[k].zone >= 0.6 * st[k].n ? "portrait" : null;
    // One sheet on the face boxes makes the other sheet follow the boxes too, off the middle row
    // (KEL's RALLY: the blower is on his box, the party hat drops onto it from just above; SPROUT
    // TRAIN's sprouts run along the middle and stay joined).
    // Not a picture tiled from cells ~200 px apart (AUBREY's HEADBUTT art: 6 tiles; moving only
    // the lower ones split her in two, player 2026-12-06): that stays as drawn.
    if (kinds[1] === "portrait" || kinds[2] === "portrait") {
        for (const k in kinds) if (!kinds[k] && !omorids.isTiledSheet(a, +k)) kinds[k] = "near";
    }
    // "row": a friend animation drawn in one row beside a box row (KEL's FLEX: the arm reaches out
    // of his box with "OH YEAH" next to it, y 135; HERO's CALL/LOOK AT HERO speech bubbles,
    // y -96). Off centre as a whole (FLEX) it moves rigidly towards that box, so arm and text stay
    // together; balanced (bubbles on both sides) each cell moves towards its own side.
    else if (!kinds[1] && !kinds[2] && !/^e_/i.test(a.animation1Name + "") && !/^e_/i.test(a.animation2Name + "")) {
        let n = 0, sx = 0, minY = 1e9, maxY = -1e9;
        for (const f of a.frames) for (const c of f) {
            if (!c || c[0] < 0) continue;
            n++; sx += c[1];
            minY = Math.min(minY, c[2]); maxY = Math.max(maxY, c[2]);
        }
        if (n && maxY - minY <= 40 && (minY >= 60 || maxY <= -60)) {
            for (const k in kinds) kinds[k] = "row";
            kinds.dx = Math.abs(sx / n) >= 60 ? Math.sign(sx) : 0;
            kinds.dy = Math.sign(minY);
        }
    }
    return (a._omoridsKinds = kinds);
};
/** A sheet (1 or 2) that builds one picture from tiles: in some frame two of its cells sit in a
 *  row or column 150-260 px apart. */
omorids.isTiledSheet = (a, sheet) => {
    for (const f of a.frames) {
        const cs = f.filter((c) => c && c[0] >= 0 && (sheet === 1 ? c[0] < 100 : c[0] >= 100));
        for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
            const dx = Math.abs(cs[i][1] - cs[j][1]), dy = Math.abs(cs[i][2] - cs[j][2]);
            if ((dy < 4 && dx >= 150 && dx <= 260) || (dx < 4 && dy >= 150 && dy <= 260)) return true;
        }
    }
    return false;
};
/** A cell position (from the 640×480 centre) on one of the four face boxes. */
omorids.inFaceZone = (x, y) => {
    const ax = Math.abs(x), ay = Math.abs(y);
    return ax >= 190 && ax <= 300 && ay >= 100 && ay <= 220;
};
/** A full-screen picture that isn't a layer (lighting, overlays, transitions) or a card is up. */
omorids.scenePictureUp = () => {
    if (typeof $gameScreen === "undefined" || !$gameScreen) return false;
    return $gameScreen._pictures.some((p) => p && p._name && p.opacity() > 0 &&
        !omorids.LAYER_PICTURE.test(p._name) && !omorids.CARD_PICTURE.test(p._name) &&
        !omorids.FEAR_PICTURE.test(p._name) && omorids.isFullScreenPicture(p));
};
/** The current map can be wide: one room, at least the wide view in size. */
omorids.mapCanBeWide = () => {
    const c = omorids.loadMap();
    if (!c) return false;
    // Several rooms stay 4:3 (a neighbour would show), except stacked copies of one wide place:
    // Faraway's streets hold day, sunset and night, too far apart to see each other
    // (omorids.stackedCopies).
    if (c.rooms) return c.copies && c.w >= 30 && c.mainRoomW >= 28;
    if (c.w >= 30 && c.h >= 17) return true;
    // One or two tiles short of the 30-wide view (player, 2026-12-06: map 142, 29×30): the game
    // centres a map narrower than the screen, a 16-32 px black edge each side.
    // Only when the room itself spans 20+ tiles: tiny rooms and corridors in a big dark map
    // stay 4:3. Checked all 517 maps: this makes six more maps wide; three others of that size
    // have 2+ rooms and stay 4:3.
    if (c.w >= 28 && c.h >= 17 && c.mainRoomW >= 20) return true;
    // A smaller room over a moving / looping background (parallax): that background fills the
    // screen past the map's edges, so it can be wide once the map is the 4:3 view's size
    // (player, 2026-12-05: NEIGHBOUR'S ROOM, map 88, 29×28 over the scrolling Space_parallax).
    // Not a still parallax: that's usually the room's own art, which would repeat at the edges.
    const d = $dataMap;
    const moving = !!d && !!d.parallaxName && !!(d.parallaxLoopX || d.parallaxLoopY || d.parallaxSx || d.parallaxSy);
    return moving && c.w >= 20 && c.h >= 15;
};
/** The night scene (player, 2026-12-05: "mostly worked" wide in 0.4.41): the night homes and
 *  FEAR OF HEIGHTS (omorids.mapMood, 3o) are wide despite their many rooms, which stay dark. At
 *  960×540 the camera shows 30 px more above and below the game's 640×480 view, where the
 *  night door scene keeps a sprite out of sight; black bars there keep the original height. */
omorids.mapLetterboxed = () => {
    try { return !!omorids.mapMood(); } catch (e) { return false; }
};
// Night maps stay wide through their picture scenes (player, 2026-12-05: switching to 4:3 on the
// stairs and back after the door scene "feels weird"); the picture gets black bars beside it.
omorids.mapWantsWide = () => omorids.wideWanted() && (omorids.mapLetterboxed() || omorids.mapCanBeWide() || omorids.mapCanFill());
/** Pictures the L2 zoom (and FILL) steps back for: cutscene art and room lighting, drawn for the
 *  1× view. Not the full-screen black / white fades, cards, the HUD or the fear overlay. */
omorids.QUIET_PICTURE = /^(black_screen|white_screen)$/i;
omorids.zoomPictureUp = () => {
    if (typeof $gameScreen === "undefined" || !$gameScreen) return false;
    return $gameScreen._pictures.some((p) => p && p._name && p.opacity() > 0 &&
        !omorids.QUIET_PICTURE.test(p._name) && !omorids.CARD_PICTURE.test(p._name) &&
        !omorids.HUD_PICTURE.test(p._name) && !omorids.FEAR_PICTURE.test(p._name));
};
/** 4:3 ROOMS: FILL. One room at least the 4:3 view's size (20×15 tiles) whose walkable part spans
 *  18+ tiles: shown wide at a 1.5× zoom (omorids-zoom), 640×360 of the room. CATTAIL FIELD
 *  ENTRANCE (map 118, 24×20) was the player's example. Small rooms, maps of several rooms and
 *  rooms with a picture up (lighting, cutscene art) stay in the 4:3 box. */
omorids.mapCanFill = () => {
    if (omorids.option("omoridsRooms") !== 1) return false;
    const c = omorids.loadMap();
    if (!c || c.rooms || c.w < 20 || c.h < 15 || c.mainRoomW < 18) return false;
    return !omorids.zoomPictureUp() && !omorids.atmosphere();
};
/** Overlay scenes that keep the size they're opened from (see 1h): the world map (R1), and the
 *  hangman (L1) unless it is about to run its all-letters "crash" (it then closes the game and
 *  moves a sprite around by Graphics' size: left at 4:3 as before). */
omorids.keepsSize = (scene) => {
    if (typeof Scene_OmoriBlackLetterMap !== "undefined" && scene instanceof Scene_OmoriBlackLetterMap) return true;
    if (scene instanceof Scene_Menu) return true;
    if (typeof Scene_OmoriQuest !== "undefined" && scene instanceof Scene_OmoriQuest) return true;
    if (typeof Scene_OmoriBestiary !== "undefined" && scene instanceof Scene_OmoriBestiary) return true;
    if (typeof Scene_OmoMenuBase !== "undefined" && scene instanceof Scene_OmoMenuBase) return true;
    // Shops: wide over a wide map (player, 2026-12-05); its windows go by Graphics' size.
    if (typeof Scene_OmoriItemShop !== "undefined" && scene instanceof Scene_OmoriItemShop) return true;
    if (typeof Scene_OmoBlackLetterMenu !== "undefined" && scene instanceof Scene_OmoBlackLetterMenu) {
        return !(scene._collectionState === 1 && !scene._inert);
    }
    return false;
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-widescreen",
    patch: () => {
        // Snapshot for the next scene's backdrop, taken now (the old scene, centre-cropped when
        // the size shrinks); nwcompat's own snapForBackground is skipped once after this.
        let skipSnap = false;
        // fromSnap: build the new backdrop from the old one (centred / centre-cropped), not from
        // the scene on screen. Used going back to the pause menu from a scene of another size.
        const setResolution = (w, h, fromSnap) => {
            const dx = (Graphics._width - w) / 2, dy = (Graphics._height - h) / 2;
            if ((Graphics._width > 640) !== (w > 640) && omorids.sideCurtain) {
                try { omorids.sideCurtain(w > 640); } catch (e) {}
            }
            SceneManager._screenWidth = w;
            SceneManager._screenHeight = h;
            SceneManager._boxWidth = w;
            SceneManager._boxHeight = h;
            if (window.Yanfly && Yanfly.Param) {
                Yanfly.Param.ScreenWidth = w;
                Yanfly.Param.ScreenHeight = h;
            }
            Graphics.width = w;
            Graphics.height = h;
            Graphics.boxWidth = w;
            Graphics.boxHeight = h;
            try { omorids.updateSidebars(); omorids.updateClock(); } catch (e) {}
            // nwcompat's menu backdrop (performance.js) is a render texture made once at boot
            // size: made anew at the new size (resizing it in place left it cut off).
            if (SceneManager._renderTexture) {
                const old = SceneManager._renderTexture;
                SceneManager._renderTexture = PIXI.RenderTexture.create({ width: w, height: h });
                SceneManager._backgroundSprite = new PIXI.Sprite(SceneManager._renderTexture);
                const scene = SceneManager._scene;
                if (scene && Graphics._renderer && dx > 0 && !fromSnap) {
                    try {
                        const m = new PIXI.Matrix();
                        m.translate(-dx, -dy);
                        Graphics._renderer.render(scene, { renderTexture: SceneManager._renderTexture, transform: m });
                        skipSnap = true;
                    } catch (e) {}
                } else if (Graphics._renderer) {
                    // Growing (the pause menu over a 4:3 room → the wide SAVE / LOAD screen), or
                    // fromSnap: the backdrop moves along, centred. Made empty, it showed black
                    // behind the menu after going back (player, 2026-12-23).
                    try {
                        const copy = new PIXI.Sprite(old);
                        copy.position.set(-dx, -dy);
                        Graphics._renderer.render(copy, { renderTexture: SceneManager._renderTexture });
                        if (fromSnap) skipSnap = true;
                    } catch (e) {}
                }
            }
        };
        omorids.setResolution = setResolution;

        // Loading lamp (img/system/Loading.png: 640×480 black, the lamp in its bottom-right corner,
        // drawn with "screen" blending so the black drops out). The game centres it, so wide it sat
        // at the 4:3 corner: drawn here at the real bottom-right instead (player, 2026-12-05). Same
        // fade-in as rpg_core's: after 20 frames, over 30.
        const paintUpper = Graphics._paintUpperCanvas;
        Graphics._paintUpperCanvas = function () {
            const img = this._loadingImage;
            if (!img || !img.width || (this._width <= img.width && this._height <= img.height)) return paintUpper.apply(this, arguments);
            this._clearUpperCanvas();
            if (this._loadingCount < 20) return;
            this._upperCanvas.style.mixBlendMode = "screen";
            const ctx = this._upperCanvas.getContext("2d");
            ctx.save();
            ctx.globalAlpha = ((this._loadingCount - 20) / 30).clamp(0, 1);
            ctx.drawImage(img, this._width - img.width, this._height - img.height);
            ctx.restore();
        };

        let snapWrapped = false;
        let menuSize = null;
        const changeScene = SceneManager.changeScene;
        SceneManager.changeScene = function () {
            if (!snapWrapped) {
                // Wrapped late: nwcompat replaces snapForBackground in its own onload patch.
                snapWrapped = true;
                const snap = SceneManager.snapForBackground;
                SceneManager.snapForBackground = function () {
                    if (skipSnap) { skipSnap = false; return; }
                    return snap.apply(this, arguments);
                };
            }
            const next = this.isSceneChanging() && !this.isCurrentSceneBusy() ? this._nextScene : null;
            if (next) {
                skipSnap = false;
                // The size the pause menu opened at over the map. Going back to the menu from a
                // scene of another size (OPTIONS → LOAD, wide over a 4:3 room) returns to it.
                const from = this._scene;
                if (from instanceof Scene_Map && omorids.keepsSize(next)) {
                    menuSize = [Graphics._width, Graphics._height];
                } else if (next instanceof Scene_Map) {
                    menuSize = null;
                } else if (menuSize && omorids.keepsSize(next) && from && !omorids.keepsSize(from) &&
                    (Graphics._width !== menuSize[0] || Graphics._height !== menuSize[1])) {
                    setResolution(menuSize[0], menuSize[1], true);
                }
                // Maps decide once their data is loaded (createDisplayObjects below).
                if (!(next instanceof Scene_Map) && !omorids.keepsSize(next)) {
                    const wide = omorids.wideWanted() && ((next instanceof Scene_Battle && omorids.oneScreen !== 1) || next instanceof Scene_Boot ||
                        // GALV_AnimatedSplashScreens (OMOCAT logo etc.): white fill at Graphics' size,
                        // images centred. Its class isn't global, so matched by name.
                        (next.constructor && next.constructor.name === "Scene_SplashScreens") ||
                        next instanceof Scene_OmoriTitleScreen || next instanceof Scene_OmoriFile ||
                        next instanceof Scene_Gameover);
                    const w = wide ? omorids.WIDE_W : 640, h = wide ? omorids.WIDE_H : 480;
                    if (Graphics._width !== w || Graphics._height !== h) setResolution(w, h);
                }
            }
            changeScene.apply(this, arguments);
            // The splash background is an 816×624 white picture (img/system/splashBg): white fill
            // behind it for the full width.
            const scene = next && this._scene === next ? next : null;
            if (scene && omorids.isWide() && scene.constructor && scene.constructor.name === "Scene_SplashScreens") {
                const fill = new Sprite(new Bitmap(Graphics._width, Graphics._height));
                fill.bitmap.fillAll("#ffffff");
                scene.addChildAt(fill, 0);
            }
        };

        // Boot: Scene_Boot is already running when this patch is applied, so changeScene above never
        // sized it and the dark loading screen (lamp bottom-right) stayed 4:3 (player, 2026-12-05).
        // While it's on screen the size follows the option each frame: the config loads during boot.
        const updateScene = SceneManager.updateScene;
        SceneManager.updateScene = function () {
            if (this._scene instanceof Scene_Boot) {
                const wide = omorids.wideWanted();
                const w = wide ? omorids.WIDE_W : 640, h = wide ? omorids.WIDE_H : 480;
                if (Graphics._width !== w || Graphics._height !== h) setResolution(w, h);
            }
            return updateScene.apply(this, arguments);
        };

        // GAME OVER wide (player, 2026-12-06). Background, GAME OVER text and OMORI place themselves
        // by Graphics' size; the RETRY? question (y 332) and its YES / NO (x boxWidth / 2.6 + i·100,
        // y 380) are 4:3 numbers: moved into the middle of the wide screen.
        const gameoverRetry = Scene_Gameover.prototype.createRetryWindows;
        Scene_Gameover.prototype.createRetryWindows = function () {
            gameoverRetry.apply(this, arguments);
            if (!omorids.isWide()) return;
            const o = omorids.wideOffset();
            if (this._retryQuestion) this._retryQuestion.y += o.y;
            (this._retryWindows || []).forEach((win, i) => {
                win.x = Math.floor(640 / 2.6) + i * 100 + o.x;
                win.y = 380 + o.y;
            });
        };

        // Full-screen (position 3) battle animations are drawn for 640×480 around the centre. Wide
        // (audit of all 45 such skills, 2026-12-06; player first saw AUBREY's HEADBUTT flash a
        // square beside her portrait), per sheet (omorids.animSheetKinds):
        //  - "portrait" cells (HEADBUTT's face wipe, HERO's CHARM/CAPTIVATE/MESMERIZE/SMILE/SNACK
        //    TIME, KEL's RALLY, foes' FIRE MAGIC, SWING MACE...) move out by the wide offset towards
        //    their corner, where the face boxes now are; the whole sheet, so a speech bubble next
        //    to HERO's box ("THINK FAST!") stays next to it;
        //  - "grid" pictures (OMORI's CALM DOWN/FOCUS/PERSIST/OVERCOME faces, FINAL ATTACK, VAPORS,
        //    SPIDER WEBS, BLAST MUSIC) scale up evenly to cover the wide screen, tiles stay joined
        //    (shifting them split the face down the middle);
        //  - the rest stays as drawn.
        // Real skills play these on the target (HEADBUTT: "animation 30: target", the foe's
        // layer), so this goes by the animation's cells, not by the layer.
        const updateCell = Sprite_Animation.prototype.updateCellSprite;
        Sprite_Animation.prototype.updateCellSprite = function (sprite, cell) {
            updateCell.apply(this, arguments);
            if (sprite._omoridsTwin) sprite._omoridsTwin.visible = false;
            const a = this._animation;
            if (!omorids.isWide() || !a || a.position !== 3 || !sprite.visible || !cell || cell[0] < 0) return;
            if (!(SceneManager._scene instanceof Scene_Battle)) return;
            const kinds = omorids.animSheetKinds(a);
            const kind = kinds[cell[0] < 100 ? 1 : 2];
            if (kind === "row") {
                const o = omorids.wideOffset();
                const dx = kinds.dx ? (this._mirror ? -kinds.dx : kinds.dx) : Math.sign(sprite.x) * Math.min(1, Math.abs(sprite.x) / 60);
                sprite.x += dx * o.x;
                sprite.y += kinds.dy * o.y;
            } else if (kind === "grid") {
                const k = Math.max(Graphics.width / 640, Graphics.height / 480);
                sprite.x *= k;
                sprite.y *= k;
                sprite.scale.x *= k;
                sprite.scale.y *= k;
            } else if (kind === "portrait" || kind === "near") {
                // Ease in over the middle 60 px, so nothing jumps where a cell crosses the centre;
                // "near" cells only move once 20-60 px off the middle row.
                const o = omorids.wideOffset();
                const ease = (v, from) => Math.min(1, Math.max(0, (Math.abs(v) - from) / 40));
                const gate = kind === "near" ? ease(sprite.y, 20) : 1;
                sprite.x += Math.sign(sprite.x) * Math.min(1, Math.abs(sprite.x) / 60) * gate * o.x;
                sprite.y += Math.sign(sprite.y) * Math.min(1, Math.abs(sprite.y) / 60) * gate * o.y;
                // A friend's skill plays on the foe, whose layer is under the face boxes: cells
                // meant for a box (HEADBUTT's cover: AUBREY's box goes dark while she's out, then
                // opens again) were hidden by the box. Drawn by a twin above the boxes instead
                // (player, 2026-12-06: "the box cover seems to be missing").
                // (Full-screen animations target a plain Sprite_Base: go by the layer, the battle
                // field in Spriteset_Battle, not by the target.)
                if (kind === "portrait" && omorids.inBattleField(this)) omorids.cellOnTop(sprite);
            }
        };

        omorids.inBattleField = (node) => {
            for (let p = node.parent; p; p = p.parent) if (p instanceof Spriteset_Battle) return true;
            return false;
        };
        // Twins of animation cells drawn above the face boxes (see updateCellSprite above).
        omorids.cellOnTop = (sprite) => {
            const scene = SceneManager._scene;
            if (!sprite.parent || !sprite._frame) return;
            if (!scene._omoridsAnimTop || scene._omoridsAnimTop.parent !== scene) {
                scene._omoridsAnimTop = new Sprite();
                scene.addChild(scene._omoridsAnimTop);
            }
            let t = sprite._omoridsTwin;
            if (!t) {
                t = sprite._omoridsTwin = new Sprite();
                t.anchor.set(0.5, 0.5);
            }
            if (t.parent !== scene._omoridsAnimTop) scene._omoridsAnimTop.addChild(t);
            t.bitmap = sprite.bitmap;
            const f = sprite._frame;
            t.setFrame(f.x, f.y, f.width, f.height);
            const g = sprite.parent.toGlobal(new PIXI.Point(sprite.x, sprite.y));
            t.position.set(g.x, g.y);
            t.scale.set(sprite.scale.x, sprite.scale.y);
            t.rotation = sprite.rotation;
            t.opacity = sprite.opacity;
            t.blendMode = sprite.blendMode;
            if (sprite._blendColor) t.setBlendColor(sprite._blendColor);
            if (sprite._colorTone) t.setColorTone(sprite._colorTone);
            t.visible = true;
            sprite.visible = false;
        };
        const animRemove = Sprite_Animation.prototype.remove;
        Sprite_Animation.prototype.remove = function () {
            (this._cellSprites || []).forEach((s) => {
                if (s._omoridsTwin && s._omoridsTwin.parent) s._omoridsTwin.parent.removeChild(s._omoridsTwin);
            });
            return animRemove.apply(this, arguments);
        };

        // Maps: the size is chosen once the map is set up, before its sprites and windows exist.
        const createDisplayObjects = Scene_Map.prototype.createDisplayObjects;
        Scene_Map.prototype.createDisplayObjects = function () {
            let wide = false;
            try { wide = omorids.mapWantsWide(); } catch (e) {}
            // Wide only for FILL: the zoom shows it at 1.5× (omorids-zoom).
            omorids.fillMap = false;
            try { omorids.fillMap = wide && !omorids.mapLetterboxed() && !omorids.mapCanBeWide(); } catch (e) {}
            const w = wide ? omorids.WIDE_W : 640, h = wide ? omorids.WIDE_H : 480;
            const oldW = Graphics._width, oldH = Graphics._height;
            if (oldW !== w || oldH !== h) {
                setResolution(w, h);
                // Nothing is drawn until this map starts, and the WebView keeps showing the last
                // frame (the wide save menu) squeezed into the new size: ~5 frames of a stretched
                // save screen when closing it into a 4:3 room (recorded on the Thor, 2026-12-20).
                // One black frame at the new size instead; the map fades in from black anyway.
                try { Graphics._renderer.render(omorids.blankStage || (omorids.blankStage = new PIXI.Container())); } catch (e) {}
            }
            // The camera was placed for omorids.cameraSize: by a transfer (performTransfer runs before
            // this, at the old scene's size) or by the map last built. Move it by half the difference
            // so the same spot stays in the middle. Only that size counts, not the scene before:
            // coming back from a 4:3 overlay to a wide map the camera hasn't moved, and shifting
            // it anyway walked the party off centre each time (player, 2026-12-05, R1 map).
            // With the camera on the player (Galv's camNorm, no scroll running) it is simply centred
            // on the player again: a camera held at the map's edge at the old size isn't centred, and
            // shifting it put the party 5 tiles off to the side (FOREST ALCOVES after a wide map,
            // player 2026-12-05). Event cameras (camera target, map scroll) still get the shift.
            const cam = omorids.cameraSize || [oldW, oldH];
            if (cam[0] !== w || cam[1] !== h) {
                try {
                    if ($gameMap.camNorm !== false && !$gameMap.isScrolling() && !$gameMap._scrollTarget) {
                        $gamePlayer.center($gamePlayer._realX, $gamePlayer._realY);
                    } else {
                        $gameMap.setDisplayPos($gameMap.displayX() - (w - cam[0]) / 2 / $gameMap.tileWidth(),
                            $gameMap.displayY() - (h - cam[1]) / 2 / $gameMap.tileHeight());
                    }
                } catch (e) {}
            }
            omorids.cameraSize = [w, h];
            this._omoridsWideSince = 0;
            return createDisplayObjects.apply(this, arguments);
        };
        const performTransfer = Game_Player.prototype.performTransfer;
        Game_Player.prototype.performTransfer = function () {
            const moving = this.isTransferring();
            performTransfer.apply(this, arguments);
            if (moving) omorids.cameraSize = [Graphics._width, Graphics._height];
        };

        // Overlay scenes kept wide (keepsSize): built as at 640×480 (their windows place themselves
        // by Graphics' size; only the backing fields change, so nothing is resized), then moved to
        // the middle, the blurred game behind them.
        const as640 = (fn) => {
            const w = Graphics._width, h = Graphics._height, bw = Graphics._boxWidth, bh = Graphics._boxHeight;
            Graphics._width = 640; Graphics._height = 480;
            Graphics._boxWidth = 640; Graphics._boxHeight = 480;
            try { return fn(); } finally {
                Graphics._width = w; Graphics._height = h;
                Graphics._boxWidth = bw; Graphics._boxHeight = bh;
            }
        };
        // Pause menu and its pages, kept wide: everything but the blurred backdrop goes into a box
        // at the 640×480 area's offset, and the scene sees a 640×480 screen whenever it runs
        // (create, start, update, stop, terminate): its windows slide in and out by Graphics' size,
        // and the pages take the command / party windows over from the menu.
        const boxScene = (C) => {
            if (!C) return;
            const P = C.prototype;
            const create = P.create;
            P.create = function () {
                if (!omorids.isWide()) return create.apply(this, arguments);
                this._omoridsBoxed = true;
                as640(() => create.apply(this, arguments));
                const o = omorids.wideOffset();
                const box = new Sprite();
                box.x = o.x; box.y = o.y;
                const addRoot = Stage.prototype.addChild, removeRoot = Stage.prototype.removeChild;
                // The window layer clips its windows to its own rect in screen space, so it isn't
                // boxed but moved (OPTIONS was cut off at x 640 inside the box).
                let at = -1;
                for (const c of this.children.slice()) {
                    if (c === this._backgroundSprite || c instanceof ScreenSprite) continue;
                    if (c instanceof WindowLayer) { c.move(c.x + o.x, c.y + o.y, c._width || 640, c._height || 480); continue; }
                    if (at < 0) at = this.children.indexOf(c);
                    box.addChild(c);
                }
                Stage.prototype.addChildAt.call(this, box, at < 0 ? this.children.length : Math.min(at, this.children.length));
                // Clipped to 640×480: the game keeps a few bits just off screen (a cursor mark at
                // the bottom left showed). A mask stays hidden while it is set (never unset here).
                const clip = new PIXI.Graphics();
                clip.beginFill(0xffffff);
                clip.drawRect(o.x, o.y, 640, 480);
                clip.endFill();
                addRoot.call(this, clip);
                box.mask = clip;
                this._omoridsBox = box;
                // A few game windows ask their parent (= the scene, before boxing) for things:
                // POCKET's USE / TOSS box calls this.parent.canUse (crash on any item in a wide
                // menu, player, 2026-12-05: FOE FACTS!), the photo album this.parent.hasComment /
                // _legendWindow. Scan of every this.parent.X in Window_/Sprite_ code: only these.
                for (const n of ["canUse", "hasComment", "_legendWindow"]) {
                    if (n in box) continue;
                    Object.defineProperty(box, n, {
                        configurable: true,
                        get: () => (typeof this[n] === "function" ? this[n].bind(this) : this[n]),
                    });
                }
                // Later additions (a page's windows, the transferred party window) go in the box too.
                this.addChild = (c) => (c === this._backgroundSprite || c instanceof ScreenSprite ? addRoot.call(this, c) : box.addChild(c));
                this.addChildAt = (c, i) => (c === this._backgroundSprite || c instanceof ScreenSprite
                    ? Stage.prototype.addChildAt.call(this, c, i) : box.addChildAt(c, Math.max(0, Math.min(i, box.children.length))));
                this.removeChild = (c) => (c && c.parent === box ? box.removeChild(c) : removeRoot.call(this, c));
            };
            for (const k of ["start", "update", "stop", "terminate"]) {
                const fn = P[k];
                if (!fn) continue;
                P[k] = function () {
                    return this._omoridsBoxed ? as640(() => fn.apply(this, arguments)) : fn.apply(this, arguments);
                };
            }
        };
        boxScene(Scene_Menu);
        // MARI's advice (quest log): boxed like the pause menu (player, 2026-12-05).
        if (typeof Scene_OmoriQuest === "function") boxScene(Scene_OmoriQuest);
        for (const n of ["Scene_OmoMenuItem", "Scene_OmoMenuSkill", "Scene_OmoMenuEquip", "Scene_OmoMenuOptions"]) {
            if (typeof window[n] === "function") boxScene(window[n]);
        }
        // FOE FACTS! (from POCKET or the 2nd screen) boxed too: at 4:3 it left POCKET 4:3 after it
        // and the map stretched back on closing (2026-12-05). It has no background of its own (its
        // windows cover 640×480), so the screen it came from shows around it, blurred like the R1 map.
        if (typeof Scene_OmoriBestiary === "function") {
            boxScene(Scene_OmoriBestiary);
            const beCreate = Scene_OmoriBestiary.prototype.create;
            Scene_OmoriBestiary.prototype.create = function () {
                beCreate.apply(this, arguments);
                if (!this._omoridsBoxed) return;
                // No clip: the foe page clips its picture with its own rectangle mask, and nested in
                // the box's mask that clip stayed on, so the name and list windows drawn after it
                // were cut away (only the left page showed). The windows fill 640×480 exactly.
                const clip = this._omoridsBox.mask;
                this._omoridsBox.mask = null;
                if (clip) { clip.renderable = false; clip.visible = false; }
                if (!SceneManager._backgroundSprite) return;
                const blur = new PIXI.filters.BlurFilter();
                blur.blur = 1;
                blur.padding = 0;
                this._omoridsBackdrop = SceneManager._backgroundSprite;
                this._omoridsBackdrop.filters = [blur];
                Stage.prototype.addChildAt.call(this, this._omoridsBackdrop, 0);
            };
        }
        if (typeof Scene_OmoBlackLetterMenu !== "undefined") {
            const hmCreate = Scene_OmoBlackLetterMenu.prototype.create;
            Scene_OmoBlackLetterMenu.prototype.create = function () {
                if (!omorids.isWide()) return hmCreate.apply(this, arguments);
                as640(() => hmCreate.apply(this, arguments));
                const o = omorids.wideOffset();
                if (this._windowContainer) { this._windowContainer.x = o.x; this._windowContainer.y = o.y; }
            };
        }
        if (typeof Scene_OmoriBlackLetterMap !== "undefined") {
            const wmCreate = Scene_OmoriBlackLetterMap.prototype.create;
            Scene_OmoriBlackLetterMap.prototype.create = function () {
                if (!omorids.isWide()) return wmCreate.apply(this, arguments);
                as640(() => wmCreate.apply(this, arguments));
                const o = omorids.wideOffset();
                if (SceneManager._backgroundSprite) {
                    const blur = new PIXI.filters.BlurFilter();
                    blur.blur = 1;
                    blur.padding = 0;
                    this._omoridsBackdrop = SceneManager._backgroundSprite;
                    this._omoridsBackdrop.filters = [blur];
                    this.addChildAt(this._omoridsBackdrop, 0);
                }
                if (this._mapSprite) { this._mapSprite.x = o.x; this._mapSprite.y = o.y; }
                // A frame like the hangman's windows (the game's window skin, background off) around
                // the painting, so it doesn't float on the blurred game (player, 2026-12-05).
                const frame = new Window_Base(o.x, o.y, 640, 480);
                frame.backOpacity = 0;
                this.addChild(frame);
            };
        }
        // The key that opens them closes them too (player, 2026-12-05): R1 ('pagedown') the world
        // map, L1 ('pageup') the hangman. Same conditions as their own cancel; on the hangman L1
        // used to page its letter list up (R1 still pages down).
        if (typeof Scene_OmoriBlackLetterMap !== "undefined") {
            const wmUpdate = Scene_OmoriBlackLetterMap.prototype.update;
            Scene_OmoriBlackLetterMap.prototype.update = function () {
                if (Input.isTriggered("pagedown") && !this.isBusy()) {
                    this.popScene();
                    Input.clear();
                    return Scene_Base.prototype.update.call(this);
                }
                return wmUpdate.apply(this, arguments);
            };
        }
        if (typeof Scene_OmoBlackLetterMenu !== "undefined") {
            const hmUpdate = Scene_OmoBlackLetterMenu.prototype.update;
            Scene_OmoBlackLetterMenu.prototype.update = function () {
                const failing = !this._inert && this._collectionState === 1;
                if (!this._crashing && !failing && Input.isTriggered("pageup") && !this.isBusy()) {
                    SceneManager.pop();
                    Input.clear();
                    TouchInput.clear();
                }
                return hmUpdate.apply(this, arguments);
            };
        }
        if (typeof Sprite_OmoBlackLetterMap !== "undefined") {
            // The overlays and the counter are made later (image load listeners), by Graphics' size.
            const overlays = Sprite_OmoBlackLetterMap.prototype.createOverlaySprites;
            Sprite_OmoBlackLetterMap.prototype.createOverlaySprites = function () {
                return omorids.isWide() ? as640(() => overlays.apply(this, arguments)) : overlays.apply(this, arguments);
            };
            const counter = Sprite_OmoBlackLetterMap.prototype.createTextCounterSprite;
            Sprite_OmoBlackLetterMap.prototype.createTextCounterSprite = function () {
                return omorids.isWide() ? as640(() => counter.apply(this, arguments)) : counter.apply(this, arguments);
            };
        }

        // On a map, follow changes (a scene picture comes up or goes, the option changed): rebuild
        // the map at the other size. To 4:3 at once; back to wide after 1 s of wanting it.
        const mapUpdate = Scene_Map.prototype.update;
        Scene_Map.prototype.update = function () {
            mapUpdate.apply(this, arguments);
            if (Graphics.frameCount % 10 !== 0 || !this.isActive() || this.isBusy()) return;
            if (SceneManager.isSceneChanging() || $gamePlayer.isTransferring() || $gameMessage.isBusy()) return;
            let want = false;
            try { want = omorids.mapWantsWide(); } catch (e) { return; }
            if (want === omorids.isWide()) { this._omoridsWideSince = 0; return; }
            if (want) {
                if (!this._omoridsWideSince) { this._omoridsWideSince = Graphics.frameCount; return; }
                if (Graphics.frameCount - this._omoridsWideSince < 60) return;
            }
            omorids.rebuildingMap = true;
            SceneManager.goto(Scene_Map);
        };
        // That rebuild skips the map's transfer fade (Scene_Map.stop fades out when the next
        // scene is a map).
        const mapStop = Scene_Map.prototype.stop;
        Scene_Map.prototype.stop = function () {
            if (omorids.rebuildingMap) {
                omorids.rebuildingMap = false;
                return Scene_Base.prototype.stop.call(this);
            }
            return mapStop.apply(this, arguments);
        };

        // Letterbox for the night scene (see mapLetterboxed): black bars over the 30 px above and
        // below the 640×480 view, over the map and its characters, under windows.
        const spritesetUpdate = Spriteset_Map.prototype.update;
        Spriteset_Map.prototype.update = function () {
            spritesetUpdate.apply(this, arguments);
            omorids.updatePictureFrame(this);
            const on = omorids.isWide() && omorids.mapLetterboxed();
            if (!on && !this._omoridsLetterbox) return;
            if (!this._omoridsLetterbox) {
                const at = this._baseSprite ? this.children.indexOf(this._baseSprite) + 1 : 0;
                this._omoridsLetterbox = new PIXI.Graphics();
                this._omoridsLetterbox._sides = null;
                this.addChildAt(this._omoridsLetterbox, Math.max(0, at));
            }
            const g = this._omoridsLetterbox;
            g.visible = on;
            if (!on) return;
            // While a full-screen scene picture is up, bars at the sides too, and the whole frame goes
            // over the pictures: outside 640×480 is black, as in 4:3 (the night door scene's picture
            // reaches below the bottom edge; player, 2026-12-05). Otherwise only top and bottom, under
            // the pictures (lighting layers stretch over the full width).
            let sides = g._sides;
            if (sides === null || Graphics.frameCount % 5 === 0) sides = omorids.scenePictureUp() || omorids.sceneVideoUp(this);
            if (sides === g._sides) return;
            g._sides = sides;
            this.removeChild(g);
            const anchor = sides ? this._pictureContainer : this._baseSprite;
            const at = anchor ? this.children.indexOf(anchor) + 1 : (sides ? this.children.length : 0);
            this.addChildAt(g, Math.max(0, Math.min(at, this.children.length)));
            const W = Graphics._width, H = Graphics._height, padY = (H - 480) / 2, padX = (W - 640) / 2;
            g.clear();
            g.beginFill(0x000000);
            g.drawRect(0, 0, W, padY);
            g.drawRect(0, H - padY, W, padY);
            if (sides) {
                g.drawRect(0, padY, padX, 480);
                g.drawRect(W - padX, padY, padX, 480);
            }
            g.endFill();
        };

        // Scene picture on a wide open map (night maps have their black frame above): the map
        // around the 640×480 picture dimmed to 40% brightness, and a frame in the game's window skin
        // (background off) round the picture, like the R1 map (player's pick, 2026-12-05, the
        // floating mirror in FOREST PLAYGROUND). Over the pictures, under the screen fades.
        // Cutscene videos (ysp.VideoPlayer: a sprite at 0,0 in the spriteset's _videosContainer, at
        // the video's own 640×480 size) sat in the left 640 px of a wide map: moved to the middle
        // and framed like a scene picture.
        omorids.sceneVideoUp = (ss) => {
            const vc = ss && ss._videosContainer;
            return !!vc && vc.children.some((v) => v.visible && v.width >= 600 && v.height >= 400);
        };
        omorids.updatePictureFrame = (ss) => {
            if (ss._videosContainer) {
                const o = omorids.isWide() ? omorids.wideOffset() : { x: 0, y: 0 };
                ss._videosContainer.x = o.x;
                ss._videosContainer.y = o.y;
            }
            if (ss._omoridsPicUp === undefined || Graphics.frameCount % 5 === 0) ss._omoridsPicUp = omorids.scenePictureUp() || omorids.sceneVideoUp(ss);
            const on = omorids.isWide() && !omorids.mapLetterboxed() && ss._omoridsPicUp;
            let c = ss._omoridsPicFrame;
            // Pictures clipped to the frame meanwhile: a sprite sheet picture (more frames to its
            // right) or any other art past 640×480 doesn't show beside it.
            const pics = ss._pictureContainer;
            if (!on) {
                if (c) c.visible = false;
                if (pics && pics.mask && pics.mask === ss._omoridsPicMask) pics.mask = null;
                // PIXI makes a mask renderable again when it's unset: a white 640×480 box over the
                // map after the floating mirror (player, 2026-12-05, 0.5.8). Kept hidden.
                if (ss._omoridsPicMask) ss._omoridsPicMask.renderable = false;
                return;
            }
            if (pics && !ss._omoridsPicMask) {
                const o = omorids.wideOffset();
                const m = new PIXI.Graphics();
                m.beginFill(0xffffff);
                m.drawRect(o.x, o.y, 640, 480);
                m.endFill();
                m.renderable = false;
                ss._omoridsPicMask = m;
                ss.addChild(m);
            }
            if (pics && !pics.mask) pics.mask = ss._omoridsPicMask;
            if (!c) {
                const W = Graphics._width, H = Graphics._height, o = omorids.wideOffset();
                c = new PIXI.Container();
                const dim = new PIXI.Graphics();
                dim.beginFill(0x000000, 1);
                dim.drawRect(0, 0, W, o.y);
                dim.drawRect(0, o.y + 480, W, H - o.y - 480);
                dim.drawRect(0, o.y, o.x, 480);
                dim.drawRect(o.x + 640, o.y, W - o.x - 640, 480);
                dim.endFill();
                c.addChild(dim);
                const frame = new Window_Base(o.x, o.y, 640, 480);
                frame.backOpacity = 0;
                c.addChild(frame);
                c._omoridsDim = dim;
                c._omoridsFrame = frame;
                ss._omoridsPicFrame = c;
            }
            // Telescope / binoculars: a black mask with a round hole. Its black is extended over the
            // whole screen instead of a frame round a dimmed map (player, 2026-12-06).
            let maskOp = 0;
            for (const p of $gameScreen._pictures) {
                if (p && p._name && omorids.MASK_PICTURE.test(p._name)) maskOp = Math.max(maskOp, p.opacity() / 255);
            }
            c._omoridsDim.alpha = Math.max(0.6, maskOp);
            c._omoridsFrame.visible = maskOp === 0;
            const at = ss._pictureContainer ? ss.children.indexOf(ss._pictureContainer) + 1 : ss.children.length;
            if (ss.children.indexOf(c) !== at) {
                if (c.parent) c.parent.removeChild(c);
                const i = ss._pictureContainer ? ss.children.indexOf(ss._pictureContainer) + 1 : ss.children.length;
                ss.addChildAt(c, Math.max(0, Math.min(i, ss.children.length)));
            }
            c.visible = true;
        };

        // Pictures on a wide map / battle: the game's 640×480 coordinates, shifted to the centre;
        // full-screen layers (lighting, overlays, transitions) stretched over the whole screen.
        const updatePosition = Sprite_Picture.prototype.updatePosition;
        Sprite_Picture.prototype.updatePosition = function () {
            updatePosition.apply(this, arguments);
            const pic = this.picture();
            // Pictures pinned to the map (pinPictureToMap, e.g. the night house's
            // dark_road_path_gradient) are drawn at map coordinates (Omori BASE: x − displayX · 48):
            // already right at any size.
            if (!pic || !omorids.isWide() || pic._pinnedToMap) { this._omoridsStretch = false; return; }
            this._omoridsStretch = omorids.LAYER_PICTURE.test(pic._name) && omorids.isFullScreenPicture(pic);
            if (this._omoridsStretch) {
                this.x = pic.x() * Graphics._width / 640;
                this.y = pic.y() * Graphics._height / 480;
            } else if (omorids.HUD_PICTURE.test(pic._name)) {
                // Counters in a corner of the screen keep that corner (player, 2026-12-06: a
                // key counter sat 160 px in from the right edge).
                const off = omorids.wideOffset();
                this.x += pic.x() >= 320 ? off.x * 2 : 0;
                this.y += pic.y() >= 240 ? off.y * 2 : 0;
            } else {
                const off = omorids.wideOffset();
                this.x += off.x;
                this.y += off.y;
            }
        };
        const updateScale = Sprite_Picture.prototype.updateScale;
        Sprite_Picture.prototype.updateScale = function () {
            updateScale.apply(this, arguments);
            const pic = this.picture();
            if (pic && omorids.isWide() && !this._omoridsStretch && omorids.FEAR_PICTURE.test(pic._name || "")) {
                // Even scale round the picture's own centre (origin 1; the spider legs: 666×666 at
                // 320,210), so it keeps its shape and still reaches past the sides.
                const k = Math.max(Graphics._width / 640, Graphics._height / 480);
                this.scale.x *= k;
                this.scale.y *= k;
                if (pic.origin() === 0) {
                    const [w, h] = omorids.pictureDrawnSize(pic);
                    this.x -= w * (k - 1) / 2;
                    this.y -= h * (k - 1) / 2;
                }
                return;
            }
            if (!this._omoridsStretch || !omorids.isWide()) return;
            this.scale.x *= Graphics._width / 640;
            this.scale.y *= Graphics._height / 480;
        };

        // Title: the logo (x 167) moves to the middle, the A/B hints to the right corner (their
        // bitmap is boxWidth / 2.8 wide, text drawn from its left). OPTIONS, DEEDS and the quit
        // prompt stay 640 wide in the middle: the option windows are Graphics.width - 20 wide,
        // so on a wide title they report 620 instead, and their container moves along.
        const titleWide = () => SceneManager._scene instanceof Scene_OmoriTitleScreen && omorids.isWide();
        for (const name of ["Window_OmoMenuOptionsCategory", "Window_OmoMenuOptionsGeneral", "Window_OmoMenuOptionsAudio",
            "Window_OmoMenuOptionsControls", "Window_OmoMenuOptionsSystem", "Window_OmoMenuOptionsHelp"]) {
            const P = window[name] && window[name].prototype;
            if (!P || !P.hasOwnProperty("windowWidth")) continue;
            const windowWidth = P.windowWidth;
            P.windowWidth = function () {
                return titleWide() ? 620 : windowWidth.apply(this, arguments);
            };
        }
        const titleCreate = Scene_OmoriTitleScreen.prototype.create;
        Scene_OmoriTitleScreen.prototype.create = function () {
            titleCreate.apply(this, arguments);
            const dx = (Graphics._width - 640) / 2;
            if (dx <= 0) return;
            if (this._titleTextContainerSprite) this._titleTextContainerSprite.x += dx;
            if (this._commandHints) this._commandHints.x = Graphics._width - Math.ceil(640 / 2.8);
            if (this._optionsWindowsContainer) this._optionsWindowsContainer.x += dx;
            if (this._achPanel) this._achPanel.x = dx;
        };

        // Save / load: the command box (x 42) and the file list move to the middle; the list
        // shows more files on the taller screen (it scrolls by Graphics' height). The prompt and
        // "saving..." boxes centre themselves.
        const fileCreate = Scene_OmoriFile.prototype.create;
        Scene_OmoriFile.prototype.create = function () {
            fileCreate.apply(this, arguments);
            const dx = (Graphics._width - 640) / 2;
            if (dx <= 0) return;
            if (this._commandWindow) this._commandWindow.x += dx;
            for (const w of this._fileWindows || []) w.x += dx;
        };

        // Battle: the game centres these for 640 (x 140, 360 wide); move them to the middle.
        const battleCreate = Scene_Battle.prototype.create;
        Scene_Battle.prototype.create = function () {
            battleCreate.apply(this, arguments);
            const dx = (Graphics._width - 640) / 2;
            if (dx <= 0) return;
            for (const k of ["_logWindow", "_partyCommandWindow", "_actorCommandWindow", "_helpWindow", "_skillWindow", "_itemWindow", "_snatchWindow", "_stressBar"]) {
                const o = this[k];
                if (o && o.x === 140) o.x += dx;
            }
            if (this._lowHpOverlay) {
                this._lowHpOverlay.scale.x = Graphics._width / 640;
                this._lowHpOverlay.scale.y = Graphics._height / 480;
            }
        };
    },
});
