// Rooms on the area map (07-map.js): walkable tiles close together form one room.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load, gameMap, openRows } = require("./harness");

/** Two blocks of `size`×`size` walkable tiles, `gap` blocked columns apart. */
function twoBlocks(size, gap) {
    const row = ".".repeat(size) + "#".repeat(gap) + ".".repeat(size);
    return Array.from({ length: size }, () => row);
}

test("an open map is one room, as wide as its walkable part", () => {
    const ctx = load();
    gameMap(ctx, { rows: openRows(30, 17) });
    const c = ctx.omorids.loadMap();
    assert.equal(c.rooms, null);
    assert.equal(c.mainRoomW, 30);
    assert.equal(ctx.omorids.playerRoom(c), -1);
});

test("blocks within ROOM_GAP tiles of each other are one room", () => {
    const ctx = load();
    const R = ctx.omorids.ROOM_GAP;
    gameMap(ctx, { rows: twoBlocks(8, R - 1) });
    assert.equal(ctx.omorids.loadMap().rooms, null);
});

test("blocks further apart are separate rooms, and the player's room is found", () => {
    const ctx = load();
    const R = ctx.omorids.ROOM_GAP;
    gameMap(ctx, { rows: twoBlocks(8, R), player: [8 + R + 2, 3] });
    const c = ctx.omorids.loadMap();
    assert.notEqual(c.rooms, null);
    assert.equal(c.roomBoxes.length, 2);
    assert.equal(ctx.omorids.playerRoom(c), 1);
});

test("a thin strip or a few tiles next to a big room don't make it two rooms", () => {
    const ctx = load();
    const rows = openRows(30, 12).map((r, y) => (y < 10 ? r : "#".repeat(30)));
    rows.push("." + "#".repeat(29)); // a lone tile far below
    rows.push("#".repeat(30));
    rows.push(".".repeat(30)); // a whole row walkable, cut off: thin, however long
    gameMap(ctx, { rows });
    const c = ctx.omorids.loadMap();
    assert.equal(c.rooms, null);
    assert.equal(c.mainRoomW, 30);
});
