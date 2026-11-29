
import { world, system } from "@minecraft/server";

const jerrys = new Map();
const modes = new Map();

function message(player, text) {
  player.sendMessage(`§e[Jerry]§r ${text}`);
}

function getJerry(player) {
  const id = jerrys.get(player.id);
  if (!id) return undefined;

  try {
    return world.getEntity(id);
  } catch {
    return undefined;
  }
}

function spawnJerry(player) {
  let wolf = getJerry(player);

  if (wolf && wolf.isValid()) return wolf;

  const p = player.location;

  wolf = player.dimension.spawnEntity("minecraft:wolf", {
    x: p.x + 2,
    y: p.y,
    z: p.z + 2
  });

  wolf.nameTag = "Jerry";

  try {
    wolf.getComponent("minecraft:tameable")?.tame(player);
  } catch {}

  jerrys.set(player.id, wolf.id);
  modes.set(wolf.id, "follow");

  message(player, "¡Estoy aquí! ¿Qué hacemos?");
  return wolf;
}

function normalize(text) {
  return text.toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[¡!¿?.,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function action(text) {
  const t = normalize(text);

  if (/sigueme|acompaname|ven conmigo|vamos juntos/.test(t))
    return "follow";

  if (/quedate|espera aqui|quieto|no te muevas/.test(t))
    return "stay";

  if (/sientate|descansa|echate/.test(t))
    return "sit";

  if (/levantate|de pie|ven aqui|acercate|regresa conmigo/.test(t))
    return "come";

  return null;
}

function execute(player, command) {
  const wolf = spawnJerry(player);
  if (!wolf) return;

  if (command === "follow") {
    modes.set(wolf.id, "follow");
    message(player, "¡Voy contigo!");
  }

  if (command === "stay") {
    modes.set(wolf.id, "stay");
    message(player, "Me quedaré aquí.");
  }

  if (command === "sit") {
    modes.set(wolf.id, "sit");
    try {
      wolf.triggerEvent("minecraft:sit");
    } catch {}
    message(player, "Me sentaré.");
  }

  if (command === "come") {
    modes.set(wolf.id, "follow");

    try {
      wolf.teleport(player.location, {
        dimension: player.dimension
      });
    } catch {}

    message(player, "¡Ya voy!");
  }
}

world.afterEvents.playerSpawn.subscribe((event) => {
  if (event.initialSpawn) {
    system.runTimeout(() => {
      spawnJerry(event.player);
    }, 40);
  }
});

world.beforeEvents.chatSend.subscribe((event) => {
  const player = event.sender;

  const parts = normalize(event.message)
    .split(/,| y luego | despues | y /)
    .filter(Boolean);

  const commands = parts.map(action).filter(Boolean);

  if (commands.length > 0) {
    event.cancel = true;

    system.run(() => {
      let index = 0;

      const next = () => {
        if (index >= commands.length) return;

        execute(player, commands[index++]);

        if (index < commands.length) {
          system.runTimeout(next, 40);
        }
      };

      next();
    });
  }
});

system.runInterval(() => {
  for (const [playerId, wolfId] of jerrys) {
    const player = world.getAllPlayers()
      .find(p => p.id === playerId);

    if (!player) continue;

    let wolf;

    try {
      wolf = world.getEntity(wolfId);
    } catch {}

    if (!wolf || !wolf.isValid()) {
      jerrys.delete(playerId);
      continue;
    }

    if (modes.get(wolfId) !== "follow") continue;

    const dx = player.location.x - wolf.location.x;
    const dz = player.location.z - wolf.location.z;

    if (Math.sqrt(dx * dx + dz * dz) > 5) {
      try {
        wolf.teleport({
          x: player.location.x - 1,
          y: player.location.y,
          z: player.location.z - 1
        }, {
          dimension: player.dimension
        });
      } catch {}
    }
  }
}, 20);
