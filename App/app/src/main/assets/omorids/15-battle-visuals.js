// Omori Dual Space patches, part 15 of 20: Battle pictures, encounters, animations and hits.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

// ── 3k. Big battle animations on the 2nd screen ──────────────────────────────
// RELEASE ENERGY (common event 912) and similar moments are a full-screen picture with custom
// frames (Custom Picture Controls.js: setupPictureCustomFrames + setPictureAnimation, stepped
// in Game_Picture.update; opacity faded by Move Picture). We mirror what the game shows: while
// a battle has a picture whose current frame is screen-sized (≥ 600×440 of the 640×480 game),
// its name, frame rect and opacity go to the app each game frame they change (so it stays in
// step at any speed); the app draws the same crop from the player's own img/pictures.
omorids.MIRROR_PICTURES = false;
omorids.battlePicture = () => {
    if (!$gameParty.inBattle()) return null;
    const max = $gameScreen.maxPictures();
    for (let id = max; id >= 1; id--) { // topmost first
        const p = $gameScreen.picture(id);
        if (!p || !p._frameData || !p.name()) continue;
        const f = p.customFrame();
        if (!f || f.width < 600 || f.height < 440) continue;
        return { id: id, name: p.name(), x: f.x, y: f.y, w: f.width, h: f.height, opacity: Math.round(p.opacity()) };
    }
    return null;
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-battle-picture",
    patch: () => {
        if (!window.omoridsNative || !omoridsNative.battlePicture) return;
        // Off since 0.3.17: the player wants RELEASE ENERGY's opening picture on the top screen
        // only, and its hits (a battle animation, 3m below) on the 2nd screen instead.
        if (!omorids.MIRROR_PICTURES) return;
        let last = "";
        const send = (json) => {
            if (json === last) return;
            last = json;
            omoridsNative.battlePicture(json);
        };
        const update = Scene_Battle.prototype.update;
        Scene_Battle.prototype.update = function () {
            update.apply(this, arguments);
            try {
                const p = omorids.battlePicture();
                send(p ? JSON.stringify(p) : "");
            } catch (e) {}
        };
        // Leaving the battle (won, fled, game over): clear it.
        const terminate = Scene_Battle.prototype.terminate;
        Scene_Battle.prototype.terminate = function () {
            send("");
            return terminate.apply(this, arguments);
        };
    },
});

// ── 3n. Battle encounter transition on the 2nd screen ────────────────────────
// Every "★ Encounter (…)" common event (85–97) plays the same way on the map: a transition
// picture (68 / 69 / 80; bt_general = a dithered black curtain, bt_faraway, bt_blackspace,
// battle_transition_curtain, humphrey_border, …) is shown and moved over the screen in 10–30
// frames, the screen tone goes to black (Tint Screen -255), then Battle Processing. We mirror
// it (player's ask, 2026-12-03): while such a picture is on screen during Scene_Map, its name,
// position, scale and opacity, plus how dark the screen tone is, go to the app every frame they
// change; "" once it's gone. The app keeps its screen black until the battle screen arrives.
omorids.ENCOUNTER_PICTURE = /^(bt_|battle_transition|humphrey_border)/i;
// Fear effects ride along (player, 2026-12-04: "show the hands creeping up on the 2nd screen
// too"): FEAR OF HEIGHTS (map 322 ev16) fades in fear_hands_effect_2 over ~16 s while it
// shrinks 150% → 65% as you walk down the stairs; the VERTIGO / CRIPPLE / SUFFOCATE animations
// (CE955–957) and Drag Down use fear_hands_effect, fear_spiders_effect, fear_hair,
// fear_drowning_*. Their dark_overlay goes along while a fear picture is up. No black hold
// afterwards (fear: true); the map stays underneath. The hands the player meant (2026-12-05)
// are FEAR_HANDS_2 (ev13, frame-animated, moves closer as you near the bottom); FEAR_HANDS
// (ev21) is the small variant. Both match FEAR_PICTURE too.
omorids.FEAR_PICTURE = /^fear_/i;
omorids.encounterState = () => {
    const pics = [];
    const fearUp = $gameScreen._pictures.some((p) => p && p.name() && omorids.FEAR_PICTURE.test(p.name()));
    let encounter = false;
    for (let id = 1; id <= $gameScreen.maxPictures(); id++) {
        const p = $gameScreen.picture(id);
        if (!p || !p.name()) continue;
        const enc = omorids.ENCOUNTER_PICTURE.test(p.name());
        if (!enc && !(fearUp && (omorids.FEAR_PICTURE.test(p.name()) || /^dark_overlay/i.test(p.name())))) continue;
        if (enc) encounter = true;
        const pic = {
            name: p.name(), x: Math.round(p.x()), y: Math.round(p.y()), origin: p.origin(),
            sx: p.scaleX(), sy: p.scaleY(), opacity: Math.round(p.opacity()),
        };
        // Frame-animated pictures (FEAR_HANDS_2 on the FEAR OF HEIGHTS stairs, map 322 ev13:
        // 3 frames of 150x550 cycling every 4 frames = the hands wrinkling): the current frame.
        if (p._frameData && p._frameData.frames && p._frameData.frames.length) {
            const f = p.customFrame();
            if (f) pic.frame = [f.x, f.y, f.width, f.height];
        }
        // The game runs its fear pictures through a displacement filter (createFilter
        // hand/hair displacement 50xx, target = that picture); the app wobbles them instead.
        if (omorids.FEAR_PICTURE.test(p.name())) pic.wobble = true;
        pics.push(pic);
    }
    if (!pics.length) return null;
    const t = $gameScreen.tone() || [0, 0, 0, 0];
    const dark = Math.max(0, Math.min(1, -Math.max(t[0], t[1], t[2]) / 255));
    return { pics: pics, dark: Math.round(dark * 100) / 100, fear: !encounter };
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-encounter",
    patch: () => {
        if (!window.omoridsNative || !omoridsNative.encounter) return;
        let last = "";
        const send = (json) => {
            if (json === last) return;
            last = json;
            omoridsNative.encounter(json);
        };
        const update = Scene_Map.prototype.update;
        Scene_Map.prototype.update = function () {
            update.apply(this, arguments);
            try {
                const s = omorids.encounterState();
                send(s ? JSON.stringify(s) : "");
            } catch (e) {}
        };
        const terminate = Scene_Map.prototype.terminate;
        Scene_Map.prototype.terminate = function () {
            send("");
            return terminate.apply(this, arguments);
        };
    },
});

// ── 3m. RELEASE ENERGY's hits on the 2nd screen ──────────────────────────────
// After the opening picture, RELEASE ENERGY (CE937 → Force Action skill 53/54/55) plays battle
// animation 15 "ACS RELEASE ENERGY": a full-screen (position 3) RPG Maker animation, 102 frames,
// sheets a_last_resort_alt / o_release_energy_alt, a pink screen flash + sound per friend's hit.
// When a battle animation whose name matches MIRROR_ANIMATIONS starts (Sprite_Animation.setup;
// a full-screen one only once, like the game), its data goes to the app once and the 2nd screen
// plays it with its own clock at the same rate and game speed (player's ask, 2026-12-02).
omorids.MIRROR_ANIMATIONS = /RELEASE ENERGY/i;
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-battle-animations",
    patch: () => {
        if (!window.omoridsNative || !omoridsNative.battleAnimation) return;
        const setup = Sprite_Animation.prototype.setup;
        Sprite_Animation.prototype.setup = function (target, animation, mirror, delay) {
            setup.apply(this, arguments);
            try {
                if (this._duplicated || !animation || !$gameParty.inBattle()) return;
                if (!omorids.MIRROR_ANIMATIONS.test(animation.name || "")) return;
                omoridsNative.battleAnimation(JSON.stringify({
                    id: animation.id,
                    sheet1: animation.animation1Name ? "img/animations/" + animation.animation1Name : "",
                    sheet2: animation.animation2Name ? "img/animations/" + animation.animation2Name : "",
                    position: animation.position,
                    rate: this._rate || 4,
                    delay: delay || 0,
                    mirror: !!mirror,
                    speed: omorids.appliedSpeed || 1,
                    frames: animation.frames,
                    flashes: (animation.timings || []).filter((t) => t.flashScope === 2)
                        .map((t) => ({ frame: t.frame, color: t.flashColor, duration: t.flashDuration })),
                }));
            } catch (e) {}
        };
    },
});

// ── 3p. Attack / skill effects on the 2nd screen ─────────────────────────────
// Roadmap (player, 2026-12-04): the battle animations the top screen plays on a foe or friend
// (OMORI BASIC ATTACK, KEL BASIC ATTACK, enemy hits "ATTACK SOLID" on a friend's face box, skill
// effects…) also play on the 2nd screen, over a card of who got hit. Hooked at
// Game_Battler.startAnimation, called once per target with the battler itself (checked live:
// foe hits target a Sprite_Enemy child, friend hits a Sprite_BattleFaceAnimation, which has no
// link back to its actor). Full-screen ones (position 3: RELEASE ENERGY…) keep 3m's route.
// Rate = Yanfly.Param.AnimationRate (4), like Sprite_Animation.setupRate.
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-battle-hits",
    patch: () => {
        if (!window.omoridsNative || !omoridsNative.battleHit) return;
        const start = Game_Battler.prototype.startAnimation;
        Game_Battler.prototype.startAnimation = function (animationId, mirror, delay) {
            start.apply(this, arguments);
            try {
                const a = $dataAnimations[animationId];
                if (!a || a.position === 3 || !a.frames || !a.frames.length || !$gameParty.inBattle()) return;
                // Only a foe's attack on a friend (player, 2026-12-05): hits on foes are left to
                // the top screen, the 2nd screen already has the follow-up bubbles then.
                const subject = BattleManager._subject;
                if (this.isEnemy() || !subject || !subject.isEnemy()) return;
                const enemy = false;
                omoridsNative.battleHit(JSON.stringify({
                    id: a.id,
                    sheet1: a.animation1Name ? "img/animations/" + a.animation1Name : "",
                    sheet2: a.animation2Name ? "img/animations/" + a.animation2Name : "",
                    position: a.position,
                    rate: (window.Yanfly && Yanfly.Param && Yanfly.Param.AnimationRate) || 4,
                    delay: delay || 0,
                    mirror: !!mirror,
                    speed: omorids.appliedSpeed || 1,
                    frames: a.frames,
                    flashes: [],
                    target: enemy ? "enemy" : "actor",
                    index: enemy ? this.index() : -1,
                    actorId: enemy ? 0 : this.actorId(),
                }));
            } catch (e) {}
        };
    },
});
