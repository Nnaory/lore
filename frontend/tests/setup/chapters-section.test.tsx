/** @vitest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ChaptersSection } from "@/components/setup/ChaptersSection";

describe("ChaptersSection", () => {
  it("draws five enabled boxes with only the chosen one checked", () => {
    for (const chosen of [1, 2, 3, 4, 5]) {
      const { unmount } = render(<ChaptersSection chapters={chosen} onChaptersChange={() => {}} />);
      expect(screen.getAllByRole("radio")).toHaveLength(5);
      for (const n of [1, 2, 3, 4, 5]) {
        const box = screen.getByTestId(`chapters-${n}`);
        expect(box.getAttribute("aria-checked")).toBe(String(n === chosen));
        expect(box.getAttribute("aria-disabled")).toBeNull();
        expect(box.className).not.toContain("cursor-not-allowed");
      }
      unmount();
    }
  });

  it("calls onChaptersChange with the number of every clicked box", () => {
    const onChange = vi.fn();
    render(<ChaptersSection chapters={3} onChaptersChange={onChange} />);
    for (const n of [1, 2, 3, 4, 5]) fireEvent.click(screen.getByTestId(`chapters-${n}`));
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([1, 2, 3, 4, 5]);
  });

  it("toggles the advanced panel", () => {
    render(<ChaptersSection chapters={3} onChaptersChange={() => {}} advanced={<p>panel</p>} />);
    expect(screen.queryByText("panel")).toBeNull();
    fireEvent.click(screen.getByTestId("advanced-toggle"));
    expect(screen.getByText("panel")).toBeTruthy();
  });
});
