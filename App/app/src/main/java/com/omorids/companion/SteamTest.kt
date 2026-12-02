package com.omorids.companion

import `in`.dragonbra.javasteam.base.ClientMsgProtobuf
import `in`.dragonbra.javasteam.base.IPacketMsg
import `in`.dragonbra.javasteam.enums.EMsg
import `in`.dragonbra.javasteam.enums.EResult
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
import `in`.dragonbra.javasteam.types.KeyValue
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import java.io.ByteArrayInputStream

/**
 * READ-ONLY feasibility test (PLAN 11.9, "Steam without DroidDeck"): can the app log in to Steam
 * itself (QR code, approved in the Steam phone app) and read OMORI's achievements?
 * It sends exactly one request (ClientGetUserStats for app 1150690) and never a store message.
 * The login token lives only in memory for this test and is dropped when it ends.
 */
object SteamTest {
    private const val OMORI_APP_ID = 1150690L

    data class State(
        val step: String = "",
        val qrUrl: String? = null,
        val result: String? = null,
        val error: String? = null,
        val running: Boolean = false,
    )

    private val _state = MutableStateFlow(State())
    val state: StateFlow<State> = _state
    @Volatile private var stop = false

    /** Write test target: must already be unlocked on the account, so a store can't change anything. */
    private const val WRITE_TEST_ACH = "ALT_F4"
    @Volatile private var writeTest = false

    fun start(writeTest: Boolean = false) {
        if (_state.value.running) return
        stop = false
        this.writeTest = writeTest
        _state.value = State(step = "Connecting to Steam…", running = true)
        Thread({ run() }, "steam-test").apply { isDaemon = true }.start()
    }

    fun cancel() { stop = true }

    private fun update(f: (State) -> State) { _state.value = f(_state.value) }

    private fun run() {
        var done = false
        try {
            val client = SteamClient(SteamConfiguration.createDefault())
            val manager = CallbackManager(client)
            val user = client.getHandler(SteamUser::class.java)!!
            var account = ""
            var steamId64 = 0L
            var phase = 0 // 0 = first read, 1 = store sent, 2 = re-read after the store
            var before: CMsgClientGetUserStatsResponse? = null
            var storeNote = ""

            fun finish(result: String? = null, error: String? = null) {
                update { it.copy(step = "Done.", result = result, error = error, qrUrl = null) }
                user.logOff()
                client.disconnect()
            }
            fun requestStats() {
                val req = ClientMsgProtobuf<CMsgClientGetUserStats.Builder>(CMsgClientGetUserStats::class.java, EMsg.ClientGetUserStats)
                req.body.setGameId(OMORI_APP_ID).setSchemaLocalVersion(-1).setCrcStats(0).setSteamIdForUser(steamId64)
                client.send(req)
            }

            // Our own handler for the replies we ask for.
            client.addHandler(object : ClientMsgHandler() {
                override fun handleMsg(packetMsg: IPacketMsg) {
                    when (packetMsg.msgType) {
                        EMsg.ClientGetUserStatsResponse -> {
                            val r = ClientMsgProtobuf<CMsgClientGetUserStatsResponse.Builder>(CMsgClientGetUserStatsResponse::class.java, packetMsg).body.build()
                            if (!writeTest) { finish(describe(account, r)); return }
                            if (phase == 0) {
                                before = r
                                val plan = storePlan(r)
                                if (plan.error != null) { finish(describe(account, r), "Write test NOT sent: ${plan.error}"); return }
                                update { it.copy(step = "Sending $WRITE_TEST_ACH (already unlocked) back to Steam…") }
                                val store = ClientMsgProtobuf<CMsgClientStoreUserStats2.Builder>(CMsgClientStoreUserStats2::class.java, EMsg.ClientStoreUserStats2)
                                store.body.setGameId(OMORI_APP_ID).setSettorSteamId(steamId64).setSetteeSteamId(steamId64)
                                    .setCrcStats(r.crcStats).setExplicitReset(false)
                                    .addStats(CMsgClientStoreUserStats2.Stats.newBuilder().setStatId(plan.statId).setStatValue(plan.value))
                                storeNote = "Sent stat ${plan.statId} = ${plan.value} (bit ${plan.bit} = $WRITE_TEST_ACH, crc ${r.crcStats})."
                                phase = 1
                                client.send(store)
                            } else if (phase == 2) {
                                finish(compare(account, before!!, r, storeNote))
                            }
                        }
                        EMsg.ClientStoreUserStatsResponse -> {
                            val s = ClientMsgProtobuf<CMsgClientStoreUserStatsResponse.Builder>(CMsgClientStoreUserStatsResponse::class.java, packetMsg).body.build()
                            storeNote += " Steam's reply: result ${s.eresult} (${EResult.from(s.eresult)}), failed validation: ${s.statsFailedValidationCount}, out of date: ${s.statsOutOfDate}."
                            update { it.copy(step = "Steam answered the write. Reading again to compare…") }
                            phase = 2
                            requestStats()
                        }
                        else -> {}
                    }
                }
            })

            manager.subscribe(ConnectedCallback::class.java) {
                // QR login on its own thread: the polling call blocks until approved or expired.
                Thread {
                    try {
                        val session = client.authentication.beginAuthSessionViaQR(AuthSessionDetails().apply {
                            deviceFriendlyName = "Omori Dual Space (test)"
                            persistentSession = false
                        }) ?: error("Steam didn't start a QR login.")
                        update { it.copy(step = "Scan this with the Steam app on your phone, then approve.", qrUrl = session.challengeUrl) }
                        session.challengeUrlChanged = IChallengeUrlChanged { s -> s?.challengeUrl?.let { url -> update { it.copy(qrUrl = url) } } }
                        val res = session.pollingWaitForResultCompat().get()
                        account = res.accountName
                        update { it.copy(step = "Approved. Logging in…", qrUrl = null) }
                        user.logOn(LogOnDetails(username = res.accountName, accessToken = res.refreshToken, shouldRememberPassword = false))
                    } catch (e: Exception) {
                        update { it.copy(error = "Login: ${e.message ?: e.javaClass.simpleName}") }
                        client.disconnect()
                    }
                }.start()
            }
            manager.subscribe(LoggedOnCallback::class.java) { cb ->
                if (cb.result != EResult.OK) {
                    update { it.copy(error = "Steam refused the login: ${cb.result}") }
                    client.disconnect()
                    return@subscribe
                }
                val steamId = cb.clientSteamID ?: user.steamID
                if (steamId == null) {
                    update { it.copy(error = "Logged in, but Steam sent no account id.") }
                    client.disconnect()
                    return@subscribe
                }
                update { it.copy(step = "Logged in. Reading OMORI's achievements…") }
                steamId64 = steamId.convertToUInt64()
                requestStats()
            }
            manager.subscribe(DisconnectedCallback::class.java) { done = true }

            client.connect()
            val deadline = System.currentTimeMillis() + 5 * 60_000
            while (!done && !stop && System.currentTimeMillis() < deadline) manager.runWaitCallbacks(1000L)
            if (!done) {
                client.disconnect()
                if (_state.value.result == null && _state.value.error == null) update { it.copy(error = if (stop) "Cancelled." else "Timed out.") }
            }
        } catch (e: Throwable) {
            update { it.copy(error = "${e.javaClass.simpleName}: ${e.message}") }
        } finally {
            update { it.copy(running = false, qrUrl = null) }
        }
    }

    /**
     * The schema (binary KeyValues) maps stat id → "bits" → bit → achievement API name; each
     * achievement block = one stat id with an unlock time per bit (0 = locked).
     */
    private fun describe(account: String, r: CMsgClientGetUserStatsResponse): String {
        val names = schemaNames(r)
        val unlocked = unlockedNames(r, names)
        return "Logged in as $account. Steam answered (result ${r.eresult}). OMORI achievements in Steam's list: ${names.size}. " +
            "Unlocked on your account: ${unlocked.size}" + (if (unlocked.isNotEmpty()) " (${unlocked.sorted().joinToString(", ")})" else "") + "."
    }

    private fun schemaNames(r: CMsgClientGetUserStatsResponse): Map<Pair<Int, Int>, String> {
        val names = HashMap<Pair<Int, Int>, String>()
        val kv = KeyValue()
        if (r.hasSchema()) runCatching { kv.tryReadAsBinary(ByteArrayInputStream(r.schema.toByteArray())) }
        for (stat in kv["stats"].children) {
            val statId = stat.name.toIntOrNull() ?: continue
            for (bit in stat["bits"].children) {
                val b = bit.name.toIntOrNull() ?: continue
                bit["name"].value?.let { names[statId to b] = it }
            }
        }
        return names
    }

    private fun unlockedNames(r: CMsgClientGetUserStatsResponse, names: Map<Pair<Int, Int>, String>): List<String> {
        val unlocked = mutableListOf<String>()
        for (block in r.achievementBlocksList) {
            block.unlockTimeList.forEachIndexed { b, t -> if (t != 0) unlocked += names[block.achievementId to b] ?: "#${block.achievementId}/$b" }
        }
        return unlocked
    }

    private class StorePlan(val statId: Int = 0, val bit: Int = 0, val value: Int = 0, val error: String? = null)

    /**
     * The value to send = the stat's CURRENT bitmask, built only from bits already unlocked, so
     * the store can't unlock anything new. Refuses if the target isn't unlocked, or if Steam's own
     * stored value for that stat disagrees with the unlock list.
     */
    private fun storePlan(r: CMsgClientGetUserStatsResponse): StorePlan {
        val names = schemaNames(r)
        val key = names.entries.firstOrNull { it.value == WRITE_TEST_ACH }?.key
            ?: return StorePlan(error = "$WRITE_TEST_ACH isn't in Steam's list.")
        val (statId, bit) = key
        val block = r.achievementBlocksList.firstOrNull { it.achievementId == statId }
            ?: return StorePlan(error = "no unlock data for stat $statId.")
        if (block.unlockTimeList.getOrNull(bit)?.let { it != 0 } != true)
            return StorePlan(error = "$WRITE_TEST_ACH isn't unlocked on this account, so nothing was sent.")
        var mask = 0
        block.unlockTimeList.forEachIndexed { b, t -> if (t != 0 && b < 32) mask = mask or (1 shl b) }
        val stored = r.statsList.firstOrNull { it.statId == statId }?.statValue
        if (stored != null && stored != mask)
            return StorePlan(error = "Steam's stored value for stat $statId ($stored) doesn't match the unlock list ($mask).")
        return StorePlan(statId, bit, mask)
    }

    private fun compare(account: String, a: CMsgClientGetUserStatsResponse, b: CMsgClientGetUserStatsResponse, storeNote: String): String {
        val names = schemaNames(a)
        val ua = unlockedNames(a, names).toSet()
        val ub = unlockedNames(b, names).toSet()
        val key = names.entries.first { it.value == WRITE_TEST_ACH }.key
        fun time(r: CMsgClientGetUserStatsResponse) = r.achievementBlocksList.firstOrNull { it.achievementId == key.first }?.unlockTimeList?.getOrNull(key.second)
        val same = ua == ub
        return "Logged in as $account. $storeNote Before: ${ua.size} unlocked, after: ${ub.size}" +
            (if (same) " (same list)." else " (CHANGED: +${(ub - ua).joinToString()} -${(ua - ub).joinToString()}).") +
            " $WRITE_TEST_ACH unlock time before ${time(a)}, after ${time(b)}. crc before ${a.crcStats}, after ${b.crcStats}."
    }
}
