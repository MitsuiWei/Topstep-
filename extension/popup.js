const form = document.querySelector("#settings-form");
const translationCheckbox = document.querySelector("#enableTranslation");
const maxContractsInput = document.querySelector("#maxContracts");

const DEFAULT_SETTINGS = {
  enableTranslation: true,
  maxContracts: 10
};

function loadSettings() {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (data) => {
    translationCheckbox.checked = Boolean(data.enableTranslation);
    maxContractsInput.value = Number(data.maxContracts ?? DEFAULT_SETTINGS.maxContracts);
  });
}

function saveSettings(event) {
  event.preventDefault();
  const maxContracts = Math.max(1, Number(maxContractsInput.value) || DEFAULT_SETTINGS.maxContracts);
  chrome.storage.sync.set(
    {
      enableTranslation: translationCheckbox.checked,
      maxContracts
    },
    () => {
      const button = form.querySelector("button[type='submit']");
      const originalText = button.textContent;
      button.textContent = "已儲存";
      setTimeout(() => {
        button.textContent = originalText;
      }, 1500);
    }
  );
}

form.addEventListener("submit", saveSettings);
loadSettings();


