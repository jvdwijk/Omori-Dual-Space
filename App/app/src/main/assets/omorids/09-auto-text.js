// Omori Dual Space patches, part 9 of 20: AUTO TEXT.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

// 3d. Auto text (OPTIONS → AUTO TEXT). While a message waits for input (Window_Message.pause:
//     end of a page, or a \! wait inside it), Window_Message.isTriggered reports a press after
//     a delay that grows with the text length, so lines are readable. Same hook as the game's
//     own Olivia_SkipCutscene. Choices and other sub-windows are never auto-answered (they
//     don't go through isTriggered while active).
omorids.AUTO_TEXT_RATE = [0, 1.5, 1, 0.6]; // OFF, SLOW, NORMAL, FAST (wait multiplier)
omorids.autoTextRate = () => omorids.AUTO_TEXT_RATE[omorids.option("omoridsAutoText")] || 0;
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-auto-text",
    patch: () => {
        const W = Window_Message.prototype;
        // A new message (or page) starts counting its stops from its first character.
        const startMessage = W.startMessage;
        W.startMessage = function () {
            this._omoridsLastStop = 0;
            this._omoridsPauseAt = 0;
            return startMessage.apply(this, arguments);
        };
        const newPage = W.newPage;
        W.newPage = function (textState) {
            this._omoridsLastStop = textState ? textState.index : 0;
            this._omoridsEndState = null;
            return newPage.apply(this, arguments);
        };
        const onEndOfText = W.onEndOfText;
        W.onEndOfText = function () {
            const ts = this._textState;
            this._omoridsEndState = ts ? { text: ts.text, index: ts.index } : null;
            return onEndOfText.apply(this, arguments);
        };
        const isTriggered = W.isTriggered;
        W.isTriggered = function () {
            if (isTriggered.apply(this, arguments)) {
                this._omoridsPauseAt = 0;
                return true;
            }
            const rate = omorids.autoTextRate();
            if (!rate || !this.pause || this.isAnySubWindowActive()) {
                this._omoridsPauseAt = 0;
                return false;
            }
            // The wait follows the text shown since the previous stop, not the whole message: OMORI
            // puts \! stops inside lines, and each stop used to wait as long as the full message.
            if (!this._omoridsPauseAt) {
                this._omoridsPauseAt = Graphics.frameCount;
                // At the end of a message the game has already dropped _textState
                // (onEndOfText), so use the copy taken just before.
                const ts = this._textState || this._omoridsEndState;
                const idx = ts ? ts.index : 0;
                const from = Math.min(this._omoridsLastStop || 0, idx);
                const seg = ts && ts.text ? ts.text.slice(from, idx) : String($gameMessage.allText() || "");
                // Count only what's drawn: drop escape codes (\x1bC[2], \x1b!, \x1bn<NAME>…).
                this._omoridsSegLen = seg.replace(/\x1b[a-z!.|^<>{}$]*(\[[^\]]*\]|<[^>]*>)?/gi, "").length;
                this._omoridsLastStop = idx;
            }
            const len = this._omoridsSegLen || 0;
            const wait = Math.min(480, Math.max(60, 45 + len * 1.6)) * rate; // frames
            if (Graphics.frameCount - this._omoridsPauseAt >= wait) {
                this._omoridsPauseAt = 0;
                return true;
            }
            return false;
        };
    },
});
