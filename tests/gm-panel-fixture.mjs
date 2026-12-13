import { registerHooks } from "node:module";
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./obr.js") {
      return {
        url: "data:text/javascript,export default { room: { id: 'room' }, player: { id: 'gm', getRole: async () => 'GM', onChange() {} } }",
        shortCircuit: true,
      };
    }
    return next(specifier, context);
  },
});
export const { setupDiscordPanel, setupGMTab } = await import("../discord-panel.js");
hook.deregister();

