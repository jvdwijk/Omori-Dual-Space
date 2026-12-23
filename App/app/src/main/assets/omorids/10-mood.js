// Omori Dual Space patches, part 10 of 20: Rumble and night moods.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

// 3i. Rumble (OPTIONS → RUMBLE). The Thor's motor (Android's default vibrator) via
//     omoridsNative.rumble(ms, amplitude 1–255). Triggers:
//     - a party member hit in battle (Game_Actor.performDamage): stronger the more HEART lost;
//     - any screen shake ($gameScreen.startShake: events, battle animations): by power and
//       length. OMORI's actor performDamage also shakes (5,5,10) — skipped right after a hit so
//       one hit is one pulse;
//     - a party member knocked out in battle (Game_Actor.performCollapse): one strong pulse.
omorids.RUMBLE_SCALE = [0, 0.6, 1]; // OFF, LIGHT, STRONG
omorids.rumbleQuietUntil = 0;
omorids.rumble = (ms, amp) => {
    const scale = omorids.RUMBLE_SCALE[omorids.option("omoridsRumble")] || 0;
    if (!scale || !window.omoridsNative || !omoridsNative.rumble) return;
    const a = Math.round(Math.max(1, Math.min(255, amp * scale)));
    omoridsNative.rumble(Math.round(Math.max(20, Math.min(1000, ms))), a);
};
// 3o. Night mood (player's picks, 2026-12-05: the night house and the stairs should feel eerie).
//     "night": the night homes (PLAYER'S HOME (NIGHT) 78, KEL AND HERO'S 79, BASIL'S 80) → the
//     app draws a dark map lit only around Sunny. "stairs": FEAR OF HEIGHTS (322) → the map
//     darkens and the light shrinks with depth = how far down the walkable part Sunny is (the
//     game moves its hands closer the same way: var 111 = 3·y − 120), plus a heartbeat on the
//     motor that speeds up with depth and stops while Sunny faces back up.
/** The map's name for the 2nd screen. The game's own display name is left over on a few maps
 *  (it never shows it): all of the player's house (day 14, sunset 18, night 78) says "MOM'S ROOM"
 *  (player, 2026-12-05). */
omorids.MAP_TITLES = { 14: "HOME", 18: "HOME", 78: "HOME" };
omorids.mapTitle = () => omorids.MAP_TITLES[$gameMap.mapId()] || $gameMap.displayName() || "";
/** OMORI alone at night in Headspace (player, 2026-12-20: CATTAIL FIELD and on, after the friends
 *  are gone; it ends in White Space and the real world, which have their own looks). Switch 1488
 *  "Otherworld_Night" (set in FOREST PLAYGROUND, never turned off again) + party = OMORI only +
 *  world <= 1. "field": a room with a moving background or sky (CATTAIL FIELD); "dark": none
 *  (PHOTO FRAME, black with white lines). "" otherwise. */
omorids.spookLast = "";
omorids.spook = () => {
    try {
        // While a room loads ($dataMap is null, or the transfer isn't done) keep the last look:
        // otherwise the old room flashed "dark" for ~0.6 s on the way into CATTAIL FIELD
        // (recorded on the Thor, 2026-12-20).
        if (!$dataMap || $gamePlayer.isTransferring()) return omorids.spookLast;
        let v = "";
        if ($gameSwitches.value(1488) && $gameVariables.value(22) <= 1) {
            const m = $gameParty.members();
            if (m.length === 1 && m[0].actorId() === 1) v = $dataMap.parallaxName ? "field" : "dark";
        }
        return (omorids.spookLast = v);
    } catch (e) {
        return omorids.spookLast;
    }
};
omorids.mapMood = () => {
    const name = (($dataMapInfos[$gameMap.mapId()] || {}).name) || "";
    if (/FEAR OF HEIGHTS/i.test(name)) return { kind: "stairs", depth: omorids.stairsDepth() };
    if (/HOME \(NIGHT\)/i.test(name)) return { kind: "night", depth: 0 };
    return null;
};
omorids.stairsDepth = () => {
    const c = omorids.mapCache;
    if (!c.passable || c.id !== $gameMap.mapId()) return 0;
    if (c.passY === undefined) {
        let lo = c.h, hi = 0;
        for (let i = 0; i < c.passable.length; i++) {
            if (!c.passable[i]) continue;
            const y = (i / c.w) | 0;
            if (y < lo) lo = y;
            if (y > hi) hi = y;
        }
        // FEAR OF HEIGHTS: the stairs end at the "BLOCK PLAYER" event (y 87); the column
        // below it only leads to the exit after the hands grab you.
        for (const e of $gameMap.events()) {
            const n = (e.event() && e.event().name) || "";
            if (/^BLOCK PLAYER/i.test(n) && e.y > lo && e.y < hi) hi = e.y;
        }
        c.passY = hi > lo ? [lo, hi] : null;
    }
    if (!c.passY) return 0;
    const d = ($gamePlayer.y - c.passY[0]) / (c.passY[1] - c.passY[0]);
    return Math.round(Math.max(0, Math.min(1, d)) * 100) / 100;
};
omorids.heartAt = 0;
omorids.updateHeartbeat = () => {
    const mood = omorids.mapMood();
    if (!mood || mood.kind !== "stairs" || mood.depth < 0.08) { omorids.heartAt = 0; return; }
    if ($gamePlayer.direction() === 8 || $gamePlayer.isTransferring()) { omorids.heartAt = 0; return; }
    const now = Date.now();
    if (!omorids.heartAt) omorids.heartAt = now + 400;
    if (now < omorids.heartAt) return;
    const d = mood.depth;
    // lub-dub: a firmer beat, a softer one 170 ms later; 1.5 s apart at the top → 0.5 s deep down.
    omorids.rumble(55, 80 + 120 * d);
    setTimeout(() => omorids.rumble(40, 50 + 90 * d), 170);
    omorids.heartAt = now + 1500 - 1000 * d;
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-heartbeat",
    patch: () => {
        const update = Scene_Map.prototype.update;
        Scene_Map.prototype.update = function () {
            update.apply(this, arguments);
            try { omorids.updateHeartbeat(); } catch (e) {}
        };
    },
});
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-rumble",
    patch: () => {
        const performDamage = Game_Actor.prototype.performDamage;
        Game_Actor.prototype.performDamage = function () {
            try {
                const hp = this.result() ? this.result().hpDamage : 0;
                const ratio = this.mhp > 0 ? Math.max(0, Math.min(1, hp / this.mhp)) : 0;
                omorids.rumble(70 + ratio * 250, 110 + ratio * 145);
                omorids.rumbleQuietUntil = Date.now() + 150;
            } catch (e) {}
            return performDamage.apply(this, arguments);
        };
        const performCollapse = Game_Actor.prototype.performCollapse;
        Game_Actor.prototype.performCollapse = function () {
            if ($gameParty.inBattle() && !this._playedCollapseSound) {
                omorids.rumble(320, 255);
                omorids.rumbleQuietUntil = Date.now() + 150;
            }
            return performCollapse.apply(this, arguments);
        };
        const startShake = Game_Screen.prototype.startShake;
        Game_Screen.prototype.startShake = function (power, speed, duration) {
            if (Date.now() > omorids.rumbleQuietUntil) {
                omorids.rumble(Number(duration) * 16.7, 50 + Number(power) * 20);
            }
            return startShake.apply(this, arguments);
        };
    },
});
