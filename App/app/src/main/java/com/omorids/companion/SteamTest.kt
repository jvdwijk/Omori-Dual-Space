package com.omorids.companion

import `in`.dragonbra.javasteam.base.ClientMsgProtobuf
import `in`.dragonbra.javasteam.base.IPacketMsg
import `in`.dragonbra.javasteam.enums.EMsg
import `in`.dragonbra.javasteam.enums.EResult
import `in`.dragonbra.javasteam.protobufs.steamclient.SteammessagesClientserverUserstats.CMsgClientGetUserStats
import `in`.dragonbra.javasteam.protobufs.steamclient.SteammessagesClientserverUserstats.CMsgClientGetUserStatsResponse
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

    fun start() {
        if (_state.value.running) return
        stop = false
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

            // Our own handler for the one reply we ask for.
            client.addHandler(object : ClientMsgHandler() {
                override fun handleMsg(packetMsg: IPacketMsg) {
                    if (packetMsg.msgType != EMsg.ClientGetUserStatsResponse) return
                    val msg = ClientMsgProtobuf<CMsgClientGetUserStatsResponse.Builder>(CMsgClientGetUserStatsResponse::class.java, packetMsg)
                    update { it.copy(step = "Done.", result = describe(account, msg.body.build()), qrUrl = null) }
                    user.logOff()
                    client.disconnect()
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
                val req = ClientMsgProtobuf<CMsgClientGetUserStats.Builder>(CMsgClientGetUserStats::class.java, EMsg.ClientGetUserStats)
                req.body.setGameId(OMORI_APP_ID).setSchemaLocalVersion(-1).setCrcStats(0).setSteamIdForUser(steamId.convertToUInt64())
                client.send(req)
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
        val unlocked = mutableListOf<String>()
        for (block in r.achievementBlocksList) {
            block.unlockTimeList.forEachIndexed { b, t -> if (t != 0) unlocked += names[block.achievementId to b] ?: "#${block.achievementId}/$b" }
        }
        return "Logged in as $account. Steam answered (result ${r.eresult}). OMORI achievements in Steam's list: ${names.size}. " +
            "Unlocked on your account: ${unlocked.size}" + (if (unlocked.isNotEmpty()) " (${unlocked.sorted().joinToString(", ")})" else "") + "."
    }
}
