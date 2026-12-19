package app.baixai

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Usa saídas reais do `yt-dlp -J` (pasta resources) para checar a leitura das qualidades. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], application = android.app.Application::class)
class EngineTest {
    private fun fixture(name: String) = JSONObject(javaClass.classLoader!!.getResource(name)!!.readText())

    @Test fun twitter() {
        val info = Engine.parseInfo("https://x.com/a/status/1", fixture("twitter.json"))
        assertEquals("X", info.site)
        assertEquals(listOf("1080", "720", "360", "audio"), info.qualities.map { it.id })
        assertEquals(2, info.qualities.first().streams)
        assertNull(info.entries)
        assertTrue(info.title.startsWith("SpaceX"))
    }

    @Test fun tiktokVerticalCountsAsShortSide() {
        val info = Engine.parseInfo("https://tiktok.com/x", fixture("tiktok.json"))
        assertEquals("TikTok", info.site)
        assertEquals("720", info.qualities.first().id)
        assertEquals("audio", info.qualities.last().id)
    }

    @Test fun archive() {
        val info = Engine.parseInfo("https://archive.org/x", fixture("archive.json"))
        assertTrue(info.qualities.any { it.id == "720" })
    }

    @Test fun playlistWithSeveralVideos() {
        val one = fixture("twitter.json")
        val two = fixture("tiktok.json")
        val root = JSONObject().put("_type", "playlist").put("title", "Post com vídeos")
            .put("entries", JSONArray().put(one).put(two))
        val info = Engine.parseInfo("https://x.com/a/status/2", root)
        assertEquals(2, info.entries!!.size)
        assertEquals("Post com vídeos", info.title)
        assertEquals("1080", info.qualities.first().id)
    }

    @Test fun liveIsRejected() {
        val live = fixture("tiktok.json").put("is_live", true)
        try { Engine.parseInfo("u", live); throw AssertionError("deveria falhar") } catch (e: UserError) {
            assertTrue(e.message!!.contains("ao vivo"))
        }
    }

    @Test fun extractUrlFromSharedText() {
        assertEquals("https://x.com/a/status/1?s=20", Engine.extractUrl("Olha isso https://x.com/a/status/1?s=20 kkk"))
        assertEquals("https://youtu.be/abc", Engine.extractUrl("(https://youtu.be/abc)."))
        assertEquals("https://vm.tiktok.com/ZM123/", Engine.extractUrl("vm.tiktok.com/ZM123/"))
        assertNull(Engine.extractUrl("sem link aqui"))
    }

    @Test fun progressLines() {
        val p = Engine.parseProgress("[download]  45.3% of ~  12.34MiB at    1.20MiB/s ETA 00:10 (frag 3/38)")!!
        assertEquals(45.3f, p.percent, 0.01f)
        assertEquals("12.34 MB", p.size)
        assertEquals("1.20 MB/s", p.speed)
        val hls = Engine.parseProgress("[download]   2.6% of ~  33.32KiB at      0.00B/s ETA Unknown (frag 0/38)")!!
        assertEquals(2.6f, hls.percent, 0.01f)
        assertNull(hls.speed)
        assertEquals(100f, Engine.parseProgress("[download] 100% of    1.77MiB in 00:00:01 at 934.93KiB/s")!!.percent)
        assertNull(Engine.parseProgress("[download] Destination: media.f1.mp4"))
    }

    @Test fun friendlyErrors() {
        assertEquals("Este vídeo é privado.", Engine.friendlyError("ERROR: [youtube] x: Private video. Sign in"))
        assertTrue(Engine.friendlyError("ERROR: Unsupported URL: https://a.b").contains("Não encontrei"))
        assertTrue(Engine.friendlyError("ERROR: something weird happened").startsWith("Não consegui baixar: something weird"))
    }

    @Test fun forbiddenDetection() {
        assertTrue(Engine.isForbidden("ERROR: unable to download video data: HTTP Error 403: Forbidden"))
        assertTrue(Engine.isForbidden("ERROR: fragment 1 not found ... HTTP Error 403"))
        assertFalse(Engine.isForbidden("ERROR: HTTP Error 404: Not Found"))
        assertTrue(Engine.friendlyError("ERROR: HTTP Error 403: Forbidden").contains("erro 403"))
    }

    @Test fun retryAttemptsChangeTheRequest() {
        val url = "https://site.com/video/1"
        val a0 = Engine.downloadRequest(url, "720", true, null, "/o", 0).buildCommand()
        val a1 = Engine.downloadRequest(url, "720", true, null, "/o", 1).buildCommand()
        val a2 = Engine.downloadRequest(url, "720", true, null, "/o", 2).buildCommand()
        assertFalse(a0.contains("--referer"))
        assertEquals("4", a0[a0.indexOf("-N") + 1])
        assertTrue(a1.containsAll(listOf("--force-ipv4", "--referer", url, "--http-chunk-size", "10M")))
        assertEquals("1", a1[a1.indexOf("-N") + 1])
        assertFalse(a1.contains("--user-agent"))
        assertTrue(a2.contains("--user-agent") && a2[a2.indexOf("--user-agent") + 1].contains("Mobile"))

        val yt = "https://www.youtube.com/watch?v=abc"
        val y1 = Engine.downloadRequest(yt, "1080", true, null, "/o", 1).buildCommand()
        val y2 = Engine.downloadRequest(yt, "1080", true, null, "/o", 2).buildCommand()
        assertTrue(y1.contains("youtube:player_client=tv,mweb,web_safari"))
        assertTrue(y2.contains("youtube:player_client=default,android_vr,tv_simply"))
        assertFalse(y2.contains("--user-agent"))  // trocar o UA quebra o YouTube
        assertFalse(y2.contains("--referer"))
    }

    @Test fun downloadCommand() {
        val cmd = Engine.downloadRequest("https://x.com/a", "1080", true, null, "/tmp/o").buildCommand()
        assertTrue(cmd.containsAll(listOf("-S", "res:1080,vcodec:h264,acodec:aac", "--merge-output-format", "mp4", "--no-playlist")))
        val audio = Engine.downloadRequest("https://x.com/a", "audio", true, 2, "/tmp/o").buildCommand()
        assertTrue(audio.containsAll(listOf("-x", "--audio-format", "m4a", "--playlist-items", "2")))
        assertFalse(audio.contains("--no-playlist"))
        assertNotNull(cmd.firstOrNull { it.startsWith("bv*[format_note!*=watermark]") })
    }
}
