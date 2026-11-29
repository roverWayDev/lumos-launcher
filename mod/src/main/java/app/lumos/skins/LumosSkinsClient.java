package app.lumos.skins;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.fabricmc.api.ClientModInitializer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Lumos Skins: собственный мод лаунчера.
 * 1) Загружает локальные скины из папки -Dlumos.skins.dir (lumos-index.json и <Ник>.png).
 * 2) При наличии -Dlumos.skins.service подтягивает скины друзей из облака Lumos с кешем.
 */
public class LumosSkinsClient implements ClientModInitializer {
    public static final Logger LOG = LoggerFactory.getLogger("lumos-skins");
    /** Держим ссылку на текстуры, иначе GL-ресурс может быть выгружен сборщиком. */
    public static final Map<String, Object> KEEP_ALIVE = new ConcurrentHashMap<>();
    private static volatile Map<String, Entry> index = Map.of();
    private static volatile long indexModifiedMs = -1;
    private static final Map<String, RemoteEntry> REMOTE_CACHE = new ConcurrentHashMap<>();
    private static final Set<String> IN_FLIGHT = ConcurrentHashMap.newKeySet();
    private static final HttpClient HTTP = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(6))
        .followRedirects(HttpClient.Redirect.NORMAL)
        .build();

    public record Entry(String file, String model) {}
    public record RemoteEntry(Path png, String model, long expiresAtMs) {}

    public static void reloadIndex() {
        Path dir = skinsDir();
        if (dir == null) return;
        try {
            Path indexFile = dir.resolve("lumos-index.json");
            if (!Files.isRegularFile(indexFile)) { index = Map.of(); indexModifiedMs = -1; return; }
            long mod = Files.getLastModifiedTime(indexFile).toMillis();
            if (mod == indexModifiedMs) return;
            JsonObject root;
            try (var reader = Files.newBufferedReader(indexFile)) {
                root = JsonParser.parseReader(reader).getAsJsonObject();
            }
            Map<String, Entry> next = new ConcurrentHashMap<>();
            for (var e : root.entrySet()) {
                var o = e.getValue().getAsJsonObject();
                next.put(e.getKey().toLowerCase(), new Entry(
                    o.has("file") ? o.get("file").getAsString() : "",
                    o.has("model") ? o.get("model").getAsString() : "default"));
            }
            index = next;
            indexModifiedMs = mod;
        } catch (Exception e) {
            LOG.debug("Индекс скинов не прочитан: {}", e.toString());
        }
    }

    public static Path skinFor(String nickname) {
        reloadIndex();
        Path dir = skinsDir();
        if (dir == null || nickname == null || nickname.isBlank()) return null;
        Entry e = index.get(nickname.toLowerCase());
        if (e != null && !e.file().isBlank()) {
            Path p = dir.resolve(e.file());
            if (Files.isRegularFile(p)) return p;
        }
        Path direct = dir.resolve(nickname + ".png");
        if (Files.isRegularFile(direct)) return direct;
        return skinForDirect(nickname);
    }

    public static String modelFor(String nickname, Path png, String fallback) {
        if (nickname != null) {
            Entry e = index.get(nickname.toLowerCase());
            if (e != null && !e.model().isBlank()) return e.model();
        }
        return modelSidecar(png, fallback);
    }

    public static Path skinsDir() {
        String dir = System.getProperty("lumos.skins.dir", "");
        if (dir.isBlank()) return null;
        return Path.of(dir);
    }

    public static String serviceRoot() {
        String root = System.getProperty("lumos.skins.service", "").trim();
        if (root.isBlank() || !root.startsWith("https://")) return null;
        return root.replaceAll("/+$", "");
    }

    public static RemoteEntry cachedRemote(String nickname) {
        if (nickname == null || nickname.isBlank()) return null;
        RemoteEntry entry = REMOTE_CACHE.get(nickname.toLowerCase());
        if (entry != null && entry.expiresAtMs() > System.currentTimeMillis()) {
            if (entry.png() == null || Files.isRegularFile(entry.png())) return entry;
        }
        return null;
    }

    public static void fetchRemoteAsync(String nickname, java.util.function.Consumer<RemoteEntry> onReady) {
        String root = serviceRoot();
        Path dir = skinsDir();
        if (dir == null || nickname == null || !nickname.matches("[A-Za-z0-9_]{3,16}")) return;
        String key = nickname.toLowerCase();
        if (!IN_FLIGHT.add(key)) return;
        CompletableFuture.runAsync(() -> {
            try {
                String encoded = URLEncoder.encode(nickname, StandardCharsets.UTF_8);
                RemoteEntry resolved = null;
                if (root != null) {
                    resolved = fetchFromLumosCloud(root, encoded, dir, key);
                }
                if (resolved == null) {
                    resolved = fetchFromMojang(encoded, dir, key);
                }
                if (resolved == null) {
                    resolved = fetchFromElyBy(encoded, dir, key);
                }
                if (resolved == null) {
                    REMOTE_CACHE.put(key, new RemoteEntry(null, "default", System.currentTimeMillis() + 60_000));
                    return;
                }
                REMOTE_CACHE.put(key, resolved);
                onReady.accept(resolved);
            } catch (Exception e) {
                LOG.debug("Удалённый скин {} не загружен: {}", nickname, e.toString());
            } finally {
                IN_FLIGHT.remove(key);
            }
        });
    }

    private static RemoteEntry fetchFromLumosCloud(String root, String encoded, Path dir, String key) {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(root + "/" + encoded + ".json")).timeout(Duration.ofSeconds(6)).GET().build();
            HttpResponse<String> res = HTTP.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (res.statusCode() != 200) return null;
            JsonObject json = JsonParser.parseString(res.body()).getAsJsonObject();
            if (!json.has("textures") || !json.get("textures").isJsonObject()) return null;
            JsonObject textures = json.getAsJsonObject("textures");
            String model = textures.has("slim") ? "slim" : textures.has("default") ? "default" : null;
            if (model == null) return null;
            String rel = textures.get(model).getAsString();
            if (rel.isBlank() || rel.contains("..")) return null;
            return saveRemoteBytes(URI.create(root + "/textures/" + rel), model, dir, key);
        } catch (Exception ignored) {
            return null;
        }
    }

    private static RemoteEntry fetchFromMojang(String encoded, Path dir, String key) {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.mojang.com/users/profiles/minecraft/" + encoded)).timeout(Duration.ofSeconds(6)).GET().build();
            HttpResponse<String> res = HTTP.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (res.statusCode() != 200) return null;
            String uuid = JsonParser.parseString(res.body()).getAsJsonObject().get("id").getAsString();
            HttpRequest sessReq = HttpRequest.newBuilder(URI.create("https://sessionserver.mojang.com/session/minecraft/profile/" + uuid)).timeout(Duration.ofSeconds(6)).GET().build();
            HttpResponse<String> sessRes = HTTP.send(sessReq, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (sessRes.statusCode() != 200) return null;
            JsonObject sessJson = JsonParser.parseString(sessRes.body()).getAsJsonObject();
            String val = sessJson.getAsJsonArray("properties").get(0).getAsJsonObject().get("value").getAsString();
            String decoded = new String(java.util.Base64.getDecoder().decode(val), StandardCharsets.UTF_8);
            JsonObject skinObj = JsonParser.parseString(decoded).getAsJsonObject().getAsJsonObject("textures").getAsJsonObject("SKIN");
            String skinUrl = skinObj.get("url").getAsString().replace("http://", "https://");
            String model = skinObj.has("metadata") && "slim".equals(skinObj.getAsJsonObject("metadata").get("model").getAsString()) ? "slim" : "default";
            return saveRemoteBytes(URI.create(skinUrl), model, dir, key);
        } catch (Exception ignored) {
            return null;
        }
    }

    private static RemoteEntry fetchFromElyBy(String encoded, Path dir, String key) {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create("https://skinsystem.ely.by/textures/" + encoded)).timeout(Duration.ofSeconds(6)).GET().build();
            HttpResponse<String> res = HTTP.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (res.statusCode() != 200) return null;
            JsonObject obj = JsonParser.parseString(res.body()).getAsJsonObject();
            if (!obj.has("SKIN")) return null;
            JsonObject skinObj = obj.getAsJsonObject("SKIN");
            String skinUrl = skinObj.get("url").getAsString().replace("http://", "https://");
            String model = skinObj.has("metadata") && "slim".equals(skinObj.getAsJsonObject("metadata").get("model").getAsString()) ? "slim" : "default";
            return saveRemoteBytes(URI.create(skinUrl), model, dir, key);
        } catch (Exception ignored) {
            return null;
        }
    }

    private static RemoteEntry saveRemoteBytes(URI uri, String model, Path dir, String key) throws Exception {
        HttpRequest texReq = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(8)).GET().build();
        HttpResponse<byte[]> texRes = HTTP.send(texReq, HttpResponse.BodyHandlers.ofByteArray());
        byte[] bytes = texRes.body();
        if (texRes.statusCode() != 200 || !isPng(bytes) || bytes.length > 2 * 1024 * 1024) return null;
        Path cacheDir = dir.resolve("remote-cache");
        Files.createDirectories(cacheDir);
        Path png = cacheDir.resolve(key + ".png");
        Files.write(png, bytes);
        Files.writeString(cacheDir.resolve(key + ".json"), "{\"model\":\"" + model + "\"}");
        return new RemoteEntry(png, model, System.currentTimeMillis() + 180_000);
    }

    private static boolean isPng(byte[] bytes) {
        return bytes != null && bytes.length >= 24
            && bytes[0] == (byte) 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47;
    }

    public static Path skinForDirect(String nickname) {
        Path dir = skinsDir();
        if (dir == null || nickname == null || nickname.isBlank()) return null;
        try {
            if (!Files.isDirectory(dir)) return null;
            try (var stream = Files.list(dir)) {
                return stream
                    .filter(p -> p.getFileName().toString().equalsIgnoreCase(nickname + ".png"))
                    .findFirst()
                    .orElse(null);
            }
        } catch (IOException e) {
            LOG.debug("Не удалось прочитать папку скинов: {}", e.toString());
            return null;
        }
    }

    private static String modelSidecar(Path png, String fallback) {
        Path sidecar = png.resolveSibling(png.getFileName().toString().replaceFirst("\\.png$", ".json"));
        try {
            if (Files.isRegularFile(sidecar)) {
                String json = Files.readString(sidecar);
                if (json.contains("slim")) return "slim";
                if (json.contains("default")) return "default";
            }
        } catch (IOException ignored) {
        }
        return fallback;
    }

    @Override
    public void onInitializeClient() {
        Path dir = skinsDir();
        reloadIndex();
        LOG.info("Lumos Skins готов; папка: {}, сервис: {}",
            dir == null ? "не задана" : dir,
            serviceRoot() == null ? "только локально" : serviceRoot());
    }
}
