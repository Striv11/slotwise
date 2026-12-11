import {
  BuilderError,
  describeWeeklyHours,
  type WeeklyHours,
} from "../src/availability-builder.js";
import { formatDayLong, formatTime, dayKeyOf } from "../src/calendar.js";
import { HOST_ZONE } from "../src/demo-model.js";
import { loadHours, saveHours } from "../src/host-config.js";
import { bookingsToIcs } from "../src/ics.js";
import { BookingStore, MemoryStorage, type KeyValueStorage } from "../src/store.js";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function $<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Missing #${id}`);
  return e as T;
}

let storage: KeyValueStorage;
try {
  localStorage.setItem("slotwise.probe", "1");
  storage = localStorage;
} catch {
  storage = new MemoryStorage();
}
const store = new BookingStore({ storage });

function setStatus(text: string, error = false): void {
  const s = $("status");
  s.hidden = text === "";
  s.textContent = text;
  s.classList.toggle("error", error);
}

function readForm(): WeeklyHours {
  const days = [
    ...document.querySelectorAll<HTMLInputElement>("#days input:checked"),
  ].map((i) => Number(i.value));
  return {
    days,
    start: $<HTMLInputElement>("start").value,
    end: $<HTMLInputElement>("end").value,
    everyWeeks: Number($<HTMLInputElement>("every").value) || 1,
  };
}

function updateSummary(): void {
  const h = readForm();
  $("summary").textContent = h.days.length ? `Currently: ${describeWeeklyHours(h)}` : "";
}

function buildForm(h: WeeklyHours): void {
  const box = $("days");
  DAY_LABELS.forEach((label, wd) => {
    const l = document.createElement("label");
    l.className = "day-check";
    const i = document.createElement("input");
    i.type = "checkbox";
    i.value = String(wd);
    i.checked = h.days.includes(wd);
    l.append(i, ` ${label}`);
    box.append(l);
  });
  $<HTMLInputElement>("start").value = h.start;
  $<HTMLInputElement>("end").value = h.end;
  $<HTMLInputElement>("every").value = String(h.everyWeeks ?? 1);
  $("hours-form").addEventListener("input", updateSummary);
  updateSummary();
}

function renderBookings(): void {
  const ul = $("bookings");
  const items = store.list();
  $<HTMLButtonElement>("export").disabled = items.length === 0;
  if (items.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "No bookings yet.";
    ul.replaceChildren(li);
    return;
  }
  ul.replaceChildren(
    ...items.map((b) => {
      const li = document.createElement("li");
      const span = document.createElement("span");
      span.textContent = `${formatDayLong(dayKeyOf(b.start, HOST_ZONE))} ${formatTime(b.start, HOST_ZONE)}: ${b.guestName}`;
      li.append(span);
      return li;
    }),
  );
}

$("host-zone").textContent = HOST_ZONE.replaceAll("_", " ");
buildForm(loadHours(storage));
renderBookings();

$("hours-form").addEventListener("submit", (e) => {
  e.preventDefault();
  try {
    saveHours(storage, readForm());
    setStatus("Hours saved. The booking page now uses them.");
  } catch (err) {
    if (err instanceof BuilderError) setStatus(err.message, true);
    else throw err;
  }
});

$("export").addEventListener("click", () => {
  const ics = bookingsToIcs(store.list(), { summary: "slotwise booking" });
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "slotwise-bookings.ics";
  a.click();
  URL.revokeObjectURL(url);
});
