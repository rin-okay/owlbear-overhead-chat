import { simulate } from "./dice-physics.js?v=4.8.12";

self.onmessage = async ({ data: { id, sides } }) => {
  try {
    self.postMessage({ id, result: await simulate(sides) });
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
