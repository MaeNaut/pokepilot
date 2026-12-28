import { readFileSync, existsSync } from "node:fs";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

const publicRoot = new URL("../public/", import.meta.url);
const sitemap = readFileSync(new URL("sitemap.xml", publicRoot), "utf8");

it.each([false, true])("help setting choices open as a menu or mobile dialog (mobile=%s)", (mobile) => {
  const dom = new JSDOM(readFileSync(new URL("help/ko.html", publicRoot), "utf8"), {
    url: "https://pokepilot.app/help/ko.html", runScripts: "outside-only", pretendToBeVisual: true,
  });
  try {
    dom.window.matchMedia = () => ({ matches: mobile, addEventListener() {} }) as unknown as MediaQueryList;
    dom.window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    dom.window.HTMLDialogElement.prototype.close = function () { this.open = false; };
    dom.window.eval(readFileSync(new URL("help/help.js", publicRoot), "utf8"));
    const doc = dom.window.document;
    const account = doc.querySelector<HTMLDetailsElement>(".help-account-menu")!;
    account.open = true;
    const trigger = doc.querySelector<HTMLButtonElement>('[data-setting="theme"]')!;
    expect(trigger.querySelector<HTMLElement>(".help-setting-direction")!.hidden).toBe(mobile);
    const choices = doc.querySelector<HTMLElement>(".help-account-choice-group")!;
    expect(choices.hidden).toBe(true);
    trigger.click();
    expect(choices.hidden).toBe(false);
    expect(Boolean(choices.closest("dialog"))).toBe(mobile);
    doc.querySelector<HTMLButtonElement>('[data-theme-value="dark"]')!.click();
    expect(choices.hidden).toBe(true);
    expect(doc.documentElement.dataset.theme).toBe("dark");
    expect(account.open).toBe(true);
    expect(doc.activeElement).toBe(trigger);
    trigger.click();
    doc.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(choices.hidden).toBe(true);
    expect(doc.querySelector<HTMLDialogElement>("dialog")!.open).toBe(false);
  } finally { dom.window.close(); }
});

describe.each(["ko", "en"])("static %s help", (locale) => {
  const html = readFileSync(new URL(`help/${locale}.html`, publicRoot), "utf8");
  it("provides the complete article without JavaScript", () => {
    expect(html).toContain(`<html lang="${locale}">`);
    expect([...html.matchAll(/<section id=/g)]).toHaveLength(8);
    expect(html).toContain('<main id="content">');
    expect(html).not.toContain("adsbygoogle");
    expect(sitemap).toContain(`https://pokepilot.app/help/${locale}.html`);
  });
  it("has valid unique section anchors and local assets", () => {
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const match of html.matchAll(/href="#([^"]+)"/g)) {
      expect(ids).toContain(match[1]);
    }
    for (const match of html.matchAll(/(?:src|href)="(\/(?:help\/|favicon)[^"]+)"/g)) {
      expect(existsSync(new URL(match[1].slice(1), publicRoot))).toBe(true);
    }
  });
  it("documents free analysis and account sync without legacy fallback claims", () => {
    expect(sitemap).not.toContain("/help/api-key-");
    expect(html).not.toContain("/help/api-key-");
    expect(html).toContain("GPT 6 Luna");
    expect(html).not.toMatch(/Luna\s+(low|medium)/i);
    expect(html).toContain("UTC");
    expect(html).not.toContain("Sol low");
    if (locale === "ko") {
      expect(html).toContain("계정당 하루 최대 5회");
      expect(html).toContain("계정에 동기화");
      expect(html).not.toContain("자동 동기화되지 않습니다");
      expect(html).not.toContain("규칙 기반 대체 분석 표시");
    } else {
      expect(html).toContain("5 free analyses per account");
      expect(html).toContain("across signed-in devices");
      expect(html).not.toContain("do not automatically sync");
    }
  });
});

describe("privacy notice", () => {
  it("documents rolling sessions, analysis preferences, and failed-call metrics in both languages", () => {
    const html = readFileSync(new URL("privacy.html", publicRoot), "utf8");
    expect(html).toContain("30-day idle window");
    expect(html).toContain("90 days from sign-in");
    expect(html).toContain("last selected analysis tab");
    expect(html).toContain("최근 선택한 분석 탭을");
    expect(html).toContain("최대 90일");
    expect(html).toContain("failed calls with known usage");
    expect(html).toContain("확인된 실패 호출");
    expect(html).not.toContain("may optionally register");
    expect(html).not.toContain("선택적으로 등록");
  });
});

it("offers public navigation to JavaScript-disabled visitors without replacing the interactive app", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  expect(html).toContain('<div id="root"></div>');
  const fallback = html.match(/<noscript>([\s\S]*?)<\/noscript>/)?.[1];
  for (const format of ["singles", "doubles"]) {
    expect(fallback).toContain(`/help/${format}-ko.html`);
    expect(fallback).toContain(`/help/${format}-en.html`);
  }
});

it.each(["", "singles-", "doubles-", "hippowdon-"])("uses the saved language on %shelp links without switching hosts", prefix => {
  const dom = new JSDOM(readFileSync(new URL(`help/${prefix}en.html`, publicRoot), "utf8"), {
    url: `https://qa.example/help/${prefix}en.html?source=test#content`, runScripts: "outside-only", pretendToBeVisual: true,
  });
  try {
    dom.window.matchMedia = () => ({ matches: false, addEventListener() {} }) as unknown as MediaQueryList;
    dom.window.localStorage.setItem("pokepilot:locale", "ko");
    let destination = "";
    const run = new dom.window.Function("location", readFileSync(new URL("help/help.js", publicRoot), "utf8"));
    run({
      href: dom.window.location.href,
      pathname: dom.window.location.pathname,
      hash: dom.window.location.hash,
      replace: (url: string) => { destination = url; },
    });
    expect(destination).toBe(`https://qa.example/help/${prefix}ko.html?source=test#content`);
  } finally { dom.window.close(); }
});

describe.each(["singles", "doubles", "hippowdon"])("%s article preferences", (page) => {
  it("preserves the initial hash and the currently read section when changing language", () => {
    const dom = new JSDOM(readFileSync(new URL(`help/${page}-ko.html`, publicRoot), "utf8"), {
      url: `https://pokepilot.app/help/${page}-ko.html#overview`, runScripts: "outside-only", pretendToBeVisual: true,
    });
    dom.window.matchMedia = () => ({ matches: false, addEventListener() {} }) as unknown as MediaQueryList;
    dom.window.eval(readFileSync(new URL("help/help.js", publicRoot), "utf8"));
    const link = dom.window.document.querySelector<HTMLAnchorElement>('a[data-locale="en"]')!;
    expect(link.getAttribute('href')).toBe(`/help/${page}-en.html#overview`);
    dom.window.document.querySelectorAll('aside a').forEach(a => a.removeAttribute('aria-current'));
    const current = dom.window.document.querySelectorAll('aside a')[1];
    current.setAttribute('aria-current', 'location');
    link.addEventListener('click', event => event.preventDefault());
    link.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(link.getAttribute('href')).toBe(`/help/${page}-en.html${current.getAttribute('href')}`);
    dom.window.close();
  });
  it.each(["ko", "en"])("preserves the article when changing language from %s", (locale) => {
    const dom = new JSDOM(readFileSync(new URL(`help/${page}-${locale}.html`, publicRoot), "utf8"), {
      url: `https://pokepilot.app/help/${page}-${locale}.html`, runScripts: "outside-only", pretendToBeVisual: true,
    });
    dom.window.matchMedia = () => ({ matches: false, addEventListener() {} }) as unknown as MediaQueryList;
    dom.window.eval(readFileSync(new URL("help/help.js", publicRoot), "utf8"));
    for (const language of ["ko", "en"]) {
      expect(dom.window.document.querySelector(`a[data-locale="${language}"]`)?.getAttribute("href"))
        .toBe(`/help/${page}-${language}.html`);
    }
    dom.window.document.querySelector<HTMLButtonElement>('[data-theme-value="dark"]')!.click();
    expect(dom.window.document.documentElement.dataset.theme).toBe("dark");
    expect(dom.window.localStorage.getItem("pokepilot:theme")).toBe("dark");
    dom.window.close();
  });
});
