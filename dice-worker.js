import { simulate } from "./dice-physics.js?v=4.9.11";

self.onmessage = async ({ data: { id, sides } }) => {
  try {
    self.postMessage({ id, result: await simulate(sides) });
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
