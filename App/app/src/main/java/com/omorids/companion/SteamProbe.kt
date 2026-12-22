package com.omorids.companion

import android.content.Context
import android.util.Log
import `in`.dragonbra.javasteam.enums.EResult
import `in`.dragonbra.javasteam.networking.steam3.ProtocolTypes
import `in`.dragonbra.javasteam.steam.handlers.steamapps.PICSRequest
import `in`.dragonbra.javasteam.steam.handlers.steamapps.SteamApps
import `in`.dragonbra.javasteam.steam.handlers.steamuser.LogOnDetails
import `in`.dragonbra.javasteam.steam.handlers.steamuser.SteamUser
import `in`.dragonbra.javasteam.steam.handlers.steamuser.callback.LoggedOnCallback
import `in`.dragonbra.javasteam.steam.steamclient.SteamClient
import `in`.dragonbra.javasteam.steam.steamclient.callbackmgr.CallbackManager
import `in`.dragonbra.javasteam.steam.steamclient.callbacks.ConnectedCallback
import `in`.dragonbra.javasteam.steam.steamclient.callbacks.DisconnectedCallback
import `in`.dragonbra.javasteam.steam.steamclient.configuration.SteamConfiguration
import `in`.dragonbra.javasteam.types.KeyValue
import java.util.concurrent.TimeUnit

/**
 * In-app download, step 2 (PLAN): what Steam's PICS app info says about OMORI. Debug builds only,
 * started with `adb shell am start -n com.omorids.companion/.MainActivity --ez steamProbe true`.
 * Logs (tag OmoriDS-probe) the depots (id, os, language, public manifest gid/size) and the launch
 * entries. The key itself is never logged: only its length and whether it equals the key this
 * app already has. Runs twice: anonymous, then with the saved login.
 */
object SteamProbe {
    private const val TAG = "OmoriDS-probe"
    private const val APP_ID = 1150690
    private const val PROBE_LOGIN_ID = 0x4F4D5052 // "OMPR": its own id, so it doesn't kick presence
    private val KEY_ARG = Regex("""[0-9A-Za-z]{32}""")

    fun run(context: Context) {
        val stored = Prefs(context).key
        SteamAccount.init(context)
        val login = SteamAccount.login()
        Thread({
            session("anonymous", null, stored)
            if (login != null) session("signed-in", login, stored) else Log.i(TAG, "signed-in: no saved login, skipped")
            Log.i(TAG, "probe done")
        }, "steam-probe").apply { isDaemon = true }.start()
    }

    private fun session(label: String, login: Pair<String, String>?, stored: String?) {
        val client = SteamClient(SteamConfiguration.create { it.withProtocolTypes(ProtocolTypes.WEB_SOCKET) })
        val manager = CallbackManager(client)
        val user = client.getHandler(SteamUser::class.java)!!
        var done = false
        manager.subscribe(ConnectedCallback::class.java) {
            if (login == null) user.logOnAnonymous()
            else user.logOn(LogOnDetails(username = login.first, accessToken = login.second, shouldRememberPassword = true, loginID = PROBE_LOGIN_ID))
        }
        manager.subscribe(LoggedOnCallback::class.java) { cb ->
            Log.i(TAG, "$label: logon ${cb.result}")
            if (cb.result != EResult.OK) { client.disconnect(); return@subscribe }
            Thread({
                try { query(label, client, stored) } catch (e: Exception) { Log.e(TAG, "$label: query failed", e) }
                user.logOff(); client.disconnect()
            }, "steam-probe-$label").start()
        }
        manager.subscribe(DisconnectedCallback::class.java) { done = true }
        client.connect()
        val deadline = System.currentTimeMillis() + 90_000
        while (!done && System.currentTimeMillis() < deadline) manager.runWaitCallbacks(1000L)
        if (!done) { Log.w(TAG, "$label: timed out"); client.disconnect() }
    }

    private fun query(label: String, client: SteamClient, stored: String?) {
        val apps = client.getHandler(SteamApps::class.java)!!
        val tokens = apps.picsGetAccessTokens(listOf(APP_ID), emptyList()).toFuture().get(30, TimeUnit.SECONDS)
        val token = tokens.appTokens[APP_ID] ?: 0L
        Log.i(TAG, "$label: access token ${if (token != 0L) "yes" else "none"}, denied=${tokens.appTokensDenied}")
        val res = apps.picsGetProductInfo(listOf(PICSRequest(APP_ID, token)), emptyList()).toFuture().get(60, TimeUnit.SECONDS)
        val app = res.results.flatMap { it.apps.values }.firstOrNull { it.id == APP_ID }
        if (app == null) { Log.i(TAG, "$label: no app info (unknown=${res.results.flatMap { it.unknownApps }})"); return }
        var kv = app.keyValues
        if (kv["config"] === KeyValue.INVALID && kv["appinfo"] !== KeyValue.INVALID) kv = kv["appinfo"]
        Log.i(TAG, "$label: change ${app.changeNumber}, name=${kv["common"]["name"].value}")
        for (d in kv["depots"].children) {
            val id = d.name?.toIntOrNull() ?: continue
            val cfg = d["config"]
            val pub = d["manifests"]["public"]
            Log.i(TAG, "$label: depot $id name=${d["name"].value} os=${cfg["oslist"].value} lang=${cfg["language"].value} " +
                "gid=${pub["gid"].value ?: pub.value} size=${pub["size"].value} download=${pub["download"].value} " +
                "encrypted=${d["encryptedmanifests"] !== KeyValue.INVALID}")
        }
        fun dump(k: KeyValue, path: String) {
            if (k.children.isEmpty()) Log.i(TAG, "$label: $path = ${k.value}")
            else for (c in k.children) dump(c, "$path/${c.name}")
        }
        for (id in listOf("1150691", "2126640", "2126642")) dump(kv["depots"][id], "depots/$id")
        dump(kv["depots"]["branches"], "depots/branches")
        for (l in kv["config"]["launch"].children) {
            val args = l["arguments"].value.orEmpty()
            val found = KEY_ARG.find(args)?.value
            Log.i(TAG, "$label: launch ${l.name} exe=${l["executable"].value} os=${l["config"]["oslist"].value} " +
                "argsLength=${args.length} key32=${found != null} matchesStored=${found != null && found == stored}")
        }
    }
}
