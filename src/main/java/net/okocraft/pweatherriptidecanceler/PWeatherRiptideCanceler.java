package net.okocraft.pweatherriptidecanceler;

import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.levelgen.Heightmap;
import org.bukkit.Material;
import org.bukkit.craftbukkit.CraftWorld;
import org.bukkit.craftbukkit.entity.CraftPlayer;
import org.bukkit.craftbukkit.util.CraftLocation;
import org.bukkit.enchantments.Enchantment;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.PlayerInventory;
import org.bukkit.plugin.java.JavaPlugin;

import java.lang.invoke.MethodHandles;
import java.lang.invoke.VarHandle;

public final class PWeatherRiptideCanceler extends JavaPlugin implements Listener {

    private static final VarHandle PLUGIN_RAIN_POSITION = getPluginRainPositionHandle();

    @Override
    public void onEnable() {
        getServer().getPluginManager().registerEvents(this, this);
    }

    @EventHandler
    private void onPlayerInteract(PlayerInteractEvent event) {
        // Riptide starts when the item is used, not when the player swings or punches.
        if (!event.getAction().isRightClick()) {
            return;
        }

        handlePlayerUseTrident(event.getPlayer(), event.getHand());
    }

    private void handlePlayerUseTrident(Player player, EquipmentSlot hand) {
        if (hand != EquipmentSlot.HAND && hand != EquipmentSlot.OFF_HAND) {
            return;
        }

        ItemStack trident = player.getInventory().getItem(hand);
        if (trident.getType() != Material.TRIDENT) {
            return;
        }

        int riptide = trident.getEnchantmentLevel(Enchantment.RIPTIDE);
        if (riptide == 0 || player.isInWater()) {
            return;
        }

        if (!(player.getWorld() instanceof CraftWorld craftWorld)) {
            return;
        }

        Level level = craftWorld.getHandle();
        BlockPos pos1 = CraftLocation.toBlockPos(player.getLocation());
        BlockPos pos2 = new BlockPos(pos1.getX(), (int) Math.floor(player.getBoundingBox().getMaxY()), pos1.getZ());

        if (!isRainingAtForClient(player, level, pos1, pos2) || isRainingAtForServer(level, pos1, pos2)) {
            return;
        }

        if (hand == EquipmentSlot.OFF_HAND) {
            PlayerInventory inv = player.getInventory();
            ItemStack mainHandItem = inv.getItemInMainHand();
            ItemStack offHandItem = inv.getItemInOffHand();
            inv.setItemInMainHand(offHandItem);
            inv.setItemInOffHand(null);
            boolean dropped = player.dropItem(true);
            inv.setItemInMainHand(mainHandItem);
            if (!dropped) {
                // Another plugin cancelled the drop, and the server has put the item back in the main hand.
                inv.setItemInOffHand(offHandItem);
            }
        } else {
            player.dropItem(true);
        }

        player.updateInventory();
    }

    public boolean isRainingAtForServer(Level level, BlockPos pos1, BlockPos pos2) {
        return level.isRainingAt(pos1) || level.isRainingAt(pos2);
    }

    // See: net.minecraft.world.level.Level#isRainingAt
    public boolean isRainingAtForClient(Player client, Level level, BlockPos pos1, BlockPos pos2) {
        return precipitationAtForClient(client, level, pos1) == Biome.Precipitation.RAIN ||
               precipitationAtForClient(client, level, pos2) == Biome.Precipitation.RAIN;
    }

    // See: net.minecraft.world.level.Level#precipitationAt
    public Biome.Precipitation precipitationAtForClient(Player client, Level level, BlockPos pos) {
        if (!isRainingForClient(client, level)) {
            return Biome.Precipitation.NONE;
        } else if (!level.canSeeSky(pos)) {
            return Biome.Precipitation.NONE;
        } else if (level.getHeightmapPos(Heightmap.Types.MOTION_BLOCKING, pos).getY() > pos.getY()) {
            return Biome.Precipitation.NONE;
        } else {
            Biome biome = level.getBiome(pos).value();
            return biome.getPrecipitationAt(pos, level.getSeaLevel());
        }
    }

    // See: net.minecraft.world.level.Level#isRaining
    private boolean isRainingForClient(Player client, Level level) {
        return level.canHaveWeather() && getRainLevelForClient(client, level) > 0.2;
    }

    private float getRainLevelForClient(Player client, Level level) {
        if (client.getPlayerWeather() == null || !(client instanceof CraftPlayer craftPlayer)) {
            return level.getRainLevel(1.0F);
        }

        return (float) PLUGIN_RAIN_POSITION.get(craftPlayer.getHandle());
    }

    private static VarHandle getPluginRainPositionHandle() {
        try {
            MethodHandles.Lookup lookup = MethodHandles.privateLookupIn(ServerPlayer.class, MethodHandles.lookup());
            return lookup.findVarHandle(ServerPlayer.class, "pluginRainPosition", float.class);
        } catch (NoSuchFieldException | IllegalAccessException e) {
            throw new ExceptionInInitializerError(e);
        }
    }
}
