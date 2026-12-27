// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearTeamPresetSelection, getInitialTeamPresetId, selectTeamPreset } from "./teamPresetVisit";
import { storeLastActiveTeamId, storeSavedTeamsAccountId } from "./teamStorage";
import { storeWorkspaceTutorialCompleted } from "./tutorialStorage";

beforeEach(() => { localStorage.clear(); vi.restoreAllMocks(); });
describe("public example visit hints", () => {
  it("starts a fresh browser with the example and resumes it across StrictMode/reloads", () => {
    expect(getInitialTeamPresetId("golisopod")).toBe("golisopod");
    expect(getInitialTeamPresetId("golisopod")).toBe("golisopod");
    expect(localStorage.getItem("pokepilot.savedTeams.v1")).toBeNull();
    expect(localStorage.getItem("pokepilot.lastActiveTeam.v1")).toBeNull();
  });
  it.each(["new team", "logout", "saved team"])("does not reopen the example after %s", () => {
    selectTeamPreset("golisopod");
    clearTeamPresetSelection();
    expect(getInitialTeamPresetId("golisopod")).toBeNull();
    selectTeamPreset("golisopod");
    expect(getInitialTeamPresetId("golisopod")).toBe("golisopod");
  });
  it.each(["account", "saved identity", "tutorial"])("does not treat existing %s data as a first visit", (kind) => {
    if (kind === "account") storeSavedTeamsAccountId("a");
    if (kind === "saved identity") storeLastActiveTeamId("saved");
    if (kind === "tutorial") storeWorkspaceTutorialCompleted();
    expect(getInitialTeamPresetId("golisopod")).toBeNull();
    localStorage.removeItem("pokepilot.savedTeams.account.v1");
    localStorage.removeItem("pokepilot.lastActiveTeam.v1");
    expect(getInitialTeamPresetId("golisopod")).toBeNull();
  });
  it("keeps a fresh visit when the tutorial is dismissed before the index finishes loading", () => {
    storeWorkspaceTutorialCompleted();
    expect(getInitialTeamPresetId("regidrago", ["golisopod", "regidrago"], false)).toBe("regidrago");
  });
  it("resumes a selected doubles team even if the default format is singles", () => {
    selectTeamPreset("regidrago");
    expect(getInitialTeamPresetId("golisopod", ["golisopod", "regidrago"])).toBe("regidrago");
  });
  it("does not load unknown example IDs", () => {
    selectTeamPreset("unknown");
    expect(getInitialTeamPresetId("golisopod")).toBeNull();
  });
  it("does not reset a visitor when browser storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(getInitialTeamPresetId("golisopod")).toBeNull();
    expect(() => selectTeamPreset("golisopod")).not.toThrow();
    expect(() => clearTeamPresetSelection()).not.toThrow();
  });
});
