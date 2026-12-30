// Omori Dual Space patches, part 6 of 22: Raw state helpers for the companion: emotions, party, victory.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

// 2. State push for the companion screen. Raw values only; the app decides what to show.
//    Battle numbers come from the game's own functions (elementRate, attackElements,
//    paramRate), so they match the damage code exactly, including non-emotion states.

// OMORI's emotion states (data/States): [family, tier]. 9/13/17 are separator entries.
// 119–126 and 197 are boss-specific copies (a boss's own ANGRY, for example) that
// YIN_OmoriFixes.calcElementRate treats as emotions too; we report them by their
// plain emotion so the companion never names the boss variant.
omorids.EMOTIONS = {
    6: ["happy", 1], 7: ["happy", 2], 8: ["happy", 3],
    10: ["sad", 1], 11: ["sad", 2], 12: ["sad", 3],
    14: ["angry", 1], 15: ["angry", 2], 16: ["angry", 3],
    18: ["afraid", 1], 19: ["afraid", 2], 20: ["afraid", 3],
    197: ["happy", 1], 122: ["happy", 2], 123: ["happy", 3],
    124: ["sad", 1], 125: ["sad", 2], 126: ["sad", 3],
    119: ["angry", 1], 120: ["angry", 2], 121: ["angry", 3],
};

omorids.emotionOf = (battler) => {
    const id = battler._states.find((s) => omorids.EMOTIONS[s]);
    if (!id) return null;
    const [family, tier] = omorids.EMOTIONS[id];
    const name = id <= 20 ? $dataStates[id].name : $dataStates[id].name.split(" ").pop();
    return { id: id, name: name, family: family, tier: tier };
};

// Damage multiplier of `attacker`'s basic attack on `target`, computed by the game itself:
// Game_Action.calcElementRate as overridden in YIN_OmoriFixes (an emotional attacker hits
// with its emotion element only, so disadvantages like ×0.8 do apply).
omorids.attackRate = (attacker, target) => {
    const action = new Game_Action(attacker);
    action.setAttack();
    return action.calcElementRate(target);
};

omorids.rates = (b) => ({
    atk: b.paramRate(2),
    def: b.paramRate(3),
    agi: b.paramRate(6),
    luk: b.paramRate(7),
});

// Row in img/system/statelist (the hand-drawn emotion label, 24 px rows): same rule as the
// game's Game_Actor.statusListIndex (Omori BASE.js), applied to enemies too.
omorids.labelIndex = (b) => {
    if (b.statusListIndex) return b.statusListIndex();
    const state = b.states()[0];
    if (!state) return 0;
    const v = state.meta["World_" + SceneManager.currentWorldIndex() + "_StateListIndex"] || state.meta.StateListIndex;
    return v ? Number(v) : 0;
};

// The enemy's battle sprite as the game draws it (YED_SideviewBattler): sheet path, frame
// size, the current motion row (OMORI sheets have a row per emotion) and frame count.
omorids.enemyArt = (e) => {
    const set = SceneManager._scene && SceneManager._scene._spriteset;
    const sprite = set && set._enemySprites && set._enemySprites.find((s) => s._battler === e);
    const main = sprite && sprite._mainSprite;
    const bmp = main && main.bitmap;
    if (!bmp || !bmp._url || !main._frame || main._frame.width <= 0) return null;
    const f = main._frame;
    const sizes = sprite.frameSizes ? sprite.frameSizes() : [f.width, f.height];
    const w = sizes[0], h = sizes[1];
    let frames = 1;
    const note = e.enemy().note.match(/<Sideview Battler Frames:\s*(\d+)>/i);
    if (note) frames = Number(note[1]);
    return {
        sheet: decodeURIComponent(bmp._url).replace(/\.(png|rpgmvp)$/i, ""),
        w: w, h: h,
        row: Math.round(f.y / h),
        frames: Math.max(1, Math.min(frames, Math.floor(bmp.width / w) || 1)),
    };
};

// The game's energy bar (Omori Battle System Sprite_StressBar), only while the game shows it:
// Scene_Battle.createStressBar hides it with switch 41 or in worlds 2/5/6, so we follow the
// sprite's own `visible`. Background = StressBar_<world> at the sprite's current frame (the
// game picks the row by energy); EKG line = energy_dw_line (world 1) or
// energy_stress_ekg_line, 28 px rows, row = the sprite's current _ekgRow.
omorids.energyBar = () => {
    const s = SceneManager._scene;
    const bar = s && s._stressBar;
    if (!bar || !bar.visible || !bar._background || !bar._background._frame) return null;
    const f = bar._background._frame;
    if (!(f.width > 0 && f.height > 0)) return null;
    const v = $gameVariables.value(22);
    return {
        bg: "img/system/" + (v === 3 || v === 4 ? "StressBar_BlackSpace" : "StressBar_DreamWorld"),
        frame: [f.x, f.y, f.width, f.height],
        line: "img/system/" + (v === 1 ? "energy_dw_line" : "energy_stress_ekg_line"),
        row: bar._ekgRow || 0,
    };
};

// The acting member's ATTACK skill: the first "skill" entry of the actor's
// <BattleCommandsList> (OMORI 21, AUBREY 64, KEL 103, HERO 143). attackSkillId() is
// always 1 ("PLAY") in OMORI, so it can't be used.
omorids.attackSkillOf = (a) => {
    const list = a.battleCommandsList ? a.battleCommandsList() : [];
    const entry = list.find((o) => o && o.type === "skill");
    return entry ? $dataSkills[entry.id] : null;
};

// What the acting member can do this turn: equipped skills with their JUICE cost, and the
// follow-ups of their ATTACK skill: the same list and the same "can use" rule as the game's
// follow-up bubbles (Window_OmoriBattleActorStatus.setupACSBubbles: learned + canUse, which
// checks the energy cost in battle; checked live: 3 for the follow-ups, 10 for RELEASE
// ENERGY). Names lose the "CHECK" / "(2)" suffix of the data.
// Skills stay hidden until HERO has explained them (player, 2026-12-03): that happens right
// after the YE OLD SPROUT MOLE fight, in map 96 "PATH TO BASIL (II)" event 3 "BOSS FIGHT",
// which turns its self switch B on after the second battle (troop 545) and then plays
// basils_path.message_152–154 ("...we'll also learn SKILLS"). Found by scanning all 517 maps.
omorids.skillsExplained = () => !!$gameSelfSwitches.value([96, 3, "B"]);

omorids.turnInfo = (a) => {
    if (!a) return null;
    const skills = !omorids.skillsExplained() ? [] : (a._equippedSkills || [])
        .filter((id) => id > 0 && $dataSkills[id])
        .map((id) => {
            const s = $dataSkills[id];
            return { name: s.name.trim(), cost: a.skillMpCost(s), ok: a.canUse(s) };
        });
    // Follow-ups stay hidden while the game hides its ENERGY bar (switch 41, e.g. the YE OLD
    // SPROUT MOLE fight, troop 544): HERO introduces the bar and the follow-ups together in the
    // next battle (troop 545, xx_battle_text message_306–317). Player report, 2026-12-03.
    const attack = omorids.energyBar() ? omorids.attackSkillOf(a) : null;
    const chain = (attack && attack.meta.chainSkillList) || {};
    const followUps = Object.keys(chain)
        .filter((dir) => a.isLearnedSkill(chain[dir]))
        .map((dir) => {
            const s = $dataSkills[chain[dir]];
            return {
                dir: dir,
                name: s.name.replace(/\s+CHECK\s*$/i, "").replace(/\s*\(\d\)\s*$/, "").trim(),
                cost: Number(s.meta.EnergyCost) || 0,
                ready: a.canUse(s),
            };
        });
    return { skills: skills, followUps: followUps };
};

// Predicted turn order, fastest first. The game sorts once every command is in
// (BattleManager.makeActionOrders: speed = the slowest of the battler's actions; action
// speed = agi + skill speed [+ attack speed]). A battler with an action already picked
// (enemies pick at the start of the turn, friends as you choose) uses that action's speed,
// others their agi.
omorids.turnOrder = (party, enemies) => {
    const speedOf = (b) => {
        const acts = (b._actions || []).filter((x) => x && x.item());
        return acts.length ? Math.min.apply(null, acts.map((x) => x.speed())) : b.agi;
    };
    const list = party.filter((a) => a.isAlive()).map((a) => ({ kind: "actor", id: a.actorId(), speed: speedOf(a) }))
        .concat(enemies.map((e) => ({ kind: "enemy", id: e.index(), speed: speedOf(e) })));
    return list.sort((x, y) => y.speed - x.speed);
};

// The victory text (party was victorious, EXP, CLAMS, items found), which the game writes into
// its battle log window at the top of the screen, one line per A press. While the victory
// runs, the log window is hidden up top (patch "omorids-victory") and the 2nd screen shows the
// lines in its centre instead (player's ask, 2026-12-03). Escape codes (\. \| \C[n]) removed.
/** Faraway Town pays in dollars, everywhere else in clams (player, 2026-12-29). */
omorids.dollars = () => typeof SceneManager !== "undefined" && !!SceneManager.currentWorldIndex && SceneManager.currentWorldIndex() === 2;
/** "50\G" or "\V[5]\G" → "$50" in Faraway; the game's own \G always says CLAMS. Runs in cleanText. */
omorids.dollarText = (s) => (omorids.dollars() ? s.replace(/(\d+|\\v\[\d+\])?\s*\\G/gi, (m, n) => (n ? "$" + n : " $")) : s);
omorids.victoryLines = () => {
    if (!BattleManager._victoryPhase) return null;
    const w = BattleManager._logWindow;
    const lines = (w && w._lines) || [];
    // Through the game's own converter first (\G → the currency word, \V[n], \N[n]…; the
    // player saw "you got 50\G", 2026-12-05), then the leftovers stripped, colours dropped.
    return lines.map((l) => {
        const s = String(l).replace(/\\[.|!><^{}$]/g, "");
        return omorids.cleanText(s, false).replace(/\u0002(#[0-9a-f]{6})?|\u0003/gi, "").trim();
    }).filter((l) => l);
};

nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-victory",
    patch: () => {
        const update = Window_BattleLog.prototype.update;
        Window_BattleLog.prototype.update = function () {
            update.apply(this, arguments);
            // Input (waitForInput) doesn't depend on the window being visible. Only undo what
            // this patch hid, so the game's own hiding is left alone.
            // One screen without room beside the battle: nothing else shows the text, so it stays.
            if (BattleManager._victoryPhase && omorids.oneScreen !== 2) {
                if (this.visible) { this._omoridsHid = true; this.visible = false; }
            } else if (this._omoridsHid) {
                this._omoridsHid = false;
                this.visible = true;
            }
        };
    },
});

omorids.battleState = () => {
    if (!$gameParty.inBattle()) return null;
    const party = $gameParty.battleMembers();
    // Only enemies the player can see; no HP (the game doesn't show it either).
    const enemies = $gameTroop.members().filter((e) => e.isAppeared() && e.isAlive());
    const acting = BattleManager.actor ? BattleManager.actor() : null;
    return {
        turn: omorids.turnInfo(acting),
        order: omorids.turnOrder(party, enemies),
        victory: omorids.victoryLines(),
        // Item 136 "EMOTION CHART" (HERO's drawing): the CHART tab exists only once owned.
        emotionChart: !!$dataItems[136] && $gameParty.hasItem($dataItems[136]),
        commands: omorids.commandState(),
        back: omorids.backState(),
        target: omorids.targetState(),
        list: omorids.listState(),
        chain: omorids.chainState(),
        energy: $gameParty.stressEnergyCount || 0,
        energyBar: omorids.energyBar(),
        actingActorId: acting ? acting.actorId() : 0,
        party: party.map((a) => ({
            actorId: a.actorId(),
            name: a.name(),
            dead: a.isDead(),
            emotion: omorids.emotionOf(a),
            face: omorids.face(a),
            label: omorids.labelIndex(a),
            back: a.statusBackIndex ? a.statusBackIndex() : 0,
            rates: omorids.rates(a),
            skillsSealed: a.isSkillTypeSealed(1),
            // Per visible enemy: what this member's attack does to it, and what its attack does back.
            vs: enemies.map((e) => ({
                enemyIndex: e.index(),
                out: omorids.attackRate(a, e),
                in: omorids.attackRate(e, a),
            })),
        })),
        enemies: enemies.map((e) => ({
            index: e.index(),
            name: e.name(),
            emotion: omorids.emotionOf(e),
            label: omorids.labelIndex(e),
            art: omorids.enemyArt(e),
            rates: omorids.rates(e),
        })),
    };
};
