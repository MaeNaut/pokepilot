const helpLocale = document.documentElement.lang === "ko" ? "ko" : "en";

// Use the translated article's path, never its production host on QA or local.
try {
  const saved = localStorage.getItem("pokepilot:locale");
  if ((saved === "ko" || saved === "en") && saved !== helpLocale) {
    const alternate = document.head.querySelector(`link[rel="alternate"][hreflang="${saved}"]`);
    if (alternate) {
      const target = new URL(location.href);
      target.pathname = new URL(alternate.href).pathname;
      if (target.pathname !== location.pathname) location.replace(target.href);
    }
  }
} catch { /* Keep the linked language when storage is unavailable. */ }

const helpCopy = helpLocale === "ko"
  ? {
      settings: "설정",
      theme: "테마",
      system: "시스템",
      light: "라이트",
      dark: "다크",
      language: "언어",
      korean: "한국어",
      returnToApp: "앱으로 돌아가기",
      close: "닫기",
    }
  : {
      settings: "Settings",
      theme: "Theme",
      system: "System",
      light: "Light",
      dark: "Dark",
      language: "Language",
      korean: "한국어",
      returnToApp: "Return to app",
      close: "Close",
    };

const accountIcon = `<svg aria-hidden="true" viewBox="0 0 448 512" fill="currentColor"><path d="M224 256A128 128 0 1 0 224 0a128 128 0 1 0 0 256zm-45.7 48C79.8 304 0 383.8 0 482.3 0 498.7 13.3 512 29.7 512h388.6c16.4 0 29.7-13.3 29.7-29.7C448 383.8 368.2 304 269.7 304h-91.4z"></path></svg>`;
const contentsIcon = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13"></path><path d="M8 12h13"></path><path d="M8 18h13"></path><path d="M3 6h.01"></path><path d="M3 12h.01"></path><path d="M3 18h.01"></path></svg>`;

function renderHeader() {
  const header = document.querySelector("body > header");
  if (!header) return;

  const isKorean = helpLocale === "ko";
  header.className = "help-header";
  header.innerHTML = `
    <a class="help-wordmark" href="/" aria-label="PokePilot">
      <img src="/favicon.svg" width="22" height="22" alt="" />
      <span>PokePilot</span>
    </a>
    <a class="help-home-link" href="/" aria-label="${helpCopy.returnToApp}" title="${helpCopy.returnToApp}">
      <svg aria-hidden="true" viewBox="0 0 512 512" fill="currentColor"><path d="M277.8 8.6c-12.3-11.4-31.3-11.4-43.5 0l-224 208c-9.6 9-12.8 22.9-8 35.1S18.8 272 32 272l16 0 0 176c0 35.3 28.7 64 64 64l288 0c35.3 0 64-28.7 64-64l0-176 16 0c13.2 0 25-8.1 29.8-20.3s1.6-26.2-8-35.1l-224-208zM240 320l32 0c26.5 0 48 21.5 48 48l0 96-128 0 0-96c0-26.5 21.5-48 48-48z"></path></svg>
    </a>
    <details class="preference-control help-account-menu">
      <summary class="help-account-trigger" aria-label="${helpCopy.settings}" title="${helpCopy.settings}">
        <span class="help-account-avatar">${accountIcon}</span>
      </summary>
      <div class="preference-menu help-account-popover" aria-label="${helpCopy.settings}">
        <section class="help-account-section" aria-label="${helpCopy.theme}">
          <button class="help-setting-trigger" type="button" data-setting="theme" aria-label="${helpCopy.theme}" aria-haspopup="menu" aria-expanded="false"><span class="help-setting-direction" aria-hidden="true">&#8249;</span><strong>${helpCopy.theme}</strong><small data-theme-label></small></button>
          <div class="help-account-choice-group" role="menu" aria-label="${helpCopy.theme}" hidden>
            <button type="button" role="menuitemradio" data-theme-value="system" aria-label="${helpCopy.system}" aria-checked="false" aria-pressed="false"><span>${helpCopy.system}</span></button>
            <button type="button" role="menuitemradio" data-theme-value="light" aria-label="${helpCopy.light}" aria-checked="false" aria-pressed="false"><span>${helpCopy.light}</span></button>
            <button type="button" role="menuitemradio" data-theme-value="dark" aria-label="${helpCopy.dark}" aria-checked="false" aria-pressed="false"><span>${helpCopy.dark}</span></button>
          </div>
        </section>
        <section class="help-account-section" aria-label="${helpCopy.language}">
          <button class="help-setting-trigger" type="button" data-setting="language" aria-label="${helpCopy.language}" aria-haspopup="menu" aria-expanded="false"><span class="help-setting-direction" aria-hidden="true">&#8249;</span><strong>${helpCopy.language}</strong><small>${isKorean ? helpCopy.korean : "English"}</small></button>
          <div class="help-account-choice-group" role="menu" aria-label="${helpCopy.language}" hidden>
            <a role="menuitem" href="/help/ko.html" lang="ko" data-locale="ko"${isKorean ? " aria-current=\"page\"" : ""}><span>${helpCopy.korean}</span></a>
            <a role="menuitem" href="/help/en.html" lang="en" data-locale="en"${isKorean ? "" : " aria-current=\"page\""}><span>English</span></a>
          </div>
        </section>
      </div>
    </details>`;
}

renderHeader();
const settingsCompact = matchMedia("(max-width: 1420px)");
const settingsDialog = document.createElement("dialog");
settingsDialog.className = "help-settings-dialog";
settingsDialog.innerHTML = `<header><h2 id="help-settings-title"></h2><button type="button" aria-label="${helpCopy.close}">&times;</button></header><div class="help-settings-options"></div>`;
settingsDialog.setAttribute("aria-labelledby", "help-settings-title");
document.body.append(settingsDialog);
let openSetting = null;
function closeSetting() {
  if (!openSetting) return;
  const { trigger, group, section, modal, previousOverflow } = openSetting;
  group.hidden = true;
  section.append(group);
  trigger.setAttribute("aria-expanded", "false");
  openSetting = null;
  if (modal) document.body.style.overflow = previousOverflow;
  if (settingsDialog.open) settingsDialog.close();
  trigger.focus({ preventScroll: true });
}
document.querySelectorAll(".help-setting-trigger").forEach((trigger) => {
  trigger.setAttribute("aria-haspopup", settingsCompact.matches ? "dialog" : "menu");
  trigger.querySelector(".help-setting-direction").hidden = settingsCompact.matches;
  trigger.addEventListener("click", () => {
    if (openSetting?.trigger === trigger) { closeSetting(); return; }
    closeSetting();
    const section = trigger.closest("section");
    const group = section.querySelector(".help-account-choice-group");
    openSetting = { trigger, group, section, modal: settingsCompact.matches, previousOverflow: document.body.style.overflow };
    trigger.setAttribute("aria-expanded", "true");
    group.hidden = false;
    if (settingsCompact.matches) {
      document.body.style.overflow = "hidden";
      settingsDialog.querySelector("h2").textContent = trigger.getAttribute("aria-label");
      settingsDialog.querySelector(".help-settings-options").append(group);
      settingsDialog.showModal();
    } else {
      const row = trigger.getBoundingClientRect();
      const panel = document.querySelector(".help-account-popover").getBoundingClientRect();
      const parent = section.getBoundingClientRect();
      group.style.left = `${Math.max(8, panel.left - 176) - parent.left}px`;
      group.style.top = `${Math.max(8, Math.min(row.top, innerHeight - 160)) - parent.top}px`;
      group.querySelector('[aria-pressed="true"], [aria-current]')?.focus();
    }
  });
  trigger.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" && !openSetting) { event.preventDefault(); trigger.click(); }
  });
});
document.querySelectorAll(".help-account-choice-group").forEach((group) => {
  group.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight" && !settingsDialog.open) { event.preventDefault(); closeSetting(); }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const choices = [...group.querySelectorAll("button, a")];
      const index = choices.indexOf(document.activeElement);
      choices[(index + (event.key === "ArrowDown" ? 1 : -1) + choices.length) % choices.length]?.focus();
    }
  });
});
settingsDialog.querySelector("button").addEventListener("click", closeSetting);
settingsDialog.addEventListener("cancel", (event) => { event.preventDefault(); closeSetting(); });
settingsDialog.addEventListener("click", (event) => { if (event.target === settingsDialog) closeSetting(); });
window.addEventListener("resize", closeSetting);
settingsCompact.addEventListener("change", () => {
  document.querySelectorAll(".help-setting-trigger").forEach((trigger) => {
    trigger.setAttribute("aria-haspopup", settingsCompact.matches ? "dialog" : "menu");
    trigger.querySelector(".help-setting-direction").hidden = settingsCompact.matches;
  });
});
const helpSubpage = { singles: "singles", doubles: "doubles", hippowdon: "hippowdon" }[document.body.dataset.helpPage];
if (helpSubpage) {
  let menuTopic = null;
  const currentTopicHash = () => document.querySelector('aside a[aria-current="location"]')?.getAttribute("href") || location.hash;
  document.querySelector(".help-account-trigger")?.addEventListener("click", () => {
    menuTopic = document.querySelector(".help-account-menu")?.open ? null : currentTopicHash();
  });
  document.querySelectorAll(".help-account-choice-group a[data-locale]").forEach((link) => {
    const articlePath = `/help/${helpSubpage}-${link.dataset.locale}.html`;
    link.href = articlePath + location.hash;
    link.addEventListener("click", () => {
      link.href = articlePath + (menuTopic || currentTopicHash());
    });
  });
}

function syncTheme() {
  try {
    const theme = localStorage.getItem("pokepilot:theme");
    if (theme === "light" || theme === "dark") {
      document.documentElement.dataset.theme = theme;
    } else {
      delete document.documentElement.dataset.theme;
    }
    const selected = theme === "light" || theme === "dark" ? theme : "system";
    const label = document.querySelector("[data-theme-label]");
    if (label) label.textContent = helpCopy[selected];
    document.querySelectorAll("[data-theme-value]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.themeValue === selected));
      button.setAttribute("aria-checked", String(button.dataset.themeValue === selected));
    });
  } catch { /* Help remains readable when storage is unavailable. */ }
}
syncTheme();
window.addEventListener("storage", (event) => {
  if (event.key === "pokepilot:theme" || event.key === null) syncTheme();
});

document.querySelectorAll("[data-theme-value]").forEach((button) => {
  button.addEventListener("click", () => {
    const value = button.dataset.themeValue;
    try { localStorage.setItem("pokepilot:theme", value); } catch { /* Storage is optional. */ }
    syncTheme();
    // Apply the choice even when storage is disabled.
    if (value === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = value;
    document.querySelectorAll("[data-theme-value]").forEach((option) => {
      option.setAttribute("aria-pressed", String(option === button));
      option.setAttribute("aria-checked", String(option === button));
    });
    document.querySelector("[data-theme-label]").textContent = helpCopy[value];
    closeSetting();
  });
});
document.querySelectorAll("[data-locale]").forEach((link) => {
  link.addEventListener("click", () => {
    try { localStorage.setItem("pokepilot:locale", link.dataset.locale); } catch { /* Navigation still works. */ }
  });
});
const preferences = [...document.querySelectorAll(".preference-control")];
preferences.forEach((details) => {
  details.addEventListener("toggle", () => {
    if (!details.open && details.classList.contains("help-account-menu")) closeSetting();
    if (details.open) preferences.forEach((other) => { if (other !== details) other.open = false; });
  });
});
document.addEventListener("click", (event) => {
  if (settingsDialog.contains(event.target)) return;
  preferences.forEach((details) => { if (!details.contains(event.target)) details.open = false; });
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && openSetting) { event.preventDefault(); closeSetting(); return; }
  if (event.key === "Escape") preferences.forEach((details) => {
    if (details.open) { details.open = false; details.querySelector("summary").focus(); }
  });
});

const contents = document.querySelector("aside details");
const compact = matchMedia("(max-width: 760px)");
if (contents) {
  const summary = contents.querySelector("summary");
  const contentsLabel = summary?.textContent.trim() || "Contents";
  let summaryLabel = null;
  if (summary) {
    summary.setAttribute("aria-label", contentsLabel);
    summary.innerHTML = `${contentsIcon}<span>${contentsLabel}</span>`;
    summaryLabel = summary.querySelector("span");
  }

  contents.open = !compact.matches;
  const topics = [...contents.querySelectorAll("a[href^='#']")].map((link, index) => ({
    link,
    label: `${index + 1}. ${link.textContent.trim()}`,
    target: document.getElementById(link.getAttribute("href").slice(1)),
  })).filter((topic) => topic.target);

  const syncCurrentTopic = () => {
    const current = topics.filter((topic) => topic.target.getBoundingClientRect().top <= 136).at(-1) || topics[0];
    if (!current) return;

    topics.forEach((topic) => {
      const isCurrent = topic === current;
      topic.link.classList.toggle("is-current", isCurrent);
      if (isCurrent) topic.link.setAttribute("aria-current", "location");
      else topic.link.removeAttribute("aria-current");
    });

    if (compact.matches && summaryLabel) {
      summaryLabel.textContent = current.label;
      summary.setAttribute("aria-label", `${contentsLabel}: ${current.label}`);
    } else if (summaryLabel) {
      summaryLabel.textContent = contentsLabel;
      summary.setAttribute("aria-label", contentsLabel);
    }
  };

  let scrollFrame = 0;
  const scheduleCurrentTopicSync = () => {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      syncCurrentTopic();
    });
  };

  const contentsPanel = contents.querySelector("ol");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let contentsAnimation = null;
  let contentsClosing = false;
  const setContentsOpen = (open) => {
    contentsAnimation?.cancel();

    if (!compact.matches || !contentsPanel || reducedMotion.matches) {
      contents.open = open;
      contentsClosing = false;
      return;
    }

    if (open) {
      contentsClosing = false;
      contents.open = true;
      contentsAnimation = contentsPanel.animate([
        { opacity: 0, transform: "translateY(-6px)" },
        { opacity: 1, transform: "translateY(0)" },
      ], { duration: 160, easing: "cubic-bezier(0.2, 0, 0, 1)" });
      return;
    }

    contentsClosing = true;
    contentsAnimation = contentsPanel.animate([
      { opacity: 1, transform: "translateY(0)" },
      { opacity: 0, transform: "translateY(-6px)" },
    ], { duration: 130, easing: "ease-in" });
    contentsAnimation.onfinish = () => {
      if (contentsClosing) contents.open = false;
      contentsClosing = false;
      contentsAnimation = null;
    };
    contentsAnimation.oncancel = () => { contentsAnimation = null; };
  };

  summary?.addEventListener("click", (event) => {
    if (!compact.matches) return;
    event.preventDefault();
    setContentsOpen(contentsClosing || !contents.open);
  });

  compact.addEventListener("change", (event) => {
    contentsAnimation?.cancel();
    contentsClosing = false;
    contents.open = !event.matches;
    scheduleCurrentTopicSync();
  });
  window.addEventListener("scroll", scheduleCurrentTopicSync, { passive: true });
  window.addEventListener("resize", scheduleCurrentTopicSync);
  syncCurrentTopic();

  contents.querySelectorAll("a[href^='#']").forEach((link) => {
    link.addEventListener("click", () => {
      if (compact.matches) setContentsOpen(false);
    });
  });
}
