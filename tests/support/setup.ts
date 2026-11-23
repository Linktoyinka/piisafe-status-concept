import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  if (typeof document !== "undefined") cleanup();
});

if (typeof window !== "undefined") {
  // jsdom has no layout or media queries.
  if (typeof Reflect.get(window, "matchMedia") !== "function") {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }),
    });
  }

  // jsdom implements <dialog> but not always the modal methods.
  const proto = HTMLDialogElement.prototype;
  if (typeof Reflect.get(proto, "showModal") !== "function") {
    Object.defineProperty(proto, "showModal", {
      value(this: HTMLDialogElement) {
        this.setAttribute("open", "");
      },
    });
  }
  if (typeof Reflect.get(proto, "close") !== "function") {
    Object.defineProperty(proto, "close", {
      value(this: HTMLDialogElement) {
        this.removeAttribute("open");
        this.dispatchEvent(new Event("close"));
      },
    });
  }
}
