// Omori Dual Space patches, part 14 of 22: Party, SNACKs, ITEMS and shop, gear.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

// 3c. Party: level, HP/JUICE, gear, equipped skills with JUICE cost.
/**
 * The actor's portrait as the game draws it in the pause menu and battle status boxes
 * (Sprite_OmoMenuStatusFace): sheet img/faces/<battleStatusFaceName>, 106 px frames,
 * 3 animation frames per row, row = actor.statusFaceIndex() (follows the emotion).
 */
omorids.face = (a) => {
    try {
        const name = a.battleStatusFaceName && a.battleStatusFaceName();
        if (!name) return null;
        return { sheet: String(name).trim(), row: a.statusFaceIndex ? a.statusFaceIndex() : 0 };
    } catch (e) {
        return null;
    }
};

//     Like OMORI's pause menu (Window_OmoMainMenuActorStatus.refresh): EXP rate within the
//     current level; the menu hides LVL/EXP in Faraway (world 2), so exp = -1 there.
// The item's icon as the game draws it (Window_Base.drawItemIcon): system sheet
// (itemWeapons 9×5, itemCharms 7×13, …) cut into columns × rows, cell = IconIndex.
omorids.itemIcon = (item) => {
    if (!item || !DataManager.getItemIconGraphicsData) return null;
    const d = DataManager.getItemIconGraphicsData(item);
    if (!d || !d.name) return null;
    return { sheet: "img/system/" + d.name, index: d.index || 0, rows: d.rows || 1, cols: d.columns || 1 };
};

// 3g. SNACKs from the 2nd screen, the way OMORI's item menu uses them (Scene_OmoMenuItem →
//     Scene_ItemBase): user = the movable member with the best pharmacology (pha), a
//     Game_Action with the item, applied to the chosen member (or everyone for "all" items),
//     the item used up via user.useItem, the menu's heal sound per animation. Only the SNACK
//     list (DataManager.isConsumableItem, not HideInMenu) and only items that work in the menu
//     (user.canUse checks the occasion). Items the menu treats specially (Bestiary, AlbumGroup,
//     NoTarget, BeforeApplyEval) stay in the game's own menu. Only on the map while the player
//     is free, so it never interrupts a scene.
omorids.canUseItems = () =>
    SceneManager._scene instanceof Scene_Map && !SceneManager.isSceneChanging() &&
    !$gameMessage.isBusy() && !$gameMap.isEventRunning();
omorids.itemUser = () => {
    const members = $gameParty.movableMembers();
    let best = members[0], pha = 0;
    for (const m of members) if (m.pha > pha) { pha = m.pha; best = m; }
    return best;
};
omorids.isMenuSnack = (item) =>
    !!item && DataManager.isItem(item) && DataManager.isConsumableItem(item) && !item.meta.HideInMenu &&
    !item.meta.Bestiary && !item.meta.AlbumGroup && !item.meta.NoTarget && !item.meta.BeforeApplyEval;
omorids.snacks = () => {
    const user = omorids.itemUser();
    if (!user) return [];
    return $gameParty.items()
        .filter((it) => omorids.isMenuSnack(it) && user.canUse(it))
        .sort((a, b) => (a.meta.ListIndex === undefined ? a.id : Number(a.meta.ListIndex)) -
            (b.meta.ListIndex === undefined ? b.id : Number(b.meta.ListIndex)))
        .map((it) => {
            const action = new Game_Action(user);
            action.setItemObject(it);
            return {
                id: it.id,
                name: it.name,
                count: $gameParty.numItems(it),
                text: omorids.cleanText(it.description),
                icon: omorids.itemIcon(it),
                all: action.isForAll(),
            };
        });
};
omorids.lastUse = null;
omorids.useSnack = (itemId, actorId) => {
    const item = $dataItems[itemId];
    const report = (ok, results) => {
        omorids.lastUse = { seq: (omorids.lastUse ? omorids.lastUse.seq : 0) + 1, item: item ? item.name : "", ok: ok, results: results || [] };
        return ok;
    };
    if (!omorids.canUseItems() || !omorids.isMenuSnack(item) || !$gameParty.hasItem(item)) return report(false);
    const user = omorids.itemUser();
    if (!user || !user.canUse(item)) { SoundManager.playBuzzer(); return report(false); }
    const action = new Game_Action(user);
    action.setItemObject(item);
    const targets = action.isForAll() ? $gameParty.members() : [$gameActors.actor(actorId)].filter((a) => a && $gameParty.members().includes(a));
    // Scene_ItemBase.isItemEffectsValid: some target would actually be affected.
    if (!targets.length || !targets.some((t) => action.testApply(t))) { SoundManager.playBuzzer(); return report(false); }
    const before = targets.map((t) => [t.hp, t.mp]);
    user.useItem(item);
    for (const t of targets) for (let i = 0; i < action.numRepeats(); i++) action.apply(t);
    action.applyGlobal();
    if (item.animationId === 212 || item.animationId === 114) AudioManager.playSe({ name: "BA_Heart_Heal", volume: 90, pitch: 100, pan: 0 });
    else if (item.animationId === 213) AudioManager.playSe({ name: "BA_heal_juice", volume: 90, pitch: 100, pan: 0 });
    else SoundManager.playUseItem();
    $gamePlayer.refresh();
    return report(true, targets.map((t, i) => ({ name: t.name(), hp: t.hp - before[i][0], mp: t.mp - before[i][1] })));
};

// 3g2. ITEMS tab and shop mode (player's pick, 2026-12-22, options B + C).
//      Inventory = OMORI's item menu (Omori Main Menu - Scene Item.js): three categories from
//      LanguageManager.getPluginText('itemMenu', 'categories'), Window_OmoMenuItemList.includes
//      (isItem, not HideInMenu; consumables / toys / important by DataManager.isConsumableItem /
//      isToyItem / isKeyItem), sorted by meta.ListIndex else id, IMPORTANT then by
//      meta.ItemPriority (high first). Rebuilt only when $gameParty._items changes.
omorids.invCache = { sig: null, value: null };
omorids.inventory = () => {
    const sig = JSON.stringify($gameParty._items);
    if (sig === omorids.invCache.sig) return omorids.invCache.value;
    let names = null;
    try { names = LanguageManager.getPluginText("itemMenu", "categories"); } catch (e) { names = null; }
    const order = (a, b) => (a.meta.ListIndex === undefined ? a.id : Number(a.meta.ListIndex)) -
        (b.meta.ListIndex === undefined ? b.id : Number(b.meta.ListIndex));
    const prio = (it) => (it.meta.ItemPriority ? parseInt(it.meta.ItemPriority) : 0);
    const items = $gameParty.allItems().filter((it) => it && DataManager.isItem(it) && !it.meta.HideInMenu);
    const cat = (i, test, key) => {
        const list = items.filter(test).sort(order);
        if (key) list.sort((a, b) => prio(b) - prio(a));
        return {
            label: String((names && names[i]) || ["SNACKS", "TOYS", "IMPORTANT"][i]).toUpperCase(),
            items: list.map((it) => ({
                id: it.id,
                name: it.name,
                count: $gameParty.numItems(it),
                text: omorids.cleanText(it.description),
                icon: omorids.itemIcon(it),
            })),
        };
    };
    const value = [
        cat(0, (it) => DataManager.isConsumableItem(it)),
        cat(1, (it) => !!DataManager.isToyItem && DataManager.isToyItem(it)),
        cat(2, (it) => DataManager.isKeyItem(it), true),
    ];
    omorids.invCache = { sig: sig, value: value };
    return value;
};
//      Shop (Omori Item Shop.js, also the mailbox shop): what its list window holds (_data:
//      buying = $gameTemp._shopData.goods, price goods[3] or item.price; selling = your own
//      items with a price), the price as it draws it (price(i): halved when selling), the
//      currency it draws (worldCurrencyUnit), and the row the cursor is on while the list is
//      active. "have" = in the bag (numItems; the shop caps buying at 99 - numItems).
omorids.shop = () => {
    const sc = SceneManager._scene;
    if (typeof Scene_OmoriItemShop === "undefined" || !(sc instanceof Scene_OmoriItemShop)) return null;
    const w = sc._itemListWindow, d = $gameTemp._shopData;
    if (!w || !d) return null;
    const data = w._data || [];
    return {
        buy: d.shopType === 0,
        unit: omorids.dollars() ? "$" : w.worldCurrencyUnit ? String(w.worldCurrencyUnit()) : "",
        sel: w.active ? w.index() : -1,
        // Map before filtering: price(i) and sel are indexes into the window's own _data.
        goods: data.map((g, i) => g && g.item ? {
            kind: DataManager.isWeapon(g.item) ? "w" : DataManager.isArmor(g.item) ? "a" : "i",
            id: g.item.id,
            name: g.item.name,
            icon: omorids.itemIcon(g.item),
            text: omorids.cleanText(g.item.description),
            price: w.price(i),
            have: $gameParty.numItems(g.item),
        } : null),
    };
};

// 3h. Gear from the 2nd screen, the way OMORI's equip menu works (Omori Main Menu - Scene
//     Equip.js): two slots (weapon, charm), named by $dataSystem.equipTypes; a slot can't change
//     when !isEquipChangeOk(slot) or isEquipTypeLocked(etype) (the menu buzzes); choices = party
//     items of that equip type the member canEquip, plus "remove" (the menu lists null too);
//     preview = deep copy with forceChangeEquip, the menu's stats (HEART, JUICE, ATK, DEF, SPD,
//     LUCK, HIT); equipping = changeEquip (swaps with the inventory) + the equip sound.
omorids.EQUIP_PARAMS = [0, 1, 2, 3, 6, 7, [100, 8]]; // Window_OmoMenuEquipStatus._params
omorids.gearItem = (it) => ({
    kind: DataManager.isWeapon(it) ? "w" : "a",
    id: it.id,
    name: it.name,
    icon: omorids.itemIcon(it),
    text: omorids.cleanText(it.description),
    count: $gameParty.numItems(it),
});
omorids.gear = () => $gameParty.members().map((a) => ({
    actorId: a.actorId(),
    slots: a.equipSlots().slice(0, 2).map((etype, slot) => {
        const cur = a.equips()[slot];
        const locked = !a.isEquipChangeOk(slot) || a.isEquipTypeLocked(etype);
        return {
            slot: slot,
            label: String(($dataSystem.equipTypes && $dataSystem.equipTypes[etype]) || (slot === 0 ? "WEAPON" : "CHARM")).toUpperCase(),
            current: cur ? omorids.gearItem(cur) : null,
            locked: locked,
            options: locked ? [] : $gameParty.equipItems()
                .filter((it) => it.etypeId === etype && a.canEquip(it))
                .map(omorids.gearItem),
        };
    }),
}));
omorids.equipItemOf = (kind, id) => (kind === "w" ? $dataWeapons[id] : kind === "a" ? $dataArmors[id] : null) || null;
omorids.equipStats = (actor) => omorids.EQUIP_PARAMS.map((p) => {
    const sub = Array.isArray(p) ? p[1] : null;
    const id = Array.isArray(p) ? p[0] : p;
    let name = String(TextManager.param(sub !== null ? sub : id));
    if (name.toLowerCase() === "max hp") name = "HEART";
    if (name.toLowerCase() === "max mp") name = "JUICE";
    const value = id >= 200 ? actor.sparam(id - 200) : id >= 100 ? Math.round(actor.xparam(id - 100) * 100) : actor.param(id);
    return { name: name.toUpperCase(), value: value };
});
omorids.equipPreview = null;
omorids.previewEquip = (actorId, slot, kind, id) => {
    const a = $gameActors.actor(actorId);
    if (!a) return;
    const temp = JsonEx.makeDeepCopy(a);
    temp.forceChangeEquip(slot, omorids.equipItemOf(kind, id));
    const now = omorids.equipStats(a), next = omorids.equipStats(temp);
    omorids.equipPreview = {
        actorId: actorId, slot: slot, key: kind + ":" + (id || 0),
        stats: now.map((s, i) => ({ name: s.name, now: s.value, next: next[i].value })),
    };
};
omorids.equip = (actorId, slot, kind, id) => {
    const a = $gameActors.actor(actorId);
    if (!a || !omorids.canUseItems() || !$gameParty.members().includes(a)) return false;
    const etype = a.equipSlots()[slot];
    const item = omorids.equipItemOf(kind, id);
    if (!a.isEquipChangeOk(slot) || a.isEquipTypeLocked(etype) ||
        (item && (!$gameParty.hasItem(item) || item.etypeId !== etype || !a.canEquip(item)))) {
        SoundManager.playBuzzer();
        return false;
    }
    SoundManager.playEquip();
    a.changeEquip(slot, item);
    $gamePlayer.refresh();
    omorids.previewEquip(actorId, slot, kind, id);
    return true;
};

omorids.party = () =>
    $gameParty.members().map((a) => ({
        actorId: a.actorId(),
        name: a.name(),
        level: a.level,
        exp: SceneManager.currentWorldIndex() === 2 ? -1 : (() => {
            const base = a.currentLevelExp();
            const next = a.nextLevelExp() - base;
            return next > 0 ? Math.min(1, (a.currentExp() - base) / next) : 1;
        })(),
        atk: a.atk, def: a.def, agi: a.agi, luk: a.luk,
        face: omorids.face(a),
        hp: a.hp, mhp: a.mhp, mp: a.mp, mmp: a.mmp,
        weapon: a.equips()[0] ? a.equips()[0].name : null,
        charm: a.equips()[1] ? a.equips()[1].name : null,
        weaponIcon: omorids.itemIcon(a.equips()[0]),
        charmIcon: omorids.itemIcon(a.equips()[1]),
        skills: (a._equippedSkills || [])
            .filter((id) => id > 0 && $dataSkills[id])
            .map((id) => ({ name: $dataSkills[id].name, cost: a.skillMpCost($dataSkills[id]) })),
    }));
