import {
  dayKeyOf,
  formatDayLong,
  formatTime,
  monthGrid,
  monthName,
  navigate,
  parseDayKey,
  shiftMonth,
  type DayKey,
  type NavKey,
} from "../src/calendar.js";
import { HOST_ZONE, SLOT_MINUTES, slotsByGuestDay } from "../src/demo-model.js";
import type { Interval } from "../src/intervals.js";
import { describeWeeklyHours } from "../src/availability-builder.js";
import { loadHours } from "../src/host-config.js";
import { BookingConflictError, BookingStore } from "../src/store.js";
import { formatOffset, isValidZone, offsetAt } from "../src/zone.js";

const NAV_KEYS = new Set<string>([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
]);
const WEEK_START = 1;

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const hoursStorage: Storage | undefined = (() => {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
})();

// Storage can be unavailable (private mode, blocked cookies); fall back to memory.
let storageProblem = false;
const store = new BookingStore({
  storage: (() => {
    try {
      localStorage.setItem("slotwise.probe", "1");
      return localStorage;
    } catch {
      storageProblem = true;
      return undefined;
    }
  })(),
  bufferBeforeMin: 15,
  bufferAfterMin: 15,
});

const state = {
  zone: isValidZone(Intl.DateTimeFormat().resolvedOptions().timeZone)
    ? Intl.DateTimeFormat().resolvedOptions().timeZone
    : "UTC",
  slots: new Map<DayKey, Interval[]>(),
  focus: "" as DayKey,
  selectedDay: null as DayKey | null,
  picked: null as Interval | null,
  loading: true,
};

const zoneSel = $<HTMLSelectElement>("zone");
const grid = $<HTMLTableElement>("grid");
const slotsEl = $<HTMLDivElement>("slots");
const statusEl = $<HTMLDivElement>("status");
const confirmEl = $<HTMLElement>("confirm");

function setStatus(msg: string | null, isError = false): void {
  statusEl.hidden = msg === null;
  statusEl.textContent = msg ?? "";
  statusEl.classList.toggle("error", isError);
  statusEl.setAttribute("role", isError ? "alert" : "status");
}

function zoneLabel(z: string): string {
  return `${z.replaceAll("_", " ")} (UTC${formatOffset(offsetAt(Date.now(), z))})`;
}

function initZones(): void {
  const zones = new Set<string>(
    typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf("timeZone")
      : [],
  );
  zones.add(state.zone).add(HOST_ZONE).add("UTC");
  for (const z of [...zones].sort()) {
    if (!isValidZone(z)) continue;
    zoneSel.append(el("option", { value: z, textContent: zoneLabel(z) }));
  }
  zoneSel.value = state.zone;
  $("hours-desc").textContent = describeWeeklyHours(loadHours(hoursStorage));
  $("host-zone").textContent = HOST_ZONE.replaceAll("_", " ");
}

/** Recompute slots. Async so the loading state is real if the data source becomes remote. */
async function refresh(): Promise<void> {
  state.loading = true;
  render();
  try {
    await new Promise((r) => setTimeout(r, 250));
    state.slots = slotsByGuestDay(
      Date.now(),
      store.list(),
      state.zone,
      loadHours(hoursStorage),
    );
    if (!state.focus) {
      const first = [...state.slots.keys()].sort()[0];
      state.focus = first ?? dayKeyOf(Date.now(), state.zone);
    }
    setStatus(
      storageProblem
        ? "Browser storage is unavailable; bookings last until you reload."
        : null,
      false,
    );
  } catch (e) {
    state.slots = new Map();
    setStatus(`Could not load availability: ${(e as Error).message}`, true);
  } finally {
    state.loading = false;
    render();
  }
}

function renderGrid(): void {
  const { year, month } = parseDayKey(state.focus);
  $("cal-title").textContent = monthName(year, month);
  const today = dayKeyOf(Date.now(), state.zone);
  const head = el("tr");
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  for (let i = 0; i < 7; i++) {
    const n = names[(WEEK_START + i) % 7] ?? "";
    head.append(el("th", { scope: "col", abbr: n, textContent: n }));
  }
  const body = el("tbody");
  for (const week of monthGrid(year, month, WEEK_START)) {
    const tr = el("tr");
    for (const c of week) {
      const count = state.slots.get(c.key)?.length ?? 0;
      const btn = el("button", { type: "button", textContent: String(c.day) });
      btn.dataset.day = c.key;
      btn.tabIndex = c.key === state.focus ? 0 : -1;
      btn.setAttribute("aria-selected", String(c.key === state.selectedDay));
      btn.setAttribute(
        "aria-label",
        `${formatDayLong(c.key)}, ${count ? `${count} slots` : "no slots"}`,
      );
      if (c.key === today) btn.setAttribute("aria-current", "date");
      btn.classList.toggle("out", !c.inMonth);
      btn.classList.toggle("has", count > 0);
      // aria-disabled (not `disabled`) so empty days stay focusable for arrow navigation.
      if (state.loading || count === 0) btn.setAttribute("aria-disabled", "true");
      const td = el("td", { role: "gridcell" });
      td.append(btn);
      tr.append(td);
    }
    body.append(tr);
  }
  grid.replaceChildren(el("thead", {}, head), body);
}

function renderSlots(): void {
  const title = $("slots-title");
  if (state.loading) {
    title.textContent = "Loading availability…";
    slotsEl.replaceChildren(
      ...Array.from({ length: 6 }, () => el("div", { className: "skeleton" })),
    );
    slotsEl.setAttribute("aria-busy", "true");
    return;
  }
  slotsEl.removeAttribute("aria-busy");
  if (state.slots.size === 0) {
    title.textContent = "No availability";
    slotsEl.replaceChildren(
      el("p", {
        className: "empty",
        textContent: "The host has no open slots in the next 60 days.",
      }),
    );
    return;
  }
  const day = state.selectedDay;
  if (!day) {
    title.textContent = "Pick a day";
    slotsEl.replaceChildren(
      el("p", {
        className: "empty",
        textContent: "Days with open times are highlighted.",
      }),
    );
    return;
  }
  title.textContent = formatDayLong(day);
  const list = state.slots.get(day) ?? [];
  if (list.length === 0) {
    slotsEl.replaceChildren(
      el("p", {
        className: "empty",
        textContent: "Nothing open that day. Try another date.",
      }),
    );
    return;
  }
  slotsEl.replaceChildren(
    ...list.map((s) => {
      const b = el("button", {
        type: "button",
        textContent: formatTime(s.start, state.zone),
      });
      b.setAttribute("aria-pressed", String(state.picked?.start === s.start));
      b.addEventListener("click", () => pick(s));
      return b;
    }),
  );
}

function renderMine(): void {
  const items = store.list();
  const ul = $("mine");
  if (items.length === 0) {
    ul.replaceChildren(el("li", { className: "empty", textContent: "No bookings yet." }));
    return;
  }
  ul.replaceChildren(
    ...items.map((b) => {
      const when = `${formatDayLong(dayKeyOf(b.start, state.zone))}, ${formatTime(b.start, state.zone)}`;
      const cancel = el("button", { type: "button", textContent: "Cancel" });
      cancel.setAttribute("aria-label", `Cancel booking on ${when}`);
      cancel.addEventListener("click", () => {
        store.cancel(b.id);
        setStatus("Booking cancelled.");
        void refresh();
      });
      return el(
        "li",
        {},
        el("span", { textContent: `${when} (${b.guestName})` }),
        cancel,
      );
    }),
  );
}

function render(): void {
  renderGrid();
  renderSlots();
  renderMine();
  confirmEl.hidden = state.picked === null;
}

function pick(s: Interval): void {
  state.picked = s;
  $("confirm-text").textContent =
    `${formatDayLong(dayKeyOf(s.start, state.zone))} at ${formatTime(s.start, state.zone)} ` +
    `(${zoneLabel(state.zone)}), ${SLOT_MINUTES} minutes.`;
  render();
  $<HTMLInputElement>("name").focus();
}

function focusDay(key: DayKey): void {
  state.focus = key;
  renderGrid();
  grid.querySelector<HTMLButtonElement>(`button[data-day="${key}"]`)?.focus();
}

grid.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-day]");
  if (!btn || state.loading) return;
  const day = btn.dataset.day ?? "";
  state.focus = day;
  state.selectedDay = state.slots.has(day) ? day : state.selectedDay;
  state.picked = null;
  render();
  grid.querySelector<HTMLButtonElement>(`button[data-day="${day}"]`)?.focus();
});

grid.addEventListener("keydown", (e) => {
  if (state.loading) return;
  if (NAV_KEYS.has(e.key)) {
    e.preventDefault();
    focusDay(navigate(state.focus, e.key as NavKey, WEEK_START));
  }
});

for (const [id, delta] of [
  ["prev", -1],
  ["next", 1],
] as const) {
  $(id).addEventListener("click", () => {
    state.focus = shiftMonth(state.focus, delta);
    renderGrid();
  });
}

zoneSel.addEventListener("change", () => {
  state.zone = zoneSel.value;
  state.selectedDay = null;
  state.picked = null;
  state.focus = "";
  void refresh();
});

$("cancel").addEventListener("click", () => {
  state.picked = null;
  render();
});

$<HTMLFormElement>("form").addEventListener("submit", (e) => {
  e.preventDefault();
  const picked = state.picked;
  if (!picked) return;
  const name = $<HTMLInputElement>("name").value.trim();
  if (!name) return;
  const email = $<HTMLInputElement>("email").value.trim();
  try {
    store.add({
      start: picked.start,
      end: picked.end,
      guestName: name,
      ...(email ? { guestEmail: email } : {}),
      guestZone: state.zone,
    });
    setStatus(`Booked ${formatTime(picked.start, state.zone)}. See you then!`);
    state.picked = null;
    (e.target as HTMLFormElement).reset();
  } catch (err) {
    setStatus(
      err instanceof BookingConflictError
        ? "That time was just taken. Please pick another slot."
        : `Booking failed: ${(err as Error).message}`,
      true,
    );
    state.picked = null;
  }
  void refresh();
});

initZones();
void refresh();
