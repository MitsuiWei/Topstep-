const DEFAULT_SETTINGS = {
  enableTranslation: true,
  maxContracts: 10
};

let currentSettings = { ...DEFAULT_SETTINGS };
let isObserverReady = false;

const STATIC_TRANSLATIONS = new Map(
  [
    ["Order Type", "委託類型"],
    ["Contract", "合約"],
    ["# of Contracts", "口數"],
    ["Position Bracket", "保護單"],
    ["Enabled", "已啟用"],
    ["Join Bid", "跟隨買價"],
    ["Join Ask", "跟隨賣價"],
    ["Close Position", "平倉"],
    ["Reverse Position", "反手"],
    ["Cancel Orders", "取消委託"],
    ["Flatten All", "全部平倉"],
    ["Cancel All", "全部取消"],
    ["B/E", "損益平衡"],
    ["Manage Brackets", "管理保護單"],
    ["Buy", "買進"],
    ["Sell", "賣出"],
    ["Market", "市價"],
    ["Bid:", "買價："],
    ["Ask:", "賣價："],
    ["Spread", "價差"]
  ].map(([key, value]) => [normalizeKey(key), value])
);

const ORDER_BUTTON_SELECTOR = [
  "button.commonOrderOptions_buttonBoxNotMobile__47orV button",
  "button.css-15hhwrl",
  "button.css-4bxpid",
  "button.css-l3hdtq",
  "button.css-c4ryqm",
  "button.css-19m7462",
  "button"
].join(",");

const DISABLED_CLASS = "ts-limit-disabled";
const JOIN_BID_CLASS = "ts-join-bid";
const JOIN_ASK_CLASS = "ts-join-ask";

const TRANSLATABLE_SELECTORS = [
  "button",
  "label",
  "legend",
  ".ordercard_marketOrderPriceContainer__R6dDG div",
  ".ordercard_marketOrderPriceContainer__R6dDG span",
  ".commonOrderOptions_mainBoxNotMobile__zlgnm button"
];

let enforceTimeoutId = null;

function loadSettings() {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (result) => {
    currentSettings = { ...DEFAULT_SETTINGS, ...result };
    enforcePositionLimit();
    translateAll();
  });
}

function handleStorageChange(changes, areaName) {
  if (areaName !== "sync") return;

  let reloadTranslation = false;
  let rerunEnforcement = false;

  if (changes.enableTranslation) {
    currentSettings.enableTranslation = changes.enableTranslation.newValue ?? DEFAULT_SETTINGS.enableTranslation;
    reloadTranslation = true;
  }

  if (changes.maxContracts) {
    currentSettings.maxContracts = Number(changes.maxContracts.newValue ?? DEFAULT_SETTINGS.maxContracts);
    rerunEnforcement = true;
  }

  if (reloadTranslation) translateAll();
  if (rerunEnforcement) enforcePositionLimit();
}

function translateDynamic(text) {
  const trimmed = text.trim();
  if (!trimmed) return "";

  const buyMatch = trimmed.match(/^Buy\s+([+\-]?\d+)\s*@\s*(Market|Limit|Stop)(.*)$/i);
  if (buyMatch) {
    const [, size, type, suffix] = buyMatch;
    const translatedType = type === "Market" ? "市價" : type === "Limit" ? "限價" : "停損";
    const rest = suffix ? suffix.trim() : "";
    return `買進 ${size} ${translatedType}${rest ? " " + rest : ""}`;
  }

  const sellMatch = trimmed.match(/^Sell\s+([+\-]?\d+)\s*@\s*(Market|Limit|Stop)(.*)$/i);
  if (sellMatch) {
    const [, size, type, suffix] = sellMatch;
    const translatedType = type === "Market" ? "市價" : type === "Limit" ? "限價" : "停損";
    const rest = suffix ? suffix.trim() : "";
    return `賣出 ${size} ${translatedType}${rest ? " " + rest : ""}`;
  }

  const positionMatch = trimmed.match(/^([+\-]?\d+)\s*@\s*(.+)$/);
  if (positionMatch) {
    const [, size, price] = positionMatch;
    return `${size} @ ${price}`;
  }

  return trimmed;
}

function normalizeKey(text = "") {
  return text.replace(/\s+/g, " ").trim().toUpperCase();
}

function setNodeText(node, newText) {
  if (!node || typeof newText !== "string") return;
  const textNode = Array.from(node.childNodes).find((child) => child.nodeType === Node.TEXT_NODE);
  if (textNode) {
    textNode.textContent = newText;
  } else {
    node.insertBefore(document.createTextNode(newText), node.firstChild || null);
  }
}

function translateNode(node) {
  if (!currentSettings.enableTranslation) return;
  if (!node || node.nodeType !== Node.ELEMENT_NODE) return;

  let originalText = node.textContent.trim();
  if (!originalText) return;

  const directTranslation = STATIC_TRANSLATIONS.get(normalizeKey(originalText));
  if (directTranslation) {
    if (directTranslation !== originalText) {
      setNodeText(node, directTranslation);
    }
    return;
  }

  const dynamicTranslation = translateDynamic(originalText);
  if (dynamicTranslation && dynamicTranslation !== originalText) {
    setNodeText(node, dynamicTranslation);
  }

  applySpecialButtonStyles(node);
}

function translateAll() {
  if (!currentSettings.enableTranslation) return;
  TRANSLATABLE_SELECTORS.forEach((selector) => {
    document.querySelectorAll(selector).forEach(translateNode);
  });
  applySpecialButtonStyles();
}

function getPositionElement() {
  const candidateSelectors = [
    ".ordercard_order__th6MN div",
    ".ordercard_accountCont__FUXQ7 div",
    ".commonOrderOptions_mainBoxNotMobile__zlgnm div"
  ];

  for (const selector of candidateSelectors) {
    const elements = document.querySelectorAll(selector);
    for (const element of elements) {
      const text = element.textContent.trim();
      if (/^[+\-]?\d+\s*@/.test(text)) {
        return element;
      }
    }
  }
  return null;
}

function parsePositionSize() {
  const node = getPositionElement();
  if (!node) return 0;
  const match = node.textContent.trim().match(/^([+\-]?\d+)/);
  if (!match) return 0;
  return Number(match[1]);
}

function getButtonOrderDelta(button) {
  if (!button || !button.textContent) return 0;
  const text = button.textContent.trim();
  const buyMatch = text.match(/Buy\s*([+\-]?\d+)/i) || text.match(/買進\s*([+\-]?\d+)/);
  if (buyMatch) return Number(buyMatch[1]);
  const sellMatch = text.match(/Sell\s*([+\-]?\d+)/i) || text.match(/賣出\s*([+\-]?\d+)/);
  if (sellMatch) {
    const raw = Number(sellMatch[1]);
    if (Number.isNaN(raw)) return 0;
    if (raw < 0) return raw;
    return raw * -1;
  }
  return 0;
}

function guardOrderButton(button) {
  if (!button || button.dataset.tsGuarded === "true") return;

  button.addEventListener(
    "click",
    (event) => {
      const delta = getButtonOrderDelta(button);
      if (!delta) return;

      const currentPosition = parsePositionSize();
      const nextPosition = currentPosition + delta;
      if (Math.abs(nextPosition) > currentSettings.maxContracts) {
        event.preventDefault();
        event.stopPropagation();
        highlightLimitWarning(button);
        showToast(`持倉不得超過 ${currentSettings.maxContracts} 口（嘗試 ${nextPosition}）`);
      }
    },
    true
  );

  button.dataset.tsGuarded = "true";
}

function updateButtonLimitState(button, currentPosition) {
  if (!button) return;
  const delta = getButtonOrderDelta(button);
  if (!delta) {
    restoreButtonState(button);
    return { direction: "none", disabled: false };
  }

  const max = currentSettings.maxContracts;
  const nextPosition = currentPosition + delta;
  const reachedLimit = Math.abs(currentPosition) >= max && Math.sign(currentPosition) !== 0;
  const sameDirection = Math.sign(currentPosition) === Math.sign(delta) && Math.sign(delta) !== 0;
  const shouldDisable = reachedLimit && sameDirection;
  if (shouldDisable) {
    button.disabled = true;
    button.classList.add(DISABLED_CLASS);
    button.setAttribute("aria-disabled", "true");
  } else {
    restoreButtonState(button);
  }

  const direction = Math.sign(delta) > 0 ? "long" : Math.sign(delta) < 0 ? "short" : "none";
  return { direction, disabled: shouldDisable };
}

function restoreButtonState(button) {
  button.disabled = false;
  button.classList.remove(DISABLED_CLASS);
  button.setAttribute("aria-disabled", "false");
}

function highlightLimitWarning(button) {
  const originalBg = button.style.backgroundColor;
  button.style.backgroundColor = "#8B0000";
  button.style.color = "#fff";
  setTimeout(() => {
    button.style.backgroundColor = originalBg;
    button.style.color = "";
  }, 800);
}

let toastTimeoutId = null;
function showToast(message) {
  let toast = document.querySelector("#ts-limit-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "ts-limit-toast";
    toast.style.position = "fixed";
    toast.style.bottom = "20px";
    toast.style.right = "20px";
    toast.style.padding = "12px 16px";
    toast.style.background = "rgba(139,0,0,0.9)";
    toast.style.color = "#fff";
    toast.style.fontSize = "14px";
    toast.style.borderRadius = "6px";
    toast.style.zIndex = "99999";
    toast.style.boxShadow = "0 4px 10px rgba(0,0,0,0.3)";
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.style.opacity = "1";

  if (toastTimeoutId) clearTimeout(toastTimeoutId);
  toastTimeoutId = setTimeout(() => {
    toast.style.opacity = "0";
  }, 2000);
}

function enforcePositionLimit() {
  const currentPosition = parsePositionSize();
  let longLimited = false;
  let shortLimited = false;
  document.querySelectorAll(ORDER_BUTTON_SELECTOR).forEach((button) => {
    guardOrderButton(button);
    const result = updateButtonLimitState(button, currentPosition);
    if (result?.disabled) {
      if (result.direction === "long") longLimited = true;
      if (result.direction === "short") shortLimited = true;
    }
  });
  updateFollowButtons(longLimited, shortLimited);
  applySpecialButtonStyles();
}

function scheduleEnforcePositionLimit(delay = 80) {
  if (enforceTimeoutId) clearTimeout(enforceTimeoutId);
  enforceTimeoutId = setTimeout(enforcePositionLimit, delay);
}

function observeMutations() {
  if (isObserverReady) return;
  const observer = new MutationObserver((mutations) => {
    let needEnforce = false;
    mutations.forEach((mutation) => {
      if (mutation.type === "childList") {
        mutation.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;

          TRANSLATABLE_SELECTORS.forEach((selector) => {
            node.querySelectorAll?.(selector).forEach(translateNode);
          });
          translateNode(node);

          if (node.matches?.(ORDER_BUTTON_SELECTOR)) {
            guardOrderButton(node);
          } else {
            node.querySelectorAll?.(ORDER_BUTTON_SELECTOR).forEach(guardOrderButton);
          }
        });
      }

      if (mutation.type === "characterData") {
        needEnforce = true;
      }
      if (mutation.type === "childList" && (mutation.addedNodes.length > 0 || mutation.removedNodes.length > 0)) {
        needEnforce = true;
      }
    });

    if (needEnforce) {
      scheduleEnforcePositionLimit();
    }
  });

  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  isObserverReady = true;
}

function applySpecialButtonStyles(scope) {
  const root = scope instanceof HTMLElement ? scope : document;
  root.querySelectorAll?.("button").forEach((button) => {
    const text = button.textContent.trim();
    const isJoinBid = /Join Bid|跟隨買價/i.test(text);
    const isJoinAsk = /Join Ask|跟隨賣價/i.test(text);

    if (isJoinBid) {
      button.classList.add(JOIN_BID_CLASS);
      button.classList.remove(JOIN_ASK_CLASS);
    } else if (isJoinAsk) {
      button.classList.add(JOIN_ASK_CLASS);
      button.classList.remove(JOIN_BID_CLASS);
    } else {
      button.classList.remove(JOIN_BID_CLASS, JOIN_ASK_CLASS);
    }
  });
}

function updateFollowButtons(longLimited, shortLimited) {
  document.querySelectorAll("button").forEach((button) => {
    const text = button.textContent.trim();
    if (/Join Bid|跟隨買價/i.test(text)) {
      if (longLimited) {
        button.disabled = true;
        button.classList.add(DISABLED_CLASS);
        button.setAttribute("aria-disabled", "true");
      } else {
        restoreButtonState(button);
      }
    } else if (/Join Ask|跟隨賣價/i.test(text)) {
      if (shortLimited) {
        button.disabled = true;
        button.classList.add(DISABLED_CLASS);
        button.setAttribute("aria-disabled", "true");
      } else {
        restoreButtonState(button);
      }
    }
  });
}

function injectStyles() {
  if (document.getElementById("ts-limit-style")) return;
  const style = document.createElement("style");
  style.id = "ts-limit-style";
  style.textContent = `
    .${DISABLED_CLASS} {
      opacity: 0.4 !important;
      cursor: not-allowed !important;
    }
    .${JOIN_BID_CLASS} {
      background: #1d8348 !important;
      color: #fff !important;
      border-color: #166437 !important;
    }
    .${JOIN_BID_CLASS}:hover:not(.${DISABLED_CLASS}) {
      background: #239b56 !important;
    }
    .${JOIN_ASK_CLASS} {
      background: #b03a2e !important;
      color: #fff !important;
      border-color: #922b21 !important;
    }
    .${JOIN_ASK_CLASS}:hover:not(.${DISABLED_CLASS}) {
      background: #cb4335 !important;
    }
  `;
  document.head.appendChild(style);
}

function init() {
  injectStyles();
  loadSettings();
  observeMutations();
  setTimeout(() => {
    translateAll();
    enforcePositionLimit();
  }, 500);
}

chrome.storage.onChanged.addListener(handleStorageChange);

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

