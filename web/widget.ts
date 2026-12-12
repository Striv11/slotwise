/**
 * Embeddable booking widget. Include with:
 *   <script src="slotwise-widget.js" data-host-zone="America/New_York" defer></script>
 * It renders into a shadow root (host-page CSS cannot leak in) and dispatches a
 * `slotwise:booked` CustomEvent on its container when a guest books.
 */
import { dayKeyOf, formatDayLong, formatTime, type DayKey } from "../src/calendar.js";
import { BookingConflictError, BookingStore, MemoryStorage } from "../src/store.js";
import { generateSlots } from "../src/slots.js";
import type { Interval } from "../src/intervals.js";
import { isValidZone } from "../src/zone.js";
import {
  parseWidgetConfig,
  widgetSlotOptions,
  type WidgetConfig,
} from "../src/widget-config.js";

const CSS = `
:host{display:block;font:15px/1.5 system-ui,sans-serif;color:#15181d;max-width:420px}
.box{border:1px solid #d5dae1;border-radius:10px;padding:14px;background:#fff}
@media (prefers-color-scheme:dark){:host{color:#e9ecf1}.box{background:#181b21;border-color:#2d333d}}
h2{font-size:1.05rem;margin:0 0 8px}
.row{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
button{font:inherit;padding:6px 10px;border-radius:6px;border:1px solid #8a94a3;background:transparent;color:inherit;cursor:pointer}
button[aria-pressed=true]{background:#1b5fd1;color:#fff;border-color:#1b5fd1}
button:focus-visible,input:focus-visible{outline:2px solid #1b5fd1;outline-offset:2px}
input{font:inherit;padding:6px;width:100%;margin:4px 0 8px;box-sizing:border-box}
.msg{margin:8px 0;padding:8px;border-radius:6px;background:#e7efff;color:#15181d}
.msg.error{background:#fde7e5;color:#7a1510}
.empty{color:#5b6573}
`;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
}

export function mount(container: HTMLElement, config: WidgetConfig): void {
  const root = container.attachShadow({ mode: "open" });
  root.append(h("style", { textContent: CSS }));
  const box = h("div", { className: "box" });
  root.append(box);

  let storage: Storage | MemoryStorage;
  try {
    localStorage.setItem("slotwise.probe", "1");
    storage = localStorage;
  } catch {
    storage = new MemoryStorage();
  }
  const store = new BookingStore({
    storage,
    key: `slotwise.widget.${config.hostZone}`,
    bufferBeforeMin: config.bufferMin,
    bufferAfterMin: config.bufferMin,
  });

  const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zone = isValidZone(resolved) ? resolved : "UTC";
  let day: DayKey | null = null;
  let picked: Interval | null = null;
  let message: { text: string; error: boolean } | null = null;

  function render(): void {
    const byDay = new Map<DayKey, Interval[]>();
    for (const s of generateSlots(widgetSlotOptions(config, Date.now(), store.list()))) {
      const k = dayKeyOf(s.start, zone);
      const l = byDay.get(k);
      if (l) l.push(s);
      else byDay.set(k, [s]);
    }
    const days = [...byDay.keys()].sort();
    if (day && !byDay.has(day)) day = null;
    box.replaceChildren(h("h2", { textContent: `Book ${config.slotMinutes} minutes` }));
    box.append(h("div", { className: "empty", textContent: `Times shown in ${zone}` }));
    if (message) {
      const m = h("div", {
        className: message.error ? "msg error" : "msg",
        textContent: message.text,
      });
      m.setAttribute("role", message.error ? "alert" : "status");
      box.append(m);
    }
    if (days.length === 0) {
      box.append(h("p", { className: "empty", textContent: "No open times right now." }));
      return;
    }
    const dayRow = h("div", { className: "row" });
    for (const d of days.slice(0, 14)) {
      const b = h("button", { type: "button", textContent: formatDayLong(d) });
      b.setAttribute("aria-pressed", String(d === day));
      b.addEventListener("click", () => {
        day = d;
        picked = null;
        message = null;
        render();
      });
      dayRow.append(b);
    }
    box.append(dayRow);
    if (!day) return;
    const slotRow = h("div", { className: "row" });
    for (const s of byDay.get(day) ?? []) {
      const b = h("button", { type: "button", textContent: formatTime(s.start, zone) });
      b.setAttribute("aria-pressed", String(picked?.start === s.start));
      b.addEventListener("click", () => {
        picked = s;
        render();
      });
      slotRow.append(b);
    }
    box.append(slotRow);
    if (!picked) return;
    const name = h("input", { id: "n", required: true, autocomplete: "name" });
    const form = h(
      "form",
      {},
      h("label", { htmlFor: "n", textContent: "Your name" }),
      name,
      h("button", { type: "submit", textContent: "Confirm" }),
    );
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const p = picked;
      if (!p || !name.value.trim()) return;
      try {
        const booking = store.add({
          start: p.start,
          end: p.end,
          guestName: name.value.trim(),
          guestZone: zone,
        });
        message = {
          text: `Booked ${formatTime(p.start, zone)}. See you then!`,
          error: false,
        };
        container.dispatchEvent(
          new CustomEvent("slotwise:booked", {
            detail: booking,
            bubbles: true,
            composed: true,
          }),
        );
      } catch (err) {
        message = {
          text:
            err instanceof BookingConflictError
              ? "That time was just taken. Please pick another."
              : `Booking failed: ${(err as Error).message}`,
          error: true,
        };
      }
      picked = null;
      render();
    });
    box.append(form);
  }
  render();
}

function boot(): void {
  const script = document.currentScript as HTMLScriptElement | null;
  if (!script) return;
  const container = h("div", { className: "slotwise-widget" });
  try {
    const config = parseWidgetConfig({ ...script.dataset });
    const target = config.target ? document.getElementById(config.target) : null;
    if (config.target && !target)
      throw new Error(`No element with id "${config.target}"`);
    if (target) target.append(container);
    else script.insertAdjacentElement("afterend", container);
    mount(container, config);
  } catch (e) {
    container.textContent = `slotwise: ${(e as Error).message}`;
    if (!container.isConnected) script.insertAdjacentElement("afterend", container);
  }
}

boot();
