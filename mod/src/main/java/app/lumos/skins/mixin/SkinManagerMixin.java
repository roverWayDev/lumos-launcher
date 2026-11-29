package app.lumos.skins.mixin;

import app.lumos.skins.LumosSkinsClient;
import com.mojang.authlib.GameProfile;
import com.mojang.authlib.minecraft.MinecraftProfileTexture;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.texture.NativeImage;
import net.minecraft.client.texture.NativeImageBackedTexture;
import net.minecraft.client.texture.PlayerSkinProvider;
import net.minecraft.client.texture.TextureManager;
import net.minecraft.util.Identifier;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Collections;
import java.util.Map;

/**
 * Перехват загрузки скинов:
 * 1) Локальный файл из LumosSkinsClient.
 * 2) Кешированный или удалённый скин из облачного сервиса Lumos.
 */
@Mixin(PlayerSkinProvider.class)
public class SkinManagerMixin {
    @Shadow @Final private TextureManager textureManager;

    @Inject(
        method = "loadSkin(Lcom/mojang/authlib/GameProfile;Lnet/minecraft/client/texture/PlayerSkinProvider$SkinTextureAvailableCallback;Z)V",
        at = @At("HEAD"),
        cancellable = true
    )
    private void lumos$loadLocalSkin(GameProfile profile, PlayerSkinProvider.SkinTextureAvailableCallback callback, boolean requireSecure, CallbackInfo ci) {
        if (profile == null || profile.getName() == null || profile.getId() == null) return;
        Path local = LumosSkinsClient.skinFor(profile.getName());
        if (local != null) {
            String model = LumosSkinsClient.modelFor(profile.getName(), local, "default");
            if (lumos$applyPng(profile, callback, local, model, "local")) {
                ci.cancel();
                return;
            }
        }

        LumosSkinsClient.RemoteEntry cached = LumosSkinsClient.cachedRemote(profile.getName());
        if (cached != null) {
            if (cached.png() != null && lumos$applyPng(profile, callback, cached.png(), cached.model(), "cloud")) {
                ci.cancel();
            }
            return;
        }

        LumosSkinsClient.fetchRemoteAsync(profile.getName(), entry -> {
            if (entry.png() == null) return;
            MinecraftClient.getInstance().execute(() ->
                lumos$applyPng(profile, callback, entry.png(), entry.model(), "cloud"));
        });
    }

    private boolean lumos$applyPng(GameProfile profile, PlayerSkinProvider.SkinTextureAvailableCallback callback, Path png, String model, String scope) {
        try (var in = Files.newInputStream(png)) {
            NativeImage image = NativeImage.read(in);
            NativeImageBackedTexture texture = new NativeImageBackedTexture(image);
            long stamp = Files.getLastModifiedTime(png).toMillis();
            Identifier id = new Identifier("lumosskins", scope + "/" + profile.getId().toString().replace('-', '_') + "_" + stamp);
            this.textureManager.registerTexture(id, texture);
            LumosSkinsClient.KEEP_ALIVE.put(id.toString(), texture);
            Map<String, String> metadata = "slim".equals(model) ? Map.of("model", "slim") : Collections.emptyMap();
            callback.onSkinTextureAvailable(MinecraftProfileTexture.Type.SKIN, id, new MinecraftProfileTexture("", metadata));
            LumosSkinsClient.LOG.debug("Скин Lumos ({}) применён для {}", scope, profile.getName());
            return true;
        } catch (Exception e) {
            LumosSkinsClient.LOG.debug("Не удалось загрузить скин {}: {}", profile.getName(), e.toString());
            return false;
        }
    }
}
