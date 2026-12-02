// Omori Dual Space: Steam achievement sync, for the copy of OMORI that runs with real Steam
// (DroidDeck, or a PC). Loaded after main.js by one added <script> line in www/index.html.
// Achievements unlocked in Omori Dual Space (Android, no Steam) are only recorded in its
// save/nwcompat.json; Omori Dual Space copies that list here as save/omorids_achievements.json.
// When this copy of OMORI starts, this script unlocks each of them through the game's own
// Steam library (greenworks, the same call the game's Archeia_Steamworks plugin makes), and
// writes what happened to save/omorids_steam.json so Omori Dual Space can show the result.
(function () {
    "use strict";
    var fs, path, save;
    try {
        fs = require("fs");
        path = require("path");
        save = path.join(path.dirname(process.mainModule.filename), "save");
    } catch (e) {
        return; // not NW.js: nothing to do
    }
    // Give the game time to start Steam (SceneManager.initialize → steamworks.initAPI()).
    setTimeout(function () {
        var report = { time: new Date().toISOString(), steamStarted: false, known: [], unlocked: [], already: [], errors: [] };
        var pending = 0;
        function finish() {
            if (pending > 0) return;
            try { fs.writeFileSync(path.join(save, "omorids_steam.json"), JSON.stringify(report, null, 1)); } catch (e) {}
        }
        try {
            var gw = require("./js/libs/greenworks");
            report.steamStarted = !!(window.SceneManager && SceneManager._steamInitialized);
            try { report.known = gw.getAchievementNames ? gw.getAchievementNames() : []; } catch (e) { report.errors.push("names: " + e); }
            var want = {};
            try {
                var data = JSON.parse(fs.readFileSync(path.join(save, "omorids_achievements.json"), "utf8"));
                want = data.achievements || data || {};
            } catch (e) {}
            Object.keys(want).forEach(function (id) {
                if (!want[id] || !report.steamStarted) return;
                pending++;
                gw.getAchievement(id, function (achieved) {
                    if (achieved) { report.already.push(id); pending--; finish(); return; }
                    gw.activateAchievement(id, function () {
                        report.unlocked.push(id); pending--; finish();
                    }, function (err) {
                        report.errors.push(id + ": " + err); pending--; finish();
                    });
                }, function (err) {
                    report.errors.push(id + ": " + err); pending--; finish();
                });
            });
        } catch (e) {
            report.errors.push(String(e));
        }
        finish();
    }, 8000);
})();
