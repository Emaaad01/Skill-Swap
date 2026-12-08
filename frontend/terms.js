// Terms page: works for visitors and members (the header shows Login or the member links).
import { startSession, getLanguage, saveLanguage, applyLanguage } from "./js/session.js";

function setLanguage(language) {
  saveLanguage(language);
  applyLanguage(language);
}

document.getElementById("languageSelect").addEventListener("change", (event) => setLanguage(event.target.value));

setLanguage(getLanguage());
startSession({ required: false });
