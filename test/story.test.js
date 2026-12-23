// Story and battle helpers that only read data: line counting (16-story.js) and emotions
// (06-state.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load, set } = require("./harness");

const line = (indent = 0) => ({ code: 356, indent, parameters: ["ShowMessage test.line"] });
const cmd = (code, indent = 0, parameters = []) => ({ code, indent, parameters });

test("only ShowMessage plugin commands count as lines", () => {
    const { omorids } = load();
    assert.equal(omorids.isMessageCommand(line()), true);
    assert.equal(omorids.isMessageCommand(cmd(356, 0, ["ShowPicture x"])), false);
    assert.equal(omorids.isMessageCommand(cmd(101)), false);
    assert.ok(!omorids.isMessageCommand(undefined));
});

test("lines ahead: the same level only, up to Exit Event Processing", () => {
    const ctx = load();
    set(ctx, { $dataCommonEvents: [] });
    const list = [
        line(), line(),
        cmd(111, 0), line(1), cmd(0, 1), // a branch: its line may not play
        cmd(115, 0), // exit
        line(), // never reached
    ];
    assert.equal(ctx.omorids.countAhead(list, 0, 0), 2);
});

test("lines ahead include a called common event's lines", () => {
    const ctx = load();
    set(ctx, { $dataCommonEvents: [null, { list: [line(), line(), line()] }] });
    assert.equal(ctx.omorids.countAhead([line(), cmd(117, 0, [1]), line()], 0, 0), 5);
    // Missing common events and deep chains don't throw or loop.
    assert.equal(ctx.omorids.countAhead([cmd(117, 0, [9])], 0, 0), 0);
    assert.equal(ctx.omorids.countAhead([line()], 0, 6), 0);
});

test("emotions: tiers per family, and a boss's own copy reads as the plain emotion", () => {
    const ctx = load();
    const states = [];
    states[7] = { name: "ECSTATIC" };
    states[122] = { name: "BOSS ECSTATIC" };
    set(ctx, { $dataStates: states });
    const plain = ctx.omorids.emotionOf({ _states: [3, 7] });
    assert.deepEqual({ ...plain }, { id: 7, name: "ECSTATIC", family: "happy", tier: 2 });
    const boss = ctx.omorids.emotionOf({ _states: [122] });
    assert.deepEqual({ ...boss }, { id: 122, name: "ECSTATIC", family: "happy", tier: 2 });
    assert.equal(ctx.omorids.emotionOf({ _states: [1, 2] }), null);
});

test("every emotion state is a known family with tier 1 to 3", () => {
    const { omorids } = load();
    for (const [id, [family, tier]] of Object.entries(omorids.EMOTIONS)) {
        assert.ok(["happy", "sad", "angry", "afraid"].includes(family), id);
        assert.ok([1, 2, 3].includes(tier), id);
    }
});
