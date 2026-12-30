// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { createRef, useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Announcer, useAnnounce } from "@/components/ui/Announcer";
import { Button } from "@/components/ui/Button";
import { Emblem } from "@/components/ui/Emblem";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { TextField } from "@/components/ui/TextField";
import { TOKENS, TokenBadge } from "@/components/ui/TokenBadge";

afterEach(cleanup);

describe("Button", () => {
  it("renders a safe default type and forwards refs", () => {
    const ref = createRef<HTMLButtonElement>();
    render(
      <Button ref={ref} variant="brand" size="lg">
        খেলুন
      </Button>,
    );
    const button = screen.getByRole("button", { name: "খেলুন" });
    expect(button).toHaveAttribute("type", "button");
    expect(ref.current).toBe(button);
    expect(button).toHaveClass("bg-red");
    expect(button).toHaveClass("min-h-13");
  });

  it("keeps a 48 px phone target and a 44 px desktop target on primary buttons", () => {
    render(<Button>ঠিক আছে</Button>);
    const button = screen.getByRole("button", { name: "ঠিক আছে" });
    expect(button).toHaveClass("min-h-12", "min-w-12", "sm:min-h-11", "sm:min-w-11");
  });

  it("supports disabled and full width states", () => {
    render(
      <Button disabled fullWidth variant="danger">
        মুছুন
      </Button>,
    );
    const button = screen.getByRole("button", { name: "মুছুন" });
    expect(button).toBeDisabled();
    expect(button).toHaveClass("w-full", "bg-red");
  });
});

describe("TextField", () => {
  it("links label, hint and error text with ARIA", () => {
    render(
      <TextField label="ডাকনাম" hint="২ থেকে ২৪ অক্ষর" error="নামটি খুব ছোট" defaultValue="র" />,
    );
    const input = screen.getByLabelText("ডাকনাম");
    expect(input).toHaveAttribute("aria-invalid", "true");
    const describedBy = input.getAttribute("aria-describedby") ?? "";
    expect(describedBy.split(" ")).toHaveLength(2);
    expect(screen.getByText("নামটি খুব ছোট")).toHaveAttribute("role", "alert");
    expect(input).toHaveAccessibleDescription("২ থেকে ২৪ অক্ষর নামটি খুব ছোট");
  });

  it("has no error state when valid", () => {
    render(<TextField label="রুম কোড" hint="৬ অক্ষর" />);
    const input = screen.getByLabelText("রুম কোড");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input.getAttribute("aria-describedby")?.split(" ")).toHaveLength(1);
  });
});

describe("Sheet", () => {
  function Harness({ destructive = false }: { destructive?: boolean }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          খুলুন
        </button>
        <button type="button">আগের বাটন</button>
        <Sheet
          open={open}
          onClose={() => setOpen(false)}
          title="দলিল"
          closeLabel="বন্ধ করুন"
          destructive={destructive}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                বাতিল
              </Button>
              <Button onClick={() => setOpen(false)}>নিশ্চিত</Button>
            </>
          }
        >
          <p>বিবরণ</p>
        </Sheet>
      </>
    );
  }

  it("opens as a modal dialog, traps focus and closes on Esc", () => {
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "খুলুন" });
    opener.focus();
    fireEvent.click(opener);

    const dialog = screen.getByRole("dialog", { name: "দলিল" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveFocus();

    const close = screen.getByRole("button", { name: "বন্ধ করুন" });
    const confirm = screen.getByRole("button", { name: "নিশ্চিত" });
    close.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(confirm).toHaveFocus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(close).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("closes on backdrop click when not destructive", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "খুলুন" }));
    fireEvent.click(screen.getByTestId("sheet-scrim"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not close on backdrop click when destructive or disabled", () => {
    render(<Harness destructive />);
    fireEvent.click(screen.getByRole("button", { name: "খুলুন" }));
    fireEvent.click(screen.getByTestId("sheet-scrim"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "বাতিল" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("has a 44 px close button", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "খুলুন" }));
    expect(screen.getByRole("button", { name: "বন্ধ করুন" })).toHaveClass("h-11", "w-11");
  });
});

describe("Announcer", () => {
  function Probe() {
    const announce = useAnnounce();
    return (
      <>
        <button type="button" onClick={() => announce("পালা শুরু")}>
          শান্ত
        </button>
        <button type="button" onClick={() => announce("সময় শেষ", true)}>
          জরুরি
        </button>
      </>
    );
  }

  it("splits polite and assertive messages into live regions", () => {
    render(
      <Announcer>
        <Probe />
      </Announcer>,
    );
    fireEvent.click(screen.getByRole("button", { name: "শান্ত" }));
    expect(screen.getByRole("status")).toHaveTextContent("পালা শুরু");
    expect(screen.getByRole("alert")).toHaveTextContent("");
    fireEvent.click(screen.getByRole("button", { name: "জরুরি" }));
    expect(screen.getByRole("alert")).toHaveTextContent("সময় শেষ");
  });
});

describe("visual primitives", () => {
  it("renders decorative icons with hidden semantics and labelled icons as images", () => {
    const { rerender } = render(<Icon name="dice" />);
    const svg = document.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    rerender(<Icon name="dice" label="ছক্কা" />);
    expect(screen.getByRole("img", { name: "ছক্কা" })).toBeInTheDocument();
  });

  it("renders the emblem with an accessible default name", () => {
    render(<Emblem />);
    expect(screen.getByRole("img", { name: "ধনী হবার মজার খেলার প্রতীক" })).toBeInTheDocument();
  });

  it("gives all six tokens a unique shape, letters and colour", () => {
    expect(TOKENS).toHaveLength(6);
    expect(new Set(TOKENS.map((token) => token.shape)).size).toBe(6);
    expect(new Set(TOKENS.map((token) => token.letters)).size).toBe(6);
    expect(new Set(TOKENS.map((token) => token.color)).size).toBe(6);
  });

  it("labels tokens by name, not by colour alone, and draws a vector mark", () => {
    render(<TokenBadge tokenId="rickshaw" showLabel />);
    expect(screen.getByRole("img", { name: "রিকশা" })).toBeInTheDocument();
    expect(screen.getByText("রিকশা")).toBeInTheDocument();
    const shape = document.querySelector('[data-shape="circle"]');
    expect(shape).not.toBeNull();
    expect(shape).toHaveAttribute("data-glyph", "rickshaw");
    expect(shape?.querySelector("svg")).not.toBeNull();
    expect(shape).toHaveTextContent("");
  });

  it("draws every token with its own vector mark instead of text letters", () => {
    const { container } = render(
      <div>
        {TOKENS.map((token) => (
          <TokenBadge key={token.id} tokenId={token.id} />
        ))}
      </div>,
    );
    const marks = container.querySelectorAll("[data-glyph] svg");
    expect(marks).toHaveLength(6);
    expect(container.textContent?.trim()).toBe("");
  });
});
