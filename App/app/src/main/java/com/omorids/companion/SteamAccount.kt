package com.omorids.companion

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import `in`.dragonbra.javasteam.base.ClientMsgProtobuf
import `in`.dragonbra.javasteam.base.IPacketMsg
import `in`.dragonbra.javasteam.enums.EMsg
import `in`.dragonbra.javasteam.enums.EResult
import `in`.dragonbra.javasteam.steam.discovery.ServerQuality
import `in`.dragonbra.javasteam.protobufs.steamclient.SteammessagesClientserverUserstats.CMsgClientGetUserStats
import `in`.dragonbra.javasteam.protobufs.steamclient.SteammessagesClientserverUserstats.CMsgClientGetUserStatsResponse
import `in`.dragonbra.javasteam.protobufs.steamclient.SteammessagesClientserverUserstats.CMsgClientStoreUserStats2
import `in`.dragonbra.javasteam.protobufs.steamclient.SteammessagesClientserverUserstats.CMsgClientStoreUserStatsResponse
import `in`.dragonbra.javasteam.steam.authentication.AuthSessionDetails
import `in`.dragonbra.javasteam.steam.authentication.IChallengeUrlChanged
import `in`.dragonbra.javasteam.steam.handlers.ClientMsgHandler
import `in`.dragonbra.javasteam.steam.handlers.steamuser.LogOnDetails
import `in`.dragonbra.javasteam.steam.handlers.steamuser.SteamUser
import `in`.dragonbra.javasteam.steam.handlers.steamuser.callback.LoggedOnCallback
import `in`.dragonbra.javasteam.steam.steamclient.SteamClient
import `in`.dragonbra.javasteam.steam.steamclient.callbackmgr.CallbackManager
import `in`.dragonbra.javasteam.steam.steamclient.callbacks.ConnectedCallback
import `in`.dragonbra.javasteam.steam.steamclient.callbacks.DisconnectedCallback
import `in`.dragonbra.javasteam.steam.steamclient.configuration.SteamConfiguration
import `in`.dragonbra.javasteam.networking.steam3.ProtocolTypes
import `in`.dragonbra.javasteam.types.KeyValue
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Logon answers that mean "this server is busy, try again" (EResult, checked in javasteam-1.5.0.jar). */
private val RETRY_LATER = setOf(EResult.ServiceUnavailable, EResult.TryAnotherCM, EResult.Busy, EResult.Timeout)

/**
 * The app as its own Steam client for OMORI's achievements (PLAN: Steam achievements; read + write tested in
 * 0.4.3/0.4.4). Sign in once with a QR code approved in the Steam phone app; the login token is
 * kept encrypted with an Android Keystore key (never leaves the device, never logged).
 * [sync] sends only achievements OMORI itself unlocked in this app (save/nwcompat.json) that
 * aren't on the account yet: one ClientStoreUserStats2 with each stat's current bits plus the
 * new ones, then reads back to confirm. Ids that aren't in Steam's list are never sent.
 */
object SteamAccount {
    private const val OMORI_APP_ID = 1150690L
    private const val KEY_ALIAS = "omorids_steam_login"
    /** Our own login id, so this session can't replace DroidDeck's/GameNative's Steam on the same device. */
    private const val LOGIN_ID = 0x4F4D4453 // "OMDS"

    data class State(
        val account: String? = null,
        val onSteam: Set<String> = emptySet(),
        val step: String = "",
        val qrUrl: String? = null,
        val note: String? = null,
        val error: String? = null,
        val running: Boolean = false,
        /** Show as in-game on Steam while playing, which also counts play time ([SteamPresence]). */
        val playingOn: Boolean = true,
    )

    private val _state = MutableStateFlow(State())
    val state: StateFlow<State> = _state
    private var prefs: SharedPreferences? = null
    @Volatile private var stop = false

    fun init(context: Context) {
        if (prefs != null) return
        val p = context.applicationContext.getSharedPreferences("omorids_steam", Context.MODE_PRIVATE)
        prefs = p
        filesDir = context.applicationContext.filesDir
        AchievementList.filesDir = filesDir
        AchievementList.assets = context.applicationContext.assets
        val login = loadLogin()
        _state.value = State(account = login?.first, onSteam = p.getStringSet("onSteam", emptySet())!!.toSet(),
            playingOn = p.getBoolean("playingOn", true))
    }

    fun setPlayingOn(on: Boolean) {
        prefs?.edit()?.putBoolean("playingOn", on)?.apply()
        update { it.copy(playingOn = on) }
    }

    /** The saved login, for [SteamPresence]'s own session. */
    internal fun login(): Pair<String, String>? = loadLogin()

    val signedIn get() = _state.value.account != null

    /** QR sign-in, then a sync of [ids]. */
    fun signIn(ids: List<String>) = launch(qr = true, ids)

    /** Silent sign-in with the saved login, then send what's missing. */
    fun sync(ids: List<String>) { if (signedIn) launch(qr = false, ids) }

    fun cancel() { stop = true }

    /** Forgets the login on this device (Steam still lists it under its signed-in devices until removed there). */
    fun signOut() {
        prefs?.edit()?.remove("login")?.remove("onSteam")?.apply()
        runCatching { KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.deleteEntry(KEY_ALIAS) }
        // The account's achievement list and unlock times go too (player, 0.6.63: sign-out
        // should leave nothing of the account behind). DEEDS then uses nwcompat's list. The
        // icons stay: public images, not account data.
        filesDir?.let { runCatching { java.io.File(it, "steam_achievements.json").delete() } }
        _state.value = State(playingOn = _state.value.playingOn)
    }

    // ---- login storage (Android Keystore AES-GCM) ----

    private fun secretKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        val g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        g.init(
            KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build(),
        )
        return g.generateKey()
    }

    private fun saveLogin(account: String, token: String) {
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, secretKey()) }
        val ct = c.doFinal(JSONObject().put("account", account).put("token", token).toString().toByteArray())
        prefs?.edit()?.putString("login", Base64.encodeToString(c.iv + ct, Base64.NO_WRAP))?.apply()
    }

    private fun loadLogin(): Pair<String, String>? {
        val stored = prefs?.getString("login", null) ?: return null
        return try {
            val raw = Base64.decode(stored, Base64.NO_WRAP)
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, raw, 0, 12))
            val o = JSONObject(String(c.doFinal(raw, 12, raw.size - 12)))
            o.getString("account") to o.getString("token")
        } catch (e: Exception) {
            null
        }
    }

    private fun update(f: (State) -> State) { _state.value = f(_state.value) }

    private fun saveOnSteam(ids: Set<String>) {
        prefs?.edit()?.putStringSet("onSteam", ids)?.apply()
        update { it.copy(onSteam = ids) }
    }

    // ---- one Steam session ----

    private fun launch(qr: Boolean, ids: List<String>) {
        if (_state.value.running) return
        stop = false
        update { it.copy(step = "Connecting to Steam…", qrUrl = null, note = null, error = null, running = true) }
        Thread({ session(qr, ids) }, "steam-account").apply { isDaemon = true }.start()
    }

    private fun session(qr: Boolean, ids: List<String>) {
        var done = false
        try {
            val saved = if (qr) null else loadLogin() ?: run {
                update { it.copy(account = null, error = "The saved Steam login couldn't be read. Sign in again.") }
                return
            }
            // WebSocket only: since about 2026-12-16 Steam's TCP servers answer every logon with
            // ServiceUnavailable (found in Ayn Stars And Time 0.1.11; JavaSteam 1.5.0's default included TCP).
            val config = SteamConfiguration.create { it.withProtocolTypes(ProtocolTypes.WEB_SOCKET) }
            val client = SteamClient(config)
            val manager = CallbackManager(client)
            val user = client.getHandler(SteamUser::class.java)!!
            var steamId64 = 0L
            var phase = 0 // 0 = read, 1 = store sent, 2 = read back
            var sent = emptyList<String>()
            // The login for this session. A QR approval fills it in, so a retry on another server
            // signs in with it instead of asking for a new QR code.
            var login: Pair<String, String>? = saved
            var retries = 0
            var retrying = false

            fun finish(note: String? = null, error: String? = null) {
                update { it.copy(step = "", qrUrl = null, note = note, error = error) }
                user.logOff()
                client.disconnect()
            }
            fun requestStats() {
                val req = ClientMsgProtobuf<CMsgClientGetUserStats.Builder>(CMsgClientGetUserStats::class.java, EMsg.ClientGetUserStats)
                req.body.setGameId(OMORI_APP_ID).setSchemaLocalVersion(-1).setCrcStats(0).setSteamIdForUser(steamId64)
                client.send(req)
            }
            fun logOn(account: String, token: String) {
                user.logOn(LogOnDetails(username = account, accessToken = token, shouldRememberPassword = true, loginID = LOGIN_ID))
            }

            client.addHandler(object : ClientMsgHandler() {
                override fun handleMsg(packetMsg: IPacketMsg) {
                    when (packetMsg.msgType) {
                        EMsg.ClientGetUserStatsResponse -> {
                            val r = ClientMsgProtobuf<CMsgClientGetUserStatsResponse.Builder>(CMsgClientGetUserStatsResponse::class.java, packetMsg).body.build()
                            if (r.eresult != EResult.OK.code()) { finish(error = "Steam didn't send OMORI's achievements (result ${r.eresult})."); return }
                            val names = schemaNames(r)
                            val unlocked = unlockedNames(r, names)
                            cacheSchema(r)
                            if (phase == 2) {
                                val confirmed = ids.filter { it in unlocked }.toSet()
                                saveOnSteam(confirmed)
                                val missed = sent.filter { it !in unlocked }
                                if (missed.isEmpty()) finish(note = "Unlocked on Steam: ${sent.joinToString(", ")}.")
                                else finish(error = "Steam took the update but didn't unlock: ${missed.joinToString(", ")}.")
                                return
                            }
                            val byName = names.entries.associate { it.value to it.key }
                            val todo = ids.filter { it in byName && it !in unlocked }
                            val unknown = ids.filter { it !in byName }
                            if (todo.isEmpty()) {
                                saveOnSteam(ids.filter { it in unlocked }.toSet())
                                finish(note = if (unknown.isEmpty()) "Steam is up to date. Your account has ${unlocked.size} of ${names.size}." else "Not in Steam's list (skipped): ${unknown.joinToString(", ")}.")
                                return
                            }
                            // New value per stat = what Steam has now + the new bits.
                            val values = HashMap<Int, Int>()
                            for (id in todo) {
                                val (statId, bit) = byName.getValue(id)
                                if (bit >= 32) continue
                                val current = values[statId] ?: r.statsList.firstOrNull { it.statId == statId }?.statValue
                                    ?: maskFromTimes(r, statId)
                                values[statId] = current or (1 shl bit)
                            }
                            sent = todo
                            update { it.copy(step = "Sending ${todo.size} to Steam…") }
                            val store = ClientMsgProtobuf<CMsgClientStoreUserStats2.Builder>(CMsgClientStoreUserStats2::class.java, EMsg.ClientStoreUserStats2)
                            store.body.setGameId(OMORI_APP_ID).setSettorSteamId(steamId64).setSetteeSteamId(steamId64)
                                .setCrcStats(r.crcStats).setExplicitReset(false)
                            for ((statId, v) in values) store.body.addStats(CMsgClientStoreUserStats2.Stats.newBuilder().setStatId(statId).setStatValue(v))
                            phase = 1
                            client.send(store)
                        }
                        EMsg.ClientStoreUserStatsResponse -> {
                            val s = ClientMsgProtobuf<CMsgClientStoreUserStatsResponse.Builder>(CMsgClientStoreUserStatsResponse::class.java, packetMsg).body.build()
                            if (s.eresult != EResult.OK.code()) { finish(error = "Steam refused the update (result ${s.eresult})."); return }
                            phase = 2
                            requestStats()
                        }
                        else -> {}
                    }
                }
            })

            manager.subscribe(ConnectedCallback::class.java) {
                val l = login
                if (l != null) {
                    update { it.copy(step = if (retries > 0) "Trying another Steam server…" else "Signing in to Steam…") }
                    logOn(l.first, l.second)
                    return@subscribe
                }
                // QR login on its own thread: the polling call blocks until approved or expired.
                Thread {
                    try {
                        val session = client.authentication.beginAuthSessionViaQR(AuthSessionDetails().apply {
                            deviceFriendlyName = "Omori Dual Space"
                            persistentSession = true
                        }).get() ?: error("Steam didn't start a QR login.")
                        update { it.copy(step = "Scan this with the Steam app on your phone, then approve.", qrUrl = session.challengeUrl) }
                        session.challengeUrlChanged = IChallengeUrlChanged { s -> s?.challengeUrl?.let { url -> update { it.copy(qrUrl = url) } } }
                        val res = session.pollingWaitForResult().get()
                        saveLogin(res.accountName, res.refreshToken)
                        login = res.accountName to res.refreshToken
                        update { it.copy(account = res.accountName, step = "Approved. Signing in…", qrUrl = null) }
                        logOn(res.accountName, res.refreshToken)
                    } catch (e: Exception) {
                        // CANCEL or the time limit disconnects, which cancels the wait: the main
                        // loop then says what happened ("CancellationException" was shown, 2026-12-22).
                        val ended = stop || e is java.util.concurrent.CancellationException || e.cause is java.util.concurrent.CancellationException
                        if (!ended) update { it.copy(error = "Sign-in: ${e.message ?: e.javaClass.simpleName}") }
                        client.disconnect()
                    }
                }.start()
            }
            manager.subscribe(LoggedOnCallback::class.java) { cb ->
                if (cb.result != EResult.OK) {
                    // Steam's "try later" answers come from one busy login server (seen 2026-12-13:
                    // ServiceUnavailable while Steam itself was up). Mark that server bad and reconnect:
                    // connect() then picks the next one. At most 2 retries before showing the error.
                    if (cb.result in RETRY_LATER && retries < 2) {
                        client.currentEndpoint?.let { client.servers.tryMark(it, config.protocolTypes, ServerQuality.BAD) }
                        retries++
                        retrying = true
                        update { it.copy(step = "Steam was busy (${cb.result}), trying another server…") }
                        client.disconnect()
                        return@subscribe
                    }
                    if (saved != null && cb.result in setOf(EResult.InvalidPassword, EResult.AccessDenied, EResult.Expired, EResult.Revoked, EResult.InvalidSignature)) {
                        signOut()
                        update { it.copy(error = "Steam signed this device out. Sign in again.") }
                    } else {
                        update { it.copy(error = "Steam refused the sign-in: ${cb.result}") }
                    }
                    client.disconnect()
                    return@subscribe
                }
                val steamId = cb.clientSteamID ?: user.steamID
                if (steamId == null) { finish(error = "Signed in, but Steam sent no account id."); return@subscribe }
                steamId64 = steamId.convertToUInt64()
                update { it.copy(step = "Checking OMORI's achievements…") }
                requestStats()
            }
            manager.subscribe(DisconnectedCallback::class.java) {
                if (retrying && !stop) {
                    retrying = false
                    Thread.sleep(1500L * retries)
                    client.connect()
                } else done = true
            }

            client.connect()
            val deadline = System.currentTimeMillis() + (if (qr) 5 * 60_000 else 60_000)
            while (!done && !stop && System.currentTimeMillis() < deadline) manager.runWaitCallbacks(1000L)
            if (!done) {
                client.disconnect()
                val s = _state.value
                if (s.note == null && s.error == null) update {
                    it.copy(error = when {
                        stop -> "Cancelled."
                        qr && s.account == null -> "The QR code ran out after 5 minutes. Press SIGN IN WITH STEAM for a new one."
                        else -> "Steam didn't answer in time."
                    })
                }
            }
        } catch (e: Throwable) {
            update { it.copy(error = "${e.javaClass.simpleName}: ${e.message}") }
        } finally {
            update { it.copy(running = false, qrUrl = null, step = "") }
        }
    }

    private var filesDir: java.io.File? = null

    /**
     * Keeps Steam's achievement schema (as a JSON tree) and the account's unlock times in the
     * app's private storage, for the achievements list (works offline afterwards).
     */
    private fun cacheSchema(r: CMsgClientGetUserStatsResponse) {
        val dir = filesDir ?: return
        runCatching {
            val kv = KeyValue()
            if (r.hasSchema()) kv.tryReadAsBinary(ByteArrayInputStream(r.schema.toByteArray()))
            fun toJson(k: KeyValue): Any = if (k.children.isEmpty()) (k.value ?: "") else JSONObject().apply { k.children.forEach { c -> put(c.name ?: "", toJson(c)) } }
            val unlocks = JSONObject()
            for (block in r.achievementBlocksList) {
                val o = JSONObject()
                block.unlockTimeList.forEachIndexed { b, t -> if (t != 0) o.put(b.toString(), t.toLong() and 0xFFFFFFFFL) }
                unlocks.put(block.achievementId.toString(), o)
            }
            val out = JSONObject().put("time", System.currentTimeMillis()).put("schema", toJson(kv)).put("unlocks", unlocks)
            java.io.File(dir, "steam_achievements.json").writeText(out.toString(1))
        }
    }

    /** Schema (binary KeyValues): stat id → "bits" → bit → achievement API name. */
    private fun schemaNames(r: CMsgClientGetUserStatsResponse): Map<Pair<Int, Int>, String> {
        val names = HashMap<Pair<Int, Int>, String>()
        val kv = KeyValue()
        if (r.hasSchema()) runCatching { kv.tryReadAsBinary(ByteArrayInputStream(r.schema.toByteArray())) }
        for (stat in kv["stats"].children) {
            val statId = stat.name?.toIntOrNull() ?: continue
            for (bit in stat["bits"].children) {
                val b = bit.name?.toIntOrNull() ?: continue
                bit["name"].value?.let { names[statId to b] = it }
            }
        }
        return names
    }

    private fun unlockedNames(r: CMsgClientGetUserStatsResponse, names: Map<Pair<Int, Int>, String>): Set<String> {
        val unlocked = HashSet<String>()
        for (block in r.achievementBlocksList) {
            block.unlockTimeList.forEachIndexed { b, t -> if (t != 0) names[block.achievementId to b]?.let { unlocked += it } }
        }
        return unlocked
    }

    private fun maskFromTimes(r: CMsgClientGetUserStatsResponse, statId: Int): Int {
        var mask = 0
        r.achievementBlocksList.firstOrNull { it.achievementId == statId }?.unlockTimeList?.forEachIndexed { b, t -> if (t != 0 && b < 32) mask = mask or (1 shl b) }
        return mask
    }
}
