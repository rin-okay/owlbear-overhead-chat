import OBR from "./obr.js";
import { answerPlayerOffer, PROFILE_MODAL } from "./player-profiles.js?v=4.1.10";

const params = new URLSearchParams(location.search);
const name = params.get("name");
document.getElementById("restore-message").textContent = params.has("missing")
  ? "Your settings are missing on this device. Restore the saved profile for " + name + "?"
  : "The GM assigned the profile for " + name + ". Restore it on this device?";

OBR.onReady(() => {
  const accept = document.getElementById("accept");
  const decline = document.getElementById("decline");
  async function respond(accepted) {
    if (accept.disabled) return;
    accept.disabled = decline.disabled = true;
    try {
      await answerPlayerOffer(OBR, params.get("id"), accepted);
      await OBR.modal.close(PROFILE_MODAL);
    } catch (error) {
      document.getElementById("restore-status").textContent = "Couldn’t respond. Try again.";
      accept.disabled = decline.disabled = false;
      console.warn(error);
    }
  }
  accept.addEventListener("click", () => void respond(true));
  decline.addEventListener("click", () => void respond(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      void respond(false);
    }
  });
});
